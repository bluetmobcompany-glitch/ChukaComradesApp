import { useEffect, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { ArrowLeft, BedDouble, CheckCircle2, House, RefreshCw } from 'lucide-react'
import { auth } from '../lib/firebase.js'
import { supabase } from '../lib/supabase.js'
import './student-room-link.css'
import StudentRentPayments from './StudentRentPayments.jsx'

const money = n => Number(n||0).toLocaleString('en-KE')
export default function StudentRoomLinkPage({view='my',student}){
  const [user,setUser]=useState(auth?.currentUser??null)
  const [checking,setChecking]=useState(true)
  const [hostels,setHostels]=useState([])
  const [requests,setRequests]=useState([])
  const [paymentInfo,setPaymentInfo]=useState(null)
  const [selectedRoom,setSelectedRoom]=useState('')
  const [loading,setLoading]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  useEffect(()=>{if(!auth){setChecking(false);return}return onAuthStateChanged(auth,u=>{setUser(u??null);setChecking(false)})},[])
  function mediaUrl(path,bucket){
    if(!path||!supabase)return ''
    return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
  }
  async function load(){
    if(!user||!supabase)return
    setLoading(true);setError('')
    try{
      const {data:profile,error:profileError}=await supabase.from('student_profiles').select('id').eq('id',user.uid).maybeSingle()
      if(profileError)throw profileError
      if(!profile)throw new Error('Complete your student profile before requesting a hostel link.')
      const {data:properties,error:hostelError}=await supabase.from('landlord_hostels').select('id,name,area,landmark,image_paths,hostel_room_types(id,name,description,rent_amount,rent_period,deposit_amount,provided_items,included_in_rent,image_paths,video_path,hostel_rooms(id,room_number,availability,listing_status))').eq('status','approved').order('name')
      if(hostelError)throw hostelError
      setHostels(properties||[])
      const {data:links,error:linkError}=await supabase.from('hostel_resident_links').select('id,room_id,status,initiated_by,created_at,landlord_hostels(name),hostel_rooms(room_number)').order('created_at',{ascending:false})
      if(linkError)throw linkError
      setRequests(links||[])
      const activeLink=(links||[]).find(item=>item.status==='active')
      if(activeLink){const {data:details}=await supabase.rpc('student_get_room_payment_details',{p_room_id:activeLink.room_id});setPaymentInfo(details||null)}else setPaymentInfo(null)
    }catch(e){setError(e.message||'Could not load hostel information.')}finally{setLoading(false)}
  }
  useEffect(()=>{if(user)load()},[user])
  async function respondInvite(link,status){
    setLoading(true);setError('');setNotice('')
    try{const {error}=await supabase.from('hostel_resident_links').update({status,updated_at:new Date().toISOString()}).eq('id',link.id);if(error)throw error;setNotice(status==='active'?'You are now linked to this hostel room.':'Invitation declined.');await load()}
    catch(e){setError(e.message||'Could not respond to the invitation.')}finally{setLoading(false)}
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
  if(checking)return <main className="srl-page"><p>Checking your account…</p></main>
  if(!user)return <main className="srl-page"><section className="srl-panel"><h1>Sign in required</h1><p>Sign in to your Chuka Comrades student account to request a room link.</p><a href="#home">Return to Chuka Comrades</a></section></main>
  return <main className="srl-page">
    <header className="srl-top"><a href="#home"><ArrowLeft size={17}/> Chuka Comrades</a><span>{view==='find'?'FIND HOSTEL':'MY HOSTEL'}</span></header>
    <section className="srl-hero"><span><House size={20}/> CHUKA HOUSE CONNECT</span><h1>{view==='find'?'Find a hostel':'My Hostel'}</h1><p>{view==='find'?'Explore approved hostels, compare room types and request a link to your chosen room.':'View your hostel room link, invitations and rent information.'}</p><div className="srl-student-identity"><div><small>STUDENT NAME</small><strong>{student?.full_name||'Profile name unavailable'}</strong></div><div><small>REGISTRATION NUMBER</small><strong>{student?.registration_number||'Not available'}</strong></div></div><nav className="srl-view-switch"><a className={view==='find'?'active':''} href="#/hostel">Find Hostel</a><a className={view==='my'?'active':''} href="#/my-room">My Hostel</a></nav></section>
    {notice&&<div className="srl-notice"><CheckCircle2 size={17}/>{notice}</div>}
    {error&&<div className="srl-error">{error}</div>}
    {view==='find' && <section className="srl-panel">
      <div className="srl-title"><div><h2>Available hostels</h2><p>Choose the hostel and room where you currently live.</p></div><button onClick={load} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
      {loading?<p className="srl-empty">Loading verified hostels…</p>:hostels.length===0?<p className="srl-empty">No published hostels are available yet.</p>:<div className="srl-list">{hostels.map(hostel=><article className="srl-hostel" key={hostel.id}>
        {hostel.image_paths?.length>0&&<div className="srl-hostel-gallery">{hostel.image_paths.map((path,index)=><img key={path} src={mediaUrl(path,'hostel-images')} alt={`${hostel.name} photo ${index+1}`} loading="lazy"/>)}</div>}
        <div className="srl-hostel-head"><House size={18}/><div><b>{hostel.name}</b><small>{hostel.area} · {hostel.landmark}</small></div></div>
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
          <div className="srl-room-pills">{(type.hostel_rooms||[]).filter(room=>room.listing_status==='published').map(room=><button type="button" key={room.id} className={selectedRoom===room.id?'selected':''} onClick={()=>setSelectedRoom(room.id)}><BedDouble size={13}/>{room.room_number}<small>{room.availability}</small></button>)}</div>
        </div>)}</article>)}</div>}
      <button className="srl-submit" disabled={!selectedRoom||loading} onClick={requestLink}>{loading?'Please wait…':'Request to link this room'}</button>
    </section>}
    {view==='my' && <section className="srl-panel"><div className="srl-title"><div><h2>Your hostel activity</h2><p>Track requests and invitations connected to your account.</p></div></div>{requests.length===0?<p className="srl-empty">You do not have a linked hostel yet. <a href="#/hostel">Find an approved hostel</a> to get started.</p>:requests.map(item=><div className="srl-request" key={item.id}><div><b>{item.landlord_hostels?.name||'Hostel'} · Room {item.hostel_rooms?.room_number||'—'}</b><small>{item.initiated_by==='student'?'You requested this link':'Landlord invited you'}</small></div>{item.status==='pending'&&item.initiated_by==='landlord'?<div className="srl-invite-actions"><button onClick={()=>respondInvite(item,'active')} disabled={loading}>Accept</button><button onClick={()=>respondInvite(item,'rejected')} disabled={loading}>Decline</button></div>:<span className={'srl-status '+item.status}>{item.status.replace('_',' ')}</span>}</div>)}</section>}
    {view==='my' && requests.some(item=>item.status==='active')&&<StudentRentPayments user={user}/>}
    {view==='my' && paymentInfo&&<section className="srl-panel"><div className="srl-title"><div><h2>Rent & deposit payment details</h2><p>Use the landlord's saved payment instructions. Pay the landlord directly.</p></div></div>
      {paymentInfo.enabled_methods?.includes('mpesa')&&<div className="srl-payment-row"><b>M-Pesa · {paymentInfo.mpesa_method==='send_money'?'Send Money':paymentInfo.mpesa_method==='till'?'Buy Goods Till':'Paybill'}</b><strong>{paymentInfo.mpesa_method==='send_money'?paymentInfo.mpesa_send_money_phone:paymentInfo.mpesa_method==='till'?paymentInfo.mpesa_till_number:`${paymentInfo.mpesa_paybill_number||'—'} · Account ${paymentInfo.mpesa_account_number||'—'}`} · {paymentInfo.mpesa_account_name||''}</strong></div>}
      {paymentInfo.enabled_methods?.includes('bank')&&<div className="srl-payment-row"><b>Bank transfer</b><strong>{paymentInfo.bank_name||'—'} · {paymentInfo.bank_account_name||'—'} · {paymentInfo.bank_account_number||'—'}</strong></div>}
      {!paymentInfo.enabled_methods?.length&&<p className="srl-empty">Your landlord has not added payment details yet.</p>}
    </section>}
  </main>
}
