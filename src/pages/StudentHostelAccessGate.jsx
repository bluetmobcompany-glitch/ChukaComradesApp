import { useEffect, useState } from 'react'
import { CalendarDays, CheckCircle2, Clock3, CreditCard, ShieldCheck, RefreshCw } from 'lucide-react'
import { supabase } from '../lib/supabase.js'
import StudentRoomLinkPage from './StudentRoomLinkPage.jsx'
import './hostel-subscription.css'

const dateLabel = value => value ? new Date(value + 'T00:00:00').toLocaleDateString('en-KE',{day:'numeric',month:'long',year:'numeric'}) : '—'

export default function StudentHostelAccessGate({ view, student, user }) {
  const [status,setStatus] = useState(null)
  const [loading,setLoading] = useState(true)
  const [paying,setPaying] = useState(false)
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')

  async function call(action,extra={}) {
    const {data,error:invokeError}=await supabase.functions.invoke('hostel-semester-subscription',{method:'POST',body:{action,...extra}})
    if(invokeError){
      let message=invokeError.message
      if(invokeError.context instanceof Response){try{const body=await invokeError.context.clone().json();message=body.error||body.message||message}catch{}}
      throw new Error(message)
    }
    if(data?.error)throw new Error(data.error)
    return data
  }
  async function refresh() {
    if(!user||!supabase){setLoading(false);return}
    setLoading(true);setError('')
    try{setStatus(await call('status'))}catch(e){setError(e.message||'Could not check your hostel subscription.')}
    finally{setLoading(false)}
  }
  useEffect(()=>{
    let active=true
    async function load(){
      if(!user||!supabase){setLoading(false);return}
      setLoading(true)
      try{
        const params=new URLSearchParams(window.location.search)
        const reference=params.get('reference')||params.get('trxref')
        if(params.get('hostel_subscription')==='1'&&reference){
          const result=await call('verify',{reference})
          if(!active)return
          window.history.replaceState({},document.title,window.location.pathname+'#/hostel')
          setNotice(result.message||'Your semester payment has been verified.')
        }
        const next=await call('status')
        if(active)setStatus(next)
      }catch(e){if(active)setError(e.message||'Could not check your hostel subscription.')}
      finally{if(active)setLoading(false)}
    }
    load()
    return()=>{active=false}
  },[user?.uid])

  async function beginPayment(){
    setPaying(true);setError('')
    try{
      const result=await call('initialize')
      if(result.alreadySubscribed){await refresh();return}
      if(!result.authorizationUrl)throw new Error('Paystack did not return a checkout link.')
      window.location.assign(result.authorizationUrl)
    }catch(e){setError(e.message||'Could not start subscription payment.')}
    finally{setPaying(false)}
  }

  if(!user)return <StudentRoomLinkPage view={view} student={student}/>
  if(loading)return <main className="hsub-page"><section className="hsub-card"><RefreshCw className="hsub-spin" size={24}/><h1>Checking hostel access</h1><p>Verifying your semester subscription securely.</p></section></main>
  if(status?.access)return <StudentRoomLinkPage view={view} student={student}/>
  return <main className="hsub-page">
    <section className="hsub-card">
      <div className="hsub-icon"><ShieldCheck size={27}/></div>
      <span className="hsub-kicker">CHUKA HOUSE CONNECT</span>
      <h1>Student hostel access</h1>
      <p className="hsub-intro">A KSh 300 subscription gives you access to Find Hostel, My Hostel, visits and booking requests, landlord communication and rent tracking for the active semester.</p>
      {notice&&<div className="hsub-notice"><CheckCircle2 size={17}/>{notice}</div>}
      {status?.semester?<>
        <div className="hsub-semester"><div><small>ACTIVE SEMESTER</small><strong>{status.semester.name}</strong></div><span><CalendarDays size={15}/> {dateLabel(status.semester.start_date)} – {dateLabel(status.semester.end_date)}</span></div>
        <div className="hsub-price"><div><small>SEMESTER SUBSCRIPTION</small><strong>KSh 300</strong></div><span>One payment for this semester</span></div>
        <button className="hsub-pay" onClick={beginPayment} disabled={paying}><CreditCard size={17}/>{paying?'Connecting to Paystack…':'Pay KSh 300 with Paystack'}</button>
        <p className="hsub-secure"><ShieldCheck size={14}/> Access is activated only after the server verifies payment with Paystack.</p>
      </>:<div className="hsub-unavailable"><Clock3 size={20}/><strong>No active semester is open</strong><p>The Accommodation Officer has not opened the current semester yet. Please check again later.</p><button onClick={refresh}><RefreshCw size={14}/> Check again</button></div>}
      {error&&<p className="hsub-error" role="alert">{error}</p>}
      <a className="hsub-back" href="#home">Return to Chuka Comrades</a>
    </section>
  </main>
}
