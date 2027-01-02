import { useCallback, useEffect, useState } from 'react'
import { EmailAuthProvider, GoogleAuthProvider, linkWithCredential, onAuthStateChanged, reauthenticateWithCredential, reauthenticateWithPopup, sendPasswordResetEmail, signOut, updatePassword } from 'firebase/auth'
import { auth, firebaseReady } from '../lib/firebase.js'
import { hostelSupabase as supabase, hostelSupabaseReady as supabaseReady } from '../lib/supabase.js'
import AccommodationDirectoryPage from './AccommodationDirectoryPage.jsx'
import AccommodationSemestersPage from './AccommodationSemestersPage.jsx'
import './accommodation-manager.css'
import { Activity, AlertCircle, BadgeCheck, Building2, ChevronRight, ClipboardCheck, FileCheck2, House, LayoutDashboard, LogOut, Menu, MessageSquareWarning, ShieldCheck, Users, X, ExternalLink, Heart, Search, RefreshCw, Clock3, UserRound, KeyRound, Mail, CheckCircle2, CalendarDays } from 'lucide-react'

const OFFICER_EMAIL = 'naobst88@gmail.com'
const BASE = import.meta.env.BASE_URL
const hasVerifiedGoogleIdentity = user => Boolean(user?.providerData?.some(provider => provider.providerId === 'google.com'))
const sections = [
  { id:'overview', label:'Overview', Icon:LayoutDashboard },
  { id:'applications', label:'Landlord applications', Icon:ClipboardCheck },
  { id:'directory', label:'Student & landlord search', Icon:Search },
  { id:'semesters', label:'Semester subscriptions', Icon:CalendarDays },
  { id:'properties', label:'Hostel approvals', Icon:House },
  { id:'complaints', label:'Support reports', Icon:MessageSquareWarning },
  { id:'activity', label:'Activity history', Icon:Activity },
  { id:'profile', label:'Profile & security', Icon:KeyRound }
]
const sectionCopy = {
  properties: { title:'Hostel approvals', subtitle:'Review hostel details, room information, location and supporting evidence before listings go live.' },
  complaints: { title:'Student support reports', subtitle:'Review scam alerts, safety concerns, landlord complaints and other hostel-related reports from students.' }
}
const statusLabels = { pending_review:'Pending review', approved:'Approved', rejected:'Rejected', needs_changes:'Changes requested' }

function dateLabel(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString('en-KE',{dateStyle:'medium',timeStyle:'short'})
}

export default function AccommodationManagerPage() {
  const [user, setUser] = useState(auth?.currentUser ?? null)
  const [checking, setChecking] = useState(true)
  const [active, setActive] = useState('overview')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [applications, setApplications] = useState([])
  const [activity, setActivity] = useState([])
  const [supportReports, setSupportReports] = useState([])
  const [chukaDateReports, setChukaDateReports] = useState([])
  const [savingSupportReport, setSavingSupportReport] = useState('')
  const [counts, setCounts] = useState({total:0,pending:0,approved:0,rejected:0,needs_changes:0})
  const [loadingData, setLoadingData] = useState(false)
  const [dataError, setDataError] = useState('')
  const [selected, setSelected] = useState(null)
  const [reviewStatus, setReviewStatus] = useState('approved')
  const [reviewNote, setReviewNote] = useState('')
  const [savingReview, setSavingReview] = useState(false)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [passwordNotice, setPasswordNotice] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [resetBusy, setResetBusy] = useState(false)

  const loadData = useCallback(async () => {
    if (!supabaseReady || !supabase) { setDataError('Supabase is not configured. Check the app environment variables.'); return }
    setLoadingData(true); setDataError('')
    try {
      const { data, error } = await supabase.functions.invoke('accommodation-manager', { method:'GET' })
      if (error) {
        let detail = error.message
        if (error.context instanceof Response) { try { const body = await error.context.clone().json(); detail = body.error || body.message || detail } catch {} }
        throw new Error(detail)
      }
      if (data?.error) throw new Error(data.error)
      setApplications(data.applications || [])
      setActivity(data.activity || [])
      setSupportReports(data.supportReports || [])
      setChukaDateReports(data.chukaDateReports || [])
      setCounts(data.counts || {total:0,pending:0,approved:0,rejected:0,needs_changes:0})
    } catch (e) {
      setDataError(e?.context?.message || e?.message || 'Could not load accommodation records. Please refresh.')
    } finally { setLoadingData(false) }
  }, [])

  useEffect(() => {
    if (!auth) { setChecking(false); return }
    return onAuthStateChanged(auth, current => {
      if (!current || current.email?.toLowerCase() !== OFFICER_EMAIL || !(current.emailVerified || hasVerifiedGoogleIdentity(current))) {
        setUser(null); setChecking(false)
        window.location.hash = '#/accommodation-manager/login'
        return
      }
      setUser(current); setChecking(false)
    })
  }, [])

  useEffect(() => {
    if (user?.email?.toLowerCase() === OFFICER_EMAIL) loadData()
  }, [user, loadData])

  async function logout() {
    if (auth) await signOut(auth)
    window.location.hash = '#/accommodation-manager/login'
  }
  function navigate(id) { setActive(id); setMobileOpen(false); setSelected(null) }
  function openReview(application) { setSelected(application); setReviewStatus('approved'); setReviewNote('') }
  async function submitReview(event) {
    event.preventDefault()
    if (!selected || !supabase) return
    if (reviewStatus !== 'approved' && !reviewNote.trim()) { setDataError('Add a note when rejecting an application or requesting changes.'); return }
    setSavingReview(true); setDataError('')
    try {
      const { data, error } = await supabase.functions.invoke('accommodation-manager', {
        method:'POST',
        body:{action:'review',applicationId:selected.id,status:reviewStatus,note:reviewNote}
      })
      if (error) {
        let detail = error.message
        if (error.context instanceof Response) { try { const body = await error.context.clone().json(); detail = body.error || body.message || detail } catch {} }
        throw new Error(detail)
      }
      if (data?.error) throw new Error(data.error)
      setSelected(null)
      await loadData()
    } catch (e) {
      setDataError(e?.context?.message || e?.message || 'Could not save this review.')
    } finally { setSavingReview(false) }
  }

  async function updateChukaDateReport(report,status,reviewerNotes='',suspendProfile=false){
    setSavingSupportReport('dates-'+report.id);setDataError('')
    try{
      const {data,error}=await supabase.functions.invoke('accommodation-manager',{method:'POST',body:{action:'chuka_dates_report_update',reportId:report.id,status,reviewerNotes,suspendProfile}})
      if(error){let detail=error.message;if(error.context instanceof Response){try{const body=await error.context.clone().json();detail=body.error||body.message||detail}catch{}}throw new Error(detail)}
      if(data?.error)throw new Error(data.error)
      setChukaDateReports(current=>current.map(item=>item.id===report.id?{...item,...data.report}:item))
    }catch(e){setDataError(e.message||'Could not update the Chuka Dates report.')}
    finally{setSavingSupportReport('')}
  }
  async function updateSupportReport(report,status){
    setSavingSupportReport(report.id);setDataError('')
    try{
      const {data,error}=await supabase.functions.invoke('accommodation-manager',{
        method:'POST',body:{action:'support_report_update',reportId:report.id,status}
      })
      if(error){
        let detail=error.message
        if(error.context instanceof Response){try{const body=await error.context.clone().json();detail=body.error||body.message||detail}catch{}}
        throw new Error(detail)
      }
      if(data?.error)throw new Error(data.error)
      setSupportReports(current=>current.map(item=>item.id===report.id?{...item,...data.report}:item))
    }catch(e){setDataError(e.message||'Could not update the support report.')}
    finally{setSavingSupportReport('')}
  }

  const hasPasswordProvider = Boolean(user?.providerData?.some(provider => provider.providerId === 'password'));
  const signInMethods = user?.providerData?.map(provider => provider.providerId === 'google.com' ? 'Google' : provider.providerId === 'password' ? 'Email and password' : provider.providerId) || [];

  async function savePassword(event) {
    event.preventDefault();
    setPasswordError(''); setPasswordNotice('');
    if (newPassword.length < 8) { setPasswordError('Use at least 8 characters for your new password.'); return; }
    if (newPassword !== confirmPassword) { setPasswordError('The new passwords do not match.'); return; }
    setPasswordBusy(true);
    try {
      if (hasPasswordProvider) {
        const credential = EmailAuthProvider.credential(user.email, currentPassword);
        await reauthenticateWithCredential(user, credential);
        await updatePassword(user, newPassword);
        setPasswordNotice('Your account password has been updated.');
      } else {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt:'select_account', login_hint:OFFICER_EMAIL });
        await reauthenticateWithPopup(user, provider);
        const credential = EmailAuthProvider.credential(OFFICER_EMAIL, newPassword);
        await linkWithCredential(user, credential);
        await user.reload();
        setUser(auth.currentUser);
        setPasswordNotice('A password has been added to your staff account. You can now sign in with Google or email and password.');
      }
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
    } catch (error) {
      const messages = {
        'auth/wrong-password':'The current password is incorrect.',
        'auth/invalid-credential':'The current password is incorrect.',
        'auth/requires-recent-login':'Please sign in again and retry this security change.',
        'auth/provider-already-linked':'This account already has an email/password sign-in method. Use Change password instead.',
        'auth/credential-already-in-use':'That email/password credential is already linked to another account.'
      };
      setPasswordError(messages[error?.code] || error?.message || 'Could not update the password.');
    } finally { setPasswordBusy(false); }
  }

  async function sendResetLink() {
    setPasswordError(''); setPasswordNotice(''); setResetBusy(true);
    try {
      await sendPasswordResetEmail(auth, OFFICER_EMAIL);
      setPasswordNotice(`A password reset link has been sent to ${OFFICER_EMAIL}. Check the inbox and spam folder.`);
    } catch (error) {
      setPasswordError(error?.code === 'auth/too-many-requests' ? 'Too many reset requests. Please wait and try again.' : error?.message || 'Could not send the reset email.');
    } finally { setResetBusy(false); }
  }

  if (!firebaseReady || checking) return <div className="acm-loading"><div><ShieldCheck size={25}/><strong>{!firebaseReady ? 'Staff access unavailable' : 'Checking staff access…'}</strong><small>{!firebaseReady ? 'Authentication is not configured.' : 'Verifying your account.'}</small></div></div>
  if (!user) return null

  const activeSection = sections.find(item => item.id === active) || sections[0]
  const filtered = applications.filter(item => {
    const matchesStatus = filter === 'all' || item.status === filter
    const q = search.trim().toLowerCase()
    const matchesSearch = !q || [item.full_name,item.email,item.phone,item.id_number].some(v=>String(v||'').toLowerCase().includes(q))
    return matchesStatus && matchesSearch
  })

  return <div className="acm-dashboard">
    {mobileOpen && <button className="acm-backdrop" aria-label="Close navigation" onClick={()=>setMobileOpen(false)}/>}
    <aside className={mobileOpen ? 'acm-sidebar is-open' : 'acm-sidebar'}>
      <a className="acm-brand" href="#/accommodation-manager"><img src={BASE + 'hostel-logo.png'} alt=""/><span><strong>CHUKA HOUSE CONNECT</strong><small>STAFF PORTAL</small></span></a>
      <div className="acm-workspace"><span className="acm-workspace-mark"><Building2 size={17}/></span><span><strong>Accommodation</strong><small>Chuka University · Main campus</small></span></div>
      <div className="acm-nav-label">WORKSPACE</div>
      <nav className="acm-nav" aria-label="Accommodation management">
        {sections.map(({id,label,Icon})=><button key={id} className={active===id?'active':''} onClick={()=>navigate(id)}><Icon size={18}/><span>{label}</span>{id==='applications' && counts.pending>0 && <small>{counts.pending}</small>}</button>)}
      </nav>
      <div className="acm-sidebar-note"><ShieldCheck size={17}/><span><strong>Staff-only workspace</strong><small>Access is limited to authorised accommodation staff.</small></span></div>
      <div className="acm-sidebar-bottom"><span className="acm-staff-avatar">AM</span><span><strong>Accommodation Manager</strong><small>{user.email}</small></span><button onClick={logout} title="Sign out" aria-label="Sign out"><LogOut size={17}/></button></div>
    </aside>
    <main className="acm-main">
      <header className="acm-topbar"><button className="acm-menu-button" onClick={()=>setMobileOpen(true)} aria-label="Open navigation"><Menu size={20}/></button><div><span>CHUKA HOUSE CONNECT</span><ChevronRight size={13}/><strong>{activeSection.label}</strong></div><button className="acm-top-signout" onClick={logout}><LogOut size={15}/> Sign out</button></header>
      <div className="acm-content">
        {dataError && <div className="acm-data-error" role="alert"><AlertCircle size={17}/><span>{dataError}</span><button onClick={()=>setDataError('')} aria-label="Dismiss"><X size={15}/></button></div>}
        {active==='overview' && <>
          <div className="acm-page-heading"><div><span className="acm-kicker">ACCOMMODATION OPERATIONS</span><h1>Good day, Manager</h1><p>Manage landlord verification, hostel approvals and student accommodation reports.</p></div><button className="acm-refresh" onClick={loadData} disabled={loadingData}><RefreshCw size={15} className={loadingData?'acm-spin':''}/> {loadingData?'Refreshing':'Refresh data'}</button></div>
          <div className="acm-stat-grid">
            <article><span className="acm-stat-icon"><Users size={19}/></span><small>Landlord applications</small><strong>{counts.total}</strong><em>Applications received</em></article>
            <article><span className="acm-stat-icon"><Clock3 size={19}/></span><small>Awaiting review</small><strong>{counts.pending}</strong><em>Require officer attention</em></article>
            <article><span className="acm-stat-icon"><BadgeCheck size={19}/></span><small>Approved landlords</small><strong>{counts.approved}</strong><em>Verified profiles</em></article>
            <article><span className="acm-stat-icon"><FileCheck2 size={19}/></span><small>Needs changes / rejected</small><strong>{counts.needs_changes + counts.rejected}</strong><em>Review outcomes</em></article>
          </div>
          <div className="acm-overview-grid">
            <section className="acm-panel acm-quick-panel"><div className="acm-panel-heading"><div><h2>Management areas</h2><p>Choose an area to continue.</p></div></div>
              <button className="acm-quick-link" onClick={()=>navigate('applications')}><span><ClipboardCheck size={18}/></span><strong>Landlord applications</strong><small className="acm-quick-count">{counts.pending} pending</small><ChevronRight size={17}/></button>
              <button className="acm-quick-link" onClick={()=>navigate('properties')}><span><House size={18}/></span><strong>Hostel approvals</strong><ChevronRight size={17}/></button>
              <button className="acm-quick-link" onClick={()=>navigate('complaints')}><span><MessageSquareWarning size={18}/></span><strong>Student complaints</strong><ChevronRight size={17}/></button>
            </section>
            <section className="acm-panel acm-principles"><div className="acm-panel-heading"><div><h2>Recent staff activity</h2><p>Latest accommodation review decisions.</p></div></div>
              {activity.length ? activity.slice(0,5).map(item=><div key={item.id}><Activity size={17}/><span><strong>{(item.action||'update').replaceAll('_',' ')} · {item.details?.landlord_name || 'Landlord application'}</strong><small>{item.staff_email} · {dateLabel(item.created_at)}</small></span></div>) : <div><Activity size={17}/><span><strong>No activity recorded yet</strong><small>Officer review decisions will appear here.</small></span></div>}
            </section>
          </div>
        </>}
        {active==='directory' && <AccommodationDirectoryPage />}
        {active==='semesters' && <AccommodationSemestersPage />}
        {active==='applications' && <section className="acm-section-page">
          <div className="acm-page-heading"><div><span className="acm-kicker">LANDLORD VERIFICATION</span><h1>Landlord applications</h1><p>Review submitted identity and property ownership evidence. Document links are private and expire after five minutes.</p></div><button className="acm-refresh" onClick={loadData} disabled={loadingData}><RefreshCw size={15} className={loadingData?'acm-spin':''}/> Refresh</button></div>
          <div className="acm-list-toolbar"><label className="acm-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search name, email, phone or ID number"/></label><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All applications</option><option value="pending_review">Pending review</option><option value="approved">Approved</option><option value="needs_changes">Changes requested</option><option value="rejected">Rejected</option></select></div>
          <div className="acm-table-wrap"><table className="acm-app-table"><thead><tr><th>LANDLORD</th><th>CONTACT</th><th>SUBMITTED</th><th>STATUS</th><th></th></tr></thead><tbody>
            {filtered.map(item=><tr key={item.id}><td><strong>{item.full_name}</strong><small>{item.email}</small></td><td>{item.phone}<small>{item.whatsapp ? 'WhatsApp: '+item.whatsapp : 'No separate WhatsApp'}</small></td><td>{dateLabel(item.submitted_at)}</td><td><span className={'acm-status acm-status-'+item.status}>{statusLabels[item.status]||item.status}</span></td><td><button className="acm-review-open" onClick={()=>openReview(item)}>Review <ChevronRight size={14}/></button></td></tr>)}
            {!filtered.length && <tr><td colSpan="5" className="acm-table-empty">{loadingData?'Loading applications…':'No applications match this search.'}</td></tr>}
          </tbody></table></div>
          <small className="acm-list-foot">Showing {filtered.length} of {applications.length} most recent applications.</small>
        </section>}
        {active==='profile' && <section className="acm-section-page acm-profile-page">
          <div className="acm-page-heading"><div><span className="acm-kicker">ACCOUNT SETTINGS</span><h1>Profile & security</h1><p>Manage your staff account details and sign-in credentials.</p></div></div>
          <section className="acm-panel acm-profile-card">
            <div className="acm-profile-avatar"><UserRound size={25}/></div>
            <div className="acm-profile-identity"><span className="acm-kicker">ACCOMMODATION STAFF</span><h2>Accommodation Manager</h2><p>{user.email}</p></div>
            <span className="acm-profile-verified"><ShieldCheck size={14}/> Verified account</span>
            <div className="acm-profile-meta"><div><small>Account email</small><strong>{user.email}</strong></div><div><small>Access role</small><strong>Accommodation Manager</strong></div><div><small>Email verification</small><strong>{(user.emailVerified || hasVerifiedGoogleIdentity(user)) ? 'Verified via Google' : 'Not verified'}</strong></div><div><small>Sign-in methods</small><strong>{signInMethods.join(' · ') || 'Not available'}</strong></div></div>
          </section>
          <section className="acm-panel acm-security-card">
            <div className="acm-panel-heading"><div><h2><KeyRound size={18}/> {hasPasswordProvider ? 'Change password' : 'Set an account password'}</h2><p>{hasPasswordProvider ? 'Confirm your current password before choosing a new one.' : 'Your account currently uses Google. Verify with Google once to add email/password sign-in as a backup.'}</p></div></div>
            <form className="acm-manager-password-form" onSubmit={savePassword}>
              {hasPasswordProvider && <label>Current password<input type="password" value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)} autoComplete="current-password" required/></label>}
              <label>New password<input type="password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} minLength="8" autoComplete="new-password" placeholder="At least 8 characters" required/></label>
              <label>Confirm new password<input type="password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} minLength="8" autoComplete="new-password" required/></label>
              {passwordNotice && <p className="acm-password-success" role="status">{passwordNotice}</p>}
              {passwordError && <p className="acm-password-error" role="alert">{passwordError}</p>}
              <div className="acm-password-actions"><button type="submit" className="acm-submit-review" disabled={passwordBusy}>{passwordBusy ? 'Saving password…' : hasPasswordProvider ? 'Update password' : 'Set password'}</button>
                {hasPasswordProvider && <button type="button" className="acm-reset-password" onClick={sendResetLink} disabled={resetBusy}><Mail size={15}/>{resetBusy ? 'Sending link…' : 'Email me a reset link'}</button>}
              </div>
            </form>
          </section>
          <div className="acm-security-footnote"><ShieldCheck size={16}/><span>Password changes are handled directly by Firebase Authentication. Chuka House Connect never stores or displays your password.</span></div>
        </section>}
        {active==='activity' && <section className="acm-section-page"><div className="acm-page-heading"><div><span className="acm-kicker">AUDIT TRAIL</span><h1>Activity history</h1><p>Review decisions and changes made by accommodation staff.</p></div><button className="acm-refresh" onClick={loadData} disabled={loadingData}><RefreshCw size={15}/> Refresh</button></div><div className="acm-activity-list">{activity.map(item=><article key={item.id}><span><Activity size={17}/></span><div><strong>{(item.action||'update').replaceAll('_',' ')} · {item.details?.landlord_name || item.entity_type}</strong><p>{item.staff_email} · {dateLabel(item.created_at)}</p>{item.details?.note && <small>{item.details.note}</small>}</div></article>)}{!activity.length && <div className="acm-empty-state"><span><Activity size={25}/></span><h2>No activity records yet</h2><p>Review decisions will be recorded here automatically.</p></div>}</div></section>}
        {active==='properties' && <section className="acm-section-page"><div className="acm-page-heading"><div><span className="acm-kicker">MANAGEMENT WORKSPACE</span><h1>{sectionCopy.properties.title}</h1><p>{sectionCopy.properties.subtitle}</p></div><span className="acm-section-pill"><ShieldCheck size={14}/> Staff only</span></div><div className="acm-empty-state"><span><House size={25}/></span><h2>Hostel listings are published automatically</h2><p>Landlords can publish listings and rooms for free. Use the directory to find a hostel or landlord record when a student report needs investigation.</p></div></section>}
        {active==='complaints' && <section className="acm-section-page"><div className="acm-page-heading"><div><span className="acm-kicker">STUDENT SUPPORT DESK</span><h1>{sectionCopy.complaints.title}</h1><p>{sectionCopy.complaints.subtitle}</p></div><button className="acm-refresh" onClick={loadData} disabled={loadingData}><RefreshCw size={15} className={loadingData?'acm-spin':''}/> Refresh reports</button></div>
          <section className="acm-panel" style={{marginBottom:24}}>
            <div className="acm-panel-heading"><div><h2><Heart size={18}/> Chuka Dates safety reports</h2><p>Private reports submitted by Chuka Dates members. Reviewed in this staff-only workspace.</p></div><span className="acm-status acm-status-open">{chukaDateReports.filter(r=>r.status==="open").length} open</span></div>
            <div className="acm-support-report-list">{chukaDateReports.map(report=><article className="acm-support-report" key={report.id}>
              <div className="acm-support-report-top"><span>Dating safety report</span><b className={"acm-status acm-status-"+report.status}>{String(report.status||"open").replaceAll("_"," ")}</b></div>
              <h2>Reported member: {report.reported_profile?.display_name||report.reported_id}</h2><p><strong>Reason:</strong> {report.reason}</p>
              <div className="acm-support-report-meta"><span>Reporter ID: {report.reporter_id}</span><span>Reported ID: {report.reported_id}</span><span>{dateLabel(report.created_at)}</span></div>
              {report.reviewer_notes&&<div className="acm-support-response"><strong>Moderation notes</strong><p>{report.reviewer_notes}</p></div>}
              <div className="acm-support-report-actions">
                <button type="button" disabled={savingSupportReport==="dates-"+report.id} onClick={()=>updateChukaDateReport(report,"reviewing",report.reviewer_notes||"",false)}>Mark reviewing</button>
                <button type="button" disabled={savingSupportReport==="dates-"+report.id} onClick={()=>updateChukaDateReport(report,"resolved",report.reviewer_notes||"",false)}>Resolve</button>
                <button type="button" disabled={savingSupportReport==="dates-"+report.id} onClick={()=>updateChukaDateReport(report,"dismissed",report.reviewer_notes||"",false)}>Dismiss</button>
                {report.reported_profile?.is_active!==false&&<button type="button" disabled={savingSupportReport==="dates-"+report.id} onClick={()=>{const notes=window.prompt("Moderation note (required):",report.reviewer_notes||"");if(notes?.trim())updateChukaDateReport(report,"reviewing",notes,true)}}>Suspend dating profile</button>}
              </div>
            </article>)}{!chukaDateReports.length&&<div className="acm-empty-state"><span><Heart size={25}/></span><h2>No Chuka Dates reports</h2><p>Reports submitted from Chuka Dates will appear here.</p></div>}</div>
          </section>
          <div className="acm-support-report-list">{supportReports.map(report=><article className="acm-support-report" key={report.id}>
            <div className="acm-support-report-top"><span>{String(report.category||'other').replaceAll('_',' ')}</span><b className={'acm-status acm-status-'+report.status}>{String(report.status||'open').replaceAll('_',' ')}</b></div>
            <h2>{report.title}</h2><p>{report.description}</p>
            <div className="acm-support-report-meta"><span>{report.reporter_email||report.reporter_id}</span><span>{report.landlord_hostels?.name||'No specific hostel selected'}</span><span>{dateLabel(report.created_at)}</span></div>
            {report.staff_response&&<div className="acm-support-response"><strong>Previous support response</strong><p>{report.staff_response}</p></div>}
            <div className="acm-support-report-actions"><button type="button" disabled={savingSupportReport===report.id||report.status==='in_progress'} onClick={()=>updateSupportReport(report,'in_progress')}>{savingSupportReport===report.id?'Saving…':'Mark in progress'}</button><button type="button" disabled={savingSupportReport===report.id||report.status==='resolved'} onClick={()=>updateSupportReport(report,'resolved')}>Mark resolved</button></div>
          </article>)}{!supportReports.length&&<div className="acm-empty-state"><span><MessageSquareWarning size={25}/></span><h2>No student reports yet</h2><p>Reports submitted from Find Hostel will appear here for the accommodation support team.</p></div>}</div>
        </section>}
        <footer className="acm-footer">Chuka House Connect <span>·</span> Accommodation management <span>·</span> Staff access only</footer>
      </div>
    </main>
    {selected && <div className="acm-modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setSelected(null)}}><section className="acm-review-modal" role="dialog" aria-modal="true" aria-labelledby="acm-review-title"><header><div><span className="acm-kicker">APPLICATION REVIEW</span><h2 id="acm-review-title">{selected.full_name}</h2><p>{selected.email}</p></div><button onClick={()=>setSelected(null)} aria-label="Close review"><X size={19}/></button></header>
      <div className="acm-review-details"><div><small>NATIONAL ID NUMBER</small><strong>{selected.id_number}</strong></div><div><small>PHONE</small><strong>{selected.phone}</strong></div><div><small>WHATSAPP</small><strong>{selected.whatsapp||'Not provided'}</strong></div><div><small>SUBMITTED</small><strong>{dateLabel(selected.submitted_at)}</strong></div></div>
      <div className="acm-document-grid"><a href={selected.id_front_url||undefined} target="_blank" rel="noreferrer" className={!selected.id_front_url?'disabled':''}><span><FileCheck2 size={20}/></span><strong>National ID — front</strong><small>{selected.id_front_url?'Open private document':'Document unavailable'}</small><ExternalLink size={15}/></a><a href={selected.ownership_proof_url||undefined} target="_blank" rel="noreferrer" className={!selected.ownership_proof_url?'disabled':''}><span><FileCheck2 size={20}/></span><strong>Proof of ownership</strong><small>{selected.ownership_proof_url?'Open private document':'Document unavailable'}</small><ExternalLink size={15}/></a></div>
      {selected.review_note && <div className="acm-previous-note"><strong>Previous review note</strong><p>{selected.review_note}</p></div>}
      <form className="acm-review-form" onSubmit={submitReview}><label>Review decision<select value={reviewStatus} onChange={e=>setReviewStatus(e.target.value)}><option value="approved">Approve landlord</option><option value="needs_changes">Request changes</option><option value="rejected">Reject application</option></select></label><label>Review note {reviewStatus==='approved'?'(optional)':'(required)'}<textarea value={reviewNote} onChange={e=>setReviewNote(e.target.value)} rows="3" placeholder="Explain the decision or what the landlord needs to correct…"/></label><div><button type="button" className="acm-cancel-review" onClick={()=>setSelected(null)}>Cancel</button><button type="submit" className="acm-submit-review" disabled={savingReview}>{savingReview?'Saving…':'Save decision'}</button></div></form>
    </section></div>}
  </div>
}
