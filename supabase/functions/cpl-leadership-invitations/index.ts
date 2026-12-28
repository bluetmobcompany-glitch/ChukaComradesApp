import { createClient } from 'npm:@supabase/supabase-js@2.90.0'
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@5.9.6'

const FIREBASE_PROJECT_ID = 'chuka-comrades-app'
const FIREBASE_ISSUER = 'https://securetoken.google.com/' + FIREBASE_PROJECT_ID
const FIREBASE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'))
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const admin = createClient(SUPABASE_URL,SERVICE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
const cors = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'}
const response=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}})
const normalizeEmail=(v:string)=>v.trim().toLowerCase()
const normalizePhone=(v:string)=>v.trim().replace(/[\s()-]/g,'')
const hashToken=async(token:string)=>{
  const bytes=new TextEncoder().encode(token)
  const digest=await crypto.subtle.digest('SHA-256',bytes)
  return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('')
}
async function identity(req:Request) {
  const header=req.headers.get('authorization')||''
  const token=header.replace(/^Bearer\s+/i,'')
  if(!token||token===header)throw new Error('Sign in to continue.')
  const {payload}=await jwtVerify(token,FIREBASE_JWKS,{issuer:FIREBASE_ISSUER,audience:FIREBASE_PROJECT_ID})
  if(!payload.sub)throw new Error('Your account identity could not be verified.')
  return {uid:String(payload.sub),email:typeof payload.email==='string'?normalizeEmail(payload.email):null,emailVerified:payload.email_verified===true,phone:typeof payload.phone_number==='string'?normalizePhone(payload.phone_number):null}
}
async function chairman(user:{uid:string,email:string|null,emailVerified:boolean,phone:string|null}) {
  if(!user.email||!user.emailVerified)throw new Error('A verified Chairman account is required.')
  const {data,error}=await admin.from('cpl_role_assignments').select('id').ilike('email',user.email).eq('role','chairman').eq('active',true).maybeSingle()
  if(error||!data)throw new Error('Only the active CPL Chairman can manage leadership invitations.')
}
function mask(value:string,type:string) {
  if(type==='email'){const [name,domain]=value.split('@');return (name?.slice(0,2)||'**')+'•••@'+(domain||'')}
  return value.slice(0,4)+'••••'+value.slice(-3)
}
Deno.serve(async(req:Request)=>{
  if(req.method==='OPTIONS')return new Response('ok',{headers:cors})
  if(req.method!=='POST')return response({error:'Method not allowed.'},405)
  try{
    const body=await req.json()
    const action=String(body.action||'')
    if(action==='preview'){
      const token=String(body.token||'')
      if(!/^[a-f0-9]{64}$/i.test(token))return response({error:'This invitation link is invalid.'},400)
      const {data,error}=await admin.from('cpl_leadership_invitations').select('role,invited_contact_type,invited_contact,status,expires_at').eq('token_hash',await hashToken(token)).maybeSingle()
      if(error)throw error
      if(!data)return response({error:'This invitation link is invalid.'},404)
      const status=data.status==='pending'&&new Date(data.expires_at).getTime()<=Date.now()?'expired':data.status
      return response({role:data.role,contact_type:data.invited_contact_type,contact_hint:mask(data.invited_contact,data.invited_contact_type),status,expires_at:data.expires_at})
    }
    const user=await identity(req)
    if(action==='create'){
      await chairman(user)
      const role=String(body.role||'')
      const type=String(body.contactType||'')
      if(!['treasurer','secretary'].includes(role))return response({error:'Choose Treasurer or Secretary.'},400)
      if(!['email','phone'].includes(type))return response({error:'Choose an email address or phone number.'},400)
      const contact=type==='email'?normalizeEmail(String(body.contact||'')):normalizePhone(String(body.contact||''))
      if(type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact))return response({error:'Enter a valid recipient email address.'},400)
      if(type==='phone'&&!/^\+[1-9]\d{7,14}$/.test(contact))return response({error:'Enter a phone number in international format, e.g. +2547XXXXXXXX.'},400)
      const {data:existing,error:existingError}=await admin.from('cpl_leadership_invitations').select('id').eq('role',role).eq('invited_contact_type',type).eq('invited_contact',contact).eq('status','pending').gt('expires_at',new Date().toISOString()).maybeSingle()
      if(existingError)throw existingError
      if(existing)return response({error:'A valid pending invitation already exists for this recipient and role.'},409)
      const bytes=crypto.getRandomValues(new Uint8Array(32))
      const token=[...bytes].map(x=>x.toString(16).padStart(2,'0')).join('')
      const {data,error}=await admin.from('cpl_leadership_invitations').insert({role,invited_contact_type:type,invited_contact:contact,token_hash:await hashToken(token),invited_by_email:user.email}).select('id,expires_at').single()
      if(error)throw error
      return response({token,invitation:{id:data.id,role,contact_type:type,expires_at:data.expires_at}})
    }
    if(action==='list'){
      await chairman(user)
      const {data,error}=await admin.from('cpl_leadership_invitations').select('id,role,invited_contact_type,invited_contact,status,created_at,expires_at,accepted_by_email,accepted_at').eq('invited_by_email',user.email).order('created_at',{ascending:false}).limit(100)
      if(error)throw error
      return response({invitations:data||[]})
    }
    if(action==='revoke'){
      await chairman(user)
      const id=String(body.invitationId||'')
      const {data,error}=await admin.from('cpl_leadership_invitations').update({status:'revoked',revoked_at:new Date().toISOString()}).eq('id',id).eq('invited_by_email',user.email).eq('status','pending').select('id').maybeSingle()
      if(error)throw error
      if(!data)return response({error:'This invitation is no longer pending.'},409)
      return response({success:true})
    }
    if(action==='accept'){
      const token=String(body.token||'')
      if(!/^[a-f0-9]{64}$/i.test(token))return response({error:'This invitation link is invalid.'},400)
      const {data:invitation,error}=await admin.from('cpl_leadership_invitations').select('id,role,invited_contact_type,invited_contact,status,expires_at').eq('token_hash',await hashToken(token)).maybeSingle()
      if(error)throw error
      if(!invitation||invitation.status!=='pending'||new Date(invitation.expires_at).getTime()<=Date.now())return response({error:'This invitation is invalid, expired, revoked, or already accepted.'},409)
      if(invitation.invited_contact_type==='email'){
        if(!user.emailVerified||!user.email||normalizeEmail(user.email)!==invitation.invited_contact)return response({error:'Sign in with the verified email address the Chairman invited.'},403)
      }else{
        if(!user.phone||normalizePhone(user.phone)!==invitation.invited_contact)return response({error:'Verify the exact phone number the Chairman invited.'},403)
      }
      const {data:accepted,error:acceptError}=await admin.rpc('accept_cpl_leadership_invitation',{p_invitation_id:invitation.id,p_email:user.email,p_firebase_uid:user.uid})
      if(acceptError)throw acceptError
      return response({success:true,role:accepted})
    }
    return response({error:'Unknown invitation action.'},400)
  }catch(error){
    const message=error instanceof Error?error.message:'Unexpected invitation error.'
    return response({error:message},400)
  }
})
