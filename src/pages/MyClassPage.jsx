import { useCallback, useEffect, useMemo, useState } from 'react'
import ClassRepTools from './ClassRepTools'
import ClassAssignments from './ClassAssignments'
import ClassNotifications from './ClassNotifications'
import AcademicLibrary from './AcademicLibrary'
import WholeSchoolLibrary from './WholeSchoolLibrary'
import { ArrowDownToLine, BookOpen, CalendarDays, ChevronRight, Clock3, FileText, GraduationCap, LibraryBig, Megaphone, Plus, UploadCloud, Pencil, Trash2, UsersRound } from 'lucide-react'

const RESOURCE_CATEGORIES = ['Notes', 'Past papers', 'CATs', 'Practicals']
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const EMPTY = { units: [], timetable: [], assessments: [], announcements: [], resources: [], representative: null }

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

function MyClassPage({ user, profile, profileLoading = false, profileError = '', onRetryProfile, supabase, appUserCount = null, view = 'home', accountRole = 'Student', setAccountRole, authMode, setAuthMode, authOpen, setAuthOpen, email, setEmail, password, setPassword, confirmPassword, setConfirmPassword, showPassword, setShowPassword, showConfirmPassword, setShowConfirmPassword, busy, authNotice, authError, handleAuth, handleGoogle, handleForgotPassword }) {
  const [data, setData] = useState(EMPTY)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [selectedUnit, setSelectedUnit] = useState('all')
  const [showAllUnits, setShowAllUnits] = useState(false)
  const [assignmentCount, setAssignmentCount] = useState(0)
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [draft, setDraft] = useState({ unit_id: '', category: 'Notes', title: '', description: '', academic_year: '' })
  const [file, setFile] = useState(null)

  const scope = useMemo(() => profile ? classScope(profile) : null, [profile])

  const loadClass = useCallback(async () => {
    if (!user || !profile) { setLoading(false); return }
    if (!supabase) {
      setError('Your class profile is saved, but the academic database is not connected. Please contact support.')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    const base = (table) => supabase.from(table).select('*')
      .eq('faculty', scope.faculty).eq('course', scope.course)
      .eq('year_of_study', scope.year_of_study).eq('semester', scope.semester)
    try {
      const [units, timetable, assessments, announcements, resources, representative] = await Promise.all([
        base('class_units').order('unit_code'),
        base('class_timetable').order('day_of_week').order('starts_at'),
        base('class_assessment_timetable').order('assessment_date').order('starts_at'),
        base('class_announcements').order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(20),
        base('class_library_resources').order('created_at', { ascending: false }),
        supabase.from('class_representatives').select('id')
          .eq('student_id', user.uid).eq('faculty', scope.faculty).eq('course', scope.course)
          .eq('year_of_study', scope.year_of_study).eq('semester', scope.semester).maybeSingle()
      ])
      const failed = [units, timetable, assessments, announcements, resources, representative].find(result => result.error)
      if (failed) throw failed.error
      setData({
        units: units.data || [], timetable: timetable.data || [], assessments: assessments.data || [],
        announcements: announcements.data || [], resources: resources.data || [],
        representative: representative.data || null
      })
    } catch (err) {
      setError(err?.message || 'We could not load your class information.')
    } finally { setLoading(false) }
  }, [user, profile, supabase, scope])

  useEffect(() => {
    let active = true
    loadClass().catch(error => {
      if (active) {
        setError(error?.message || 'We could not load your class. Please refresh and try again.')
        setLoading(false)
      }
    })
    return () => { active = false }
  }, [loadClass])

  const filteredResources = useMemo(() => data.resources.filter(resource =>
    (selectedUnit === 'all' || resource.unit_id === selectedUnit) &&
    (selectedCategory === 'all' || resource.category === selectedCategory)
  ), [data.resources, selectedUnit, selectedCategory])

  const resourcesByUnit = useMemo(() => data.units.map(unit => ({
    ...unit,
    resources: filteredResources.filter(resource => resource.unit_id === unit.id)
  })).filter(unit => unit.resources.length || (selectedUnit === 'all' && selectedCategory === 'all')), [data.units, filteredResources, selectedUnit, selectedCategory])

  async function downloadAnnouncement(item) {
    if(!item.attachment_path)return
    const {data,error}=await supabase.storage.from('class-library').createSignedUrl(item.attachment_path,300,{download:item.attachment_name||true})
    if(error){setNotice(error.message);return}
    window.open(data.signedUrl,'_blank','noopener,noreferrer')
  }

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
    let uploaded = false
    try {
      const unit = data.units.find(item => item.id === draft.unit_id)
      const { error: uploadError } = await supabase.storage.from('class-library').upload(path, file, {
        upsert: false, contentType: file.type || 'application/octet-stream'
      })
      if (uploadError) throw uploadError
      uploaded = true
      const { error: rowError } = await supabase.from('class_library_resources').insert({
        id, ...scope, unit_id: draft.unit_id, category: draft.category,
        title: draft.title.trim(), description: draft.description.trim(),
        academic_year: draft.academic_year.trim(), file_name: file.name,
        storage_path: path, uploaded_by: user.uid
      })
      if (rowError) throw rowError
      setDraft({ unit_id: unit?.id || '', category: 'Notes', title: '', description: '', academic_year: '' })
      setFile(null)
      setUploadOpen(false)
      setNotice('Resource uploaded and shared with your class.')
      await loadClass()
    } catch (err) {
      if (uploaded) await supabase.storage.from('class-library').remove([path])
      setNotice(err?.message || 'Upload failed. Please try again.')
    } finally { setUploading(false) }
  }

  if (!user) return <section className="myclass-shell myclass-auth-shell">
    <div className="myclass-auth-entry">
      <div className="myclass-auth-brand">
        <span className="myclass-auth-logo"><img src={`${import.meta.env.BASE_URL}chukalogo.png`} alt="Chuka University crest" /></span>
        <span className="myclass-eyebrow">YOUR CAMPUS · YOUR COMMUNITY</span>
        <h1>Chuka Comrades</h1>
        <p>One home for your class, campus marketplace, accommodation, events and student community.</p>
        <div className="myclass-user-count" aria-live="polite"><strong>{appUserCount === null ? "—" : appUserCount.toLocaleString()}</strong><span>{appUserCount === 1 ? "email addresses registered on Chuka Comrades" : "email addresses registered on Chuka Comrades"}</span></div>
        <div className="myclass-auth-points">
          <span><BookOpen size={15}/> Learn and share academic resources</span>
          <span><GraduationCap size={15}/> Stay connected with your class</span>
          <span><UsersRound size={15}/> Discover opportunities around Chuka</span>
        </div>
      </div>
      <div className="myclass-auth-content">
        <div className="myclass-account-type">
          <label htmlFor="myclass-account-role">ACCOUNT TYPE</label>
          <select id="myclass-account-role" value={accountRole} onChange={event => {
            const role = event.target.value
            setAccountRole?.(role)
            if (role === 'Landlord') window.location.hash = '#/landlord'
            if (role === 'Accommodation officer') window.location.hash = '#/accommodation-manager/login'
          }}>
            <option value="Student">Student</option>
            <option value="Landlord">Landlord</option>
            <option value="Lecturer">Lecturer</option>
            <option value="Accommodation officer">Accommodation officer</option>
          </select>
        </div>
        <span className="myclass-auth-welcome">WELCOME TO CHUKA COMRADES</span>
        <h2>{authOpen ? (authMode === 'signup' ? 'Create your account' : 'Welcome back') : 'Get started'}</h2>
        <p className="myclass-auth-description">{authOpen ? (authMode === 'signup' ? 'Create your free account to join the community.' : 'Sign in to continue to your student space.') : 'Join the Chuka community or sign in to your account.'}</p>
        <button className="myclass-auth-google" type="button" onClick={handleGoogle} disabled={busy}>
          <svg className="myclass-google-logo" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.75 7.18l7.73 6C44.43 37.95 46.98 31.84 46.98 24.55Z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.14 1.44-4.89 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 43.62 14.62 48 24 48Z"/></svg>
          Continue with Google
        </button>
        <div className="myclass-auth-divider"><span>or continue with email</span></div>
        {!authOpen ? <div className="myclass-auth-actions">
          <button className="myclass-auth-toggle" type="button" onClick={()=>{setAuthOpen(true);setAuthMode('signup')}}>Create account</button>
          <button className="myclass-auth-text myclass-auth-login" type="button" onClick={()=>{setAuthOpen(true);setAuthMode('signin')}}>Sign in</button>
        </div> : <form className="myclass-auth-form" onSubmit={handleAuth}>
          <label>Email address<input type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={event=>setEmail(event.target.value)} required/></label>
          <label>Password<span><input type={showPassword?'text':'password'} autoComplete={authMode==='signup'?'new-password':'current-password'} minLength={8} value={password} onChange={event=>setPassword(event.target.value)} required/><button type="button" onClick={()=>setShowPassword(value=>!value)}>{showPassword?'Hide':'Show'}</button></span></label>
          {authMode==='signup' && <label>Confirm password<span><input type={showConfirmPassword?'text':'password'} autoComplete="new-password" minLength={8} value={confirmPassword} onChange={event=>setConfirmPassword(event.target.value)} required/><button type="button" onClick={()=>setShowConfirmPassword(value=>!value)}>{showConfirmPassword?'Hide':'Show'}</button></span></label>}
          {authMode==='signin' && <button className="myclass-auth-text myclass-auth-forgot" type="button" onClick={handleForgotPassword} disabled={busy}>Forgot password?</button>}
          <button className="myclass-auth-submit" type="submit" disabled={busy}>{busy?'Please wait…':authMode==='signup'?'Create free account':'Sign in'}</button>
          {authError && <p className="myclass-auth-error" role="alert">{authError}</p>}
          {authNotice && <p className="myclass-auth-notice" role="status">{authNotice}</p>}
          <p className="myclass-auth-switch">{authMode==='signup'?'Already have an account?':'New to Chuka Comrades?'} <button type="button" onClick={()=>{setAuthMode(authMode==='signup'?'signin':'signup')}}>{authMode==='signup'?'Sign in':'Create account'}</button></p>
          <button className="myclass-auth-back" type="button" onClick={()=>setAuthOpen(false)}>Back</button>
        </form>}
        {!authOpen && authError && <p className="myclass-auth-error" role="alert">{authError}</p>}
        {!authOpen && authNotice && <p className="myclass-auth-notice" role="status">{authNotice}</p>}
        <p className="myclass-auth-terms">By continuing, you agree to use Chuka Comrades respectfully and responsibly.</p>
      </div>
    </div>
  </section>
  if (profileLoading) return <section className="myclass-shell"><div className="myclass-loading">Loading your student profile…</div></section>
  if (!profile) return <section className="myclass-shell"><div className="myclass-empty"><GraduationCap size={34}/><h2>{profileError ? 'We could not load your profile' : 'Complete your student profile'}</h2><p>{profileError || 'We need your faculty, course, year and semester to connect you to the correct class.'}</p>{profileError ? <button type="button" className="myclass-auth-submit" onClick={onRetryProfile}>Try again</button> : <a href="#/my-class">Complete student setup</a>}</div></section>

  return <section className="myclass-shell">
    <div className="myclass-topline"><div><span className="myclass-eyebrow">CHUKA COMRADES · ACADEMICS</span><h1>My Class</h1><p>Your academic space, organised around your current class.</p></div><div className="myclass-student-chip"><span>{(profile.full_name || 'S').slice(0,1).toUpperCase()}</span><div><strong>{profile.full_name}</strong><small>{profile.registration_number}</small></div></div></div>
    <div className="myclass-class-card"><div className="myclass-class-icon"><GraduationCap size={25}/></div><div><span>YOUR CLASS</span><h2>{profile.course}</h2><p>{profile.faculty} · Year {profile.year_of_study} · Semester {profile.semester}</p></div><div className="myclass-class-status">{data.representative ? 'Class representative' : 'Student member'}</div></div>
    <nav className="myclass-tabs" aria-label="My Class sections">
      <a className={view === 'home' ? 'is-active' : ''} href="#/my-class"><GraduationCap size={17}/> Home</a>
      <a className={view === 'library' ? 'is-active' : ''} href="#/my-class/library"><LibraryBig size={17}/> My Class Library</a>
      <a className={view === 'whole-library' ? 'is-active' : ''} href="#/my-class/whole-library"><BookOpen size={17}/> Whole School Library</a>
    </nav>
    {error && <div className="myclass-alert" role="alert">{error}</div>}
    {notice && <div className="myclass-notice" role="status">{notice}</div>}
    {loading ? <div className="myclass-loading">Loading your class…</div> : view === 'library' ? <AcademicLibrary supabase={supabase} user={user} profile={profile} units={data.units} isRep={Boolean(data.representative)} /> : view === 'whole-library' ? <WholeSchoolLibrary supabase={supabase} /> : <div className="myclass-home-grid">
      <ClassNotifications supabase={supabase} user={user} scope={scope} timetable={data.timetable} assessments={data.assessments} units={data.units} />
      <ClassAssignments supabase={supabase} user={user} profile={profile} scope={scope} units={data.units} isRep={false} onChanged={loadClass} onItemsLoaded={setAssignmentCount} />
      <section className="myclass-overview-stats" aria-label="Class overview">
        <button type="button" className="myclass-overview-stat myclass-overview-stat-button" aria-expanded={showAllUnits} onClick={() => setShowAllUnits(value => !value)}><span>Class units</span><strong>{data.units.length}</strong><small>{showAllUnits ? 'Hide class units' : 'Click to view all units'}</small></button>
        <div className="myclass-overview-stat"><span>Assignments, CATs &amp; Exams</span><strong>{assignmentCount + data.assessments.length}</strong><small>All published academic work</small></div>
        <div className="myclass-overview-stat"><span>Timetable</span><strong>{data.timetable.length}</strong><small>Scheduled sessions</small></div>
        <div className="myclass-overview-stat"><span>Announcements</span><strong>{data.announcements.length}</strong><small>Class updates</small></div>
      </section>
      {showAllUnits && <section className="myclass-units-expanded" aria-label="All class units"><div className="myclass-units-expanded-heading"><strong>All class units</strong><span>{data.units.length} units this semester</span></div>{data.units.length ? <div className="myclass-units-expanded-list">{data.units.map(unit => <a key={unit.id} href="#/my-class/library" onClick={() => setSelectedUnit(unit.id)}><span><strong>{unit.unit_code}</strong><small>{unit.unit_name}</small></span><ChevronRight size={17}/></a>)}</div> : <p className="myclass-panel-empty">Your class representative has not added the units yet.</p>}<a className="myclass-library-link" href="#/my-class/library">Open class library <ChevronRight size={16}/></a></section>}
      {data.representative && <ClassRepTools supabase={supabase} user={user} scope={scope} units={data.units} onChanged={loadClass} />}
      <div className="myclass-main-column">
        <section className="myclass-panel"><div className="myclass-panel-heading"><div><CalendarDays size={19}/><h2>Exams &amp; CAT timetable</h2></div><span>{data.assessments.length} assessments</span></div>
          {data.assessments.length ? <div className="myclass-assessment-list">{data.assessments.map(item=><article className="myclass-assessment-row" key={item.id}><div className="myclass-assessment-date"><strong>{new Date(item.assessment_date+'T00:00:00').toLocaleDateString([], {day:'2-digit'})}</strong><small>{new Date(item.assessment_date+'T00:00:00').toLocaleDateString([], {month:'short',year:'numeric'})}</small></div><div className="myclass-assessment-details"><div><span className={item.assessment_type==='Exam'?'myclass-assessment-tag is-exam':'myclass-assessment-tag'}>{item.assessment_type}</span><strong>{data.units.find(unit=>unit.id===item.unit_id)?.unit_code || item.title || 'Class assessment'}</strong></div><small>{item.title || data.units.find(unit=>unit.id===item.unit_id)?.unit_name || 'Assessment'}</small><small>{formatTime(item.starts_at)} – {formatTime(item.ends_at)} · {item.venue || 'Venue to be confirmed'}</small>{item.instructions && <p>{item.instructions}</p>}</div></article>)}</div> : <div className="myclass-panel-empty">Your class representative will publish CAT and examination dates here.</div>}
        </section>
        <section className="myclass-panel"><div className="myclass-panel-heading"><div><CalendarDays size={19}/><h2>Class timetable</h2></div><span>{data.timetable.length} sessions</span></div>
          {data.timetable.length ? <div className="myclass-timetable">{data.timetable.map(item=><div className="myclass-timetable-row" key={item.id}><span className="myclass-day">{DAYS[item.day_of_week-1]}</span><span className="myclass-time"><Clock3 size={14}/>{formatTime(item.starts_at)} – {formatTime(item.ends_at)}</span><div><strong>{data.units.find(unit=>unit.id===item.unit_id)?.unit_code || 'Class session'}</strong><small>{item.venue || 'Venue to be confirmed'} · {item.class_type}</small>{item.lecturer && <small>{item.lecturer}</small>}</div></div>)}</div> : <div className="myclass-panel-empty">Your class timetable will appear here when it is published.</div>}
        </section>
        <section className="myclass-panel"><div className="myclass-panel-heading"><div><Megaphone size={19}/><h2>Class announcements</h2></div><span>{data.announcements.length} updates</span></div>
          {data.announcements.length ? <div className="myclass-announcements">{data.announcements.map(item=><article key={item.id}><div><strong>{item.title}</strong>{item.pinned && <span className="myclass-pinned">PINNED</span>}</div><p>{item.body}</p>{item.attachment_path&&<button type="button" className="myclass-attachment-link" onClick={()=>downloadAnnouncement(item)}><FileText size={15}/> Download attachment · {item.attachment_name||'File'}</button>}<small>{new Date(item.created_at).toLocaleDateString()}</small></article>)}</div> : <div className="myclass-panel-empty">Class announcements from your representative will appear here.</div>}
        </section>
      </div>
      <aside className="myclass-panel myclass-units-panel"><div className="myclass-panel-heading"><div><BookOpen size={19}/><h2>Your units</h2></div><span>{data.units.length}</span></div>
        {data.units.length ? <div className="myclass-unit-shortlist">{data.units.map(unit=><a key={unit.id} href="#/my-class/library" onClick={()=>setSelectedUnit(unit.id)}><span><strong>{unit.unit_code}</strong><small>{unit.unit_name}</small></span><ChevronRight size={17}/></a>)}</div> : <div className="myclass-panel-empty">Your registered class units will appear here.</div>}
        <a className="myclass-library-link" href="#/my-class/library">Open class library <ChevronRight size={16}/></a>
      </aside>
    </div>}
  </section>
}

export default MyClassPage
