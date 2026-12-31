import { useEffect, useMemo, useState } from 'react'
import { CalendarClock, CheckCircle2, Clock3, DoorOpen, RefreshCw, ShieldCheck, Users, XCircle } from 'lucide-react'
import { hostelSupabase as supabase } from '../lib/supabase.js'
import './landlord-bookings-visits.css'

const fmt = value => value ? new Date(value).toLocaleString() : '—'
const localInput = value => {
  const d = new Date(value)
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const label = value => (value || '').replaceAll('_', ' ')

export default function LandlordBookingsVisits({ user, hostels }) {
  const [requests, setRequests] = useState([])
  const [rooms, setRooms] = useState([])
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [openId, setOpenId] = useState('')
  const [roomChoice, setRoomChoice] = useState({})
  const [deadline, setDeadline] = useState({})
  const [visitTime, setVisitTime] = useState({})
  const [code, setCode] = useState({})
  const [notes, setNotes] = useState({})

  async function refresh() {
    setLoading(true); setError('')
    try {
      const [requestResult, typeResult] = await Promise.all([
        supabase.rpc('landlord_list_hostel_student_requests'),
        hostels.length
          ? supabase.from('hostel_room_types').select('id,hostel_id,name').in('hostel_id', hostels.map(h => h.id))
          : Promise.resolve({ data: [], error: null })
      ])
      if (requestResult.error) throw requestResult.error
      if (typeResult.error) throw typeResult.error
      const types = typeResult.data || []
      const roomResult = types.length
        ? await supabase.from('hostel_rooms').select('id,room_number,room_type_id,availability,listing_status').in('room_type_id', types.map(t => t.id)).eq('availability', 'available').eq('listing_status', 'published').order('room_number')
        : { data: [], error: null }
      if (roomResult.error) throw roomResult.error
      const typeMap = Object.fromEntries(types.map(t => [t.id, t]))
      const hostelMap = Object.fromEntries(hostels.map(h => [h.id, h.name]))
      setRequests(requestResult.data || [])
      setRooms((roomResult.data || []).map(r => ({ ...r, room_type_name: typeMap[r.room_type_id]?.name, hostel_id: typeMap[r.room_type_id]?.hostel_id, hostel_name: hostelMap[typeMap[r.room_type_id]?.hostel_id] })))
    } catch (e) { setError(e.message || 'Could not load booking and visit requests.') }
    finally { setLoading(false) }
  }
  useEffect(() => { refresh() }, [user?.uid, hostels.map(h => h.id).join('|')])

  const visible = useMemo(() => requests.filter(r => filter === 'all' || (filter === 'visits' ? r.request_type === 'visit' : r.request_type === 'booking')), [requests, filter])
  const counts = useMemo(() => ({
    pending: requests.filter(r => r.status === 'pending').length,
    visits: requests.filter(r => r.request_type === 'visit' && ['pending','accepted','visit_scheduled'].includes(r.status)).length,
    reserved: requests.filter(r => r.status === 'reserved').length,
    booked: requests.filter(r => r.status === 'booked').length
  }), [requests])

  async function manage(request, action, extra = {}) {
    setBusy(request.id); setError(''); setNotice('')
    try {
      const { error: callError } = await supabase.rpc('landlord_manage_hostel_student_request', {
        p_request_id: request.id,
        p_action: action,
        p_room_id: extra.room_id ?? null,
        p_reservation_expires_at: extra.reservation_expires_at ?? null,
        p_scheduled_visit_at: extra.scheduled_visit_at ?? null,
        p_landlord_note: notes[request.id]?.trim() || null
      })
      if (callError) throw callError
      setNotice(action === 'reserve' ? 'Room temporarily reserved until the selected deadline.' : action === 'release' ? 'Temporary reservation released. The room is available again.' : 'Request updated.')
      setOpenId(''); await refresh()
    } catch (e) { setError(e.message || 'Could not update this request.') }
    finally { setBusy('') }
  }
  async function reviewPayment(request, approve) {
    setBusy(request.id); setError(''); setNotice('')
    try {
      const { error: callError } = await supabase.rpc('landlord_review_hostel_booking_payment', {
        p_request_id: request.id, p_approve: approve, p_landlord_note: notes[request.id]?.trim() || null
      })
      if (callError) throw callError
      setNotice(approve ? 'Deposit code approved. The room is now marked fully booked.' : 'Deposit code rejected. The temporary reservation remains active until its deadline or release.')
      await refresh()
    } catch (e) { setError(e.message || 'Could not review the M-Pesa code.') }
    finally { setBusy('') }
  }
  async function recordCode(request) {
    setBusy(request.id); setError(''); setNotice('')
    try {
      const { error: callError } = await supabase.rpc('landlord_record_hostel_booking_mpesa_code', {
        p_request_id: request.id, p_mpesa_transaction_code: (code[request.id] || '').trim(),
        p_landlord_note: notes[request.id]?.trim() || null
      })
      if (callError) throw callError
      setNotice('M-Pesa code recorded and confirmed. The room is now marked fully booked.')
      setCode(v => ({ ...v, [request.id]: '' })); setOpenId(''); await refresh()
    } catch (e) { setError(e.message || 'Could not record the M-Pesa code.') }
    finally { setBusy('') }
  }

  return <section className="lbv-wrap">
    <div className="lbv-heading"><div><span className="lbv-eyebrow">HOSTEL MANAGEMENT</span><h1>Bookings & visits</h1><p>Manage student visit enquiries, temporary room reservations and offline deposit confirmations.</p></div><button className="lbv-refresh" onClick={refresh} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
    <div className="lbv-stats">
      <article><span>Pending requests</span><strong>{counts.pending}</strong></article>
      <article><span>Active visits</span><strong>{counts.visits}</strong></article>
      <article><span>Temporarily reserved</span><strong>{counts.reserved}</strong></article>
      <article><span>Fully booked</span><strong>{counts.booked}</strong></article>
    </div>
    <div className="lbv-note"><ShieldCheck size={17}/><span><b>Offline payments only.</b> Students pay you directly. This workspace records M-Pesa transaction codes and approval status only — it does not collect payment or track amounts.</span></div>
    {notice && <div className="lbv-notice"><CheckCircle2 size={17}/>{notice}</div>}
    {error && <div className="lbv-error"><XCircle size={17}/>{error}</div>}
    <div className="lbv-toolbar"><div className="lbv-tabs">
      {[['all','All requests'],['visits','Visits'],['bookings','Bookings']].map(([value,text])=><button key={value} className={filter===value?'active':''} onClick={()=>setFilter(value)}>{text}</button>)}
    </div><span>{visible.length} request{visible.length===1?'':'s'}</span></div>
    {loading ? <div className="lbv-empty">Loading requests…</div> : visible.length === 0 ? <div className="lbv-empty"><CalendarClock size={28}/><h2>No {filter==='all'?'requests':filter+' requests'} yet</h2><p>New student visit and booking requests will appear here.</p></div> :
      <div className="lbv-list">{visible.map(r => {
        const availableRooms = rooms.filter(room => room.hostel_id === r.hostel_id && (!r.room_type_id || room.room_type_id === r.room_type_id))
        const isOpen = openId === r.id
        return <article className="lbv-card" key={r.id}>
          <div className="lbv-card-top"><div><span className="lbv-type">{r.request_type === 'visit' ? 'HOSTEL VISIT' : 'ROOM BOOKING'}</span><h2>{r.student_name || 'Student'}</h2><p>{r.registration_number || 'Registration unavailable'}{r.student_phone ? ` · ${r.student_phone}` : ''}</p></div><span className={`lbv-status lbv-${r.status}`}>{label(r.status)}</span></div>
          <div className="lbv-meta"><div><small>HOSTEL</small><strong>{r.hostel_name}</strong></div><div><small>ROOM TYPE</small><strong>{r.room_type_name || 'Any room type'}</strong></div><div><small>REQUESTED</small><strong>{fmt(r.created_at)}</strong></div>
          {r.preferred_visit_at && <div><small>PREFERRED VISIT</small><strong>{fmt(r.preferred_visit_at)}</strong></div>}
          {r.scheduled_visit_at && <div><small>SCHEDULED VISIT</small><strong>{fmt(r.scheduled_visit_at)}</strong></div>}
          {r.room_number && <div><small>ROOM</small><strong>{r.room_number}</strong></div>}
          {r.reservation_expires_at && <div><small>RESERVATION DEADLINE</small><strong>{fmt(r.reservation_expires_at)}</strong></div>}</div>
          {r.student_note && <p className="lbv-message"><b>Student note:</b> {r.student_note}</p>}
          {r.landlord_note && <p className="lbv-message"><b>Your note:</b> {r.landlord_note}</p>}
          {r.status === 'reserved' && <div className="lbv-payment"><div><span>DEPOSIT CONFIRMATION</span><strong>{label(r.payment_status)}</strong></div>{r.mpesa_transaction_code && <div><small>M-Pesa code · entered by {r.mpesa_code_entered_by || '—'}</small><strong>{r.mpesa_transaction_code}</strong></div>}</div>}
          {r.status === 'booked' && <div className="lbv-booked"><CheckCircle2 size={16}/> Deposit confirmed by landlord · room marked occupied</div>}
          <div className="lbv-card-actions">
            {['pending','accepted','visit_scheduled','reserved'].includes(r.status) && <button className="lbv-secondary" onClick={()=>setOpenId(isOpen?'':r.id)}>{isOpen?'Close actions':'Manage request'}</button>}
            {r.status === 'pending' && <button className="lbv-danger" disabled={busy===r.id} onClick={()=>manage(r,'reject')}>Reject</button>}
          </div>
          {isOpen && <div className="lbv-action-panel">
            <label>Note to student (optional)<textarea value={notes[r.id] || ''} onChange={e=>setNotes(v=>({...v,[r.id]:e.target.value}))} maxLength={1000} placeholder="Add a short message"/></label>
            {r.request_type === 'visit' && ['pending','accepted','visit_scheduled'].includes(r.status) && <div className="lbv-action-group"><h3>Visit request</h3>
              <label>Schedule date and time<input type="datetime-local" min={localInput(new Date())} value={visitTime[r.id] || (r.scheduled_visit_at ? localInput(r.scheduled_visit_at) : '')} onChange={e=>setVisitTime(v=>({...v,[r.id]:e.target.value}))}/></label>
              <div className="lbv-buttons">{r.status==='pending' && <button onClick={()=>manage(r,'accept')} disabled={busy===r.id}>Accept request</button>}<button onClick={()=>manage(r,'schedule_visit',{scheduled_visit_at:visitTime[r.id] ? new Date(visitTime[r.id]).toISOString() : null})} disabled={busy===r.id||!visitTime[r.id]}>Schedule visit</button>{r.status==='visit_scheduled' && <button onClick={()=>manage(r,'complete')} disabled={busy===r.id}>Mark completed</button>}</div>
            </div>}
            {r.request_type === 'booking' && ['pending','accepted'].includes(r.status) && <div className="lbv-action-group"><h3>Temporary room reservation</h3>
              <label>Available physical room<select value={roomChoice[r.id] || ''} onChange={e=>setRoomChoice(v=>({...v,[r.id]:e.target.value}))}><option value="">Choose a room</option>{availableRooms.map(room=><option key={room.id} value={room.id}>{room.hostel_name} · {room.room_type_name} · {room.room_number}</option>)}</select></label>
              <label>Reservation deadline<input type="datetime-local" min={localInput(new Date())} value={deadline[r.id] || ''} onChange={e=>setDeadline(v=>({...v,[r.id]:e.target.value}))}/><small>Choose the exact date and time the temporary hold should expire.</small></label>
              <div className="lbv-buttons">{r.status==='pending' && <button className="lbv-light" onClick={()=>manage(r,'accept')} disabled={busy===r.id}>Accept enquiry</button>}<button onClick={()=>manage(r,'reserve',{room_id:roomChoice[r.id],reservation_expires_at:deadline[r.id] ? new Date(deadline[r.id]).toISOString() : null})} disabled={busy===r.id||!roomChoice[r.id]||!deadline[r.id]}>Reserve room</button></div>
            </div>}
            {r.status === 'reserved' && <div className="lbv-action-group"><h3>Deposit confirmation</h3>
              {r.payment_status==='submitted' && r.mpesa_transaction_code && <div className="lbv-code-box"><small>STUDENT-SUBMITTED M-PESA CODE</small><strong>{r.mpesa_transaction_code}</strong><div className="lbv-buttons"><button onClick={()=>reviewPayment(r,true)} disabled={busy===r.id}>Approve code</button><button className="lbv-light" onClick={()=>reviewPayment(r,false)} disabled={busy===r.id}>Reject code</button></div></div>}
              <label>Enter code received directly from student<input value={code[r.id] || ''} onChange={e=>setCode(v=>({...v,[r.id]:e.target.value.toUpperCase().replace(/\s/g,'')}))} maxLength={24} placeholder="e.g. QGH7ABC123"/></label>
              <div className="lbv-buttons"><button onClick={()=>recordCode(r)} disabled={busy===r.id||(code[r.id]||'').trim().length<6}>Record & confirm deposit</button><button className="lbv-light" onClick={()=>manage(r,'release')} disabled={busy===r.id}>Release room</button></div>
            </div>}
          </div>}
          <div className="lbv-created"><Clock3 size={13}/> Request ID · {r.id.slice(0,8).toUpperCase()}</div>
        </article>
      })}</div>}
  </section>
}
