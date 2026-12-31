import { useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, Clock3, RefreshCw, Save } from 'lucide-react'
import { hostelSupabase as supabase } from '../lib/supabase.js'
import './landlord-room-issues.css'

const BUCKET='hostel-room-issues'
const STATUS_LABEL={open:'Pending',in_progress:'In progress',resolved:'Resolved',closed:'Closed'}
const CATEGORY_LABEL={plumbing:'Plumbing / water',electricity:'Electricity',security:'Security / locks',furniture:'Furniture / fittings',cleanliness:'Cleanliness',pest_control:'Pests',other:'Other'}
const moneyDate=value=>new Date(value).toLocaleString()

export default function LandlordRoomIssues() {
  const [issues,setIssues]=useState([])
  const [statuses,setStatuses]=useState({})
  const [responses,setResponses]=useState({})
  const [loading,setLoading]=useState(true)
  const [busy,setBusy]=useState('')
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')

  async function load() {
    setLoading(true);setError('')
    try {
      const {data,error:readError}=await supabase.rpc('landlord_list_room_issues')
      if(readError)throw readError
      const rows=await Promise.all((data||[]).map(async issue=>{
        const photos=await Promise.all((issue.photo_paths||[]).map(async path=>{
          const {data:signed,error:signedError}=await supabase.storage.from(BUCKET).createSignedUrl(path,1800)
          return signedError?null:signed?.signedUrl
        }))
        return {...issue,photo_urls:photos.filter(Boolean)}
      }))
      setIssues(rows)
      setStatuses(Object.fromEntries(rows.map(x=>[x.issue_id,x.status])))
      setResponses(Object.fromEntries(rows.map(x=>[x.issue_id,x.landlord_response||''])))
    } catch(e){setError(e.message||'Could not load room issue reports.')}
    finally{setLoading(false)}
  }
  useEffect(()=>{load()},[])

  async function save(issue) {
    setBusy(issue.issue_id);setError('');setNotice('')
    try {
      const {error:saveError}=await supabase.rpc('landlord_update_room_issue',{
        p_issue_id:issue.issue_id,p_status:statuses[issue.issue_id]||issue.status,
        p_response:(responses[issue.issue_id]||'').trim()||null
      })
      if(saveError)throw saveError
      setNotice('Room issue updated. The student can now see your response.')
      await load()
    } catch(e){setError(e.message||'Could not update this issue.')}
    finally{setBusy('')}
  }

  return <section className="lri-wrap">
    <header className="lri-heading"><div><span>PROPERTY CARE</span><h1>Room issues & maintenance</h1><p>Review maintenance reports from students linked to your hostels, respond and track progress.</p></div><button onClick={load} disabled={loading}><RefreshCw size={15}/> Refresh</button></header>
    {notice&&<p className="lri-notice"><CheckCircle2 size={16}/>{notice}</p>}
    {error&&<p className="lri-error">{error}</p>}
    <div className="lri-summary"><span><b>{issues.filter(x=>x.status==='open').length}</b><small>Pending</small></span><span><b>{issues.filter(x=>x.status==='in_progress').length}</b><small>In progress</small></span><span><b>{issues.filter(x=>x.status==='resolved'||x.status==='closed').length}</b><small>Resolved / closed</small></span></div>
    {loading?<p className="lri-muted">Loading room reports…</p>:issues.length===0?<div className="lri-empty"><AlertCircle size={24}/><b>No room issues reported</b><p>Student maintenance reports will appear here, grouped by hostel and room.</p></div>:<div className="lri-list">{issues.map(issue=><article className="lri-card" key={issue.issue_id}>
      <div className="lri-card-head"><div><span>{issue.hostel_name} · Room {issue.room_number}</span><h2>{issue.title}</h2><small>{issue.student_name} · {issue.registration_number}</small></div><b className={'lri-status '+issue.status}>{STATUS_LABEL[issue.status]||issue.status}</b></div>
      <div className="lri-category">{CATEGORY_LABEL[issue.category]||issue.category} · Reported {moneyDate(issue.created_at)}</div>
      <p className="lri-description">{issue.description}</p>
      {issue.photo_urls?.length>0&&<div className="lri-photos">{issue.photo_urls.map(url=><a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} alt="Student room issue evidence"/></a>)}</div>}
      <div className="lri-actions">
        <label>Update status<select value={statuses[issue.issue_id]||issue.status} onChange={e=>setStatuses(v=>({...v,[issue.issue_id]:e.target.value}))}><option value="open">Pending</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option><option value="closed">Closed</option></select></label>
        <label>Response to student<textarea rows={3} maxLength={2000} value={responses[issue.issue_id]??''} onChange={e=>setResponses(v=>({...v,[issue.issue_id]:e.target.value}))} placeholder="Explain what action you will take or what has been fixed…"/></label>
        <button onClick={()=>save(issue)} disabled={busy===issue.issue_id}><Save size={15}/>{busy===issue.issue_id?'Saving…':'Save update'}</button>
      </div>
    </article>)}</div>}
  </section>
}
