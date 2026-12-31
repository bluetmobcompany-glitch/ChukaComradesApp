import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { User } from 'firebase/auth'
import { MapPin, MessageCircle, Plus, Search, Store, X, ImagePlus, Trash2, Pause, Play, Navigation, Pencil } from 'lucide-react'
import { supabase } from '../lib/supabase'
import './SokoServices.css'

type Provider = {
  id: string; owner_id: string; provider_type: 'business' | 'individual'; display_name: string
  description: string; category: string; location: string; whatsapp: string; phone: string | null
  logo_url: string | null; latitude: number | null; longitude: number | null; status: string
  trial_ends_at: string | null; subscription_expires_at: string | null
}
type Service = {
  id: string; provider_id: string; owner_id: string; title: string; description: string
  category: string; price_type: 'quote' | 'fixed' | 'range'; price_kes: number | null
  min_price_kes: number | null; max_price_kes: number | null; location: string; image_url: string | null
  keywords: string[]; latitude: number | null; longitude: number | null; status: string; created_at: string
}
type ServiceWithProvider = Service & { provider: Provider }
const SERVICE_CATEGORIES = ['Laundry & Cleaning','Beauty & Barber','Repairs & Technology','Printing & Cyber','Food & Catering','Photography & Media','Tutoring & Academic','Delivery & Errands','Transport','Fashion & Design','Events & Entertainment','Other']

function normalizePhone(value: string) {
  const digits = value.replace(/\D/g, '')
  if (digits.startsWith('254') && digits.length === 12) return digits
  if (digits.startsWith('0') && digits.length === 10) return '254' + digits.slice(1)
  if (digits.length === 9 && /^[17]/.test(digits)) return '254' + digits
  return null
}
function distanceKm(aLat: number | null, aLng: number | null, bLat: number | null, bLng: number | null) {
  if (aLat == null || aLng == null || bLat == null || bLng == null) return null
  const rad = (v: number) => v * Math.PI / 180
  const dLat = rad(bLat - aLat), dLng = rad(bLng - aLng)
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x))
}
function searchTerms(value: string) {
  const raw = value.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(x => x.length > 1)
  const synonyms: Record<string, string[]> = {
    wash: ['laundry','washing','clean','cleaning'], clothes: ['laundry','washing','ironing'],
    duvet: ['bedding','laundry','washing','cleaning'], iron: ['ironing','laundry'],
    haircut: ['barber','salon','hair','beauty'], barber: ['haircut','shave','salon'],
    phone: ['mobile','repair','screen'], laptop: ['computer','repair','technology'],
    print: ['printing','cyber','photocopy','photocopying'], photos: ['photography','photographer'],
    teach: ['tutor','tutoring','lessons'], deliver: ['delivery','errands']
  }
  return Array.from(new Set(raw.flatMap(term => [term, ...(synonyms[term] || [])])))
}
function scoreService(item: ServiceWithProvider, query: string, area: string, studentLat: number | null, studentLng: number | null) {
  const q = searchTerms(query)
  const haystack = [item.title,item.description,item.category,item.location,item.provider.display_name,item.provider.description,item.provider.category,item.provider.location,...item.keywords].join(' ').toLowerCase()
  const score = q.reduce((sum,term) => sum + (haystack.includes(term) ? (item.title.toLowerCase().includes(term) ? 4 : item.category.toLowerCase().includes(term) ? 3 : 1) : 0), 0)
  const local = area.trim() && (item.location.toLowerCase().includes(area.toLowerCase()) || item.provider.location.toLowerCase().includes(area.toLowerCase()))
  const distance = distanceKm(studentLat,studentLng,item.latitude ?? item.provider.latitude,item.longitude ?? item.provider.longitude)
  return { score, local: Boolean(local), distance }
}

export default function SokoServices({ user, phone, whatsapp, searchQuery = '' }: { user: User; phone: string; whatsapp: string; searchQuery?: string }) {
  const [services, setServices] = useState<ServiceWithProvider[]>([])
  const [myProvider, setMyProvider] = useState<Provider | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [area, setArea] = useState('')
  const [studentCoords, setStudentCoords] = useState<{lat:number;lng:number}|null>(null)
  const [locating, setLocating] = useState(false)
  const [showProfileForm, setShowProfileForm] = useState(false)
  const [showServiceForm, setShowServiceForm] = useState(false)
  const [editingService, setEditingService] = useState<ServiceWithProvider|null>(null)
  const [profileSaving, setProfileSaving] = useState(false)
  const [serviceSaving, setServiceSaving] = useState(false)
  const [providerType, setProviderType] = useState<'business'|'individual'>('business')
  const [providerName, setProviderName] = useState('')
  const [providerDescription, setProviderDescription] = useState('')
  const [providerCategory, setProviderCategory] = useState('Laundry & Cleaning')
  const [providerLocation, setProviderLocation] = useState('Chuka')
  const [providerLat, setProviderLat] = useState<number|null>(null)
  const [providerLng, setProviderLng] = useState<number|null>(null)
  const [providerLogoFile, setProviderLogoFile] = useState<File|null>(null)
  const [providerLogoPreview, setProviderLogoPreview] = useState('')
  const [serviceTitle, setServiceTitle] = useState('')
  const [serviceDescription, setServiceDescription] = useState('')
  const [serviceCategory, setServiceCategory] = useState('Laundry & Cleaning')
  const [serviceLocation, setServiceLocation] = useState('Chuka')
  const [serviceKeywords, setServiceKeywords] = useState('')
  const [serviceImage, setServiceImage] = useState<File|null>(null)
  const [billingBusy, setBillingBusy] = useState(false)
  const paymentReturnHandled = useRef(false)
  const [selectedProvider, setSelectedProvider] = useState<Provider|null>(null)

  async function load() {
    if (!supabase) { setError('Supabase is not configured.'); setLoading(false); return }
    setLoading(true); setError('')
    const [providerResult, serviceResult, mineResult] = await Promise.all([
      supabase.from('soko_provider_profiles').select('*').eq('status','active').order('created_at',{ascending:false}).limit(150),
      supabase.from('soko_service_listings').select('*').or(`status.eq.active,owner_id.eq.${user.uid}`).order('created_at',{ascending:false}).limit(300),
      supabase.from('soko_provider_profiles').select('*').eq('owner_id',user.uid).maybeSingle()
    ])
    if (providerResult.error || serviceResult.error || mineResult.error) {
      setError(providerResult.error?.message || serviceResult.error?.message || mineResult.error?.message || 'Could not load services.')
      setLoading(false); return
    }
    const providerRows = (providerResult.data || []) as Provider[]
    const mine = mineResult.data as Provider | null
    if (mine?.status === 'active') providerRows.unshift(mine)
    setMyProvider(mine)
    const map = new Map(providerRows.map(p=>[p.id,p]))
    setServices(((serviceResult.data || []) as Service[]).filter(s=>map.has(s.provider_id)).map(s=>({...s,provider:map.get(s.provider_id)!})))
    if (mine) {
      setProviderType(mine.provider_type); setProviderName(mine.display_name); setProviderDescription(mine.description)
      setProviderCategory(mine.category); setProviderLocation(mine.location); setProviderLat(mine.latitude); setProviderLng(mine.longitude); setProviderLogoPreview(mine.logo_url || '')
    }
    setLoading(false)
  }
  useEffect(()=>{ void load() },[user.uid])

  useEffect(()=>{
    if(paymentReturnHandled.current || !supabase) return
    const reference=new URLSearchParams(window.location.search).get('store_subscription')
    if(!reference) return
    paymentReturnHandled.current=true
    window.history.replaceState(null,'',window.location.pathname+(window.location.hash||'#/soko'))
    setNotice('Checking your KSh 200 store subscription payment…')
    void (async()=>{
      const {data,error}=await supabase.functions.invoke('soko-store-subscription',{body:{action:'verify',reference}})
      if(error||!data?.success){
        setError(error?.message||data?.error||'Payment confirmation is still pending. Refresh in a moment.')
        setNotice('If you completed payment, your store will appear once Paystack confirms it.')
        return
      }
      setError('')
      setNotice('Payment confirmed. Your storefront is active for another 30 days.')
      await load()
    })()
  },[user.uid])

  function captureLocation(target: 'provider'|'student') {
    if (!navigator.geolocation) { setError('Location is not supported by this browser.'); return }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(position=>{
      const lat=position.coords.latitude, lng=position.coords.longitude
      if(target==='provider'){setProviderLat(lat);setProviderLng(lng)}
      else setStudentCoords({lat,lng})
      setLocating(false)
    },()=>{setError('Location permission was not granted. You can still use the area name.');setLocating(false)},{enableHighAccuracy:true,timeout:10000,maximumAge:60000})
  }

  async function beginStorePayment() {
    if(!supabase || !myProvider) return
    setBillingBusy(true);setError('')
    try{
      const {data,error}=await supabase.functions.invoke('soko-store-subscription',{body:{action:'initialize'}})
      if(error||!data?.success||!data?.authorization_url) throw new Error(error?.message||data?.error||'Could not start Paystack checkout.')
      window.location.assign(data.authorization_url)
    }catch(cause){setError(cause instanceof Error?cause.message:'Could not start store payment.');setBillingBusy(false)}
  }

  async function saveProvider(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(!supabase) return
    const wa=normalizePhone(whatsapp || phone)
    if(!wa){setError('Add a valid WhatsApp number in your Soko contact settings first.');return}
    if(providerName.trim().length<2){setError('Enter a store or provider name.');return}
    setProfileSaving(true);setError('')
    let logoUrl=myProvider?.logo_url??null
    if(providerLogoFile){
      if(!['image/jpeg','image/png','image/webp'].includes(providerLogoFile.type)||providerLogoFile.size>5*1024*1024){setError('Choose a JPG, PNG or WebP logo smaller than 5 MB.');setProfileSaving(false);return}
      const ext=providerLogoFile.type==='image/png'?'png':providerLogoFile.type==='image/webp'?'webp':'jpg'
      const path=user.uid + '/store-' + crypto.randomUUID() + '.' + ext
      const upload=await supabase.storage.from('soko-listing-images').upload(path,providerLogoFile,{contentType:providerLogoFile.type,upsert:false})
      if(upload.error){setError(upload.error.message);setProfileSaving(false);return}
      logoUrl=supabase.storage.from('soko-listing-images').getPublicUrl(path).data.publicUrl
    }
    const values={owner_id:user.uid,provider_type:providerType,display_name:providerName.trim(),description:providerDescription.trim(),category:providerCategory,location:providerLocation.trim()||'Chuka',whatsapp:wa,phone:normalizePhone(phone),logo_url:logoUrl,latitude:providerLat,longitude:providerLng,status:'active'}
    const result=myProvider
      ? await supabase.from('soko_provider_profiles').update(values).eq('id',myProvider.id).select('*').single()
      : await supabase.from('soko_provider_profiles').insert(values).select('*').single()
    if(result.error){setError(result.error.message);setProfileSaving(false);return}
    setMyProvider(result.data as Provider);setProviderLogoFile(null);setShowProfileForm(false);setNotice('Your storefront is live on Chuka Soko.');await load();setProfileSaving(false)
  }

  async function publishService(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(!supabase || !myProvider){setError('Create your provider profile first.');return}
    if(serviceTitle.trim().length<3){setError('Enter a service name.');return}
    setServiceSaving(true);setError('')
    let imageUrl:string|null=editingService?.image_url??null
    try{
      if(serviceImage){
        if(!['image/jpeg','image/png','image/webp'].includes(serviceImage.type)||serviceImage.size>5*1024*1024) throw new Error('Choose a JPG, PNG or WebP image smaller than 5 MB.')
        const ext=serviceImage.type==='image/png'?'png':serviceImage.type==='image/webp'?'webp':'jpg'
        const path=`${user.uid}/service-${crypto.randomUUID()}.${ext}`
        const upload=await supabase.storage.from('soko-listing-images').upload(path,serviceImage,{contentType:serviceImage.type,upsert:false})
        if(upload.error) throw upload.error
        imageUrl=supabase.storage.from('soko-listing-images').getPublicUrl(path).data.publicUrl
      }
      const values={
        provider_id:myProvider.id,owner_id:user.uid,title:serviceTitle.trim(),description:serviceDescription.trim(),
        category:serviceCategory,price_type:'quote',location:serviceLocation.trim()||myProvider.location,
        image_url:imageUrl,keywords:serviceKeywords.split(',').map(x=>x.trim()).filter(Boolean).slice(0,20),
        latitude:myProvider.latitude,longitude:myProvider.longitude,status:editingService?.status==='paused'?'paused':'active'
      }
      const result=editingService
        ? await supabase.from('soko_service_listings').update(values).eq('id',editingService.id).eq('owner_id',user.uid).select('*').single()
        : await supabase.from('soko_service_listings').insert(values).select('*').single()
      if(result.error) throw result.error
      setServiceTitle('');setServiceDescription('');setServiceKeywords('');setServiceImage(null);setEditingService(null);setShowServiceForm(false)
      setNotice(editingService?'Your service listing has been updated.':'Your service listing is live. Students can find it and enquire on WhatsApp.')
      await load()
    }catch(cause){setError(cause instanceof Error?cause.message:'Could not publish service.')}
    finally{setServiceSaving(false)}
  }

  function startEditService(item:ServiceWithProvider) {
    setEditingService(item);setServiceTitle(item.title);setServiceDescription(item.description);setServiceCategory(item.category);
    setServiceLocation(item.location);setServiceKeywords(item.keywords.join(', '));setServiceImage(null);setShowServiceForm(true);setError('')
  }
  async function changeServiceStatus(item: ServiceWithProvider,status:'active'|'paused') {
    if(!supabase)return
    const result=await supabase.from('soko_service_listings').update({status}).eq('id',item.id).eq('owner_id',user.uid)
    if(result.error){setError(result.error.message);return}
    setServices(current=>current.map(row=>row.id===item.id?{...row,status}:row))
  }
  async function deleteService(item:ServiceWithProvider) {
    if(!supabase||!window.confirm(`Delete "${item.title}"?`))return
    const result=await supabase.from('soko_service_listings').delete().eq('id',item.id).eq('owner_id',user.uid)
    if(result.error){setError(result.error.message);return}
    setServices(current=>current.filter(x=>x.id!==item.id))
  }
  const visible=useMemo(()=>{
    const combinedQuery=[searchQuery,query].filter(Boolean).join(' ')
    const ranked=services.map(item=>({item,...scoreService(item,combinedQuery,area,studentCoords?.lat??null,studentCoords?.lng??null)}))
    ranked.sort((a,b)=>{
      if(a.local!==b.local)return a.local?-1:1
      if(a.distance!==null&&b.distance!==null&&Math.abs(a.distance-b.distance)>0.2)return a.distance-b.distance
      if(a.distance!==null&&b.distance===null)return -1
      if(a.distance===null&&b.distance!==null)return 1
      if(a.score!==b.score)return b.score-a.score
      return new Date(b.item.created_at).getTime()-new Date(a.item.created_at).getTime()
    })
    return ranked.filter(x=>((x.item.provider.trial_ends_at && new Date(x.item.provider.trial_ends_at).getTime()>Date.now())||(x.item.provider.subscription_expires_at && new Date(x.item.provider.subscription_expires_at).getTime()>Date.now()))&&(!combinedQuery.trim()||x.score>0||[x.item.title,x.item.description,x.item.category,x.item.location,x.item.provider.display_name,x.item.provider.description,x.item.provider.location,...x.item.keywords].join(' ').toLowerCase().includes(combinedQuery.toLowerCase())))
  },[services,query,searchQuery,area,studentCoords])

  const myServices=services.filter(x=>x.owner_id===user.uid)
  const hasStoreAccess=(provider:Provider)=>Boolean((provider.trial_ends_at&&new Date(provider.trial_ends_at).getTime()>Date.now())||(provider.subscription_expires_at&&new Date(provider.subscription_expires_at).getTime()>Date.now()))
  const storeAccessActive=Boolean(myProvider&&hasStoreAccess(myProvider))
  const billingDate=myProvider?.subscription_expires_at&&new Date(myProvider.subscription_expires_at).getTime()>Date.now()?myProvider.subscription_expires_at:myProvider?.trial_ends_at
  const billingLabel=myProvider?.subscription_expires_at&&new Date(myProvider.subscription_expires_at).getTime()>Date.now()?'Paid through':'Free trial ends'
  const messageFor=(item:ServiceWithProvider)=>'Hello '+item.provider.display_name+', I found your listing on Chuka Soko. Please share more details and availability. '+window.location.origin+window.location.pathname+'#/soko'
  const waLink=(item:ServiceWithProvider)=>'https://wa.me/'+item.provider.whatsapp+'?text='+encodeURIComponent(messageFor(item))

  return <section className="soko-services-wrap" id="soko-services">
    <div className="soko-services-head"><div><span className="soko-eyebrow">CHUKA SOKO · SERVICES & STORES</span><h2>Find a service. Discover a business.</h2><p>Describe what you need and discover local businesses and independent providers around Chuka.</p></div><div className="soko-services-head-actions"><button type="button" className="soko-service-outline" onClick={()=>{setShowProfileForm(true);setError('')}}>{myProvider?'Manage my store':'Open a store'}</button><button type="button" className="soko-service-primary" disabled={Boolean(myProvider&&!storeAccessActive)} onClick={()=>{if(!myProvider){setShowProfileForm(true);setError('Create your store profile first.')}else{setEditingService(null);setServiceTitle('');setServiceDescription('');setServiceCategory('Laundry & Cleaning');setServiceLocation(myProvider.location);setServiceKeywords('');setServiceImage(null);setShowServiceForm(true)}}}><Plus size={16}/> Add a service</button></div></div>
    <div className="soko-service-search">
      <div className="soko-service-search-input"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Describe what you need… e.g. wash my duvet and collect it"/></div>
      <div className="soko-service-area"><MapPin size={16}/><input value={area} onChange={e=>setArea(e.target.value)} placeholder="Your area (e.g. Ndagani, Marine)"/><button type="button" onClick={()=>captureLocation('student')} disabled={locating}><Navigation size={15}/>{locating?'Locating…':'Use my location'}</button></div>
    </div>
    {notice&&<div className="soko-service-notice">{notice}<button type="button" onClick={()=>setNotice('')}><X size={15}/></button></div>}
    {error&&<p className="soko-service-error" role="alert">{error}</p>}
    {myProvider&&<div className="soko-my-store"><div>{myProvider.logo_url?<img className="soko-store-avatar" src={myProvider.logo_url} alt=""/>:<Store size={18}/>}<span><strong>{myProvider.display_name}</strong><small>{myProvider.provider_type==='business'?'Business storefront':'Individual service provider'} · {myServices.length} listing(s)</small></span></div><div><button type="button" className="soko-service-outline" onClick={()=>{setEditingService(null);setServiceTitle('');setServiceDescription('');setServiceCategory('Laundry & Cleaning');setServiceLocation(myProvider.location);setServiceKeywords('');setServiceImage(null);setShowServiceForm(true)}} disabled={!storeAccessActive}><Plus size={14}/> Add listing</button></div></div>}
    {myProvider&&<div className="soko-store-billing"><div><strong>{storeAccessActive?(billingLabel==='Paid through'?'Store subscription active':'Your 7-day free trial is active'):'Your store is hidden — renewal required'}</strong><small>{billingDate?billingLabel+' '+new Date(billingDate).toLocaleDateString('en-KE',{day:'numeric',month:'short',year:'numeric'}):'Your free trial starts when your store is created.'} · KSh 200 for each next 30 days</small></div><button type="button" className="soko-service-primary" onClick={()=>void beginStorePayment()} disabled={billingBusy}>{billingBusy?'Opening Paystack…':'Pay KSh 200'}</button></div>}
    {loading?<div className="soko-service-empty">Loading businesses and services…</div>:visible.length?<div className="soko-service-grid">{visible.map(({item,distance})=><article className="soko-service-card" key={item.id}>
      <div className="soko-service-photo">{item.image_url?<img src={item.image_url} alt={item.title}/>:<div><Store size={30}/><span>{item.category}</span></div>}<span className="soko-service-quote">Service listing</span></div>
      <div className="soko-service-card-body"><span className="soko-service-category">{item.category}</span><h3>{item.title}</h3><p>{item.description||'Contact this provider for service details.'}</p><div className="soko-service-provider"><button type="button" onClick={()=>setSelectedProvider(item.provider)}>{item.provider.display_name} <Store size={12}/></button><span>{item.provider.provider_type==='business'?'Business':'Independent provider'}</span></div><div className="soko-service-meta"><span><MapPin size={13}/>{item.location}</span>{distance!==null&&<span>{distance.toFixed(1)} km away</span>}</div><div className="soko-service-card-actions"><a href={waLink(item)} target="_blank" rel="noreferrer"><MessageCircle size={16}/> Enquire on WhatsApp</a>{item.owner_id===user.uid&&<><button type="button" title="Edit listing" onClick={()=>startEditService(item)}><Pencil size={15}/></button>{item.status==='active'?<button type="button" title="Pause listing" onClick={()=>void changeServiceStatus(item,'paused')}><Pause size={15}/></button>:<button type="button" title="Activate listing" onClick={()=>void changeServiceStatus(item,'active')}><Play size={15}/></button>}<button type="button" title="Delete listing" onClick={()=>void deleteService(item)}><Trash2 size={15}/></button></>}</div>
      </div>
    </article>)}</div>:<div className="soko-service-empty"><Store size={28}/><h3>{query?'No close matches found':'No service listings yet'}</h3><p>{query?'Try describing the service differently or broaden your search area.':'Be the first business or independent provider to open a store on Chuka Soko.'}</p><button type="button" className="soko-service-primary" onClick={()=>setShowProfileForm(true)}><Plus size={15}/> Open a store</button></div>}
    {myProvider&&myServices.length>0&&<div className="soko-service-manage"><h3>Manage your service listings</h3>{myServices.map(item=><div key={item.id}><span><strong>{item.title}</strong><small>{item.category} · {item.status}</small></span><button type="button" onClick={()=>void changeServiceStatus(item,item.status==='active'?'paused':'active')}>{item.status==='active'?<Pause size={15}/>:<Play size={15}/>}</button><button type="button" onClick={()=>void deleteService(item)}><Trash2 size={15}/></button></div>)}</div>}
    {showProfileForm&&<div className="soko-service-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!profileSaving)setShowProfileForm(false)}}><section className="soko-service-modal" role="dialog" aria-modal="true"><button className="soko-service-close" type="button" onClick={()=>setShowProfileForm(false)}><X size={19}/></button><span className="soko-eyebrow">JOIN CHUKA SOKO</span><h2>{myProvider?'Manage your storefront':'Open your store'}</h2><p>Your store goes live immediately after you publish it. No pre-approval or registration certificate is required.</p><form onSubmit={e=>void saveProvider(e)}>
      <p className="soko-trial-note">Your store is published immediately with a 7-day free trial. After that, manually pay KSh 200 for each 30-day period. No automatic deductions.</p>
      <label>Store type<select value={providerType} onChange={e=>setProviderType(e.target.value as 'business'|'individual')}><option value="business">Registered / established business</option><option value="individual">Individual service provider</option></select></label>
      <label>{providerType==='business'?'Business / store name':'Your provider name'}<input value={providerName} onChange={e=>setProviderName(e.target.value)} minLength={2} maxLength={120} required placeholder="e.g. FreshFold Laundry"/></label>
      <label>About your store or services<textarea value={providerDescription} onChange={e=>setProviderDescription(e.target.value)} maxLength={2000} rows={3} placeholder="Describe what you offer and what makes your service useful."/></label>
      <label>Main category<select value={providerCategory} onChange={e=>setProviderCategory(e.target.value)}>{SERVICE_CATEGORIES.map(x=><option key={x}>{x}</option>)}</select></label>
      <label className="soko-service-file"><ImagePlus size={17}/> Store logo (optional)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const file=e.target.files?.[0]||null;setProviderLogoFile(file);if(file)setProviderLogoPreview(URL.createObjectURL(file))}}/></label>{providerLogoPreview&&<img className="soko-provider-logo-preview" src={providerLogoPreview} alt="Store logo preview"/>}
      <label>Location / area served<input value={providerLocation} onChange={e=>setProviderLocation(e.target.value)} maxLength={120} placeholder="e.g. Ndagani, Chuka" required/></label>
      <button className="soko-service-outline" type="button" onClick={()=>captureLocation('provider')} disabled={locating}><Navigation size={15}/> Use my current location</button>
      <small>Location access is optional. It helps nearby students find you first.</small>
      <button className="soko-service-primary" type="submit" disabled={profileSaving}>{profileSaving?'Publishing…':myProvider?'Save storefront':'Publish storefront'}</button>
    </form></section></div>}
    {showServiceForm&&<div className="soko-service-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!serviceSaving){setShowServiceForm(false);setEditingService(null)}}}><section className="soko-service-modal" role="dialog" aria-modal="true"><button className="soko-service-close" type="button" onClick={()=>{setShowServiceForm(false);setEditingService(null)}}><X size={19}/></button><span className="soko-eyebrow">LIST A SERVICE</span><h2>{editingService?'Edit your service':'What do you offer?'}</h2><p>This is a service listing only. Students contact you directly on WhatsApp; Soko does not process bookings or service payments.</p><form onSubmit={e=>void publishService(e)}>
      <label>Service name<input value={serviceTitle} onChange={e=>setServiceTitle(e.target.value)} minLength={3} maxLength={120} required placeholder="e.g. Duvet washing and collection"/></label>
      <label>Category<select value={serviceCategory} onChange={e=>setServiceCategory(e.target.value)}>{SERVICE_CATEGORIES.map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Description<textarea value={serviceDescription} onChange={e=>setServiceDescription(e.target.value)} maxLength={3000} rows={4} placeholder="Explain the work, what is included, collection arrangements, and areas served."/></label>
      <label>Search keywords<input value={serviceKeywords} onChange={e=>setServiceKeywords(e.target.value)} placeholder="e.g. duvet, bedsheets, pickup, ironing"/></label>
      <label>Service location<input value={serviceLocation} onChange={e=>setServiceLocation(e.target.value)} maxLength={120} placeholder="e.g. Marine, Ndagani"/></label>
      <label className="soko-service-file"><ImagePlus size={17}/> Add a photo (optional)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setServiceImage(e.target.files?.[0]||null)}/></label>
      <div className="soko-service-quote-note">Listing only · Students contact you directly on WhatsApp</div>
      <button className="soko-service-primary" type="submit" disabled={serviceSaving}>{serviceSaving?'Saving…':editingService?'Save changes':'Publish service listing'}</button>
    </form></section></div>}

    {selectedProvider&&<div className="soko-service-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setSelectedProvider(null)}}><section className="soko-service-modal soko-store-detail" role="dialog" aria-modal="true"><button className="soko-service-close" type="button" onClick={()=>setSelectedProvider(null)}><X size={19}/></button><div className="soko-store-detail-head">{selectedProvider.logo_url?<img src={selectedProvider.logo_url} alt=""/>:<Store size={28}/>}<div><span className="soko-eyebrow">{selectedProvider.provider_type==='business'?'BUSINESS STOREFRONT':'INDIVIDUAL PROVIDER'}</span><h2>{selectedProvider.display_name}</h2></div></div><p>{selectedProvider.description||'This provider has not added a store description yet.'}</p><div className="soko-service-meta"><span><MapPin size={14}/>{selectedProvider.location}</span><span>{selectedProvider.category}</span></div><h3>Services and listings</h3><div className="soko-store-service-list">{services.filter(x=>x.provider_id===selectedProvider.id&&x.status==='active').map(x=><div key={x.id}><strong>{x.title}</strong><small>{x.category} · Contact provider</small></div>)}</div><a className="soko-store-whatsapp" href={'https://wa.me/'+selectedProvider.whatsapp+'?text='+encodeURIComponent('Hello '+selectedProvider.display_name+', I found your store on Chuka Soko and would like to enquire about your services.')} target="_blank" rel="noreferrer"><MessageCircle size={16}/> Enquire on WhatsApp</a></section></div>}
  </section>
}
