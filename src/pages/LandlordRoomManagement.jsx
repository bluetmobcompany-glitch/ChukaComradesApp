import { useEffect, useState } from 'react'
import { ArrowLeft, BedDouble, CheckCircle2, ChevronRight, Film, ImagePlus, LoaderCircle, MapPin, Plus, Trash2, UploadCloud, X } from 'lucide-react'
import { supabase } from '../lib/supabase.js'
import './landlord-room-management.css'

const BUCKET = 'hostel-room-media'
const IMAGE_MAX = 10 * 1024 * 1024
const VIDEO_MAX = 100 * 1024 * 1024
const PRESET_TYPES = ['Single room', 'Bedsitter', 'Double room', 'One-bedroom', 'Two-bedroom', 'Shared room']
const PROVIDED_OPTIONS = ['Bed', 'Mattress', 'Wardrobe', 'Study desk', 'Chair', 'Curtains', 'Cooking area', 'Water tank']
const INCLUDED_OPTIONS = ['Water', 'Electricity', 'Wi-Fi', 'Garbage collection', 'Security', 'Cleaning']
const AVAILABILITY = [
  { value: 'available', label: 'Available' },
  { value: 'occupied', label: 'Occupied' },
  { value: 'reserved', label: 'Reserved' },
  { value: 'maintenance', label: 'Under maintenance' }
]

const money = value => Number(value || 0).toLocaleString('en-KE', { maximumFractionDigits: 0 })
const fileSafe = name => name.toLowerCase().replace(/[^a-z0-9.-]+/g, '-').slice(-70)

function ChoiceList({ title, options, selected, onChange, placeholder }) {
  const [custom, setCustom] = useState('')
  function toggle(value) {
    onChange(selected.includes(value) ? selected.filter(item => item !== value) : [...selected, value])
  }
  function addCustom(event) {
    event.preventDefault()
    const value = custom.trim()
    if (value && !selected.some(item => item.toLowerCase() === value.toLowerCase())) onChange([...selected, value])
    setCustom('')
  }
  return <div className="lrm-choice-block">
    <strong>{title}</strong>
    <div className="lrm-choice-list">{options.map(option => <label className={selected.includes(option) ? 'is-selected' : ''} key={option}>
      <input type="checkbox" checked={selected.includes(option)} onChange={() => toggle(option)}/><span>{option}</span>
    </label>)}</div>
    <form className="lrm-custom-choice" onSubmit={addCustom}>
      <input value={custom} onChange={event => setCustom(event.target.value)} placeholder={placeholder}/>
      <button type="submit" disabled={!custom.trim()}>Add</button>
    </form>
    {selected.filter(item => !options.includes(item)).length > 0 && <div className="lrm-custom-tags">{selected.filter(item => !options.includes(item)).map(item => <button type="button" key={item} onClick={() => toggle(item)}>{item} <X size={12}/></button>)}</div>}
  </div>
}

export default function LandlordRoomManagement({ user, hostel, onBack }) {
  const [roomTypes, setRoomTypes] = useState([])
  const [roomsByType, setRoomsByType] = useState({})
  const [chargesByRoom, setChargesByRoom] = useState({})
  const [payingRoom, setPayingRoom] = useState('')
  const [loading, setLoading] = useState(true)
  const [showTypeForm, setShowTypeForm] = useState(false)
  const [editingType, setEditingType] = useState(null)
  const [existingTypeImages, setExistingTypeImages] = useState([])
  const [existingVideoPath, setExistingVideoPath] = useState(null)
  const [savingType, setSavingType] = useState(false)
  const [savingRoom, setSavingRoom] = useState(false)
  const [activeType, setActiveType] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [typeName, setTypeName] = useState('')
  const [customTypeName, setCustomTypeName] = useState('')
  const [description, setDescription] = useState('')
  const [rent, setRent] = useState('')
  const [period, setPeriod] = useState('month')
  const [deposit, setDeposit] = useState('0')
  const [provided, setProvided] = useState([])
  const [included, setIncluded] = useState([])
  const [images, setImages] = useState([])
  const [video, setVideo] = useState(null)
  const [imagePreviews, setImagePreviews] = useState([])
  const [videoPreview, setVideoPreview] = useState('')
  const [roomNumber, setRoomNumber] = useState('')
  const [roomRent, setRoomRent] = useState('')
  const [roomDeposit, setRoomDeposit] = useState('')
  const [roomAvailability, setRoomAvailability] = useState('available')

  useEffect(() => {
    const urls = images.map(file => URL.createObjectURL(file))
    setImagePreviews(urls)
    return () => urls.forEach(url => URL.revokeObjectURL(url))
  }, [images])

  useEffect(() => {
    if (!video) { setVideoPreview(''); return }
    const url = URL.createObjectURL(video)
    setVideoPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [video])

  async function loadData() {
    setLoading(true)
    setError('')
    try {
      const { data: types, error: typeError } = await supabase.from('hostel_room_types')
        .select('*').eq('hostel_id', hostel.id).order('created_at', { ascending: false })
      if (typeError) throw typeError
      const rows = types ?? []
      setRoomTypes(rows)
      if (rows.length) {
        const { data: rooms, error: roomError } = await supabase.from('hostel_rooms')
          .select('*').in('room_type_id', rows.map(item => item.id)).order('room_number')
        if (roomError) throw roomError
        const grouped = {}
        for (const room of rooms ?? []) (grouped[room.room_type_id] ||= []).push(room)
        setRoomsByType(grouped)
        const roomIds = (rooms ?? []).map(room => room.id)
        if (roomIds.length) {
          const { data: charges, error: chargeError } = await supabase.from('room_listing_charges').select('id,room_id,amount_kes,status,paystack_reference').in('room_id', roomIds)
          if (chargeError) throw chargeError
          setChargesByRoom(Object.fromEntries((charges ?? []).map(charge => [charge.room_id, charge])))
        } else setChargesByRoom({})
      } else { setRoomsByType({}); setChargesByRoom({}) }
    } catch (e) {
      setError(e.message || 'Could not load room details.')
    } finally { setLoading(false) }
  }

  useEffect(() => { loadData() }, [hostel.id])

  function resetTypeForm() {
    setTypeName(''); setCustomTypeName(''); setDescription(''); setRent(''); setPeriod('month')
    setDeposit('0'); setProvided([]); setIncluded([]); setImages([]); setVideo(null); setExistingTypeImages([]); setExistingVideoPath(null); setEditingType(null); setError('')
  }

  function chooseTypeImages(event) {
    const selected = Array.from(event.target.files ?? [])
    if (selected.length + images.length + existingTypeImages.length > 2) { setError('A room type can have a maximum of two photos in total. Remove an existing photo before adding another.'); event.target.value = ''; return }
    const invalid = selected.find(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > IMAGE_MAX)
    if (invalid) { setError('Room photos must be JPG, PNG or WebP and no larger than 10 MB each.'); event.target.value = ''; return }
    setError(''); setImages(current => [...current, ...selected]); event.target.value = ''
  }

  function chooseVideo(event) {
    const file = event.target.files?.[0]
    if (!file) return
    if (!['video/mp4', 'video/webm', 'video/quicktime'].includes(file.type) || file.size > VIDEO_MAX) {
      setError('Video must be MP4, WebM or MOV and no larger than 100 MB.')
      event.target.value = ''
      return
    }
    setError(''); setVideo(file); event.target.value = ''
  }

  function openEditType(type) {
    setActiveType(null)
    setEditingType(type)
    const isPreset = PRESET_TYPES.includes(type.name)
    setTypeName(isPreset ? type.name : 'Custom')
    setCustomTypeName(isPreset ? '' : type.name)
    setDescription(type.description || '')
    setRent(String(type.rent_amount ?? ''))
    setPeriod(type.rent_period || 'month')
    setDeposit(String(type.deposit_amount ?? 0))
    setProvided(type.provided_items ?? [])
    setIncluded(type.included_in_rent ?? [])
    setImages([])
    setVideo(null)
    setExistingTypeImages(type.image_paths ?? [])
    setExistingVideoPath(type.video_path || null)
    setError(''); setNotice(''); setShowTypeForm(true)
  }

  async function saveRoomType(event) {
    event.preventDefault()
    setError(''); setNotice('')
    const finalName = typeName === 'Custom' ? customTypeName.trim() : typeName.trim()
    if (!finalName || !rent || Number(rent) < 0 || Number(deposit || 0) < 0) { setError('Enter a room type name, rent and a valid deposit amount.'); return }
    if (roomTypes.some(item => item.id !== editingType?.id && item.name.toLowerCase() === finalName.toLowerCase())) { setError('This room type already exists in this hostel.'); return }
    setSavingType(true)
    const typeId = editingType?.id || crypto.randomUUID()
    const uploaded = []
    try {
      for (let index = 0; index < images.length; index += 1) {
        const file = images[index]
        const path = `${user.uid}/${hostel.id}/${typeId}/photo-${index + 1}-${Date.now()}-${fileSafe(file.name)}`
        const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false })
        if (uploadError) throw uploadError
        uploaded.push(path)
      }
      let videoPath = null
      if (video) {
        videoPath = `${user.uid}/${hostel.id}/${typeId}/video-${Date.now()}-${fileSafe(video.name)}`
        const { error: videoError } = await supabase.storage.from(BUCKET).upload(videoPath, video, { contentType: video.type, upsert: false })
        if (videoError) throw videoError
        uploaded.push(videoPath)
      }
      const values = {
        id: typeId, hostel_id: hostel.id, name: finalName, description: description.trim(),
        rent_amount: Number(rent), rent_period: period, deposit_amount: Number(deposit || 0),
        provided_items: provided, included_in_rent: included,
        image_paths: [...existingTypeImages, ...uploaded.filter(path => !path.includes('/video-'))],
        video_path: videoPath || (editingType ? existingVideoPath : null)
      }
      const query = editingType
        ? supabase.from('hostel_room_types').update(values).eq('id', typeId)
        : supabase.from('hostel_room_types').insert(values)
      const { data, error: saveError } = await query.select().single()
      if (saveError) throw saveError
      if (editingType) {
        setRoomTypes(current => current.map(item => item.id === data.id ? data : item))
        setActiveType(data)
        setNotice(`${finalName} details updated. Individual rooms and their listing payments were not changed.`)
      } else {
        setRoomTypes(current => [data, ...current])
        setRoomsByType(current => ({ ...current, [data.id]: [] }))
        setNotice(`${finalName} has been added to ${hostel.name}.`)
      }
      setShowTypeForm(false); resetTypeForm()
    } catch (e) {
      if (uploaded.length) await supabase.storage.from(BUCKET).remove(uploaded)
      setError(e.message || 'Could not save this room type.')
    } finally { setSavingType(false) }
  }

  async function startRoomPayment(room) {
    setError(''); setNotice(''); setPayingRoom(room.id)
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('hostel-room-payment', {
        body: { action: 'initialize', roomId: room.id }
      })
      if (invokeError) throw invokeError
      if (data?.error) throw new Error(data.error)
      if (data?.alreadyPaid) {
        await loadData()
        setNotice(data?.recovered ? 'Your successful payment was recovered and the room is now published.' : 'This room listing is already paid or free.')
        return
      }
      if (!data?.authorizationUrl) throw new Error('Paystack checkout could not be opened.')
      window.location.assign(data.authorizationUrl)
    } catch (e) {
      setError(e.message || 'Could not start Paystack checkout. Your room remains unpublished; you can safely continue payment from this page.')
    } finally { setPayingRoom('') }
  }

  async function addRoom(event) {
    event.preventDefault()
    setError(''); setNotice('')
    if (!activeType || !roomNumber.trim()) { setError('Enter the room number.'); return }
    if ((roomsByType[activeType.id] ?? []).some(room => room.room_number.toLowerCase() === roomNumber.trim().toLowerCase())) {
      setError('That room number already exists under this room type.')
      return
    }
    if ((roomRent !== '' && Number(roomRent) < 0) || (roomDeposit !== '' && Number(roomDeposit) < 0)) {
      setError('Room price overrides cannot be negative.')
      return
    }

    setSavingRoom(true)
    try {
      const roomId = crypto.randomUUID()
      const values = {
        id: roomId,
        room_type_id: activeType.id,
        room_number: roomNumber.trim(),
        availability: roomAvailability,
        availability_manual_override: roomAvailability,
        rent_override: roomRent === '' ? null : Number(roomRent),
        deposit_override: roomDeposit === '' ? null : Number(roomDeposit)
      }

      let roomRecord
      const { data, error: insertError } = await supabase.from('hostel_rooms').insert(values).select().single()
      if (insertError) {
        // An interrupted response can occur after Postgres committed the insert.
        // Look up the client-generated ID before deciding whether the insert failed.
        const { data: recoveredRoom, error: recoveryError } = await supabase.from('hostel_rooms')
          .select('*').eq('id', roomId).maybeSingle()
        if (recoveryError || !recoveredRoom) throw insertError
        roomRecord = recoveredRoom
      } else {
        const { data: savedRoom, error: savedRoomError } = await supabase.from('hostel_rooms')
          .select('*').eq('id', roomId).single()
        if (savedRoomError) throw savedRoomError
        roomRecord = savedRoom || data
      }

      setRoomsByType(current => ({
        ...current,
        [activeType.id]: [...(current[activeType.id] ?? []), roomRecord]
          .sort((a, b) => a.room_number.localeCompare(b.room_number, undefined, { numeric: true }))
      }))

      const { data: charge, error: chargeError } = await supabase.from('room_listing_charges')
        .select('id,room_id,amount_kes,status,paystack_reference')
        .eq('room_id', roomRecord.id).maybeSingle()
      if (chargeError) throw chargeError
      if (charge) setChargesByRoom(current => ({ ...current, [roomRecord.id]: charge }))

      setRoomNumber(''); setRoomRent(''); setRoomDeposit(''); setRoomAvailability('available')

      if (charge?.status === 'pending') {
        setNotice(`Room ${roomRecord.room_number} is saved. Opening the KSh 200 secure listing payment…`)
        await startRoomPayment(roomRecord)
      } else if (charge?.status === 'free' || charge?.status === 'paid') {
        setNotice(`Room ${roomRecord.room_number} has been added and published.`)
      } else {
        await loadData()
        setError('The room was saved, but its listing charge could not be confirmed. Refresh this page before trying again.')
      }
    } catch (e) {
      setError(e.message || 'Could not add this room.')
      await loadData()
    } finally { setSavingRoom(false) }
  }

  async function changeAvailability(room, availability) {
    setError(''); setNotice('')
    const { data, error: updateError } = await supabase.from('hostel_rooms').update({ availability_manual_override: availability, updated_at: new Date().toISOString() }).eq('id', room.id).select().single()
    if (updateError) { setError(updateError.message || 'Could not update room availability.'); return }
    setRoomsByType(current => ({ ...current, [room.room_type_id]: (current[room.room_type_id] ?? []).map(item => item.id === room.id ? data : item) }))
    setNotice(`Room ${room.room_number} availability updated.`)
  }

  async function removeRoom(room) {
    if (!window.confirm(`Remove room ${room.room_number}? This cannot be undone.`)) return
    const { error: deleteError } = await supabase.from('hostel_rooms').delete().eq('id', room.id)
    if (deleteError) { setError(deleteError.message); return }
    setRoomsByType(current => ({ ...current, [room.room_type_id]: (current[room.room_type_id] ?? []).filter(item => item.id !== room.id) }))
  }

  function publicUrl(path) {
    return path ? supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl : ''
  }

  if (activeType) {
    const rooms = roomsByType[activeType.id] ?? []
    const hostelRoomCount = Object.values(roomsByType).reduce((total, roomList) => total + roomList.length, 0)
    const photos = activeType.image_paths ?? []
    return <div className="lrm-page">
      <header className="lrm-header"><button type="button" onClick={() => { setActiveType(null); setError(''); setNotice('') }}><ArrowLeft size={17}/> All room types</button><span>{hostel.name}</span></header>
      <main className="lrm-main">
        <div className="lrm-heading"><div><span className="lrm-kicker">ROOM TYPE MANAGEMENT</span><h1>{activeType.name}</h1><p>{activeType.description || 'Manage the physical rooms belonging to this room type.'}</p></div><span className="lrm-count"><b>{hostelRoomCount}</b> {hostelRoomCount === 1 ? 'individual room' : 'individual rooms'} total</span></div>
        <section className="lrm-type-summary">
          <div className="lrm-summary-edit"><button type="button" className="lrm-secondary" onClick={() => openEditType(activeType)}><ImagePlus size={15}/> Edit room type details & media</button></div>
          <div className="lrm-media-gallery">{photos.map(path => <img key={path} src={publicUrl(path)} alt={activeType.name}/>)}{activeType.video_path && <video src={publicUrl(activeType.video_path)} controls preload="metadata"/>}</div>
          <div className="lrm-price-grid"><div><small>Rent</small><strong>KSh {money(activeType.rent_amount)}</strong><span>per {activeType.rent_period}</span></div><div><small>Deposit</small><strong>{Number(activeType.deposit_amount) ? `KSh ${money(activeType.deposit_amount)}` : 'No deposit'}</strong><span>At move-in</span></div></div>
          <div className="lrm-summary-lists"><div><b>What's provided</b><p>{(activeType.provided_items ?? []).join(', ') || 'Not specified'}</p></div><div><b>Included in rent</b><p>{(activeType.included_in_rent ?? []).join(', ') || 'Nothing specified'}</p></div></div>
        </section>
        <section className="lrm-panel">
          <div className="lrm-section-title"><div><h2>Individual rooms</h2><p>Add each physical room number separately. {rooms.length} in this room type.</p></div><span className="lrm-count">{hostelRoomCount} total</span></div>
          <form className="lrm-room-form" onSubmit={addRoom}>
            <label>Room number<input value={roomNumber} onChange={e => setRoomNumber(e.target.value)} placeholder="e.g. A1, 101, B-02" maxLength={40} required/></label>
            <label>Availability<select value={roomAvailability} onChange={e => setRoomAvailability(e.target.value)}>{AVAILABILITY.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
            <label>Rent override (optional)<input type="number" min="0" step="1" value={roomRent} onChange={e => setRoomRent(e.target.value)} placeholder={`Use KSh ${money(activeType.rent_amount)} default`}/></label>
            <label>Deposit override (optional)<input type="number" min="0" step="1" value={roomDeposit} onChange={e => setRoomDeposit(e.target.value)} placeholder={`Use KSh ${money(activeType.deposit_amount)} default`}/></label>
            <small className="lrm-payment-note">Your first room listing is free. Each additional room costs KSh 200 and opens Paystack checkout immediately.</small>
            <button className="lrm-primary" type="submit" disabled={savingRoom}><Plus size={16}/>{savingRoom ? 'Saving room…' : 'Add room'}</button>
          </form>
          {rooms.length === 0 ? <div className="lrm-empty-small"><BedDouble size={24}/><b>No rooms added yet</b><span>Enter the first room number above.</span></div> : <div className="lrm-room-list">{rooms.map(room => <article className="lrm-room-row" key={room.id}>
            <div className="lrm-room-icon"><BedDouble size={19}/></div><div className="lrm-room-copy"><b>{room.room_number}</b><small>{room.rent_override != null ? `KSh ${money(room.rent_override)} override` : `KSh ${money(activeType.rent_amount)} default rent`}</small><small className={room.listing_status==='published'?'lrm-listing-live':'lrm-listing-pending'}>{room.listing_status==='published'?'Published':'Payment required to publish'}</small></div>
            {(chargesByRoom[room.id]?.status === 'pending' || (['free', 'paid'].includes(chargesByRoom[room.id]?.status) && room.listing_status !== 'published')) && <button type="button" className="lrm-pay-listing" onClick={()=>startRoomPayment(room)} disabled={payingRoom===room.id}>{payingRoom===room.id?'Checking…':chargesByRoom[room.id]?.status==='pending'?'Continue payment':'Retry publication'}</button>}
            <select aria-label={`Availability for room ${room.room_number}`} value={room.availability} onChange={e => changeAvailability(room, e.target.value)}>{AVAILABILITY.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
            <button type="button" className="lrm-delete" onClick={() => removeRoom(room)} aria-label={`Remove room ${room.room_number}`}><Trash2 size={16}/></button>
          </article>)}</div>}
        </section>
        {notice && <div className="lrm-success" role="status"><CheckCircle2 size={17}/>{notice}</div>}
        {error && <div className="lrm-error" role="alert">{error}</div>}
      </main>
    </div>
  }

  return <div className="lrm-page">
    <header className="lrm-header"><button type="button" onClick={onBack}><ArrowLeft size={17}/> My hostels</button><span>CHUKA HOUSE CONNECT</span></header>
    <main className="lrm-main">
      <div className="lrm-hostel-banner"><div><span className="lrm-kicker">MANAGING HOSTEL</span><h1>{hostel.name}</h1><p><MapPin size={15}/>{hostel.area} · {hostel.landmark}</p></div><span className="lrm-published">Published</span></div>
      {notice && <div className="lrm-success" role="status"><CheckCircle2 size={17}/>{notice}</div>}
      {error && <div className="lrm-error" role="alert">{error}</div>}
      <div className="lrm-heading"><div><span className="lrm-kicker">ROOM CONFIGURATION</span><h2>Room types</h2><p>Each room type has its own pricing, facilities, photos, video and numbered rooms.</p></div><button className="lrm-primary" type="button" onClick={() => { setShowTypeForm(true); setNotice(''); setError('') }}><Plus size={17}/> Add room type</button></div>
      {loading ? <div className="lrm-loading"><LoaderCircle size={20}/> Loading room types…</div> : roomTypes.length === 0 ? <section className="lrm-empty"><BedDouble size={30}/><h3>No room types yet</h3><p>Start with a single room, bedsitter or your own custom room type.</p><button className="lrm-primary" type="button" onClick={() => setShowTypeForm(true)}><Plus size={16}/> Add first room type</button></section> : <div className="lrm-type-grid">{roomTypes.map(type => {
        const rooms = roomsByType[type.id] ?? []
        const available = rooms.filter(room => room.availability === 'available').length
        const firstPhoto = type.image_paths?.[0]
        return <button className="lrm-type-card" type="button" key={type.id} onClick={() => { setActiveType(type); setError(''); setNotice('') }}>
          {firstPhoto ? <img src={publicUrl(firstPhoto)} alt={type.name}/> : <div className="lrm-type-placeholder"><BedDouble size={27}/></div>}
          <div className="lrm-type-card-copy"><div><h3>{type.name}</h3><ChevronRight size={18}/></div><strong>KSh {money(type.rent_amount)} <small>/ {type.rent_period}</small></strong><span>{rooms.length} rooms · {available} available</span></div>
        </button>
      })}</div>}
      {showTypeForm && <div className="lrm-modal-backdrop"><section className="lrm-form-modal" role="dialog" aria-modal="true" aria-labelledby="lrm-form-title">
        <div className="lrm-modal-heading"><div><span className="lrm-kicker">{editingType ? 'EDIT ROOM CATEGORY' : 'NEW ROOM CATEGORY'}</span><h2 id="lrm-form-title">{editingType ? 'Edit room type' : 'Add room type'}</h2><p>Changes here affect the room category details only. Individual room numbers, availability and listing payments remain unchanged.</p></div><button type="button" onClick={() => { setShowTypeForm(false); resetTypeForm() }} aria-label="Close"><X size={19}/></button></div>
        <form className="lrm-form" onSubmit={saveRoomType}>
          <label className="lrm-field">Room type<select value={typeName} onChange={e => setTypeName(e.target.value)} required><option value="">Choose a suggested type</option>{PRESET_TYPES.map(value => <option key={value} value={value}>{value}</option>)}<option value="Custom">Custom room type</option></select></label>
          {typeName === 'Custom' && <label className="lrm-field">Custom type name<input value={customTypeName} onChange={e => setCustomTypeName(e.target.value)} placeholder="e.g. Executive bedsitter" maxLength={100} required/></label>}
          <label className="lrm-field lrm-wide">Description (optional)<textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} maxLength={1200} placeholder="Describe the room layout, size or special features."/></label>
          <div className="lrm-form-row"><label className="lrm-field">Rent amount (KSh)<input type="number" min="0" step="1" value={rent} onChange={e => setRent(e.target.value)} required placeholder="e.g. 4000"/></label><label className="lrm-field">Payment period<select value={period} onChange={e => setPeriod(e.target.value)}><option value="month">Per month</option><option value="semester">Per semester</option></select></label></div>
          <label className="lrm-field">Deposit (KSh)<input type="number" min="0" step="1" value={deposit} onChange={e => setDeposit(e.target.value)} placeholder="0 = no deposit"/></label>
          <ChoiceList title="What's provided in the room?" options={PROVIDED_OPTIONS} selected={provided} onChange={setProvided} placeholder="Add another provided item"/>
          <ChoiceList title="What's included in the rent?" options={INCLUDED_OPTIONS} selected={included} onChange={setIncluded} placeholder="Add another included service"/>
          <div className="lrm-media-upload lrm-wide"><div><strong><ImagePlus size={17}/> Room photos</strong><small>Maximum 2 total · JPG, PNG or WebP · 10 MB each</small></div><div className="lrm-photo-picker">{existingTypeImages.map((path,index) => <div className="lrm-photo-preview" key={path}><img src={publicUrl(path)} alt={`Existing room photo ${index + 1}`}/><button type="button" onClick={() => setExistingTypeImages(current => current.filter(item => item !== path))} aria-label="Remove existing photo"><X size={14}/></button></div>)}{imagePreviews.map((url,index) => <div className="lrm-photo-preview" key={url}><img src={url} alt={`New room photo ${index + 1}`}/><button type="button" onClick={() => setImages(current => current.filter((_,i) => i !== index))} aria-label="Remove photo"><X size={14}/></button></div>)}{images.length + existingTypeImages.length < 2 && <label className="lrm-upload-tile"><UploadCloud size={21}/><span>Add photo</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={chooseTypeImages}/></label>}</div></div>
          <div className="lrm-media-upload lrm-wide"><div><strong><Film size={17}/> Room video (optional)</strong><small>One video · MP4, WebM or MOV · Maximum 100 MB</small></div>{videoPreview ? <div className="lrm-video-preview"><video src={videoPreview} controls/><button type="button" onClick={() => setVideo(null)}><X size={14}/> Remove new video</button></div> : existingVideoPath ? <div className="lrm-video-preview"><video src={publicUrl(existingVideoPath)} controls preload="metadata"/><button type="button" onClick={() => setExistingVideoPath(null)}><X size={14}/> Remove current video</button></div> : <label className="lrm-video-picker"><UploadCloud size={20}/><span>Upload room video</span><input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={chooseVideo}/></label>}</div>
          {error && <div className="lrm-error lrm-wide" role="alert">{error}</div>}
          <div className="lrm-form-actions lrm-wide"><button type="button" className="lrm-cancel" disabled={savingType} onClick={() => { setShowTypeForm(false); resetTypeForm() }}>Cancel</button><button type="submit" className="lrm-primary" disabled={savingType}>{savingType ? 'Saving room type…' : editingType ? 'Save changes' : 'Save room type'}</button></div>
        </form>
      </section></div>}
    </main>
  </div>
}
