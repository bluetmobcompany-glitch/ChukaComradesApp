import { createClient } from 'npm:@supabase/supabase-js@2.90.0'
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@5.9.6'

const PROJECT='chuka-comrades-app'
const JWKS=createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'))
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'}
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...CORS,'Content-Type':'application/json'}})
const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}})
const normalize=(s:string)=>s.trim()
async function identity(req:Request){
 const token=(req.headers.get('authorization')||'').match(/^Bearer\s+(.+)$/i)?.[1]
 if(!token)throw new Error('Sign in to continue.')
 const {payload}=await jwtVerify(token,JWKS,{issuer:'https://securetoken.google.com/'+PROJECT,audience:PROJECT,algorithms:['RS256']})
 if(!payload.sub)throw new Error('Invalid account.')
 return {uid:String(payload.sub),email:typeof payload.email==='string'?payload.email.trim().toLowerCase():'',verified:payload.email_verified===true}
}
async function paystackVerify(reference:string,secret:string){const r=await fetch('https://api.paystack.co/transaction/verify/'+encodeURIComponent(reference),{headers:{Authorization:'Bearer '+secret}});const j=await r.json().catch(()=>null);if(!r.ok||!j?.status||!j?.data)throw new Error(j?.message||'Paystack verification failed.');return j.data}
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:CORS})
 if(req.method!=='POST')return json({error:'POST required.'},405)
 try{
  const user=await identity(req);const body=await req.json();const action=String(body.action||'')
  if(action==='profile'){
   const {data,error}=await admin.from('cpl_player_profiles').select('*').eq('firebase_uid',user.uid).maybeSingle();if(error)throw error
   const {data:season}=await admin.from('cpl_seasons').select('id,name,registration_opens_on,registration_closes_on,status,is_current,player_registration_fee').eq('is_current',true).maybeSingle()
   let registration=null
   if(season){const r=await admin.from('cpl_player_season_registrations').select('id,season_id,team_id,fee_kes,status,registered_at,paid_at,cpl_competition_teams(id,name,division)').eq('player_uid',user.uid).eq('season_id',season.id).maybeSingle();if(r.error)throw r.error;registration=r.data}
   const {data:teams,error:teamsError}=await admin.from('cpl_competition_teams').select('id,name,division,status').eq('season_id',season?.id||'00000000-0000-0000-0000-000000000000').eq('status','active').order('name')
   if(teamsError)throw teamsError
   const {data:payments,error:paymentsError}=await admin.from('cpl_player_payments').select('id,registration_id,amount_kes,reference,status,payer_role,created_at,paid_at').eq('player_uid',user.uid).order('created_at',{ascending:false}).limit(20)
   if(paymentsError)throw paymentsError
   return json({profile:data,season,registration,teams:teams||[],payments:payments||[]})
  }
  if(action==='register'){
   if(!user.verified||!user.email)throw new Error('Verify your email address before player registration.')
   const fullName=normalize(String(body.full_name||''));const phone=normalize(String(body.phone||''));const position=normalize(String(body.position||''));const teamId=String(body.team_id||'')
   if(fullName.length<3||fullName.length>100)throw new Error('Enter your full name.')
   if(!/^\+?[0-9]{9,15}$/.test(phone.replace(/[\s()-]/g,'')))throw new Error('Enter a valid phone number.')
   const {data:season,error:seasonError}=await admin.from('cpl_seasons').select('id,name,status,is_current,registration_opens_on,registration_closes_on,player_registration_fee').eq('is_current',true).maybeSingle()
   if(seasonError)throw seasonError;if(!season||!['active','upcoming'].includes(season.status))throw new Error('Player registration is not open for the current season.')
   const today=new Date(Date.now()+3*60*60*1000).toISOString().slice(0,10)
   if(season.registration_opens_on&&today<season.registration_opens_on)throw new Error('Player registration has not opened yet.')
   if(season.registration_closes_on&&today>season.registration_closes_on)throw new Error('Player registration is closed for this season.')
   const {data:team,error:teamError}=await admin.from('cpl_competition_teams').select('id,name,status,season_id').eq('id',teamId).eq('season_id',season.id).eq('status','active').maybeSingle()
   if(teamError)throw teamError;if(!team)throw new Error('Choose an active club in the current season.')
   const fee=Number(season.player_registration_fee??100);if(!Number.isInteger(fee)||fee<0)throw new Error('The season player fee is not configured correctly.')
   const {error:profileError}=await admin.from('cpl_player_profiles').upsert({firebase_uid:user.uid,email:user.email,full_name:fullName,phone,preferred_position:position,updated_at:new Date().toISOString()},{onConflict:'firebase_uid'})
   if(profileError)throw profileError
   const {data:registration,error}=await admin.from('cpl_player_season_registrations').insert({player_uid:user.uid,season_id:season.id,team_id:team.id,fee_kes:fee,status:fee===0?'paid':'pending_payment',paid_at:fee===0?new Date().toISOString():null}).select('id').single()
   if(error){if(error.code==='23505')throw new Error('You already have a player registration for this season.');throw error}
   return json({success:true,registration_id:registration.id,fee_kes:fee,season:season.name,team:team.name})
  }
  if(action==='initialize_payment'){
   if(!user.verified)throw new Error('Verify your email address before making a CPL player payment.')
   const secret=Deno.env.get('PAYSTACK_SECRET_KEY');if(!secret)throw new Error('Paystack is not configured on CPL payments.')
   const registrationId=String(body.registration_id||'')
   const {data:registration,error}=await admin.from('cpl_player_season_registrations').select('id,player_uid,season_id,team_id,fee_kes,status,cpl_competition_teams!inner(id,name)').eq('id',registrationId).maybeSingle()
   if(error)throw error;if(!registration)throw new Error('Player registration was not found.')
   let payerRole:'player'|'coach'='player'
   if(registration.player_uid!==user.uid){
    const {data:assignment,error:assignmentError}=await admin.from('cpl_role_assignments').select('id,team_id,role,active').eq('firebase_uid',user.uid).eq('role','coach').eq('active',true).eq('team_id',registration.team_id).maybeSingle()
    if(assignmentError)throw assignmentError;if(!assignment)throw new Error('Only the assigned Coach for this player’s club can pay on their behalf.')
    payerRole='coach'
   }
   if(registration.status==='paid'||registration.status==='approved')return json({success:true,already_paid:true})
   if(registration.status!=='pending_payment')throw new Error('This registration is not payable.')
   const {data:profile}=await admin.from('cpl_player_profiles').select('email').eq('firebase_uid',registration.player_uid).maybeSingle()
   const email=payerRole==='player'?user.email:profile?.email
   if(!email)throw new Error('A valid player email is required for payment checkout.')
   const {data:prior}=await admin.from('cpl_player_payments').select('id,status').eq('registration_id',registration.id).eq('status','pending').limit(1).maybeSingle()
   if(prior){const {data:existing}=await admin.from('cpl_player_payments').select('reference,authorization_url').eq('id',prior.id).maybeSingle();if(existing?.authorization_url)return json({success:true,authorization_url:existing.authorization_url,reference:existing.reference,resumed:true});throw new Error('A checkout is already pending. Refresh or contact the Treasurer before retrying.')}
   const amount=Number(registration.fee_kes);if(!Number.isInteger(amount)||amount<0)throw new Error('Invalid registration fee.')
   if(amount===0)return json({success:true,already_paid:true})
   const reference='CPL-PLAYER-'+crypto.randomUUID().replaceAll('-','')
   const {data:payment,error:paymentError}=await admin.from('cpl_player_payments').insert({registration_id:registration.id,player_uid:registration.player_uid,payer_uid:user.uid,payer_role: payerRole,amount_kes:amount,amount_subunits:amount*100,reference,status:'pending'}).select('id').single()
   if(paymentError)throw paymentError
   const result=await fetch('https://api.paystack.co/transaction/initialize',{method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify({email,amount:amount*100,currency:'KES',reference,callback_url:'https://bluetmobcompany-glitch.github.io/ChukaComradesApp/?cpl_player_payment=1#'+(payerRole==='coach'?'/cpl/coach/players':'/cpl/player'),metadata:{purpose:'cpl_player_registration',player_uid:registration.player_uid,registration_id:registration.id,payer_uid:user.uid,payer_role:payerRole,team_id:registration.team_id,season_id:registration.season_id}})})
   const data=await result.json().catch(()=>null)
   if(!result.ok||!data?.status||!data?.data?.authorization_url){await admin.from('cpl_player_payments').update({status:'failed'}).eq('id',payment.id);throw new Error(data?.message||'Could not start Paystack checkout.')}
   await admin.from('cpl_player_payments').update({authorization_url:data.data.authorization_url}).eq('id',payment.id)
   return json({success:true,authorization_url:data.data.authorization_url,reference})
  }
  if(action==='verify_payment'){
   const secret=Deno.env.get('PAYSTACK_SECRET_KEY');if(!secret)throw new Error('Paystack is not configured.')
   const reference=String(body.reference||'').trim()
   const {data:payment,error}=await admin.from('cpl_player_payments').select('id,registration_id,player_uid,payer_uid,amount_subunits,amount_kes,currency,status').eq('reference',reference).maybeSingle()
   if(error)throw error;if(!payment)throw new Error('Payment reference not found.')
   if(payment.player_uid!==user.uid&&payment.payer_uid!==user.uid){
    const {data:registration}=await admin.from('cpl_player_season_registrations').select('team_id').eq('id',payment.registration_id).maybeSingle()
    const {data:coach}=await admin.from('cpl_role_assignments').select('id').eq('firebase_uid',user.uid).eq('role','coach').eq('active',true).eq('team_id',registration?.team_id||'').maybeSingle()
    if(!coach)throw new Error('You are not allowed to verify this player payment.')
   }
   if(payment.status==='paid')return json({success:true,already_paid:true})
   if(payment.status!=='pending')throw new Error('This payment is not pending.')
   const tx=await paystackVerify(reference,secret)
   if(tx.status!=='success'||tx.reference!==reference||tx.currency!=='KES'||Number(tx.amount)!==Number(payment.amount_subunits))throw new Error('Paystack has not confirmed the exact KSh player registration fee.')
   const {data:result,error:rpcError}=await admin.rpc('complete_cpl_player_registration_payment',{p_reference:reference,p_transaction_id:Number(tx.id)})
   if(rpcError)throw rpcError
   return json({success:true,...result})
  }
  if(action==='coach_players'){
   if(!user.verified)throw new Error('A verified Coach account is required.')
   const {data:assignment,error}=await admin.from('cpl_role_assignments').select('team_id').eq('firebase_uid',user.uid).eq('role','coach').eq('active',true).maybeSingle()
   if(error)throw error;if(!assignment?.team_id)throw new Error('No active club is assigned to this Coach account.')
   const {data:players,error:playersError}=await admin.from('cpl_player_season_registrations').select('id,player_uid,fee_kes,status,registered_at,cpl_player_profiles!inner(full_name,email,phone),cpl_seasons!inner(name,is_current)').eq('team_id',assignment.team_id).eq('cpl_seasons.is_current',true).order('registered_at',{ascending:false})
   if(playersError)throw playersError
   return json({players:players||[]})
  }
  throw new Error('Unknown CPL player action.')
 }catch(error){return json({error:error instanceof Error?error.message:'Player registration failed.'},400)}
})
