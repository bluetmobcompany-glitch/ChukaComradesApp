import {useEffect,useState} from 'react'
import {ArrowLeft,BellRing,CalendarDays,CheckCircle2,Edit3,ImagePlus,MapPin,Plus,Ticket,UploadCloud,X} from 'lucide-react'
import {supabase,supabaseReady} from '../lib/supabase.js'
import './EventsOrganizerPage.css'
import EventsOrganizerTicketing from './EventsOrganizerTicketing.jsx'
const CATS=['Music, parties & entertainment','Sports & gaming','Academic & career','Business & entrepreneurship','Church & religious','Clubs & social meetups','Food, offers & promotions','Conferences & workshops','Community & charity']
const TYPES=[['student','Individual student'],['club','Chuka club / student organisation'],['business','Chuka town business / venue'],['external','External event organiser']]
const EMPTY={organizer_type:'student',organizer_name:'',title:'',category:CATS[0],location_scope:'campus',venue:'',starts_at:'',ends_at:'',description:'',is_free:true,ticket_price_kes:'',refund_policy:'no_refunds',refund_deadline:'',refund_percent:'50',refund_terms:''}
const localDate=v=>{if(!v)return '';const d=new Date(v);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
const pathFromUrl=u=>{const m='/storage/v1/object/public/event-posters/';return u?.includes(m)?decodeURIComponent(u.split(m)[1]):''}
export default function EventsOrganizerPage({user}){
 const [events,setEvents]=useState([]),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const [form,setForm]=useState(EMPTY),[editing,setEditing]=useState(null),[poster,setPoster]=useState(null),[preview,setPreview]=useState(''),[oldPath,setOldPath]=useState(''),[open,setOpen]=useState(false)
 const refresh=async()=>{if(!user||!supabaseReady||!supabase){setEvents([]);setLoading(false);return}setLoading(true);const {data,error:e}=await supabase.from('events').select('*').eq('owner_id',user.uid).order('created_at',{ascending:false});if(e)setError('Could not load your events. Refresh and try again.');else setEvents(data||[]);setLoading(false)}
 useEffect(()=>{refresh()},[user?.uid])
 useEffect(()=>{if(!poster){setPreview('');return}const u=URL.createObjectURL(poster);setPreview(u);return()=>URL.revokeObjectURL(u)},[poster])
 useEffect(()=>{const p=new URLSearchParams(location.search),ref=p.get('reference')||p.get('trxref');if(p.get('event_payment')!=='1'||!ref||!user||!supabase)return;let active=true;(async()=>{try{const {data,error:e}=await supabase.functions.invoke('chuka-events-organizer',{body:{action:'verify_activation',reference:ref}});if(e)throw e;if(!data?.success)throw new Error(data?.error||'Activation has not been confirmed.');if(!active)return;history.replaceState({},document.title,location.pathname+'#/events/manage');setNotice('KSh 200 activation confirmed. Your free event is now published.');await refresh()}catch(e){if(active)setError((e.message||'Could not confirm activation.')+' If Paystack charged you, do not pay again.')}})();return()=>{active=false}},[user?.uid])
 const set=(k,v)=>setForm(s=>({...s,[k]:v}))
 function create(){if(!user){setError('Sign in to Chuka Comrades before organising an event.');return}setEditing(null);setForm({...EMPTY,organizer_name:user.displayName||user.email?.split('@')[0]||''});setPoster(null);setOldPath('');setError('');setNotice('');setOpen(true)}
 function edit(e){setEditing(e);setForm({organizer_type:e.organizer_type,organizer_name:e.organizer_name,title:e.title,category:e.category,location_scope:e.location_scope,venue:e.venue,starts_at:localDate(e.starts_at),ends_at:localDate(e.ends_at),description:e.description||'',is_free:e.is_free,ticket_price_kes:e.is_free?'':String(e.ticket_price_kes||''),refund_policy:e.refund_policy||'no_refunds',refund_deadline:localDate(e.refund_deadline),refund_percent:String(e.refund_percent||50),refund_terms:e.refund_terms||''});setPoster(null);setOldPath(pathFromUrl(e.poster_url));setError('');setNotice('');setOpen(true)}
 async function sendUpdate(event){
  const title=window.prompt('Update title for ticket holders','Important event update');
  if(title===null)return;
  const message=window.prompt('Write the message ticket holders should receive');
  if(message===null)return;
  if(title.trim().length<3||message.trim().length<3){setError('Enter an update title and message of at least 3 characters.');return}
  setSaving(true);setError('');setNotice('');
  try{
   const {data,error:invoke}=await supabase.functions.invoke('chuka-events-organizer',{body:{action:'send_event_update',event_id:event.id,title:title.trim(),message:message.trim()}});
   if(invoke)throw invoke;
   if(!data?.success)throw new Error(data?.error||'Could not send the event update.');
   setNotice(data.recipient_count?`Update sent to ${data.recipient_count} ticket holder${data.recipient_count===1?'':'s'}.`:data.message||'No valid ticket holders to notify yet.');
  }catch(e){setError(e.message||'Could not send the event update.')}finally{setSaving(false)}
 }
 async function cancelEvent(event){
  const warning=event.status==='cancelled'?'Retry cancellation processing for '+event.title+'? This safely retries eligible failed refunds and resends missing ticket-holder notifications.':'Cancel '+event.title+'? This cannot be undone. Ticket holders will be notified and refunds will follow the saved policy.';
  if(!window.confirm(warning))return;
  setSaving(true);setError('');setNotice('');
  try{
   const {data,error:invoke}=await supabase.functions.invoke('chuka-events-organizer',{body:{action:'cancel_event',event_id:event.id}});
   if(invoke)throw invoke;
   if(!data?.success)throw new Error(data?.error||'Could not cancel this event.');
   setNotice('Event cancelled / cancellation processing refreshed. '+(data.refunds_submitted||0)+' refund request(s) submitted; '+(data.refunds_skipped||0)+' order(s) need review. '+(data.manual_policy_orders||0)+' custom-policy order(s) require organiser review. '+(data.notified||0)+' ticket holder(s) notified.');
   await refresh();
  }catch(e){setError(e.message||'Could not cancel this event.')}finally{setSaving(false)}
 }
 async function submit(e){e.preventDefault();if(!user||!supabaseReady||!supabase){setError('Sign in first to organise an event.');return}if(!form.starts_at||new Date(form.starts_at)<=new Date()){setError('Choose a future start date and time.');return}if(form.ends_at&&new Date(form.ends_at)<=new Date(form.starts_at)){setError('End time must be after start time.');return}if(!form.is_free&&Number(form.ticket_price_kes)<1){setError('Enter a valid ticket price.');return}
 setSaving(true);setError('');setNotice('');try{let poster_path=oldPath;if(poster){if(!['image/jpeg','image/png','image/webp'].includes(poster.type)||poster.size>5*1024*1024)throw new Error('Use a JPG, PNG or WEBP poster under 5 MB.');const ext=poster.type==='image/png'?'png':poster.type==='image/webp'?'webp':'jpg';poster_path=user.uid+'/events/'+crypto.randomUUID()+'.'+ext;const {error:up}=await supabase.storage.from('event-posters').upload(poster_path,poster,{cacheControl:'3600',contentType:poster.type,upsert:false});if(up)throw new Error('Poster upload failed: '+up.message)}
 const body={action:editing?'update_event':'create_event',event_id:editing?.id,...form,starts_at:new Date(form.starts_at).toISOString(),ends_at:form.ends_at?new Date(form.ends_at).toISOString():null,ticket_price_kes:form.is_free?0:Number(form.ticket_price_kes),refund_deadline:form.refund_deadline?new Date(form.refund_deadline).toISOString():null,refund_percent:Number(form.refund_percent||50),poster_path}
 const {data,error:invoke}=await supabase.functions.invoke('chuka-events-organizer',{body});if(invoke)throw invoke;if(!data?.success)throw new Error(data?.error||'Could not save the event.');if(data.requires_payment&&data.authorization_url){location.assign(data.authorization_url);return}setOpen(false);setNotice(data.notification_error?data.message:editing?(data.notified?`Event updated. ${data.notified} ticket holder(s) notified.`:'Event updated successfully.'):'Your paid event is published and visible to everyone.');await refresh()
 }catch(e){setError(e.message||'Could not save event.')}finally{setSaving(false)}}
 return <div className="eow-page"><header className="eow-header"><a href="#/events"><ArrowLeft size={17}/> Back to events</a><b>CHUKA EVENT ORGANISER</b><span>{user?'SIGNED IN':'GUEST'}</span></header><main className="eow-main">
 <section className="eow-hero"><div><small>YOUR EVENT WORKSPACE</small><h1>Bring people<br/><em>together.</em></h1><p>Create events for Chuka University and Chuka town. Paid events publish immediately; free events activate for KSh 200.</p></div><CalendarDays size={65}/></section>
 {error&&<p className="eow-alert error">{error}</p>}{notice&&<p className="eow-alert success"><CheckCircle2 size={16}/>{notice}</p>}
 {!user?<section className="eow-empty"><h2>Sign in to organise an event</h2><p>Students, clubs, businesses and external organisers can publish events.</p><a href="#/my-class">Go to sign in</a></section>:<>
 <div className="eow-toolbar"><div><small>ORGANISER DASHBOARD</small><h2>Your events</h2><p>Manage your public event listings.</p></div><button onClick={create}><Plus size={16}/> Create event</button></div><EventsOrganizerTicketing user={user} events={events} onNotice={setNotice} onError={setError}/>
 {loading?<div className="eow-empty">Loading your events…</div>:!events.length?<section className="eow-empty"><CalendarDays size={36}/><h3>No events yet</h3><p>Create your first campus or Chuka town event.</p><button onClick={create}><Plus size={16}/> Create event</button></section>:<div className="eow-list">{events.map(e=><article key={e.id} className="eow-card"><div className="eow-poster">{e.poster_url?<img src={e.poster_url} alt=""/>:<CalendarDays size={27}/>}</div><div className="eow-card-info"><span className={'eow-status '+e.status}>{e.status.replace('_',' ')}</span><h3>{e.title}</h3><p><MapPin size={13}/>{e.venue} · {new Date(e.starts_at).toLocaleDateString('en-KE',{day:'numeric',month:'short',year:'numeric'})}</p><small>{e.organizer_name} · {e.category}</small></div><div className="eow-actions">{['published','draft'].includes(e.status)&&<button onClick={()=>edit(e)}><Edit3 size={14}/> Edit</button>}{e.status==='published'&&<><button disabled={saving} onClick={()=>sendUpdate(e)}><BellRing size={14}/> Notify ticket holders</button><button disabled={saving} onClick={()=>cancelEvent(e)}>Cancel event</button></>}{e.status==='cancelled'&&<button disabled={saving} onClick={()=>cancelEvent(e)}>Retry cancellation processing</button>}<a href={'#/events/reports?event_id='+encodeURIComponent(e.id)}>Sales & reports</a><a href={'#/events/checkin?event_id='+encodeURIComponent(e.id)}>Manage entry</a><a href={'#/events/'+encodeURIComponent(e.slug)}>View</a></div></article>)}</div>}
 </>}
 </main>
 {open&&<div className="eow-backdrop" onClick={()=>!saving&&setOpen(false)}><section className="eow-modal" onClick={e=>e.stopPropagation()}><button className="eow-close" onClick={()=>setOpen(false)} disabled={saving}><X size={18}/></button><small>{editing?'UPDATE EVENT':'NEW PUBLIC LISTING'}</small><h2>{editing?'Edit your event':'Create an event'}</h2><p className="eow-intro">Events are public and do not need pre-publication admin approval.</p>
 <form onSubmit={submit}>
 <div className="eow-grid"><label>Organiser type<select value={form.organizer_type} onChange={e=>set('organizer_type',e.target.value)}>{TYPES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><label>Organiser / group name<input required maxLength={120} value={form.organizer_name} onChange={e=>set('organizer_name',e.target.value)} placeholder="Public organiser name"/></label></div>
 <label>Event title<input required minLength={3} maxLength={140} value={form.title} onChange={e=>set('title',e.target.value)} placeholder="What is happening?"/></label>
 <div className="eow-grid"><label>Category<select value={form.category} onChange={e=>set('category',e.target.value)}>{CATS.map(c=><option key={c}>{c}</option>)}</select></label><label>Event area<select value={form.location_scope} onChange={e=>set('location_scope',e.target.value)}><option value="campus">Chuka University</option><option value="town">Chuka town</option><option value="both">Both</option></select></label></div>
 <label>Venue / location<input required maxLength={180} value={form.venue} onChange={e=>set('venue',e.target.value)} placeholder="Venue name or location"/></label>
 <div className="eow-grid"><label>Start date & time<input required type="datetime-local" min={localDate(new Date())} value={form.starts_at} onChange={e=>set('starts_at',e.target.value)}/></label><label>End date & time (optional)<input type="datetime-local" min={form.starts_at||localDate(new Date())} value={form.ends_at} onChange={e=>set('ends_at',e.target.value)}/></label></div>
 <section className="eow-refund-policy"><div><b>Ticket refund policy</b><small>Displayed to ticket buyers and used if you cancel the event.</small></div>
 <label>Refund option<select value={form.refund_policy} onChange={e=>set('refund_policy',e.target.value)}><option value="no_refunds">No refunds</option><option value="full_before_deadline">Full refund before deadline</option><option value="partial">Partial refund</option><option value="organiser_approval">Full refund when organiser approves</option><option value="custom">Custom terms / manual review</option></select></label>
 {['full_before_deadline','partial'].includes(form.refund_policy)&&<label>Refund deadline (optional)<input type="datetime-local" value={form.refund_deadline} onChange={e=>set('refund_deadline',e.target.value)}/></label>}
 {form.refund_policy==='partial'&&<label>Refund percentage<input type="number" min="1" max="99" value={form.refund_percent} onChange={e=>set('refund_percent',e.target.value)}/></label>}
 {form.refund_policy==='custom'&&<label>Custom refund terms<textarea rows="3" maxLength="1000" value={form.refund_terms} onChange={e=>set('refund_terms',e.target.value)} placeholder="Explain the refund conditions buyers should know."/></label>}
 <p>Refunds are only submitted for paid orders where every ticket is unused. Paystack processing can take several business days. Cancelled events cannot be checked in.</p></section>
 <label>Description<textarea rows="4" maxLength={6000} value={form.description} onChange={e=>set('description',e.target.value)} placeholder="Tell people what to expect…"/></label>
 <div className="eow-ticket"><div><b>Entry type</b><small>Free events have a KSh 200 activation fee.</small></div><div><button type="button" className={form.is_free?'active':''} onClick={()=>set('is_free',true)} disabled={Boolean(editing)}>Free</button><button type="button" className={!form.is_free?'active':''} onClick={()=>set('is_free',false)} disabled={Boolean(editing)}>Paid</button></div></div>
 {!form.is_free&&<label>Ticket price (KSh)<input type="number" min="1" max="1000000" step="1" required value={form.ticket_price_kes} onChange={e=>set('ticket_price_kes',e.target.value)}/></label>}
 <label className="eow-upload"><span><ImagePlus size={16}/> Event poster <small>JPG, PNG, WEBP · Max 5 MB</small></span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setPoster(e.target.files?.[0]||null)}/></label>
 {(preview||(!poster&&editing?.poster_url))&&<div className="eow-preview"><img src={preview||editing.poster_url} alt="Poster preview"/><button type="button" onClick={()=>{setPoster(null);setOldPath('');if(editing)setEditing({...editing,poster_url:null})}}>Remove poster</button></div>}
 <div className="eow-fee"><Ticket size={17}/>{form.is_free?'KSh 200 one-time activation. The event publishes after Paystack confirms payment.':'No listing activation fee for paid events. Ticket checkout and the 5% commission are added in the ticketing section.'}</div>
 <button className="eow-submit" disabled={saving}>{saving?'Saving…':editing?'Save changes':form.is_free?'Continue to KSh 200 activation':'Publish event now'} <UploadCloud size={15}/></button>
 </form></section></div>}
 </div>
}