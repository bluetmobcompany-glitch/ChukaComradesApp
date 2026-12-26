import { useEffect, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { ArrowLeft, BedDouble, CheckCircle2, House, RefreshCw } from 'lucide-react'
import { auth } from '../lib/firebase.js'
import { supabase } from '../lib/supabase.js'
import './student-room-link.css'

const money = n => Number(n||0).toLocaleString('en-KE')
export default function StudentRoomLinkPage(){
  const [user,setUser]=useState(auth?.currentUser??null)
  const [checking,setChecking]=useState(true)
  const [hostels,setHostels]=useState([])
  const [requests,setRequests]=useState([])
  const [selectedRoom,setSelectedRoom]=useState('')
  const [loading,setLoading]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  useEffect(()=>{if(!auth){setChecking(false);return}return onAuthStateChanged(auth,u=>{setUser(u??null);setChecking(false)})},[])
  async function load(){
    if(!user||!supabase)return
    setLoading(true);setError('')
    try{
      const {data:profile,error:profileError}=await supabase.from('student_profiles').select('id').eq('id',user.uid).maybeSingle()
      if(profileError)throw profileError
      if(!profile)throw new Error('Complete your student profile before requesting a hostel link.')
      const {data:properties,error:hostelError}=await supabase.from('landlord_hostels').select('id,name,area,landmark,hostel_room_types(id,name,rent_amount,rent_period,deposit_amount,hostel_rooms(id,room_number,availability,listing_status))').eq('status','approved').order('name')
      if(hostelError)throw hostelError
      setHostels(properties||[])
      const {data:links,error:linkError}=await supabase.from('hostel_resident_links').select('id,status,initiated_by,created_at,landlord_hostels(name),hostel_rooms(room_number)').order('created_at',{ascending:false})
      if(linkError)throw linkError
      setRequests(links||[])
    }catch(e){setError(e.message||'Could not load hostel information.')}finally{setLoading(false)}
  }
  useEffect(()=>{if(user)load()},[user])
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
    <header className="srl-top"><a href="#home"><ArrowLeft size={17}/> Chuka Comrades</a><span>MY ROOM</span></header>
    <section className="srl-hero"><span><House size={20}/> CHUKA HOUSE CONNECT</span><h1>Link your current hostel</h1><p>Already accommodated in a Chuka hostel? Find your room and request to be linked to its landlord.</p></section>
    {notice&&<div className="srl-notice"><CheckCircle2 size={17}/>{notice}</div>}
    {error&&<div className="srl-error">{error}</div>}
    <section className="srl-panel">
      <div className="srl-title"><div><h2>Find your room</h2><p>Choose the hostel and room where you currently live.</p></div><button onClick={load} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
      {loading?<p className="srl-empty">Loading verified hostels…</p>:hostels.length===0?<p className="srl-empty">No published hostels are available yet.</p>:<div className="srl-list">{hostels.map(hostel=><article className="srl-hostel" key={hostel.id}><div className="srl-hostel-head"><House size={18}/><div><b>{hostel.name}</b><small>{hostel.area} · {hostel.landmark}</small></div></div>{(hostel.hostel_room_types||[]).map(type=><div className="srl-type" key={type.id}><div><strong>{type.name}</strong><small>KSh {money(type.rent_amount)} / {type.rent_period} · Deposit KSh {money(type.deposit_amount)}</small></div><div className="srl-room-pills">{(type.hostel_rooms||[]).filter(room=>room.listing_status==='published').map(room=><button type="button" key={room.id} className={selectedRoom===room.id?'selected':''} onClick={()=>setSelectedRoom(room.id)}><BedDouble size={13}/>{room.room_number}<small>{room.availability}</small></button>)}</div></div>)}</article>)}</div>}
      <button className="srl-submit" disabled={!selectedRoom||loading} onClick={requestLink}>{loading?'Please wait…':'Request to link this room'}</button>
    </section>
    <section className="srl-panel"><div className="srl-title"><div><h2>Your room link activity</h2><p>Track requests and invitations connected to your account.</p></div></div>{requests.length===0?<p className="srl-empty">You do not have any room link requests yet.</p>:requests.map(item=><div className="srl-request" key={item.id}><div><b>{item.landlord_hostels?.name||'Hostel'} · Room {item.hostel_rooms?.room_number||'—'}</b><small>{item.initiated_by==='student'?'You requested this link':'Landlord invited you'}</small></div><span className={'srl-status '+item.status}>{item.status.replace('_',' ')}</span></div>)}</section>
  </main>
}
