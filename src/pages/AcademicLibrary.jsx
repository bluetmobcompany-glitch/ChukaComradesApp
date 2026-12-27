import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowDownToLine, BookOpen, FileText, Plus, Search, UploadCloud, Trash2 } from 'lucide-react'
import './academic-library.css'

const TYPES = ['Notes', 'Past papers', 'CATs', 'Practicals']
const EMPTY = { search: '', course: '', year: '', semester: '', category: '' }

export default function AcademicLibrary({ supabase, user, profile, units = [], isRep = false }) {
  const [resources, setResources] = useState([])
  const [filters, setFilters] = useState(EMPTY)
  const [libraryMode, setLibraryMode] = useState('my-class')
  const [applied, setApplied] = useState(EMPTY)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [file, setFile] = useState(null)
  const [draft, setDraft] = useState({ unit_id: '', category: 'Notes', title: '', description: '', academic_year: '' })

  const load = useCallback(async () => {
    if (!supabase || !user) return
    setLoading(true); setError('')
    let q = supabase.from('academic_library_resources').select('*').order('created_at', { ascending: false }).limit(500)
    if (libraryMode === 'my-class') q = q.eq('faculty', profile.faculty).eq('course', profile.course).eq('year_of_study', Number(profile.year_of_study)).eq('semester', Number(profile.semester))
    const term = applied.search.trim().replace(/[,%()]/g, ' ')
    if (term) q = q.or('title.ilike.%' + term + '%,description.ilike.%' + term + '%,unit_code.ilike.%' + term + '%,unit_name.ilike.%' + term + '%,course.ilike.%' + term + '%,faculty.ilike.%' + term + '%')
    if (applied.course.trim()) q = q.ilike('course', '%' + applied.course.trim() + '%')
    if (applied.year) q = q.eq('year_of_study', Number(applied.year))
    if (applied.semester) q = q.eq('semester', Number(applied.semester))
    if (applied.category) q = q.eq('category', applied.category)
    const { data, error: err } = await q
    if (err) setError(err.message); else setResources(data || [])
    setLoading(false)
  }, [supabase, user, profile, applied, libraryMode])
  useEffect(() => { load() }, [load])

  const groups = useMemo(() => {
    const map = new Map()
    resources.forEach(r => {
      const key = [r.faculty, r.course, r.year_of_study, r.semester, r.unit_code].join('|')
      if (!map.has(key)) map.set(key, { ...r, items: [] })
      map.get(key).items.push(r)
    })
    return [...map.values()]
  }, [resources])

  async function download(r) {
    const { data, error: err } = await supabase.storage.from('class-library').createSignedUrl(r.storage_path, 300, { download: r.file_name })
    if (err) setNotice(err.message); else window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
  }

  async function upload(e) {
    e.preventDefault()
    const unit = units.find(x => x.id === draft.unit_id)
    if (!isRep || !unit || !file || !draft.title.trim()) { setNotice('Choose a unit, enter a title and select a file.'); return }
    if (file.size > 20 * 1024 * 1024) { setNotice('Files must be 20 MB or smaller.'); return }
    const id = crypto.randomUUID(), safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-140)
    const path = user.uid + '/' + id + '/' + safe
    setUploading(true); setNotice('')
    try {
      const { error: rowErr } = await supabase.from('academic_library_resources').insert({
        id, faculty: profile.faculty, course: profile.course,
        year_of_study: Number(profile.year_of_study), semester: Number(profile.semester),
        unit_code: unit.unit_code, unit_name: unit.unit_name, category: draft.category,
        title: draft.title.trim(), description: draft.description.trim(),
        academic_year: draft.academic_year.trim(), file_name: file.name,
        storage_path: path, uploaded_by: user.uid
      })
      if (rowErr) throw rowErr
      const { error: fileErr } = await supabase.storage.from('class-library').upload(path, file, { upsert: false, contentType: file.type || 'application/octet-stream' })
      if (fileErr) { await supabase.from('academic_library_resources').delete().eq('id', id); throw fileErr }
      setDraft({ unit_id: '', category: 'Notes', title: '', description: '', academic_year: '' }); setFile(null); setUploadOpen(false)
      setNotice('Published to the Chuka University Academic Library.')
      await load()
    } catch (err) { setNotice(err?.message || 'Upload failed.') }
    finally { setUploading(false) }
  }

  async function remove(r) {
    if (r.uploaded_by !== user.uid || !window.confirm('Remove this resource from the university library?')) return
    const { error: storageErr } = await supabase.storage.from('class-library').remove([r.storage_path])
    if (storageErr) { setNotice(storageErr.message); return }
    const { error: rowErr } = await supabase.from('academic_library_resources').delete().eq('id', r.id)
    setNotice(rowErr?.message || 'Resource removed.')
    if (!rowErr) await load()
  }

  return <div className="academic-library">
    <header className="academic-library-heading"><div><span>CHUKA UNIVERSITY · SHARED ACADEMIC REPOSITORY</span><h2>Academic Library</h2><p>Find learning materials from every course, year, semester and previous student generation.</p></div>
      {isRep && <button className="myclass-primary-btn" type="button" onClick={() => setUploadOpen(v => !v)}><Plus size={17}/> Contribute resource</button>}
    </header>
    {notice && <p className="myclass-notice" role="status">{notice}</p>}
    {uploadOpen && <form className="myclass-upload-form academic-library-upload" onSubmit={upload}>
      <div className="myclass-form-heading"><UploadCloud size={20}/><div><strong>Contribute to the permanent library</strong><small>Your upload is tagged to your current course, year and semester.</small></div></div>
      <label>Unit<select required value={draft.unit_id} onChange={e => setDraft(v => ({ ...v, unit_id: e.target.value }))}><option value="">Choose your class unit</option>{units.map(u => <option key={u.id} value={u.id}>{u.unit_code} · {u.unit_name}</option>)}</select></label>
      <label>Resource type<select value={draft.category} onChange={e => setDraft(v => ({ ...v, category: e.target.value }))}>{TYPES.map(t => <option key={t}>{t}</option>)}</select></label>
      <label>Title<input required maxLength={180} value={draft.title} onChange={e => setDraft(v => ({ ...v, title: e.target.value }))} placeholder="e.g. Revision notes"/></label>
      <label>Academic year<input value={draft.academic_year} onChange={e => setDraft(v => ({ ...v, academic_year: e.target.value }))} placeholder="e.g. 2025/2026"/></label>
      <label className="myclass-full-field">Description<textarea rows={2} value={draft.description} onChange={e => setDraft(v => ({ ...v, description: e.target.value }))}/></label>
      <label className="myclass-file-field">Choose file<input required type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.png,.jpg,.jpeg" onChange={e => setFile(e.target.files?.[0] || null)}/><small>{file ? file.name : 'PDF, Word, PowerPoint, Excel or image · Max 20 MB'}</small></label>
      <div className="myclass-form-actions"><button className="myclass-primary-btn" disabled={uploading}>{uploading ? 'Publishing…' : 'Publish resource'}</button><button className="myclass-secondary-btn" type="button" onClick={() => setUploadOpen(false)}>Cancel</button></div>
    </form>}
    <div className="academic-library-scope-switch" role="group" aria-label="Library scope"><button type="button" className={libraryMode==='my-class'?'is-active':''} onClick={()=>setLibraryMode('my-class')}>My class materials</button><button type="button" className={libraryMode==='all'?'is-active':''} onClick={()=>setLibraryMode('all')}>Explore all courses & years</button></div>
    <form className="academic-library-search" onSubmit={e => { e.preventDefault(); setApplied({ ...filters }) }}>
      <label className="academic-library-query"><Search size={18}/><input value={filters.search} onChange={e => setFilters(v => ({ ...v, search: e.target.value }))} placeholder="Search unit code, unit name, notes, course or topic…"/></label>
      <label>Course<input value={filters.course} onChange={e => setFilters(v => ({ ...v, course: e.target.value }))} placeholder="Any course"/></label>
      <label>Year<select value={filters.year} onChange={e => setFilters(v => ({ ...v, year: e.target.value }))}><option value="">All years</option>{[1,2,3,4,5,6].map(y => <option key={y} value={y}>Year {y}</option>)}</select></label>
      <label>Semester<select value={filters.semester} onChange={e => setFilters(v => ({ ...v, semester: e.target.value }))}><option value="">All semesters</option><option value="1">Semester 1</option><option value="2">Semester 2</option></select></label>
      <label>Resource type<select value={filters.category} onChange={e => setFilters(v => ({ ...v, category: e.target.value }))}><option value="">All types</option>{TYPES.map(t => <option key={t}>{t}</option>)}</select></label>
      <div className="academic-library-search-actions"><button className="myclass-primary-btn">Search library</button><button className="myclass-secondary-btn" type="button" onClick={() => { setFilters(EMPTY); setApplied(EMPTY) }}>Clear</button></div>
    </form>
    {error && <div className="myclass-alert" role="alert">{error}</div>}
    <div className="academic-library-results-heading"><strong>{loading ? 'Searching…' : resources.length + ' resource' + (resources.length === 1 ? '' : 's') + ' found'}</strong><small>{libraryMode==='my-class'?'Showing your current class first':'Searching the university-wide library'}</small></div>
    {loading ? <div className="myclass-loading">Loading academic resources…</div> : !groups.length ? <div className="myclass-empty"><BookOpen size={30}/><h3>No matching resources yet</h3><p>Try another course, unit code, year or resource type.</p></div> :
      <div className="academic-library-groups">{groups.map(g => <article className="academic-library-group" key={g.id}>
        <div className="academic-library-group-head"><span>{g.unit_code}</span><div><strong>{g.unit_name}</strong><small>{g.course} · Year {g.year_of_study} · Semester {g.semester}</small><small>{g.faculty}{g.academic_year ? ' · ' + g.academic_year : ''}</small></div></div>
        <div className="academic-library-items">{g.items.map(r => <div className="academic-library-item" key={r.id}><FileText size={18}/><div><strong>{r.title}</strong><small>{r.category}{r.academic_year ? ' · ' + r.academic_year : ''}{r.description ? ' · ' + r.description : ''}</small></div><button type="button" aria-label={'Download ' + r.title} onClick={() => download(r)}><ArrowDownToLine size={18}/></button>{r.uploaded_by === user.uid && <button type="button" aria-label={'Delete ' + r.title} onClick={() => remove(r)}><Trash2 size={16}/></button>}</div>)}</div>
      </article>)}</div>}
    {!isRep && <p className="myclass-rep-note">Browse materials for your current class immediately, or switch to all courses and years to discover resources shared by other classes and previous student generations.</p>}
  </div>
}