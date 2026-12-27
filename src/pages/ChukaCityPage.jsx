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
  const active = districts.find(item=>item.id===selected) || districts[1]
  const ActiveIcon = active.icon
  const displayName = profile?.full_name || user?.displayName || user?.email?.split('@')[0] || 'Student'
  const initials = useMemo(()=>displayName.split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0]).join('').toUpperCase() || 'S',[displayName])

  if (!user) return <section className="city-gate">
    <div className="city-gate-card"><div className="city-brand-mark">CC</div><span className="city-kicker">CHUKA COMRADES · GAME WORLD</span><h1>Chuka City</h1><p>Sign in to enter the city map. Your name and email will be picked automatically from your Chuka Comrades account.</p><a href="#/my-class">Go to sign in <ArrowLeft size={16}/></a></div>
  </section>

  return <section className="city-page">
    <header className="city-topbar">
      <a className="city-back" href="#/my-class" aria-label="Back to Chuka Comrades"><ArrowLeft size={18}/><span>Chuka Comrades</span></a>
      <div className="city-title"><span className="city-live-dot"/><div><strong>CHUKA CITY</strong><small>WORLD MAP · PREVIEW</small></div></div>
      <div className="city-user"><span className="city-avatar">{initials}</span><span><strong>{displayName}</strong><small>{user.email || 'Signed-in student'}</small></span></div>
    </header>
    <div className="city-intro"><div><span className="city-kicker">YOUR WORLD IS WAITING</span><h1>Explore the city map.</h1><p>This is the world preview. Gameplay has not been enabled yet.</p></div><span className="city-preview-pill"><Compass size={15}/> MAP PREVIEW ONLY</span></div>
    <div className="city-workspace">
      <div className="city-map-panel">
        <div className="city-map-toolbar"><div><strong>CHUKA CITY · 001</strong><small>Top-down world map</small></div><span><i/> CITY GRID</span></div>
        <div className="city-map-canvas">
          <svg className="city-map-svg" viewBox="0 0 880 880" role="img" aria-label="Top-down preview map of Chuka City showing streets, city blocks, parks and landmarks">
            <defs>
              <pattern id="city-grid" width="95" height="95" patternUnits="userSpaceOnUse"><path d="M 95 0 L 0 0 0 95" fill="none" stroke="#ffffff08" strokeWidth="1"/></pattern>
              <filter id="city-glow"><feGaussianBlur stdDeviation="5" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
            </defs>
            <rect width="880" height="880" rx="20" fill="#111d25"/>
            <rect width="880" height="880" fill="url(#city-grid)"/>
            {roads.map((pos,i)=><g key={'road'+i}><rect x={pos-22} y="0" width="44" height="880" fill="#34434a"/><rect x="0" y={pos-22} width="880" height="44" fill="#34434a"/><path d={`M ${pos} 0 V 880`} stroke="#c3b98d" strokeWidth="1.5" strokeDasharray="9 12" opacity=".42"/><path d={`M 0 ${pos} H 880`} stroke="#c3b98d" strokeWidth="1.5" strokeDasharray="9 12" opacity=".42"/></g>)}
            {blocks.flat().map(({row,col,park})=>{const x=roads[col]+27,y=roads[row]+27,w=68,h=68;return park?<g key={row+'-'+col}><rect x={x} y={y} width={w} height={h} rx="8" fill="#24533e" stroke="#3f805d"/>{[0,1,2,3,4].map(n=><circle key={n} cx={x+14+(n%3)*22} cy={y+17+Math.floor(n/3)*28} r="7" fill="#4b9364"/>)}</g>:<g key={row+'-'+col}><rect x={x} y={y} width={w} height={h} rx="5" fill={['#53616a','#655d57','#4d6870','#6b6251'][(row*7+col*3)%4]} stroke="#879398" strokeOpacity=".3"/><rect x={x+8} y={y+8} width={w-16} height={h-16} rx="3" fill="#ffffff0b"/></g>})}
            <path d="M 70 815 C 200 730 190 640 330 590 S 520 470 800 420" fill="none" stroke="#2a6470" strokeWidth="18" opacity=".65"/>
            <text x="28" y="35" fill="#a8bac0" fontSize="13" letterSpacing="3">NORTH DISTRICT</text>
            <text x="30" y="855" fill="#a8bac0" fontSize="13" letterSpacing="3">SOUTH DISTRICT</text>
            {districts.map(point=>{const Icon=point.icon;return <g key={point.id} className="city-map-marker" onClick={()=>setSelected(point.id)} role="button" tabIndex="0" aria-label={'Select '+point.name} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();setSelected(point.id)}}} filter={selected===point.id?'url(#city-glow)':undefined}><circle cx={point.x} cy={point.y} r={selected===point.id?31:25} fill={selected===point.id?'#c7ff68':'#101b21'} stroke={selected===point.id?'#c7ff68':'#9fb1a8'} strokeWidth="2"/><circle cx={point.x} cy={point.y} r="5" fill="#c7ff68"/><text x={point.x} y={point.y+48} textAnchor="middle" fill="#f4f3e9" fontSize="13" fontWeight="700">{point.name}</text></g>})}
            <g transform="translate(815 65)"><circle r="25" fill="#17272e" stroke="#71858a"/><path d="M0 -16 L7 7 L0 2 L-7 7Z" fill="#c7ff68"/><text x="0" y="42" textAnchor="middle" fill="#b7c5c4" fontSize="11">N</text></g>
          </svg>
          <div className="city-map-caption"><span><i className="city-legend-road"/> Streets</span><span><i className="city-legend-park"/> Green spaces</span><span><i className="city-legend-pin"/> Landmarks</span></div>
        </div>
      </div>
      <aside className="city-side-panel">
        <div className="city-panel-heading"><span>MAP LOCATIONS</span><strong>{districts.length} places</strong></div>
        <div className="city-location-list">{districts.map(item=>{const Icon=item.icon;return <button type="button" key={item.id} className={selected===item.id?'is-selected':''} onClick={()=>setSelected(item.id)}><span className="city-location-icon"><Icon size={18}/></span><span><strong>{item.name}</strong><small>{item.type}</small></span><span className="city-location-arrow">↗</span></button>})}</div>
        <div className="city-location-detail"><span className="city-detail-kicker">SELECTED LOCATION</span><div className="city-detail-icon"><ActiveIcon size={23}/></div><h2>{active.name}</h2><span>{active.type}</span><p>{active.note}</p><div className="city-coordinates"><MapPin size={14}/> MAP SECTOR {String(districts.indexOf(active)+1).padStart(2,'0')}</div></div>
        <div className="city-map-note"><LocateFixed size={16}/><span>Map controls and city locations are in preview mode. Player movement and missions are not included.</span></div>
      </aside>
    </div>
    <footer className="city-footer"><span>CHUKA CITY 001</span><span>WORLD BUILD · PHASE 1</span><span><UserRound size={13}/> {user.email}</span></footer>
  </section>
}

export default ChukaCityPage
