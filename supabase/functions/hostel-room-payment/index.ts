import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "https://esm.sh/jose@5";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const jwks=createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
async function authenticate(req:Request){
 const token=req.headers.get("Authorization")?.replace(/^Bearer\\s+/i,"");
 if(!token)throw new Error("Sign in is required.");
 const {payload}=await jwtVerify(token,jwks,{issuer:"https://securetoken.google.com/chuka-comrades-app",audience:"chuka-comrades-app"});
 if(!payload.sub)throw new Error("Invalid account token.");
 return String(payload.sub);
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 try{
  if(req.method!=="POST")throw new Error("POST is required.");
  const uid=await authenticate(req);
  const secret=Deno.env.get("PAYSTACK_SECRET_KEY");
  if(!secret)throw new Error("PAYSTACK_SECRET_KEY is missing from Supabase Edge Function secrets.");
  const {action,roomId,reference}=await req.json();
  if(action==="initialize"){
   if(!roomId)throw new Error("Room ID is required.");
   const {data:room}=await db.from("hostel_rooms").select("id,room_type_id").eq("id",roomId).maybeSingle();
   if(!room)throw new Error("Room was not found.");
   const {data:type}=await db.from("hostel_room_types").select("hostel_id").eq("id",room.room_type_id).maybeSingle();
   const {data:hostel}=await db.from("landlord_hostels").select("landlord_id").eq("id",type?.hostel_id||"").maybeSingle();
   if(hostel?.landlord_id!==uid)throw new Error("You do not own this room.");
   const {data:charge}=await db.from("room_listing_charges").select("*").eq("room_id",roomId).eq("landlord_id",uid).maybeSingle();
   if(!charge)throw new Error("Room listing charge was not found.");
   if(charge.status==="free"||charge.status==="paid")return Response.json({success:true,alreadyPaid:true},{headers:cors});
   if(charge.status!=="pending"||Number(charge.amount_kes)!==200)throw new Error("This room listing charge is not payable.");
   const {data:profile}=await db.from("landlord_profiles").select("email").eq("id",uid).maybeSingle();
   if(!profile?.email)throw new Error("Add an email address to your landlord profile before paying.");
   const ref="CHUKA_ROOM_"+crypto.randomUUID().replaceAll("-","");
   const response=await fetch("https://api.paystack.co/transaction/initialize",{method:"POST",headers:{Authorization:`Bearer ${secret}`,"Content-Type":"application/json"},body:JSON.stringify({email:profile.email,amount:20000,currency:"KES",reference:ref,callback_url:"https://bluetmobcompany-glitch.github.io/ChukaComradesApp/?room_payment=1",metadata:{room_id:roomId,landlord_id:uid,charge_id:charge.id,purpose:"room_listing"}})});
   const result=await response.json();
   if(!response.ok||!result.status||!result.data?.authorization_url)throw new Error(result.message||"Paystack could not start checkout.");
   const {error}=await db.from("room_listing_charges").update({paystack_reference:ref,updated_at:new Date().toISOString()}).eq("id",charge.id);
   if(error)throw error;
   return Response.json({success:true,authorizationUrl:result.data.authorization_url},{headers:cors});
  }
  if(action==="verify"){
   if(!reference)throw new Error("Payment reference is required.");
   const {data:charge}=await db.from("room_listing_charges").select("*").eq("paystack_reference",reference).eq("landlord_id",uid).maybeSingle();
   if(!charge)throw new Error("Payment record was not found.");
   const response=await fetch("https://api.paystack.co/transaction/verify/"+encodeURIComponent(reference),{headers:{Authorization:`Bearer ${secret}`}});
   const result=await response.json();
   if(!response.ok||!result.status||result.data?.status!=="success"||Number(result.data?.amount)!==20000||result.data?.currency!=="KES")throw new Error("Paystack has not confirmed this KSh 200 payment.");
   const {error:chargeError}=await db.from("room_listing_charges").update({status:"paid",paid_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",charge.id);
   if(chargeError)throw chargeError;
   const {error:roomError}=await db.from("hostel_rooms").update({listing_status:"published",updated_at:new Date().toISOString()}).eq("id",charge.room_id);
   if(roomError)throw roomError;
   return Response.json({success:true,message:"Room listing payment verified. The room is now published."},{headers:cors});
  }
  throw new Error("Unknown payment action.");
 }catch(error){
  return Response.json({success:false,error:error instanceof Error?error.message:"Payment request failed."},{status:400,headers:cors});
 }
});
