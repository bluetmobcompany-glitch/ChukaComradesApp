import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";
const PROJECT="chuka-comrades-app";
const JWKS=createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const CORS={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(d:unknown,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{...CORS,"Content-Type":"application/json"}});
const CALLBACK="https://bluetmobcompany-glitch.github.io/ChukaComradesApp/?club_payment=1#/clubs";
const CATEGORIES=["Academic","Technology","Sports","Religious","Cultural","Social","Environment","Entrepreneurship","Arts & Media","Other"];
async function verify(reference:string,secret:string){const r=await fetch("https://api.paystack.co/transaction/verify/"+encodeURIComponent(reference),{headers:{Authorization:"Bearer "+secret}});const j=await r.json().catch(()=>null);if(!r.ok||!j?.status||!j?.data)throw new Error(j?.message||"Paystack verification failed");return j.data;}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:CORS});if(req.method!=="POST")return json({error:"Method not allowed"},405);
 const token=(req.headers.get("Authorization")||"").match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return json({error:"Sign in first"},401);
 let claims:any;try{claims=(await jwtVerify(token,JWKS,{issuer:"https://securetoken.google.com/"+PROJECT,audience:PROJECT,algorithms:["RS256"],clockTolerance:5})).payload;if(typeof claims.sub!=="string"||claims.role!=="authenticated")throw 0;}catch{return json({error:"Your session is invalid or expired. Sign in again."},401);}
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),secret=Deno.env.get("PAYSTACK_SECRET_KEY");if(!url||!key||!secret)return json({error:"Club payments are not configured."},503);
 const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});let body:any;try{body=await req.json();}catch{return json({error:"Invalid request"},400);}
 const uid=claims.sub as string,email=typeof claims.email==="string"?claims.email:"";if(!email)return json({error:"Your account needs an email address for checkout."},400);
 if(body.action==="initialize_registration"){
  const c=body.club||{},name=String(c.name||"").trim(),description=String(c.description||"").trim(),slug=String(c.slug||"").trim().toLowerCase(),category=String(c.category||"");
  const feeType=c.membership_fee_type==="paid"?"paid":"free",fee=feeType==="paid"?Number(c.membership_fee_kes):0,wa=String(c.contact_whatsapp||"").replace(/\D/g,"");
  if(name.length<3||name.length>100||description.length<20||description.length>2500||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||!CATEGORIES.includes(category))return json({error:"Check the club name, description, URL and category."},400);
  if(feeType==="paid"&&(!Number.isFinite(fee)||fee<=0||fee>100000))return json({error:"Enter a valid membership fee."},400);
  if(wa&&!/^254[17][0-9]{8}$/.test(wa))return json({error:"Use WhatsApp format 2547XXXXXXXX."},400);
  const {data:existing}=await admin.from("clubs").select("id").eq("slug",slug).maybeSingle();if(existing)return json({error:"That club profile URL is already in use."},409);
  const {data:club,error:ce}=await admin.from("clubs").insert({owner_id:uid,name,acronym:String(c.acronym||"").slice(0,20),slug,description,purpose:String(c.purpose||"").slice(0,1500),category,campus_location:String(c.campus_location||"Chuka University").slice(0,120),contact_email:String(c.contact_email||email).slice(0,160),contact_whatsapp:wa||null,joining_method:c.joining_method==="approval"?"approval":"instant",membership_fee_type:feeType,membership_fee_kes:fee,status:"pending_payment"}).select("id").single();
  if(ce||!club)return json({error:"Could not create club registration. Try again."},500);
  const ref="clubs-reg-"+crypto.randomUUID().replaceAll("-","");
  const {error:pe}=await admin.from("club_payments").insert({club_id:club.id,owner_id:uid,payment_type:"registration",reference:ref,amount_subunits:160000,status:"pending"});
  if(pe){await admin.from("clubs").delete().eq("id",club.id);return json({error:"Could not create payment record."},500);}
  const r=await fetch("https://api.paystack.co/transaction/initialize",{method:"POST",headers:{Authorization:"Bearer "+secret,"Content-Type":"application/json"},body:JSON.stringify({email,amount:160000,currency:"KES",reference:ref,callback_url:CALLBACK,metadata:{user_id:uid,club_id:club.id,payment_type:"club_registration"}})});
  const j=await r.json().catch(()=>null);if(!r.ok||!j?.status||!j?.data?.authorization_url){await admin.from("club_payments").update({status:"failed"}).eq("reference",ref);return json({error:j?.message||"Could not start Paystack checkout."},502);}
  await admin.from("club_payments").update({authorization_url:j.data.authorization_url,access_code:j.data.access_code}).eq("reference",ref);
  return json({success:true,authorization_url:j.data.authorization_url,reference:ref});
 }
 if(body.action==="initialize_renewal"){
  const clubId=String(body.club_id||"");const {data:club}=await admin.from("clubs").select("id").eq("id",clubId).eq("owner_id",uid).maybeSingle();if(!club)return json({error:"Club not found for this account."},404);
  const ref="clubs-renew-"+crypto.randomUUID().replaceAll("-","");
  const {error:pe}=await admin.from("club_payments").insert({club_id:club.id,owner_id:uid,payment_type:"renewal",reference:ref,amount_subunits:150000,status:"pending"});if(pe)return json({error:"Could not create renewal payment."},500);
  const r=await fetch("https://api.paystack.co/transaction/initialize",{method:"POST",headers:{Authorization:"Bearer "+secret,"Content-Type":"application/json"},body:JSON.stringify({email,amount:150000,currency:"KES",reference:ref,callback_url:CALLBACK,metadata:{user_id:uid,club_id:club.id,payment_type:"club_renewal"}})});
  const j=await r.json().catch(()=>null);if(!r.ok||!j?.status||!j?.data?.authorization_url){await admin.from("club_payments").update({status:"failed"}).eq("reference",ref);return json({error:j?.message||"Could not start renewal checkout."},502);}
  await admin.from("club_payments").update({authorization_url:j.data.authorization_url,access_code:j.data.access_code}).eq("reference",ref);return json({success:true,authorization_url:j.data.authorization_url,reference:ref});
 }
 if(body.action==="verify_registration"||body.action==="verify_renewal"){
  const ref=String(body.reference||"").trim();if(!/^clubs-(reg|renew)-[A-Za-z0-9-]{12,80}$/.test(ref))return json({error:"Invalid payment reference."},400);
  const {data:p}=await admin.from("club_payments").select("reference,club_id,owner_id,payment_type,amount_subunits,currency,status").eq("reference",ref).eq("owner_id",uid).maybeSingle();if(!p)return json({error:"Payment not found for this account."},404);
  if(p.status==="paid")return json({success:true,already_completed:true});if(p.status!=="pending")return json({error:"This payment is no longer pending."},409);
  const tx=await verify(ref,secret);if(tx.status!=="success"||tx.reference!==ref||tx.currency!==p.currency||Number(tx.amount)!==Number(p.amount_subunits))return json({error:"Paystack payment does not match the expected amount."},409);
  const {data:done,error}=await admin.rpc("complete_club_platform_payment",{p_reference:ref});if(error)return json({error:"Payment verified but activation needs a retry. Do not pay again."},500);return json({success:true,...done});
 }
 return json({error:"Unknown payment action."},400);
});