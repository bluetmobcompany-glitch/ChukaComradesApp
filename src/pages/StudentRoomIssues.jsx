import { useEffect, useState } from 'react'
import { AlertCircle, Camera, CheckCircle2, Clock3, RefreshCw, Send } from 'lucide-react'
import { hostelSupabase as supabase } from '../lib/supabase.js'
import './student-room-issues.css'

const BUCKET = 'hostel-room-issues'
const CATEGORIES = [
  ['plumbing','Plumbing / water'],
  ['electricity','Electricity'],
  ['security','Security / locks'],
  ['furniture','Furniture / fittings'],
  ['cleanliness','Cleanliness'],
  ['pest_control','Pests'],
  ['other','Other']
]
const STATUS = { open:'Pending', in_progress:'In progress', resolved:'Resolved', closed:'Closed' }
const dateText = value => new Date(value).toLocaleString()

export default function StudentRoomIssues({ roomLink }) {
  const [issues,setIssues] = useState([])
  const [category,setCategory] = useState('plumbing')
  const [title,setTitle] = useState('')
  const [description,setDescription] = useState('')
  const [files,setFiles] = useState([])
  const [loading,setLoading] = useState(true)
  const [saving,setSaving] = useState(false)
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')

  async function load() {
    if (!roomLink?.room_id) return
    setLoading(true); setError('')
    try {
      const { data, error: readError } = await supabase.rpc('student_list_room_issues',{p_room_id:roomLink.room_id})
      if (readError) throw readError
      const rows = await Promise.all((data||[]).map(async issue => {
        const photos = await Promise.all((issue.photo_paths||[]).map(async path => {
          const { data: signed, error: signedError } = await supabase.storage.from(BUCKET).createSignedUrl(path,1800)
          return signedError ? null : signed?.signedUrl
        }))
        return {...issue,photo_urls:photos.filter(Boolean)}
      }))
      setIssues(rows)
    } catch(e) { setError(e.message||'Could not load your room reports.') }
    finally { setLoading(false) }
  }
  useEffect(()=>{load()},[roomLink?.room_id])

  async function submit(event) {
    event.preventDefault()
    setSaving(true); setError(''); setNotice('')
    const issueId = crypto.randomUUID()
    const uploaded = []
    try {
      for (let i=0;i<files.length;i++) {
        const file=files[i]
        const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg'
        const path = `${roomLink.student_id}/${roomLink.room_id}/${issueId}/${i+1}-${Date.now()}.${ext}`
        const {error:uploadError}=await supabase.storage.from(BUCKET).upload(path,file,{contentType:file.type,upsert:false})
        if(uploadError) throw uploadError
        uploaded.push(path)
      }
      const {error:insertError}=await supabase.rpc('student_create_room_issue',{
        p_issue_id:issueId,p_room_id:roomLink.room_id,p_category:category,
        p_title:title.trim(),p_description:description.trim(),p_photo_paths:uploaded
      })
      if(insertError) throw insertError
      setTitle('');setDescription('');setFiles([])
      setNotice('Your room issue has been sent to the landlord.')
      await load()
    } catch(e) {
      if(uploaded.length) await supabase.storage.from(BUCKET).remove(uploaded)
      setError(e.message||'Could not submit the issue. Please try again.')
    } finally { setSaving(false) }
  }

  return <section className="sri-panel">
    <div className="sri-heading"><div><span>ROOM CARE</span><h2>Report a room issue</h2><p>Send maintenance or safety concerns directly to your landlord and track the response.</p></div><AlertCircle size={21}/></div>
    {notice&&<p className="sri-notice"><CheckCircle2 size={16}/>{notice}</p>}
    {error&&<p className="sri-error">{error}</p>}
    <form className="sri-form" onSubmit={submit}>
      <label>Issue category<select value={category} onChange={e=>setCategory(e.target.value)}>{CATEGORIES.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      <label>Short title<input value={title} onChange={e=>setTitle(e.target.value)} minLength={4} maxLength={120} placeholder="e.g. Bathroom tap is leaking" required/></label>
      <label className="sri-wide">Describe the issue<textarea value={description} onChange={e=>setDescription(e.target.value)} minLength={8} maxLength={2000} rows={4} placeholder="Explain what happened and where in the room…" required/></label>
      <label className="sri-upload sri-wide"><Camera size={17}/><span><b>Add photos (optional)</b><small>Up to 3 JPG, PNG or WebP photos · 5 MB each</small></span><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e=>{
        const selected=Array.from(e.target.files||[])
        if(selected.length>3||files.length+selected.length>3||selected.some(f=>f.size>5*1024*1024||!['image/jpeg','image/png','image/webp'].includes(f.type))){setError('Choose up to 3 JPG, PNG or WebP photos, each no larger than 5 MB.');e.target.value='';return}
        setError('');setFiles(current=>[...current,...selected]);e.target.value=''
      }}/></label>
      {files.length>0&&<div className="sri-file-list sri-wide">{files.map((file,index)=><span key={file.name+index}>{file.name}<button type="button" onClick={()=>setFiles(current=>current.filter((_,i)=>i!==index))}>Remove</button></span>)}</div>}
      <button className="sri-submit sri-wide" disabled={saving}><Send size={15}/>{saving?'Sending report…':'Send issue report'}</button>
    </form>
    <div className="sri-history-head"><h3>Your issue history</h3><button type="button" onClick={load} disabled={loading}><RefreshCw size={14}/> Refresh</button></div>
    {loading?<p className="sri-muted">Loading your reports…</p>:issues.length===0?<p className="sri-muted">No issues reported for this room yet.</p>:<div className="sri-list">{issues.map(issue=><article className="sri-issue" key={issue.issue_id}>
      <div className="sri-issue-top"><span>{CATEGORIES.find(x=>x[0]===issue.category)?.[1]||issue.category}</span><b className={'sri-status '+issue.status}>{STATUS[issue.status]||issue.status}</b></div>
      <h4>{issue.title}</h4><p>{issue.description}</p>
      {issue.photo_urls?.length>0&&<div className="sri-photos">{issue.photo_urls.map(url=><img key={url} src={url} alt="Room issue evidence"/>)}</div>}
      {issue.landlord_response&&<div className="sri-response"><b>Landlord response</b><p>{issue.landlord_response}</p></div>}
      <small><Clock3 size={12}/> Reported {dateText(issue.created_at)}{issue.updated_at!==issue.created_at?' · Updated '+dateText(issue.updated_at):''}</small>
    </article>)}</div>}
  </section>
}
