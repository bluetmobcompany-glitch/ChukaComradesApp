import { useEffect, useState } from 'react'
import ClassRepStudentGroups from './ClassRepStudentGroups'
import ClassAssignments from './ClassAssignments'
import pythonApi from '../lib/pythonApi'
import { CalendarPlus, Megaphone, Pencil, Plus, Trash2, BookOpen, ClipboardList } from 'lucide-react'

const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
const TYPES = ['Lecture','Tutorial','Practical','Seminar','Other']
const blank = { id:'', unit_id:'', day_of_week:'1', starts_at:'08:00', ends_at:'10:00', venue:'', lecturer:'', class_type:'Lecture' }
const blankUnit = { id:'', unit_code:'', unit_name:'' }
const blankAnnouncement = { id:'', title:'', body:'', pinned:false, attachment_path:'', attachment_name:'' }
const blankAssessment = { id:'', assessment_type:'CAT', unit_id:'', title:'', assessment_date:'', starts_at:'09:00', ends_at:'11:00', venue:'', instructions:'' }

export default function ClassRepTools({ supabase, user, scope, units, onChanged }) {
  const [tab,setTab]=useState('timetable')
  const [timetable,setTimetable]=useState([])
  const [announcements,setAnnouncements]=useState([])
  const [assessments,setAssessments]=useState([])
  const [form,setForm]=useState(blank)
  const [unitForm,setUnitForm]=useState(blankUnit)
  const [announcementForm,setAnnouncementForm]=useState(blankAnnouncement)
  const [announcementFile,setAnnouncementFile]=useState(null)
  const [showForm,setShowForm]=useState(false)
  const [showUnit,setShowUnit]=useState(false)
  const [showAnnouncement,setShowAnnouncement]=useState(false)
  const [showAssessment,setShowAssessment]=useState(false)
  const [assessmentForm,setAssessmentForm]=useState(blankAssessment)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')

  async function load() {
    const [t,a,ex]=await Promise.all([
      supabase.from('class_timetable').select('*').eq('faculty',scope.faculty).eq('course',scope.course).eq('year_of_study',scope.year_of_study).eq('semester',scope.semester).order('day_of_week').order('starts_at'),
      supabase.from('class_announcements').select('*').eq('faculty',scope.faculty).eq('course',scope.course).eq('year_of_study',scope.year_of_study).eq('semester',scope.semester).order('created_at',{ascending:false}),
      supabase.from('class_assessment_timetable').select('*').eq('faculty',scope.faculty).eq('course',scope.course).eq('year_of_study',scope.year_of_study).eq('semester',scope.semester).order('assessment_date').order('starts_at')
    ])
    if(t.error||a.error||ex.error) setMessage(t.error?.message||a.error?.message||ex.error?.message||'Could not load class management records.')
    setTimetable(t.data||[]); setAnnouncements(a.data||[]); setAssessments(ex.data||[])
  }
  useEffect(()=>{load()},[scope.faculty,scope.course,scope.year_of_study,scope.semester])

  async function saveUnit(e){
    e.preventDefault(); setBusy(true); setMessage('')
    const payload={...scope,unit_code:unitForm.unit_code.trim().toUpperCase(),unit_name:unitForm.unit_name.trim(),created_by:user.uid}
    const q=unitForm.id ? supabase.from('class_units').update(payload).eq('id',unitForm.id) : supabase.from('class_units').insert(payload)
    const {data:savedUnit,error}=await q.select('id').single()
    setBusy(false)
    if(error){setMessage(error.message);return}
    setUnitForm(blankUnit);setShowUnit(false);onChanged?.()
    setMessage('Unit saved. Chuka AI is preparing its notes, examples and revision questions automatically.')
    try {
      const token=await user.getIdToken()
      const result=await pythonApi.study.generateUnit({unit_id:savedUnit.id},token)
      setMessage(result.status==='ready'?'Unit saved. Its AI study pack is ready in the Academic Library.':'Unit saved. Its AI study pack is being prepared in the background.')
    } catch (generationError) {
      setMessage('Unit saved successfully. AI materials remain queued and will be generated when the Academic Library is opened.')
    }
  }
  async function saveTimetable(e){
    e.preventDefault();setBusy(true);setMessage('')
    const payload={...scope,unit_id:form.unit_id||null,day_of_week:Number(form.day_of_week),starts_at:form.starts_at,ends_at:form.ends_at,venue:form.venue.trim(),lecturer:form.lecturer.trim(),class_type:form.class_type}
    const q=form.id ? supabase.from('class_timetable').update(payload).eq('id',form.id) : supabase.from('class_timetable').insert(payload)
    const {error}=await q;setBusy(false)
    if(error){setMessage(error.message);return}
    setForm(blank);setShowForm(false);setMessage('Timetable saved.');await load();onChanged?.()
  }
  async function saveAssessment(e){
    e.preventDefault();setBusy(true);setMessage('')
    if(!assessmentForm.assessment_date || !assessmentForm.starts_at || !assessmentForm.ends_at || assessmentForm.ends_at<=assessmentForm.starts_at){setBusy(false);setMessage('Choose a date and a valid end time after the start time.');return}
    if(!assessmentForm.unit_id && !assessmentForm.title.trim()){setBusy(false);setMessage('Choose a unit or enter an assessment title.');return}
    const payload={...scope,assessment_type:assessmentForm.assessment_type,unit_id:assessmentForm.unit_id||null,title:assessmentForm.title.trim(),assessment_date:assessmentForm.assessment_date,starts_at:assessmentForm.starts_at,ends_at:assessmentForm.ends_at,venue:assessmentForm.venue.trim(),instructions:assessmentForm.instructions.trim(),created_by:user.uid}
    const q=assessmentForm.id?supabase.from('class_assessment_timetable').update(payload).eq('id',assessmentForm.id):supabase.from('class_assessment_timetable').insert(payload)
    const {error}=await q;setBusy(false)
    if(error){setMessage(error.message);return}
    setAssessmentForm(blankAssessment);setShowAssessment(false);setMessage('Exam/CAT timetable saved and shared with your class.');await load();onChanged?.()
  }
  async function saveAnnouncement(e){
    e.preventDefault();setBusy(true);setMessage('')
    if(announcementFile && announcementFile.size>20*1024*1024){setBusy(false);setMessage('Files must be 20 MB or smaller.');return}
    const id=announcementForm.id||crypto.randomUUID()
    const previousPath=announcementForm.attachment_path||''
    const safe=announcementFile?.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-140)
    const nextPath=announcementFile?user.uid+'/class-announcements/'+id+'/'+crypto.randomUUID()+'-'+safe:previousPath
    const payload={...scope,id,title:announcementForm.title.trim(),body:announcementForm.body.trim(),pinned:announcementForm.pinned,author_id:user.uid,attachment_path:nextPath,attachment_name:announcementFile?.name||announcementForm.attachment_name||''}
    const q=announcementForm.id?supabase.from('class_announcements').update(payload).eq('id',id):supabase.from('class_announcements').insert(payload)
    const {error}=await q
    if(error){setBusy(false);setMessage(error.message);return}
    if(announcementFile){
      const {error:fileError}=await supabase.storage.from('class-library').upload(nextPath,announcementFile,{upsert:false,contentType:announcementFile.type||'application/octet-stream'})
      if(fileError){
        await supabase.from('class_announcements').update({attachment_path:previousPath,attachment_name:announcementForm.attachment_name||''}).eq('id',id)
        setBusy(false);setMessage(fileError.message);return
      }
      if(previousPath)await supabase.storage.from('class-library').remove([previousPath])
    }
    setBusy(false);setAnnouncementForm(blankAnnouncement);setAnnouncementFile(null);setShowAnnouncement(false);setMessage('Announcement published.');await load();onChanged?.()
  }
  async function remove(table,id){
    if(!window.confirm('Delete this class record?'))return
    if(table==='class_announcements'){const item=announcements.find(x=>x.id===id);if(item?.attachment_path){const {error:fileError}=await supabase.storage.from('class-library').remove([item.attachment_path]);if(fileError){setMessage(fileError.message);return}}}
    const {error}=await supabase.from(table).delete().eq('id',id)
    setMessage(error?.message||'Record deleted.')
    if(!error){await load();onChanged?.()}
  }
  const editTimetable=x=>{setForm({...x,day_of_week:String(x.day_of_week),starts_at:x.starts_at.slice(0,5),ends_at:x.ends_at.slice(0,5)});setShowForm(true)}
  const editUnit=x=>{setUnitForm({id:x.id,unit_code:x.unit_code,unit_name:x.unit_name});setShowUnit(true)}
  const editAnnouncement=x=>{setAnnouncementForm({id:x.id,title:x.title,body:x.body,pinned:x.pinned,attachment_path:x.attachment_path||'',attachment_name:x.attachment_name||''});setAnnouncementFile(null);setShowAnnouncement(true)}
  const editAssessment=x=>{setAssessmentForm({...x,starts_at:x.starts_at.slice(0,5),ends_at:x.ends_at.slice(0,5)});setShowAssessment(true)}
  return <section className="myclass-panel myclass-rep-tools">
    <div className="myclass-panel-heading"><div><BookOpen size={19}/><h2>Class representative tools</h2></div><span>Manage class information</span></div>
    <div className="myclass-rep-tabs">
      <button className={tab==='timetable'?'active':''} onClick={()=>setTab('timetable')}>Timetable</button>
      <button className={tab==='assessments'?'active':''} onClick={()=>setTab('assessments')}>Exams &amp; CATs</button>
      <button className={tab==='units'?'active':''} onClick={()=>setTab('units')}>Units</button>
      <button className={tab==='announcements'?'active':''} onClick={()=>setTab('announcements')}>Announcements</button>
      <button className={tab==='students'?'active':''} onClick={()=>setTab('students')}>Students &amp; Groups</button>
      <button className={tab==='assignments'?'active':''} onClick={()=>setTab('assignments')}>Assignments</button>
    </div>
    {message&&<p className="myclass-notice" role="status">{message}</p>}
    {tab==='timetable'&&<>
      <button className="myclass-primary-btn" onClick={()=>{setForm(blank);setShowForm(v=>!v)}}><CalendarPlus size={16}/> Add timetable entry</button>
      {showForm&&<form className="myclass-upload-form" onSubmit={saveTimetable}>
        <label>Unit<select value={form.unit_id} onChange={e=>setForm(v=>({...v,unit_id:e.target.value}))}><option value="">General class</option>{units.map(u=><option key={u.id} value={u.id}>{u.unit_code} · {u.unit_name}</option>)}</select></label>
        <label>Day<select value={form.day_of_week} onChange={e=>setForm(v=>({...v,day_of_week:e.target.value}))}>{DAYS.map((d,i)=><option key={d} value={i+1}>{d}</option>)}</select></label>
        <label>Start time<input type="time" value={form.starts_at} onChange={e=>setForm(v=>({...v,starts_at:e.target.value}))} required/></label>
        <label>End time<input type="time" value={form.ends_at} onChange={e=>setForm(v=>({...v,ends_at:e.target.value}))} required/></label>
        <label>Venue<input value={form.venue} onChange={e=>setForm(v=>({...v,venue:e.target.value}))} placeholder="Room / lecture hall"/></label>
        <label>Lecturer<input value={form.lecturer} onChange={e=>setForm(v=>({...v,lecturer:e.target.value}))}/></label>
        <label>Class type<select value={form.class_type} onChange={e=>setForm(v=>({...v,class_type:e.target.value}))}>{TYPES.map(t=><option key={t}>{t}</option>)}</select></label>
        <div className="myclass-form-actions"><button className="myclass-primary-btn" disabled={busy}>{busy?'Saving…':form.id?'Update entry':'Save entry'}</button><button type="button" className="myclass-secondary-btn" onClick={()=>setShowForm(false)}>Cancel</button></div>
      </form>}
      {timetable.map(x=><div className="myclass-manage-row" key={x.id}><span>{DAYS[x.day_of_week-1]} · {x.starts_at.slice(0,5)}–{x.ends_at.slice(0,5)}</span><strong>{units.find(u=>u.id===x.unit_id)?.unit_code||'General class'} · {x.venue}</strong><div><button onClick={()=>editTimetable(x)} aria-label="Edit timetable"><Pencil size={15}/></button><button onClick={()=>remove('class_timetable',x.id)} aria-label="Delete timetable"><Trash2 size={15}/></button></div></div>)}
    </>}
    {tab==='assessments'&&<>
      <button className="myclass-primary-btn" onClick={()=>{setAssessmentForm(blankAssessment);setShowAssessment(v=>!v)}}><ClipboardList size={16}/> Add exam / CAT timetable</button>
      {showAssessment&&<form className="myclass-upload-form" onSubmit={saveAssessment}>
        <label>Assessment type<select value={assessmentForm.assessment_type} onChange={e=>setAssessmentForm(v=>({...v,assessment_type:e.target.value}))}><option>CAT</option><option>Exam</option></select></label>
        <label>Unit<select value={assessmentForm.unit_id} onChange={e=>setAssessmentForm(v=>({...v,unit_id:e.target.value}))}><option value="">Select unit (or enter title)</option>{units.map(u=><option key={u.id} value={u.id}>{u.unit_code} · {u.unit_name}</option>)}</select></label>
        <label>Assessment title<input value={assessmentForm.title} onChange={e=>setAssessmentForm(v=>({...v,title:e.target.value}))} placeholder="e.g. CAT 1 / Main examination"/></label>
        <label>Date<input type="date" value={assessmentForm.assessment_date} onChange={e=>setAssessmentForm(v=>({...v,assessment_date:e.target.value}))} required/></label>
        <label>Start time<input type="time" value={assessmentForm.starts_at} onChange={e=>setAssessmentForm(v=>({...v,starts_at:e.target.value}))} required/></label>
        <label>End time<input type="time" value={assessmentForm.ends_at} onChange={e=>setAssessmentForm(v=>({...v,ends_at:e.target.value}))} required/></label>
        <label>Venue<input value={assessmentForm.venue} onChange={e=>setAssessmentForm(v=>({...v,venue:e.target.value}))} placeholder="Exam room / hall"/></label>
        <label className="myclass-full-field">Additional details<textarea rows={3} value={assessmentForm.instructions} onChange={e=>setAssessmentForm(v=>({...v,instructions:e.target.value}))} placeholder="Instructions, groups, items to carry, etc."/></label>
        <div className="myclass-form-actions"><button className="myclass-primary-btn" disabled={busy}>{busy?'Saving…':assessmentForm.id?'Update timetable':'Publish timetable'}</button><button type="button" className="myclass-secondary-btn" onClick={()=>setShowAssessment(false)}>Cancel</button></div>
      </form>}
      {assessments.map(x=><div className="myclass-manage-row" key={x.id}><span>{x.assessment_type} · {x.assessment_date}</span><strong>{units.find(u=>u.id===x.unit_id)?.unit_code||x.title||'Assessment'} · {x.starts_at.slice(0,5)}–{x.ends_at.slice(0,5)}<small>{x.venue}</small></strong><div><button onClick={()=>editAssessment(x)} aria-label="Edit assessment timetable"><Pencil size={15}/></button><button onClick={()=>remove('class_assessment_timetable',x.id)} aria-label="Delete assessment timetable"><Trash2 size={15}/></button></div></div>)}
    </>}
    {tab==='units'&&<>
      <button className="myclass-primary-btn" onClick={()=>{setUnitForm(blankUnit);setShowUnit(v=>!v)}}><Plus size={16}/> Add unit</button>
      {showUnit&&<form className="myclass-upload-form" onSubmit={saveUnit}><label>Unit code<input value={unitForm.unit_code} onChange={e=>setUnitForm(v=>({...v,unit_code:e.target.value}))} required/></label><label>Unit name<input value={unitForm.unit_name} onChange={e=>setUnitForm(v=>({...v,unit_name:e.target.value}))} required/></label><div className="myclass-form-actions"><button className="myclass-primary-btn" disabled={busy}>{unitForm.id?'Update unit':'Save unit'}</button><button type="button" className="myclass-secondary-btn" onClick={()=>setShowUnit(false)}>Cancel</button></div></form>}
      {units.map(x=><div className="myclass-manage-row" key={x.id}><span>{x.unit_code}</span><strong>{x.unit_name}</strong><div><button onClick={()=>editUnit(x)} aria-label="Edit unit"><Pencil size={15}/></button><button onClick={()=>remove('class_units',x.id)} aria-label="Delete unit"><Trash2 size={15}/></button></div></div>)}
    </>}
    {tab==='students'&&<ClassRepStudentGroups supabase={supabase} user={user} scope={scope} />}
    {tab==='assignments'&&<ClassAssignments supabase={supabase} user={user} scope={scope} units={units} isRep={true} managementOnly onChanged={onChanged} />}
    {tab==='announcements'&&<>
      <button className="myclass-primary-btn" onClick={()=>{setAnnouncementForm(blankAnnouncement);setAnnouncementFile(null);setShowAnnouncement(v=>!v)}}><Megaphone size={16}/> Add announcement</button>
      {showAnnouncement&&<form className="myclass-upload-form" onSubmit={saveAnnouncement}><label>Title<input value={announcementForm.title} onChange={e=>setAnnouncementForm(v=>({...v,title:e.target.value}))} required maxLength={140}/></label><label className="myclass-full-field">Message<textarea value={announcementForm.body} onChange={e=>setAnnouncementForm(v=>({...v,body:e.target.value}))} rows={4} required/></label><label className="myclass-full-field">Attachment (optional)<input type="file" onChange={e=>setAnnouncementFile(e.target.files?.[0]||null)}/><small>{announcementFile?.name||announcementForm.attachment_name||'Attach notes, PDF, Word or other class files · Max 20 MB'}</small></label><label><span><input type="checkbox" checked={announcementForm.pinned} onChange={e=>setAnnouncementForm(v=>({...v,pinned:e.target.checked}))}/> Pin announcement</span></label><div className="myclass-form-actions"><button className="myclass-primary-btn" disabled={busy}>{announcementForm.id?'Update announcement':'Publish announcement'}</button><button type="button" className="myclass-secondary-btn" onClick={()=>setShowAnnouncement(false)}>Cancel</button></div></form>}
      {announcements.map(x=><div className="myclass-manage-row" key={x.id}><span>{x.pinned?'Pinned':'Update'}</span><strong>{x.title}{x.attachment_name&&<small> · 📎 {x.attachment_name}</small>}</strong><div><button onClick={()=>editAnnouncement(x)} aria-label="Edit announcement"><Pencil size={15}/></button><button onClick={()=>remove('class_announcements',x.id)} aria-label="Delete announcement"><Trash2 size={15}/></button></div></div>)}
    </>}
  </section>
}
