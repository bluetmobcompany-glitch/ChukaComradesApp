import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, CheckCircle2, Clock3, Plus, RefreshCw, Users, Zap } from 'lucide-react'
import { hostelSupabase as supabase } from '../lib/supabase.js'
import './accommodation-semesters.css'

const dateLabel = value => value ? new Date(value+'T00:00:00').toLocaleDateString('en-KE',{day:'numeric',month:'short',year:'numeric'}) : '—'
const emptyForm = {name:'',start_date:'',end_date:''}

export default function AccommodationSemestersPage(){
 const [semesters,setSemesters]=useState([])
 const [form,setForm]=useState(emptyForm)
 const [loading,setLoading]=useState(true)
 const [saving,setSaving]=useState(false)
 const [activating,setActivating]=useState('')
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const [showForm,setShowForm]=useState(false)

 const invoke=async body=>{
  const {data,error:invokeError}=await supabase.functions.invoke('hostel-semester-subscription',{method:'POST',body})
  if(invokeError){
   let message=invokeError.message
   if(invokeError.context instanceof Response){try{const result=await invokeError.context.clone().json();message=result.error||result.message||message}catch{}}
   throw new Error(message)
  }
  if(data?.error)throw new Error(data.error)
  return data
 }
 const load=useCallback(async()=>{
  setLoading(true);setError('')
  try{const data=await invoke({action:'staff_list_semesters'});setSemesters(data.semesters||[])}
  catch(e){setError(e.message||'Could not load semesters.')}
  finally{setLoading(false)}
 },[])
 useEffect(()=>{load()},[load])

 async function createSemester(event){
  event.preventDefault();setSaving(true);setError('');setNotice('')
  try{
   await invoke({action:'staff_create_semester',...form})
   setForm(emptyForm);setShowForm(false);setNotice('Semester created. Activate it when you are ready to open student access.')
   await load()
  }catch(e){setError(e.message||'Could not create semester.')}
  finally{setSaving(false)}
 }
 async function activate(semester){
  if(!window.confirm('Activate '+semester.name+'? This will make previous semester subscriptions inactive for Student Hostel access.'))return
  setActivating(semester.id);setError('');setNotice('')
  try{
   await invoke({action:'staff_activate_semester',semester_id:semester.id})
   setNotice(semester.name+' is now the active semester. Students will need a KSh 300 subscription for this semester.')
   await load()
  }catch(e){setError(e.message||'Could not activate semester.')}
  finally{setActivating('')}
 }

 const active=semesters.find(s=>s.is_active)
 return <section className="acm-section-page acm-semesters-page">
  <div className="acm-page-heading"><div><span className="acm-kicker">STUDENT HOSTEL ACCESS</span><h1>Semester management</h1><p>Set semester dates and control when the KSh 300 student hostel subscription applies.</p></div><button className="acm-refresh" onClick={load} disabled={loading}><RefreshCw size={15} className={loading?'acm-spin':''}/> Refresh</button></div>
  {error&&<div className="acm-semester-alert error" role="alert">{error}</div>}
  {notice&&<div className="acm-semester-alert success"><CheckCircle2 size={16}/>{notice}</div>}
  <article className="acm-semester-current">
   <div className="acm-semester-current-icon"><CalendarDays size={21}/></div>
   <div><small>CURRENT ACTIVE SEMESTER</small><strong>{active?.name||'No semester activated'}</strong><span>{active?dateLabel(active.start_date)+' – '+dateLabel(active.end_date):'Students cannot access Find Hostel or My Hostel until a semester is activated.'}</span></div>
   {active&&<b className="acm-semester-live">ACTIVE</b>}
  </article>
  <div className="acm-semester-toolbar"><div><h2>Semester history</h2><p>Each activation starts a new KSh 300 subscription period.</p></div><button onClick={()=>setShowForm(v=>!v)}><Plus size={16}/>{showForm?'Close form':'Create semester'}</button></div>
  {showForm&&<form className="acm-semester-form" onSubmit={createSemester}>
   <label>Semester name<input value={form.name} onChange={e=>setForm(v=>({...v,name:e.target.value}))} placeholder="e.g. Semester 1 2027" maxLength={100} required/></label>
   <div className="acm-semester-dates"><label>Start date<input type="date" value={form.start_date} onChange={e=>setForm(v=>({...v,start_date:e.target.value}))} required/></label><label>End date<input type="date" min={form.start_date||undefined} value={form.end_date} onChange={e=>setForm(v=>({...v,end_date:e.target.value}))} required/></label></div>
   <p>Creating a semester does not activate it. Students are charged only after you activate the semester.</p>
   <button type="submit" disabled={saving}>{saving?'Saving…':'Save semester'}</button>
  </form>}
  {loading?<p className="acm-semester-empty">Loading semester records…</p>:!semesters.length?<div className="acm-semester-empty"><CalendarDays size={25}/><strong>No semesters created</strong><span>Create the first semester and set its start and end dates.</span></div>:<div className="acm-semester-list">
   {semesters.map(semester=><article className="acm-semester-row" key={semester.id}>
    <div className="acm-semester-row-icon"><CalendarDays size={18}/></div>
    <div className="acm-semester-row-main"><strong>{semester.name}</strong><span>{dateLabel(semester.start_date)} – {dateLabel(semester.end_date)}</span><small><Users size={13}/>{semester.subscribed_students||0} subscribed students · Created {dateLabel(semester.created_at?.slice(0,10))}</small></div>
    {semester.is_active?<span className="acm-semester-live">ACTIVE</span>:<button className="acm-semester-activate" onClick={()=>activate(semester)} disabled={Boolean(activating)}>{activating===semester.id?<RefreshCw size={14} className="acm-spin"/>:<Zap size={14}/>} Activate</button>}
   </article>)}
  </div>}
  <div className="acm-semester-rules"><strong>Subscription rules</strong><span><CheckCircle2 size={14}/> KSh 300 per student per active semester.</span><span><CheckCircle2 size={14}/> Paystack payment is verified on the server before access is granted.</span><span><CheckCircle2 size={14}/> Landlords and accommodation staff are exempt.</span><span><CheckCircle2 size={14}/> Other Chuka Comrades modules are not affected.</span></div>
 </section>
}
