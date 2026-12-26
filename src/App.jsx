import { useState } from 'react'
import {
  ArrowUpRight, BriefcaseBusiness, CalendarDays, ChevronDown, Gamepad2,
  House, MapPin, Menu, MessageCircle, ShieldCheck, ShoppingBag, Sparkles,
  Trophy, Users, X
} from 'lucide-react'

const services = [
  { name: 'Chuka Soko', desc: 'Buy, sell and discover products, services and campus deals.', icon: ShoppingBag, tag: 'MARKETPLACE', tone: 'gold' },
  { name: 'Hostel Connect', desc: 'Find student accommodation, compare hostels and connect with roommates.', icon: House, tag: 'ACCOMMODATION', tone: 'green' },
  { name: 'Chuka Chat', desc: 'Connect with friends, build your crew and stay close to campus life.', icon: MessageCircle, tag: 'COMMUNITY', tone: 'blue' },
  { name: 'Events & Clubs', desc: 'Discover campus events, join clubs and meet people with shared interests.', icon: CalendarDays, tag: 'CAMPUS LIFE', tone: 'rose' },
  { name: 'CPL & eFootball', desc: 'Follow campus competitions, fixtures, results and league standings.', icon: Trophy, tag: 'GAMING', tone: 'purple' },
  { name: 'Chuka O Zone', desc: 'Explore entertainment, games and things to do around campus.', icon: Gamepad2, tag: 'ENTERTAINMENT', tone: 'orange' },
  { name: 'Attachments', desc: 'Explore attachment opportunities and take the next step in your career.', icon: BriefcaseBusiness, tag: 'OPPORTUNITIES', tone: 'teal' },
  { name: 'Chuka City', desc: 'Discover the town and explore the Chuka City experience.', icon: MapPin, tag: 'EXPLORE', tone: 'lime' },
]

function App() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [role, setRole] = useState('Student')
  return <div className="site-shell" id="home">
    <header className="site-header">
      <a className="brand" href="#home" aria-label="Chuka Comrades home">
        <span className="brand-mark"><img src={`${import.meta.env.BASE_URL}chukalogo.png`} alt="Chuka University crest" /></span>
        <span className="brand-text"><strong>Chuka Comrades</strong><small>Student campus app</small></span>
      </a>
      <nav className={menuOpen ? 'main-nav is-open' : 'main-nav'} aria-label="Main navigation">
        <a href="#features" onClick={() => setMenuOpen(false)}>Explore</a>
        <a href="#community" onClick={() => setMenuOpen(false)}>Community</a>
        <a href="#about" onClick={() => setMenuOpen(false)}>About</a>
      </nav>
      <div className="header-actions">
        <label className="role-select"><span>Access as</span><select value={role} onChange={e => setRole(e.target.value)}><option>Student</option><option>Landlord</option><option>Lecturer</option><option>Accommodation officer</option></select><ChevronDown size={14}/></label>
        <a className="header-cta" href="#features">Explore campus <ArrowUpRight size={16}/></a>
      </div>
      <button className="mobile-menu" onClick={() => setMenuOpen(v => !v)} aria-label={menuOpen ? 'Close menu' : 'Open menu'}>{menuOpen ? <X/> : <Menu/>}</button>
    </header>

    <main>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="pulse-dot"/> CHUKA COMRADES COMMUNITY</div>
          <h1>Your campus.<br/><em>Your community.</em></h1>
          <p className="hero-lead">Everything happening around student life, all in one place. Find your people, discover opportunities and make the most of your Chuka experience.</p>
          <div className="hero-actions">
            <a className="primary-btn" href="#features">Explore your campus <ArrowUpRight size={17}/></a>
            <a className="secondary-btn" href="#about"><Users size={17}/> Discover the community</a>
          </div>
          <div className="hero-proof"><span className="proof-icon"><ShieldCheck size={17}/></span><span><strong>Made for Chuka students</strong><small>A shared space for campus life</small></span></div>
        </div>
        <div className="hero-art" aria-label="Chuka Comrades crest and campus community">
          <div className="orbit orbit-one"/><div className="orbit orbit-two"/>
          <span className="orbit-label label-top">CAMPUS LIFE</span><span className="orbit-label label-right">YOUR CREW</span><span className="orbit-label label-bottom">YOUR CITY</span>
          <div className="crest-halo"><img src={`${import.meta.env.BASE_URL}chukalogo.png`} alt="Chuka University crest"/></div>
          <div className="floating-card float-left"><span className="float-icon"><Users size={18}/></span><span><b>Find your people</b><small>Connect on campus</small></span></div>
          <div className="floating-card float-right"><span className="float-icon gold"><Sparkles size={18}/></span><span><b>Explore more</b><small>All in one place</small></span></div>
          <div className="art-caption">THE CHUKA EXPERIENCE</div>
        </div>
      </section>

      <section className="feature-section" id="features">
        <div className="section-heading">
          <div><span className="section-kicker">ONE CAMPUS. MANY POSSIBILITIES.</span><h2>Explore your <em>campus</em></h2></div>
          <p>From everyday essentials to new connections, discover the spaces that make student life easier and more exciting.</p>
        </div>
        <div className="service-grid">{services.map(({name,desc,icon:Icon,tag,tone},i) => <a className="service-card" href="#community" key={name}>
          <div className={'service-icon '+tone}><Icon size={22}/></div><span className="service-tag">{tag}</span><h3>{name}</h3><p>{desc}</p><span className="service-arrow"><ArrowUpRight size={17}/></span>
        </a>)}</div>
      </section>

      <section className="community-banner" id="community">
        <div className="banner-decoration"/>
        <div className="banner-copy"><span className="section-kicker">BUILT AROUND STUDENT LIFE</span><h2>Life at Chuka is better <em>together.</em></h2><p>Meet your crew, share what is happening and find the people and opportunities that make campus feel like home.</p></div>
        <a className="banner-link" href="#features">Discover the community <ArrowUpRight size={17}/></a>
      </section>
    </main>

    <footer className="site-footer" id="about">
      <a className="footer-brand" href="#home"><img src={`${import.meta.env.BASE_URL}chukalogo.png`} alt="Chuka crest"/><span><b>Chuka Comrades</b><small>Your campus. Your community.</small></span></a>
      <span className="footer-note">© {new Date().getFullYear()} Chuka Comrades · Made for student life.</span>
      <a className="back-top" href="#home">Back to top ↑</a>
    </footer>
  </div>
}
export default App
