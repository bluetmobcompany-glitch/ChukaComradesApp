import { useState } from 'react'
import { ArrowRight, ArrowUpRight, BadgeCheck, Building2, ClipboardCheck, ShieldCheck, KeyRound, House, Menu, X } from 'lucide-react'

const BASE = import.meta.env.BASE_URL

export default function LandlordWelcomePage() {
  const [nextAction, setNextAction] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)

  const start = mode => {
    setNextAction(mode)
    document.getElementById('landlord-start')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  return (
    <div className="landlord-page">
      <header className="landlord-header">
        <a className="landlord-brand" href="#/landlord" aria-label="Chuka House Connect home">
          <img src={`${BASE}hostel-logo.png`} alt="Chuka House Connect"/>
          <span><strong>CHUKA HOUSE CONNECT</strong><small>LANDLORD PORTAL</small></span>
        </a>
        <button className="landlord-mobile-menu" type="button" aria-label="Toggle navigation" onClick={() => setMenuOpen(v => !v)}>{menuOpen ? <X size={20}/> : <Menu size={20}/>}</button>
        <nav className={`landlord-nav${menuOpen ? ' is-open' : ''}`} aria-label="Landlord navigation">
          <a href="#landlord-benefits" onClick={() => setMenuOpen(false)}>Why join</a>
          <a href="#landlord-process" onClick={() => setMenuOpen(false)}>How it works</a>
          <button type="button" className="landlord-nav-signin" onClick={() => { setMenuOpen(false); start('signin') }}>Landlord sign in <ArrowUpRight size={15}/></button>
        </nav>
      </header>

      <main className="landlord-main">
        <section className="landlord-hero">
          <div className="landlord-hero-copy">
            <span className="landlord-eyebrow"><span/> THE LANDLORD PORTAL</span>
            <h1>Let your property find its <em>next home.</em></h1>
            <p>Connect your rental property with students around Chuka. Manage your accommodation presence through one trusted campus platform.</p>
            <div className="landlord-hero-actions">
              <button type="button" className="landlord-primary-btn" onClick={() => start('signup')}>Create landlord account <ArrowRight size={17}/></button>
              <button type="button" className="landlord-secondary-btn" onClick={() => start('signin')}>I already have an account</button>
            </div>
            <div className="landlord-trust-note"><ShieldCheck size={17}/> Landlord accounts go through identity and property verification.</div>
          </div>
          <div className="landlord-hero-art">
            <div className="landlord-image-frame"><img src={`${BASE}hostel-logo.png`} alt="Chuka House Connect"/></div>
            <div className="landlord-floating-card landlord-floating-top"><span><BadgeCheck size={17}/></span><div><strong>Verified properties</strong><small>Trust starts with verification</small></div></div>
            <div className="landlord-floating-card landlord-floating-bottom"><span><Building2 size={18}/></span><div><strong>One landlord account</strong><small>Manage your properties</small></div></div>
          </div>
        </section>

        <section className="landlord-stats-strip" aria-label="Portal highlights">
          <div><strong>01</strong><span>Register your details</span></div>
          <div><strong>02</strong><span>Verify your identity</span></div>
          <div><strong>03</strong><span>Submit your property</span></div>
          <div><strong>04</strong><span>Get reviewed</span></div>
        </section>

        <section className="landlord-benefits" id="landlord-benefits">
          <div className="landlord-section-heading"><span>BUILT FOR PROPERTY OWNERS</span><h2>A simpler way to manage your student rentals.</h2><p>Get your accommodation information in front of students while keeping property details organised.</p></div>
          <div className="landlord-benefit-grid">
            <article><span className="landlord-benefit-icon"><House size={21}/></span><h3>Showcase your hostels</h3><p>Prepare property listings with room types, rent, amenities, location and availability.</p></article>
            <article><span className="landlord-benefit-icon"><ClipboardCheck size={21}/></span><h3>One organised account</h3><p>Keep your landlord profile and properties connected in one place.</p></article>
            <article><span className="landlord-benefit-icon"><ShieldCheck size={21}/></span><h3>Trust through verification</h3><p>Submit the required identity and ownership or management documents for review.</p></article>
          </div>
        </section>

        <section className="landlord-process" id="landlord-process">
          <div className="landlord-process-copy"><span>GETTING STARTED</span><h2>From registration to a verified property.</h2><p>We review landlord details and property information before a listing is made available to students.</p></div>
          <div className="landlord-process-list">
            <div><b>1</b><span><strong>Create your landlord profile</strong><small>Add your name and contact details.</small></span></div>
            <div><b>2</b><span><strong>Verify your identity</strong><small>Provide the requested identity information securely.</small></span></div>
            <div><b>3</b><span><strong>Confirm your property role</strong><small>Show whether you own or are authorised to manage the property.</small></span></div>
            <div><b>4</b><span><strong>Submit for review</strong><small>Track the review before your property is published.</small></span></div>
          </div>
        </section>

        <section className="landlord-start-panel" id="landlord-start">
          <div><span>CHUKA HOUSE CONNECT</span><h2>Your landlord journey starts here.</h2><p>Create an account to begin the verification process, or sign in to continue with an existing landlord account.</p></div>
          <div className="landlord-start-actions"><button type="button" className="landlord-primary-btn" onClick={() => setNextAction('signup')}>Create landlord account <ArrowRight size={17}/></button><button type="button" className="landlord-start-signin" onClick={() => setNextAction('signin')}>Landlord sign in</button></div>
          {nextAction && <div className="landlord-next-notice" role="status"><KeyRound size={18}/><span><strong>{nextAction === 'signup' ? 'Landlord registration' : 'Landlord sign in'}</strong><small>This welcome page is ready. The secure {nextAction === 'signup' ? 'registration' : 'sign-in'} screen is the next part we will connect.</small></span><button type="button" aria-label="Dismiss message" onClick={() => setNextAction('')}><X size={16}/></button></div>}
        </section>
      </main>
      <footer className="landlord-footer"><a href="#/landlord"><img src={`${BASE}hostel-logo.png`} alt="Chuka House Connect"/></a><span>© {new Date().getFullYear()} Chuka House Connect · A Chuka Comrades service</span><a href="#home">Back to Chuka Comrades</a></footer>
    </div>
  )
}
