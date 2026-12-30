import { useState } from 'react'
import { ArrowLeft, ArrowRight, CalendarDays, ChevronRight, CirclePlay, Crown, Shield, Trophy, Users, UserRound, MapPin, Menu, X } from 'lucide-react'
import './CPLPublicPage.css'

const divisions = [
  { name:'DIVISION A', subtitle:'The top flight', clubs:'Premier competition', tone:'gold' },
  { name:'DIVISION B', subtitle:'The promotion race', clubs:'The road to Division A', tone:'blue' }
]

export default function CPLPublicPage() {
  const [menuOpen,setMenuOpen]=useState(false)
  const [accountPrompt,setAccountPrompt]=useState('')
  const openAccount = mode => setAccountPrompt(mode)
  const closeMenu = () => setMenuOpen(false)

  return <div className="cpl-public">
    <header className="cpl-public-header">
      <a className="cpl-public-back" href="#home"><ArrowLeft size={16}/> Chuka Comrades</a>
      <a className="cpl-public-brand" href="#/cpl/public" aria-label="Chuka Premier League home">
        <span className="cpl-public-crest"><Trophy size={23}/></span>
        <span><b>CHUKA PREMIER LEAGUE</b><small>THE HOME OF CHUKA FOOTBALL</small></span>
      </a>
      <button className="cpl-public-menu-toggle" onClick={()=>setMenuOpen(v=>!v)} aria-label="Toggle navigation">{menuOpen?<X/>:<Menu/>}</button>
      <nav className={menuOpen?'is-open':''}>
        <a href="#cpl-divisions" onClick={closeMenu}>Divisions</a>
        <a href="#cpl-competition" onClick={closeMenu}>The competition</a>
        <a href="#cpl-about" onClick={closeMenu}>About CPL</a>
        <div className="cpl-public-auth-links">
          <button className="cpl-public-login" onClick={()=>openAccount('login')}>Log in</button>
          <button className="cpl-public-signup" onClick={()=>openAccount('signup')}>Create account <ArrowRight size={15}/></button>
        </div>
      </nav>
    </header>

    <main>
      <section className="cpl-public-hero">
        <div className="cpl-public-hero-pattern" aria-hidden="true"></div>
        <div className="cpl-public-hero-content">
          <div className="cpl-public-kicker"><span></span> ONE LEAGUE. TWO DIVISIONS. ONE COMMUNITY.</div>
          <h1>THIS IS<br/><em>CHUKA</em> FOOTBALL.</h1>
          <p>Where clubs compete, players rise and the Chuka football community comes together. Follow every moment of the Chuka Premier League.</p>
          <div className="cpl-public-hero-actions">
            <button onClick={()=>openAccount('signup')}>Join the league community <ArrowRight size={17}/></button>
            <a href="#cpl-divisions"><CirclePlay size={18}/> Explore the competition</a>
          </div>
          <div className="cpl-public-hero-meta"><span><MapPin size={14}/> CHUKA, KENYA</span><span><Shield size={14}/> OFFICIAL LEAGUE PLATFORM</span></div>
        </div>
        <div className="cpl-public-hero-art" aria-label="Chuka Premier League emblem">
          <div className="cpl-public-orbit cpl-orbit-one"></div><div className="cpl-public-orbit cpl-orbit-two"></div>
          <div className="cpl-public-emblem"><div className="cpl-public-emblem-ring"><Trophy size={78}/><b>CPL</b><small>CHUKA PREMIER LEAGUE</small></div></div>
          <span className="cpl-public-art-tag">EST. CHUKA</span>
        </div>
        <div className="cpl-public-hero-bottom"><span>THE GAME BELONGS TO US</span><span>01 / 02 DIVISIONS</span></div>
      </section>

      <section className="cpl-public-strip" aria-label="League highlights">
        <div><Trophy/><span><b>2 DIVISIONS</b><small>One connected league</small></span></div>
        <div><Users/><span><b>CLUB FOOTBALL</b><small>Built around the clubs</small></span></div>
        <div><CalendarDays/><span><b>EVERY MATCH MATTERS</b><small>Fixtures, results and tables</small></span></div>
        <div><Crown/><span><b>ONE CPL CUP</b><small>One knockout champion</small></span></div>
      </section>

      <section className="cpl-public-section cpl-public-divisions" id="cpl-divisions">
        <div className="cpl-public-section-heading"><div><span className="cpl-public-overline">THE LEAGUE STRUCTURE</span><h2>Two divisions.<br/><em>One ambition.</em></h2></div><p>A competitive pathway for clubs at every level. Fight for the title, chase promotion and defend your place among the best.</p></div>
        <div className="cpl-public-division-grid">
          {divisions.map((division,index)=><article className={'cpl-public-division-card '+division.tone} key={division.name}>
            <div className="cpl-public-division-top"><span>0{index+1} / DIVISION</span><Trophy size={23}/></div>
            <div><h3>{division.name}</h3><p>{division.subtitle}</p></div>
            <div className="cpl-public-division-bottom"><span>{division.clubs}</span><ChevronRight size={20}/></div>
          </article>)}
        </div>
      </section>

      <section className="cpl-public-cup" id="cpl-competition">
        <div className="cpl-public-cup-mark"><Trophy size={55}/><span>THE CUP</span></div>
        <div><span className="cpl-public-overline">ONE TROPHY. ALL CLUBS.</span><h2>THE <em>CPL CUP</em></h2><p>A knockout competition bringing Division A and Division B together in the pursuit of one shared trophy.</p></div>
        <div className="cpl-public-cup-number">01<span>CHAMPION</span></div>
      </section>

      <section className="cpl-public-section cpl-public-community" id="cpl-about">
        <div className="cpl-public-community-copy"><span className="cpl-public-overline">MORE THAN MATCH DAY</span><h2>Follow the game.<br/><em>Be part of it.</em></h2><p>Whether you play, support a club or simply love football, CPL gives the Chuka football community one place to follow the competition and stay connected.</p><button onClick={()=>openAccount('signup')}>Become part of CPL <ArrowRight size={17}/></button></div>
        <div className="cpl-public-community-cards"><article><Users/><b>For the fans</b><span>Follow clubs, standings, fixtures and results.</span></article><article><UserRound/><b>For the players</b><span>Build your player presence and take part in the league.</span></article></div>
      </section>
    </main>

    <footer className="cpl-public-footer"><a className="cpl-public-brand" href="#/cpl/public"><span className="cpl-public-crest"><Trophy size={20}/></span><span><b>CHUKA PREMIER LEAGUE</b><small>THE HOME OF CHUKA FOOTBALL</small></span></a><span>© {new Date().getFullYear()} Chuka Premier League</span><a href="#cpl-about">About the league <ArrowRight size={14}/></a></footer>

    {accountPrompt&&<div className="cpl-public-modal-backdrop" role="presentation" onClick={()=>setAccountPrompt('')}><section className="cpl-public-modal" role="dialog" aria-modal="true" aria-labelledby="cpl-public-modal-title" onClick={e=>e.stopPropagation()}><button className="cpl-public-modal-close" onClick={()=>setAccountPrompt('')} aria-label="Close"><X size={19}/></button><span className="cpl-public-overline">CHUKA PREMIER LEAGUE</span><h2 id="cpl-public-modal-title">{accountPrompt==='signup'?'Choose your CPL account':'CPL member login'}</h2><p>{accountPrompt==='signup'?'Create a Fan account to follow the league or a Player account to take part in the competition.':'Fan and Player sign-in will be available here. We are preparing the secure account flow.'}</p>{accountPrompt==='signup'&&<div className="cpl-public-account-choices"><button onClick={()=>{location.hash='#/cpl/account';setAccountPrompt('')}}><Users/><span><b>Fan account</b><small>Follow clubs and the competition</small></span><ChevronRight/></button><button onClick={()=>{location.hash='#/cpl/player';setAccountPrompt('')}}><UserRound/><span><b>Player account</b><small>Register and pay KSh 100 per season</small></span><ChevronRight/></button></div>}{accountPrompt==='login'&&<><div className="cpl-public-coming-soon">Access your Fan account or create one for the first time.</div><button className="cpl-public-signup" onClick={()=>{location.hash='#/cpl/account';setAccountPrompt('')}}>Open My Account <ArrowRight size={15}/></button></>}<button className="cpl-public-modal-back" onClick={()=>setAccountPrompt(accountPrompt==='signup'?'login':'signup')}>{accountPrompt==='signup'?'Already have an account? Log in':'Back to account options'}</button></section></div>}
  </div>
}
