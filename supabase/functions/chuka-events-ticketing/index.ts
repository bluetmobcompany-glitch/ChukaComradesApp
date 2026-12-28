import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";
const PROJECT="chuka-comrades-app";
const JWKS=createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const CORS={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-paystack-signature","Access-Control-Allow-Methods":"POST, GET, OPTIONS"};
const json=(d:unknown,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{...CORS,"Content-Type":"application/json"}});
const CALLBACK="https://bluetmobcompany-glitch.github.io/ChukaComradesApp/?event_ticket_payment=1#/events/tickets";
const clean=(v:unknown,max:number)=>String(v??"").trim().slice(0,max);
const secret=Deno.env.get("PAYSTACK_SECRET_KEY")||"";
const url=Deno.env.get("SUPABASE_URL")||"";
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const admin=()=>createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
async function paystack(path:string,init?:RequestInit){
 const r=await fetch("https://api.paystack.co"+path,{...init,headers:{Authorization:"Bearer "+secret,"Content-Type":"application/json",...(init?.headers||{})}});
 const j=await r.json().catch(()=>null);
 if(!r.ok||!j?.status)throw new Error(j?.message||"Paystack request failed");
 return j.data;
}
async function verifyTransaction(reference:string){return await paystack("/transaction/verify/"+encodeURIComponent(reference));}
async function verifyWebhook(raw:Uint8Array,signature:string){
 if(!secret||!signature)return false;
 const cryptoKey=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-512"},false,["sign"]);
 const digest=new Uint8Array(await crypto.subtle.sign("HMAC",cryptoKey,raw));
 const hex=[...digest].map(b=>b.toString(16).padStart(2,"0")).join("");
 if(hex.length!==signature.length)return false;
 let diff=0;for(let i=0;i<hex.length;i++)diff|=hex.charCodeAt(i)^signature.toLowerCase().charCodeAt(i);
 return diff===0;
}
async function completePaidOrder(reference:string){
 const tx=await verifyTransaction(reference);
 const db=admin();
 const {data:order,error}=await db.from("event_ticket_orders").select("id,amount_subunits,currency,status").eq("reference",reference).maybeSingle();
 if(error||!order)throw new Error("Ticket order not found");
 if(order.status==="paid"||order.status==="free")return {success:true,already_completed:true,order_id:order.id};
 if(tx.status!=="success"||tx.reference!==reference||tx.currency!==order.currency||Number(tx.amount)!==Number(order.amount_subunits))throw new Error("Verified payment does not match the ticket order");
 const {data:done,error:finishError}=await db.rpc("complete_event_ticket_order",{p_reference:reference,p_paystack_transaction_id:String(tx.id)});
 if(finishError)throw finishError;
 return {success:true,...done};
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:CORS});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 if(!url||!key||!secret)return json({error:"Event ticketing is not configured."},503);
 // Paystack webhook is authenticated with its HMAC signature, not a Firebase token.
 if(req.headers.has("x-paystack-signature")){
  const raw=new Uint8Array(await req.arrayBuffer());
  const signature=req.headers.get("x-paystack-signature")||"";
  if(!await verifyWebhook(raw,signature))return json({error:"Invalid webhook signature"},401);
  let payload:any;try{payload=JSON.parse(new TextDecoder().decode(raw));}catch{return json({error:"Invalid webhook payload"},400);}
  const reference=clean(payload?.data?.reference,100);
  if(payload?.event==="charge.success"&&reference.startsWith("events-tkt-")){
   try{await completePaidOrder(reference);}catch(e){return json({error:e instanceof Error?e.message:"Could not complete ticket order"},500);}
  }
  return json({received:true});
 }
 const token=(req.headers.get("Authorization")||"").match(/^Bearer\s+(.+)$/i)?.[1];
 if(!token)return json({error:"Sign in first"},401);
 let claims:any;
 try{claims=(await jwtVerify(token,JWKS,{issuer:"https://securetoken.google.com/"+PROJECT,audience:PROJECT,algorithms:["RS256"],clockTolerance:5})).payload;if(typeof claims.sub!=="string")throw new Error("Missing subject");}
 catch{return json({error:"Your session is invalid or expired. Sign in again."},401);}
 const uid=claims.sub as string,email=clean(claims.email,160),db=admin();
 let body:any;try{body=await req.json();}catch{return json({error:"Invalid request"},400);}
 try{
  if(body.action==="list_banks"){
   const banks=await paystack("/bank?currency=KES&perPage=100");
   return json({success:true,banks:(banks||[]).map((b:any)=>({name:b.name,code:b.code})).filter((b:any)=>b.name&&b.code)});
  }
  if(body.action==="setup_payout"){
   if(!email)return json({error:"Add an email to your Chuka Comrades account before setting up payouts."},400);
   const businessName=clean(body.business_name,100),bankCode=clean(body.bank_code,30),accountNumber=clean(body.account_number,30);
   if(businessName.length<2||!bankCode||!/^[0-9]{5,20}$/.test(accountNumber))return json({error:"Enter the organiser name, bank and valid account number."},400);
   const {data:existing}=await db.from("event_organizer_payouts").select("owner_id,account_last4,account_name,bank_name").eq("owner_id",uid).maybeSingle();
   if(existing)return json({error:"A payout account is already configured. Contact Chuka Comrades support to change it."},409);
   const resolved=await paystack("/bank/resolve?account_number="+encodeURIComponent(accountNumber)+"&bank_code="+encodeURIComponent(bankCode));
   const resolvedName=clean(resolved.account_name,120);
   if(resolvedName.length<2)return json({error:"Paystack could not verify the bank account holder. Check the bank and account number."},400);
   const result=await paystack("/subaccount",{method:"POST",body:JSON.stringify({business_name:businessName,bank_code:bankCode,account_number:accountNumber,percentage_charge:5,currency:"KES",primary_contact_email:email})});
   const sub=result.subaccount_code;
   if(!sub)return json({error:"Paystack did not return a payout account code."},502);
   const details=result.details||{};
   const accountName=clean(details.account_name||result.account_name||resolvedName,120);
   const bankName=clean(details.bank_name||body.bank_name,120);
   const {error:saveError}=await db.from("event_organizer_payouts").insert({owner_id:uid,subaccount_code:sub,business_name:businessName,bank_code:bankCode,bank_name:bankName,account_last4:accountNumber.slice(-4),account_name:accountName,commission_percent:5,status:"active"});
   if(saveError)return json({error:"Paystack created the payout account, but saving its setup failed. Contact support before creating another account."},500);
   return json({success:true,payout:{business_name:businessName,bank_name:bankName,account_last4:accountNumber.slice(-4),account_name:accountName,commission_percent:5,fees_paid_by:"organiser"}});
  }
  if(body.action==="get_payout"){
   const {data:payout}=await db.from("event_organizer_payouts").select("business_name,bank_name,account_last4,account_name,commission_percent,status").eq("owner_id",uid).maybeSingle();
   return json({success:true,payout:payout||null});
  }
  if(body.action==="create_ticket_type"){
   const eventId=clean(body.event_id,50),name=clean(body.name,80),description=clean(body.description,500);
   const price=Number(body.price_kes),capacity=body.quantity_total===""||body.quantity_total==null?null:Number(body.quantity_total);
   if(name.length<2||!Number.isFinite(price)||price<0||price>1000000||(capacity!==null&&(!Number.isInteger(capacity)||capacity<1||capacity>100000)))return json({error:"Check the ticket name, price and quantity."},400);
   const {data:event}=await db.from("events").select("id,owner_id,is_free,status").eq("id",eventId).eq("owner_id",uid).maybeSingle();
   if(!event||event.status!=="published")return json({error:"Published event not found for this account."},404);
   if((event.is_free&&price!==0)||(!event.is_free&&price<=0))return json({error:"Ticket price must match the event's free or paid entry type."},400);
   if(!event.is_free){const {data:payout}=await db.from("event_organizer_payouts").select("status").eq("owner_id",uid).maybeSingle();if(!payout||payout.status!=="active")return json({error:"Set up your payout bank account before adding paid ticket types."},409);}
   const {data:type,error}=await db.from("event_ticket_types").insert({event_id:eventId,name,description,price_kes:price,quantity_total:capacity,is_default:false,is_active:true}).select("id,name,price_kes,quantity_total,quantity_sold,quantity_reserved").single();
   if(error||!type)return json({error:"Could not add this ticket type. Ticket names must be unique within the event."},500);
   return json({success:true,ticket_type:type});
  }
  if(body.action==="purchase_ticket"){
   if(!email)return json({error:"Add an email to your Chuka Comrades account before booking."},400);
   const ticketTypeId=clean(body.ticket_type_id,50),quantity=Number(body.quantity),buyerName=clean(body.buyer_name,120);
   if(!/^[0-9a-f-]{36}$/i.test(ticketTypeId)||!Number.isInteger(quantity)||quantity<1||quantity>10||buyerName.length<2)return json({error:"Enter your name and choose between 1 and 10 tickets."},400);
   const {data:type,error:typeError}=await db.from("event_ticket_types").select("id,event_id,name,price_kes,is_active").eq("id",ticketTypeId).eq("is_active",true).maybeSingle();
   if(typeError||!type)return json({error:"This ticket type is no longer available."},404);
   const {data:event}=await db.from("events").select("id,title,owner_id,is_free,status").eq("id",type.event_id).eq("status","published").maybeSingle();
   if(!event)return json({error:"This event is no longer available."},404);
   let payout:any=null;
   if(!event.is_free){const {data:p}=await db.from("event_organizer_payouts").select("subaccount_code,status").eq("owner_id",event.owner_id).maybeSingle();payout=p;if(!payout||payout.status!=="active")return json({error:"The organiser has not completed payout setup. Ticket checkout is temporarily unavailable."},409);}
   const reference="events-tkt-"+crypto.randomUUID().replaceAll("-","");
   const {data:reserved,error:reserveError}=await db.rpc("reserve_event_ticket_order",{p_event_id:event.id,p_ticket_type_id:ticketTypeId,p_buyer_id:uid,p_buyer_name:buyerName,p_buyer_email:email,p_quantity:quantity,p_reference:reference});
   if(reserveError)return json({error:reserveError.message||"Could not reserve the selected tickets."},409);
   if(Number(reserved.amount_subunits)===0){
    const {data:done,error:finishError}=await db.rpc("complete_event_ticket_order",{p_reference:reference,p_paystack_transaction_id:null});
    if(finishError)return json({error:"Free tickets were reserved but need a retry. Contact support with reference "+reference},500);
    return json({success:true,free:true,reference,ticket_codes:done.ticket_codes||[]});
   }
   try{
    const checkout=await paystack("/transaction/initialize",{method:"POST",body:JSON.stringify({email,amount:reserved.amount_subunits,currency:"KES",reference,callback_url:CALLBACK,subaccount:payout.subaccount_code,bearer:"subaccount",metadata:{event_id:event.id,order_id:reserved.order_id,buyer_id:uid,payment_type:"event_ticket"}})});
    if(!checkout.authorization_url)throw new Error("Paystack did not return a checkout URL");
    return json({success:true,free:false,reference,authorization_url:checkout.authorization_url,amount_subunits:reserved.amount_subunits});
   }catch(e){
    await db.rpc("cancel_event_ticket_order",{p_reference:reference,p_status:"failed"});
    throw e;
   }
  }
  if(body.action==="verify_ticket_purchase"){
   const reference=clean(body.reference,100);
   if(!/^events-tkt-[A-Za-z0-9-]{12,80}$/.test(reference))return json({error:"Invalid ticket payment reference."},400);
   const {data:order}=await db.from("event_ticket_orders").select("id,buyer_id,status,amount_subunits").eq("reference",reference).eq("buyer_id",uid).maybeSingle();
   if(!order)return json({error:"Ticket order was not found for this account."},404);
   if(order.status==="paid"||order.status==="free"){
    const {data:tickets}=await db.from("event_tickets").select("ticket_code,status").eq("order_id",order.id);
    return json({success:true,already_completed:true,tickets:tickets||[]});
   }
   const tx=await verifyTransaction(reference);
   if(tx.status!=="success"){
    if(["failed","abandoned"].includes(tx.status))await db.rpc("cancel_event_ticket_order",{p_reference:reference,p_status:"failed"});
    return json({error:"Payment is not yet confirmed. Do not pay again; refresh your tickets shortly."},409);
   }
   if(tx.reference!==reference||tx.currency!=="KES"||Number(tx.amount)!==Number(order.amount_subunits))return json({error:"The verified payment does not match this ticket order. Contact support."},409);
   const {data:done,error:finishError}=await db.rpc("complete_event_ticket_order",{p_reference:reference,p_paystack_transaction_id:String(tx.id)});
   if(finishError)return json({error:"Payment verified but ticket issuing needs a retry. Do not pay again."},500);
   const {data:tickets}=await db.from("event_tickets").select("ticket_code,status").eq("order_id",order.id);
   return json({success:true,...done,tickets:tickets||[]});
  }
  if(body.action==="event_report"){
   const eventId=clean(body.event_id,50);
   const {data:event,error:eventError}=await db.from("events").select("id,title,slug,venue,starts_at,status,is_free,ticket_price_kes,views_count").eq("id",eventId).eq("owner_id",uid).maybeSingle();
   if(eventError||!event)return json({error:"Event not found for this organiser account."},404);
   const {data:orders,error:ordersError}=await db.from("event_ticket_orders").select("id,reference,buyer_name,buyer_email,quantity,amount_subunits,currency,status,created_at,event_ticket_types(name,price_kes),event_tickets(id,ticket_code,status,created_at)").eq("event_id",eventId).in("status",["paid","free","refund_pending","refunded"]).order("created_at",{ascending:false});
   if(ordersError)return json({error:"Could not load event sales."},500);
   const {data:refunds,error:refundError}=await db.from("event_ticket_refunds").select("id,order_id,order_reference,refund_reference,amount_subunits,currency,status,reason,created_at,processed_at").eq("event_id",eventId).order("created_at",{ascending:false});
   if(refundError)return json({error:"Could not load event refunds."},500);
   return json({success:true,event,orders:orders||[],refunds:refunds||[]});
  }
  if(body.action==="request_refund"){
   const orderId=clean(body.order_id,50),reason=clean(body.reason,300);
   const {data:order,error:orderError}=await db.from("event_ticket_orders").select("id,event_id,reference,buyer_name,buyer_email,quantity,amount_subunits,currency,status,paystack_transaction_id").eq("id",orderId).maybeSingle();
   if(orderError||!order)return json({error:"Ticket order not found."},404);
   const {data:event}=await db.from("events").select("id,title,owner_id").eq("id",order.event_id).eq("owner_id",uid).maybeSingle();
   if(!event)return json({error:"You cannot refund an order for an event you do not manage."},403);
   if(order.status!=="paid"||!order.paystack_transaction_id)return json({error:"Only completed paid orders can be refunded."},409);
   const {data:tickets,error:ticketsError}=await db.from("event_tickets").select("id,status").eq("order_id",order.id);
   if(ticketsError)throw ticketsError;
   if(!tickets||tickets.length!==order.quantity||tickets.some((t:any)=>t.status!=="valid"))return json({error:"A refund is only available when every ticket in this order is unused and has not been checked in."},409);
   const {data:existing}=await db.from("event_ticket_refunds").select("id,status,refund_reference").eq("order_id",order.id).maybeSingle();
   if(existing&&existing.status!=="failed")return json({success:true,already_requested:true,refund:existing});
   const refundReference="CHUKAREF-"+crypto.randomUUID().replaceAll("-","");
   let refund:any=null,recordError:any=null;
   if(existing){
    const result=await db.from("event_ticket_refunds").update({refund_reference:refundReference,paystack_refund_id:null,status:"initiating",reason,requested_by:uid,processed_at:null,updated_at:new Date().toISOString()}).eq("id",existing.id).select("*").single();
    refund=result.data;recordError=result.error;
   }else{
    const result=await db.from("event_ticket_refunds").insert({order_id:order.id,event_id:event.id,order_reference:order.reference,refund_reference:refundReference,amount_subunits:order.amount_subunits,currency:order.currency,status:"initiating",reason,requested_by:uid}).select("*").single();
    refund=result.data;recordError=result.error;
   }
   if(recordError||!refund)return json({error:"Could not create the refund record. No refund was sent."},500);
   const {error:beginError}=await db.rpc("begin_event_ticket_refund",{p_order_reference:order.reference});
   if(beginError){
    if(existing)await db.from("event_ticket_refunds").update({status:"failed",updated_at:new Date().toISOString()}).eq("id",refund.id);
    else await db.from("event_ticket_refunds").delete().eq("id",refund.id);
    return json({error:beginError.message||"Tickets have already been used and cannot be refunded."},409);
   }
   try{
    const result=await paystack("/refund",{method:"POST",body:JSON.stringify({transaction:order.paystack_transaction_id,reference:refundReference,customer_note:"Refund for Chuka Comrades event ticket order "+order.reference,merchant_note:"Organiser-approved full ticket order refund: "+reason})});
    const status=String(result.status||"pending");
    const {data:updated,error:updateError}=await db.rpc("complete_event_ticket_refund",{p_order_reference:order.reference,p_status:status,p_paystack_refund_id:result.id==null?null:String(result.id)});
    if(updateError)throw updateError;
    return json({success:true,refund:{...refund,status:updated?.refund_status||status,refund_id:result.id},order_status:updated?.order_status});
   }catch(e){
    return json({success:true,error:"Paystack did not return a final response. The saved refund request must be checked before retrying.",refund_reference:refundReference,needs_status_check:true},202);
   }
  }
  if(body.action==="sync_refund"){
   const refundReference=clean(body.refund_reference,64);
   const {data:refund}=await db.from("event_ticket_refunds").select("order_reference,refund_reference,event_id").eq("refund_reference",refundReference).maybeSingle();
   if(!refund)return json({error:"Refund record not found."},404);
   const {data:event}=await db.from("events").select("id").eq("id",refund.event_id).eq("owner_id",uid).maybeSingle();
   if(!event)return json({error:"You cannot view this refund."},403);
   const found=await paystack("/refund?reference="+encodeURIComponent(refundReference));
   const item=Array.isArray(found)?found[0]:null;
   if(!item)return json({error:"Paystack has not returned this refund yet. Check again shortly."},409);
   const {data:updated,error:updateError}=await db.rpc("complete_event_ticket_refund",{p_order_reference:refund.order_reference,p_status:String(item.status||"pending"),p_paystack_refund_id:item.id==null?null:String(item.id)});
   if(updateError)throw updateError;
   return json({success:true,refund:{...refund,status:updated?.refund_status||item.status,refund_id:item.id},order_status:updated?.order_status});
  }
  if(body.action==="event_attendees"){
   const eventId=clean(body.event_id,50);
   const {data:event,error:eventError}=await db.from("events").select("id,title,slug,venue,starts_at,status").eq("id",eventId).eq("owner_id",uid).maybeSingle();
   if(eventError||!event)return json({error:"Event not found for this organiser account."},404);
   const {data:orders,error:ordersError}=await db.from("event_ticket_orders").select("id,buyer_name,buyer_email,quantity,created_at,event_ticket_types(name),event_tickets(id,ticket_code,status,created_at)").eq("event_id",eventId).in("status",["paid","free"]).order("created_at",{ascending:false});
   if(ordersError)return json({error:"Could not load the attendee list."},500);
   return json({success:true,event,attendees:orders||[]});
  }
  if(body.action==="checkin_ticket"){
   const code=clean(body.ticket_code,80).toUpperCase();
   if(!/^CHUKA-[A-F0-9]{32}$/.test(code))return json({error:"Enter or scan a valid Chuka ticket QR code."},400);
   const {data:result,error:redeemError}=await db.rpc("redeem_event_ticket",{p_ticket_code:code,p_organizer_id:uid});
   if(redeemError)return json({error:redeemError.message||"Could not verify this ticket."},409);
   return json(result);
  }
  if(body.action==="my_tickets"){
   const {data:tickets,error}=await db.from("event_tickets").select("id,ticket_code,status,created_at,events!inner(id,title,venue,starts_at,poster_url,status),event_ticket_types(name,price_kes),event_ticket_orders!inner(status,event_ticket_refunds(status,amount_subunits))").eq("holder_id",uid).order("created_at",{ascending:false});
   if(error)return json({error:"Could not load your tickets."},500);
   return json({success:true,tickets:tickets||[]});
  }
  return json({error:"Unknown event ticketing action."},400);
 }catch(e){return json({error:e instanceof Error?e.message:"Event ticketing request failed."},500);}
});