import { useEffect, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { ArrowLeft, BedDouble, CheckCircle2, House, RefreshCw, CalendarClock, Clock3, TicketCheck, Search, ShieldCheck, MessageSquareWarning, Handshake } from 'lucide-react'
import { auth } from '../lib/firebase.js'
import { hostelSupabase as supabase } from '../lib/supabase.js'
import './student-room-link.css'
import StudentRentPayments from './StudentRentPayments.jsx'
import StudentRoomIssues from './StudentRoomIssues.jsx'

const money = n => Number(n||0).toLocaleString('en-KE')
export default function StudentRoomLinkPage({view='my',student}){
  const [user,setUser]=useState(auth?.currentUser??null)
  const [checking,setChecking]=useState(true)
  const [hostels,setHostels]=useState([])
  const [hostelSearch,setHostelSearch]=useState('')
  const [requests,setRequests]=useState([])
  const [bookingRequests,setBookingRequests]=useState([])
  const [requestHostelId,setRequestHostelId]=useState('')
  const [requestRoomTypeId,setRequestRoomTypeId]=useState('')
  const [requestKind,setRequestKind]=useState('visit')
  const [preferredVisitAt,setPreferredVisitAt]=useState('')
  const [requestNote,setRequestNote]=useState('')
  const [expandedRequestHostelId,setExpandedRequestHostelId]=useState('')
  const [mpesaCodes,setMpesaCodes]=useState({})
  const [paymentInfo,setPaymentInfo]=useState(null)
  const [selectedRoom,setSelectedRoom]=useState('')
  const [loading,setLoading]=useState(true)
  const [hasLoadedOnce,setHasLoadedOnce]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [showSupportForm,setShowSupportForm]=useState(false)
  const [supportCategory,setSupportCategory]=useState('safety')
  const [supportHostelId,setSupportHostelId]=useState('')
  const [supportTitle,setSupportTitle]=useState('')
  const [supportDescription,setSupportDescription]=useState('')
  const [supportReports,setSupportReports]=useState([])
  const [supportSaving,setSupportSaving]=useState(false)
  const [supportNotice,setSupportNotice]=useState('')
  const [supportError,setSupportError]=useState('')
  useEffect(()=>{if(!auth){setChecking(false);return}return onAuthStateChanged(auth,u=>{setUser(u??null);setChecking(false)})},[])
  function mediaUrl(path,bucket){
    if(!path||!supabase)return ''
    return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
  }
  async function load(){
    if(!user||!supabase)return
    setLoading(true);setError('')
    try{
      const profileValues={
        id:user.uid,
        email:user.email||'',
        full_name:student?.full_name||user.displayName||'Student',
        registration_number:student?.registration_number||'',
        faculty:student?.faculty||'',
        course:student?.course||'',
        year_of_study:Number(student?.year_of_study)||null,
        semester:Number(student?.semester)||null,
        phone:student?.phone||null,
        whatsapp:student?.whatsapp||null,
        is_class_rep:Boolean(student?.is_class_rep)
      }
      if(profileValues.registration_number&&profileValues.faculty&&profileValues.course&&profileValues.year_of_study&&profileValues.semester){
        const {error:profileError}=await supabase.from('student_profiles').upsert(profileValues,{onConflict:'id'})
        if(profileError)throw profileError
      }else{
        const {data:profile,error:profileError}=await supabase.from('student_profiles').select('id').eq('id',user.uid).maybeSingle()
        if(profileError)throw profileError
        if(!profile)throw new Error('Complete your student profile before requesting a hostel link.')
      }
      const {data:properties,error:hostelError}=await supabase.from('landlord_hostels').select('id,name,area,landmark,image_paths,hostel_room_types(id,name,description,rent_amount,rent_period,deposit_amount,provided_items,included_in_rent,image_paths,video_path,hostel_rooms(id,room_number,availability,listing_status))').eq('status','approved').order('name')
      if(hostelError)throw hostelError
      setHostels(properties||[])
      const {data:reports}=await supabase.from('hostel_support_reports').select('id,category,title,description,status,staff_response,created_at,updated_at').eq('reporter_id',user.uid).order('created_at',{ascending:false}).limit(10)
      setSupportReports(reports||[])
      const {data:bookingRows,error:bookingError}=await supabase.from('hostel_student_requests').select('id,hostel_id,room_type_id,request_type,status,preferred_visit_at,scheduled_visit_at,room_id,reservation_expires_at,student_note,landlord_note,mpesa_transaction_code,mpesa_code_entered_by,payment_status,payment_submitted_at,payment_reviewed_at,created_at').eq('student_id',user.uid).order('created_at',{ascending:false})
      if(bookingError)throw bookingError
      setBookingRequests(bookingRows||[])
      const {data:links,error:linkError}=await supabase.from('hostel_resident_links').select('id,student_id,room_id,status,initiated_by,created_at,landlord_hostels(name),hostel_rooms(room_number)').eq('student_id',user.uid).order('created_at',{ascending:false})
      if(linkError)throw linkError
      setRequests(links||[])
      const activeLink=(links||[]).find(item=>item.status==='active')
      if(activeLink){const {data:details}=await supabase.rpc('student_get_room_payment_details',{p_room_id:activeLink.room_id});setPaymentInfo(details||null)}else setPaymentInfo(null)
    }catch(e){setError(e.message||'Could not load hostel information.')}finally{setLoading(false);setHasLoadedOnce(true)}
  }
  useEffect(()=>{if(user)load()},[user])
  async function respondInvite(link,status){
    setLoading(true);setError('');setNotice('')
    try{const {error}=await supabase.from('hostel_resident_links').update({status,updated_at:new Date().toISOString()}).eq('id',link.id);if(error)throw error;setNotice(status==='active'?'You are now linked to this hostel room.':'Invitation declined.');await load()}
    catch(e){setError(e.message||'Could not respond to the invitation.')}finally{setLoading(false)}
  }
  async function createVisitOrBooking(event){
    event.preventDefault()
    if(!requestHostelId){setError('Choose a hostel first.');return}
    if(requestKind==='booking'&&!requestRoomTypeId){setError('Choose the room type you want to book.');return}
    setLoading(true);setError('');setNotice('')
    try{
      const values={
        student_id:user.uid,hostel_id:requestHostelId,
        room_type_id:requestRoomTypeId||null,request_type:requestKind,
        status:'pending',preferred_visit_at:requestKind==='visit'&&preferredVisitAt?new Date(preferredVisitAt).toISOString():null,
        student_note:requestNote.trim()||null
      }
      const {error:insertError}=await supabase.from('hostel_student_requests').insert(values)
      if(insertError)throw insertError
      setNotice(requestKind==='visit'?'Your hostel visit request has been sent. The landlord will respond with a visit schedule.':'Your room booking request has been sent. The landlord will contact you and may reserve a specific room.')
      setRequestNote('');setPreferredVisitAt('');setRequestRoomTypeId('');setExpandedRequestHostelId('')
      await load()
    }catch(e){setError(e.message||'Could not send your hostel request.')}
    finally{setLoading(false)}
  }
  async function submitSupportReport(event){
    event.preventDefault()
    setSupportSaving(true);setSupportError('');setSupportNotice('')
    try{
      const {data,error:insertError}=await supabase.from('hostel_support_reports').insert({
        reporter_id:user.uid,
        reporter_email:user.email||'',
        hostel_id:supportHostelId||null,
        category:supportCategory,
        title:supportTitle.trim(),
        description:supportDescription.trim()
      }).select('id,category,title,description,status,staff_response,created_at,updated_at').single()
      if(insertError)throw insertError
      setSupportReports(current=>[data,...current].slice(0,10))
      setSupportTitle('');setSupportDescription('');setSupportHostelId('')
      setSupportNotice('Your report has been sent to the Chuka House Connect support team.')
    }catch(e){setSupportError(e.message||'Could not send your report. Please try again.')}
    finally{setSupportSaving(false)}
  }
  async function submitBookingCode(request){
    const transactionCode=(mpesaCodes[request.id]||'').trim().toUpperCase().replace(/\\s/g,'')
    if(transactionCode.length<6){setError('Enter the M-Pesa transaction code shown on your confirmation message.');return}
    setLoading(true);setError('');setNotice('')
    try{
      const {error:submitError}=await supabase.rpc('student_submit_hostel_booking_mpesa_code',{
        p_request_id:request.id,p_mpesa_transaction_code:transactionCode
      })
      if(submitError)throw submitError
      setNotice('M-Pesa code submitted. Your room remains temporarily reserved while the landlord verifies it.')
      setMpesaCodes(current=>({...current,[request.id]:''}))
      await load()
    }catch(e){setError(e.message||'Could not submit the M-Pesa transaction code.')}
    finally{setLoading(false)}
  }
  async function requestLink(){
    if(!selectedRoom)return
    setLoading(true);setError('');setNotice('')
    try{
      const {error}=await supabase.rpc('student_request_room_link',{p_room_id:selectedRoom})
      if(error)throw error
      setNotice('Your request has been sent to the landlord. Your room link will activate after approval.')
      setSelectedRoom('')
      await load()
    }catch(e){setError(e.message||'Could not send your room link request.')}finally{setLoading(false)}
  }
  const searchTerm=hostelSearch.trim().toLocaleLowerCase()
  // Availability is tracked per physical room; a hostel is discoverable only while at least one published room is free.
  const hasFreeRoom=hostel=>(hostel.hostel_room_types||[]).some(type=>(type.hostel_rooms||[]).some(room=>room.listing_status==='published'&&room.availability==='available'))
  const availableHostels=hostels.filter(hasFreeRoom)
  const visibleHostels=availableHostels.filter(hostel=>!searchTerm||String(hostel.name||'').toLocaleLowerCase().includes(searchTerm))
  const activeRoomLink=requests.find(item=>item.status==='active')
  if(checking || (loading && !hasLoadedOnce))return <main className="srl-page srl-loading-screen" role="status" aria-live="polite"><div className="srl-loader-content"><div className="srl-loader-orbit"><img src={`${import.meta.env.BASE_URL}hostel-logo.png`} alt="Chuka Hostel logo"/></div><strong>Chuka House Connect</strong><span>{checking?'Checking your account…':'Finding available hostels…'}</span><div className="srl-loader-dots" aria-hidden="true"><i/><i/><i/></div></div></main>
  if(!user)return <main className="srl-page"><section className="srl-panel"><h1>Sign in required</h1><p>Sign in to your Chuka Comrades student account to request a room link.</p><a href="#home">Return to Chuka Comrades</a></section></main>
  return <main className="srl-page">
    <header className="srl-top"><a href="#home"><ArrowLeft size={17}/><img src={`${import.meta.env.BASE_URL}hostel-logo.png`} alt=""/><span>Chuka Comrades</span></a><span>{view==='find'?'FIND HOSTEL':'MY HOSTEL'}</span></header>
    <section className="srl-hero"><span className="srl-brand-lockup"><img src={`${import.meta.env.BASE_URL}hostel-logo.png`} alt="Chuka House Connect logo"/><span>CHUKA HOUSE CONNECT</span></span><h1>{view==='find'?'Find a hostel':'My Hostel'}</h1><p>{view==='find'?'Find a safe place to stay, compare rooms and contact landlords directly.':'View your hostel room link, invitations and rent information.'}</p><div className="srl-student-identity"><div><small>STUDENT NAME</small><strong>{student?.full_name||'Profile name unavailable'}</strong></div><div><small>REGISTRATION NUMBER</small><strong>{student?.registration_number||'Not available'}</strong></div></div><nav className="srl-view-switch"><a className={view==='find'?'active':''} href="#/hostel">Find Hostel</a><a className={view==='my'?'active':''} href="#/my-room">My Hostel</a></nav></section>
    {view==='find'&&<section className="srl-safety-panel" aria-label="Hostel safety and support"><div className="srl-safety-icon"><ShieldCheck size={22}/></div><div className="srl-safety-copy"><strong>Stay alert. Find a hostel safely.</strong><p><b>Never get scammed:</b> visit the hostel in person, confirm the room and landlord, and never pay before you have viewed the room and agreed on the terms.</p><p><b>Live safely:</b> arrange meetings in a public place or at the hostel with someone you trust. Do not share passwords, PINs or one-time codes.</p><p><b>Need help?</b> Use the support button below to privately report a suspicious listing, scam attempt or safety concern.</p></div></section>}
    {view==='find'&&<section className="srl-landlord-connect" aria-label="Landlord partnership notice">
      <div className="srl-landlord-connect-icon"><Handshake size={22}/></div>
      <div><span className="srl-landlord-eyebrow">A CHUKA COMMUNITY INVITATION</span><h2>Landlords, let’s work together!</h2>
        <p>We are currently reaching out to landlords and hostel managers across Chuka to improve Chuka House Connect. Your experience and feedback will help us make hostel discovery, room updates and student-landlord communication better for everyone.</p>
        <strong>Let’s come together and build a safer, simpler hostel experience for Chuka students.</strong>
        <span className="srl-landlord-contact">Interested in partnering? Reach out through Chuka Comrades support.</span>
      </div>
    </section>}
    {view==='find'&&<section className="srl-support-panel">
      <button type="button" className="srl-support-toggle" aria-expanded={showSupportForm} onClick={()=>{setShowSupportForm(open=>!open);setSupportError('');setSupportNotice('')}}>
        <span className="srl-support-toggle-icon"><MessageSquareWarning size={18}/></span>
        <span className="srl-support-toggle-copy"><strong>{showSupportForm?'Close support':'Report a hostel issue'}</strong><small>{showSupportForm?'Hide the support form':'Get help with a suspicious listing, scam or hostel concern'}</small></span>
        <span className="srl-support-toggle-mark">{showSupportForm?'−':'+'}</span>
      </button>
      {showSupportForm&&<div className="srl-support-expanded">
      <div className="srl-support-heading"><div><strong>We are here to help</strong><p>Tell the accommodation support team what happened. Your report will be handled by our support team.</p></div></div>
      <form className="srl-support-form" onSubmit={submitSupportReport}>
        <label>What is the issue about?<select value={supportCategory} onChange={e=>setSupportCategory(e.target.value)}><option value="safety">Safety concern</option><option value="scam">Scam or suspicious activity</option><option value="landlord">Landlord behaviour</option><option value="hostel_listing">Incorrect or misleading hostel listing</option><option value="payment">Payment concern</option><option value="other">Other</option></select></label>
        <label>Related hostel (optional)<select value={supportHostelId} onChange={e=>setSupportHostelId(e.target.value)}><option value="">Not about a specific listed hostel</option>{hostels.map(hostel=><option key={hostel.id} value={hostel.id}>{hostel.name} · {hostel.area}</option>)}</select></label>
        <label>Short title<input value={supportTitle} onChange={e=>setSupportTitle(e.target.value)} minLength={4} maxLength={120} placeholder="Briefly describe the problem" required/></label>
        <label>What happened?<textarea value={supportDescription} onChange={e=>setSupportDescription(e.target.value)} minLength={8} maxLength={3000} rows={4} placeholder="Give us enough detail to investigate. Do not include passwords, PINs or one-time codes." required/></label>
        {supportError&&<p className="srl-support-error" role="alert">{supportError}</p>}
        {supportNotice&&<p className="srl-support-success" role="status">{supportNotice}</p>}
        <button className="srl-submit" type="submit" disabled={supportSaving}>{supportSaving?'Sending report…':'Send report securely'}</button>
      </form>}
      </div>}
      {showSupportForm&&supportReports.length>0&&<div className="srl-support-history"><strong>Your recent reports</strong>{supportReports.map(report=><article key={report.id}><div><b>{report.title}</b><small>{report.category.replaceAll('_',' ')} · {new Date(report.created_at).toLocaleString()}</small></div><span className={'srl-status '+report.status}>{report.status.replaceAll('_',' ')}</span>{report.staff_response&&<p>{report.staff_response}</p>}</article>)}</div>}
    </section>}
    {notice&&<div className="srl-notice"><CheckCircle2 size={17}/>{notice}</div>}
    {error&&<div className="srl-error">{error}</div>}
    {view==='find' && <section className="srl-panel">
      <div className="srl-title"><div><h2>Available hostels</h2><p>Search using the hostel name.</p></div><button onClick={load} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
      <label className="srl-hostel-search"><Search size={18}/><input type="search" value={hostelSearch} onChange={e=>setHostelSearch(e.target.value)} placeholder="Search hostel name…" aria-label="Search hostel name"/><button type="button" onClick={()=>setHostelSearch('')} disabled={!hostelSearch}>Clear</button></label>
      {loading?<p className="srl-empty">Loading verified hostels…</p>:availableHostels.length===0?<p className="srl-empty">No hostels currently have free rooms available.</p>:visibleHostels.length===0?<p className="srl-empty">No hostels match “{hostelSearch}”. Try another hostel name.</p>:<div className="srl-list">{visibleHostels.map(hostel=><article className="srl-hostel" key={hostel.id}>
        {hostel.image_paths?.length>0&&<div className="srl-hostel-gallery">{hostel.image_paths.map((path,index)=><img key={path} src={mediaUrl(path,'hostel-images')} alt={`${hostel.name} photo ${index+1}`} loading="lazy"/>)}</div>}
        <div className="srl-hostel-head"><House size={18}/><div><b>{hostel.name}</b><small>{hostel.area} · {hostel.landmark}</small></div></div>
        <div className="srl-hostel-request">
          <button type="button" className="srl-hostel-request-toggle" aria-expanded={expandedRequestHostelId===hostel.id} onClick={()=>{
            const opening=expandedRequestHostelId!==hostel.id;
            setExpandedRequestHostelId(opening?hostel.id:'');
            setRequestHostelId(hostel.id);
            setRequestRoomTypeId('');
            setRequestNote('');
            setPreferredVisitAt('');
          }}>
            <span><CalendarClock size={16}/><span><b>Request visit / book a room</b><small>Send a request directly to this landlord</small></span></span>
            <span className="srl-toggle-indicator">{expandedRequestHostelId===hostel.id?'Hide form':'Show form'} <b>{expandedRequestHostelId===hostel.id?'−':'+'}</b></span>
          </button>
          {expandedRequestHostelId===hostel.id&&<div className="srl-hostel-request-body">
            <form className="srl-booking-form" onSubmit={createVisitOrBooking}>
              <label>What would you like to do?<select value={requestKind} onChange={e=>{setRequestKind(e.target.value);setPreferredVisitAt('')}}><option value="visit">Request a hostel visit</option><option value="booking">Request to book a room</option></select></label>
              <label>Room type {requestKind==='booking'?'(required)':'(optional)'}<select value={requestRoomTypeId} onChange={e=>setRequestRoomTypeId(e.target.value)} required={requestKind==='booking'}><option value="">{requestKind==='booking'?'Choose room type':'Any room type'}</option>{(hostel.hostel_room_types||[]).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
              {requestKind==='visit'&&<label>Preferred visit date and time (optional)<input type="datetime-local" min={new Date().toISOString().slice(0,16)} value={preferredVisitAt} onChange={e=>setPreferredVisitAt(e.target.value)}/></label>}
              <label className="srl-wide">Message to landlord (optional)<textarea rows="3" maxLength="1000" value={requestNote} onChange={e=>setRequestNote(e.target.value)} placeholder={requestKind==='visit'?'Tell the landlord when you would like to view the hostel.':'Share any room requirements or questions.'}/></label>
              <button className="srl-submit srl-wide" type="submit" disabled={loading}>{loading?'Sending request…':requestKind==='visit'?'Send visit request':'Send booking request'}</button>
            </form>
            <p className="srl-booking-hint">Chuka House Connect is free. Any rent or deposit is agreed directly with the landlord. View the room first, meet safely in public, and never pay before you have verified the room and landlord.</p>
          </div>}
        </div>
        {(hostel.hostel_room_types||[]).map(type=><div className="srl-type" key={type.id}>
          <div><strong>{type.name}</strong><small>KSh {money(type.rent_amount)} / {type.rent_period} · Deposit KSh {money(type.deposit_amount)}</small>
            {type.description&&<p className="srl-type-description">{type.description}</p>}
            {!!type.provided_items?.length&&<small><b>Provided:</b> {type.provided_items.join(', ')}</small>}
            {!!type.included_in_rent?.length&&<small><b>Included:</b> {type.included_in_rent.join(', ')}</small>}
          </div>
          <div className="srl-type-media">
            {!!type.image_paths?.length&&<div className="srl-room-gallery">{type.image_paths.map((path,index)=><img key={path} src={mediaUrl(path,'hostel-room-media')} alt={`${type.name} photo ${index+1}`} loading="lazy"/>)}</div>}
            {type.video_path&&<video className="srl-room-video" src={mediaUrl(type.video_path,'hostel-room-media')} controls playsInline preload="metadata" aria-label={`${type.name} room video`}/>}
          </div>
          <div className="srl-room-pills">{(type.hostel_rooms||[]).filter(room=>room.listing_status==='published'&&room.availability==='available').map(room=><button type="button" key={room.id} className={selectedRoom===room.id?'selected':''} onClick={()=>setSelectedRoom(room.id)}><BedDouble size={13}/>{room.room_number}<small>Available</small></button>)}{!(type.hostel_rooms||[]).some(room=>room.listing_status==='published'&&room.availability==='available')&&<small className="srl-no-rooms">No rooms currently available in this category.</small>}</div>
        </div>)}</article>)}</div>}
      <button className="srl-submit" disabled={!selectedRoom||loading} onClick={requestLink}>{loading?'Please wait…':'Request to link this room'}</button>
    </section>}
    {view==='my' && <section className="srl-panel srl-booking-tracker">
      <div className="srl-title"><div><h2>Your visits & booking requests</h2><p>Follow up on requests sent to hostel landlords.</p></div><TicketCheck size={20}/></div>
      {bookingRequests.length===0?<p className="srl-empty">You have not requested a hostel visit or room booking yet. <a href="#/hostel">Explore hostels</a>.</p>:<div className="srl-booking-request-list">{bookingRequests.map(item=>{
        const hostel=hostels.find(h=>h.id===item.hostel_id)
        const roomType=hostel?.hostel_room_types?.find(t=>t.id===item.room_type_id)
        const statusText=(item.status||'pending').replaceAll('_',' ')
        return <article className="srl-booking-request" key={item.id}>
          <div className="srl-booking-request-head"><div><span>{item.request_type==='visit'?'HOSTEL VISIT':'ROOM BOOKING'}</span><h3>{hostel?.name||'Hostel request'}</h3><small>{roomType?.name||'Any room type'} · Sent {new Date(item.created_at).toLocaleString()}</small></div><b className={'srl-status '+item.status}>{statusText}</b></div>
          {item.preferred_visit_at&&<p><Clock3 size={14}/> Preferred visit: {new Date(item.preferred_visit_at).toLocaleString()}</p>}
          {item.scheduled_visit_at&&<p className="srl-scheduled"><CalendarClock size={14}/> Landlord scheduled: {new Date(item.scheduled_visit_at).toLocaleString()}</p>}
          {item.reservation_expires_at&&<p className="srl-deadline"><Clock3 size={14}/> Temporary reservation expires: <b>{new Date(item.reservation_expires_at).toLocaleString()}</b></p>}
          {item.landlord_note&&<div className="srl-landlord-reply"><b>Landlord message</b><span>{item.landlord_note}</span></div>}
          {item.request_type==='booking'&&item.status==='reserved'&&<div className="srl-code-submit">
            <div><b>Room temporarily reserved</b><small>Pay the deposit directly to the landlord. Enter only the M-Pesa transaction code — no amount is collected here.</small></div>
            {item.payment_status==='submitted'&&<p className="srl-code-pending">Code submitted: {item.mpesa_transaction_code} · Waiting for landlord approval.</p>}
            {item.payment_status==='rejected'&&<p className="srl-code-rejected">The landlord rejected the previous code. Check your M-Pesa message and submit the correct code.</p>}
            <label>M-Pesa transaction code<input value={mpesaCodes[item.id]||''} onChange={e=>setMpesaCodes(v=>({...v,[item.id]:e.target.value.toUpperCase().replace(/\\s/g,'')}))} maxLength={24} placeholder="e.g. QGH7ABC123"/></label>
            <button type="button" onClick={()=>submitBookingCode(item)} disabled={loading||(mpesaCodes[item.id]||'').trim().length<6}>{item.payment_status==='submitted'?'Submit corrected code':'Submit M-Pesa code'}</button>
          </div>}
          {item.status==='booked'&&<div className="srl-booking-confirmed"><CheckCircle2 size={16}/> Deposit confirmed by landlord. Your room is marked booked. This does not automatically create your My Hostel room link.</div>}
          {item.status==='expired'&&<div className="srl-booking-expired">The temporary reservation expired and the room is available again. Contact the landlord if you still want it.</div>}
          {item.status==='rejected'&&<div className="srl-booking-expired">The landlord declined this request.</div>}
        </article>
      })}</div>}
    </section>}
    {view==='my' && <section className="srl-panel"><div className="srl-title"><div><h2>Your hostel activity</h2><p>Track requests and invitations connected to your account.</p></div></div>{requests.length===0?<p className="srl-empty">You do not have a linked hostel yet. <a href="#/hostel">Find an approved hostel</a> to get started.</p>:requests.map(item=><div className="srl-request" key={item.id}><div><b>{item.landlord_hostels?.name||'Hostel'} · Room {item.hostel_rooms?.room_number||'—'}</b><small>{item.initiated_by==='student'?'You requested this link':'Landlord invited you'}</small></div>{item.status==='pending'&&item.initiated_by==='landlord'?<div className="srl-invite-actions"><button onClick={()=>respondInvite(item,'active')} disabled={loading}>Accept</button><button onClick={()=>respondInvite(item,'rejected')} disabled={loading}>Decline</button></div>:<span className={'srl-status '+item.status}>{item.status.replace('_',' ')}</span>}</div>)}</section>}
    {view==='my' && activeRoomLink&&<StudentRoomIssues roomLink={{...activeRoomLink,student_id:user.uid}}/>}
    {view==='my' && requests.some(item=>item.status==='active')&&<StudentRentPayments user={user}/>}
    {view==='my' && paymentInfo&&<section className="srl-panel"><div className="srl-title"><div><h2>Rent & deposit payment details</h2><p>Use the landlord's saved payment instructions. Pay the landlord directly.</p></div></div>
      {paymentInfo.enabled_methods?.includes('mpesa')&&<div className="srl-payment-row"><b>M-Pesa · {paymentInfo.mpesa_method==='send_money'?'Send Money':paymentInfo.mpesa_method==='till'?'Buy Goods Till':'Paybill'}</b><strong>{paymentInfo.mpesa_method==='send_money'?paymentInfo.mpesa_send_money_phone:paymentInfo.mpesa_method==='till'?paymentInfo.mpesa_till_number:`${paymentInfo.mpesa_paybill_number||'—'} · Account ${paymentInfo.mpesa_account_number||'—'}`} · {paymentInfo.mpesa_account_name||''}</strong></div>}
      {paymentInfo.enabled_methods?.includes('bank')&&<div className="srl-payment-row"><b>Bank transfer</b><strong>{paymentInfo.bank_name||'—'} · {paymentInfo.bank_account_name||'—'} · {paymentInfo.bank_account_number||'—'}</strong></div>}
      {!paymentInfo.enabled_methods?.length&&<p className="srl-empty">Your landlord has not added payment details yet.</p>}
    </section>}
  </main>
}
