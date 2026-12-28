import {useEffect,useState} from 'react'
import {ArrowLeft,CalendarDays,CheckCircle2,Clock3,MapPin,Ticket} from 'lucide-react'
import {supabase,supabaseReady} from '../lib/supabase.js'
import QRCode from 'qrcode'
import './MyEventTicketsPage.css'
const money=v=>Number(v||0)===0?'Free':new Intl.NumberFormat('en-KE',{style:'currency',currency:'KES',maximumFractionDigits:0}).format(Number(v))
const dateText=v=>v?new Date(v).toLocaleString('en-KE',{weekday:'short',day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'}):'Date to be announced'
const refundFor=t=>{const r=t.event_ticket_orders?.event_ticket_refunds;return Array.isArray(r)?r[0]||null:r||null}
export default function MyEventTicketsPage({user}){
 const [tickets,setTickets]=useState([]),[notifications,setNotifications]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[qrImages,setQrImages]=useState({})
 useEffect(()=>{
  let active=true
  async function load(){
   if(!user||!supabaseReady||!supabase){setLoading(false);return}
   const params=new URLSearchParams(location.search),reference=params.get('reference')||params.get('trxref')
   if(params.get('event_ticket_payment')==='1'&&reference){
    try{
     const {data,error:invoke}=await supabase.functions.invoke('chuka-events-ticketing',{body:{action:'verify_ticket_purchase',reference}})
     if(invoke)throw invoke
     if(!data?.success)throw new Error(data?.error||'Payment confirmation is still pending.')
     if(active)setNotice('Payment confirmed. Your event ticket has been added below.')
     history.replaceState({},document.title,location.pathname+'#/events/tickets')
    }catch(e){if(active)setError((e.message||'Could not confirm ticket payment.')+' Do not pay again; refresh this page shortly.')}
   }
   const {data:updates}=await supabase.from('event_notifications').select('id,title,body,created_at,events(title)').eq('recipient_id',user.uid).order('created_at',{ascending:false}).limit(30);
   if(active)setNotifications(updates||[]);
   const {data,error:invoke}=await supabase.functions.invoke('chuka-events-ticketing',{body:{action:'my_tickets'}})
   if(!active)return
   if(invoke)setError(invoke.message||'Could not load your tickets.')
   else if(data?.success)setTickets(data.tickets||[])
   else setError(data?.error||'Could not load your tickets.')
   setLoading(false)
  }
  load()
  return()=>{active=false}
 },[user?.uid])
 useEffect(()=>{let active=true;Promise.all(tickets.map(async t=>[t.ticket_code,await QRCode.toDataURL(t.ticket_code,{width:220,margin:1,errorCorrectionLevel:'M'})])).then(entries=>{if(active)setQrImages(Object.fromEntries(entries))}).catch(()=>{});return()=>{active=false}},[tickets])
 return <div className="met-page">
  <header className="met-header"><a href="#/events"><ArrowLeft size={17}/> Chuka Events</a><b><Ticket size={19}/> MY TICKETS</b><span>CHUKA COMRADES</span></header>
  <main className="met-main">
   <section className="met-hero"><div><small>YOUR EVENT PASSES</small><h1>Tickets that get<br/><em>you there.</em></h1><p>Keep your event bookings together. Each ticket has its own unique reference for entry verification.</p></div><Ticket size={62}/></section>
   {notice&&<p className="met-notice"><CheckCircle2 size={17}/>{notice}</p>}
   {error&&<p className="met-error">{error}</p>}
   {user&&notifications.length>0&&<section className="met-updates"><div className="met-updates-heading"><small>EVENT COMMUNICATIONS</small><h2>Updates from your organisers</h2></div>{notifications.map(n=><article key={n.id}><b>{n.title}</b><small>{n.events?.title||'Chuka event'} · {new Date(n.created_at).toLocaleString('en-KE',{dateStyle:'medium',timeStyle:'short'})}</small><p>{n.body}</p></article>)}</section>}
   {!user?<section className="met-empty"><h2>Sign in to view your tickets</h2><p>Your bookings are connected to your Chuka Comrades account.</p><a href="#/my-class">Sign in</a></section>:loading?<section className="met-empty">Loading your tickets…</section>:tickets.length===0?<section className="met-empty"><Ticket size={38}/><h2>No tickets yet</h2><p>When you book an event, your tickets will appear here.</p><a href="#/events">Discover events</a></section>:<section className="met-list"><div className="met-list-heading"><div><small>YOUR BOOKINGS</small><h2>{tickets.length} {tickets.length===1?'ticket':'tickets'}</h2></div><a href="#/events">Find events</a></div>{tickets.map(t=><article className="met-ticket" key={t.id}><div className="met-ticket-art">{t.events?.poster_url?<img src={t.events.poster_url} alt=""/>:<Ticket size={30}/>}</div><div className="met-ticket-body"><span className={'met-ticket-status '+(t.events?.status==='cancelled'?'cancelled':t.status)}>{t.events?.status==='cancelled'?'event cancelled':t.status}</span><h3>{t.events?.title||'Chuka event'}</h3><p><CalendarDays size={14}/>{dateText(t.events?.starts_at)}</p><p><MapPin size={14}/>{t.events?.venue||'Chuka'}</p><div className="met-ticket-type">{t.event_ticket_types?.name||'General Admission'} · {money(t.event_ticket_types?.price_kes)}</div>{refundFor(t)&&<small className={'met-refund-status '+refundFor(t).status}>Refund {refundFor(t).status.replaceAll('-',' ')} · {money(Number(refundFor(t).amount_subunits||0)/100)}</small>}{t.events?.status==='cancelled'?<div className="met-ticket-qr met-ticket-invalid"><div><strong>Event cancelled</strong><span>This ticket is no longer valid for entry. Check the event updates above for refund information.</span></div></div>:t.status==='cancelled'?<div className="met-ticket-qr met-ticket-invalid"><div><strong>Ticket cancelled</strong><span>This ticket cannot be used for entry.</span></div></div>:t.status==='redeemed'?<div className="met-ticket-qr met-ticket-used"><div><strong>Already checked in</strong><span>This ticket has already been redeemed at the event.</span></div></div>:<div className="met-ticket-qr">{qrImages[t.ticket_code]?<img src={qrImages[t.ticket_code]} alt={'QR entry pass for '+t.ticket_code}/>:<span>Preparing secure QR pass…</span>}<div><small>SCAN AT EVENT ENTRY</small><strong>{t.ticket_code}</strong><span>Show this QR code to the event organiser.</span></div></div>}</div></article>)}</section>}
   <p className="met-footer-note">Your QR pass contains only your unique ticket code. Keep it private and show it only to the event organiser at the entrance.</p>
  </main>
 </div>
}
