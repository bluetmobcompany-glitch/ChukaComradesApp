import { useEffect, useState } from 'react'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import { auth, firebaseReady } from '../lib/firebase.js'
import { Activity, AlertCircle, BadgeCheck, Building2, ChevronRight, ClipboardCheck, FileCheck2, House, LayoutDashboard, LogOut, Menu, MessageSquareWarning, ShieldCheck, Users, X } from 'lucide-react'

const OFFICER_EMAIL = 'naobst88@gmail.com'
const BASE = import.meta.env.BASE_URL

const sections = [
  { id:'overview', label:'Overview', Icon:LayoutDashboard },
  { id:'applications', label:'Landlord applications', Icon:ClipboardCheck, count:'—' },
  { id:'properties', label:'Hostel approvals', Icon:House, count:'—' },
  { id:'complaints', label:'Student complaints', Icon:MessageSquareWarning, count:'—' },
  { id:'activity', label:'Activity history', Icon:Activity }
]

const sectionCopy = {
  applications: { title:'Landlord applications', subtitle:'Review identity and property ownership submissions before a landlord can publish listings.', empty:'No landlord applications are connected yet.' },
  properties: { title:'Hostel approvals', subtitle:'Review hostel details, room information, location and supporting evidence before listings go live.', empty:'No hostel submissions are connected yet.' },
  complaints: { title:'Student complaints', subtitle:'Track accommodation reports and follow up on issues raised by students.', empty:'No student complaints are connected yet.' },
  activity: { title:'Activity history', subtitle:'A record of staff decisions and important changes made in the accommodation portal.', empty:'No staff activity records are available yet.' }
}

export default function AccommodationManagerPage() {
  const [user, setUser] = useState(auth?.currentUser ?? null)
  const [checking, setChecking] = useState(true)
  const [active, setActive] = useState('overview')
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    if (!auth) { setChecking(false); return }
    return onAuthStateChanged(auth, current => {
      if (!current || current.email?.toLowerCase() !== OFFICER_EMAIL) {
        setUser(null)
        setChecking(false)
        window.location.hash = '#/accommodation-manager/login'
        return
      }
      setUser(current)
      setChecking(false)
    })
  }, [])

  async function logout() {
    if (auth) await signOut(auth)
    window.location.hash = '#/accommodation-manager/login'
  }

  function navigate(id) { setActive(id); setMobileOpen(false) }

  if (!firebaseReady || checking) return <div className="acm-loading"><div><ShieldCheck size={25}/><strong>{!firebaseReady ? 'Staff access unavailable' : 'Checking staff access…'}</strong><small>{!firebaseReady ? 'Authentication is not configured.' : 'Verifying your account.'}</small></div></div>
  if (!user) return null

  const activeSection = sections.find(item => item.id === active)
  const page = sectionCopy[active]

  return <div className="acm-dashboard">
    {mobileOpen && <button className="acm-backdrop" aria-label="Close navigation" onClick={()=>setMobileOpen(false)}/>}
    <aside className={mobileOpen ? 'acm-sidebar is-open' : 'acm-sidebar'}>
      <a className="acm-brand" href="#/accommodation-manager"><img src={BASE + 'hostel-logo.png'} alt=""/><span><strong>CHUKA HOUSE CONNECT</strong><small>STAFF PORTAL</small></span></a>
      <div className="acm-workspace"><span className="acm-workspace-mark"><Building2 size={17}/></span><span><strong>Accommodation</strong><small>Chuka University · Main campus</small></span></div>
      <div className="acm-nav-label">WORKSPACE</div>
      <nav className="acm-nav" aria-label="Accommodation management">
        {sections.map(({id,label,Icon,count})=><button key={id} className={active===id?'active':''} onClick={()=>navigate(id)}><Icon size={18}/><span>{label}</span>{count && <small>{count}</small>}</button>)}
      </nav>
      <div className="acm-sidebar-note"><ShieldCheck size={17}/><span><strong>Staff-only workspace</strong><small>Access is limited to authorised accommodation staff.</small></span></div>
      <div className="acm-sidebar-bottom"><span className="acm-staff-avatar">AM</span><span><strong>Accommodation Manager</strong><small>{user.email}</small></span><button onClick={logout} title="Sign out" aria-label="Sign out"><LogOut size={17}/></button></div>
    </aside>
    <main className="acm-main">
      <header className="acm-topbar"><button className="acm-menu-button" onClick={()=>setMobileOpen(true)} aria-label="Open navigation"><Menu size={20}/></button><div><span>CHUKA HOUSE CONNECT</span><ChevronRight size={13}/><strong>{activeSection.label}</strong></div><button className="acm-top-signout" onClick={logout}><LogOut size={15}/> Sign out</button></header>
      <div className="acm-content">
        {active==='overview' ? <>
          <div className="acm-page-heading"><div><span className="acm-kicker">ACCOMMODATION OPERATIONS</span><h1>Good day, Manager</h1><p>Manage landlord verification, hostel approvals and student accommodation reports.</p></div><div className="acm-date-chip"><ShieldCheck size={15}/> Staff workspace</div></div>
          <div className="acm-not-connected"><AlertCircle size={18}/><span><strong>Dashboard interface is ready</strong><small>Live application records and document review will appear here once the secure staff data service is connected. No private landlord documents are exposed in this dashboard yet.</small></span></div>
          <div className="acm-stat-grid">
            <article><span className="acm-stat-icon"><Users size={19}/></span><small>Landlord applications</small><strong>—</strong><em>Awaiting secure data connection</em></article>
            <article><span className="acm-stat-icon"><FileCheck2 size={19}/></span><small>Pending hostel approvals</small><strong>—</strong><em>Awaiting secure data connection</em></article>
            <article><span className="acm-stat-icon"><MessageSquareWarning size={19}/></span><small>Open complaints</small><strong>—</strong><em>Awaiting secure data connection</em></article>
            <article><span className="acm-stat-icon"><BadgeCheck size={19}/></span><small>Verified landlords</small><strong>—</strong><em>Awaiting secure data connection</em></article>
          </div>
          <div className="acm-overview-grid">
            <section className="acm-panel acm-quick-panel"><div className="acm-panel-heading"><div><h2>Management areas</h2><p>Choose an area to continue.</p></div></div>
              {sections.slice(1).map(({id,label,Icon})=><button className="acm-quick-link" key={id} onClick={()=>navigate(id)}><span><Icon size={18}/></span><strong>{label}</strong><ChevronRight size={17}/></button>)}
            </section>
            <section className="acm-panel acm-principles"><div className="acm-panel-heading"><div><h2>Review principles</h2><p>Keep every decision accountable.</p></div></div>
              <div><ShieldCheck size={18}/><span><strong>Verify before approval</strong><small>Check submitted identity and property evidence through authorised review access.</small></span></div>
              <div><FileCheck2 size={18}/><span><strong>Record every decision</strong><small>Approvals, rejections and requests for changes should be traceable.</small></span></div>
              <div><Users size={18}/><span><strong>Protect student trust</strong><small>Only verified accommodation should be presented as approved.</small></span></div>
            </section>
          </div>
        </> : <section className="acm-section-page">
          <div className="acm-page-heading"><div><span className="acm-kicker">MANAGEMENT WORKSPACE</span><h1>{page.title}</h1><p>{page.subtitle}</p></div><span className="acm-section-pill"><ShieldCheck size={14}/> Staff only</span></div>
          <div className="acm-empty-state"><span><ClipboardCheck size={25}/></span><h2>{page.empty}</h2><p>The secure staff data service and review actions have not been connected yet. This section will populate from approved records when that integration is in place.</p></div>
        </section>}
        <footer className="acm-footer">Chuka House Connect <span>·</span> Accommodation management <span>·</span> Staff access only</footer>
      </div>
    </main>
  </div>
}
