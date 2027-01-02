import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownToLine, BookOpen, FileText, Plus, Search, UploadCloud, Trash2, Youtube, Play, ChevronDown, X } from 'lucide-react'
import './academic-library.css'
import pythonApi from '../lib/pythonApi'
import AcademicStudyAssistant from './AcademicStudyAssistant'
import AcademicUnitStudyPack from './AcademicUnitStudyPack'

const TYPES = ['Notes', 'Past papers', 'CATs', 'Examinations', 'Marking schemes', 'Revision materials', 'Practicals']
const EMPTY = { search: '' }
const unitKey = item => [item.faculty, item.course, item.year_of_study, item.semester, item.unit_code].join('|')
const YOUTUBE_SERVICE_URL = 'https://script.google.com/macros/s/AKfycbytmptHTK5qLxULJkNNsOHHcHfilh703FSArU4yAwJ5ugZLzKe5lVJnshSSTZEfCeIi/exec'

function formatVideoDuration(value = '') {
  const match = String(value).match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/)
  if (!match) return ''
  const hours = Number(match[1] || 0), minutes = Number(match[2] || 0), seconds = Number(match[3] || 0)
  return hours ? `${hours}:${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}` : `${minutes}:${String(seconds).padStart(2,'0')}`
}

function formatVideoViews(value) {
  const count = Number(value || 0)
  return count >= 1e6 ? `${(count/1e6).toFixed(1)}M views` : count >= 1e3 ? `${(count/1e3).toFixed(1)}K views` : `${count.toLocaleString()} views`
}

export default function AcademicLibrary({ supabase, user, profile, units = [], isRep = false }) {
  const [catalogueUnits, setCatalogueUnits] = useState([])
  const [resources, setResources] = useState([])
  const [studyPacks, setStudyPacks] = useState([])
  const [studyGenerationActive, setStudyGenerationActive] = useState('')
  const generationAttempted = useRef(new Set())
  const [savedLinks, setSavedLinks] = useState([])
  const [savingDiscoveryKey, setSavingDiscoveryKey] = useState('')
  const [selectedUnitByDiscovery, setSelectedUnitByDiscovery] = useState({})
  const [filters, setFilters] = useState(EMPTY)
  const [applied, setApplied] = useState(EMPTY)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [file, setFile] = useState(null)
  const [draft, setDraft] = useState({ unit_id: '', category: 'Notes', title: '', description: '', academic_year: '' })
  const [videoPanelUnit, setVideoPanelUnit] = useState('')
  const [videoTopics, setVideoTopics] = useState({})
  const [videosByUnit, setVideosByUnit] = useState({})
  const [videoLoadingUnit, setVideoLoadingUnit] = useState('')
  const [videoErrors, setVideoErrors] = useState({})
  const [activeVideo, setActiveVideo] = useState(null)
  const [selectedUnit, setSelectedUnit] = useState(null)
  const [activeUnitTab, setActiveUnitTab] = useState('Notes')
  const [discoveryType, setDiscoveryType] = useState('papers')
  const [discoveryQuery, setDiscoveryQuery] = useState('')
  const [discoveryItems, setDiscoveryItems] = useState([])
  const [discoveryLoading, setDiscoveryLoading] = useState(false)
  const [discoveryError, setDiscoveryError] = useState('')
  const [discoveryNotice, setDiscoveryNotice] = useState('')
  const [repositoryQuery, setRepositoryQuery] = useState('')
  const [repositoryType, setRepositoryType] = useState('all')
  const [repositoryItems, setRepositoryItems] = useState([])
  const [repositoryPage, setRepositoryPage] = useState(1)
  const [repositoryTotal, setRepositoryTotal] = useState(0)
  const [repositoryTotalPages, setRepositoryTotalPages] = useState(0)
  const [repositoryLoading, setRepositoryLoading] = useState(false)
  const [repositoryError, setRepositoryError] = useState('')

  const load = useCallback(async () => {
    if (!supabase || !user) return
    setLoading(true); setError('')
    try {
      let unitQuery = supabase.from('class_units').select('*').eq('faculty', profile.faculty).eq('course', profile.course).order('year_of_study').order('semester').order('unit_code').limit(5000)
      let resourceQuery = supabase.from('academic_library_resources').select('*').eq('faculty', profile.faculty).eq('course', profile.course).order('created_at', { ascending: false }).limit(5000)
      let savedLinkQuery = supabase.from('academic_library_saved_links').select('*').eq('faculty', profile.faculty).eq('course', profile.course).order('created_at', { ascending: false }).limit(5000)
      let studyPackQuery = supabase.from('academic_unit_study_packs').select('*').eq('faculty', profile.faculty).eq('course', profile.course).limit(5000)
      const [unitResult, resourceResult, savedLinkResult, studyPackResult] = await Promise.all([
        unitQuery,
        resourceQuery,
        savedLinkQuery,
        studyPackQuery,
      ])
      if (unitResult.error) throw unitResult.error
      if (resourceResult.error) throw resourceResult.error
      if (savedLinkResult.error && savedLinkResult.error.code !== '42P01') throw savedLinkResult.error
      if (studyPackResult.error) throw studyPackResult.error
      setCatalogueUnits(unitResult.data || [])
      setResources([...(resourceResult.data || []), ...(savedLinkResult.data || []).map(item => ({ ...item, id: 'saved-' + item.id, is_saved_link: true, file_name: '', storage_path: null, uploaded_by: item.saved_by }))])
      setSavedLinks(savedLinkResult.data || [])
      setStudyPacks(studyPackResult.data || [])
    } catch (err) { setError(err?.message || 'Could not load the academic catalogue.') }
    finally { setLoading(false) }
  }, [supabase, user, profile])
  useEffect(() => { load() }, [load])

  // Generate queued packs automatically, one unit at a time, as the course library opens.
  useEffect(() => {
    if (!user || !catalogueUnits.length || studyGenerationActive) return
    const nextPack = studyPacks.find(pack => {
      const staleGeneration = pack.status === 'generating' && pack.last_attempt_at &&
        Date.now() - new Date(pack.last_attempt_at).getTime() > 240000
      return (pack.status === 'queued' || pack.status === 'failed' || staleGeneration) &&
        !generationAttempted.current.has(pack.unit_id)
    })
    if (!nextPack) return
    generationAttempted.current.add(nextPack.unit_id)
    setStudyGenerationActive(nextPack.unit_id)
    ;(async () => {
      try {
        const token = await user.getIdToken()
        await pythonApi.study.generateUnit({ unit_id: nextPack.unit_id }, token)
      } catch (generationError) {
        // The backend keeps the unit and marks failed jobs for a later automatic retry.
      } finally {
        setStudyGenerationActive('')
        const { data } = await supabase.from('academic_unit_study_packs').select('*')
          .eq('faculty', profile.faculty).eq('course', profile.course).limit(5000)
        if (data) setStudyPacks(data)
      }
    })()
  }, [user, catalogueUnits, studyPacks, studyGenerationActive, supabase, profile])

  const groups = useMemo(() => {
    const map = new Map()
    const addUnit = item => {
      const key = unitKey(item)
      if (!map.has(key)) map.set(key, { ...item, items: [] })
      return map.get(key)
    }
    catalogueUnits.forEach(addUnit)
    resources.forEach(resource => {
      const key = unitKey(resource)
      if (!map.has(key)) map.set(key, { ...resource, items: [] })
      map.get(key).items.push(resource)
    })
    const term = applied.search.trim().toLowerCase()
    return [...map.values()].map(group => {
      const unitText = [group.unit_code, group.unit_name].join(' ').toLowerCase()
      return { ...group, unitMatches: !term || unitText.includes(term) }
    }).filter(group => !term || group.unitMatches)
      .sort((a,b) => {
        const aActive = Number(a.year_of_study) === Number(profile?.year_of_study) && Number(a.semester) === Number(profile?.semester)
        const bActive = Number(b.year_of_study) === Number(profile?.year_of_study) && Number(b.semester) === Number(profile?.semester)
        return Number(bActive) - Number(aActive) ||
          Number(a.year_of_study) - Number(b.year_of_study) ||
          Number(a.semester) - Number(b.semester) ||
          String(a.unit_code).localeCompare(String(b.unit_code))
      })
  }, [catalogueUnits, resources, applied, profile])

  async function searchUnitVideos(unit) {
    const topic = (videoTopics[unitKey(unit)] || '').trim()
    // The Apps Script search works best with one natural-language query.
    // Do not add unitCode/unitName parameters: the service already combines
    // query terms, and the separate filters previously produced zero results.
    const query = [unit.unit_name, topic].filter(Boolean).join(' ').trim()
    const params = new URLSearchParams({ action: 'search', q: query, limit: '10' })
    setVideoLoadingUnit(unitKey(unit))
    setVideoErrors(current => ({ ...current, [unitKey(unit)]: '' }))
    try {
      const response = await fetch(`${YOUTUBE_SERVICE_URL}?${params.toString()}`, { method: 'GET' })
      if (!response.ok) throw new Error(`Video service returned HTTP ${response.status}.`)
      const result = await response.json()
      if (!result?.success) throw new Error(result?.error || 'The video service could not complete this search.')
      setVideosByUnit(current => ({ ...current, [unitKey(unit)]: Array.isArray(result.videos) ? result.videos : [] }))
    } catch (err) {
      setVideoErrors(current => ({
        ...current,
        [unitKey(unit)]: err?.message?.includes('Failed to fetch')
          ? 'Could not reach the video service from this browser. Check Apps Script web-app access or enable a server-side proxy.'
          : err?.message || 'Could not load videos. Please try again.'
      }))
    } finally { setVideoLoadingUnit('') }
  }

  async function download(r) {
    if (r.source_url) { window.open(r.source_url, '_blank', 'noopener,noreferrer'); return }
    const { data, error: err } = await supabase.storage.from('class-library').createSignedUrl(r.storage_path, 300, { download: r.file_name })
    if (err) setNotice(err.message); else window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
  }

  async function saveDiscoveryItem(item, key) {
    const selectedId = selectedUnitByDiscovery[key] || ''
    const unit = catalogueUnits.find(candidate => candidate.id === selectedId) ||
      catalogueUnits.find(candidate => (item.unit_codes || []).some(code => String(code).toUpperCase() === String(candidate.unit_code).toUpperCase())) ||
      catalogueUnits.find(candidate => discoveryQuery.toUpperCase().includes(String(candidate.unit_code).toUpperCase()))
    if (!unit) { setDiscoveryError('Choose the class unit this resource belongs to, then save it.'); return }
    const sourceUrl = String(item.url || '').trim()
    if (!sourceUrl.startsWith('https://')) { setDiscoveryError('Only secure HTTPS resource links can be saved.'); return }
    setSavingDiscoveryKey(key); setDiscoveryError(''); setDiscoveryNotice('')
    const category = discoveryType === 'papers' ? 'Past papers' : discoveryType === 'research' ? 'Research' : discoveryType === 'library' ? 'Notes' : 'Other'
    const { error: saveError } = await supabase.from('academic_library_saved_links').upsert({
      faculty: unit.faculty, course: unit.course, year_of_study: Number(unit.year_of_study), semester: Number(unit.semester),
      unit_code: unit.unit_code, unit_name: unit.unit_name, category,
      title: String(item.title || item.unit_code || 'Academic resource').slice(0, 500),
      description: String(item.snippet || item.abstract || '').slice(0, 2000),
      academic_year: String(item.academic_year || item.date || '').slice(0, 40),
      source_url: sourceUrl, source_name: String(item.source || discoveryType).slice(0, 120), saved_by: user.uid,
    }, { onConflict: 'faculty,course,year_of_study,semester,unit_code,source_url', ignoreDuplicates: true })
    setSavingDiscoveryKey('')
    if (saveError) { setDiscoveryError(saveError.message); return }
    setDiscoveryNotice('Saved to the shared Academic Library for this unit.')
    await load()
  }

  async function upload(e) {
    e.preventDefault()
    const unit = catalogueUnits.find(x => String(x.id) === String(draft.unit_id))
    if (!unit || !file || !draft.title.trim()) { setNotice('Choose an existing course unit, enter a title and select a file.'); return }
    if (file.size > 20 * 1024 * 1024) { setNotice('Files must be 20 MB or smaller.'); return }
    const id = crypto.randomUUID(), safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-140)
    const path = user.uid + '/' + id + '/' + safe
    setUploading(true); setNotice('')
    try {
      const { error: rowErr } = await supabase.from('academic_library_resources').insert({
        id, faculty: profile.faculty, course: profile.course,
        year_of_study: Number(unit.year_of_study), semester: Number(unit.semester),
        unit_code: unit.unit_code, unit_name: unit.unit_name, category: draft.category,
        title: draft.title.trim(), description: draft.description.trim(),
        academic_year: draft.academic_year.trim(), file_name: file.name,
        storage_path: path, uploaded_by: user.uid
      })
      if (rowErr) throw rowErr
      const { error: fileErr } = await supabase.storage.from('class-library').upload(path, file, { upsert: false, contentType: file.type || 'application/octet-stream' })
      if (fileErr) { await supabase.from('academic_library_resources').delete().eq('id', id); throw fileErr }
      setDraft({ unit_id: '', category: 'Notes', title: '', description: '', academic_year: '' }); setFile(null); setUploadOpen(false)
      setNotice('Published to the Chuka University Academic Library.')
      await load()
    } catch (err) { setNotice(err?.message || 'Upload failed.') }
    finally { setUploading(false) }
  }

  async function remove(r) {
    if (r.is_saved_link) {
      const originalId = r.id.replace(/^saved-/, '')
      if (r.uploaded_by !== user.uid || !window.confirm('Remove this saved link from the university library?')) return
      const { error: linkError } = await supabase.from('academic_library_saved_links').delete().eq('id', originalId)
      setNotice(linkError?.message || 'Saved link removed.')
      if (!linkError) await load()
      return
    }
    if (r.uploaded_by !== user.uid || !window.confirm('Remove this resource from the university library?')) return
    const { error: storageErr } = await supabase.storage.from('class-library').remove([r.storage_path])
    if (storageErr) { setNotice(storageErr.message); return }
    const { error: rowErr } = await supabase.from('academic_library_resources').delete().eq('id', r.id)
    setNotice(rowErr?.message || 'Resource removed.')
    if (!rowErr) await load()
  }

  async function searchOfficialSources(event) {
    event.preventDefault()
    const query = discoveryQuery.trim()
    if (query.length < 2) { setDiscoveryError('Enter at least two characters to search.'); return }
    setDiscoveryLoading(true)
    setDiscoveryError('')
    setDiscoveryNotice('')
    setDiscoveryItems([])
    try {
      let result
      if (discoveryType === 'library') result = await pythonApi.discovery.chukaLibraryPages(query, 30)
      else if (discoveryType === 'papers') result = await pythonApi.discovery.chukaPastPapers(query, 30)
      else if (discoveryType === 'research') result = await pythonApi.discovery.chukaResearch(query, 30)
      else if (discoveryType === 'units') result = await pythonApi.discovery.chukaUnits(query, 50)
      else result = await pythonApi.discovery.googleSearch(query, 10)
      const items = Array.isArray(result?.items) ? result.items : []
      setDiscoveryItems(items)
      const usedIndexedFallback = items.some(item => item.discovery_method === 'search_engine_index')
      if (usedIndexedFallback) {
        setDiscoveryNotice('Live Chuka source search was unavailable or had no matches, so these results came from search-engine indexes. They are unverified references: open each source to confirm it is available and relevant before saving.')
      } else if (!items.length && discoveryType !== 'web') {
        setDiscoveryNotice('No matching results were found in the live Chuka source or its indexed fallback. Try a shorter query or use Wider web search.')
      } else {
        setDiscoveryNotice(result?.notice || 'Save useful source links to the shared Library and associate each one with a class unit. External files remain hosted by their original source.')
      }
    } catch (err) {
      setDiscoveryError(err?.message || 'Could not search this source. Please try again.')
    } finally { setDiscoveryLoading(false) }
  }


  async function searchRepository(event) {
    event?.preventDefault()
    const query = repositoryQuery.trim()
    if (query.length < 2) {
      setRepositoryError('Enter at least two characters to search the repository.')
      return
    }
    setRepositoryLoading(true)
    setRepositoryError('')
    setRepositoryItems([])
    setRepositoryPage(1)
    try {
      const result = await pythonApi.repository.search({ q: query, page: 1, size: 20, record_type: repositoryType })
      setRepositoryItems(Array.isArray(result?.items) ? result.items : [])
      setRepositoryTotal(Number(result?.total || 0))
      setRepositoryTotalPages(Number(result?.total_pages || 0))
    } catch (err) {
      setRepositoryError(err?.message || 'Could not search the Chuka University Repository. Please try again.')
    } finally {
      setRepositoryLoading(false)
    }
  }

  async function loadMoreRepositoryResults() {
    if (repositoryLoading || repositoryPage >= repositoryTotalPages) return
    const nextPage = repositoryPage + 1
    setRepositoryLoading(true)
    setRepositoryError('')
    try {
      const result = await pythonApi.repository.search({ q: repositoryQuery.trim(), page: nextPage, size: 20, record_type: repositoryType })
      setRepositoryItems(current => [...current, ...(Array.isArray(result?.items) ? result.items : [])])
      setRepositoryPage(nextPage)
      setRepositoryTotal(Number(result?.total || repositoryTotal))
      setRepositoryTotalPages(Number(result?.total_pages || repositoryTotalPages))
    } catch (err) {
      setRepositoryError(err?.message || 'Could not load more repository records.')
    } finally {
      setRepositoryLoading(false)
    }
  }

  return <div className="academic-library">
    <header className="academic-library-heading"><div><span>CHUKA UNIVERSITY · SHARED ACADEMIC REPOSITORY</span><h2>Academic Library</h2><p>{profile?.course || 'Your course'} · Your course materials across all years. Your current year and semester appear first.</p></div>
      <button className="myclass-primary-btn" type="button" onClick={() => setUploadOpen(v => !v)}><Plus size={17}/> Contribute resource</button>
    </header>
    {notice && <p className="myclass-notice" role="status">{notice}</p>}
    {uploadOpen && <form className="myclass-upload-form academic-library-upload" onSubmit={upload}>
      <div className="myclass-form-heading"><UploadCloud size={20}/><div><strong>Contribute to the shared library</strong><small>Your document or photo will be linked to the selected unit and its academic year and semester.</small></div></div>
      <label>Unit<select required value={draft.unit_id} onChange={e => setDraft(v => ({ ...v, unit_id: e.target.value }))}><option value="">Choose a unit in your course</option>{catalogueUnits.map(u => <option key={u.id} value={u.id}>Year {u.year_of_study} · Semester {u.semester} · {u.unit_code} · {u.unit_name}</option>)}</select></label>
      <label>Resource type<select value={draft.category} onChange={e => setDraft(v => ({ ...v, category: e.target.value }))}>{TYPES.map(t => <option key={t}>{t}</option>)}</select></label>
      <label>Title<input required maxLength={180} value={draft.title} onChange={e => setDraft(v => ({ ...v, title: e.target.value }))} placeholder="e.g. Revision notes"/></label>
      <label>Academic year<input value={draft.academic_year} onChange={e => setDraft(v => ({ ...v, academic_year: e.target.value }))} placeholder="e.g. 2025/2026"/></label>
      <label className="myclass-full-field">Description<textarea rows={2} value={draft.description} onChange={e => setDraft(v => ({ ...v, description: e.target.value }))}/></label>
      <label className="myclass-file-field">Choose file<input required type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.png,.jpg,.jpeg,.webp" onChange={e => setFile(e.target.files?.[0] || null)}/><small>{file ? file.name : 'PDF, Word, PowerPoint, Excel or photo/scan · Max 20 MB'}</small></label>
      <div className="myclass-form-actions"><button className="myclass-primary-btn" disabled={uploading}>{uploading ? 'Publishing…' : 'Publish resource'}</button><button className="myclass-secondary-btn" type="button" onClick={() => setUploadOpen(false)}>Cancel</button></div>
    </form>}
    {!selectedUnit && <>
    <form className="academic-library-search" onSubmit={e => { e.preventDefault(); setApplied({ ...filters }) }}>
      <label className="academic-library-query"><Search size={18}/><input value={filters.search} onChange={e => setFilters(v => ({ ...v, search: e.target.value }))} placeholder="Search your unit code or unit name…"/></label>
      <div className="academic-library-search-actions"><button className="myclass-primary-btn">Search unit</button><button className="myclass-secondary-btn" type="button" onClick={() => { setFilters(EMPTY); setApplied(EMPTY) }}>Clear</button></div>
    </form>
    {error && <div className="myclass-alert" role="alert">{error}</div>}

    <section className="academic-library-repository" aria-labelledby="academic-library-repository-title">
      <div className="academic-library-discovery-heading">
        <div><span>LIVE · OFFICIAL UNIVERSITY SOURCE</span><h3 id="academic-library-repository-title">Chuka University Repository</h3><p>Search public past papers, theses, dissertations, research articles and other academic records across the repository.</p></div>
        <a className="academic-library-repository-source" href="https://repository.chuka.ac.ke/" target="_blank" rel="noopener noreferrer">Official repository ↗</a>
      </div>
      <form className="academic-library-repository-form" onSubmit={searchRepository}>
        <label className="academic-library-repository-query">Search repository
          <input value={repositoryQuery} onChange={event => setRepositoryQuery(event.target.value)} placeholder="Search by title, author, topic or keyword…" minLength={2} maxLength={200} required/>
        </label>
        <label>Record type
          <select value={repositoryType} onChange={event => setRepositoryType(event.target.value)}>
            <option value="all">All public records</option>
            <option value="past_papers">Past examination papers</option>
            <option value="research_articles">Research articles</option>
            <option value="masters_theses">Masters projects and theses</option>
            <option value="phd_theses">PhD theses and dissertations</option>
          </select>
        </label>
        <button className="myclass-primary-btn" type="submit" disabled={repositoryLoading}><Search size={16}/>{repositoryLoading && !repositoryItems.length ? 'Searching…' : 'Search repository'}</button>
      </form>
      <p className="academic-library-repository-note">Results are fetched live from Chuka University. Chuka Comrades does not save search results, cache repository records, or copy/download PDFs.</p>
      {repositoryError && <div className="academic-library-repository-error" role="alert">
        <span className="academic-library-repository-error-icon"><BookOpen size={20}/></span>
        <div className="academic-library-repository-error-copy">
          <strong>We couldn’t reach the university repository</strong>
          <p>{repositoryError.includes('temporarily unavailable') ? 'Chuka University’s repository is not responding at the moment. Your search has not been saved. Please try again in a little while.' : repositoryError}</p>
          <button type="button" onClick={() => searchRepository()} disabled={repositoryLoading}>{repositoryLoading ? 'Trying again…' : 'Try again'}</button>
        </div>
      </div>}
      {repositoryItems.length > 0 && <>
        <div className="academic-library-repository-count" aria-live="polite"><strong>{repositoryTotal.toLocaleString()} records found</strong><small>Showing {repositoryItems.length} · Page {repositoryPage} of {repositoryTotalPages || 1}</small></div>
        <div className="academic-library-discovery-results">
          {repositoryItems.map(item => <article className="academic-library-discovery-result" key={item.uuid || item.link}>
            <div><strong>{item.title}</strong>
              {item.authors && <small>Author(s): {item.authors}</small>}
              <small>{[item.date, item.document_type, item.collection].filter(Boolean).join(' · ') || 'Chuka University Repository record'}</small>
            </div>
            <a href={item.link} target="_blank" rel="noopener noreferrer">Open original record ↗</a>
          </article>)}
        </div>
        {repositoryPage < repositoryTotalPages && <button type="button" className="myclass-secondary-btn academic-library-load-more" onClick={loadMoreRepositoryResults} disabled={repositoryLoading}>{repositoryLoading ? 'Loading…' : 'Load more records'}</button>}
      </>}
      {!repositoryLoading && !repositoryError && repositoryQuery.trim().length >= 2 && !repositoryItems.length && <p className="academic-library-discovery-empty">No matching public records found. Try another keyword or record type.</p>}
    </section>
    <section className="academic-library-discovery" aria-labelledby="academic-library-discovery-title">
      <div className="academic-library-discovery-heading">
        <div><span>RESEARCH BEYOND UPLOADED FILES</span><h3 id="academic-library-discovery-title">Discover academic sources</h3><p>Search Chuka University's Library, past papers, research repository and Google Search.</p></div>
        <span className="academic-library-discovery-mark">DISCOVERY</span>
      </div>
      <form className="academic-library-discovery-form" onSubmit={searchOfficialSources}>
        <label>Source
          <select value={discoveryType} onChange={event => setDiscoveryType(event.target.value)}>
            <option value="papers">Chuka past papers</option>
            <option value="research">Chuka research & theses</option>
            <option value="library">Chuka Library pages</option>
            <option value="units">Discover unit codes</option>
            <option value="web">Google Search</option>
          </select>
        </label>
        <label className="academic-library-discovery-query">Search topic or unit
          <input value={discoveryQuery} onChange={event => setDiscoveryQuery(event.target.value)} placeholder="e.g. EENG 361, power systems, renewable energy…" maxLength={180}/>
        </label>
        <button className="myclass-primary-btn" type="submit" disabled={discoveryLoading}><Search size={16}/>{discoveryLoading ? 'Searching…' : 'Discover sources'}</button>
      </form>
      <nav className="academic-library-discovery-links" aria-label="Official Chuka University sources">
        <a href="https://library.chuka.ac.ke/" target="_blank" rel="noopener noreferrer">Chuka Library ↗</a>
        <a href="https://repository.chuka.ac.ke/collections/a02549fc-d38e-44ed-8cc4-10c1d2c50819" target="_blank" rel="noopener noreferrer">Past papers ↗</a>
        <a href="https://repository.chuka.ac.ke/browse/title?scope=c68e7a71-e4d3-4f6e-bc0d-11b3a6aaeabf" target="_blank" rel="noopener noreferrer">Research articles ↗</a>
        <a href="https://repository.chuka.ac.ke/browse/title?scope=7581e140-493e-411c-8082-2d9fdc4c1a96" target="_blank" rel="noopener noreferrer">Masters theses ↗</a>
        <a href="https://repository.chuka.ac.ke/browse/title?scope=52a04093-2a19-4582-af5c-c8eb502bf60f" target="_blank" rel="noopener noreferrer">PhD theses ↗</a>
      </nav>
      {discoveryError && <p className="academic-library-discovery-error" role="alert">{discoveryError}</p>}
      {discoveryNotice && <p className="academic-library-discovery-notice">{discoveryNotice}</p>}
      {discoveryItems.length > 0 && <div className="academic-library-discovery-results" aria-live="polite">
        <strong>{discoveryItems.length} discovery result{discoveryItems.length === 1 ? '' : 's'}</strong>
        {discoveryItems.map((item, index) => {
          const key = item.uuid || item.url || item.unit_code || String(index)
          const matchedUnit = catalogueUnits.find(candidate => (item.unit_codes || []).some(code => String(code).toUpperCase() === String(candidate.unit_code).toUpperCase())) ||
            catalogueUnits.find(candidate => discoveryQuery.toUpperCase().includes(String(candidate.unit_code).toUpperCase()))
          return <article className="academic-library-discovery-result" key={key}>
            <div><strong>{item.title || item.unit_code || 'Untitled source'}</strong>
              {item.unit_code && <small>{item.unit_code} · {item.paper_count || 0} repository title match(es)</small>}
              {item.unit_codes?.length > 0 && <small>Unit codes: {item.unit_codes.join(', ')}</small>}
              {item.authors && <small>{item.authors}</small>}
              {item.snippet && <p>{item.snippet}</p>}
              {item.abstract && <p>{item.abstract}</p>}
              {item.title_examples?.length > 0 && <small>Title examples: {item.title_examples.join(' · ')}</small>}
              <small>{item.collection || (item.discovery_method === 'search_engine_index' ? 'Search-engine index' : item.source === 'ddgs' ? 'Wider web' : item.source === 'chuka_university_dspace' ? 'Chuka University Repository' : item.source === 'chuka_library_wordpress' ? 'Chuka University Library' : item.source || 'External discovery')} · {item.content_verified ? 'Content checked' : item.source_verified ? 'Official source · metadata only' : 'Unverified reference'}</small>
            </div>
            <div className="academic-library-discovery-result-actions">
              {item.url && <a href={item.url} target="_blank" rel="noopener noreferrer" aria-label={'Open source: ' + (item.title || 'discovery result')}>Open source <span aria-hidden="true">↗</span></a>}
              {item.url && <select aria-label="Choose unit for saved resource" value={selectedUnitByDiscovery[key] || matchedUnit?.id || ''} onChange={event => setSelectedUnitByDiscovery(current => ({ ...current, [key]: event.target.value }))}>
                <option value="">Choose unit</option>
                {catalogueUnits.map(unit => <option key={unit.id} value={unit.id}>{unit.unit_code} · {unit.unit_name}</option>)}
              </select>}
              {item.url && <button type="button" className="myclass-primary-btn" disabled={savingDiscoveryKey === key} onClick={() => saveDiscoveryItem(item, key)}>{savingDiscoveryKey === key ? 'Saving…' : 'Save to Library'}</button>}
            </div>
          </article>
        })}
      </div>}
      {!discoveryLoading && discoveryNotice && discoveryItems.length === 0 && <p className="academic-library-discovery-empty">No results found. Try a shorter topic or a unit code.</p>}
    </section>
    </>}
    {selectedUnit ? (() => {
      const unit = groups.find(item => unitKey(item) === selectedUnit) || catalogueUnits.find(item => unitKey(item) === selectedUnit)
      if (!unit) return <div className="myclass-empty"><h3>Unit not found</h3><button type="button" className="myclass-secondary-btn" onClick={() => setSelectedUnit(null)}>Back to units</button></div>
      const unitResources = resources.filter(item => unitKey(item) === selectedUnit)
      const tabResources = activeUnitTab === 'Notes' ? unitResources.filter(item => ['Notes', 'Practicals', 'Marking schemes', 'Revision materials'].includes(item.category)) : activeUnitTab === 'CATs' ? unitResources.filter(item => item.category === 'CATs') : activeUnitTab === 'Examinations' ? unitResources.filter(item => ['Past papers', 'Examinations', 'Exam papers'].includes(item.category)) : []
      const yearGroups = Object.entries(tabResources.reduce((acc, item) => { const year = item.academic_year || 'Academic year not specified'; (acc[year] ||= []).push(item); return acc }, {})).sort(([a], [b]) => b.localeCompare(a))
      const key = unitKey(unit)
      return <section className="academic-library-unit-page">
        <button type="button" className="academic-library-back" onClick={() => { setSelectedUnit(null); setActiveVideo(null) }}>← Back to all units</button>
        <header className="academic-library-unit-hero"><span className="academic-library-unit-code">{unit.unit_code}</span><div><h2>{unit.unit_name}</h2><p>{unit.course} · Year {unit.year_of_study} · Semester {unit.semester}</p><small>{unit.faculty}</small></div></header>
        <nav className="academic-library-unit-tabs" aria-label="Unit materials">{['Notes', 'Videos', 'CATs', 'Examinations'].map(tab => <button type="button" key={tab} className={activeUnitTab === tab ? 'is-active' : ''} aria-current={activeUnitTab === tab ? 'page' : undefined} onClick={() => setActiveUnitTab(tab)}>{tab}</button>)}</nav>
         {activeUnitTab === 'Notes' && <AcademicUnitStudyPack pack={studyPacks.find(item => item.unit_id === unit.id)} unit={unit}/>}
        {activeUnitTab === 'Videos' ? <div className="academic-library-unit-section">
          <div className="academic-library-unit-section-heading"><div><h3>Learning videos</h3><p>Search lessons and watch them inside Chuka Comrades.</p></div></div>
          <form className="academic-library-video-search" onSubmit={event => { event.preventDefault(); searchUnitVideos(unit) }}><input aria-label={`Search videos for ${unit.unit_name}`} value={videoTopics[key] || ''} onChange={event => setVideoTopics(current => ({ ...current, [key]: event.target.value }))} placeholder="Search a topic, e.g. transformer calculations"/><button type="submit" disabled={videoLoadingUnit === key}><Search size={15}/>{videoLoadingUnit === key ? 'Searching…' : 'Search videos'}</button></form>
          <small className="academic-library-video-hint">Search is combined with {unit.unit_name}. Videos play inside Chuka Comrades where embedding is permitted.</small>
          {videoErrors[key] && <p className="academic-library-video-error" role="alert">{videoErrors[key]}</p>}
          {activeVideo?.unitKey === key && <div className="academic-library-inline-player"><div className="academic-library-player-heading"><div><strong>Now watching</strong><small>{activeVideo.video.title}</small></div><button type="button" aria-label="Close video player" onClick={() => setActiveVideo(null)}><X size={18}/></button></div><div className="academic-library-player-frame"><iframe src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(activeVideo.video.videoId)}?autoplay=1&rel=0&modestbranding=1`} title={activeVideo.video.title || 'Academic learning video'} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation" allowFullScreen/></div></div>}
          {videosByUnit[key] && <div className="academic-library-video-results"><strong>{videosByUnit[key].length ? `${videosByUnit[key].length} learning videos found` : 'No videos found. Try another topic.'}</strong>{videosByUnit[key].map(video => <article className={activeVideo?.video?.videoId === video.videoId ? 'academic-library-video-card is-playing' : 'academic-library-video-card'} key={video.videoId}><span className="academic-library-video-thumb"><img src={video.thumbnail || `https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`} alt="" loading="lazy"/><span><Play size={17} fill="currentColor"/></span>{formatVideoDuration(video.duration) && <small>{formatVideoDuration(video.duration)}</small>}</span><span className="academic-library-video-copy"><strong>{video.title}</strong><small>{video.channel || 'YouTube'} · {formatVideoViews(video.views)}</small><span>{video.description || 'Learning video from YouTube.'}</span><span className="academic-library-video-actions"><button type="button" onClick={() => setActiveVideo({ unitKey: key, video })}><Play size={13} fill="currentColor"/> Watch in app</button></span></span></article>)}</div>}
        </div> : <div className="academic-library-unit-section">
          <div className="academic-library-unit-section-heading"><div><h3>{activeUnitTab}</h3><p>{activeUnitTab === 'Notes' ? 'Lecture notes, revision materials and reading resources.' : activeUnitTab === 'CATs' ? 'Continuous assessment tests organized by academic year.' : 'Past and supplementary examination papers organized by academic year.'}</p></div><button type="button" className="myclass-primary-btn" onClick={() => { setDraft(current => ({ ...current, unit_id: catalogueUnits.find(item => unitKey(item) === selectedUnit)?.id || '', category: activeUnitTab === 'Examinations' ? 'Past papers' : activeUnitTab === 'CATs' ? 'CATs' : 'Notes' })); setUploadOpen(true) }}><Plus size={15}/> Add resource</button></div>
          {!yearGroups.length ? <div className="academic-library-unit-empty"><FileText size={25}/><strong>No {activeUnitTab.toLowerCase()} uploaded yet</strong><p>Resources added for this unit will appear here, grouped by academic year.</p></div> : yearGroups.map(([year, items]) => <section className="academic-library-year-group" key={year}><h4>{year}</h4>{items.map(resource => <div className="academic-library-item" key={resource.id}><FileText size={18}/><div><strong>{resource.title}</strong><small>{resource.description || resource.category}{resource.source_url ? ' · External source' : ''}</small></div><button type="button" aria-label={(resource.source_url ? 'Open ' : 'Download ') + resource.title} onClick={() => download(resource)}><ArrowDownToLine size={18}/></button>{resource.uploaded_by === user.uid && <button type="button" aria-label={'Delete ' + resource.title} onClick={() => remove(resource)}><Trash2 size={16}/></button>}</div>)}</section>)}
        </div>}
      </section>
    })() : <>
      <div className="academic-library-results-heading"><strong>{loading ? 'Loading…' : groups.length + ' unit' + (groups.length === 1 ? '' : 's') + ' found'}</strong><small>Your course · Current year and semester first</small></div>
      {loading ? <div className="myclass-loading">Loading academic units and resources…</div> : !groups.length ? <div className="myclass-empty"><BookOpen size={30}/><h3>No units found in this scope</h3><p>No units for your course have been added to the library yet. Your class representative can add the course units.</p></div> : <div className="academic-library-groups">{groups.map(g => <button type="button" className="academic-library-unit-card" key={unitKey(g)} onClick={() => { setSelectedUnit(unitKey(g)); setActiveUnitTab('Notes'); setActiveVideo(null) }}><span className="academic-library-unit-card-code">{g.unit_code}</span><span className="academic-library-unit-card-copy"><strong>{g.unit_name}</strong><small>Year {g.year_of_study} · Semester {g.semester}</small><small>{g.items.length} saved resource{g.items.length === 1 ? '' : 's'}</small></span><span className="academic-library-unit-card-arrow">Open unit →</span></button>)}</div>}
      <p className="myclass-rep-note">Showing materials for your course only. All academic years and semesters are available, with your active year and semester displayed first. Students can contribute resources to existing units; only class representatives manage the unit catalogue.</p>
    </>}
  </div>
}
