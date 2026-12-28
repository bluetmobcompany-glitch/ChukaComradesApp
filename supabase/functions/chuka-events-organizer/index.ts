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
 const refundPolicy=clean(body.refund_policy,40)||"no_refunds";
 const refundPercent=Number(body.refund_percent||50);
 const refundDeadline=body.refund_deadline?new Date(body.refund_deadline):null;
 const refundTerms=clean(body.refund_terms,1000);
 if(!["no_refunds","full_before_deadline","partial","organiser_approval","custom"].includes(refundPolicy)||!Number.isInteger(refundPercent)||refundPercent<1||refundPercent>100||(body.refund_deadline&&(!refundDeadline||!Number.isFinite(refundDeadline.getTime()))) )return json({error:"Check the event refund policy settings."},400);
 const releaseInventory=async(ticketTypeId:string,count:number)=>{
  if(count<=0)return;
  const {data:type,error:lookupError}=await admin.from("event_ticket_types").select("quantity_sold").eq("id",ticketTypeId).single();
  if(lookupError||!type)throw lookupError||new Error("Ticket inventory record not found");
  const {error:updateError}=await admin.from("event_ticket_types").update({quantity_sold:Math.max(0,Number(type.quantity_sold)-count),updated_at:new Date().toISOString()}).eq("id",ticketTypeId);
  if(updateError)throw updateError;
 };
 const notifyTicketHolders=async(eventId:string,title:string,message:string,announcementId=crypto.randomUUID())=>{
  const {data:rows,error}=await admin.from("event_tickets").select("holder_id").eq("event_id",eventId);
  if(error)throw error;
  const recipients=[...new Set((rows||[]).map((r:any)=>r.holder_id).filter((id:any)=>typeof id==="string"&&id.length>0))];
  if(!recipients.length)return 0;
  const {error:insertError}=await admin.from("event_notifications").upsert(recipients.map(recipient_id=>({event_id:eventId,recipient_id,announcement_id:announcementId,title,body:message})),{onConflict:"announcement_id,recipient_id",ignoreDuplicates:true});
  if(insertError)throw insertError;
  return recipients.length;
 };
 if(body.action==="cancel_event"){
  const eventId=clean(body.event_id,50);
  const {data:event,error:eventError}=await admin.from("events").select("id,title,owner_id,status,starts_at,refund_policy,refund_deadline,refund_percent,refund_terms").eq("id",eventId).eq("owner_id",uid).maybeSingle();
  if(eventError||!event)return json({error:"Event not found for this organiser."},404);
  if(!["published","cancelled"].includes(event.status))return json({error:"Only published events can be cancelled or have cancellation processing retried."},409);
  if(event.status==="published"){
   const {data:cancelled,error:cancelError}=await admin.from("events").update({status:"cancelled",updated_at:new Date().toISOString()}).eq("id",eventId).eq("owner_id",uid).eq("status","published").select("id").maybeSingle();
   if(cancelError||!cancelled)return json({error:"The event status changed before cancellation. Refresh and try again."},409);
  }
  const {data:orders,error:ordersError}=await admin.from("event_ticket_orders").select("id,reference,quantity,amount_subunits,currency,status,paystack_transaction_id,ticket_type_id").eq("event_id",eventId).in("status",["pending","paid","free","refund_pending"]);
  if(ordersError)return json({error:"Event cancelled, but ticket orders need reconciliation. Retry cancellation processing from the organiser workspace."},500);
  let refundsSubmitted=0,refundsSkipped=0,ticketsCancelled=0,pendingOrdersCancelled=0,manualPolicyOrders=0;
  const policy=event.refund_policy||"no_refunds";
  const deadlineOk=Date.now()<=(event.refund_deadline?new Date(event.refund_deadline):new Date(event.starts_at)).getTime();
  for(const order of orders||[]){
   if(order.status==="pending"){
    const {error:e}=await admin.rpc("cancel_event_ticket_order",{p_reference:order.reference,p_status:"cancelled"});
    if(!e)pendingOrdersCancelled++;
    continue;
   }
   if(order.status==="refund_pending"){refundsSkipped++;continue;}
   if(order.status==="free"){
    const {data:changed}=await admin.from("event_tickets").update({status:"cancelled"}).eq("order_id",order.id).eq("status","valid").select("id");
    const n=(changed||[]).length;
    if(n)await releaseInventory(order.ticket_type_id,n);
    await admin.from("event_ticket_orders").update({status:"cancelled",updated_at:new Date().toISOString()}).eq("id",order.id).eq("status","free");
    ticketsCancelled+=n;continue;
   }
   const eligible=policy==="organiser_approval"||(policy==="full_before_deadline"&&deadlineOk)||(policy==="partial"&&deadlineOk);
   if(policy==="custom"){manualPolicyOrders++;continue;}
   if(!eligible){
    if(policy==="no_refunds"||policy==="full_before_deadline"||policy==="partial"){
     const {data:changed}=await admin.from("event_tickets").update({status:"cancelled"}).eq("order_id",order.id).eq("status","valid").select("id");
     const n=(changed||[]).length;
     if(n)await releaseInventory(order.ticket_type_id,n);
     ticketsCancelled+=n;
    }
    refundsSkipped++;continue;
   }
   if(!order.paystack_transaction_id){refundsSkipped++;continue;}
   const {data:ticketRows,error:ticketError}=await admin.from("event_tickets").select("id,status").eq("order_id",order.id);
   if(ticketError||!ticketRows){refundsSkipped++;continue;}
   if(ticketRows.length!==order.quantity||ticketRows.some((t:any)=>t.status!=="valid")){
    const {data:invalidated}=await admin.from("event_tickets").update({status:"cancelled"}).eq("order_id",order.id).eq("status","valid").select("id");
    const n=(invalidated||[]).length;if(n)await releaseInventory(order.ticket_type_id,n);
    ticketsCancelled+=n;refundsSkipped++;continue;
   }
   const amount=policy==="partial"?Math.max(1,Math.floor(Number(order.amount_subunits)*Math.min(99,Math.max(1,Number(event.refund_percent)||50))/100)):Number(order.amount_subunits);
   const refundReference="CHUKAREF-"+crypto.randomUUID().replaceAll("-","");
   const {data:existing}=await admin.from("event_ticket_refunds").select("id,status").eq("order_id",order.id).maybeSingle();
   let refund:any=null,recordError:any=null;
   if(existing&&existing.status!=="failed"){refundsSkipped++;continue;}
   if(existing){
    const result=await admin.from("event_ticket_refunds").update({refund_reference:refundReference,paystack_refund_id:null,amount_subunits:amount,status:"initiating",reason:"Event cancelled by organiser under the "+policy+" refund policy",requested_by:uid,processed_at:null,updated_at:new Date().toISOString()}).eq("id",existing.id).eq("status","failed").select("*").maybeSingle();
    refund=result.data;recordError=result.error;
   }else{
    const result=await admin.from("event_ticket_refunds").insert({order_id:order.id,event_id:eventId,order_reference:order.reference,refund_reference:refundReference,amount_subunits:amount,currency:order.currency,status:"initiating",reason:"Event cancelled by organiser under the "+policy+" refund policy",requested_by:uid}).select("*").single();
    refund=result.data;recordError=result.error;
   }
   if(recordError||!refund){refundsSkipped++;continue;}
   const {error:beginError}=await admin.rpc("begin_event_ticket_refund",{p_order_reference:order.reference});
   if(beginError){
    const {data:currentOrder}=await admin.from("event_ticket_orders").select("status").eq("id",order.id).maybeSingle();
    if(currentOrder?.status==="paid")await admin.from("event_ticket_refunds").update({status:"failed",updated_at:new Date().toISOString()}).eq("id",refund.id).eq("status","initiating");
    refundsSkipped++;continue;
   }
   try{
    const payload:any={transaction:order.paystack_transaction_id,reference:refundReference,customer_note:"Refund for cancelled Chuka Comrades event "+event.title,merchant_note:"Event cancellation refund under "+policy+" policy"};
    if(amount<Number(order.amount_subunits))payload.amount=amount;
    const response=await fetch("https://api.paystack.co/refund",{method:"POST",headers:{Authorization:"Bearer "+secret,"Content-Type":"application/json"},body:JSON.stringify(payload)});
    const result=await response.json().catch(()=>null);
    if(!response.ok||!result?.status||!result?.data)throw new Error(result?.message||"Paystack refund request failed");
    const {error:completeError}=await admin.rpc("complete_event_ticket_refund",{p_order_reference:order.reference,p_status:String(result.data.status||"pending"),p_paystack_refund_id:result.data.id==null?null:String(result.data.id)});
    if(completeError)throw completeError;
    refundsSubmitted++;
   }catch{
    // Leave the order locked for check-in and reconcile by the saved refund reference.
    refundsSubmitted++;
   }
  }
  let policyDescription=policy.replaceAll("_"," ");
  if(policy==="custom"&&event.refund_terms)policyDescription+=": "+event.refund_terms;
  if(policy==="partial")policyDescription+=" ("+Math.min(99,Math.max(1,Number(event.refund_percent)||50))+"% of eligible unused paid orders)";
  const message="This event has been cancelled by the organiser. Refund policy: "+policyDescription+". If your booking qualifies for a refund, track its status and amount in My Tickets. Paystack processing times apply. Please do not purchase another ticket for this event.";
  let notified=0;try{notified=await notifyTicketHolders(eventId,"Event cancelled: "+event.title,message,eventId);}catch{return json({success:true,event_status:"cancelled",refunds_submitted:refundsSubmitted,refunds_skipped:refundsSkipped,tickets_cancelled:ticketsCancelled,pending_orders_cancelled:pendingOrdersCancelled,notification_error:true,message:"Event cancelled. Some ticket-holder notifications could not be delivered; retry notification from the organiser workspace."},202);}
  return json({success:true,event_status:"cancelled",refund_policy:policy,refunds_submitted:refundsSubmitted,refunds_skipped:refundsSkipped,tickets_cancelled:ticketsCancelled,pending_orders_cancelled:pendingOrdersCancelled,manual_policy_orders:manualPolicyOrders,notified});
 }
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
  const {data:event,error:eventError}=await admin.from("events").insert({owner_id:uid,organizer_type:organizerType,organizer_name:organizerName,title,slug,description,category,location_scope:scope,venue,starts_at:startDate.toISOString(),ends_at:endDate?.toISOString()||null,poster_url:posterUrl,ticket_price_kes:price,is_free:isFree,refund_policy:refundPolicy,refund_percent:refundPercent,refund_deadline:refundDeadline?.toISOString()||null,refund_terms:refundTerms,status:isFree?"pending_payment":"published"}).select("id,slug,status").single();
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
  const {data:existing,error:lookupError}=await admin.from("events").select("id,owner_id,status,is_free,starts_at,ends_at,venue,refund_policy,refund_deadline,refund_percent,refund_terms").eq("id",eventId).eq("owner_id",uid).maybeSingle();
  if(lookupError||!existing)return json({error:"Event not found for this account."},404);
  if(!["published","draft"].includes(existing.status))return json({error:"This event cannot be edited while its status is "+existing.status+"."},409);
  if(existing.is_free!==isFree)return json({error:"Changing an event between free and paid is not available yet. Create a new listing instead."},400);
  const {data:defaultTicket}=await admin.from("event_ticket_types").select("id,price_kes,quantity_sold,quantity_reserved").eq("event_id",eventId).eq("is_default",true).maybeSingle();
  const {data:allTicketTypes,error:typesError}=await admin.from("event_ticket_types").select("quantity_sold,quantity_reserved").eq("event_id",eventId);
  if(typesError)return json({error:"Could not verify ticket sales before updating the event."},500);
  const hasTicketSales=(allTicketTypes||[]).some((t:any)=>Number(t.quantity_sold)>0||Number(t.quantity_reserved)>0);
  if(defaultTicket&&(Number(defaultTicket.quantity_sold)>0||Number(defaultTicket.quantity_reserved)>0)&&Number(defaultTicket.price_kes)!==price)return json({error:"The General Admission price cannot change after tickets have been sold or reserved."},409);
  if(hasTicketSales&&(existing.refund_policy!==refundPolicy||new Date(existing.refund_deadline||0).getTime()!==(refundDeadline?.getTime()||0)||Number(existing.refund_percent)!==refundPercent||String(existing.refund_terms||"")!==refundTerms))return json({error:"The refund policy cannot be changed after tickets have been sold or reserved. Contact Chuka Comrades support if a correction is required."},409);
  const {data:event,error:updateError}=await admin.from("events").update({organizer_type:organizerType,organizer_name:organizerName,title,description,category,location_scope:scope,venue,starts_at:startDate.toISOString(),ends_at:endDate?.toISOString()||null,poster_url:posterUrl,ticket_price_kes:price,refund_policy:refundPolicy,refund_percent:refundPercent,refund_deadline:refundDeadline?.toISOString()||null,refund_terms:refundTerms,updated_at:new Date().toISOString()}).eq("id",eventId).eq("owner_id",uid).select("id,slug,status").single();
  if(updateError||!event)return json({error:"Could not update this event."},500);
  if(defaultTicket)await admin.from("event_ticket_types").update({price_kes:price,updated_at:new Date().toISOString()}).eq("id",defaultTicket.id);
  const scheduleChanged=new Date(existing.starts_at).getTime()!==startDate.getTime()||new Date(existing.ends_at||0).getTime()!==(endDate?.getTime()||0)||existing.venue!==venue;
  let notified=0;
  if(scheduleChanged){try{notified=await notifyTicketHolders(eventId,"Event details changed: "+title,"The organiser has updated the event details.\nNew venue: "+venue+"\nNew start: "+startDate.toLocaleString("en-KE",{timeZone:"Africa/Nairobi"})+(endDate?"\nNew end: "+endDate.toLocaleString("en-KE",{timeZone:"Africa/Nairobi"}):"")+"\nPlease check your ticket wallet for the latest information.");}catch{return json({success:true,event,notified:0,notification_error:true,message:"Event details were saved, but some ticket-holder notifications could not be sent."},202);}}
  return json({success:true,event,requires_payment:false,notified});

 }
 return json({error:"Unknown event organiser action."},400);
});