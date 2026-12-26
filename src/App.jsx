import { useState } from 'react'
import { ChevronDown, UserRound, Download, ArrowUpRight, BriefcaseBusiness, House, ShoppingBag, Trophy, MessageCircle, CalendarDays, Gamepad2, MapPin } from 'lucide-react'

const BASE = import.meta.env.BASE_URL
const CITY_IMAGE = 'https://raw.githubusercontent.com/bluetmobcompany-glitch/Chuka-Comrades-App/main/public/chuka-city.jpeg'

function App() {
  const [accountRole, setAccountRole] = useState('Student')
  const [authOpen, setAuthOpen] = useState(false)
  const [installed, setInstalled] = useState(false)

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
        <label className="lp-role-picker">
          <span className="lp-role-caption">Account type</span>
          <span className="lp-role-control">
            <UserRound size={16} aria-hidden="true" />
            <select aria-label="Choose account type" value={accountRole} onChange={event => setAccountRole(event.target.value)}>
              <option>Student</option><option>Landlord</option><option>Lecturer</option><option>Accommodation officer</option>
            </select>
            <ChevronDown size={15} aria-hidden="true" />
          </span>
        </label>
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
              <Gamepad2 size={19} strokeWidth={2.5} aria-hidden="true" />
              <span>PLAY NOW</span>
              <ArrowUpRight size={17} strokeWidth={2.5} aria-hidden="true" />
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
            <button className="student-helper-signup" type="button" onClick={continueToAccount}>
              Sign up as {accountRole.toLowerCase()} today
            </button>
          </div>

        </section>
      </main>

      <footer className="lp-footer">
        <img src={`${BASE}chukalogo.png`} alt="Chuka University crest" />
        <span>© {new Date().getFullYear()} Chuka Comrades · Made for student life.</span>
        {!installed && <button className="lp-install-link" onClick={() => setInstalled(true)}><Download size={15}/> Install app</button>}
      </footer>

      {authOpen && <div className="auth-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setAuthOpen(false) }}>
        <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
          <button className="auth-close" type="button" onClick={() => setAuthOpen(false)} aria-label="Close sign-in">×</button>
          <img className="auth-brand-logo" src={`${BASE}chukalogo.png`} alt="Chuka Comrades"/>
          <h2 id="auth-title">Welcome to Chuka Comrades</h2>
          <p>Account registration and sign-in will be connected to the new Supabase authentication system.</p>
          <button className="lp-btn auth-submit" type="button" onClick={() => setAuthOpen(false)}>Continue exploring</button>
        </section>
      </div>}
    </div>
  )
}
export default App
