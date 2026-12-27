import {useCallback,useEffect,useMemo,useRef,useState} from 'react'
import {ArrowLeft,Camera,CameraOff,CheckCircle2,RefreshCw,Search,ShieldCheck,Ticket,XCircle} from 'lucide-react'
import {supabase} from '../lib/supabase.js'
import './EventsOrganizerCheckinPage.css'

export default function EventsOrganizerCheckinPage({user}){
 const eventId=new URLSearchParams(location.hash.split('?')[1]||'').get('event_id')||''
 const [event,setEvent]=useState(null),[attendees,setAttendees]=useState([]),[loading,setLoading]=useState(true)
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[code,setCode]=useState(''),[checking,setChecking]=useState(false)
 const [camera,setCamera]=useState(false),[cameraError,setCameraError]=useState('')
 const [query,setQuery]=useState('')
 const videoRef=useRef(null),streamRef=useRef(null),frameRef=useRef(null),scanRef=useRef(null),busyRef=useRef(false)
 const refresh=useCallback(async()=>{
  if(!user||!eventId||!supabase){setLoading(false);return}
  setLoading(true);setError('')
  const {data,error:e}=await supabase.functions.invoke('chuka-events-ticketing',{body:{action:'event_attendees',event_id:eventId}})
  if(e||!data?.success){setError(data?.error||e?.message||'Could not load event attendees.');setLoading(false);return}
  setEvent(data.event);setAttendees(data.attendees||[]);setLoading(false)
 },[user?.uid,eventId])
 useEffect(()=>{refresh()},[refresh])
 const stopCamera=useCallback(()=>{
  if(frameRef.current)cancelAnimationFrame(frameRef.current)
  frameRef.current=null
  streamRef.current?.getTracks().forEach(track=>track.stop())
  streamRef.current=null
  if(videoRef.current)videoRef.current.srcObject=null
  setCamera(false)
 },[])
 const checkin=useCallback(async(raw)=>{
  const value=String(raw||'').trim().toUpperCase()
  if(!value||busyRef.current)return
  busyRef.current=true;setChecking(true);setError('');setNotice('')
  try{
   const {data,error:e}=await supabase.functions.invoke('chuka-events-ticketing',{body:{action:'checkin_ticket',ticket_code:value}})
   if(e)throw e
   if(!data?.success)throw new Error(data?.error||'Ticket could not be verified.')
   if(data.already_redeemed){setNotice('DUPLICATE ENTRY BLOCKED · This ticket was already checked in.');}
   else setNotice('ENTRY APPROVED · '+data.ticket_type+' · '+data.event_title)
   setCode('')
   await refresh()
  }catch(e){setError(e.message||'Ticket verification failed.')}
  finally{setChecking(false);busyRef.current=false}
 },[refresh])
 scanRef.current=checkin
 useEffect(()=>{
  if(!camera)return
  let alive=true
  async function start(){
   try{
    if(!('BarcodeDetector' in window))throw new Error('QR scanning is not supported by this browser. Use manual ticket-code entry instead.')
    const detector=new window.BarcodeDetector({formats:['qr_code']})
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
    if(!alive){stream.getTracks().forEach(t=>t.stop());return}
    streamRef.current=stream
    if(videoRef.current){videoRef.current.srcObject=stream;await videoRef.current.play()}
    const scan=async()=>{
     if(!alive||!videoRef.current)return
     try{const found=await detector.detect(videoRef.current);if(found?.length){stopCamera();scanRef.current?.(found[0].rawValue);return}}catch{}
     frameRef.current=requestAnimationFrame(scan)
    }
    frameRef.current=requestAnimationFrame(scan)
   }catch(e){if(alive){setCameraError(e.message||'Could not start the camera.');setCamera(false)}}
  }
  start()
  return()=>{alive=false;if(frameRef.current)cancelAnimationFrame(frameRef.current);streamRef.current?.getTracks().forEach(t=>t.stop());streamRef.current=null}
 },[camera,stopCamera])
 const visible=useMemo(()=>attendees.flatMap(order=>(order.event_tickets||[]).map(ticket=>({...ticket,buyer_name:order.buyer_name,buyer_email:order.buyer_email,ticket_type:order.event_ticket_types?.name||'General Admission'}))).filter(t=>!query||[t.buyer_name,t.buyer_email,t.ticket_code].some(v=>String(v||'').toLowerCase().includes(query.toLowerCase()))),[attendees,query])
 const stats=useMemo(()=>{const all=attendees.flatMap(o=>o.event_tickets||[]);return{total:all.length,checked:all.filter(t=>t.status==='redeemed').length,remaining:all.filter(t=>t.status==='valid').length}},[attendees])
 useEffect(()=>()=>stopCamera(),[stopCamera])
 return <div className="eoc-page">
  <header className="eoc-header"><a href="#/events/manage"><ArrowLeft size={17}/> Organiser workspace</a><b>EVENT ENTRY CONTROL</b><span>CHUKA COMRADES</span></header>
  <main className="eoc-main">
   <section className="eoc-hero"><div><small>ORGANISER CHECK-IN</small><h1>Welcome them<br/><em>in.</em></h1><p>Scan a guest's QR ticket or enter their unique ticket code. Every ticket can be redeemed only once.</p></div><ShieldCheck size={60}/></section>
   {!user?<section className="eoc-empty">Sign in with the organiser account to manage entry.</section>:loading?<section className="eoc-empty">Loading event and attendee list…</section>:!event?<section className="eoc-empty">{error||'Event not found.'}</section>:<>
    <section className="eoc-event-head"><div><small>SELECTED EVENT</small><h2>{event.title}</h2><p>{event.venue} · {new Date(event.starts_at).toLocaleString('en-KE',{dateStyle:'medium',timeStyle:'short'})}</p></div><a href={'#/events/'+encodeURIComponent(event.slug||'')}>View event</a></section>
    <section className="eoc-stats"><div><strong>{stats.total}</strong><span>Tickets issued</span></div><div><strong>{stats.checked}</strong><span>Checked in</span></div><div><strong>{stats.remaining}</strong><span>Still valid</span></div></section>
    <section className="eoc-scanner">
     <div className="eoc-scanner-head"><div><small>LIVE ENTRY SCANNER</small><h3>Scan ticket QR</h3></div>{camera?<button onClick={stopCamera}><CameraOff size={16}/> Stop camera</button>:<button onClick={()=>{setCameraError('');setCamera(true)}}><Camera size={16}/> Open camera</button>}</div>
     {camera&&<video ref={videoRef} className="eoc-video" playsInline muted/>}
     {cameraError&&<p className="eoc-camera-error">{cameraError}</p>}
     <form className="eoc-manual" onSubmit={e=>{e.preventDefault();checkin(code)}}><label htmlFor="eoc-code">Manual ticket code</label><div><input id="eoc-code" value={code} onChange={e=>setCode(e.target.value.toUpperCase())} placeholder="CHUKA-…" autoComplete="off"/><button disabled={checking||!code.trim()}>{checking?'Checking…':'Verify entry'}</button></div></form>
     {notice&&<p className="eoc-result approved"><CheckCircle2 size={17}/>{notice}</p>}
     {error&&<p className="eoc-result denied"><XCircle size={17}/>{error}</p>}
    </section>
    <section className="eoc-attendees"><div className="eoc-attendees-head"><div><small>GUEST REGISTER</small><h3>Attendees <span>{stats.total}</span></h3></div><button onClick={refresh}><RefreshCw size={15}/> Refresh</button></div>
     <div className="eoc-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search guest, email or ticket code"/></div>
     {visible.length===0?<p className="eoc-empty">No matching attendees.</p>:<div className="eoc-attendee-list">{visible.map(t=><article key={t.id}><div><b>{t.buyer_name}</b><span>{t.buyer_email} · {t.ticket_type}</span><code>{t.ticket_code}</code></div><span className={'eoc-ticket-state '+t.status}>{t.status==='redeemed'?'Checked in':t.status==='valid'?'Not checked in':'Cancelled'}</span></article>)}</div>}
    </section>
   </>}
  </main>
 </div>
}
