import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, BookOpen, Check, Clock3, ExternalLink, RefreshCw, ShieldCheck, X } from 'lucide-react'
import pythonApi from '../lib/pythonApi'
import './academic-library-admin.css'

const FILTERS = [
  ['pending', 'Pending'], ['in_review', 'In review'], ['approved', 'Approved'],
  ['rejected', 'Rejected'], ['changes_requested', 'Changes requested'], ['all', 'All']
]

export default function AcademicLibraryAdminPage({ user }) {
  const [filter, setFilter] = useState('pending')
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [notes, setNotes] = useState({})

  const load = useCallback(async () => {
    if (!user) return
    setLoading(true); setError(''); setNotice('')
    try {
      const token = await user.getIdToken()
      const result = await pythonApi.get('/api/v1/admin/library/reviews?status=' + encodeURIComponent(filter), {
        headers: { Authorization: 'Bearer ' + token }, timeoutMs: 20000
      })
      setItems(Array.isArray(result.items) ? result.items : [])
    } catch (err) {
      setError(err?.message || 'Could not load the review queue.')
    } finally { setLoading(false) }
  }, [user, filter])

  useEffect(() => { load() }, [load])

  async function decide(item, review_status) {
    setSaving(item.id); setError(''); setNotice('')
    try {
      const token = await user.getIdToken()
      await pythonApi.patch('/api/v1/admin/library/reviews/' + encodeURIComponent(item.id), {
        review_status, reviewer_notes: notes[item.id] || ''
      }, { headers: { Authorization: 'Bearer ' + token }, timeoutMs: 20000 })
      setNotice('Review decision saved. The document has not been published.')
      await load()
    } catch (err) {
      setError(err?.message || 'Could not save this review decision.')
    } finally { setSaving('') }
  }

  if (!user) return <main className="library-admin"><h1>Administrator sign-in required</h1><p>Sign in to Chuka Comrades with the authorised administrator account, then reopen this page.</p><a href="#/my-class">Go to My Class</a></main>

  return <main className="library-admin">
    <header className="library-admin-head">
      <a href="#/my-class/library" className="library-admin-back"><ArrowLeft size={16}/> Academic Library</a>
      <div className="library-admin-title">
        <span><ShieldCheck size={17}/> ADMINISTRATION</span>
        <h1>Library review queue</h1>
        <p>Review discovered records before any resource can enter the student library.</p>
      </div>
      <button type="button" className="library-admin-refresh" onClick={load} disabled={loading}><RefreshCw size={15}/> Refresh</button>
    </header>
    <section className="library-admin-security"><ShieldCheck size={17}/><span>Signed in as <strong>{user?.email}</strong>. Admin access is verified by the Python API. Review decisions do not publish or download files.</span></section>
    <nav className="library-admin-filters" aria-label="Review status">
      {FILTERS.map(([value,label]) => <button type="button" key={value} className={filter===value?'active':''} onClick={()=>setFilter(value)}>{label}</button>)}
    </nav>
    {error && <p className="library-admin-error" role="alert">{error}</p>}
    {notice && <p className="library-admin-notice" role="status">{notice}</p>}
    {loading ? <div className="library-admin-empty"><Clock3 size={20}/> Loading review items…</div>
      : items.length ? <section className="library-admin-list">
        {items.map(item => {
          const doc = item.library_documents || {}
          return <article className="library-admin-card" key={item.id}>
            <div className="library-admin-card-top"><span>{item.review_type.replaceAll('_',' ')}</span><small>{item.review_status.replaceAll('_',' ')}</small></div>
            <h2>{doc.title || 'Source review'}</h2>
            <p>{doc.description || 'No description was supplied with this discovery record.'}</p>
            {doc.canonical_url && <a href={doc.canonical_url} target="_blank" rel="noreferrer"><ExternalLink size={13}/> Open source</a>}
            <dl>
              <div><dt>Document status</dt><dd>{doc.document_status || '—'}</dd></div>
              <div><dt>Rights status</dt><dd>{doc.rights_status || '—'}</dd></div>
              <div><dt>Source verified</dt><dd>{doc.source_verified ? 'Yes' : 'No'}</dd></div>
              <div><dt>Content verified</dt><dd>{doc.content_verified ? 'Yes' : 'No'}</dd></div>
            </dl>
            <label className="library-admin-notes">Reviewer notes
              <textarea rows="2" value={notes[item.id] ?? item.reviewer_notes ?? ''} onChange={e=>setNotes(current=>({...current,[item.id]:e.target.value}))} placeholder="Record why this item is approved, rejected or needs changes."/>
            </label>
            <div className="library-admin-actions">
              <button type="button" onClick={()=>decide(item,'in_review')} disabled={saving===item.id}><Clock3 size={14}/> In review</button>
              <button type="button" onClick={()=>decide(item,'approved')} disabled={saving===item.id}><Check size={14}/> Approve review</button>
              <button type="button" onClick={()=>decide(item,'changes_requested')} disabled={saving===item.id}>Request changes</button>
              <button type="button" onClick={()=>decide(item,'rejected')} disabled={saving===item.id}><X size={14}/> Reject</button>
            </div>
          </article>
        })}
      </section> : <div className="library-admin-empty"><BookOpen size={22}/> No {filter==='all'?'':filter.replace('_',' ')} review items.</div>}
  </main>
}
