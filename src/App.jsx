import { useEffect, useState } from 'react'
import LegalPages from './pages/LegalPages.jsx'
import { ChevronDown, UserRound, Download, ArrowUpRight, Eye, EyeOff } from 'lucide-react'

const BASE = import.meta.env.BASE_URL
const CITY_IMAGE = 'https://raw.githubusercontent.com/bluetmobcompany-glitch/Chuka-Comrades-App/main/public/chuka-city.jpeg'

function App() {
  const [legalRoute, setLegalRoute] = useState(() => window.location.hash)
  useEffect(() => {
    const syncRoute = () => setLegalRoute(window.location.hash)
    window.addEventListener('hashchange', syncRoute)
    return () => window.removeEventListener('hashchange', syncRoute)
  }, [])
  const [accountRole, setAccountRole] = useState('Student')
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState('signup')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [authNotice, setAuthNotice] = useState('')
  const [installed, setInstalled] = useState(false)

  if (legalRoute === '#/privacy' || legalRoute === '#/terms') {
    return <LegalPages page={legalRoute === '#/privacy' ? 'privacy' : 'terms'} />
  }

  const continueToAccount = () => {
    setAuthOpen(true)
  }

  return (
    <div className="landing" id="home">
      <header className="lp-header">
        <a className="lp-brand" href="#home" aria-label="Chuka Comrades home">
          <span className="lp-brand-crest"><img src={`${BASE}chukalogo.png`} alt="Chuka University crest" /></span>
          <span className="lp-brand-copy"><strong>Chuka Comrades</strong><small>Student campus app</small></span>
        </a>
        <div className="lp-role-picker lp-role-dropdown">
          <span className="lp-role-caption">Account type</span>
          <button className="lp-role-control lp-role-trigger" type="button" aria-haspopup="true" aria-label="Choose account type">
            <UserRound size={16} aria-hidden="true" />
            <span>{accountRole}</span>
            <ChevronDown size={15} aria-hidden="true" />
          </button>
          <div className="lp-role-dropdown-content" role="menu" aria-label="Choose account type">
            {["Student", "Landlord", "Lecturer", "Accommodation officer"].map(role => <button key={role} type="button" role="menuitem" className={accountRole === role ? "is-selected" : ""} onClick={() => setAccountRole(role)}>{role}</button>)}
          </div>
        </div>
      </header>

      <main>
        <section id="community" className="landing-chat-logo" aria-label="Chuka community apps">
          <div className="chuka-city-brand">
            <a href="#/chuka-city" aria-label="Open Chuka City game" title="Open Chuka City">
              <img src={CITY_IMAGE} alt="Chuka City" />
            </a>
            <div className="chuka-city-intro">
              <p>ENJOY THE <span>CHUKA CITY</span></p>
              <small>Your city. Your adventure.</small>
            </div>
            <a className="chuka-city-play" href="#/chuka-city" aria-label="Play Chuka City">
              <span>PLAY</span>
            </a>
          </div>
        </section>

        <section className="student-section" id="campus">
          <div className="student-helper-card">
            <span className="student-helper-kicker">YOUR STUDENT SPACE</span>
            <h2>Chuka Comrades {accountRole}</h2>
            <p>Sign in to set up your {accountRole.toLowerCase()} space and get started.</p>
            <button className="gsi-button" type="button" onClick={continueToAccount}>
              <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>
              Continue with Google
            </button>
            {!authOpen && <button className="student-helper-signup" type="button" onClick={() => { setAuthMode('signup'); setAuthNotice(''); setAuthOpen(true) }}>
              Sign up as {accountRole.toLowerCase()} today
            </button>}
            {authOpen && <div className="auth-inline" id="email-auth">
              <h3>{authMode === 'signup' ? 'Create your account' : 'Welcome back'}</h3>
              <form className="auth-form" onSubmit={event => {
                event.preventDefault()
                if (authMode === 'signup' && password !== confirmPassword) {
                  setAuthNotice('Your passwords do not match. Please confirm your password.')
                  return
                }
                setAuthNotice('Email and password authentication will be activated when the Supabase connection is completed.')
              }}>
                <label>Email address
                  <input type="email" autoComplete="email" placeholder="Enter email address" value={email} onChange={event => setEmail(event.target.value)} required/>
                </label>
                <label>Password
                  <span className="auth-password-wrap">
                    <input type={showPassword ? 'text' : 'password'} autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} placeholder="Enter password" value={password} onChange={event => setPassword(event.target.value)} minLength="6" required/>
                    <button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button>
                  </span>
                </label>
                {authMode === 'signup' && <label>Confirm password
                  <span className="auth-password-wrap">
                    <input type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Confirm your password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} minLength="6" required/>
                    <button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Hide passwords' : 'Show passwords'}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button>
                  </span>
                </label>}
                <button className="lp-btn auth-submit" type="submit">{authMode === 'signup' ? 'Continue' : 'Sign in'}</button>
              </form>
              <p className="auth-legal">By continuing, you agree to our <a href="#/terms">Terms</a> and <a href="#/privacy">Privacy Policy</a>.</p>
              {authNotice && <p className="auth-notice" role="status">{authNotice}</p>}
              <p className="auth-switch">{authMode === 'signup' ? 'Already have an account?' : "Don't have an account?"}
                <button className="auth-mode-toggle" type="button" onClick={() => { setAuthMode(mode => mode === 'signup' ? 'signin' : 'signup'); setAuthNotice('') }}>{authMode === 'signup' ? 'Sign in' : 'Sign up'}</button>
              </p>
            </div>}
          </div>

        </section>
      </main>

      <footer className="lp-footer">
        <img src={`${BASE}chukalogo.png`} alt="Chuka University crest" />
        <span>© {new Date().getFullYear()} Chuka Comrades · Made for student life.</span>
        <nav className="lp-legal-links" aria-label="Legal">
          <a href="#/privacy">Privacy Policy</a>
          <a href="#/terms">Terms of Service</a>
        </nav>
        {!installed && <button className="lp-install-link" onClick={() => setInstalled(true)}><Download size={15}/> Install app</button>}
      </footer>


    </div>
  )
}
export default App
