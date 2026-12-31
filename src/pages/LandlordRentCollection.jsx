import { useEffect, useState } from 'react'
import { hostelSupabase as supabase } from '../lib/supabase.js'
import './landlord-rent-collection.css'

const today = () => new Date().toISOString().slice(0, 10)
const money = value => Number(value || 0).toLocaleString('en-KE')

export default function LandlordRentCollection() {
  const [residents, setResidents] = useState([])
  const [charges, setCharges] = useState({})
  const [queue, setQueue] = useState([])
  const [history, setHistory] = useState({})
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [chargeFor, setChargeFor] = useState('')
  const [chargeType, setChargeType] = useState('rent')
  const [period, setPeriod] = useState('')
  const [dueDate, setDueDate] = useState(today())
  const [paymentFor, setPaymentFor] = useState('')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('mpesa')
  const [reference, setReference] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [residentResult, queueResult, historyResult] = await Promise.all([
        supabase.rpc('landlord_list_active_room_residents'),
        supabase.rpc('landlord_payment_confirmation_queue'),
        supabase.rpc('landlord_room_payment_history')
      ])
      if (residentResult.error) throw residentResult.error
      if (queueResult.error) throw queueResult.error
      if (historyResult.error) throw historyResult.error
      const people = residentResult.data || []
      setResidents(people)
      setQueue(queueResult.data || [])
      const historyGroups = {}
      for (const payment of historyResult.data || []) {
        const key = payment.room_id ? payment.room_id + ':' + payment.student_id : ''
        // The RPC returns room_number and hostel; use the active resident identity
        // to attach each record to its matching room/student card.
        const person = people.find(p => p.student_id === payment.student_id && p.room_number === payment.room_number && p.hostel_name === payment.hostel_name)
        const groupKey = person ? person.room_id + ':' + person.student_id : key
        if (groupKey) (historyGroups[groupKey] ||= []).push(payment)
      }
      setHistory(historyGroups)
      if (people.length) {
        const { data, error: chargeError } = await supabase.from('hostel_room_charges')
          .select('*')
          .in('room_id', [...new Set(people.map(person => person.room_id))])
          .in('student_id', [...new Set(people.map(person => person.student_id))])
          .neq('status', 'cancelled')
          .order('due_date', { ascending: false })
        if (chargeError) throw chargeError
        const grouped = {}
        for (const charge of data || []) {
          const key = charge.room_id + ':' + charge.student_id
          ;(grouped[key] ||= []).push(charge)
        }
        setCharges(grouped)
      } else { setCharges({}); setHistory({}) }
    } catch (e) {
      setError(e.message || 'Could not load rent and deposit records.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    const refresh = () => load()
    window.addEventListener('hostel-resident-links-updated', refresh)
    return () => window.removeEventListener('hostel-resident-links-updated', refresh)
  }, [])

  async function addCharge(event, person) {
    event.preventDefault()
    const key = person.room_id + ':' + person.student_id
    setBusy(key); setError(''); setNotice('')
    try {
      const { error } = await supabase.rpc('landlord_create_room_charge', {
        p_room_id: person.room_id,
        p_student_id: person.student_id,
        p_charge_type: chargeType,
        p_period_label: period.trim(),
        p_due_date: dueDate
      })
      if (error) throw error
      setNotice(chargeType === 'rent' ? 'Rent charge added.' : 'Deposit charge added.')
      setChargeFor(''); setPeriod('')
      await load()
    } catch (e) {
      setError(e.message || 'Could not add the charge.')
    } finally { setBusy('') }
  }

  async function recordManual(event, charge) {
    event.preventDefault()
    setBusy(charge.id); setError(''); setNotice('')
    try {
      const { error } = await supabase.rpc('landlord_record_room_payment', {
        p_charge_id: charge.id,
        p_amount_kes: Number(amount),
        p_method: method,
        p_reference: reference.trim() || null
      })
      if (error) throw error
      setNotice('Payment recorded and the outstanding balance updated.')
      setPaymentFor(''); setAmount(''); setReference('')
      await load()
    } catch (e) {
      setError(e.message || 'Could not record payment.')
    } finally { setBusy('') }
  }

  async function review(item, confirm) {
    setBusy(item.submission_id); setError(''); setNotice('')
    try {
      const { error } = await supabase.rpc('landlord_review_student_payment', {
        p_submission_id: item.submission_id,
        p_confirm: confirm,
        p_note: null
      })
      if (error) throw error
      setNotice(confirm ? 'Student payment confirmed.' : 'Student payment submission rejected.')
      await load()
    } catch (e) {
      setError(e.message || 'Could not review payment.')
    } finally { setBusy('') }
  }

  return <section className="lrc-wrap">
    <div className="lrc-heading">
      <div><span>RENT & DEPOSIT TRACKER</span><h2>Collect and track payments</h2><p>Create rent or deposit charges for linked residents, record payments, and confirm student-submitted receipts. Each room includes its complete payment history.</p></div>
      <button onClick={load} disabled={loading}>Refresh</button>
    </div>
    {notice && <p className="lrc-notice">{notice}</p>}
    {error && <p className="lrc-error">{error}</p>}

    <section className="lrc-panel">
      <h3>Payment confirmations <small>{queue.length} awaiting review</small></h3>
      {queue.length === 0 ? <p className="lrc-muted">No student payments awaiting confirmation.</p> : queue.map(item =>
        <article className="lrc-queue" key={item.submission_id}>
          <div><b>{item.student_name} · {item.charge_type} · KSh {money(item.amount_kes)}</b><small>{item.hostel_name} · Room {item.room_number} · {item.period_label}</small><small>{item.payment_method.toUpperCase()} · Ref: {item.payment_reference || 'Not supplied'} · Submitted {new Date(item.submitted_at).toLocaleString()}</small></div>
          <div><button disabled={busy === item.submission_id} onClick={() => review(item, true)}>Confirm</button><button disabled={busy === item.submission_id} onClick={() => review(item, false)}>Reject</button></div>
        </article>
      )}
    </section>

    <section className="lrc-panel">
      <h3>Room-by-room payment history</h3>
      {loading ? <p className="lrc-muted">Loading residents…</p> : residents.length === 0 ? <p className="lrc-muted">Students appear here after they accept a room link.</p> : residents.map(person => {
        const key = person.room_id + ':' + person.student_id
        const list = charges[key] || []
        const payments = history[key] || []
        return <article className="lrc-resident" key={key}>
          <div className="lrc-resident-head">
            <div><b>{person.student_name}</b><small>{person.registration_number} · {person.hostel_name} · Room {person.room_number}</small></div>
            <button type="button" onClick={() => { setChargeFor(chargeFor === key ? '' : key); setChargeType('rent') }}>＋ Add charge</button>
          </div>
          {chargeFor === key && <form className="lrc-form" onSubmit={event => addCharge(event, person)}>
            <label>Charge type<select value={chargeType} onChange={event => setChargeType(event.target.value)}><option value="rent">Rent · KSh {money(person.rent_kes)}</option><option value="deposit">Deposit · KSh {money(person.deposit_kes)}</option></select></label>
            <label>Billing period<input value={period} onChange={event => setPeriod(event.target.value)} placeholder="e.g. Semester 1 · 2027" required /></label>
            <label>Due date<input type="date" value={dueDate} onChange={event => setDueDate(event.target.value)} required /></label>
            <button disabled={busy === key}>{busy === key ? 'Adding…' : 'Create charge'}</button>
          </form>}
          {list.length === 0 ? <p className="lrc-muted">No rent or deposit charges yet.</p> : list.map(charge =>
            <div className="lrc-charge-wrap" key={charge.id}>
              <div className="lrc-charge">
                <div><b>{charge.charge_type} · {charge.period_label}</b><small>Due {charge.due_date} · KSh {money(charge.amount_paid_kes)} paid of KSh {money(charge.amount_kes)}</small></div>
                <span className={'lrc-status ' + charge.status}>{charge.status}</span>
                {charge.amount_paid_kes < charge.amount_kes && <button type="button" onClick={() => { setPaymentFor(paymentFor === charge.id ? '' : charge.id); setAmount(String(charge.amount_kes - charge.amount_paid_kes)) }}>Record payment</button>}
              </div>
              {paymentFor === charge.id && <form className="lrc-form" onSubmit={event => recordManual(event, charge)}>
                <label>Amount received<input type="number" min="1" max={charge.amount_kes - charge.amount_paid_kes} value={amount} onChange={event => setAmount(event.target.value)} required /></label>
                <label>Method<select value={method} onChange={event => setMethod(event.target.value)}><option value="mpesa">M-Pesa</option><option value="bank">Bank</option><option value="cash">Cash</option></select></label>
                <label>Receipt / transaction reference<input value={reference} onChange={event => setReference(event.target.value)} /></label>
                <button disabled={busy === charge.id}>{busy === charge.id ? 'Saving…' : 'Save payment'}</button>
              </form>}
            </div>
          )}
          <div className="lrc-payment-history">
            <h4>All recorded payments <small>{payments.length}</small></h4>
            {payments.length === 0 ? <p className="lrc-muted">No payments recorded for this room yet.</p> : payments.map(payment =>
              <div className="lrc-history-row" key={payment.payment_id}>
                <div><b>KSh {money(payment.amount_kes)} · {payment.charge_type} · {payment.period_label}</b><small>{payment.payment_method.toUpperCase()} · Ref: {payment.payment_reference || 'Not supplied'}</small><small>{payment.source === 'student_submission' ? 'Student submission' : 'Recorded by landlord'} · {new Date(payment.recorded_at).toLocaleString()}</small></div>
                <span className={'lrc-status ' + payment.status}>{payment.status.replaceAll('_', ' ')}</span>
              </div>
            )}
          </div>
        </article>
      })}
    </section>
  </section>
}
