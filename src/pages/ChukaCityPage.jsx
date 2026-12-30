import { useMemo, useState } from 'react'
import { ArrowLeft, Compass, MapPin, LocateFixed, Trees, GraduationCap, ShoppingBag, Building2, CarFront, Mail, UserRound } from 'lucide-react'
import './chuka-city.css'

const districts = [
  { id:'campus', name:'Chuka University', type:'Campus', x:245, y:210, icon:GraduationCap, note:'The university district' },
  { id:'town', name:'Town Centre', type:'City centre', x:490, y:350, icon:Building2, note:'The heart of Chuka City' },
  { id:'market', name:'City Market', type:'Market', x:690, y:210, icon:ShoppingBag, note:'Shops and trading streets' },
  { id:'park', name:'Green Park', type:'Park', x:245, y:555, icon:Trees, note:'Open green space' },
  { id:'garage', name:'Motor District', type:'Transport', x:705, y:555, icon:CarFront, note:'Garage and transport quarter' }
]
const roads = [110,205,300,395,490,585,680,775]
const blocks = Array.from({length:8},(_,row)=>Array.from({length:8},(_,col)=>({row,col,park:(row*3+col*5)%11===0})))

function ChukaCityPage({ user, profile }) {
  const [selected, setSelected] = useState('town')
  const [showMap, setShowMap] = useState(false)
  const [showStory, setShowStory] = useState(false)
  const active = districts.find(item=>item.id===selected) || districts[1]
  const ActiveIcon = active.icon
  const displayName = profile?.full_name || user?.displayName || user?.email?.split('@')[0] || 'Student'
  const initials = useMemo(()=>displayName.split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0]).join('').toUpperCase() || 'S',[displayName])

  if (showStory) return <main className="city-prologue">
    <div className="city-prologue-top"><a className="city-back" href="#/my-class"><ArrowLeft size={18}/> <span>Exit to Chuka Comrades</span></a><span>CHUKA CITY · THE BEGINNING</span></div>
    <article className="city-prologue-card">
      <span className="city-prologue-kicker">THE STORY OF MABWEZ</span>
      <h1>Thirty thousand shillings.<br/><em>One big expectation.</em></h1>
      <p className="city-prologue-subtitle">A new town. A new chapter. A life he has to figure out.</p>
      <div className="city-prologue-rule"><span>CHAPTER 01</span><i/></div>
      <div className="city-prologue-copy">
        <p>Mabwez comes from the interior of Kisii. Home is familiar: the people, the routines, and the family that has done its best to give him a chance at something bigger.</p>
        <p>Now he has arrived in Chuka as a university student. His parents have brought him here, placed <strong>KSh 30,000</strong> in his hands, and sent him off with one message: <em>“Make us proud.”</em></p>
        <p>To them, the money is a starting point. To Mabwez, it is everything he has to begin with. He must think about where to stay, what to eat, how to get around, how to settle into campus, make friends, keep up with school, and find opportunities.</p>
        <p>There is no one to make every decision for him. Some choices will help him move forward. Others may cost him money, time, trust, or a chance he cannot easily get back.</p>
        <p><strong>His journey is now in your hands.</strong> Help Mabwez make the KSh 30,000 count, find his place in Chuka, build relationships, face everyday student challenges, and work towards making his parents proud — without losing sight of the person he wants to become.</p>
      </div>
      <div className="city-prologue-callout"><span>YOUR STARTING POINT</span><strong>KSh 30,000</strong><small>That is all Mabwez has to begin his life in Chuka.</small></div>
      <button className="city-prologue-start" type="button" onClick={()=>{setShowStory(false);setShowMap(true)}}>ENTER CHUKA CITY <span>→</span></button>
      <p className="city-prologue-foot">Every decision shapes the journey. Make it count.</p>
    </article>
  </main>

  if (!showMap) return <main className="city-story-landing">
    <div className="city-story-shade" />
    <div className="city-story-content">
      <a className="city-story-back city-back" href="#/my-class"><ArrowLeft size={18}/><span>Back to Chuka Comrades</span></a>
      <span className="city-story-eyebrow">CHUKA CITY · A PLACE TO BELONG</span>
      <h1>Away from home,<br/><em>I found a new home.</em></h1>
      <p className="city-story-lead">A new community.</p>
      <p className="city-story-copy">I found myself in the middle of nowhere at first, and had to find my way out.<br className="city-story-desktop-break"/> Still, Chuka remains the best.</p>
      <img className="city-story-logo" src={`${import.meta.env.BASE_URL}chukalogo.png`} alt="Chuka University logo"/>
      <button className="city-story-play" type="button" onClick={()=>setShowStory(true)}><span>PLAY</span><span className="city-story-play-icon">▶</span></button>
      <span className="city-story-footnote">YOUR CITY. YOUR STORY. YOUR COMMUNITY.</span>
    </div>
  </main>

  if (!user) return <section className="city-gate">
    <div className="city-gate-card"><div className="city-brand-mark">CC</div><span className="city-kicker">CHUKA COMRADES · CITY MAP</span><h1>Chuka City</h1><p>Sign in to enter the city map. Your name and email will be picked automatically from your Chuka Comrades account.</p><a href="#/my-class">Go to sign in <ArrowLeft size={16}/></a></div>
  </section>

  return <section className="city-page">
    <header className="city-topbar">
      <a className="city-back" href="#/my-class" aria-label="Back to Chuka Comrades"><ArrowLeft size={18}/><span>Chuka Comrades</span></a>
      <div className="city-title"><span className="city-live-dot"/><div><strong>CHUKA CITY</strong><small>MABWEZ'S JOURNEY</small></div></div>
      <div className="city-user"><span className="city-avatar">{initials}</span><span><strong>{displayName}</strong><small>{user.email || 'Signed-in student'}</small></span></div>
    </header>
    <div className="city-intro"><div><span className="city-kicker">EXPLORE CHUKA</span><h1>Discover Chuka City.</h1><p>Mabwez has arrived with KSh 30,000 and a promise to fulfil. Explore the city where his story begins.</p></div><span className="city-preview-pill"><Compass size={15}/> THE JOURNEY BEGINS</span></div>
    <div className="city-workspace">
      <div className="city-map-panel">
        <div className="city-map-toolbar"><div><strong>CHUKA CITY · 001</strong><small>City overview</small></div><span><i/> MAP OVERVIEW</span></div>
        <div className="city-map-canvas">
          <svg className="city-map-svg" viewBox="0 0 880 880" role="img" aria-label="Top-down preview map of Chuka City showing streets, city blocks, parks and landmarks">
            <defs>
              <pattern id="city-grid" width="95" height="95" patternUnits="userSpaceOnUse"><path d="M 95 0 L 0 0 0 95" fill="none" stroke="#dce7df" strokeWidth="1"/></pattern>
              <filter id="city-glow"><feGaussianBlur stdDeviation="5" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
            </defs>
            <rect width="880" height="880" rx="20" fill="#e8efe9"/>
            <rect width="880" height="880" fill="url(#city-grid)"/>
            {roads.map((pos,i)=><g key={'road'+i}><rect x={pos-22} y="0" width="44" height="880" fill="#aab9ad"/><rect x="0" y={pos-22} width="880" height="44" fill="#aab9ad"/><path d={`M ${pos} 0 V 880`} stroke="#f5f7f2" strokeWidth="1.5" strokeDasharray="9 12" opacity=".42"/><path d={`M 0 ${pos} H 880`} stroke="#f5f7f2" strokeWidth="1.5" strokeDasharray="9 12" opacity=".42"/></g>)}
            {blocks.flat().map(({row,col,park})=>{const x=roads[col]+27,y=roads[row]+27,w=68,h=68;return park?<g key={row+'-'+col}><rect x={x} y={y} width={w} height={h} rx="8" fill="#d5eadb" stroke="#a4cdb0"/>{[0,1,2,3,4].map(n=><circle key={n} cx={x+14+(n%3)*22} cy={y+17+Math.floor(n/3)*28} r="7" fill="#75ad83"/>)}</g>:<g key={row+'-'+col}><rect x={x} y={y} width={w} height={h} rx="5" fill={['#b5c0b8','#c7bdb0','#a9c2bb','#c8c5ad'][(row*7+col*3)%4]} stroke="#8d9e93" strokeOpacity=".3"/><rect x={x+8} y={y+8} width={w-16} height={h-16} rx="3" fill="#ffffff70"/></g>})}
            <path d="M 70 815 C 200 730 190 640 330 590 S 520 470 800 420" fill="none" stroke="#5f9b91" strokeWidth="18" opacity=".65"/>
            <text x="28" y="35" fill="#64796d" fontSize="13" letterSpacing="3">NORTH DISTRICT</text>
            <text x="30" y="855" fill="#64796d" fontSize="13" letterSpacing="3">SOUTH DISTRICT</text>
            {districts.map(point=>{const Icon=point.icon;return <g key={point.id} className="city-map-marker" onClick={()=>setSelected(point.id)} role="button" tabIndex="0" aria-label={'Select '+point.name} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();setSelected(point.id)}}} filter={selected===point.id?'url(#city-glow)':undefined}><circle cx={point.x} cy={point.y} r={selected===point.id?31:25} fill={selected===point.id?'#16836c':'#ffffff'} stroke={selected===point.id?'#16836c':'#8da69a'} strokeWidth="2"/><circle cx={point.x} cy={point.y} r="5" fill="#16836c"/><text x={point.x} y={point.y+48} textAnchor="middle" fill="#243b2e" fontSize="13" fontWeight="700">{point.name}</text></g>})}
            <g transform="translate(815 65)"><circle r="25" fill="#f5faf6" stroke="#c5d8ca"/><path d="M0 -16 L7 7 L0 2 L-7 7Z" fill="#16836c"/><text x="0" y="42" textAnchor="middle" fill="#536b5d" fontSize="11">N</text></g>
          </svg>
          <div className="city-map-caption"><span><i className="city-legend-road"/> Streets</span><span><i className="city-legend-park"/> Green spaces</span><span><i className="city-legend-pin"/> Landmarks</span></div>
        </div>
      </div>
      <aside className="city-side-panel">
        <div className="city-panel-heading"><span>MAP LOCATIONS</span><strong>{districts.length} places</strong></div>
        <div className="city-location-list">{districts.map(item=>{const Icon=item.icon;return <button type="button" key={item.id} className={selected===item.id?'is-selected':''} onClick={()=>setSelected(item.id)}><span className="city-location-icon"><Icon size={18}/></span><span><strong>{item.name}</strong><small>{item.type}</small></span><span className="city-location-arrow">↗</span></button>})}</div>
        <div className="city-location-detail"><span className="city-detail-kicker">SELECTED LOCATION</span><div className="city-detail-icon"><ActiveIcon size={23}/></div><h2>{active.name}</h2><span>{active.type}</span><p>{active.note}</p><div className="city-coordinates"><MapPin size={14}/> MAP SECTOR {String(districts.indexOf(active)+1).padStart(2,'0')}</div></div>
        <div className="city-map-note"><LocateFixed size={16}/><span>Chuka City is the setting for Mabwez’s story. Explore the districts as the world of the game takes shape.</span></div>
      </aside>
    </div>
    <footer className="city-footer"><span>CHUKA CITY 001</span><span>WORLD BUILD · PHASE 1</span><span><UserRound size={13}/> {user.email}</span></footer>
  </section>
}

export default ChukaCityPage
