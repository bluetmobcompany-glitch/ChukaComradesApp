import { useEffect, useMemo, useState } from 'react'
import type { User } from 'firebase/auth'
import { MessageCircle, ShoppingBag, Store, Send, CheckCircle2, Clock3, ExternalLink } from 'lucide-react'
import { supabase } from '../lib/supabase'
import './SokoBusinessWorkspace.css'

type Provider={id:string;owner_id:string;display_name:string;description:string;category:string;location:string;logo_url:string|null;website_slug:string|null;whatsapp:string;phone:string|null}
type Service={id:string;provider_id:string;owner_id:string;title:string;description:string;category:string;price_type:string;price_kes:number|null;image_url:string|null;status:string}
type Order={id:string;provider_id:string;owner_id:string;customer_id:string;customer_name:string;item_title:string;quantity:number;unit_price_kes:number|null;total_kes:number|null;customer_note:string;payment_method:'direct'|'paystack';payment_status:string;status:string;created_at:string}
type Thread={id:string;provider_id:string;owner_id:string;customer_id:string;customer_name:string;subject:string;created_at:string}
type Msg={id:string;thread_id:string;sender_id:string;body:string;created_at:string}

export default function SokoBusinessWorkspace({user}:{user:User}){
 const [providers,setProviders]=useState<Provider[]>([])
 const [services,setServices]=useState<Service[]>([])
 const [orders,setOrders]=useState<Order[]>([])
 const [threads,setThreads]=useState<Thread[]>([])
 const [messages,setMessages]=useState<Msg[]>([])
 const [selectedThread,setSelectedThread]=useState<Thread|null>(null)
 const [message,setMessage]=useState('')
 const [busy,setBusy]=useState(false)
 const [notice,setNotice]=useState('')
 const [error,setError]=useState('')
 const [orderItem,setOrderItem]=useState<Service|null>(null)
 const [quantity,setQuantity]=useState(1)
 const [note,setNote]=useState('')
 const [payment,setPayment]=useState<'direct'|'paystack'>('direct')
 const [tab,setTab]=useState<'stores'|'orders'|'purchases'|'support'>('stores')
 const mine=useMemo(()=>providers.find(p=>p.owner_id===user.uid)||null,[providers,user.uid])
 async function load(){
  if(!supabase)return
  const [p,s,o,t]=await Promise.all([
   supabase.from('soko_provider_profiles').select('id,owner_id,display_name,description,category,location,logo_url,website_slug,whatsapp,phone').eq('status','active').limit(200),
   supabase.from('soko_service_listings').select('id,provider_id,owner_id,title,description,category,price_type,price_kes,image_url,status').eq('status','active').limit(500),
   supabase.from('soko_orders').select('*').order('created_at',{ascending:false}).limit(100),
   supabase.from('soko_support_threads').select('*').order('updated_at',{ascending:false}).limit(100)
  ])
  const e=p.error||s.error||o.error||t.error
  if(e){setError(e.message);return}
  setProviders((p.data||[]) as Provider[]);setServices((s.data||[]) as Service[])
  setOrders((o.data||[]) as Order[]);setThreads((t.data||[]) as Thread[])
 }
 useEffect(()=>{void load()},[user.uid])
 useEffect(()=>{
  const params=new URLSearchParams(window.location.search)
  const reference=params.get('reference')||params.get('trxref')
  if(params.get('soko_order_payment')!=='1'||!reference||!supabase)return
  let active=true
  ;(async()=>{
   setBusy(true)
   const {data,error:e}=await supabase.functions.invoke('soko-paystack',{body:{action:'verify_order',reference}})
   if(!active)return
   if(e||!data?.success)setError(data?.error||e?.message||'We could not verify this payment yet. Do not pay again; contact the business.')
   else setNotice('Paystack payment confirmed. Your order is marked as paid.')
   window.history.replaceState({},document.title,window.location.pathname+'#/soko')
   await load();setBusy(false)
  })()
  return()=>{active=false}
 },[user.uid])
 async function placeOrder(){
  if(!supabase||!orderItem)return
  const provider=providers.find(p=>p.id===orderItem.provider_id)
  if(!provider)return
  setBusy(true);setError('')
  const total=orderItem.price_type==='fixed'&&orderItem.price_kes!=null?Number(orderItem.price_kes)*quantity:null
  const {data:created,error:e}=await supabase.from('soko_orders').insert({provider_id:provider.id,owner_id:provider.owner_id,customer_id:user.uid,customer_name:user.displayName||user.email||'Chuka customer',customer_phone:null,item_id:orderItem.id,item_title:orderItem.title,quantity,unit_price_kes:orderItem.price_kes,total_kes:total,customer_note:note,fulfilment:'service',payment_method:payment,payment_status:payment==='paystack'?'pending':'unpaid'}).select('id').single()
  if(e){setError(e.message);setBusy(false);return}
  setOrderItem(null);setNote('');await load()
  if(payment==='paystack'){
   const {data:checkout,error:checkoutError}=await supabase.functions.invoke('soko-paystack',{body:{action:'initialize_order',order_id:created.id}})
   if(checkoutError||!checkout?.authorization_url){setError(checkout?.error||checkoutError?.message||'Could not start Paystack checkout. Your order is saved; choose direct payment or retry.');setBusy(false);return}
   window.location.assign(checkout.authorization_url);return
  }
  setNotice('Order request sent. The business will contact you to confirm payment and fulfilment.')
  setBusy(false)
 }
 async function changeOrder(order:Order,status:Order['status']){
  if(!supabase)return
  const {error:e}=await supabase.from('soko_orders').update({status,updated_at:new Date().toISOString()}).eq('id',order.id).eq('owner_id',user.uid)
  if(e)setError(e.message);else setOrders(rows=>rows.map(x=>x.id===order.id?{...x,status}:x))
 }
 async function openSupport(provider:Provider){
  if(!supabase)return
  setBusy(true);setError('')
  const {data,error:e}=await supabase.from('soko_support_threads').upsert({provider_id:provider.id,owner_id:provider.owner_id,customer_id:user.uid,customer_name:user.displayName||user.email||'Chuka customer',subject:'Customer enquiry'},{onConflict:'provider_id,customer_id'}).select('*').single()
  if(e)setError(e.message);else{if(window.location.hash.startsWith('#/soko/store/'))window.location.hash='#/soko';setSelectedThread(data as Thread);setTab('support');await loadMessages(data.id)}
  setBusy(false)
 }
 async function loadMessages(id:string){
  if(!supabase)return
  const {data,error:e}=await supabase.from('soko_support_messages').select('*').eq('thread_id',id).order('created_at')
  if(e)setError(e.message);else setMessages((data||[]) as Msg[])
 }
 async function sendMessage(){
  if(!supabase||!selectedThread||!message.trim())return
  const body=message.trim();setBusy(true)
  const {data,error:e}=await supabase.from('soko_support_messages').insert({thread_id:selectedThread.id,sender_id:user.uid,body}).select('*').single()
  if(e)setError(e.message);else{setMessages(rows=>[...rows,data as Msg]);setMessage('')}
  setBusy(false)
 }
 const publicSlug=window.location.hash.startsWith('#/soko/store/')?window.location.hash.split('/').pop():null
 const publicProvider=publicSlug?providers.find(p=>p.website_slug===publicSlug||p.id===publicSlug):null
 const myOrders=orders.filter(o=>o.owner_id===user.uid)
 const customerOrders=orders.filter(o=>o.customer_id===user.uid)
 const myThreads=threads.filter(t=>t.owner_id===user.uid||t.customer_id===user.uid)
 if(publicSlug&&publicProvider)return <section className="soko-public-website"><a href="#/soko">← Back to Chuka Soko</a><header><div className="soko-public-banner">{publicProvider.logo_url?<img src={publicProvider.logo_url} alt=""/>:<Store/>}<div><small>CHUKA SOKO BUSINESS WEBSITE</small><h1>{publicProvider.display_name}</h1><p>{publicProvider.category} · {publicProvider.location}</p></div></div><p>{publicProvider.description}</p><button onClick={()=>void openSupport(publicProvider)}><MessageCircle size={16}/> Message business</button> <a href={'https://wa.me/'+publicProvider.whatsapp} target="_blank" rel="noreferrer">WhatsApp</a></header><h2>Products & services</h2><div className="soko-public-catalog">{services.filter(s=>s.provider_id===publicProvider.id&&s.status==='active').map(s=><article key={s.id}>{s.image_url&&<img src={s.image_url} alt={s.title}/>}<h3>{s.title}</h3><p>{s.description}</p><button onClick={()=>{setOrderItem(s);setQuantity(1);setPayment('direct')}}>Order / enquire</button></article>)}</div>{orderItem&&<div className="soko-work-backdrop"><form className="soko-work-modal" onSubmit={e=>{e.preventDefault();void placeOrder()}}><button type="button" onClick={()=>setOrderItem(null)}>×</button><h3>Order {orderItem.title}</h3><label>Quantity<input type="number" min="1" max="100" value={quantity} onChange={e=>setQuantity(Math.max(1,Math.min(100,Number(e.target.value)||1)))}/></label><label>Instructions<textarea value={note} onChange={e=>setNote(e.target.value)}/></label><label>Payment<select value={payment} onChange={e=>setPayment(e.target.value as 'direct'|'paystack')}><option value="direct">Arrange payment directly</option><option value="paystack">Request Paystack checkout</option></select></label><button disabled={busy}>Send order request</button></form></div>}</section>
 return <section className="soko-workspace">
  <header><div><span className="soko-eyebrow">CHUKA SOKO BUSINESS TOOLS</span><h2>Business websites & customer desk</h2><p>Run your storefront, receive orders and support customers in one place.</p></div>{mine&&<a href={'#/soko/store/'+(mine.website_slug||mine.id)}><ExternalLink size={15}/> Open my website</a>}</header>
  <nav><button className={tab==='stores'?'active':''} onClick={()=>setTab('stores')}><Store size={15}/> Stores</button><button className={tab==='orders'?'active':''} onClick={()=>setTab('orders')}><ShoppingBag size={15}/> Business orders {myOrders.filter(o=>o.status==='new').length||''}</button><button className={tab==='purchases'?'active':''} onClick={()=>setTab('purchases')}><ShoppingBag size={15}/> My purchases</button><button className={tab==='support'?'active':''} onClick={()=>setTab('support')}><MessageCircle size={15}/> Customer support</button></nav>
  {notice&&<p className="soko-work-notice">{notice}</p>}{error&&<p className="soko-work-error">{error}</p>}
  {tab==='stores'&&<div className="soko-work-grid">{providers.map(p=><article key={p.id}><div className="soko-work-store-head">{p.logo_url?<img src={p.logo_url} alt=""/>:<Store/>}<div><h3>{p.display_name}</h3><small>{p.category} · {p.location}</small></div></div><p>{p.description||'Discover this local business on Chuka Soko.'}</p><div className="soko-work-actions"><a href={'#/soko/store/'+(p.website_slug||p.id)}>Visit website</a><button onClick={()=>void openSupport(p)} disabled={busy}><MessageCircle size={14}/> Message</button></div></article>)}</div>}
  {tab==='orders'&&<div className="soko-work-orders">{myOrders.length?myOrders.map(o=><article key={o.id}><div><strong>{o.item_title} × {o.quantity}</strong><small>{o.customer_name} · {new Date(o.created_at).toLocaleString()}</small><p>{o.customer_note||'No additional instructions'} · {o.payment_method==='paystack'?'Paystack requested':'Pay directly with business'} · {o.total_kes==null?'Price to be agreed':'KSh '+Number(o.total_kes).toLocaleString('en-KE')}</p></div><span className={'soko-order-status '+o.status}>{o.status}</span>{o.status==='new'&&<button onClick={()=>void changeOrder(o,'accepted')}>Accept</button>}{o.status==='accepted'&&<button onClick={()=>void changeOrder(o,'preparing')}>Preparing</button>}{o.status==='preparing'&&<button onClick={()=>void changeOrder(o,'ready')}>Ready</button>}{o.status==='ready'&&<button onClick={()=>void changeOrder(o,'completed')}>Complete</button>}</article>):<p>No orders yet. New customer orders will appear here.</p>}</div>}
  {tab==='purchases'&&<div className="soko-work-orders">{customerOrders.length?customerOrders.map(o=><article key={o.id}><div><strong>{o.item_title} × {o.quantity}</strong><small>Placed {new Date(o.created_at).toLocaleString()}</small><p>{o.payment_method==='paystack'?'Paystack':'Direct payment'} · {o.payment_status} · {o.total_kes==null?'Price to be agreed':'KSh '+Number(o.total_kes).toLocaleString('en-KE')}</p></div><span className={'soko-order-status '+o.status}>{o.status}</span></article>):<p>Your orders will appear here after you place them.</p>}</div>}
  {tab==='support'&&<div className="soko-work-support"><aside>{myThreads.map(t=><button key={t.id} className={selectedThread?.id===t.id?'active':''} onClick={()=>{setSelectedThread(t);void loadMessages(t.id)}}><strong>{t.customer_id===user.uid?'Business: '+(providers.find(p=>p.id===t.provider_id)?.display_name||'Store'):t.customer_name}</strong><small>{t.subject}</small></button>)}</aside><div className="soko-work-chat">{selectedThread?<><div className="soko-chat-messages">{messages.map(m=><p key={m.id} className={m.sender_id===user.uid?'mine':''}>{m.body}<small>{new Date(m.created_at).toLocaleString()}</small></p>)}</div><form onSubmit={e=>{e.preventDefault();void sendMessage()}}><input value={message} onChange={e=>setMessage(e.target.value)} placeholder="Write a message…" maxLength={4000}/><button disabled={busy||!message.trim()}><Send size={16}/></button></form></>:<p>Select a customer conversation, or message a store from the Stores tab.</p>}</div></div>}
  {tab==='stores'&&services.length>0&&<div className="soko-work-catalog"><h3>Orderable services</h3><div>{services.map(s=><article key={s.id}><strong>{s.title}</strong><small>{providers.find(p=>p.id===s.provider_id)?.display_name} · {s.price_type==='fixed'&&s.price_kes!=null?'KSh '+s.price_kes:'Price agreed with business'}</small><button onClick={()=>{setOrderItem(s);setQuantity(1);setPayment('direct')}}>Request / order</button></article>)}</div></div>}
  {orderItem&&<div className="soko-work-backdrop"><form className="soko-work-modal" onSubmit={e=>{e.preventDefault();void placeOrder()}}><button type="button" className="soko-work-close" onClick={()=>setOrderItem(null)}>×</button><h3>Order {orderItem.title}</h3><label>Quantity<input type="number" min="1" max="100" value={quantity} onChange={e=>setQuantity(Math.max(1,Math.min(100,Number(e.target.value)||1)))}/></label><label>Instructions<textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={1500}/></label><label>Payment method<select value={payment} onChange={e=>setPayment(e.target.value as 'direct'|'paystack')}><option value="direct">Arrange payment directly with the business</option><option value="paystack">Request Paystack payment link from business</option></select></label><p>Paystack is not charged here. The business confirms the order and sends a verified checkout link. Never pay outside a trusted channel.</p><button disabled={busy}>{busy?'Sending…':'Send order request'}</button></form></div>}
 </section>
}
