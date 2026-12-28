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
  const byUid=await admin.from('cpl_role_assignments').select('id').eq('firebase_uid',user.uid).eq('role','chairman').eq('active',true).maybeSingle()
  const byEmail=byUid.data?byUid:await admin.from('cpl_role_assignments').select('id').ilike('email',user.email).eq('role','chairman').eq('active',true).maybeSingle()
  if(byEmail.error||!byEmail.data)throw new Error('Only the active CPL Chairman can manage leadership invitations.')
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
      const {data:invitation,error}=await admin.from('cpl_leadership_invitations').select('id,role,invited_contact_type,invited_contact,team_id,status,expires_at').eq('token_hash',await hashToken(token)).maybeSingle()
      if(error)throw error
      if(!invitation||invitation.status!=='pending'||new Date(invitation.expires_at).getTime()<=Date.now())return response({error:'This invitation is invalid, expired, revoked, or already accepted.'},409)
      if(invitation.invited_contact_type==='email'){
        if(!user.emailVerified||!user.email||normalizeEmail(user.email)!==invitation.invited_contact)return response({error:'Sign in with the verified email address the Chairman invited.'},403)
      }else{
        if(!user.phone||normalizePhone(user.phone)!==invitation.invited_contact)return response({error:'Verify the exact phone number the Chairman invited.'},403)
      }
      const {data:accepted,error:acceptError}=await admin.rpc('accept_cpl_leadership_invitation',{p_invitation_id:invitation.id,p_email:user.email,p_firebase_uid:user.uid,p_team_id:invitation.team_id||null})
      if(acceptError)throw acceptError
      return response({success:true,role:accepted})
    }

    if(action==='profile:get'){
      await chairman(user)
      const {data,error}=await admin.from('cpl_league_profile').select('*').limit(1).maybeSingle()
      if(error)throw error
      return response({profile:data})
    }
    if(action==='profile:logo-upload'){
      await chairman(user)
      const contentType=String(body.content_type||'')
      const allowed=['image/png','image/jpeg','image/webp']
      if(!allowed.includes(contentType))return response({error:'Only PNG, JPG and WebP logos are allowed.'},400)
      const encoded=String(body.base64||'')
      if(!encoded||encoded.length>2800000)return response({error:'Logo must be 2 MB or smaller.'},400)
      const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))
      if(bytes.byteLength>2097152)return response({error:'Logo must be 2 MB or smaller.'},400)
      const starts=(signature:number[])=>signature.every((value,index)=>bytes[index]===value)
      const isPng=starts([137,80,78,71,13,10,26,10])
      const isJpeg=starts([255,216,255])
      const isWebp=bytes.length>=12&&String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP'
      if(!(contentType==='image/png'&&isPng)&&!(contentType==='image/jpeg'&&isJpeg)&&!(contentType==='image/webp'&&isWebp))return response({error:'The uploaded file does not match its image type.'},400)
      const extension=contentType==='image/jpeg'?'jpg':contentType.split('/')[1]
      const path='league/logo.'+extension
      const {error:uploadError}=await admin.storage.from('cpl-assets').upload(path,bytes,{contentType,upsert:true,cacheControl:'3600'})
      if(uploadError)throw uploadError
      const {data:publicData}=admin.storage.from('cpl-assets').getPublicUrl(path)
      const {error:saveError}=await admin.from('cpl_league_profile').update({logo_url:publicData.publicUrl,logo_path:path,updated_by_email:user.email,updated_at:new Date().toISOString()})
      if(saveError)throw saveError
      return response({logo_url:publicData.publicUrl,logo_path:path})
    }
    if(action==='profile:save'){
      await chairman(user)
      const values={
        league_name:String(body.league_name||'').trim().slice(0,120),
        short_name:String(body.short_name||'').trim().slice(0,12).toUpperCase(),
        description:String(body.description||'').trim().slice(0,1200),
        home_venue:String(body.home_venue||'').trim().slice(0,160),
        county:String(body.county||'').trim().slice(0,100),
        contact_email:String(body.contact_email||'').trim().toLowerCase().slice(0,160)||null,
        contact_phone:String(body.contact_phone||'').trim().slice(0,40)||null,
        logo_url:String(body.logo_url||'').trim().slice(0,500)||null,logo_path:String(body.logo_path||'').trim().slice(0,300)||null,
        updated_by_email:user.email,updated_at:new Date().toISOString()
      }
      if(!values.league_name||!values.short_name)return response({error:'League name and short name are required.'},400)
      const {data:existing,error:readError}=await admin.from('cpl_league_profile').select('id').limit(1).maybeSingle()
      if(readError)throw readError
      const query=existing?admin.from('cpl_league_profile').update(values).eq('id',existing.id):admin.from('cpl_league_profile').insert(values)
      const {data,error}=await query.select('*').single()
      if(error)throw error
      return response({profile:data})
    }
    if(action==='seasons:list'){
      await chairman(user)
      const {data,error}=await admin.from('cpl_seasons').select('*').order('created_at',{ascending:false})
      if(error)throw error
      return response({seasons:data||[]})
    }
    if(action==='seasons:create'||action==='seasons:update'){
      await chairman(user)
      const name=String(body.name||'').trim().slice(0,100)
      const values={name,starts_on:body.starts_on||null,ends_on:body.ends_on||null,registration_opens_on:body.registration_opens_on||null,registration_closes_on:body.registration_closes_on||null,transfer_window_1_opens_on:body.transfer_window_1_opens_on||null,transfer_window_1_closes_on:body.transfer_window_1_closes_on||null,transfer_window_2_opens_on:body.transfer_window_2_opens_on||null,transfer_window_2_closes_on:body.transfer_window_2_closes_on||null,team_registration_fee:body.team_registration_fee===''||body.team_registration_fee==null?null:Number(body.team_registration_fee),player_registration_fee:body.player_registration_fee===''||body.player_registration_fee==null?null:Number(body.player_registration_fee),status:['draft','upcoming','active','completed'].includes(body.status)?body.status:'draft',is_current:body.is_current===true,updated_at:new Date().toISOString()}
      if(!name)return response({error:'Enter a season name.'},400)
      if([values.team_registration_fee,values.player_registration_fee].some(v=>v!==null&&(!Number.isSafeInteger(v)||v<0)))return response({error:'Registration fees must be whole KSh amounts of zero or more.'},400)
      for(const [label,opens,closes] of [['First transfer window',values.transfer_window_1_opens_on,values.transfer_window_1_closes_on],['Second transfer window',values.transfer_window_2_opens_on,values.transfer_window_2_closes_on]])if(opens&&closes&&closes<opens)return response({error:label+' closing date cannot be before its opening date.'},400)
      if(values.is_current)await admin.from('cpl_seasons').update({is_current:false}).neq('id',body.id||'00000000-0000-0000-0000-000000000000')
      const query=action==='seasons:create'?admin.from('cpl_seasons').insert({...values,created_by_email:user.email}):admin.from('cpl_seasons').update(values).eq('id',String(body.id||''))
      const {data,error}=await query.select('*').single()
      if(error)throw error
      return response({season:data})
    }
    if(action==='seasons:delete'){
      await chairman(user)
      const {error}=await admin.from('cpl_seasons').delete().eq('id',String(body.id||''))
      if(error)throw error
      return response({success:true})
    }
    if(action==='teams:list'){
      await chairman(user)
      const {data,error}=await admin.from('cpl_competition_teams').select('*').order('division').order('name')
      if(error)throw error
      return response({teams:data||[]})
    }
    if(action==='teams:create'||action==='teams:update'){
      await chairman(user)
      const name=String(body.name||'').trim().slice(0,120)
      const season_id=String(body.season_id||'')
      if(!name||!season_id||!['A','B'].includes(body.division))return response({error:'Team name, season and division are required.'},400)
      const coach_email=normalizeEmail(String(body.coach_email||''))
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(coach_email))return response({error:'Enter the team coach email. This email will be used for the coach account setup.'},400)
      const values={name,season_id,division:body.division,coach_email,acronym:String(body.acronym||'').trim().slice(0,12)||null,home_ground:String(body.home_ground||'').trim().slice(0,160)||null,contact_name:String(body.contact_name||'').trim().slice(0,120)||null,contact_phone:String(body.contact_phone||'').trim().slice(0,40)||null,status:['pending','active','suspended','withdrawn'].includes(body.status)?body.status:'pending',updated_at:new Date().toISOString()}
      if(action==='teams:update'){
        const {data:prior,error:priorError}=await admin.from('cpl_competition_teams').select('coach_email').eq('id',String(body.id||'')).maybeSingle()
        if(priorError)throw priorError
        if(prior?.coach_email&&normalizeEmail(prior.coach_email)!==coach_email){
          const {error:revokeError}=await admin.from('cpl_leadership_invitations').update({status:'revoked',revoked_at:new Date().toISOString()}).eq('team_id',String(body.id||'')).eq('role','coach').eq('status','pending')
          if(revokeError)throw revokeError
          const {error:deactivateError}=await admin.from('cpl_role_assignments').update({active:false}).eq('role','coach').eq('team_id',String(body.id||'')).ilike('email',prior.coach_email)
          if(deactivateError)throw deactivateError
        }
      }
      const query=action==='teams:create'?admin.from('cpl_competition_teams').insert({...values,created_by_email:user.email}):admin.from('cpl_competition_teams').update(values).eq('id',String(body.id||''))
      const {data,error}=await query.select('*').single()
      if(error)throw error
      return response({team:data})
    }
    if(action==='coach-invite:create'){
      await chairman(user)
      const teamId=String(body.team_id||'')
      const {data:team,error:teamError}=await admin.from('cpl_competition_teams').select('id,name,coach_email').eq('id',teamId).maybeSingle()
      if(teamError)throw teamError
      if(!team||!team.coach_email)return response({error:'Save a valid coach email on this team first.'},400)
      const email=normalizeEmail(team.coach_email)
      const {data:assigned,error:assignedError}=await admin.from('cpl_role_assignments').select('team_id').ilike('email',email).eq('role','coach').eq('active',true).maybeSingle()
      if(assignedError)throw assignedError
      if(assigned?.team_id===team.id)return response({error:'This coach has already accepted the team assignment.'},409)
      if(assigned?.team_id&&assigned.team_id!==team.id)return response({error:'This email is already assigned as Coach of another team.'},409)
      const {data:existing,error:existingError}=await admin.from('cpl_leadership_invitations').select('id').eq('role','coach').eq('team_id',team.id).eq('invited_contact',email).eq('status','pending').gt('expires_at',new Date().toISOString()).maybeSingle()
      if(existingError)throw existingError
      if(existing)return response({error:'A pending coach setup link already exists for this team and email.'},409)
      const bytes=crypto.getRandomValues(new Uint8Array(32))
      const token=[...bytes].map(x=>x.toString(16).padStart(2,'0')).join('')
      const {data,error}=await admin.from('cpl_leadership_invitations').insert({role:'coach',invited_contact_type:'email',invited_contact:email,team_id:team.id,token_hash:await hashToken(token),invited_by_email:user.email}).select('id,expires_at').single()
      if(error)throw error
      return response({token,invitation:{id:data.id,role:'coach',team_name:team.name,invited_email:email,expires_at:data.expires_at}})
    }
    if(action==='teams:delete'){
      await chairman(user)
      const {error}=await admin.from('cpl_competition_teams').delete().eq('id',String(body.id||''))
      if(error)throw error
      return response({success:true})
    }
    if(action==='transfer:create'){
      await chairman(user)
      const email=normalizeEmail(String(body.email||''))
      if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email))return response({error:'Enter a valid email address for the incoming Chairman.'},400)
      if(email===user.email)return response({error:'Ownership transfer must be accepted by a different account.'},400)
      const {data:pending,error:pendingError}=await admin.from('cpl_chairman_transfers').select('id').eq('status','pending').gt('expires_at',new Date().toISOString()).maybeSingle()
      if(pendingError)throw pendingError
      if(pending)return response({error:'A Chairman transfer is already pending. Revoke it before creating another.'},409)
      const bytes=crypto.getRandomValues(new Uint8Array(32))
      const token=[...bytes].map(x=>x.toString(16).padStart(2,'0')).join('')
      const {data,error}=await admin.from('cpl_chairman_transfers').insert({invited_email:email,token_hash:await hashToken(token),created_by_email:user.email}).select('id,expires_at').single()
      if(error)throw error
      return response({token,transfer:{id:data.id,invited_email:email,expires_at:data.expires_at}})
    }
    if(action==='transfer:list'){
      await chairman(user)
      const {data,error}=await admin.from('cpl_chairman_transfers').select('id,invited_email,status,created_at,expires_at,accepted_at').eq('created_by_email',user.email).order('created_at',{ascending:false}).limit(20)
      if(error)throw error
      return response({transfers:data||[]})
    }
    if(action==='transfer:revoke'){
      await chairman(user)
      const {data,error}=await admin.from('cpl_chairman_transfers').update({status:'revoked',revoked_at:new Date().toISOString()}).eq('id',String(body.id||'')).eq('created_by_email',user.email).eq('status','pending').select('id').maybeSingle()
      if(error)throw error
      if(!data)return response({error:'This transfer is no longer pending.'},409)
      return response({success:true})
    }
    if(action==='transfer:preview'||action==='transfer:accept'){
      const token=String(body.token||'')
      if(!/^[a-f0-9]{64}$/i.test(token))return response({error:'This ownership transfer link is invalid.'},400)
      const {data:transfer,error}=await admin.from('cpl_chairman_transfers').select('id,invited_email,status,expires_at').eq('token_hash',await hashToken(token)).maybeSingle()
      if(error)throw error
      if(!transfer)return response({error:'This ownership transfer link is invalid.'},404)
      const status=transfer.status==='pending'&&new Date(transfer.expires_at).getTime()<=Date.now()?'expired':transfer.status
      if(action==='transfer:preview')return response({status,invited_email:transfer.invited_email,expires_at:transfer.expires_at})
      if(status!=='pending')return response({error:'This transfer is invalid, expired, revoked, or already accepted.'},409)
      if(!user.emailVerified||user.email!==transfer.invited_email)return response({error:'Sign in with the verified email address specified by the current Chairman.'},403)
      const {error:acceptError}=await admin.rpc('accept_cpl_chairman_transfer',{p_transfer_id:transfer.id,p_email:user.email,p_firebase_uid:user.uid})
      if(acceptError)throw acceptError
      return response({success:true})
    }
    return response({error:'Unknown invitation action.'},400)
  }catch(error){
    const message=error instanceof Error?error.message:'Unexpected invitation error.'
    return response({error:message},400)
  }
})
