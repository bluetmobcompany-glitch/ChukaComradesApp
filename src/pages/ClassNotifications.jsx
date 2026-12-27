import { useEffect, useMemo, useRef, useState } from 'react'
import { Bell, BellRing, CalendarClock, CheckCheck, Clock3, Settings2 } from 'lucide-react'

const DEFAULTS = {
  daily_summary_enabled: true,
  lesson_reminders_enabled: true,
  assessment_reminders_enabled: true,
  browser_notifications_enabled: false,
  daily_reminder_time: '06:30:00',
  lesson_lead_minutes: 15
}
const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
const TZ = 'Africa/Nairobi'

function localParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(date)
  return Object.fromEntries(parts.map(part => [part.type, part.value]))
}
function dateKey(date = new Date()) {
  const p = localParts(date)
  return `${p.year}-${p.month}-${p.day}`
}
function clockMinutes(value) {
  if (!value) return 0
  const [hours, minutes] = value.slice(0,5).split(':').map(Number)
  return hours * 60 + minutes
}
function showBrowserNotification(title, body) {
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body, tag: title + '-' + body })
  }
}
function classLabel(item, units) {
  const unit = units.find(entry => entry.id === item.unit_id)
  return unit ? `${unit.unit_code} · ${unit.unit_name}` : (item.class_type || item.title || item.assessment_type || 'Class session')
}

export default function ClassNotifications({ supabase, user, scope, timetable, assessments, units }) {
  const [notifications, setNotifications] = useState([])
  const [clock, setClock] = useState(Date.now())
  const [preferences, setPreferences] = useState(DEFAULTS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const lastIds = useRef(null)
  const firedReminders = useRef(new Set())

  const unread = useMemo(() => notifications.filter(item => !item.read_at).length, [notifications])
  const today = useMemo(() => {
    const p = localParts()
    const weekday = DAYS.indexOf(p.weekday)
    return timetable.filter(item => Number(item.day_of_week) === (weekday === 0 ? 7 : weekday))
      .sort((a,b) => a.starts_at.localeCompare(b.starts_at))
  }, [timetable, clock])

  async function loadNotifications() {
    if (!user?.uid || !supabase) return
    const { data, error } = await supabase.from('class_notifications').select('*')
      .eq('recipient_id', user.uid).order('created_at', { ascending: false }).limit(30)
    if (error) { setMessage(error.message); setLoading(false); return }
    const rows = data || []
    const previous = lastIds.current
    if (previous && preferences.browser_notifications_enabled && typeof window !== 'undefined' &&
      'Notification' in window && Notification.permission === 'granted') {
      const fresh = rows.filter(item => !previous.has(item.id))
      fresh.slice(0, 3).forEach(item => showBrowserNotification(item.title, item.body))
    }
    lastIds.current = new Set(rows.map(item => item.id))
    setNotifications(rows)
    setLoading(false)
  }

  async function loadPreferences() {
    if (!user?.uid || !supabase) return
    const { data, error } = await supabase.from('class_notification_preferences').select('*')
      .eq('recipient_id', user.uid).maybeSingle()
    if (error) { setMessage(error.message); return }
    if (data) setPreferences({ ...DEFAULTS, ...data })
  }

  useEffect(() => {
    let active = true
    Promise.all([loadNotifications(), loadPreferences()]).finally(() => { if (active) setLoading(false) })
    const poll = window.setInterval(() => { if (active) { setClock(Date.now()); loadNotifications() } }, 45000)
    return () => { active = false; window.clearInterval(poll) }
  }, [user?.uid, scope?.faculty, scope?.course, scope?.year_of_study, scope?.semester])

  useEffect(() => {
    if (!user?.uid) return
    const timer = window.setInterval(() => {
      const now = new Date()
      const p = localParts(now)
      const todayKey = `${p.year}-${p.month}-${p.day}`
      const nowMinutes = Number(p.hour) * 60 + Number(p.minute)
      const storagePrefix = `chuka-class-reminder:${user.uid}:`
      const dailyAt = clockMinutes(preferences.daily_reminder_time)
      if (preferences.browser_notifications_enabled && preferences.daily_summary_enabled && today.length && nowMinutes >= dailyAt && nowMinutes < dailyAt + 720) {
        const key = storagePrefix + 'daily:' + todayKey
        if (!firedReminders.current.has(key)) {
          firedReminders.current.add(key)
          try {
            if (localStorage.getItem(key) !== '1') {
              showBrowserNotification(`Today's class plan · ${today.length} sessions`,
                today.map(item => `${item.starts_at.slice(0,5)} ${classLabel(item, units)}`).join(' | '))
              localStorage.setItem(key, '1')
            }
          } catch {}
        }
      }
      if (preferences.browser_notifications_enabled && preferences.lesson_reminders_enabled) {
        today.forEach(item => {
          const start = clockMinutes(item.starts_at)
          if (start - nowMinutes <= Number(preferences.lesson_lead_minutes) && start - nowMinutes > Number(preferences.lesson_lead_minutes) - 2) {
            const key = storagePrefix + 'lesson:' + todayKey + ':' + item.id
            if (!firedReminders.current.has(key)) {
              firedReminders.current.add(key)
              try {
                if (localStorage.getItem(key) !== '1') {
                  showBrowserNotification('Class starting soon', `${classLabel(item, units)} · ${item.venue || 'Venue to be confirmed'} starts in ${preferences.lesson_lead_minutes} minutes.`)
                  localStorage.setItem(key, '1')
                }
              } catch {}
            }
          }
        })
      }
      if (preferences.browser_notifications_enabled && preferences.assessment_reminders_enabled) {
        assessments.forEach(item => {
          const eventDate = item.assessment_date
          const eventTime = item.starts_at?.slice(0,5) || '09:00'
          const target = new Date(`${eventDate}T${eventTime}:00+03:00`)
          const minutesUntil = Math.round((target.getTime() - now.getTime()) / 60000)
          const unit = units.find(entry => entry.id === item.unit_id)
          const label = unit?.unit_code || item.title || item.assessment_type
          ;[1440, 60].forEach(lead => {
            if (minutesUntil <= lead && minutesUntil > lead - 2) {
              const key = storagePrefix + 'assessment:' + item.id + ':' + lead
              if (!firedReminders.current.has(key)) {
                firedReminders.current.add(key)
                try {
                  if (localStorage.getItem(key) !== '1') {
                    showBrowserNotification(`${item.assessment_type} reminder`, `${label} starts in ${lead === 1440 ? '24 hours' : '1 hour'} · ${item.venue || 'Venue to be confirmed'}.`)
                    localStorage.setItem(key, '1')
                  }
                } catch {}
              }
            }
          })
        })
      }
    }, 30000)
    return () => window.clearInterval(timer)
  }, [user?.uid, preferences, today, assessments, units])

  async function savePreference(field, value) {
    const next = { ...preferences, [field]: value }
    setPreferences(next)
    setSaving(true)
    setMessage('')
    const { error } = await supabase.from('class_notification_preferences').upsert({
      recipient_id: user.uid,
      daily_summary_enabled: next.daily_summary_enabled,
      lesson_reminders_enabled: next.lesson_reminders_enabled,
      assessment_reminders_enabled: next.assessment_reminders_enabled,
      browser_notifications_enabled: next.browser_notifications_enabled,
      daily_reminder_time: next.daily_reminder_time,
      lesson_lead_minutes: next.lesson_lead_minutes,
      updated_at: new Date().toISOString()
    }, { onConflict: 'recipient_id' })
    setSaving(false)
    if (error) setMessage(error.message)
    else setMessage('Reminder preferences saved.')
  }

  async function enableBrowserNotifications() {
    if (!('Notification' in window)) { setMessage('This browser does not support desktop notifications.'); return }
    const permission = await Notification.requestPermission()
    if (permission === 'granted') await savePreference('browser_notifications_enabled', true)
    else setMessage('Browser notifications were not enabled. You can still view updates here.')
  }

  async function markRead(id) {
    const { error } = await supabase.from('class_notifications').update({ read_at: new Date().toISOString() })
      .eq('id', id).eq('recipient_id', user.uid)
    if (error) setMessage(error.message)
    else setNotifications(current => current.map(item => item.id === id ? { ...item, read_at: new Date().toISOString() } : item))
  }
  async function markAllRead() {
    const { error } = await supabase.from('class_notifications').update({ read_at: new Date().toISOString() })
      .eq('recipient_id', user.uid).is('read_at', null)
    if (error) setMessage(error.message)
    else setNotifications(current => current.map(item => ({ ...item, read_at: item.read_at || new Date().toISOString() })))
  }

  return <section className="myclass-panel myclass-notifications">
    <div className="myclass-panel-heading">
      <div><BellRing size={19}/><h2>Class notifications</h2></div>
      <span>{unread} unread</span>
    </div>
    <div className="myclass-notification-actions">
      <button type="button" className="myclass-secondary-btn" onClick={() => setSettingsOpen(value => !value)}><Settings2 size={15}/> Reminder settings</button>
      {unread > 0 && <button type="button" className="myclass-secondary-btn" onClick={markAllRead}><CheckCheck size={15}/> Mark all read</button>}
    </div>
    {settingsOpen && <div className="myclass-notification-settings">
      <label><input type="checkbox" checked={preferences.daily_summary_enabled} onChange={e => savePreference('daily_summary_enabled', e.target.checked)}/> Daily class summary</label>
      <label><input type="checkbox" checked={preferences.lesson_reminders_enabled} onChange={e => savePreference('lesson_reminders_enabled', e.target.checked)}/> Lesson reminders</label>
      <label><input type="checkbox" checked={preferences.assessment_reminders_enabled} onChange={e => savePreference('assessment_reminders_enabled', e.target.checked)}/> CAT and exam reminders (24 hours and 1 hour before)</label>
      <label className="myclass-reminder-time">Daily summary time <input type="time" value={preferences.daily_reminder_time.slice(0,5)} onChange={e => savePreference('daily_reminder_time', e.target.value + ':00')}/></label>
      <label className="myclass-reminder-time">Lesson reminder lead time
        <select value={preferences.lesson_lead_minutes} onChange={e => savePreference('lesson_lead_minutes', Number(e.target.value))}>
          {[5,10,15,30,45,60,90,120].map(value => <option key={value} value={value}>{value} minutes before</option>)}
        </select>
      </label>
      <div className="myclass-browser-notice">
        <span>{preferences.browser_notifications_enabled && 'Notification' in window && Notification.permission === 'granted' ? 'Browser notifications enabled' : 'Allow browser notifications for pop-up alerts while Chuka Comrades is open.'}</span>
        {(!('Notification' in window) || Notification.permission !== 'granted') && <button type="button" onClick={enableBrowserNotifications}><Bell size={14}/> Enable browser alerts</button>}
      </div>
    </div>}
    <div className="myclass-today-summary">
      <div><CalendarClock size={17}/><strong>Today's classes</strong><span>{today.length} sessions · EAT</span></div>
      {today.length ? today.map(item => <article key={item.id}><time>{item.starts_at.slice(0,5)}</time><span><strong>{classLabel(item, units)}</strong><small>{item.venue || 'Venue to be confirmed'} · {item.class_type || 'Class'}</small></span></article>) : <p>No classes are scheduled for today.</p>}
    </div>
    <div className="myclass-notification-list">
      <div className="myclass-notification-list-heading"><strong>Recent class updates</strong><small>Announcements, timetable changes, CATs, exams and assignments</small></div>
      {loading ? <p className="myclass-notification-empty">Loading notifications…</p> : notifications.length ? notifications.map(item => <article className={!item.read_at ? 'is-unread' : ''} key={item.id}>
        <span className="myclass-notification-icon">{item.category === 'announcement' ? <Bell size={15}/> : item.category === 'assessment' ? <CalendarClock size={15}/> : <Clock3 size={15}/>}</span>
        <div><strong>{item.title}</strong><p>{item.body}</p><small>{new Date(item.created_at).toLocaleString('en-KE', { timeZone: TZ, dateStyle: 'medium', timeStyle: 'short' })} EAT</small></div>
        {!item.read_at && <button type="button" aria-label="Mark notification as read" onClick={() => markRead(item.id)}><CheckCheck size={15}/></button>}
      </article>) : <p className="myclass-notification-empty">You're all caught up. New class rep updates will appear here.</p>}
    </div>
    {message && <p className="myclass-notification-message" role="status">{saving ? 'Saving…' : message}</p>}
  </section>
}
