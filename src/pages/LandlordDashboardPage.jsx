import { useEffect, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { Building2, CalendarClock, CheckCircle2, ChevronRight, Clock3, CreditCard, ImagePlus, LocateFixed, MapPin, Plus, RefreshCw, ShieldCheck, Menu, UploadCloud, Users, Wrench, X } from 'lucide-react'
import { auth, firebaseReady } from '../lib/firebase.js'
import { hostelSupabase as supabase, hostelSupabaseReady as supabaseReady } from '../lib/supabase.js'
import './landlord-dashboard.css'
import LandlordRoomManagement from './LandlordRoomManagement.jsx'
import LandlordWorkspaceSections from './LandlordWorkspaceSections.jsx'
import LandlordBookingsVisits from './LandlordBookingsVisits.jsx'
import LandlordRoomIssues from './LandlordRoomIssues.jsx'

const BUCKET = 'hostel-images'
const MAX_IMAGE_SIZE = 10 * 1024 * 1024
const AREAS = ['Ndagani', 'Marine', 'Slaughter', 'Mungoni', 'Lowlands', 'Juveras', 'Custom']

function formatStatus(status = '') {
  return status.replaceAll('_', ' ')
}

export default function LandlordDashboardPage() {
  const [user, setUser] = useState(auth?.currentUser ?? null)
  const [authLoading, setAuthLoading] = useState(true)
  const [profile, setProfile] = useState(null)
  const [profileLoading, setProfileLoading] = useState(true)
  const [hostels, setHostels] = useState([])
  const [roomHostel, setRoomHostel] = useState(null)
  const [activeWorkspace, setActiveWorkspace] = useState('hostels')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [hostelsLoading, setHostelsLoading] = useState(false)
  const [signedImages, setSignedImages] = useState({})
  const [showForm, setShowForm] = useState(false)
  const [editingHostel, setEditingHostel] = useState(null)
  const [existingHostelImages, setExistingHostelImages] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [name, setName] = useState('')
  const [latitude, setLatitude] = useState(null)
  const [longitude, setLongitude] = useState(null)
  const [locationMessage, setLocationMessage] = useState('')
  const [locating, setLocating] = useState(false)
  const [areaChoice, setAreaChoice] = useState('')
  const [customArea, setCustomArea] = useState('')
  const [landmark, setLandmark] = useState('')
  const [images, setImages] = useState([])
  const [previews, setPreviews] = useState([])

  useEffect(() => {
    if (!auth) { setAuthLoading(false); setProfileLoading(false); return }
    return onAuthStateChanged(auth, current => {
      setUser(current ?? null)
      setAuthLoading(false)
      if (!current) { setProfile(null); setHostels([]); setProfileLoading(false) }
    })
  }, [])

  useEffect(() => {
    if (!user || !supabaseReady || !supabase) { setProfile(null); setProfileLoading(false); return }
    let active = true
    setProfileLoading(true)
    supabase.from('landlord_profiles')
      .select('id, full_name, email, status')
      .eq('id', user.uid)
      .maybeSingle()
      .then(({ data, error: readError }) => {
        if (!active) return
        if (readError) setError(readError.message)
        setProfile(data ?? null)
      })
      .finally(() => { if (active) setProfileLoading(false) })
    return () => { active = false }
  }, [user])

  async function loadHostels() {
    if (!user || !supabase) return
    setHostelsLoading(true)
    setError('')
    try {
      const { data, error: readError } = await supabase.from('landlord_hostels')
        .select('*')
        .eq('landlord_id', user.uid)
        .order('submitted_at', { ascending: false })
      if (readError) throw readError
      const rows = data ?? []
      setHostels(rows)
      const paths = rows.flatMap(row => row.image_paths ?? [])
      if (paths.length) {
        const signed = await Promise.all(paths.map(async path => {
          const { data: signedData } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600)
          return [path, signedData?.signedUrl ?? '']
        }))
        setSignedImages(Object.fromEntries(signed.filter(([, url]) => url)))
      } else setSignedImages({})
    } catch (e) {
      setError(e.message || 'Could not load your hostels.')
    } finally { setHostelsLoading(false) }
  }

  useEffect(() => {
    if (profile?.status === 'approved' && user && supabase) loadHostels()
  }, [profile, user])

  useEffect(() => {
    if (!user || !supabase) return
    const params = new URLSearchParams(window.location.search)
    const reference = params.get('reference')
    if (params.get('room_payment') !== '1' || !reference) return
    let active = true
    ;(async () => {
      try {
        const { data, error: verifyError } = await supabase.functions.invoke('hostel-room-payment', { body: { action: 'verify', reference } })
        if (verifyError) throw verifyError
        if (data?.error) throw new Error(data.error)
        if (active) { setNotice(data?.message || 'Room listing payment verified.'); setActiveWorkspace('hostels') }
      } catch (e) { if (active) setError(e.message || 'Could not verify the room listing payment.') }
      finally { window.history.replaceState({}, document.title, window.location.pathname + window.location.hash) }
    })()
    return () => { active = false }
  }, [user])

  useEffect(() => {
    const next = images.map(file => URL.createObjectURL(file))
    setPreviews(next)
    return () => next.forEach(url => URL.revokeObjectURL(url))
  }, [images])

  const area = areaChoice === 'Custom' ? customArea.trim() : areaChoice
  const mapUrl = latitude == null ? '' : `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=18/${latitude}/${longitude}`

  function captureLocation() {
    setError('')
    setLocationMessage('')
    if (!navigator.geolocation) {
      setLocationMessage('Location is not supported by this browser. Try a current version of Chrome or use another device.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      position => {
        setLatitude(Number(position.coords.latitude.toFixed(7)))
        setLongitude(Number(position.coords.longitude.toFixed(7)))
        setLocationMessage('Location captured. Check that the pin is close to your hostel entrance.')
        setLocating(false)
      },
      geoError => {
        const messages = {
          1: 'Location permission was denied. Allow location access in your browser settings and try again.',
          2: 'Your current location could not be determined. Move outdoors or closer to a window and retry.',
          3: 'Location request timed out. Please try again.'
        }
        setLocationMessage(messages[geoError.code] || 'Could not get your location. Please try again.')
        setLocating(false)
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    )
  }

  function chooseImages(event) {
    const selected = Array.from(event.target.files ?? [])
    if (selected.length + images.length + existingHostelImages.length > 2) {
      setError('A hostel can have a maximum of two photos in total. Remove an existing photo before adding another.')
      event.target.value = ''
      return
    }
    const invalid = selected.find(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > MAX_IMAGE_SIZE)
    if (invalid) {
      setError('Images must be JPG, PNG or WebP and each must be 10 MB or smaller.')
      event.target.value = ''
      return
    }
    setError('')
    setImages(current => [...current, ...selected])
    event.target.value = ''
  }

  function removeImage(index) {
    setImages(current => current.filter((_, i) => i !== index))
  }

  function resetForm() {
    setName('')
    setLatitude(null)
    setLongitude(null)
    setLocationMessage('')
    setAreaChoice('')
    setCustomArea('')
    setLandmark('')
    setImages([])
    setExistingHostelImages([])
    setEditingHostel(null)
    setError('')
  }

  function openEditHostel(hostel) {
    setEditingHostel(hostel)
    setName(hostel.name || '')
    setLatitude(hostel.latitude ?? null)
    setLongitude(hostel.longitude ?? null)
    setAreaChoice(AREAS.includes(hostel.area) ? hostel.area : 'Custom')
    setCustomArea(AREAS.includes(hostel.area) ? '' : (hostel.area || ''))
    setLandmark(hostel.landmark || '')
    setExistingHostelImages(hostel.image_paths ?? [])
    setImages([])
    setLocationMessage('')
    setError(''); setNotice(''); setShowForm(true)
  }

  async function submitHostel(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!user || !profile || profile.status !== 'approved') {
      setError('Only approved landlords can add hostels.')
      return
    }
    if (!supabaseReady || !supabase) {
      setError('The hostel service is not configured. Please try again later.')
      return
    }
    if (!name.trim() || latitude == null || longitude == null || !area || !landmark.trim()) {
      setError('Complete the hostel name, capture its GPS location, select or enter its area, and add a nearby landmark.')
      return
    }

    setSaving(true)
    const hostelId = editingHostel?.id || crypto.randomUUID()
    const uploadedPaths = []
    try {
      for (let index = 0; index < images.length; index += 1) {
        const file = images[index]
        const safeName = file.name.toLowerCase().replace(/[^a-z0-9.-]+/g, '-').slice(-70)
        const path = `${user.uid}/${hostelId}/${index + 1}-${Date.now()}-${safeName}`
        const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file, {
          contentType: file.type,
          upsert: false
        })
        if (uploadError) throw uploadError
        uploadedPaths.push(path)
      }

      const values = {
        id: hostelId,
        landlord_id: user.uid,
        name: name.trim(),
        latitude,
        longitude,
        area,
        landmark: landmark.trim(),
        image_paths: [...existingHostelImages, ...uploadedPaths],
        ...(editingHostel ? {} : { status: 'approved' })
      }
      const query = editingHostel
        ? supabase.from('landlord_hostels').update(values).eq('id', hostelId).eq('landlord_id', user.uid)
        : supabase.from('landlord_hostels').insert(values)
      const { data, error: saveError } = await query.select().single()
      if (saveError) throw saveError
      if (editingHostel) setHostels(current => current.map(item => item.id === data.id ? data : item))
      else setHostels(current => [data, ...current])
      if (uploadedPaths.length) {
        const signed = await Promise.all(uploadedPaths.map(async path => {
          const { data: signedData } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600)
          return [path, signedData?.signedUrl ?? '']
        }))
        setSignedImages(current => ({ ...current, ...Object.fromEntries(signed.filter(([, url]) => url)) }))
      }
      resetForm()
      setShowForm(false)
      setNotice(editingHostel ? 'Hostel details updated. Its room types, individual rooms and listing payments were not changed.' : 'Your hostel is now published and publicly visible. You can add room types and individual room numbers in the next step.')
    } catch (e) {
      if (uploadedPaths.length) await supabase.storage.from(BUCKET).remove(uploadedPaths)
      setError(e.message || 'We could not save this hostel. Please try again.')
    } finally { setSaving(false) }
  }

  if (authLoading || profileLoading) return <main className="lhd-page"><div className="lhd-loading">Loading your landlord workspace…</div></main>
  if (!firebaseReady || !auth) return <main className="lhd-page"><section className="lhd-panel"><h1>Account unavailable</h1><p>Landlord sign-in is not configured at the moment.</p></section></main>
  if (!user) return <main className="lhd-page"><section className="lhd-panel"><h1>Sign in to continue</h1><p>Your hostels are connected to your verified landlord account.</p><a className="lhd-primary" href="#/landlord-auth/login">Landlord sign in</a></section></main>
  if (!supabaseReady || !supabase) return <main className="lhd-page"><section className="lhd-panel"><h1>Service unavailable</h1><p>We could not connect to the hostel service. Please try again later.</p></section></main>
  if (!profile) return <main className="lhd-page"><section className="lhd-panel"><ShieldCheck size={28}/><h1>Complete landlord verification</h1><p>Submit your landlord identity and ownership documents before adding hostels.</p><a className="lhd-primary" href="#/landlord-setup">Continue verification</a></section></main>
  if (profile.status !== 'approved') return <main className="lhd-page"><header className="lhd-header"><a className="lhd-brand" href="#/landlord"><img src={import.meta.env.BASE_URL + 'hostel-logo.png'} alt=""/><span><b>CHUKA HOUSE CONNECT</b><small>LANDLORD PORTAL</small></span></a><a href="#/landlord-setup">My verification</a></header><section className="lhd-panel lhd-status-panel"><span className="lhd-status-icon"><Clock3 size={25}/></span><span className="lhd-eyebrow">LANDLORD VERIFICATION</span><h1>Your account is under review</h1><p>Your landlord profile status is <strong>{formatStatus(profile.status)}</strong>. Once approved, you can register multiple hostels and manage their room details here.</p><a className="lhd-secondary" href="#/landlord-setup">View verification status</a></section></main>

  if (roomHostel) return <LandlordRoomManagement user={user} hostel={roomHostel} onBack={() => { setRoomHostel(null); loadHostels() }}/>

  return <div className="lhd-page lhd-workspace-page">
    <aside className={'lhd-sidebar' + (mobileNavOpen ? ' lhd-sidebar-open' : '')}>
      <div className="lhd-sidebar-top">
        <a className="lhd-sidebar-brand" href="#/landlord-dashboard"><img src={import.meta.env.BASE_URL + 'hostel-logo.png'} alt=""/><span><b>CHUKA HOUSE CONNECT</b><small>LANDLORD PORTAL</small></span></a>
        <button className="lhd-mobile-menu-toggle" type="button" onClick={() => setMobileNavOpen(value => !value)} aria-label={mobileNavOpen ? 'Close landlord menu' : 'Open landlord menu'} aria-expanded={mobileNavOpen}><Menu size={20}/><span>{mobileNavOpen ? 'Close menu' : 'Menu'}</span></button>
      </div>
      <div className="lhd-sidebar-caption">LANDLORD WORKSPACE</div>
      <nav className="lhd-sidebar-nav" aria-label="Landlord navigation">
        <button className={activeWorkspace==='overview'?'active':''} onClick={()=>{setActiveWorkspace('overview');setMobileNavOpen(false)}}><Building2 size={18}/> Overview</button>
        <button className={activeWorkspace==='hostels'?'active':''} onClick={()=>{setActiveWorkspace('hostels');setMobileNavOpen(false)}}><Building2 size={18}/> My hostels</button>
        <button className={activeWorkspace==='payments'?'active':''} onClick={()=>{setActiveWorkspace('payments');setMobileNavOpen(false)}}><CreditCard size={18}/> Payment details</button>
        <button className={activeWorkspace==='tenants'?'active':''} onClick={()=>{setActiveWorkspace('tenants');setMobileNavOpen(false)}}><Users size={18}/> Students & tenants</button>
        <button className={activeWorkspace==='bookings'?'active':''} onClick={()=>{setActiveWorkspace('bookings');setMobileNavOpen(false)}}><CalendarClock size={18}/> Bookings & visits</button>
        <button className={activeWorkspace==='room-issues'?'active':''} onClick={()=>{setActiveWorkspace('room-issues');setMobileNavOpen(false)}}><Wrench size={18}/> Room issues</button>
        <a href="#/landlord-setup" onClick={()=>setMobileNavOpen(false)}><ShieldCheck size={18}/> Profile & verification</a>
      </nav>
      <div className="lhd-sidebar-footer"><ShieldCheck size={17}/><span><b>Verified landlord</b><small>Manage your properties and residents.</small></span></div>
    </aside>
    <div className="lhd-workspace-content">
    <header className="lhd-header">
      <a className="lhd-brand" href="#/landlord"><img src={import.meta.env.BASE_URL + 'hostel-logo.png'} alt=""/><span><b>CHUKA HOUSE CONNECT</b><small>LANDLORD WORKSPACE</small></span></a>
      <div className="lhd-account"><span>{profile.full_name || user.email}</span><a href="#/landlord-setup">Profile & verification</a></div>
    </header>
    <main className="lhd-main">
      {activeWorkspace === 'room-issues' ? <LandlordRoomIssues/> : activeWorkspace === 'bookings' ? <LandlordBookingsVisits user={user} hostels={hostels}/> : activeWorkspace === 'payments' || activeWorkspace === 'tenants' ? <LandlordWorkspaceSections section={activeWorkspace} user={user} hostels={hostels}/> : activeWorkspace === 'overview' ? <div className="lhd-overview-shortcut"><h1>Welcome, {profile.full_name || 'Landlord'}</h1><p>Manage your hostels, room listings, payment instructions and student residents.</p><div className="lhd-overview-actions"><button onClick={()=>setActiveWorkspace('hostels')}>Manage hostels</button><button onClick={()=>setActiveWorkspace('payments')}>Set up payment details</button><button onClick={()=>setActiveWorkspace('tenants')}>Manage students</button></div></div> : <>
      <div className="lhd-page-heading">
        <div><span className="lhd-eyebrow">PROPERTY MANAGEMENT</span><h1>My hostels</h1><p>Manage all your hostels from one landlord account.</p></div>
        <button className="lhd-primary" type="button" onClick={() => { setShowForm(true); setNotice(''); setError('') }}><Plus size={18}/> Add hostel</button>
      </div>

      <div className="lhd-stats">
        <div><Building2 size={19}/><span><b>{hostels.length}</b><small>Total hostels</small></span></div>
        <div><CheckCircle2 size={19}/><span><b>{hostels.filter(item => item.status === 'approved').length}</b><small>Published</small></span></div>
      </div>

      {notice && <div className="lhd-notice" role="status"><CheckCircle2 size={18}/>{notice}</div>}
      {error && !showForm && <div className="lhd-error" role="alert">{error}</div>}

      {showForm && <section className="lhd-form-card">
        <div className="lhd-form-heading"><div><span className="lhd-eyebrow">{editingHostel ? 'EDIT PROPERTY' : 'NEW PROPERTY'}</span><h2>{editingHostel ? 'Edit hostel details' : 'Add a hostel'}</h2><p>Update this hostel's information independently. Existing room types and individual room records will not be modified.</p></div><button className="lhd-icon-button" type="button" onClick={() => { setShowForm(false); resetForm() }} aria-label="Close form"><X size={19}/></button></div>
        <form className="lhd-form" onSubmit={submitHostel}>
          <label className="lhd-field lhd-full">Hostel name<input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Sunrise Hostel" maxLength={120} required/></label>

          <div className="lhd-location-field lhd-full">
            <div><strong><MapPin size={18}/> Hostel GPS location</strong><p>Stand near the hostel entrance and capture its current location using your device.</p></div>
            <button type="button" className="lhd-location-button" onClick={captureLocation} disabled={locating}>{locating ? <RefreshCw className="lhd-spin" size={17}/> : <LocateFixed size={17}/>} {locating ? 'Getting location…' : latitude == null ? 'Get live location' : 'Refresh location'}</button>
            {latitude != null && <div className="lhd-coordinates"><CheckCircle2 size={17}/><span><b>Location captured</b><small>{latitude}, {longitude}</small><a href={mapUrl} target="_blank" rel="noreferrer">View pin on map ↗</a></span></div>}
            {locationMessage && <p className={latitude == null ? 'lhd-help lhd-location-warning' : 'lhd-help'} role="status">{locationMessage}</p>}
          </div>

          <div className="lhd-field"><span>Area</span><select value={areaChoice} onChange={e => setAreaChoice(e.target.value)} required><option value="">Choose an area</option>{AREAS.map(value => <option key={value} value={value}>{value === 'Custom' ? 'Other — enter area' : value}</option>)}</select></div>
          {areaChoice === 'Custom' && <label className="lhd-field">Enter area<input value={customArea} onChange={e => setCustomArea(e.target.value)} placeholder="Type the area or estate" maxLength={100} required/></label>}
          <label className="lhd-field lhd-full">Nearby landmark<input value={landmark} onChange={e => setLandmark(e.target.value)} placeholder="e.g. Near Chuka University main gate" maxLength={180} required/><small>Help students recognise the hostel's surroundings.</small></label>

          <div className="lhd-upload-section lhd-full">
            <div><strong><ImagePlus size={18}/> Cover / environment photos</strong><p>Add up to two clear photos showing the hostel exterior or general environment.</p></div>
            <div className="lhd-image-grid">
              {existingHostelImages.map((path, index) => <div className="lhd-image-preview" key={path}><img src={signedImages[path] || supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl} alt={index === 0 ? 'Current hostel cover' : 'Current hostel environment'}/><span>{index === 0 ? 'Current cover' : 'Current photo'}</span><button type="button" onClick={() => setExistingHostelImages(current => current.filter(item => item !== path))} aria-label="Remove current photo"><X size={15}/></button></div>)}
              {previews.map((url, index) => <div className="lhd-image-preview" key={url}><img src={url} alt="New hostel photo preview"/><span>New photo</span><button type="button" onClick={() => removeImage(index)} aria-label="Remove image"><X size={15}/></button></div>)}
              {images.length + existingHostelImages.length < 2 && <label className="lhd-upload-tile"><UploadCloud size={23}/><b>Add photo</b><small>{images.length + existingHostelImages.length}/2 selected · JPG, PNG or WebP</small><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={chooseImages}/></label>}
            </div>
            <small className="lhd-upload-note">Maximum 2 images · 10 MB each. These are public listing photos.</small>
          </div>

          {error && <div className="lhd-error lhd-full" role="alert">{error}</div>}
          <div className="lhd-form-actions lhd-full"><button type="button" className="lhd-secondary" onClick={() => { setShowForm(false); resetForm() }} disabled={saving}>Cancel</button><button type="submit" className="lhd-primary" disabled={saving}>{saving ? 'Saving hostel…' : editingHostel ? 'Save changes' : 'Save hostel'}</button></div>
        </form>
      </section>}

      {!hostelsLoading && hostels.length === 0 && !showForm && <section className="lhd-empty"><span><Building2 size={27}/></span><h2>No hostels added yet</h2><p>Start by adding your first hostel. You can register more properties under this same account.</p><button className="lhd-primary" type="button" onClick={() => setShowForm(true)}><Plus size={17}/> Add your first hostel</button></section>}

      {hostelsLoading && <div className="lhd-loading">Loading your hostels…</div>}
      {hostels.length > 0 && <section className="lhd-hostel-grid" aria-label="Your hostels">
        {hostels.map(hostel => <article className="lhd-hostel-card" key={hostel.id}>
          {hostel.image_paths?.[0] && signedImages[hostel.image_paths[0]] ? <img className="lhd-hostel-cover" src={signedImages[hostel.image_paths[0]]} alt={hostel.name}/> : <div className="lhd-hostel-cover lhd-hostel-placeholder"><Building2 size={30}/></div>}
          <div className="lhd-hostel-content"><div className="lhd-hostel-top"><span className={'lhd-pill lhd-pill-' + hostel.status}>{formatStatus(hostel.status)}</span><small>{new Date(hostel.submitted_at).toLocaleDateString()}</small></div><h2>{hostel.name}</h2><p><MapPin size={15}/>{hostel.area} · {hostel.landmark}</p><div className="lhd-hostel-footer"><a href={`https://www.openstreetmap.org/?mlat=${hostel.latitude}&mlon=${hostel.longitude}#map=18/${hostel.latitude}/${hostel.longitude}`} target="_blank" rel="noreferrer">View location ↗</a><span>{hostel.image_paths?.length ?? 0} / 2 photos</span><button type="button" onClick={() => openEditHostel(hostel)}>Edit hostel</button><button type="button" onClick={() => setRoomHostel(hostel)}>Manage rooms <ChevronRight size={13}/></button></div></div>
        </article>)}
      </section>}
      <div className="lhd-next-step"><ShieldCheck size={18}/><span><b>Room management is ready</b><small>Open any hostel above to add room types, media, pricing and individually numbered rooms.</small></span></div>
      </>}
    </main>
    <footer className="lhd-footer">© {new Date().getFullYear()} Chuka House Connect · A Chuka Comrades service</footer>
    </div>
  </div>
}

