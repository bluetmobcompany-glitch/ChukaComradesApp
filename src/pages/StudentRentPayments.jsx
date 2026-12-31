import { useEffect,useState } from 'react'
import { hostelSupabase as supabase } from '../lib/supabase.js'
import './student-rent-payments.css'
const money=n=>Number(n||0).toLocaleString('en-KE')
export default function StudentRentPayments({user}){
 const [charges,setCharges]=useState([]),[loading,setLoading]=useState(false),[busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const [amounts,setAmounts]=useState({}),[methods,setMethods]=useState({}),[refs,setRefs]=useState({})
 async function load(){setLoading(true);setError('');try{const {data,error}=await supabase.from('hostel_room_charges').select('*,hostel_rooms(room_number,hostel_room_types(name,landlord_hostels(name)))').eq('student_id',user.uid).neq('status','cancelled').order('due_date',{ascending:false});if(error)throw error;setCharges(data||[])}catch(e){setError(e.message||'Could not load your rent and deposit charges.')}finally{setLoading(false)}}
 useEffect(()=>{load()},[user?.uid])
 async function submit(charge){
  const amount=Number(amounts[charge.id]||0);setBusy(charge.id);setError('');setNotice('')
  try{const {error}=await supabase.rpc('student_submit_room_payment',{p_charge_id:charge.id,p_amount_kes:amount,p_method:methods[charge.id]||'mpesa',p_reference:refs[charge.id]?.trim()||null});if(error)throw error
   setNotice('Payment details submitted. Your landlord must confirm the payment before your balance changes.');setAmounts(p=>({...p,[charge.id]:''}));setRefs(p=>({...p,[charge.id]:''}));await load()
  }catch(e){setError(e.message||'Could not submit this payment.')}finally{setBusy('')}
 }
 return <section className="srp-panel"><div className="srp-head"><div><span>MY ACCOMMODATION</span><h2>Rent & deposit balance</h2><p>Pay using your landlord's saved details, then submit the transaction for confirmation.</p></div><button onClick={load} disabled={loading}>Refresh</button></div>
 {error&&<p className="srp-error">{error}</p>}{notice&&<p className="srp-notice">{notice}</p>}
 {loading?<p className="srp-muted">Loading charges…</p>:charges.length===0?<p className="srp-muted">No rent or deposit charges have been added for your room yet.</p>:charges.map(charge=><article className="srp-charge" key={charge.id}>
  <div className="srp-charge-head"><div><b>{charge.charge_type==='rent'?'Rent':'Deposit'} · {charge.period_label}</b><small>{charge.hostel_rooms?.hostel_room_types?.landlord_hostels?.name||'Hostel'} · Room {charge.hostel_rooms?.room_number||'—'} · Due {charge.due_date}</small></div><span>{charge.status}</span></div>
  <div className="srp-balance"><div><small>Total</small><b>KSh {money(charge.amount_kes)}</b></div><div><small>Paid</small><b>KSh {money(charge.amount_paid_kes)}</b></div><div><small>Balance</small><b>KSh {money(charge.amount_kes-charge.amount_paid_kes)}</b></div></div>
  {charge.amount_paid_kes<charge.amount_kes&&<form className="srp-form" onSubmit={e=>{e.preventDefault();submit(charge)}}><label>Amount paid (KSh)<input type="number" min="1" max={charge.amount_kes-charge.amount_paid_kes} value={amounts[charge.id]||''} onChange={e=>setAmounts(p=>({...p,[charge.id]:e.target.value}))} required/></label><label>Payment method<select value={methods[charge.id]||'mpesa'} onChange={e=>setMethods(p=>({...p,[charge.id]:e.target.value}))}><option value="mpesa">M-Pesa</option><option value="bank">Bank transfer</option><option value="cash">Cash</option></select></label><label>Transaction / receipt reference<input value={refs[charge.id]||''} onChange={e=>setRefs(p=>({...p,[charge.id]:e.target.value}))} placeholder="e.g. M-Pesa receipt"/></label><button disabled={busy===charge.id}>{busy===charge.id?'Submitting…':'Submit payment'}</button></form>}
 </article>)}
 </section>
}
