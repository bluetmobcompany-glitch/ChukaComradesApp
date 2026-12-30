import { useEffect, useState } from 'react'
import { ClipboardList, Plus, Pencil, Trash2, CalendarClock } from 'lucide-react'

const blank={id:'',unit_id:'',title:'',description:'',due_at:'',attachment_url:'',attachment_path:'',attachment_name:''}
const STATUSES=['Not started','In progress','Submitted']
export default function ClassAssignments({supabase,user,profile,scope,units,isRep,managementOnly=false,onChanged,onItemsLoaded}){
 const [items,setItems]=useState([]),[progress,setProgress]=useState({})
 const [form,setForm]=useState(blank),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[file,setFile]=useState(null)
 async function load(){
  const [a,t]=await Promise.all([
   supabase.from('class_assignments').select('*').eq('faculty',scope.faculty).eq('course',scope.course).eq('year_of_study',scope.year_of_study).eq('semester',scope.semester).order('due_at'),
   supabase.from('class_assignment_tracker').select('*').eq('student_id',user.uid)
  ])
  if(a.error||t.error)setMessage(a.error?.message||t.error?.message||'Could not load assignments.')
  setItems(a.data||[])
  onItemsLoaded?.((a.data||[]).length)
  setProgress(Object.fromEntries((t.data||[]).map(x=>[x.assignment_id,x])))
 }
 useEffect(()=>{load()},[scope.faculty,scope.course,scope.year_of_study,scope.semester])
 async function save(e){
  e.preventDefault();setBusy(true);setMessage('')
  if(file && file.size>20*1024*1024){setBusy(false);setMessage('Files must be 20 MB or smaller.');return}
  const id=form.id||crypto.randomUUID(),previousPath=form.attachment_path||''
  const safe=file?.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-140)
  const nextPath=file?user.uid+'/class-assignments/'+id+'/'+crypto.randomUUID()+'-'+safe:previousPath
  const payload={...scope,id,unit_id:form.unit_id||null,title:form.title.trim(),description:form.description.trim(),due_at:new Date(form.due_at).toISOString(),attachment_url:form.attachment_url.trim(),attachment_path:nextPath,attachment_name:file?.name||form.attachment_name||'',created_by:user.uid,updated_at:new Date().toISOString()}
  const q=form.id?supabase.from('class_assignments').update(payload).eq('id',id):supabase.from('class_assignments').insert(payload)
  const {error}=await q
  if(error){setBusy(false);setMessage(error.message);return}
  if(file){
   const {error:fileError}=await supabase.storage.from('class-library').upload(nextPath,file,{upsert:false,contentType:file.type||'application/octet-stream'})
   if(fileError){await supabase.from('class_assignments').update({attachment_path:previousPath,attachment_name:form.attachment_name||''}).eq('id',id);setBusy(false);setMessage(fileError.message);return}
   if(previousPath)await supabase.storage.from('class-library').remove([previousPath])
  }
  setBusy(false);setForm(blank);setFile(null);setOpen(false);setMessage('Assignment saved and shared with your class.');await load();onChanged?.()
 }
 async function setStatus(item,status){
  const existing=progress[item.id]
  const payload={assignment_id:item.id,student_id:user.uid,status,submission_note:existing?.submission_note||'',updated_at:new Date().toISOString()}
  const {data,error}=await supabase.from('class_assignment_tracker').upsert(payload,{onConflict:'assignment_id,student_id'}).select().single()
  if(error){setMessage(error.message);return}
  setProgress(v=>({...v,[item.id]:data}))
 }
 async function remove(id){
  if(!window.confirm('Delete this assignment for the whole class?'))return
  const item=items.find(x=>x.id===id)
  if(item?.attachment_path){const {error:fileError}=await supabase.storage.from('class-library').remove([item.attachment_path]);if(fileError){setMessage(fileError.message);return}}
  const {error}=await supabase.from('class_assignments').delete().eq('id',id)
  setMessage(error?.message||'Assignment deleted.')
  if(!error)await load()
 }
 function edit(x){setForm({...x,due_at:new Date(x.due_at).toISOString().slice(0,16)});setFile(null);setOpen(true)}
 const now=Date.now()
 return <section className="myclass-panel myclass-assignments">
  <div className="myclass-panel-heading"><div><ClipboardList size={19}/><h2>Assignments & tracker</h2></div><span>{items.length} assignments</span></div>
  {!managementOnly&&<p className="myclass-assignment-intro">See class assignments, deadlines and keep your own progress up to date.</p>}
  {isRep&&managementOnly&&<button className="myclass-primary-btn" onClick={()=>{setForm(blank);setFile(null);setOpen(v=>!v)}}><Plus size={16}/> Add assignment</button>}
  {open&&isRep&&managementOnly&&<form className="myclass-upload-form" onSubmit={save}>
   <label>Unit<select value={form.unit_id} onChange={e=>setForm(v=>({...v,unit_id:e.target.value}))}><option value="">General assignment</option>{units.map(u=><option key={u.id} value={u.id}>{u.unit_code} · {u.unit_name}</option>)}</select></label>
   <label>Title<input value={form.title} onChange={e=>setForm(v=>({...v,title:e.target.value}))} maxLength={180} required/></label>
   <label>Due date and time<input type="datetime-local" value={form.due_at} onChange={e=>setForm(v=>({...v,due_at:e.target.value}))} required/></label>
   <label>Attachment link (optional)<input type="url" value={form.attachment_url} onChange={e=>setForm(v=>({...v,attachment_url:e.target.value}))} placeholder="https://…"/></label>
   <label>Upload assignment file (optional)<input type="file" onChange={e=>setFile(e.target.files?.[0]||null)}/><small>{file?.name||form.attachment_name||'Attach a PDF, document or other file · Max 20 MB'}</small></label>
   <label className="myclass-full-field">Instructions<textarea rows={3} value={form.description} onChange={e=>setForm(v=>({...v,description:e.target.value}))}/></label>
   <div className="myclass-form-actions"><button className="myclass-primary-btn" disabled={busy}>{busy?'Saving…':form.id?'Update assignment':'Publish assignment'}</button><button type="button" className="myclass-secondary-btn" onClick={()=>{setOpen(false);setFile(null)}}>Cancel</button></div>
  </form>}
  {message&&<p className="myclass-notice" role="status">{message}</p>}
  {!items.length?<div className="myclass-panel-empty">No assignments have been published for this class yet.</div>:<div className="myclass-assignment-list">{items.map(item=>{
   const record=progress[item.id],status=record?.status||'Not started',overdue=new Date(item.due_at).getTime()<now&&status!=='Submitted'
   return <article className="myclass-assignment-card" key={item.id}>
    <div className="myclass-assignment-head"><div><span>{units.find(u=>u.id===item.unit_id)?.unit_code||'CLASS'}</span><h3>{item.title}</h3></div>{isRep&&managementOnly&&<div className="myclass-assignment-actions"><button onClick={()=>edit(item)} aria-label="Edit assignment"><Pencil size={15}/></button><button onClick={()=>remove(item.id)} aria-label="Delete assignment"><Trash2 size={15}/></button></div>}</div>
    {item.description&&<p>{item.description}</p>}
    <div className="myclass-assignment-meta"><span><CalendarClock size={14}/>{new Date(item.due_at).toLocaleString()}</span><span className={overdue?'is-overdue':''}>{overdue?'Overdue':status==='Submitted'?'Completed':status}</span></div>
    {item.attachment_url&&<a href={item.attachment_url} target="_blank" rel="noreferrer">Open assignment link</a>}{item.attachment_path&&<button type="button" className="myclass-attachment-link" onClick={async()=>{const {data,error}=await supabase.storage.from('class-library').createSignedUrl(item.attachment_path,300,{download:item.attachment_name||true});if(error)setMessage(error.message);else window.open(data.signedUrl,'_blank','noopener,noreferrer')}}>Download attachment · {item.attachment_name||'File'}</button>}
    {!managementOnly&&<label className="myclass-tracker-control">My progress<select value={status} onChange={e=>setStatus(item,e.target.value)}>{STATUSES.map(s=><option key={s}>{s}</option>)}</select></label>}
   </article>
  })}</div>}
 </section>
}
