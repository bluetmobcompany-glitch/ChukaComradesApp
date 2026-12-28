import {useCallback,useEffect,useMemo,useState} from 'react'
import {ArrowLeft,Download,RefreshCw,TrendingUp,Ticket,Users,Wallet,RotateCcw} from 'lucide-react'
import {supabase} from '../lib/supabase.js'
import './EventsOrganizerReportsPage.css'
const money=n=>'KSh '+(Number(n||0)/100).toLocaleString('en-KE',{minimumFractionDigits:2,maximumFractionDigits:2})
const csvCell=v=>'"'+String(v??'').replaceAll('"','""')+'"'
export default function EventsOrganizerReportsPage({user}){
 const eventId=new URLSearchParams(location.hash.split('?')[1]||'').get('event_id')||''
 const [event,setEvent]=useState(null),[orders,setOrders]=useState([]),[refunds,setRefunds]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState('')
 const refresh=useCallback(async()=>{
  if(!user||!eventId||!supabase){setLoading(false);return}
  setLoading(true);setError('')
  const {data,error:e}=await supabase.functions.invoke('chuka-events-ticketing',{body:{action:'event_report',event_id:eventId}})
  if(e||!data?.success){setError(data?.error||e?.message||'Could not load event report.');setLoading(false);return}
  setEvent(data.event);setOrders(data.orders||[]);setRefunds(data.refunds||[]);setLoading(false)
 },[user?.uid,eventId])
 useEffect(()=>{refresh()},[refresh])
 const stats=useMemo(()=>{
  const gross=orders.filter(o=>['paid','refund_pending','refunded'].includes(o.status)).reduce((s,o)=>s+Number(o.amount_subunits||0),0)
  const processed=refunds.filter(r=>r.status==='processed').reduce((s,r)=>s+Number(r.amount_subunits||0),0)
  const tickets=orders.reduce((s,o)=>s+(['paid','free','refund_pending','refunded'].includes(o.status)?Number(o.quantity||0):0),0)
  const checked=orders.reduce((s,o)=>s+(o.event_tickets||[]).filter(t=>t.status==='redeemed').length,0)
  const revenue=gross-processed
  return{gross,processed,revenue,tickets,checked,orders:orders.filter(o=>['paid','refund_pending','refunded'].includes(o.status)).length}
 },[orders,refunds])
 const byType=useMemo(()=>{const map=new Map();for(const o of orders){const name=o.event_ticket_types?.name||'General Admission',v=map.get(name)||{name,tickets:0,revenue:0};if(['paid','free','refund_pending','refunded'].includes(o.status)){v.tickets+=Number(o.quantity||0);if(['paid','refund_pending','refunded'].includes(o.status))v.revenue+=Number(o.amount_subunits||0)}map.set(name,v)}return [...map.values()]},[orders])
 async function requestRefund(order){
  const reason=window.prompt('Reason for this full-order refund (all tickets must be unused):','Event cancellation / organiser-approved refund');if(reason===null)return
  if(!window.confirm('Send a full refund of '+money(order.amount_subunits)+' for '+order.buyer_name+'?'))return
  setBusy(order.id);setError('');setNotice('')
  try{const {data,error:e}=await supabase.functions.invoke('chuka-events-ticketing',{body:{action:'request_refund',order_id:order.id,reason}});if(e)throw e;if(!data?.success)throw new Error(data?.error||'Refund request failed.');setNotice(data.needs_status_check?'Refund saved; checking its Paystack status. Do not submit another refund.':'Refund submitted to Paystack. Status: '+(data.refund?.status||'pending')+'.');await refresh()}
  catch(e){setError(e.message||'Could not request refund.')}finally{setBusy('')}
 }
 async function syncRefund(refund){
  setBusy(refund.id);setError('')
  try{const {data,error:e}=await supabase.functions.invoke('chuka-events-ticketing',{body:{action:'sync_refund',refund_reference:refund.refund_reference}});if(e)throw e;if(!data?.success)throw new Error(data?.error||'Could not refresh refund status.');setNotice('Refund status updated: '+data.refund.status+'.');await refresh()}
  catch(e){setError(e.message||'Could not refresh refund status.')}finally{setBusy('')}
 }
 function exportCsv(){
  const rows=[['Order reference','Buyer','Email','Ticket type','Quantity','Amount KES','Status','Created at','Checked in']]
  for(const o of orders)rows.push([o.reference,o.buyer_name,o.buyer_email,o.event_ticket_types?.name||'General Admission',o.quantity,(Number(o.amount_subunits||0)/100).toFixed(2),o.status,o.created_at,(o.event_tickets||[]).filter(t=>t.status==='redeemed').length])
  const blob=new Blob([rows.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='chuka-event-sales-'+(event?.slug||eventId)+'.csv';a.click();URL.revokeObjectURL(url)
 }
 if(loading)return <main className="eor-page"><p className="eor-empty">Loading event report…</p></main>
 if(!event)return <main className="eor-page"><p className="eor-empty">{error||'Event not found.'}</p><a href="#/events/manage">Back to organiser workspace</a></main>
 return <main className="eor-page">
  <header className="eor-header"><a href="#/events/manage"><ArrowLeft size={16}/> Organiser workspace</a><b>EVENT PERFORMANCE</b><button onClick={refresh}><RefreshCw size={15}/> Refresh</button></header>
  <section className="eor-hero"><small>EVENT REPORT</small><h1>{event.title}</h1><p>{event.venue} · {new Date(event.starts_at).toLocaleString('en-KE',{dateStyle:'medium',timeStyle:'short'})}</p><div><button onClick={exportCsv}><Download size={15}/> Export sales CSV</button><a href={'#/events/checkin?event_id='+encodeURIComponent(event.id)}>Open entry scanner</a></div></section>
  {error&&<p className="eor-alert error">{error}</p>}{notice&&<p className="eor-alert">{notice}</p>}
  <section className="eor-metrics"><article><Wallet/><strong>{money(stats.revenue)}</strong><span>Net sales after processed refunds</span></article><article><TrendingUp/><strong>{money(stats.gross)}</strong><span>Gross paid ticket sales</span></article><article><Ticket/><strong>{stats.tickets}</strong><span>Tickets issued</span></article><article><Users/><strong>{stats.checked}</strong><span>Guests checked in</span></article><article><TrendingUp/><strong>{Number(event.views_count||0).toLocaleString('en-KE')}</strong><span>Event page views</span></article></section>
  <section className="eor-panel"><div className="eor-panel-head"><div><small>SALES BREAKDOWN</small><h2>Ticket performance</h2></div></div><div className="eor-table-wrap"><table><thead><tr><th>Ticket type</th><th>Tickets</th><th>Gross sales</th></tr></thead><tbody>{byType.map(t=><tr key={t.name}><td>{t.name}</td><td>{t.tickets}</td><td>{money(t.revenue)}</td></tr>)}</tbody></table></div></section>
  <section className="eor-panel"><div className="eor-panel-head"><div><small>DAILY PERFORMANCE · EAT</small><h2>Sales by day</h2></div></div><div className="eor-table-wrap"><table><thead><tr><th>Date</th><th>Orders</th><th>Tickets</th><th>Gross sales</th></tr></thead><tbody>{byDay.map(d=><tr key={d.day}><td>{d.day}</td><td>{d.orders}</td><td>{d.tickets}</td><td>{money(d.revenue)}</td></tr>)}</tbody></table></div>{!byDay.length&&<p className="eor-empty">No paid sales yet.</p>}</section>
  <section className="eor-panel"><div className="eor-panel-head"><div><small>ORDERS</small><h2>Ticket sales</h2></div><span>{stats.orders} paid orders</span></div><div className="eor-table-wrap"><table><thead><tr><th>Buyer</th><th>Tickets</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead><tbody>{orders.map(o=><tr key={o.id}><td><b>{o.buyer_name}</b><small>{o.buyer_email}</small></td><td>{o.quantity} · {o.event_ticket_types?.name||'General Admission'}</td><td>{money(o.amount_subunits)}</td><td><span className={'eor-status '+o.status}>{o.status.replace('_',' ')}</span></td><td>{o.status==='paid'&&(o.event_tickets||[]).every(t=>t.status==='valid')?<button className="eor-refund" disabled={!!busy} onClick={()=>requestRefund(o)}>{busy===o.id?'Submitting…':<><RotateCcw size={13}/> Full refund</>}</button>:<span className="eor-muted">{o.status==='paid'?'Ticket already used':'—'}</span>}</td></tr>)}</tbody></table></div></section>
  <section className="eor-panel"><div className="eor-panel-head"><div><small>REFUND TRACKING</small><h2>Refunds</h2></div><span>{money(stats.processed)} processed</span></div>{!refunds.length?<p className="eor-empty">No refunds have been requested.</p>:<div className="eor-refund-list">{refunds.map(r=><article key={r.id}><div><b>{money(r.amount_subunits)} · {r.status}</b><small>{r.reason||'Organiser refund'} · {r.order_reference}</small></div>{r.status!=='processed'&&<button disabled={!!busy} onClick={()=>syncRefund(r)}>{busy===r.id?'Checking…':'Refresh status'}</button>}</article>)}</div>}<p className="eor-footnote">Only full-order refunds for unused tickets are available. Paystack controls the refund processing timeline; processed refunds may take up to 10 business days to reach the buyer.</p></section>
 </main>
}
