import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";
const PROJECT="chuka-comrades-app";
const JWKS=createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const CORS={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(d:unknown,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{...CORS,"Content-Type":"application/json"}});
const CALLBACK="https://bluetmobcompany-glitch.github.io/ChukaComradesApp/?event_payment=1#/events/manage";
const CATEGORIES=["Music, parties & entertainment","Sports & gaming","Academic & career","Business & entrepreneurship","Church & religious","Clubs & social meetups","Food, offers & promotions","Conferences & workshops","Community & charity"];
const TYPES=["student","club","business","external"];
const slugify=(v:string)=>v.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,70);
async function verifyPaystack(reference:string,secret:string){
 const r=await fetch("https://api.paystack.co/transaction/verify/"+encodeURIComponent(reference),{headers:{Authorization:"Bearer "+secret}});
 const j=await r.json().catch(()=>null);
 if(!r.ok||!j?.status||!j?.data)throw new Error(j?.message||"Paystack verification failed");
 return j.data;
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:CORS});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 const token=(req.headers.get("Authorization")||"").match(/^Bearer\s+(.+)$/i)?.[1];
 if(!token)return json({error:"Sign in first"},401);
 let claims:any;
 try{claims=(await jwtVerify(token,JWKS,{issuer:"https://securetoken.google.com/"+PROJECT,audience:PROJECT,algorithms:["RS256"],clockTolerance:5})).payload;if(typeof claims.sub!=="string")throw new Error("Missing subject");}
 catch{return json({error:"Your session is invalid or expired. Sign in again."},401);}
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),secret=Deno.env.get("PAYSTACK_SECRET_KEY");
 if(!url||!key)return json({error:"Event publishing is not configured."},503);
 const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 let body:any;try{body=await req.json();}catch{return json({error:"Invalid request."},400);}
 const uid=claims.sub as string;
 const clean=(v:unknown,max:number)=>String(v??"").trim().slice(0,max);
 if(body.action==="send_event_update"){
  const eventId=clean(body.event_id,50),announcementTitle=clean(body.title,140),announcementBody=clean(body.message,2000);
  if(!eventId||announcementTitle.length<3||announcementBody.length<3)return json({error:"Enter an update title and message."},400);
  const {data:event,error:eventError}=await admin.from("events").select("id,title,owner_id,status").eq("id",eventId).eq("owner_id",uid).maybeSingle();
  if(eventError||!event)return json({error:"Event not found for this organiser."},404);
  if(event.status!=="published")return json({error:"Updates can only be sent for published events."},409);
  const {data:holders,error:holderError}=await admin.from("event_tickets").select("holder_id,event_ticket_orders!inner(status)").eq("event_id",eventId).eq("status","valid").in("event_ticket_orders.status",["paid","free"]);
  if(holderError)return json({error:"Could not load ticket holders. No update was sent."},500);
  const recipients=[...new Set((holders||[]).map((h:any)=>h.holder_id).filter((id:any)=>typeof id==="string"&&id.length>0))];
  if(!recipients.length)return json({success:true,recipient_count:0,message:"No valid ticket holders to notify yet."});
  const announcementId=crypto.randomUUID();
  const rows=recipients.map(recipient_id=>({event_id:eventId,recipient_id,announcement_id:announcementId,title:announcementTitle,body:announcementBody}));
  const {error:insertError}=await admin.from("event_notifications").insert(rows);
  if(insertError)return json({error:"The update could not be delivered. Please try again."},500);
  return json({success:true,recipient_count:recipients.length,announcement_id:announcementId});
 }
 if(body.action==="verify_activation"){
  const reference=clean(body.reference,100);
  if(!/^events-act-[A-Za-z0-9-]{12,80}$/.test(reference))return json({error:"Invalid activation reference."},400);
  const {data:payment,error:paymentError}=await admin.from("event_payments").select("reference,event_id,owner_id,amount_subunits,currency,status").eq("reference",reference).eq("owner_id",uid).maybeSingle();
  if(paymentError||!payment)return json({error:"Activation payment was not found for this account."},404);
  if(payment.status==="paid")return json({success:true,already_completed:true,event_id:payment.event_id});
  if(payment.status!=="pending")return json({error:"This activation payment is no longer pending."},409);
  if(!secret)return json({error:"Paystack verification is not configured."},503);
  const tx=await verifyPaystack(reference,secret);
  if(tx.status!=="success"||tx.reference!==reference||tx.currency!==payment.currency||Number(tx.amount)!==Number(payment.amount_subunits))return json({error:"Paystack payment does not match the KSh 200 activation fee."},409);
  const {data:completed,error:completeError}=await admin.rpc("complete_event_activation_payment",{p_reference:reference});
  if(completeError)return json({error:"Payment verified but event activation needs a retry. Do not pay again."},500);
  return json({success:true,...completed});
 }
 const title=clean(body.title,140),description=clean(body.description,6000),category=clean(body.category,100);
 const venue=clean(body.venue,180),organizerName=clean(body.organizer_name,120),organizerType=clean(body.organizer_type,20);
 const scope=clean(body.location_scope,10),starts=clean(body.starts_at,50),ends=clean(body.ends_at,50);
 const isFree=body.is_free===true,price=isFree?0:Number(body.ticket_price_kes);
 const ticketQuantity=body.ticket_quantity===null||body.ticket_quantity===undefined||body.ticket_quantity===""?null:Number(body.ticket_quantity);
 const startDate=new Date(starts),endDate=ends?new Date(ends):null;
 if(title.length<3||!CATEGORIES.includes(category)||!TYPES.includes(organizerType)||organizerName.length<2||venue.length<2||!["campus","town","both"].includes(scope)||!Number.isFinite(startDate.getTime())||startDate<=new Date()||(ends&&(!endDate||!Number.isFinite(endDate.getTime())||endDate<=startDate)))return json({error:"Check the event title, organiser, category, venue and future event dates."},400);
 if(!isFree&&(!Number.isFinite(price)||price<1||price>1000000))return json({error:"Enter a valid ticket price in KSh."},400);
 if(ticketQuantity!==null&&(!Number.isInteger(ticketQuantity)||ticketQuantity<1||ticketQuantity>100000))return json({error:"Ticket quantity must be between 1 and 100,000, or left blank for unlimited capacity."},400);
 const posterPath=clean(body.poster_path,500);
 if(posterPath&&(!posterPath.startsWith(uid+"/events/")||!/\.(png|jpe?g|webp)$/i.test(posterPath)))return json({error:"Invalid event poster upload."},400);
 const posterUrl=posterPath?url+"/storage/v1/object/public/event-posters/"+posterPath:null;
 if(body.action==="create_event"){
  if(isFree&&(!secret||!claims.email))return json({error:"Paystack activation checkout requires a configured secret and an account email."},503);
  const slug=slugify(title)+"-"+crypto.randomUUID().slice(0,8);
  const {data:event,error:eventError}=await admin.from("events").insert({owner_id:uid,organizer_type:organizerType,organizer_name:organizerName,title,slug,description,category,location_scope:scope,venue,starts_at:startDate.toISOString(),ends_at:endDate?.toISOString()||null,poster_url:posterUrl,ticket_price_kes:price,is_free:isFree,status:isFree?"pending_payment":"published"}).select("id,slug,status").single();
  if(eventError||!event)return json({error:"Could not create this event. Please check the details and try again."},500);
  const {error:ticketTypeError}=await admin.from("event_ticket_types").insert({event_id:event.id,name:"General Admission",description:"Standard event entry",price_kes:price,quantity_total:ticketQuantity,is_default:true,is_active:true});
  if(ticketTypeError){await admin.from("events").delete().eq("id",event.id);return json({error:"Could not create the default event ticket type."},500);}
  if(!isFree)return json({success:true,event,requires_payment:false});
  const reference="events-act-"+crypto.randomUUID().replaceAll("-","");
  const {error:paymentError}=await admin.from("event_payments").insert({event_id:event.id,owner_id:uid,payment_type:"free_event_activation",reference,amount_subunits:20000,status:"pending"});
  if(paymentError){await admin.from("events").delete().eq("id",event.id);return json({error:"Could not create the activation payment record."},500);}
  const response=await fetch("https://api.paystack.co/transaction/initialize",{method:"POST",headers:{Authorization:"Bearer "+secret,"Content-Type":"application/json"},body:JSON.stringify({email:clean(claims.email,160),amount:20000,currency:"KES",reference,callback_url:CALLBACK,metadata:{user_id:uid,event_id:event.id,payment_type:"event_activation"}})});
  const result=await response.json().catch(()=>null);
  if(!response.ok||!result?.status||!result?.data?.authorization_url){await admin.from("event_payments").update({status:"failed"}).eq("reference",reference);await admin.from("events").delete().eq("id",event.id);return json({error:result?.message||"Could not start the KSh 200 activation checkout."},502);}
  await admin.from("event_payments").update({authorization_url:result.data.authorization_url,access_code:result.data.access_code}).eq("reference",reference);
  return json({success:true,event,requires_payment:true,authorization_url:result.data.authorization_url,reference});
 }
 if(body.action==="update_event"){
  const eventId=clean(body.event_id,50);
  const {data:existing,error:lookupError}=await admin.from("events").select("id,owner_id,status,is_free").eq("id",eventId).eq("owner_id",uid).maybeSingle();
  if(lookupError||!existing)return json({error:"Event not found for this account."},404);
  if(!["published","draft"].includes(existing.status))return json({error:"This event cannot be edited while its status is "+existing.status+"."},409);
  if(existing.is_free!==isFree)return json({error:"Changing an event between free and paid is not available yet. Create a new listing instead."},400);
  const {data:defaultTicket}=await admin.from("event_ticket_types").select("id,price_kes,quantity_sold,quantity_reserved").eq("event_id",eventId).eq("is_default",true).maybeSingle();
  if(defaultTicket&&(Number(defaultTicket.quantity_sold)>0||Number(defaultTicket.quantity_reserved)>0)&&Number(defaultTicket.price_kes)!==price)return json({error:"The General Admission price cannot change after tickets have been sold or reserved."},409);
  const {data:event,error:updateError}=await admin.from("events").update({organizer_type:organizerType,organizer_name:organizerName,title,description,category,location_scope:scope,venue,starts_at:startDate.toISOString(),ends_at:endDate?.toISOString()||null,poster_url:posterUrl,ticket_price_kes:price,updated_at:new Date().toISOString()}).eq("id",eventId).eq("owner_id",uid).select("id,slug,status").single();
  if(updateError||!event)return json({error:"Could not update this event."},500);
  if(defaultTicket)await admin.from("event_ticket_types").update({price_kes:price,updated_at:new Date().toISOString()}).eq("id",defaultTicket.id);
  return json({success:true,event,requires_payment:false});
 }
 return json({error:"Unknown event organiser action."},400);
});