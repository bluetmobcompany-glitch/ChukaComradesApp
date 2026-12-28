import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, CalendarDays, Clock3, MapPin, Search, Share2, Ticket, X, Sparkles, Flame, SlidersHorizontal, ExternalLink } from 'lucide-react'
import { supabase, supabaseReady } from '../lib/supabase.js'
import './EventsPage.css'

const CATEGORIES = [
  'Music, parties & entertainment','Sports & gaming','Academic & career','Business & entrepreneurship',
  'Church & religious','Clubs & social meetups','Food, offers & promotions','Conferences & workshops',
  'Community & charity'
]
const money = value => Number(value || 0) === 0 ? 'Free' : new Intl.NumberFormat('en-KE',{style:'currency',currency:'KES',maximumFractionDigits:0}).format(Number(value))
const dateText = value => new Date(value).toLocaleDateString('en-KE',{weekday:'short',day:'numeric',month:'short'})
const timeText = value => new Date(value).toLocaleTimeString('en-KE',{hour:'numeric',minute:'2-digit'})
const weekendRange = () => {
  const now = new Date()
  const day = now.getDay()
  const toSaturday = day === 0 ? -1 : (6 - day + 7) % 7
  const start = new Date(now); start.setDate(now.getDate() + toSaturday); start.setHours(0,0,0,0)
  const end = new Date(start); end.setDate(start.getDate()+2); end.setHours(23,59,59,999)
  return [start,end]
}

export default function EventsPage({ user }) {
  const [events,setEvents] = useState([])
  const [loading,setLoading] = useState(true)
  const [error,setError] = useState('')
  const [search,setSearch] = useState('')
  const [category,setCategory] = useState('All')
  const [place,setPlace] = useState('All')
  const [dateFilter,setDateFilter] = useState('All')
  const [priceFilter,setPriceFilter] = useState('All')
  const [sort,setSort] = useState('for-you')
  const [selected,setSelected] = useState(null)
  const [ticketTypes,setTicketTypes] = useState([])
  const [ticketTypeId,setTicketTypeId] = useState('')
  const [quantity,setQuantity] = useState(1)
  const [buyerName,setBuyerName] = useState(user?.displayName || '')
  const [booking,setBooking] = useState(false)
  const [bookingError,setBookingError] = useState('')

  useEffect(() => {
    let active = true
    async function loadEvents() {
      if (!supabaseReady || !supabase) { setLoading(false); setError('Events are temporarily unavailable. Please try again later.'); return }
      setLoading(true); setError('')
      const { data, error:queryError } = await supabase.from('events')
        .select('id,title,slug,description,category,location_scope,venue,starts_at,ends_at,poster_url,organizer_name,organizer_type,ticket_price_kes,is_free,views_count,status,refund_policy,refund_deadline,refund_percent,refund_terms')
        .eq('status','published')
        .gte('starts_at',new Date().toISOString())
        .order('starts_at',{ascending:true})
        .limit(100)
      if (!active) return
      if (queryError) setError('We could not load events right now. Please refresh in a moment.')
      else setEvents(data || [])
      setLoading(false)
    }
    loadEvents()
    return () => { active = false }
  },[])

  useEffect(() => {
    const match = window.location.hash.match(/^#\/events\/([^/?]+)/)
    if (match && events.length) { const event=events.find(item=>item.slug===decodeURIComponent(match[1])); if(event) openEvent(event) }
  },[events])

  useEffect(() => { if(user?.displayName&&!buyerName) setBuyerName(user.displayName) },[user?.uid,user?.displayName])

  const filtered = useMemo(() => {
    let list = events.filter(event => {
      const haystack = [event.title,event.description,event.venue,event.organizer_name].join(' ').toLowerCase()
      if (search && !haystack.includes(search.toLowerCase())) return false
      if (category !== 'All' && event.category !== category) return false
      if (place === 'Campus' && !['campus','both'].includes(event.location_scope)) return false
      if (place === 'Chuka town' && !['town','both'].includes(event.location_scope)) return false
      if (priceFilter === 'Free' && !event.is_free) return false
      if (priceFilter === 'Paid' && event.is_free) return false
      const start = new Date(event.starts_at)
      const now = new Date()
      if (dateFilter === 'Today' && start.toDateString() !== now.toDateString()) return false
      if (dateFilter === 'This weekend') {
        const [from,to] = weekendRange()
        if (start < from || start > to) return false
      }
      return true
    })
    if (sort === 'trending') list = [...list].sort((a,b)=>(b.views_count||0)-(a.views_count||0) || new Date(a.starts_at)-new Date(b.starts_at))
    return list
  },[events,search,category,place,dateFilter,priceFilter,sort])

  async function openEvent(event) {
    setSelected(event); setTicketTypes([]); setTicketTypeId(''); setQuantity(1); setBookingError('')
    window.history.replaceState({},'',`#${event.slug ? '/events/'+encodeURIComponent(event.slug) : '/events'}`)
    if (supabaseReady && supabase) {
      const {data,error:ticketError}=await supabase.from('event_ticket_types').select('id,name,description,price_kes,quantity_total,quantity_sold,quantity_reserved').eq('event_id',event.id).eq('is_active',true).order('created_at',{ascending:true})
      if (ticketError) setBookingError('Ticket options could not be loaded. Please try again.')
      else { setTicketTypes(data||[]); setTicketTypeId(data?.find(t=>t.quantity_total==null||t.quantity_total-t.quantity_sold-t.quantity_reserved>0)?.id||data?.[0]?.id||'') }
    }
  }
  function closeEvent() {
    setSelected(null); setTicketTypes([]); setBookingError('')
    window.history.replaceState({},'','#/events')
  }
  async function bookTickets() {
    if (!user) { setBookingError('Sign in to Chuka Comrades before booking a ticket.'); return }
    if (!ticketTypeId) { setBookingError('Choose an available ticket type.'); return }
    if (!buyerName.trim()) { setBookingError('Enter the name for your ticket booking.'); return }
    setBooking(true); setBookingError('')
    try {
      const {data,error:invoke}=await supabase.functions.invoke('chuka-events-ticketing',{body:{action:'purchase_ticket',ticket_type_id:ticketTypeId,quantity:Number(quantity),buyer_name:buyerName.trim()}})
      if (invoke) throw invoke
      if (!data?.success) throw new Error(data?.error||'Could not complete ticket booking.')
      if (data.authorization_url) { window.location.assign(data.authorization_url); return }
      window.location.hash='#/events/tickets'
    } catch (e) { setBookingError(e.message||'Ticket booking failed. Please try again.') }
    finally { setBooking(false) }
  }

  async function shareEvent(event) {
    const url = `${window.location.origin}${window.location.pathname}#/events/${encodeURIComponent(event.slug || event.id)}`
    const shareData = {title:event.title,text:`Check out ${event.title} on Chuka Events`,url}
    try {
      if (navigator.share) await navigator.share(shareData)
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(url); window.alert('Event link copied. Share it with your friends.') }
      else window.prompt('Copy this event link',url)
    } catch (e) { if (e?.name !== 'AbortError') window.prompt('Copy this event link',url) }
  }

  return <div className="events-page">
    <header className="events-header">
      <a className="events-back" href="#/my-class"><ArrowLeft size={17}/> Chuka Comrades</a>
      <a className="events-wordmark" href="#/events"><span className="events-mark"><CalendarDays size={20}/></span><span><small>CHUKA</small><b>EVENTS</b></span></a>
      <div className="events-header-actions"><a href="#/events/tickets">My tickets</a><a className="events-organise-link" href="#/events/manage">Organise an event</a></div>
    </header>
    <main className="events-main">
      <section className="events-hero">
        <div className="events-hero-copy">
          <span className="events-eyebrow"><Sparkles size={14}/> YOUR NEXT EXPERIENCE STARTS HERE</span>
          <h1>Find your <em>next</em><br/>great experience.</h1>
          <p>Discover what's happening at Chuka University and around Chuka town. Find your people, make plans and show up.</p>
          <div className="events-hero-pills"><span><MapPin size={14}/> Campus + Chuka town</span><span><Ticket size={14}/> Free & paid tickets</span></div>
        </div>
        <div className="events-hero-art" aria-hidden="true"><div className="events-art-ring ring-one"/><div className="events-art-ring ring-two"/><div className="events-art-core"><CalendarDays size={45}/></div><span className="events-art-tag tag-one">🎶 Live music</span><span className="events-art-tag tag-two">⚽ Game day</span><span className="events-art-tag tag-three">🎓 Campus life</span></div>
      </section>

      <section className="events-discovery">
        <div className="events-heading"><div><span className="events-eyebrow dark">DISCOVER WHAT'S HAPPENING</span><h2>Events around you</h2><p>Public events across campus and Chuka town.</p></div><span className="events-count">{filtered.length} {filtered.length===1?'event':'events'}</span></div>
        <div className="events-sort-tabs">
          <button className={sort==='for-you'?'active':''} onClick={()=>setSort('for-you')}><Sparkles size={16}/> For You</button>
          <button className={sort==='trending'?'active':''} onClick={()=>setSort('trending')}><Flame size={16}/> Trending</button>
        </div>
        <label className="events-search"><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search events, venues or organisers…"/></label>
        <div className="events-filter-row">
          <label><MapPin size={15}/><select value={place} onChange={e=>setPlace(e.target.value)}><option>All</option><option>Campus</option><option>Chuka town</option></select></label>
          <label><CalendarDays size={15}/><select value={dateFilter} onChange={e=>setDateFilter(e.target.value)}><option>All</option><option>Today</option><option>This weekend</option></select></label>
          <label><Ticket size={15}/><select value={priceFilter} onChange={e=>setPriceFilter(e.target.value)}><option>All</option><option>Free</option><option>Paid</option></select></label>
          <label className="events-category-filter"><SlidersHorizontal size={15}/><select value={category} onChange={e=>setCategory(e.target.value)}><option value="All">All categories</option>{CATEGORIES.map(item=><option key={item}>{item}</option>)}</select></label>
        </div>
        <div className="events-category-chips"><button className={category==='All'?'active':''} onClick={()=>setCategory('All')}>All events</button>{CATEGORIES.map(item=><button key={item} className={category===item?'active':''} onClick={()=>setCategory(category===item?'All':item)}>{item}</button>)}</div>
        {error&&<div className="events-message error">{error}</div>}
        {loading?<div className="events-empty"><span className="events-spinner"/><p>Finding events around Chuka…</p></div>:filtered.length===0?<div className="events-empty"><CalendarDays size={38}/><h3>No events match your filters</h3><p>Try another category or check back soon as organisers add new events.</p><button onClick={()=>{setSearch('');setCategory('All');setPlace('All');setDateFilter('All');setPriceFilter('All')}}>Clear filters</button></div>:<div className="events-grid">{filtered.map(event=><article className="events-card" key={event.id}>
          <button className="events-poster" onClick={()=>openEvent(event)} aria-label={`View ${event.title}`}>{event.poster_url?<img src={event.poster_url} alt={`${event.title} poster`}/>:<span className="events-poster-placeholder"><CalendarDays size={34}/><b>CHUKA EVENTS</b></span>}<span className="events-poster-date">{dateText(event.starts_at)}</span></button>
          <div className="events-card-body"><div className="events-card-topline"><span>{event.category}</span><b className={event.is_free?'free':'paid'}>{money(event.ticket_price_kes)}</b></div><button className="events-card-title" onClick={()=>openEvent(event)}>{event.title}</button><div className="events-card-meta"><span><Clock3 size={14}/>{timeText(event.starts_at)}</span><span><MapPin size={14}/>{event.venue || (event.location_scope==='town'?'Chuka town':'Chuka University')}</span></div><div className="events-card-footer"><span>{event.organizer_name || 'Event organiser'}</span><button onClick={()=>shareEvent(event)} aria-label="Share event"><Share2 size={16}/></button></div></div>
        </article>)}</div>}
      </section>
    </main>
    <footer className="events-footer"><span>Chuka Events · Discover. Connect. Experience.</span><span>Public event listings · Ticket booking inside Chuka Comrades</span></footer>
    {selected&&<div className="events-modal-backdrop" onClick={closeEvent}><section className="events-modal" onClick={e=>e.stopPropagation()}>
      <button className="events-modal-close" onClick={closeEvent} aria-label="Close event details"><X size={19}/></button>
      {selected.poster_url?<img className="events-modal-poster" src={selected.poster_url} alt={`${selected.title} poster`}/>:<div className="events-modal-placeholder"><CalendarDays size={42}/></div>}
      <div className="events-modal-content"><span className="events-eyebrow dark">{selected.category}</span><h2>{selected.title}</h2><div className="events-modal-facts"><span><CalendarDays size={16}/>{dateText(selected.starts_at)}</span><span><Clock3 size={16}/>{timeText(selected.starts_at)}</span><span><MapPin size={16}/>{selected.venue || 'Chuka'}</span></div><p>{selected.description || 'More event information will be shared by the organiser.'}</p><div className="events-modal-organiser"><span>Organised by</span><b>{selected.organizer_name || 'Event organiser'}</b></div><section className="events-refund-policy"><b>Ticket refund policy</b><p>{selected.refund_policy==='full_before_deadline'?'Full refunds are available before '+(selected.refund_deadline?new Date(selected.refund_deadline).toLocaleString('en-KE',{dateStyle:'medium',timeStyle:'short'}):'the event is cancelled')+'.':selected.refund_policy==='partial'?(selected.refund_percent||50)+'% refund for eligible unused tickets'+(selected.refund_deadline?' before '+new Date(selected.refund_deadline).toLocaleString('en-KE',{dateStyle:'medium',timeStyle:'short'}):'')+'.':selected.refund_policy==='organiser_approval'?'Refunds are issued when approved by the organiser. If the organiser cancels the event, eligible unused paid orders are refunded in full.':selected.refund_policy==='custom'?(selected.refund_terms||'Custom refund terms apply. Contact the organiser for details.'):'Tickets are non-refundable.'}</p><small>Refunds can only be processed for paid orders with unused tickets. Paystack processing times apply.</small></section><div className="events-ticket-booking"><div className="events-ticket-heading"><div><b>Choose your ticket</b><small>Secure your place at this event.</small></div><button onClick={()=>shareEvent(selected)}><Share2 size={15}/> Share</button></div>{bookingError&&<p className="events-booking-error">{bookingError}</p>}{ticketTypes.length===0?<p className="events-ticket-unavailable">{bookingError?'':'No ticket options are available for this event yet.'}</p>:<><label>Ticket type<select value={ticketTypeId} onChange={e=>setTicketTypeId(e.target.value)}>{ticketTypes.map(t=>{const left=t.quantity_total==null?null:Math.max(0,t.quantity_total-t.quantity_sold-t.quantity_reserved);return <option key={t.id} value={t.id} disabled={left===0}>{t.name} · {money(t.price_kes)}{left===0?' · Sold out':left!==null?` · ${left} left`:''}</option>})}</select></label><div className="events-booking-fields"><label>Your name<input value={buyerName} onChange={e=>setBuyerName(e.target.value)} placeholder="Name on ticket" maxLength={120}/></label><label>Quantity<input type="number" min="1" max="10" value={quantity} onChange={e=>setQuantity(Math.max(1,Math.min(10,Number(e.target.value)||1)))}/></label></div><div className="events-booking-total"><span>{quantity} × {money(ticketTypes.find(t=>t.id===ticketTypeId)?.price_kes||0)}</span><b>{money((ticketTypes.find(t=>t.id===ticketTypeId)?.price_kes||0)*quantity)}</b></div><button className="events-book" onClick={bookTickets} disabled={booking||!ticketTypeId||ticketTypes.every(t=>t.quantity_total!=null&&t.quantity_total-t.quantity_sold-t.quantity_reserved<=0)}>{booking?'Preparing checkout…':(ticketTypes.find(t=>t.id===ticketTypeId)?.price_kes||0)>0?'Continue to secure payment':'Reserve free ticket'}</button><small className="events-ticket-note">For paid tickets, the organiser receives their payout through Paystack. Chuka Comrades retains 5%; payment processing fees are charged to the organiser.</small></>}</div></div>
    </section></div>}
  </div>
}
