import { useState } from 'react'
import { Search, RefreshCw, UserRound, Building2, Phone, GraduationCap, MapPin, BedDouble, CalendarDays, ShieldCheck } from 'lucide-react'
import { hostelSupabase as supabase } from '../lib/supabase.js'
import './accommodation-directory.css'

const dateLabel = value => value ? new Date(value).toLocaleString('en-KE',{dateStyle:'medium',timeStyle:'short'}) : '—'
const titleCase = value => String(value || '—').replaceAll('_',' ')

export default function AccommodationDirectoryPage() {
  const [query,setQuery] = useState('')
  const [results,setResults] = useState(null)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')

  async function search(event) {
    event?.preventDefault()
    if(query.trim().length<2){setError('Enter at least two characters.');return}
    setBusy(true);setError('')
    try {
      const {data,error:invokeError}=await supabase.functions.invoke('accommodation-manager',{method:'POST',body:{action:'directory_search',query:query.trim()}})
      if(invokeError){
        let message=invokeError.message
        if(invokeError.context instanceof Response){try{const body=await invokeError.context.clone().json();message=body.error||body.message||message}catch{}}
        throw new Error(message)
      }
      if(data?.error)throw new Error(data.error)
      setResults(data)
    } catch(e){setError(e.message||'Could not search records.');setResults(null)}
    finally{setBusy(false)}
  }

  return <section className="acm-section-page acm-directory-page">
    <div className="acm-page-heading"><div><span className="acm-kicker">STUDENT & LANDLORD RECORDS</span><h1>Accommodation directory</h1><p>Search students by name or registration number, and landlords by name or phone number.</p></div></div>
    <form className="acm-directory-search" onSubmit={search}>
      <label><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Student name, registration number, or landlord name / phone" aria-label="Search student or landlord records" minLength={2}/></label>
      <button type="submit" disabled={busy||query.trim().length<2}>{busy?<RefreshCw size={16} className="acm-spin"/>:<Search size={16}/>} {busy?'Searching…':'Search records'}</button>
    </form>
    {error&&<p className="acm-directory-error" role="alert">{error}</p>}
    {!results&&!busy&&<div className="acm-empty-state"><span><Search size={25}/></span><h2>Search accommodation records</h2><p>Enter a student's name or registration number, or a landlord's name or phone number.</p></div>}
    {results&&<>
      <div className="acm-directory-summary"><span><GraduationCap size={16}/> {results.students?.length||0} students</span><span><Building2 size={16}/> {results.landlords?.length||0} landlords</span></div>
      <section className="acm-directory-group"><h2><GraduationCap size={19}/> Student records</h2>
        {(results.students||[]).map(student=><article className="acm-directory-card" key={student.id}>
          <header><div><strong>{student.full_name||'Unnamed student'}</strong><small>{student.registration_number||'No registration number'} · {student.email||'No email'}</small></div><span className="acm-directory-tag">Student</span></header>
          <div className="acm-directory-meta"><span><Phone size={14}/>{student.phone||'No phone'}{student.whatsapp?' · WhatsApp '+student.whatsapp:''}</span><span>{student.course||'Course not set'} · Year {student.year_of_study||'—'}, Semester {student.semester||'—'}</span><span>{student.faculty||'Faculty not set'}</span></div>
          <div className="acm-directory-subsection"><h3><BedDouble size={15}/> Room / occupancy records</h3>
            {student.room_links?.length?student.room_links.map(link=><div className="acm-directory-record" key={link.id}><strong>{link.hostel?.name||'Hostel record'}</strong><span>{link.room?.room_number?'Room '+link.room.room_number:'Room not specified'} · {titleCase(link.status)}</span><small>{link.hostel?.area||link.hostel?.landmark||'Location not recorded'} · Updated {dateLabel(link.updated_at)}</small></div>):<p className="acm-directory-muted">No room link record found.</p>}
          </div>
          <div className="acm-directory-subsection"><h3><CalendarDays size={15}/> Visits & booking requests</h3>
            {student.requests?.length?student.requests.map(request=><div className="acm-directory-record" key={request.id}><strong>{request.hostel?.name||'Hostel request'} · {titleCase(request.request_type)}</strong><span>{titleCase(request.status)} · Deposit status: {titleCase(request.payment_status)}</span><small>{request.room_type?.name||'Room type not selected'}{request.room?.room_number?' · Room '+request.room.room_number:''} · Submitted {dateLabel(request.created_at)}</small>{request.scheduled_visit_at&&<small>Visit: {dateLabel(request.scheduled_visit_at)}</small>}</div>):<p className="acm-directory-muted">No visit or booking requests found.</p>}
          </div>
        </article>)}
        {!results.students?.length&&<p className="acm-directory-muted">No matching student records.</p>}
      </section>
      <section className="acm-directory-group"><h2><Building2 size={19}/> Landlord records</h2>
        {(results.landlords||[]).map(landlord=><article className="acm-directory-card" key={landlord.id}>
          <header><div><strong>{landlord.full_name||'Unnamed landlord'}</strong><small>{landlord.email||'No email'} · ID: {landlord.id_number||'—'}</small></div><span className={'acm-status acm-status-'+landlord.status}>{titleCase(landlord.status)}</span></header>
          <div className="acm-directory-meta"><span><Phone size={14}/>{landlord.phone||'No phone'}{landlord.whatsapp?' · WhatsApp '+landlord.whatsapp:''}</span><span>Application submitted {dateLabel(landlord.submitted_at)}</span></div>
          <div className="acm-directory-subsection"><h3><MapPin size={15}/> Registered hostels</h3>
            {landlord.hostels?.length?landlord.hostels.map(hostel=><div className="acm-directory-record" key={hostel.id}><strong>{hostel.name||'Unnamed hostel'}</strong><span>{hostel.area||'Area not recorded'}{hostel.landmark?' · Near '+hostel.landmark:''}</span><small>Listing status: {titleCase(hostel.status)} · Submitted {dateLabel(hostel.submitted_at)}</small></div>):<p className="acm-directory-muted">No hostel listings found for this landlord.</p>}
          </div>
        </article>)}
        {!results.landlords?.length&&<p className="acm-directory-muted">No matching landlord records.</p>}
      </section>
      <p className="acm-directory-footnote"><ShieldCheck size={15}/> Staff-only read access. These records are displayed for accommodation administration and oversight.</p>
    </>}
  </section>
}
