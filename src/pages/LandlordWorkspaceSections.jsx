import { useEffect, useState } from 'react'
import { Banknote, Building2, CheckCircle2, CreditCard, Phone, Plus, RefreshCw, Users, XCircle } from 'lucide-react'
import { hostelSupabase as supabase } from '../lib/supabase.js'
import './landlord-workspace-sections.css'
import LandlordRentCollection from './LandlordRentCollection.jsx'

const emptyPayment = { mpesa_method:'send_money', mpesa_send_money_phone:'', mpesa_till_number:'', mpesa_paybill_number:'', mpesa_account_number:'', mpesa_account_name:'', bank_name:'', bank_account_name:'', bank_account_number:'', enabled_methods:[] }
const methods = [{id:'mpesa',label:'M-Pesa'},{id:'bank',label:'Bank transfer'}]

export default function LandlordWorkspaceSections({ section, user, hostels }) {
  const [payment,setPayment]=useState(emptyPayment)
  const [links,setLinks]=useState([])
  const [rooms,setRooms]=useState([])
  const [registration,setRegistration]=useState('')
  const [roomId,setRoomId]=useState('')
  const [saving,setSaving]=useState(false)
  const [loading,setLoading]=useState(false)
  const [notice,setNotice]=useState('')
  const [error,setError]=useState('')

  async function loadPayment(){
    const {data,error}=await supabase.from('landlord_payment_details').select('*').eq('landlord_id',user.uid).maybeSingle()
    if(error) throw error
    setPayment({...emptyPayment,...(data||{})})
  }
  async function loadLinks(){
    const {data,error}=await supabase.rpc('landlord_list_resident_links')
    if(error) throw error
    setLinks(data||[])
  }
  async function loadRooms(){
    if(!hostels.length){setRooms([]);return}
    const ids=hostels.map(h=>h.id)
    const {data:types,error:typeError}=await supabase.from('hostel_room_types').select('id,hostel_id,name').in('hostel_id',ids)
    if(typeError) throw typeError
    if(!types?.length){setRooms([]);return}
    const {data,error}=await supabase.from('hostel_rooms').select('id,room_number,room_type_id,listing_status').in('room_type_id',types.map(t=>t.id)).order('room_number')
    if(error) throw error
    const typeMap=Object.fromEntries(types.map(t=>[t.id,t]))
    const hostelMap=Object.fromEntries(hostels.map(h=>[h.id,h.name]))
    setRooms((data||[]).map(r=>({...r,typeName:typeMap[r.room_type_id]?.name,hostelName:hostelMap[typeMap[r.room_type_id]?.hostel_id]})))
  }
  async function refresh(){
    setLoading(true);setError('')
    try { if(section==='payments') await loadPayment(); if(section==='tenants'||section==='requests') {await loadLinks();await loadRooms()} }
    catch(e){setError(e.message||'Could not load this section.')} finally{setLoading(false)}
  }
  useEffect(()=>{refresh()},[section,user?.uid,hostels.length])

  async function savePayment(e){
    e.preventDefault();setSaving(true);setError('');setNotice('')
    try {
      if(payment.enabled_methods.includes('mpesa') && (!payment.mpesa_account_name.trim() || (payment.mpesa_method==='send_money'&&!payment.mpesa_send_money_phone.trim()) || (payment.mpesa_method==='till'&&!payment.mpesa_till_number.trim()) || (payment.mpesa_method==='paybill'&&(!payment.mpesa_paybill_number.trim()||!payment.mpesa_account_number.trim())))){setError('Complete the selected M-Pesa details and display name.');setSaving(false);return}
      if(payment.enabled_methods.includes('bank')&&(!payment.bank_name.trim()||!payment.bank_account_name.trim()||!payment.bank_account_number.trim())){setError('Complete all bank transfer details.');setSaving(false);return}
      const values={...payment,landlord_id:user.uid,updated_at:new Date().toISOString()}
      const {error}=await supabase.from('landlord_payment_details').upsert(values,{onConflict:'landlord_id'})
      if(error) throw error
      setNotice('Your rent and deposit payment instructions have been saved.')
    } catch(e){setError(e.message||'Could not save payment details.')} finally{setSaving(false)}
  }
  function toggleMethod(id){setPayment(p=>({...p,enabled_methods:p.enabled_methods.includes(id)?p.enabled_methods.filter(x=>x!==id):[...p.enabled_methods,id]}))}
  async function invite(e){
    e.preventDefault();setSaving(true);setError('');setNotice('')
    try {
      const {data,error}=await supabase.rpc('landlord_invite_student',{p_registration_number:registration.trim(),p_room_id:roomId})
      if(error) throw error
      setNotice('Invitation sent. The student must accept it before becoming a linked resident.')
      setRegistration('');setRoomId('');await loadLinks()
    } catch(e){setError(e.message||'Could not send student invitation.')} finally{setSaving(false)}
  }
  async function respond(link,status){
    setSaving(true);setError('');setNotice('')
    try {
      const {error}=await supabase.from('hostel_resident_links').update({status,updated_at:new Date().toISOString()}).eq('id',link.id)
      if(error) throw error
      setNotice(status==='active'?'Student link request approved.':'Student link request rejected.')
      await loadLinks(); window.dispatchEvent(new Event('hostel-resident-links-updated'))
    } catch(e){setError(e.message||'Could not update request.')} finally{setSaving(false)}
  }

  return <section className="lws-wrap">
    <div className="lws-heading"><div><span>LANDLORD WORKSPACE</span><h1>{section==='payments'?'Payment details':'Students & room links'}</h1><p>{section==='payments'?'Set the payment instructions students will use for rent and deposits.':'Connect students who already live in your hostels, and review student link requests.'}</p></div><button className="lws-refresh" onClick={refresh} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
    {notice&&<div className="lws-notice"><CheckCircle2 size={17}/>{notice}</div>}
    {error&&<div className="lws-error"><XCircle size={17}/>{error}</div>}
    {loading?<div className="lws-loading">Loading…</div>:section==='payments'?<form className="lws-card" onSubmit={savePayment}>
      <div className="lws-card-title"><span><CreditCard size={19}/></span><div><h2>How students can pay you</h2><p>These details are shown to students for rent and deposit payments. Money goes directly to you, not Chuka Comrades.</p></div></div>
      <div className="lws-methods">{methods.map(m=><label key={m.id} className={payment.enabled_methods.includes(m.id)?'selected':''}><input type="checkbox" checked={payment.enabled_methods.includes(m.id)} onChange={()=>toggleMethod(m.id)}/>{m.label}</label>)}</div>
      {payment.enabled_methods.includes('mpesa')&&<div className="lws-group"><h3><Phone size={16}/> M-Pesa details</h3><label>Payment option<select value={payment.mpesa_method} onChange={e=>setPayment(p=>({...p,mpesa_method:e.target.value}))}><option value="send_money">Send money to phone</option><option value="till">Buy Goods Till</option><option value="paybill">Paybill</option></select></label>{payment.mpesa_method==='send_money'&&<label>M-Pesa phone number<input value={payment.mpesa_send_money_phone} onChange={e=>setPayment(p=>({...p,mpesa_send_money_phone:e.target.value}))} placeholder="07XX XXX XXX"/></label>}{payment.mpesa_method==='till'&&<label>Till number<input value={payment.mpesa_till_number} onChange={e=>setPayment(p=>({...p,mpesa_till_number:e.target.value}))}/></label>}{payment.mpesa_method==='paybill'&&<div className="lws-fields"><label>Paybill number<input value={payment.mpesa_paybill_number} onChange={e=>setPayment(p=>({...p,mpesa_paybill_number:e.target.value}))}/></label><label>Account number<input value={payment.mpesa_account_number} onChange={e=>setPayment(p=>({...p,mpesa_account_number:e.target.value}))}/></label></div>}<label>Display name<input value={payment.mpesa_account_name} onChange={e=>setPayment(p=>({...p,mpesa_account_name:e.target.value}))} placeholder="Name students see before paying"/></label></div>}
      {payment.enabled_methods.includes('bank')&&<div className="lws-group"><h3><Building2 size={16}/> Bank transfer</h3><div className="lws-fields"><label>Bank name<input value={payment.bank_name} onChange={e=>setPayment(p=>({...p,bank_name:e.target.value}))}/></label><label>Account name<input value={payment.bank_account_name} onChange={e=>setPayment(p=>({...p,bank_account_name:e.target.value}))}/></label></div><label>Account number<input value={payment.bank_account_number} onChange={e=>setPayment(p=>({...p,bank_account_number:e.target.value}))}/></label></div>}
      <p className="lws-note">Keep your payment details accurate. Students will use these instructions for both rent and deposits.</p>
      <button className="lws-save" disabled={saving||!payment.enabled_methods.length}>{saving?'Saving…':'Save payment details'}</button>
    </form>:<>
      <form className="lws-card" onSubmit={invite}>
        <div className="lws-card-title"><span><Users size={19}/></span><div><h2>Link an existing tenant</h2><p>Invite a student already accommodated in one of your rooms. They must accept before the link becomes active.</p></div></div>
        <div className="lws-fields"><label>Student registration number<input value={registration} onChange={e=>setRegistration(e.target.value)} placeholder="e.g. EENG/001/23" required/></label><label>Hostel room<select value={roomId} onChange={e=>setRoomId(e.target.value)} required><option value="">Select room</option>{rooms.map(r=><option key={r.id} value={r.id}>{r.hostelName} · {r.typeName} · {r.room_number}</option>)}</select></label></div>
        <button className="lws-save" disabled={saving||!registration.trim()||!roomId}><Plus size={16}/> Send invitation</button>
      </form>
      <div className="lws-card"><div className="lws-card-title"><span><Users size={19}/></span><div><h2>Room link requests</h2><p>Approve requests from students who say they already live in your hostels.</p></div></div>
        {links.length===0?<p className="lws-empty">No student link requests or invitations yet.</p>:<div className="lws-list">{links.map(link=><article key={link.id} className="lws-link-row"><div><strong>{link.student_name||'Student'}</strong><small>{link.registration_number||'Registration unavailable'} · {link.hostel_name||'Hostel'} · Room {link.room_number||'—'}</small><small>{link.initiated_by==='student'?'Student requested a link':'Landlord invitation'} · {link.status}</small></div>{link.status==='pending'&&link.initiated_by==='student'&&<div className="lws-actions"><button type="button" onClick={()=>respond(link,'active')} disabled={saving}>Approve</button><button type="button" onClick={()=>respond(link,'rejected')} disabled={saving}>Reject</button></div>}{link.status==='pending'&&link.initiated_by==='landlord'&&<span className="lws-pending">Awaiting student</span>}</article>)}</div>}
      </div>
      <LandlordRentCollection />
    </>}
  </section>
}
