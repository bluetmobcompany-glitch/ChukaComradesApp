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
          <a href="#/chuka-city" aria-label="Open Chuka City game" title="Open Chuka City">
            <img src={CITY_IMAGE} alt="Chuka City" />
          </a>
        </section>

        <section className="student-section" id="campus">
          <div className="student-helper-card">
            <span className="student-helper-kicker">YOUR STUDENT SPACE</span>
            <h2>Chuka Comrades {accountRole}</h2>
            <p>Sign in to set up your {accountRole.toLowerCase()} space and get started.</p>
            <button className="gsi-button" type="button" onClick={continueToAccount}>
              <span className="gsi-icon" aria-hidden="true">G</span>
              Continue with Google
            </button>
            <button className="student-helper-signup" type="button" onClick={continueToAccount}>
              Sign up as {accountRole.toLowerCase()} today
            </button>
          </div>

          <section className="dashboard-community" aria-labelledby="dashboard-community-title">
            <div className="dashboard-community-heading">
              <div>
                <span className="dashboard-community-kicker">CHUKA COMRADES COMMUNITY</span>
                <h2 id="dashboard-community-title">Explore your campus</h2>
                <p>Everything happening around student life, all in one place.</p>
              </div>
            </div>
            <div className="dashboard-community-grid">
              <a className="dashboard-community-link" href="#/attachment"><span className="dashboard-community-icon"><BriefcaseBusiness size={22}/></span><span><strong>Attachment</strong><small>Find and explore attachment opportunities.</small></span><span className="dashboard-community-arrow">↗</span></a>
              <a className="dashboard-community-link" href="#/hostel"><span className="dashboard-community-icon"><House size={22}/></span><span><strong>Hostel</strong><small>Find student accommodation and roommates.</small></span><span className="dashboard-community-arrow">↗</span></a>
              <a className="dashboard-community-link" href="#/soko"><span className="dashboard-community-icon"><ShoppingBag size={22}/></span><span><strong>Soko</strong><small>Buy, sell and discover campus deals.</small></span><span className="dashboard-community-arrow">↗</span></a>
              <a className="dashboard-community-link" href="#/cpl"><span className="dashboard-community-icon"><Trophy size={22}/></span><span><strong>CPL</strong><small>Explore campus competitions and leagues.</small></span><span className="dashboard-community-arrow">↗</span></a>
              <a className="dashboard-community-link" href="#/chat"><span className="dashboard-community-icon"><MessageCircle size={22}/></span><span><strong>Chuka Chat</strong><small>Connect with your friends and campus crews.</small></span><span className="dashboard-community-arrow">↗</span></a>
              <a className="dashboard-community-link" href="#community"><span className="dashboard-community-icon"><CalendarDays size={22}/></span><span><strong>Events &amp; Clubs</strong><small>Discover events, join clubs and meet people.</small></span><span className="dashboard-community-arrow">↗</span></a>
              <a className="dashboard-community-link" href="#/ozone"><span className="dashboard-community-icon"><Gamepad2 size={22}/></span><span><strong>Chuka O Zone</strong><small>Explore campus entertainment and games.</small></span><span className="dashboard-community-arrow">↗</span></a>
              <a className="dashboard-community-link" href="#/chuka-city"><span className="dashboard-community-icon"><MapPin size={22}/></span><span><strong>Chuka City</strong><small>Enter the Chuka City campus world.</small></span><span className="dashboard-community-arrow">↗</span></a>
            </div>
          </section>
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
