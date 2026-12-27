import {useEffect,useState} from 'react'
import {CheckCircle2,Landmark,Plus,X} from 'lucide-react'
import {supabase} from '../lib/supabase.js'
import './EventsOrganizerTicketing.css'
export default function EventsOrganizerTicketing({user,events,onNotice,onError}){
 const [payout,setPayout]=useState(null),[banks,setBanks]=useState([]),[open,setOpen]=useState(false),[saving,setSaving]=useState(false)
 const [form,setForm]=useState({business_name:user?.displayName||'',bank_code:'',bank_name:'',account_number:''})
 useEffect(()=>{if(!user||!supabase)return;supabase.functions.invoke('chuka-events-ticketing',{body:{action:'get_payout'}}).then(({data})=>{if(data?.success)setPayout(data.payout)})},[user?.uid])
 async function beginSetup(){
  onError('');const {data,error}=await supabase.functions.invoke('chuka-events-ticketing',{body:{action:'list_banks'}})
  if(error||!data?.success){onError(data?.error||error?.message||'Could not load Kenyan banks.');return}
  setBanks(data.banks||[]);setForm({business_name:user?.displayName||'',bank_code:'',bank_name:'',account_number:''});setOpen(true)
 }
 async function savePayout(e){
  e.preventDefault();setSaving(true);onError('')
  try{const {data,error}=await supabase.functions.invoke('chuka-events-ticketing',{body:{action:'setup_payout',...form}});if(error)throw error;if(!data?.success)throw new Error(data?.error||'Could not connect your payout account.');setPayout(data.payout);setOpen(false);onNotice('Payout account connected. Paid ticket sales can now be split automatically.')}
  catch(err){onError(err.message||'Could not connect your payout account.')}finally{setSaving(false)}
 }
 async function addType(eventId,e){
  e.preventDefault();const formElement=e.currentTarget;const fd=new FormData(formElement);onError('')
  try{const {data,error}=await supabase.functions.invoke('chuka-events-ticketing',{body:{action:'create_ticket_type',event_id:eventId,name:fd.get('name'),description:fd.get('description'),price_kes:fd.get('price_kes'),quantity_total:fd.get('quantity_total')||null}});if(error)throw error;if(!data?.success)throw new Error(data?.error||'Could not add ticket type.');onNotice('Ticket type added successfully.');formElement.reset()}
  catch(err){onError(err.message||'Could not add ticket type.')}
 }
 return <section className="eot-wrap">
  <div className="eot-payout"><div className="eot-icon"><Landmark size={19}/></div><div className="eot-payout-copy"><small>ORGANISER PAYOUTS</small><b>{payout?'Connected · '+(payout.bank_name||'Bank')+' •••• '+payout.account_last4:'Connect a bank account to receive paid ticket sales'}</b><p>{payout?((payout.account_name?'Verified account name: '+payout.account_name+'. ':'')+'You receive 95% of paid ticket sales. Chuka Comrades retains 5%; Paystack processing fees are charged to you.'):'Paystack sends your ticket-sale share directly to your bank account.'}</p></div>{payout?<span className="eot-active"><CheckCircle2 size={15}/> Active</span>:<button onClick={beginSetup}>Set up payouts</button>}</div>
  <div className="eot-types-head"><div><small>TICKET OPTIONS</small><b>Manage ticket types</b></div><span>Unlimited capacity unless a quantity is set</span></div>
  <div className="eot-events">{events.filter(e=>e.status==='published').map(e=><details className="eot-event" key={e.id}><summary><span>{e.title}</span><small>{e.is_free?'Free entry':'From KSh '+Number(e.ticket_price_kes).toLocaleString('en-KE')}</small><Plus size={15}/></summary><form onSubmit={ev=>addType(e.id,ev)}><label>Ticket name<input name="name" required minLength="2" maxLength="80" placeholder="VIP, Early bird, Student…" /></label><label>Price (KSh)<input name="price_kes" type="number" min="0" max="1000000" step="1" required defaultValue={e.is_free?0:e.ticket_price_kes} disabled={e.is_free}/></label><label>Quantity<input name="quantity_total" type="number" min="1" max="100000" placeholder="Optional"/></label><label>Description<input name="description" maxLength="500" placeholder="What this ticket includes"/></label><button type="submit">Add ticket type</button></form></details>)}</div>
  {open&&<div className="eot-backdrop" onClick={()=>!saving&&setOpen(false)}><section className="eot-modal" onClick={e=>e.stopPropagation()}><button className="eot-close" onClick={()=>setOpen(false)}><X size={18}/></button><small>PAYSTACK PAYOUT SETUP</small><h3>Where should ticket sales go?</h3><p>Chuka Comrades keeps 5% of paid ticket sales. You receive 95%, and Paystack processing fees are charged to your share.</p><form onSubmit={savePayout}><label>Account / organiser name<input required maxLength="100" value={form.business_name} onChange={e=>setForm(v=>({...v,business_name:e.target.value}))}/></label><label>Bank<select required value={form.bank_code} onChange={e=>{const b=banks.find(x=>x.code===e.target.value);setForm(v=>({...v,bank_code:e.target.value,bank_name:b?.name||''}))}}><option value="">Choose your bank</option>{banks.map(b=><option key={b.code} value={b.code}>{b.name}</option>)}</select></label><label>Bank account number<input required inputMode="numeric" pattern="[0-9]{5,20}" value={form.account_number} onChange={e=>setForm(v=>({...v,account_number:e.target.value.replace(/\D/g,'')}))} placeholder="Bank account number"/></label><div className="eot-security">Your details are sent to Paystack. Chuka Comrades stores only the Paystack subaccount code and masked account details.</div><button className="eot-submit" disabled={saving}>{saving?'Connecting…':'Connect payout account'}</button></form></section></div>}
 </section>
}
