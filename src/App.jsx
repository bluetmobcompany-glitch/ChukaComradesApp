import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, UserRound, Download, Eye, EyeOff, GraduationCap, LogOut, Menu, X, ShoppingBag, House, BedDouble, BookOpen, MapPinned, MessageCircle, Video, Trophy, Settings, KeyRound, CalendarDays, UsersRound, ExternalLink, LibraryBig } from 'lucide-react'
import LegalPages from './pages/LegalPages.jsx'
import LandlordWelcomePage from './pages/LandlordWelcomePage.jsx'
import LandlordAuthPage from './pages/LandlordAuthPage.jsx'
import LandlordSetupPage from './pages/LandlordSetupPage.jsx'
import LandlordDashboardPage from './pages/LandlordDashboardPage.jsx'
import AccommodationManagerPage from './pages/AccommodationManagerPage.jsx'
import AccommodationManagerLoginPage from './pages/AccommodationManagerLoginPage.jsx'
import StudentRoomLinkPage from './pages/StudentRoomLinkPage.jsx'
import StudentHostelAccessGate from './pages/StudentHostelAccessGate.jsx'
import Soko from './pages/Soko.tsx'
import ClubsPage from './pages/ClubsPage.jsx'
import EventsPage from './pages/EventsPage.jsx'
import EventsOrganizerPage from './pages/EventsOrganizerPage.jsx'
import MyEventTicketsPage from './pages/MyEventTicketsPage.jsx'
import EventsOrganizerCheckinPage from './pages/EventsOrganizerCheckinPage.jsx'
import EventsOrganizerReportsPage from './pages/EventsOrganizerReportsPage.jsx'
import MyClassPage from './pages/MyClassPage.jsx'
import ChukaVibePage from './pages/ChukaVibePage.jsx'
import AcademicLibraryAdminPage from './pages/AcademicLibraryAdminPage.jsx'
import CPLChairmanDashboard from './pages/CPLChairmanDashboard.jsx'
import CPLPublicPage from './pages/CPLPublicPage.jsx'
import CPLAccountPage from './pages/CPLAccountPage.jsx'
import CPLPlayerRegistrationPage, { CPLCoachPlayerPaymentsPage } from './pages/CPLPlayerRegistrationPage.jsx'
import { CPLInvitationPage } from './pages/CPLLeagueSettings.jsx'
import { CPLChairmanTransferPage } from './pages/CPLLeagueOperations.jsx'
import ChukaCityPage from './pages/ChukaCityPage.jsx'
import Welcome2027Page from './pages/Welcome2027Page.jsx'
import StudentUpdatesPage from './pages/StudentUpdatesPage.jsx'
import { supabase, supabaseReady } from './lib/supabase.js'
import { getPythonApiHealth } from './lib/pythonApi.js'
import { auth, firebaseReady } from './lib/firebase.js'
import {
  EmailAuthProvider, GoogleAuthProvider, createUserWithEmailAndPassword, getRedirectResult, onAuthStateChanged, sendPasswordResetEmail,
  reauthenticateWithCredential, sendEmailVerification, signInWithEmailAndPassword,
  signInWithPopup, signInWithRedirect, signOut as firebaseSignOut, updatePassword
} from 'firebase/auth'
import { CHUKA_FACULTIES, CHUKA_PROGRAMMES } from './lib/chukaProgrammes.ts'

const BASE = import.meta.env.BASE_URL
const CITY_IMAGE = 'https://raw.githubusercontent.com/bluetmobcompany-glitch/Chuka-Comrades-App/main/public/chuka-city.jpeg'
const emptyStudent = { full_name:'', registration_number:'', faculty:'', course:'', year_of_study:'', semester:'', phone:'', whatsapp:'', is_class_rep:false }

function App() {
  const [legalRoute, setLegalRoute] = useState(() => window.location.hash && window.location.hash !== '#home' ? window.location.hash : (new URLSearchParams(window.location.search).get('room_payment') === '1' ? '#/landlord-dashboard' : new URLSearchParams(window.location.search).get('hostel_subscription') === '1' ? '#/hostel' : '#/my-class'))
  const [accountRole, setAccountRole] = useState('Student')
  const [authMode, setAuthMode] = useState('signup')
  const [authOpen, setAuthOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [authNotice, setAuthNotice] = useState('')
  const [authError, setAuthError] = useState('')
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [student, setStudent] = useState(emptyStudent)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileRetry, setProfileRetry] = useState(0)
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const sidebarToggleRef = useRef(null)
  const closeSidebar = () => {
    sidebarToggleRef.current?.focus()
    setSidebarOpen(false)
  }

  useEffect(() => {
    if (!sidebarOpen) return
    const handleEscape = event => {
      if (event.key === 'Escape') closeSidebar()
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [sidebarOpen])
  const [hostelMenuOpen, setHostelMenuOpen] = useState(false)
  const [cplMenuOpen, setCplMenuOpen] = useState(() => window.location.hash.startsWith('#/cpl'))
  const [classMenuOpen, setClassMenuOpen] = useState(() => window.location.hash.startsWith('#/my-class'))
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [currentAccountPassword, setCurrentAccountPassword] = useState('')
  const [newAccountPassword, setNewAccountPassword] = useState('')
  const [confirmAccountPassword, setConfirmAccountPassword] = useState('')
  const [passwordChangeNotice, setPasswordChangeNotice] = useState('')
  const [passwordChangeError, setPasswordChangeError] = useState('')
  const [passwordChanging, setPasswordChanging] = useState(false)
  const [editingProfile, setEditingProfile] = useState(false)
  const [installed, setInstalled] = useState(false)
  const [pythonApiStatus, setPythonApiStatus] = useState('checking')
  const [appUserCount, setAppUserCount] = useState(null)

  useEffect(() => {
    let active = true
    if (!supabaseReady || !supabase) return () => { active = false }
    supabase.rpc('get_public_app_user_count')
      .then(({ data, error }) => {
        if (active && !error && Number.isFinite(Number(data))) setAppUserCount(Number(data))
      })
      .catch(() => {})
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    getPythonApiHealth()
      .then(() => { if (active) setPythonApiStatus('online') })
      .catch(() => { if (active) setPythonApiStatus('offline') })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const syncRoute = () => {
      const route = window.location.hash
      // The legacy homepage is retired for everyone. My Class is the app entry;
      // signed-out visitors can authenticate directly from its welcome panel.
      if (!route || route === '#home') {
        window.location.hash = '#/my-class'
        setLegalRoute('#/my-class')
        setClassMenuOpen(true)
        return
      }
      setLegalRoute(route)
    }
    syncRoute()
    window.addEventListener('hashchange', syncRoute)
    return () => window.removeEventListener('hashchange', syncRoute)
  }, [])

  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, async firebaseUser => {
      if (!firebaseUser) {
        setUser(null)
        setProfile(null)
        setStudent(emptyStudent)
        return
      }
      // Keep a minimal profile row for every authenticated email, even before
      // the student completes the optional academic profile setup. This makes
      // the public counter reflect registered email addresses, not only students.
      if (supabaseReady && supabase && firebaseUser.email) {
        try {
          const { error } = await supabase.from('profiles').upsert(
            { id: firebaseUser.uid, email: firebaseUser.email },
            { onConflict: 'id' }
          )
          if (error) console.warn('Could not sync the registered email:', error.message)
        } catch (error) {
          console.warn('Could not sync the registered email:', error)
        }
      }
      setUser(firebaseUser)
    })
  }, [])

  // Complete the Google redirect flow and restore the student's intended app route.
  useEffect(() => {
    if (!auth) return
    let active = true
    getRedirectResult(auth).then(result => {
      if (!active || !result?.user) return
      window.location.hash = '#/my-class'
      setLegalRoute('#/my-class')
      setClassMenuOpen(true)
      setAuthOpen(false)
      setAuthError('')
      setAuthNotice('')
    }).catch(error => {
      if (active) setAuthError(error?.message || 'Google sign-in could not be completed.')
    })
    return () => { active = false }
  }, [])

  // Verify room-listing payments after Paystack redirects back to the app.
  // The Edge Function verifies the transaction with Paystack before publishing.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const reference = params.get('reference') || params.get('trxref')
    if (params.get('room_payment') !== '1' || !reference || !user || !supabaseReady || !supabase) return
    let active = true
    const verifyRoomListingPayment = async () => {
      try {
        const { data, error } = await supabase.functions.invoke('hostel-room-payment', {
          body: { action: 'verify', reference }
        })
        if (error) throw error
        if (!data?.success) throw new Error(data?.error || 'Paystack has not confirmed this room listing yet.')
        if (!active) return
        window.history.replaceState({}, document.title, `${window.location.pathname}#/landlord-dashboard`)
        setLegalRoute('#/landlord-dashboard')
        window.alert('Payment confirmed. Your room listing is now published.')
      } catch (paymentError) {
        if (!active) return
        setLegalRoute('#/landlord-dashboard')
        window.alert(`We could not finish publishing this room yet. Do not pay again. Your payment will be checked again when you continue the room listing payment. Details: ${paymentError?.message || 'Please try again.'}`)
      }
    }
    verifyRoomListingPayment()
    return () => { active = false }
  }, [user])

  useEffect(() => {
    if (!user) {
      setProfile(null)
      setProfileLoading(false)
      setProfileError('')
      setStudent(emptyStudent)
      return
    }
    if (!supabaseReady || !supabase) {
      setProfile(null)
      setProfileLoading(false)
      setProfileError('Student records are temporarily unavailable because the academic database is not configured. Please contact support; your account is safe.')
      return
    }
    let active = true
    setProfileLoading(true)
    setProfileError('')
    // Firebase UID is the primary key in public.profiles.
    supabase.from('profiles').select('*').eq('id', user.uid).maybeSingle()
      .then(({ data, error }) => {
        if (!active) return
        if (error) throw error
        const studentProfile = data ? {
          ...data,
          full_name: data.display_name ?? '',
          faculty: data.class_faculty ?? '',
          course: data.class_course ?? '',
          year_of_study: data.class_year ?? '',
          semester: data.class_semester ?? '',
          is_class_rep: Boolean(data.class_rep_requested || data.class_rep_verified)
        } : null
        setProfile(studentProfile)
        if (studentProfile) setStudent({
          full_name:studentProfile.full_name, registration_number:studentProfile.registration_number ?? '',
          faculty:studentProfile.faculty, course:studentProfile.course, year_of_study:String(studentProfile.year_of_study ?? ''),
          semester:String(studentProfile.semester ?? ''), phone:studentProfile.phone ?? '', whatsapp:studentProfile.whatsapp ?? '',
          is_class_rep:Boolean(data.class_rep_requested || data.class_rep_verified)
        })
        else setStudent(current => ({ ...current, full_name:user.displayName ?? '' }))
      })
      .catch(error => {
        if (active) {
          setProfile(null)
          setProfileError(error?.message || 'We could not load your student record. Check your connection and try again.')
        }
      })
      .finally(() => { if (active) setProfileLoading(false) })
    return () => { active = false }
  }, [user, profileRetry])

  const courses = useMemo(() => (CHUKA_PROGRAMMES[student.faculty] ?? []).flatMap(group =>
    group.courses.map(course => ({ course, level:group.label }))
  ), [student.faculty])

  // Keep navigation helpers and Hooks above route-specific early returns.
  // Every render of App must execute the same Hooks in the same order.
  const navigateToMyClass = () => {
    window.location.hash = '#/my-class'
    setLegalRoute('#/my-class')
    setClassMenuOpen(true)
  }

  useEffect(() => {
    // Returning students who open the app root should land in their academic home.
    if (!window.location.hash || window.location.hash === '#home') {
      navigateToMyClass()
    }
  }, [user])

  if (legalRoute === '#/welcome-2027') return <Welcome2027Page />
  if (legalRoute === '#/student-updates') return <StudentUpdatesPage />
  if (legalRoute === '#/admin/academic-library') return <AcademicLibraryAdminPage user={user} />
  if (legalRoute.startsWith('#/cpl/invite/')) return <CPLInvitationPage user={user} />
  if (legalRoute === '#/cpl/public') return <CPLPublicPage />
  if (legalRoute === '#/cpl/account') return <CPLAccountPage />
  if (legalRoute === '#/cpl/player') return <CPLPlayerRegistrationPage />
  if (legalRoute === '#/cpl/coach/players') return <CPLCoachPlayerPaymentsPage />
  if (legalRoute.startsWith('#/cpl/transfer/')) return <CPLChairmanTransferPage user={user} />
  if (legalRoute === '#/cpl') return <CPLChairmanDashboard user={user} />
  if (legalRoute === '#/landlord' || legalRoute === '#landlord-benefits' || legalRoute === '#landlord-process') return <LandlordWelcomePage />
  if (legalRoute === '#/landlord-auth/signup') return <LandlordAuthPage initialMode="signup" />
  if (legalRoute === '#/landlord-auth/login') return <LandlordAuthPage initialMode="signin" />
  if (legalRoute === '#/landlord-setup') return <LandlordSetupPage />
  if (legalRoute === '#/landlord-dashboard') return <LandlordDashboardPage />
  if (legalRoute === '#/accommodation-manager/login') return <AccommodationManagerLoginPage />
  if (legalRoute === '#/accommodation-manager') return <AccommodationManagerPage />
  if (legalRoute === '#/hostel') return <StudentHostelAccessGate view="find" student={profile} user={user} />
  if (legalRoute === '#/my-room') return <StudentHostelAccessGate view="my" student={profile} user={user} />
  if (legalRoute.startsWith('#/soko')) return <Soko user={user} />
  if (legalRoute === '#/chuka-city') return <ChukaCityPage user={user} profile={profile} />
  if (legalRoute.startsWith('#/clubs')) return <ClubsPage user={user} student={profile} />
  if (legalRoute.startsWith('#/events/reports')) return <EventsOrganizerReportsPage user={user} />
  if (legalRoute.startsWith('#/events/checkin')) return <EventsOrganizerCheckinPage user={user} />
  if (legalRoute === '#/events/manage') return <EventsOrganizerPage user={user} />
  if (legalRoute === '#/events/tickets') return <MyEventTicketsPage user={user} />
  if (legalRoute.startsWith('#/events')) return <EventsPage user={user} />

  if (legalRoute === '#/privacy' || legalRoute === '#/terms' || legalRoute === '#/about') {
    const page = legalRoute === '#/privacy' ? 'privacy' : legalRoute === '#/about' ? 'about' : 'terms'
    return <LegalPages page={page} />
  }

  const updateStudent = (field, value) => setStudent(current => ({ ...current, [field]:value }))
  const chooseFaculty = value => setStudent(current => ({ ...current, faculty:value, course:'' }))

  async function handleAuth(event) {
    event.preventDefault()
    if (accountRole !== 'Student') { setAuthError('This build is setting up student accounts first. Select Student to continue.'); return }
    if (!firebaseReady || !auth) { setAuthError('Firebase Authentication is not configured. Check the VITE_FIREBASE GitHub secrets.'); return }
    if (authMode === 'signup' && password !== confirmPassword) { setAuthError('Your passwords do not match.'); return }
    setBusy(true); setAuthError(''); setAuthNotice('')
    try {
      if (authMode === 'signup') {
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password)
        let verificationSent = false
        try {
          await sendEmailVerification(credential.user)
          verificationSent = true
        } catch (verificationError) {
          // A mail-delivery failure must not strand a successfully-created account.
          console.warn('Email verification could not be sent:', verificationError)
        }
        setPassword(''); setConfirmPassword(''); setAuthOpen(false)
        setAuthNotice(verificationSent
          ? 'Your account has been created. Check your email for a verification link, then complete your student setup.'
          : 'Your account has been created. You can continue with student setup; request an email verification link later from account support.')
        navigateToMyClass()
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password)
        setPassword(''); setConfirmPassword(''); setAuthOpen(false)
        navigateToMyClass()
      }
    } catch (error) {
      setAuthError(error?.message || 'Could not complete authentication. Please try again.')
    } finally { setBusy(false) }
  }

  async function handleGoogle() {
    if (accountRole !== 'Student') { setAuthError('This build is setting up student accounts first. Select Student to continue.'); return }
    if (!firebaseReady || !auth) { setAuthError('Firebase Authentication is not configured.'); return }
    setBusy(true); setAuthError(''); setAuthNotice('')
    try {
      // Complete Google authentication in the user-initiated popup. This avoids
      // relying on third-party redirect state being restored after returning from
      // Google's domain, which can fail when browser storage is partitioned.
      const credential = await signInWithPopup(auth, new GoogleAuthProvider())
      if (!credential?.user) throw new Error('Google sign-in did not return an authenticated account.')
      setAuthOpen(false)
      navigateToMyClass()
    } catch (error) {
      setAuthError(error?.message || 'Google sign-in could not be completed.')
    } finally { setBusy(false) }
  }

  async function handleForgotPassword() {
    if (!auth || !email.trim()) { setAuthError('Enter your email address first.'); return }
    setBusy(true); setAuthError(''); setAuthNotice('')
    try {
      await sendPasswordResetEmail(auth, email.trim())
      setAuthNotice('If an account exists for that email, a password reset link has been sent.')
    } catch (error) {
      setAuthError(error?.message || 'Could not send the password reset email.')
    } finally { setBusy(false) }
  }

  async function saveStudentSetup(event) {
    event.preventDefault()
    if (!supabaseReady || !supabase || !user) { setProfileError('Firebase or Supabase is not configured.'); return }
    if (!student.full_name.trim() || !student.registration_number.trim() || !student.faculty || !student.course || !student.year_of_study || !student.semester) {
      setProfileError('Complete your name, registration number, faculty, course, year of study and semester.')
      return
    }
    if (!supabaseReady || !supabase || !user) {
      setProfileError('Your account is signed in, but student setup is unavailable because the academic database is not connected. Please contact support.')
      return
    }
    setProfileSaving(true)
    setProfileError('')
    try {
      const values = {
        id:user.uid, email:user.email || '', display_name:student.full_name.trim(),
        registration_number:student.registration_number.trim().toUpperCase(),
        class_faculty:student.faculty, class_course:student.course,
        class_year:Number(student.year_of_study), class_semester:Number(student.semester),
        phone:student.phone.trim() || null, whatsapp:student.whatsapp.trim() || null,
        class_rep_requested:Boolean(student.is_class_rep)
      }
      const { data, error } = await supabase.from('profiles').upsert(values, { onConflict:'id' }).select().single()
      if (error) throw error
      setProfile({
        ...data,
        full_name:data.display_name ?? '',
        faculty:data.class_faculty ?? '',
        course:data.class_course ?? '',
        year_of_study:data.class_year ?? '',
        semester:data.class_semester ?? '',
        is_class_rep:Boolean(data.class_rep_requested || data.class_rep_verified)
      })
      setEditingProfile(false)
      setProfileMenuOpen(false)
      navigateToMyClass()
    } catch (error) {
      setProfileError(error?.message || 'We could not save your student details. Please try again.')
    } finally {
      setProfileSaving(false)
    }
  }

  async function signOut() {
    if (auth) await firebaseSignOut(auth)
    setAuthOpen(false); setAuthNotice('You have signed out.')
  }

  const appLinks = [
    { label:'My Class', href:'#/my-class', Icon:BookOpen, detail:'Your academic home' },
    { label:'Chuka Soko', href:'#/soko', Icon:ShoppingBag, detail:'Campus marketplace' },
    { label:'Hostel', href:'#/hostel', Icon:House, detail:'Student accommodation' },
    { label:'Chuka City', href:'#/chuka-city', Icon:MapPinned, detail:'Explore the city' },
    { label:'Chuka Vibe', href:'#/chat', Icon:Video, detail:'Videos, photos and campus stories' },
    { label:'Events', href:'#/events', Icon:CalendarDays, detail:'Campus happenings and meetups' },
    { label:'Clubs', href:'#/clubs', Icon:UsersRound, detail:'Student clubs and societies' },
    { label:'CPL', href:'#/cpl/public', Icon:Trophy, detail:'Campus league' }
  ]

  return (
    <div className={`landing${!user && legalRoute === '#/my-class' ? ' landing-auth-only' : ''}`} id="home">
      {sidebarOpen && <button className="lp-sidebar-backdrop" type="button" aria-label="Close navigation menu" onClick={closeSidebar}/>}
      <button ref={sidebarToggleRef} className="lp-sidebar-toggle" type="button" aria-label={sidebarOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={sidebarOpen} onClick={()=>setSidebarOpen(open=>!open)}>
        {sidebarOpen ? <X size={19}/> : <Menu size={19}/>}
      </button>
      <aside className={`lp-sidebar${sidebarOpen?' is-open':''}`} aria-label="Main navigation" inert={!sidebarOpen ? '' : undefined}>
        <div className="lp-sidebar-heading">
          <a className="lp-sidebar-brand" href="#/my-class" onClick={closeSidebar} aria-label="Chuka Comrades home">
            <img src={`${BASE}chukalogo.png`} alt="Chuka University logo"/>
            <span><strong>Chuka Comrades</strong><small>Your campus space</small></span>
          </a>
        </div>
        <div className="lp-sidebar-label">HOME</div>
        <nav className="lp-sidebar-links">
          <div className="lp-sidebar-class-group">
            <button className="lp-sidebar-class-trigger" type="button" aria-expanded={classMenuOpen} onClick={()=>setClassMenuOpen(open=>!open)}>
              <span className="lp-sidebar-icon"><BookOpen size={19}/></span>
              <span className="lp-sidebar-link-copy"><strong>My Class</strong><small>Your academic home</small></span>
              <ChevronDown className={'lp-sidebar-arrow'+(classMenuOpen?' is-expanded':'')} size={15}/>
            </button>
            {classMenuOpen && <div className="lp-sidebar-class-submenu">
              <a href="#/my-class" onClick={closeSidebar} aria-current={legalRoute === '#/my-class' ? 'page' : undefined}><GraduationCap size={15}/><span><strong>Home</strong><small>Timetable, units and updates</small></span></a>
              <a href="#/my-class/library" onClick={closeSidebar} aria-current={legalRoute === '#/my-class/library' ? 'page' : undefined}><BookOpen size={15}/><span><strong>My Class Library</strong><small>Your course materials</small></span></a>
              <a href="#/my-class/whole-library" onClick={closeSidebar} aria-current={legalRoute === '#/my-class/whole-library' ? 'page' : undefined}><LibraryBig size={15}/><span><strong>Whole School Library</strong><small>All courses and learning skills</small></span></a>
              <a href="https://portal.chuka.ac.ke/" target="_blank" rel="noopener noreferrer"><ExternalLink size={15}/><span><strong>Student Portal</strong><small>Official Chuka University portal</small></span></a>
            </div>}
          </div>
        </nav>
        <div className="lp-sidebar-label lp-sidebar-campus-label">CAMPUS</div>
        <nav className="lp-sidebar-links">
          {appLinks.slice(1).map(({label,href,Icon,detail})=>label==='Hostel' ? <div className="lp-sidebar-hostel-group" key={href}>
            <button className="lp-sidebar-hostel-trigger" type="button" aria-expanded={hostelMenuOpen} onClick={()=>setHostelMenuOpen(open=>!open)}>
              <span className="lp-sidebar-icon"><Icon size={19}/></span>
              <span className="lp-sidebar-link-copy"><strong>{label}</strong><small>{detail}</small></span>
              <ChevronDown className={'lp-sidebar-arrow'+(hostelMenuOpen?' is-expanded':'')} size={15}/>
            </button>
            {hostelMenuOpen && <div className="lp-sidebar-hostel-submenu">
              <div className="lp-sidebar-hostel-student">
                <span className="lp-sidebar-hostel-avatar"><UserRound size={16}/></span>
                <span><strong>{profile?.full_name || (profileLoading ? 'Loading student profile…' : 'Student profile')}</strong><small>{profile?.registration_number || (profileLoading ? 'Please wait' : 'Registration number not available')}</small></span>
              </div>
              <a href="#/hostel" onClick={closeSidebar}><House size={15}/><span><strong>Find Hostel</strong><small>Explore approved hostels and rooms</small></span></a>
              <a href="#/my-room" onClick={closeSidebar}><BedDouble size={15}/><span><strong>My Hostel</strong><small>Your room, requests and rent</small></span></a>
            </div>}
          </div> : label==='CPL' ? <div className="lp-sidebar-cpl-group" key={href}>
            <button className="lp-sidebar-cpl-trigger" type="button" aria-expanded={cplMenuOpen} onClick={()=>setCplMenuOpen(open=>!open)}>
              <span className="lp-sidebar-icon"><Icon size={19}/></span>
              <span className="lp-sidebar-link-copy"><strong>{label}</strong><small>{detail}</small></span>
              <ChevronDown className={'lp-sidebar-arrow'+(cplMenuOpen?' is-expanded':'')} size={15}/>
            </button>
            {cplMenuOpen && <div className="lp-sidebar-cpl-submenu">
              <a href="#/cpl/public" onClick={closeSidebar}>Public Page</a>
              <a href="#/cpl/account" onClick={closeSidebar}>My Account</a>
            </div>}
          </div> : <a key={href} href={href} onClick={closeSidebar}><span className="lp-sidebar-icon"><Icon size={19}/></span><span className="lp-sidebar-link-copy"><strong>{label}</strong><small>{detail}</small></span><ChevronDown className="lp-sidebar-arrow" size={15}/></a>)}
        </nav>
        <div className="lp-sidebar-settings">
          <div className="lp-sidebar-label">SYSTEM</div>
          <button className="lp-sidebar-settings-trigger" type="button" aria-expanded={settingsOpen} onClick={()=>{setSettingsOpen(open=>!open);setPasswordChangeNotice('');setPasswordChangeError('')}}>
            <span className="lp-sidebar-icon"><Settings size={19}/></span>
            <span className="lp-sidebar-link-copy"><strong>System settings</strong><small>Account and security</small></span>
            <ChevronDown className={`lp-sidebar-arrow${settingsOpen?' is-expanded':''}`} size={15}/>
          </button>
          {settingsOpen && <div className="lp-sidebar-security">
            <div className="lp-sidebar-security-title"><KeyRound size={16}/><strong>Change password</strong></div>
            {user?.providerData?.some(provider=>provider.providerId==='password') ? <>
              <form className="lp-password-change-form" onSubmit={async event=>{
                event.preventDefault()
                setPasswordChangeError('')
                setPasswordChangeNotice('')
                if(newAccountPassword.length<6){setPasswordChangeError('Your new password must contain at least 6 characters.');return}
                if(newAccountPassword!==confirmAccountPassword){setPasswordChangeError('The new passwords do not match.');return}
                setPasswordChanging(true)
                try{
                  const credential=EmailAuthProvider.credential(user.email,currentAccountPassword)
                  await reauthenticateWithCredential(user,credential)
                  await updatePassword(user,newAccountPassword)
                  setCurrentAccountPassword('')
                  setNewAccountPassword('')
                  setConfirmAccountPassword('')
                  setPasswordChangeNotice('Your password has been changed successfully.')
                }catch(error){
                  setPasswordChangeError(error?.code==='auth/wrong-password'||error?.code==='auth/invalid-credential'?'Your current password is incorrect.':error?.message||'Could not change your password.')
                }finally{setPasswordChanging(false)}
              }}>
                <label>Current password<input type="password" autoComplete="current-password" value={currentAccountPassword} onChange={event=>setCurrentAccountPassword(event.target.value)} required/></label>
                <label>New password<input type="password" autoComplete="new-password" value={newAccountPassword} onChange={event=>setNewAccountPassword(event.target.value)} minLength={6} required/></label>
                <label>Confirm new password<input type="password" autoComplete="new-password" value={confirmAccountPassword} onChange={event=>setConfirmAccountPassword(event.target.value)} minLength={6} required/></label>
                {passwordChangeNotice && <p className="lp-sidebar-security-success" role="status">{passwordChangeNotice}</p>}
                {passwordChangeError && <p className="lp-sidebar-security-error" role="alert">{passwordChangeError}</p>}
                <button type="submit" className="lp-sidebar-reset-button" disabled={passwordChanging}>{passwordChanging?'Changing password…':'Update password'}</button>
              </form>
            </> : <p className="lp-sidebar-security-note">This account uses Google sign-in. Its password is managed by Google, so there is no Chuka Comrades password to change here.</p>}
          </div>}
        </div>
        <div className="lp-sidebar-footer">{user ? (profile?.full_name || user.displayName || 'Student') : 'Welcome to Chuka Comrades'}<small>{user ? 'Student account' : 'Explore campus services'}</small><small className={`lp-python-api-status is-${pythonApiStatus}`} role="status">Python services: {pythonApiStatus === 'checking' ? 'Checking…' : pythonApiStatus === 'online' ? 'Connected' : 'Unavailable'}</small></div>
      </aside>
      <header className="lp-header">
        <a className="lp-brand" href="#home" aria-label="Chuka Comrades home">
          <span className="lp-brand-crest"><img src={`${BASE}chukalogo.png`} alt="Chuka University crest" /></span>
          <span className="lp-brand-copy"><strong>Chuka Comrades</strong><small>Student campus app</small></span>
        </a>
        <div className="lp-app-user-count" aria-live="polite" title="Registered email addresses">
          <strong>{appUserCount === null ? "—" : appUserCount.toLocaleString()}</strong>
          <span>registered email addresses</span>
        </div>
        {user ? <div className="lp-user-menu"><div className="lp-profile-anchor"><button className="lp-account-avatar" type="button" title="Open your profile" aria-label="Open your profile" aria-haspopup="dialog" aria-expanded={profileMenuOpen} onClick={()=>setProfileMenuOpen(open=>!open)}>{user.photoURL ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" /> : <span>{(user.email || "U").trim().charAt(0).toUpperCase()}</span>}</button>{profileMenuOpen && <div className="lp-profile-dropdown" role="dialog" aria-label="Your student profile"><div className="lp-profile-dropdown-head"><strong>My profile</strong><button type="button" onClick={()=>setProfileMenuOpen(false)} aria-label="Close profile">×</button></div><div className="lp-profile-identity"><span className="lp-profile-large-avatar">{user.photoURL ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer"/> : (user.email || "U").trim().charAt(0).toUpperCase()}</span><div><strong>{profile?.full_name || user.displayName || "Student"}</strong><small>{user.email}</small></div></div>{profileLoading ? <p className="lp-profile-muted">Loading profile details…</p> : profile ? <div className="lp-profile-details"><div><small>Registration number</small><strong>{profile.registration_number || "—"}</strong></div><div><small>Faculty</small><strong>{profile.faculty || "—"}</strong></div><div><small>Course</small><strong>{profile.course || "—"}</strong></div><div className="lp-profile-detail-row"><span><small>Year / Semester</small><strong>Year {profile.year_of_study || "—"} · Semester {profile.semester || "—"}</strong></span><span><small>Class representative</small><strong>{profile.is_class_rep ? "Yes" : "No"}</strong></span></div><div><small>Phone</small><strong>{profile.phone || "Not added"}</strong></div><div><small>WhatsApp</small><strong>{profile.whatsapp || "Not added"}</strong></div></div> : <p className="lp-profile-muted">Complete your student setup to add your profile details.</p>}<button className="lp-profile-edit" type="button" onClick={()=>{setProfileMenuOpen(false);setEditingProfile(true);setProfileError("")}}><UserRound size={15}/> Edit profile</button></div>}</div><button className="lp-btn lp-btn-soft" type="button" onClick={signOut}><LogOut size={15}/> Sign out</button></div> :
          <div className="lp-role-picker lp-role-dropdown">
            <span className="lp-role-caption">Account type</span>
            <button className="lp-role-control lp-role-trigger" type="button" aria-haspopup="true"><UserRound size={16}/><span>{accountRole}</span><ChevronDown size={15}/></button>
            <div className="lp-role-dropdown-content" role="menu">{['Student','Landlord','Lecturer','Accommodation officer'].map(role => <button key={role} type="button" role="menuitem" className={accountRole===role?'is-selected':''} onClick={()=>{setAccountRole(role);if(role==='Landlord')window.location.hash='#/landlord';if(role==='Accommodation officer')window.location.hash='#/accommodation-manager/login'}}>{role}</button>)}</div>
          </div>}
      </header>
      <main>
        {(legalRoute === '#/my-class' || legalRoute === '#/my-class/library' || legalRoute === '#/my-class/whole-library') ? <MyClassPage user={user} profile={profile} profileLoading={profileLoading} profileError={profileError} onRetryProfile={() => setProfileRetry(value => value + 1)} supabase={supabase} appUserCount={appUserCount} view={legalRoute === '#/my-class/library' ? 'library' : legalRoute === '#/my-class/whole-library' ? 'whole-library' : 'home'} accountRole={accountRole} setAccountRole={setAccountRole} authMode={authMode} setAuthMode={setAuthMode} authOpen={authOpen} setAuthOpen={setAuthOpen} email={email} setEmail={setEmail} password={password} setPassword={setPassword} confirmPassword={confirmPassword} setConfirmPassword={setConfirmPassword} showPassword={showPassword} setShowPassword={setShowPassword} showConfirmPassword={showConfirmPassword} setShowConfirmPassword={setShowConfirmPassword} busy={busy} authNotice={authNotice} authError={authError} handleAuth={handleAuth} handleGoogle={handleGoogle} handleForgotPassword={handleForgotPassword} /> : legalRoute === '#/chat' ? <ChukaVibePage user={user} profile={profile} supabase={supabase} /> : <>
        {!user && <section id="community" className="landing-chat-logo" aria-label="Chuka community apps">
          <div className="chuka-city-brand">
            <a href="#/chuka-city" aria-label="Open Chuka City game"><img src={CITY_IMAGE} alt="Chuka City"/></a>
            <div className="chuka-city-intro"><p>ENJOY THE <span>CHUKA CITY</span></p><small>Your city. Your adventure.</small></div>
            <a className="chuka-city-play" href="#/chuka-city" aria-label="Play Chuka City"><span>PLAY</span></a>
          </div>
        </section>}
        <section className="student-section" id="campus">
          <div className="student-helper-card">
            <span className="student-helper-kicker">{user ? 'STUDENT ACCOUNT' : 'YOUR STUDENT SPACE'}</span>
            <div className="lp-community-count" aria-live="polite"><strong>{appUserCount === null ? '—' : appUserCount.toLocaleString()}</strong><span>{appUserCount === 1 ? "email addresses registered on Chuka Comrades" : "email addresses registered on Chuka Comrades"}</span></div>
            <h2>{user ? `Welcome to Chuka Comrades` : `Chuka Comrades ${accountRole}`}</h2>
            <p>{user ? 'Your student account is free. Complete your student details to finish setting up your account.' : `Sign in or create your free ${accountRole.toLowerCase()} account to get started.`}</p>
            {!user && <>
              <button className="gsi-button" type="button" onClick={handleGoogle} disabled={busy}>
                <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>
                Continue with Google
              </button>
              <button className="student-helper-signup" type="button" onClick={()=>{setAuthMode('signup');setAuthOpen(true);setAuthError('');setAuthNotice('')}}>Sign up as {accountRole.toLowerCase()} today</button>
              {authOpen && <div className="auth-inline" id="email-auth">
                <h3>{authMode==='signup'?'Create your free account':'Welcome back'}</h3>
                <form className="auth-form" onSubmit={handleAuth}>
                  <label>Email address<input type="email" autoComplete="email" placeholder="Enter email address" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
                  <label>Password<span className="auth-password-wrap"><input type={showPassword?'text':'password'} autoComplete={authMode==='signup'?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)} minLength="8" required/><button type="button" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?'Hide password':'Show password'}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></span></label>
                  {authMode==='signup' && <label>Confirm password<span className="auth-password-wrap"><input type={showConfirmPassword?'text':'password'} autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} minLength="8" required/><button type="button" onClick={()=>setShowConfirmPassword(v=>!v)} aria-label={showConfirmPassword?'Hide confirm password':'Show confirm password'}>{showConfirmPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></span></label>}
                  {authMode==='signin' && <button className="auth-forgot" type="button" onClick={handleForgotPassword} disabled={busy}>Forgot password?</button>}
                  <button className="lp-btn auth-submit" type="submit" disabled={busy}>{busy?'Please wait…':authMode==='signup'?'Create free account':'Sign in'}</button>
                </form>
                {authError && <p className="lp-error" role="alert">{authError}</p>}
                {authNotice && <p className="auth-notice" role="status">{authNotice}</p>}
                <p className="auth-switch">{authMode==='signup'?'Already have an account?':"New to Chuka Comrades?"}<button className="auth-mode-toggle" type="button" onClick={()=>{setAuthMode(v=>v==='signup'?'signin':'signup');setAuthError('');setAuthNotice('')}}>{authMode==='signup'?'Sign in':'Create account'}</button></p>
              </div>}
            </>}
            {user && profileLoading && <p className="auth-notice">Loading your student profile…</p>}
            {user && !profileLoading && (!profile || editingProfile) && <div className="student-setup-panel">
              <div className="student-setup-heading"><GraduationCap size={22}/><div><h3>{editingProfile ? 'Edit your profile' : 'Student setup'}</h3><p>{editingProfile ? 'Update your student information below.' : 'One-time setup · Free access · No subscription'}</p></div></div>
              <form className="student-setup-form" onSubmit={saveStudentSetup}>
                <label>Full name<input value={student.full_name} onChange={e=>updateStudent('full_name',e.target.value)} autoComplete="name" required/></label>
                <label>Registration number<input value={student.registration_number} onChange={e=>updateStudent('registration_number',e.target.value.toUpperCase())} placeholder="e.g. EEE/00000/..." required/></label>
                <label>Faculty<select value={student.faculty} onChange={e=>chooseFaculty(e.target.value)} required><option value="">Choose your faculty</option>{CHUKA_FACULTIES.map(f=><option key={f} value={f}>{f}</option>)}</select></label>
                <label>Course<select value={student.course} onChange={e=>updateStudent('course',e.target.value)} disabled={!student.faculty} required><option value="">Choose your course</option>{courses.map(({course,level})=><option key={course+'-'+level} value={course}>{course} · {level}</option>)}</select></label>
                <div className="student-setup-row">
                  <label>Year of study<select value={student.year_of_study} onChange={e=>updateStudent('year_of_study',e.target.value)} required><option value="">Select year</option>{[1,2,3,4,5,6].map(y=><option key={y} value={y}>Year {y}</option>)}</select></label>
                  <label>Semester<select value={student.semester} onChange={e=>updateStudent('semester',e.target.value)} required><option value="">Select semester</option>{[1,2].map(s=><option key={s} value={s}>Semester {s}</option>)}</select></label>
                </div>
                <label>Phone number (optional)<input type="tel" value={student.phone} onChange={e=>updateStudent('phone',e.target.value)} placeholder="07…"/></label>
                <label>WhatsApp number (optional)<input type="tel" value={student.whatsapp} onChange={e=>updateStudent('whatsapp',e.target.value)} placeholder="07…"/></label>
                <label className="student-setup-rep"><input type="checkbox" checked={student.is_class_rep} onChange={e=>updateStudent('is_class_rep',e.target.checked)}/><span><strong>Would you like to request class-representative status?</strong><small>Select Yes to request class-representative verification. Admin approval is required before representative permissions are enabled. No additional faculty, course, year or semester details will be requested.</small></span></label>
                {profileError && <p className="lp-error" role="alert">{profileError}</p>}
                <button className="lp-btn auth-submit" type="submit" disabled={profileSaving}>{profileSaving?'Saving your details…':editingProfile?'Save profile changes':'Finish free student setup'}</button>{editingProfile && <button className="lp-profile-cancel" type="button" onClick={()=>{setEditingProfile(false);setProfileError('');if(profile)setStudent({full_name:profile.full_name??'',registration_number:profile.registration_number??'',faculty:profile.faculty??'',course:profile.course??'',year_of_study:String(profile.year_of_study??''),semester:String(profile.semester??''),phone:profile.phone??'',whatsapp:profile.whatsapp??'',is_class_rep:Boolean(profile.is_class_rep)})}}>Cancel</button>}
              </form>
            </div>}
            {user && profile && !editingProfile && <div className="student-setup-complete"><GraduationCap size={26}/><h3>Your student account is ready</h3><p>{profile.full_name} · {profile.course}</p><p>Year {profile.year_of_study}, Semester {profile.semester}{profile.is_class_rep?' · Class representative':''}</p><p className="auth-notice">Your account and student access are free. Your dashboard will be added in the next build.</p></div>}
            {user && profileError && !profile && !profileLoading && <p className="lp-error" role="alert">Could not load student setup: {profileError}</p>}
          </div>
        </section>
        </>}
      </main>
      <footer className="lp-footer">
        <img src={`${BASE}chukalogo.png`} alt="Chuka University crest"/>
        <span>© {new Date().getFullYear()} Chuka Comrades · Made for student life.</span>
        <nav className="lp-legal-links" aria-label="Legal"><a href="#/about">About</a><a href="#/privacy">Privacy</a><a href="#/terms">Terms</a></nav>
        {!installed && <button className="lp-install-link" onClick={()=>setInstalled(true)}><Download size={15}/> Install app</button>}
      </footer>
    </div>
  )
}
export default App
