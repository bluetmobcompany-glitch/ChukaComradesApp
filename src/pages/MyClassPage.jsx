import { useCallback, useEffect, useMemo, useState } from 'react'
import ClassRepTools from './ClassRepTools'
import ClassAssignments from './ClassAssignments'
import { ArrowDownToLine, BookOpen, CalendarDays, ChevronRight, Clock3, FileText, GraduationCap, LibraryBig, Megaphone, Plus, UploadCloud, Pencil, Trash2 } from 'lucide-react'

const RESOURCE_CATEGORIES = ['Notes', 'Past papers', 'CATs', 'Practicals', 'Assignments']
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const EMPTY = { units: [], timetable: [], announcements: [], resources: [], representative: null }

function classScope(profile) {
  return {
    faculty: profile.faculty,
    course: profile.course,
    year_of_study: Number(profile.year_of_study),
    semester: Number(profile.semester)
  }
}

function formatTime(value) {
  if (!value) return ''
  return new Date(`1970-01-01T${value}`).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

function MyClassPage({ user, profile, profileLoading = false, profileError = '', supabase, view = 'home' }) {
  const [data, setData] = useState(EMPTY)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [selectedUnit, setSelectedUnit] = useState('all')
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [draft, setDraft] = useState({ unit_id: '', category: 'Notes', title: '', description: '', academic_year: '' })
  const [file, setFile] = useState(null)

  const scope = useMemo(() => profile ? classScope(profile) : null, [profile])

  const loadClass = useCallback(async () => {
    if (!user || !profile || !supabase) { setLoading(false); return }
    setLoading(true)
    setError('')
    const base = (table) => supabase.from(table).select('*')
      .eq('faculty', scope.faculty).eq('course', scope.course)
      .eq('year_of_study', scope.year_of_study).eq('semester', scope.semester)
    try {
      const [units, timetable, announcements, resources, representative] = await Promise.all([
        base('class_units').order('unit_code'),
        base('class_timetable').order('day_of_week').order('starts_at'),
        base('class_announcements').order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(20),
        base('class_library_resources').order('created_at', { ascending: false }),
        supabase.from('class_representatives').select('id')
          .eq('student_id', user.uid).eq('faculty', scope.faculty).eq('course', scope.course)
          .eq('year_of_study', scope.year_of_study).eq('semester', scope.semester).maybeSingle()
      ])
      const failed = [units, timetable, announcements, resources, representative].find(result => result.error)
      if (failed) throw failed.error
      setData({
        units: units.data || [], timetable: timetable.data || [],
        announcements: announcements.data || [], resources: resources.data || [],
        representative: representative.data || null
      })
    } catch (err) {
      setError(err?.message || 'We could not load your class information.')
    } finally { setLoading(false) }
  }, [user, profile, supabase, scope])

  useEffect(() => { loadClass() }, [loadClass])

  const filteredResources = useMemo(() => data.resources.filter(resource =>
    (selectedUnit === 'all' || resource.unit_id === selectedUnit) &&
    (selectedCategory === 'all' || resource.category === selectedCategory)
  ), [data.resources, selectedUnit, selectedCategory])

  const resourcesByUnit = useMemo(() => data.units.map(unit => ({
    ...unit,
    resources: filteredResources.filter(resource => resource.unit_id === unit.id)
  })).filter(unit => unit.resources.length || (selectedUnit === 'all' && selectedCategory === 'all')), [data.units, filteredResources, selectedUnit, selectedCategory])

  async function downloadResource(resource) {
    setNotice('')
    const { data: signed, error: signedError } = await supabase.storage.from('class-library').createSignedUrl(resource.storage_path, 300, { download: resource.file_name })
    if (signedError) { setNotice(signedError.message); return }
    window.open(signed.signedUrl, '_blank', 'noopener,noreferrer')
  }

  async function editResource(resource) {
    const title = window.prompt('Resource title', resource.title)
    if (title === null || !title.trim()) return
    const description = window.prompt('Resource description', resource.description || '')
    if (description === null) return
    const { error } = await supabase.from('class_library_resources').update({ title: title.trim(), description: description.trim() }).eq('id', resource.id)
    setNotice(error?.message || 'Library resource updated.')
    if (!error) await loadClass()
  }

  async function deleteResource(resource) {
    if (!window.confirm('Delete this resource from the class library?')) return
    const { error: storageError } = await supabase.storage.from('class-library').remove([resource.storage_path])
    if (storageError) { setNotice(storageError.message); return }
    const { error } = await supabase.from('class_library_resources').delete().eq('id', resource.id)
    setNotice(error?.message || 'Library resource deleted.')
    if (!error) await loadClass()
  }

  async function uploadResource(event) {
    event.preventDefault()
    if (!data.representative) { setNotice('Only a verified class representative can upload resources.'); return }
    if (!file || !draft.unit_id || !draft.title.trim()) { setNotice('Choose a unit, enter a title and select a file.'); return }
    if (file.size > 20 * 1024 * 1024) { setNotice('Files must be 20 MB or smaller.'); return }
    const id = crypto.randomUUID()
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-140)
    const path = `${user.uid}/${id}/${safeName}`
    setUploading(true)
    setNotice('')
    try {
      const unit = data.units.find(item => item.id === draft.unit_id)
      const { error: rowError } = await supabase.from('class_library_resources').insert({
        id, ...scope, unit_id: draft.unit_id, category: draft.category,
        title: draft.title.trim(), description: draft.description.trim(),
        academic_year: draft.academic_year.trim(), file_name: file.name,
        storage_path: path, uploaded_by: user.uid
      })
      if (rowError) throw rowError
      const { error: uploadError } = await supabase.storage.from('class-library').upload(path, file, {
        upsert: false, contentType: file.type || 'application/octet-stream'
      })
      if (uploadError) {
        await supabase.from('class_library_resources').delete().eq('id', id)
        throw uploadError
      }
      setDraft({ unit_id: unit?.id || '', category: 'Notes', title: '', description: '', academic_year: '' })
      setFile(null)
      setUploadOpen(false)
      setNotice('Resource uploaded and shared with your class.')
      await loadClass()
    } catch (err) {
      setNotice(err?.message || 'Upload failed. Please try again.')
    } finally { setUploading(false) }
  }

  if (!user) return <section className="myclass-shell"><div className="myclass-empty"><GraduationCap size={34}/><h2>Sign in to open My Class</h2><p>Your class timetable, announcements and library are available after signing in.</p><a href="#home">Go to sign in</a></div></section>
  if (profileLoading) return <section className="myclass-shell"><div className="myclass-loading">Loading your student profile…</div></section>
  if (!profile) return <section className="myclass-shell"><div className="myclass-empty"><GraduationCap size={34}/><h2>{profileError ? 'We could not load your profile' : 'Complete your student profile'}</h2><p>{profileError || 'We need your faculty, course, year and semester to connect you to the correct class.'}</p><a href="#home">{profileError ? 'Return to account' : 'Complete student setup'}</a></div></section>

  return <section className="myclass-shell">
    <div className="myclass-topline"><div><span className="myclass-eyebrow">CHUKA COMRADES · ACADEMICS</span><h1>My Class</h1><p>Your academic space, organised around your current class.</p></div><div className="myclass-student-chip"><span>{(profile.full_name || 'S').slice(0,1).toUpperCase()}</span><div><strong>{profile.full_name}</strong><small>{profile.registration_number}</small></div></div></div>
    <div className="myclass-class-card"><div className="myclass-class-icon"><GraduationCap size={25}/></div><div><span>YOUR CLASS</span><h2>{profile.course}</h2><p>{profile.faculty} · Year {profile.year_of_study} · Semester {profile.semester}</p></div><div className="myclass-class-status">{data.representative ? 'Class representative' : 'Student member'}</div></div>
    <nav className="myclass-tabs" aria-label="My Class sections">
      <a className={view === 'home' ? 'is-active' : ''} href="#/my-class"><GraduationCap size={17}/> Home</a>
      <a className={view === 'library' ? 'is-active' : ''} href="#/my-class/library"><LibraryBig size={17}/> Library <span>{data.resources.length}</span></a>
    </nav>
    {error && <div className="myclass-alert" role="alert">{error}</div>}
    {notice && <div className="myclass-notice" role="status">{notice}</div>}
    {loading ? <div className="myclass-loading">Loading your class…</div> : view === 'library' ? <div className="myclass-library">
      <div className="myclass-section-heading"><div><span>ACADEMIC RESOURCES</span><h2>Class Library</h2><p>Study materials shared with your class, grouped by unit.</p></div>{data.representative && <button type="button" className="myclass-primary-btn" onClick={()=>setUploadOpen(open=>!open)}><Plus size={17}/> Upload resource</button>}</div>
      {uploadOpen && <form className="myclass-upload-form" onSubmit={uploadResource}>
        <div className="myclass-form-heading"><UploadCloud size={20}/><div><strong>Add a class resource</strong><small>Class representatives can publish and manage class resources.</small></div></div>
        <label>Unit<select value={draft.unit_id} onChange={e=>setDraft(v=>({...v,unit_id:e.target.value}))} required><option value="">Choose unit</option>{data.units.map(unit=><option key={unit.id} value={unit.id}>{unit.unit_code} · {unit.unit_name}</option>)}</select></label>
        <label>Resource type<select value={draft.category} onChange={e=>setDraft(v=>({...v,category:e.target.value}))}>{RESOURCE_CATEGORIES.map(category=><option key={category}>{category}</option>)}</select></label>
        <label>Title<input value={draft.title} onChange={e=>setDraft(v=>({...v,title:e.target.value}))} maxLength={180} placeholder="e.g. Topic 1 lecture notes" required/></label>
        <label>Academic year (optional)<input value={draft.academic_year} onChange={e=>setDraft(v=>({...v,academic_year:e.target.value}))} placeholder="e.g. 2025/2026"/></label>
        <label className="myclass-full-field">Description (optional)<textarea value={draft.description} onChange={e=>setDraft(v=>({...v,description:e.target.value}))} rows={2}/></label>
        <label className="myclass-file-field">Choose file<input type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.png,.jpg,.jpeg" onChange={e=>setFile(e.target.files?.[0] || null)} required/><small>{file ? file.name : 'PDF, Word, PowerPoint, Excel or image · Max 20 MB'}</small></label>
        <div className="myclass-form-actions"><button className="myclass-primary-btn" type="submit" disabled={uploading}>{uploading ? 'Uploading…' : 'Publish to class library'}</button><button className="myclass-secondary-btn" type="button" onClick={()=>setUploadOpen(false)}>Cancel</button></div>
      </form>}
      {!data.units.length ? <div className="myclass-empty"><BookOpen size={30}/><h3>Your unit library is being set up</h3><p>Unit folders will appear here once the class unit list is added.</p></div> : <>
        <div className="myclass-library-filters"><label>Unit<select value={selectedUnit} onChange={e=>setSelectedUnit(e.target.value)}><option value="all">All units</option>{data.units.map(unit=><option key={unit.id} value={unit.id}>{unit.unit_code}</option>)}</select></label><label>Resource type<select value={selectedCategory} onChange={e=>setSelectedCategory(e.target.value)}><option value="all">All resources</option>{RESOURCE_CATEGORIES.map(category=><option key={category}>{category}</option>)}</select></label></div>
        <div className="myclass-unit-groups">{resourcesByUnit.map(unit=><article className="myclass-unit-card" key={unit.id}><div className="myclass-unit-heading"><span className="myclass-unit-code">{unit.unit_code}</span><div><h3>{unit.unit_name}</h3><small>{unit.resources.length} resource{unit.resources.length===1?'':'s'}</small></div></div>{unit.resources.length ? <div className="myclass-resource-list">{unit.resources.map(resource=><div className="myclass-resource-row" key={resource.id}><span className="myclass-resource-icon"><FileText size={18}/></span><div className="myclass-resource-copy"><strong>{resource.title}</strong><small>{resource.category}{resource.academic_year ? ` · ${resource.academic_year}` : ''}{resource.description ? ` · ${resource.description}` : ''}</small></div><button type="button" aria-label={`Download ${resource.title}`} onClick={()=>downloadResource(resource)}><ArrowDownToLine size={18}/></button>{data.representative && <><button type="button" aria-label={`Edit ${resource.title}`} onClick={()=>editResource(resource)}><Pencil size={16}/></button><button type="button" aria-label={`Delete ${resource.title}`} onClick={()=>deleteResource(resource)}><Trash2 size={16}/></button></>}</div>)}</div> : <p className="myclass-no-resources">No resources in this unit yet.</p>}</article>)}</div>
      </>}
      {!data.representative && <p className="myclass-rep-note">{profile.is_class_rep ? 'Your class representative access activates automatically from your student profile selection.' : 'Only the class representative can upload or manage class resources. Students can browse and download shared materials.'}</p>}
    </div> : <div className="myclass-home-grid">
      <div className="myclass-main-column">
        <section className="myclass-panel"><div className="myclass-panel-heading"><div><CalendarDays size={19}/><h2>Class timetable</h2></div><span>{data.timetable.length} sessions</span></div>
          {data.timetable.length ? <div className="myclass-timetable">{data.timetable.map(item=><div className="myclass-timetable-row" key={item.id}><span className="myclass-day">{DAYS[item.day_of_week-1]}</span><span className="myclass-time"><Clock3 size={14}/>{formatTime(item.starts_at)} – {formatTime(item.ends_at)}</span><div><strong>{data.units.find(unit=>unit.id===item.unit_id)?.unit_code || 'Class session'}</strong><small>{item.venue || 'Venue to be confirmed'} · {item.class_type}</small>{item.lecturer && <small>{item.lecturer}</small>}</div></div>)}</div> : <div className="myclass-panel-empty">Your class timetable will appear here when it is published.</div>}
        </section>
        <section className="myclass-panel"><div className="myclass-panel-heading"><div><Megaphone size={19}/><h2>Class announcements</h2></div><span>{data.announcements.length} updates</span></div>
          {data.announcements.length ? <div className="myclass-announcements">{data.announcements.map(item=><article key={item.id}><div><strong>{item.title}</strong>{item.pinned && <span className="myclass-pinned">PINNED</span>}</div><p>{item.body}</p><small>{new Date(item.created_at).toLocaleDateString()}</small></article>)}</div> : <div className="myclass-panel-empty">Class announcements from your representative will appear here.</div>}
        </section>
      </div>
      <aside className="myclass-panel myclass-units-panel"><div className="myclass-panel-heading"><div><BookOpen size={19}/><h2>Your units</h2></div><span>{data.units.length}</span></div>
        {data.units.length ? <div className="myclass-unit-shortlist">{data.units.map(unit=><a key={unit.id} href="#/my-class/library" onClick={()=>setSelectedUnit(unit.id)}><span><strong>{unit.unit_code}</strong><small>{unit.unit_name}</small></span><ChevronRight size={17}/></a>)}</div> : <div className="myclass-panel-empty">Your registered class units will appear here.</div>}
        <a className="myclass-library-link" href="#/my-class/library">Open class library <ChevronRight size={16}/></a>
      </aside>
      {data.representative && <ClassRepTools supabase={supabase} user={user} scope={scope} units={data.units} onChanged={loadClass} />}
      <ClassAssignments supabase={supabase} user={user} profile={profile} scope={scope} units={data.units} isRep={Boolean(data.representative)} onChanged={loadClass} />
    </div>}
  </section>
}

export default MyClassPage
