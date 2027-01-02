import { useCallback,useEffect,useState } from 'react'
import { Heart,X,Users,Settings2,ShieldCheck,ImagePlus,RotateCw,MessageCircle,Flag,Ban,ArrowLeft,Send } from 'lucide-react'

export default function ChukaDatesPage({user,supabase}){
 const [profile,setProfile]=useState(null),[form,setForm]=useState({display_name:'',age:'',gender:'woman',interested_in:['man'],relationship_intent:'both',bio:''}),[photo,setPhoto]=useState(null)
 const [deck,setDeck]=useState([]),[matches,setMatches]=useState([]),[view,setView]=useState('discover'),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[busy,setBusy]=useState(false)
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[activeMatch,setActiveMatch]=useState(null),[chatId,setChatId]=useState(null),[messages,setMessages]=useState([]),[draft,setDraft]=useState('')
 const [reportTarget,setReportTarget]=useState(null),[reportReason,setReportReason]=useState(''),[blocked,setBlocked]=useState([]),[intentFilter,setIntentFilter]=useState('all')
 const load=useCallback(async()=>{
  if(!user?.uid||!supabase){setLoading(false);return}
  setLoading(true);setError('')
  const own=await supabase.from('chuka_date_profiles').select('*').eq('user_id',user.uid).maybeSingle()
  if(own.error){setError('Chuka Dates database setup is not ready yet.');setLoading(false);return}
  setProfile(own.data)
  if(own.data)setForm({display_name:own.data.display_name,age:String(own.data.age),gender:own.data.gender,interested_in:own.data.interested_in||[],bio:own.data.bio||'',relationship_intent:own.data.relationship_intent||'both'})
  const [sw,people,mr,br]=await Promise.all([
   supabase.from('chuka_date_swipes').select('target_id').eq('swiper_id',user.uid),
   supabase.from('chuka_date_profiles').select('*').eq('is_active',true).neq('user_id',user.uid).limit(100),
   supabase.from('chuka_date_matches').select('*').or('user_a_id.eq.'+user.uid+',user_b_id.eq.'+user.uid).order('created_at',{ascending:false}),
   supabase.from('chuka_date_blocks').select('blocked_id').eq('blocker_id',user.uid)
  ])
  const blockedIds=(br.data||[]).map(x=>x.blocked_id);setBlocked(blockedIds)
  const seen=new Set([...(sw.data||[]).map(x=>x.target_id),...blockedIds])
  setDeck((people.data||[]).filter(p=>!seen.has(p.user_id)&& (intentFilter==='all'||p.relationship_intent==='both'||p.relationship_intent===intentFilter)))
  const ids=[...new Set((mr.data||[]).flatMap(m=>[m.user_a_id,m.user_b_id]).filter(id=>id!==user.uid))]
  if(ids.length){const found=await supabase.from('chuka_date_profiles').select('user_id,display_name,age,bio,photo_paths').in('user_id',ids);setMatches(found.data||[])}else setMatches([])
  setLoading(false)
 },[user?.uid,supabase,intentFilter])
 useEffect(()=>{load()},[load])
 async function save(e){
  e.preventDefault();if(Number(form.age)<18){setError('Chuka Dates is only for adults aged 18 and above.');return}
  if(!form.interested_in.length){setError('Choose at least one preference.');return}
  setSaving(true);setError('')
  try{let paths=profile?.photo_paths||[]
   if(photo){if(!photo.type.startsWith('image/')||photo.size>10485760)throw Error('Choose an image under 10 MB.')
    const path=user.uid+'/'+Date.now()+'-'+photo.name.replace(/[^a-zA-Z0-9._-]/g,'-')
    const up=await supabase.storage.from('chuka-dates').upload(path,photo,{contentType:photo.type});if(up.error)throw up.error;paths=[path,...paths].slice(0,5)}
   const result=await supabase.from('chuka_date_profiles').upsert({user_id:user.uid,...form,age:Number(form.age),photo_paths:paths,is_active:true,updated_at:new Date().toISOString()},{onConflict:'user_id'}).select().single()
   if(result.error)throw result.error;setProfile(result.data);setPhoto(null);setNotice('Your separate dating profile has been saved.');setView('discover');await load()
  }catch(e){setError(e.message||'Could not save profile.')}finally{setSaving(false)}
 }
 async function swipe(person,decision){
  if(busy)return;setBusy(true)
  const r=await supabase.from('chuka_date_swipes').upsert({swiper_id:user.uid,target_id:person.user_id,decision},{onConflict:'swiper_id,target_id'})
  if(r.error)setError('Could not save your swipe. Please try again.')
  else{setDeck(x=>x.filter(p=>p.user_id!==person.user_id));if(decision==='like'){const m=await supabase.from('chuka_date_matches').select('id').or('and(user_a_id.eq.'+user.uid+',user_b_id.eq.'+person.user_id+'),and(user_a_id.eq.'+person.user_id+',user_b_id.eq.'+user.uid+')').maybeSingle();if(m.data){setNotice('It is a match with '+person.display_name+'!');await load()}}}
  setBusy(false)
 }
 async function openChat(person){
  setBusy(true);setError('')
  const r=await supabase.rpc('chuka_dates_open_chat',{p_other_user_id:person.user_id})
  if(r.error){setError(r.error.message||'Could not open this match chat.');setBusy(false);return}
  setActiveMatch(person);setChatId(r.data);setView('chat')
  const m=await supabase.from('chuka_date_messages').select('*').eq('conversation_id',r.data).order('created_at',{ascending:true}).limit(300)
  if(m.error)setError('Could not load messages.');else setMessages(m.data||[])
  setBusy(false)
 }
 async function sendMessage(e){
  e.preventDefault();if(!draft.trim()||!chatId)return
  const r=await supabase.from('chuka_date_messages').insert({conversation_id:chatId,sender_id:user.uid,body:draft.trim()}).select().single()
  if(r.error)setError('Message could not be sent.');else{setMessages(x=>[...x,r.data]);setDraft('')}
 }
 async function block(person){
  if(!window.confirm('Block '+person.display_name+'? They will disappear from your discovery and chat will be disabled.'))return
  const r=await supabase.from('chuka_date_blocks').insert({blocker_id:user.uid,blocked_id:person.user_id})
  if(r.error){setError('Could not block this profile.');return}
  setNotice('Profile blocked.');setReportTarget(null);setActiveMatch(null);setChatId(null);setView('discover');await load()
 }
 async function report(e){
  e.preventDefault();if(!reportTarget||reportReason.trim().length<3)return
  const r=await supabase.from('chuka_date_reports').insert({reporter_id:user.uid,reported_id:reportTarget.user_id,reason:reportReason.trim()})
  if(r.error)setError('Your report could not be submitted. Please try again.')
  else{setNotice('Report submitted. Thank you for helping keep Chuka Dates safe.');setReportTarget(null);setReportReason('')}
 }
 const change=(k,v)=>setForm(f=>({...f,[k]:v})),current=deck[0]
 return <section className="dates-shell">
  <header className="dates-heading"><div><span className="vibe-kicker">CHUKA VIBE · COMMUNITY</span><h1>Chuka Dates <span>♥</span></h1><p>Meet someone special in the Chuka community.</p></div><button onClick={()=>setView('profile')}><Settings2 size={17}/> My dating profile</button></header>
  <nav className="dates-tabs"><button className={view==='discover'?'active':''} onClick={()=>setView('discover')}>Discover</button><button className={view==='matches'?'active':''} onClick={()=>setView('matches')}>Matches {matches.length||''}</button><button className={view==='profile'?'active':''} onClick={()=>setView('profile')}>My profile</button></nav>
  {!user?.uid?<div className="dates-empty"><h2>Sign in to join Chuka Dates</h2><p>Your dating profile is separate from your Chuka Vibe identity.</p></div>:loading?<div className="dates-empty">Loading Chuka Dates…</div>:<>
   {error&&<p className="vibe-error" role="alert">{error}</p>}{notice&&<p className="vibe-notice" role="status">{notice}</p>}
   {!profile&&view!=='profile'&&<div className="dates-welcome"><Heart/><h2>Create your dating profile</h2><p>Your dating name, photos and bio are separate. Your Vibe username and photo are never copied here.</p><button onClick={()=>setView('profile')}>Set up profile</button></div>}
   {view==='profile'&&<form className="dates-form" onSubmit={save}><h2>{profile?'Edit dating profile':'Create your dating profile'}</h2><p>For adults aged 18+. Only signed-in Chuka Dates members can view active profiles.</p>
    <label>Display name<input required maxLength="60" value={form.display_name} onChange={e=>change('display_name',e.target.value)}/></label><label>Age<input required type="number" min="18" max="100" value={form.age} onChange={e=>change('age',e.target.value)}/></label>
    <label>Gender<select value={form.gender} onChange={e=>change('gender',e.target.value)}><option value="woman">Woman</option><option value="man">Man</option><option value="non_binary">Non-binary</option><option value="other">Other</option></select></label>
    <label>Interested in<div className="dates-choice-row">{[['woman','Women'],['man','Men'],['non_binary','Non-binary'],['other','Other']].map(([v,l])=><button type="button" className={form.interested_in.includes(v)?'selected':''} onClick={()=>change('interested_in',form.interested_in.includes(v)?form.interested_in.filter(x=>x!==v):[...form.interested_in,v])} key={v}>{l}</button>)}</div></label>
    <label>Dating intention<select value={form.relationship_intent} onChange={e=>change('relationship_intent',e.target.value)}><option value="serious">Serious relationship</option><option value="casual">Casual dating</option><option value="both">Open to both</option></select></label><label>About me<textarea rows="4" maxLength="500" value={form.bio} onChange={e=>change('bio',e.target.value)} placeholder="Your interests and what you are looking for…"/></label>
    <label className="dates-photo"><ImagePlus/> Add profile photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setPhoto(e.target.files?.[0]||null)}/></label>{photo&&<small>{photo.name}</small>}<button className="dates-save" disabled={saving}>{saving?'Saving…':'Save dating profile'}</button>
   </form>}
   {view==='discover'&&profile&&<div className="dates-filter"><label>Show people open to<select value={intentFilter} onChange={e=>setIntentFilter(e.target.value)}><option value="all">All intentions</option><option value="serious">Serious relationships</option><option value="casual">Casual dating</option></select></label></div>}{view==='discover'&&profile&&(current?<article className="dates-card">{current.photo_paths?.[0]?<DatePhoto path={current.photo_paths[0]} supabase={supabase}/>:<div className="dates-photo-placeholder"><Heart size={40}/></div>}<div className="dates-card-copy"><h2>{current.display_name}, {current.age}</h2><p>{current.bio||'A Chuka community member looking to connect.'}</p></div><div className="dates-swipe-actions"><button disabled={busy} onClick={()=>swipe(current,'pass')} aria-label="Pass"><X/></button><button disabled={busy} onClick={()=>swipe(current,'like')} aria-label="Like"><Heart fill="currentColor"/></button></div><div className="dates-card-safety"><button onClick={()=>setReportTarget(current)}><Flag size={15}/> Report</button><button onClick={()=>block(current)}><Ban size={15}/> Block</button></div></article>:<div className="dates-empty"><Heart/><h2>No more profiles right now</h2><p>Check back later for new people.</p><button onClick={load}><RotateCw/> Refresh</button></div>)}
   {view==='matches'&&<div className="dates-match-list">{matches.length?matches.filter(m=>!blocked.includes(m.user_id)).map(m=><article key={m.user_id}><strong>{m.display_name}, {m.age}</strong><span>Matched ♥</span><button onClick={()=>openChat(m)} disabled={busy}><MessageCircle size={16}/> Message</button><button onClick={()=>setReportTarget(m)}><Flag size={15}/></button><button onClick={()=>block(m)}><Ban size={15}/></button></article>):<div className="dates-empty"><Users/><h2>Your matches appear here</h2><p>A match happens when you both swipe right.</p></div>}</div>}
   {view==='chat'&&activeMatch&&<section className="dates-chat"><header><button onClick={()=>setView('matches')}><ArrowLeft/> Matches</button><strong>{activeMatch.display_name}</strong><button onClick={()=>setReportTarget(activeMatch)}><Flag size={15}/> Report</button><button onClick={()=>block(activeMatch)}><Ban size={15}/> Block</button></header><div className="dates-chat-messages">{messages.map(m=><p key={m.id} className={m.sender_id===user.uid?'mine':''}>{m.body}<small>{new Date(m.created_at).toLocaleString()}</small></p>)}{!messages.length&&<p className="dates-empty">Say hello to your match.</p>}</div><form onSubmit={sendMessage}><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Write a message…" maxLength={4000}/><button disabled={!draft.trim()}><Send size={18}/></button></form></section>}
   {reportTarget&&<div className="dates-report-overlay"><form onSubmit={report}><h2>Report {reportTarget.display_name}</h2><p>Tell us what happened. Reports are private and sent to the Chuka Dates moderation queue.</p><textarea required minLength="3" maxLength="1000" rows="4" value={reportReason} onChange={e=>setReportReason(e.target.value)} placeholder="Describe the concern…"/><div><button type="button" onClick={()=>setReportTarget(null)}>Cancel</button><button type="submit">Submit report</button></div></form></div>}
  </>}
  <div className="dates-safety"><ShieldCheck/><p><strong>Meet safely.</strong> Keep personal details private, meet first in a public place, tell a friend where you are going, and report or block anyone who makes you uncomfortable.</p></div>
 </section>
}
function DatePhoto({path,supabase}){const[url,setUrl]=useState('');useEffect(()=>{let live=true;supabase.storage.from('chuka-dates').createSignedUrl(path,3600).then(({data})=>{if(live)setUrl(data?.signedUrl||'')});return()=>{live=false}},[path,supabase]);return url?<img className="dates-card-photo" src={url} alt="Dating profile"/>:<div className="dates-photo-placeholder"><Heart/></div>}
