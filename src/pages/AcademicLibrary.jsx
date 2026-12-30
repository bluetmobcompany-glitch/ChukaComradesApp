import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowDownToLine, BookOpen, FileText, Plus, Search, UploadCloud, Trash2, Youtube, Play, ChevronDown, X } from 'lucide-react'
import './academic-library.css'
import { CHUKA_PROGRAMMES } from '../data/chukaProgrammeCatalogue'
import pythonApi from '../lib/pythonApi'

const TYPES = ['Notes', 'Past papers', 'CATs', 'Practicals']
const EMPTY = { search: '', course: '', year: '', semester: '', category: '' }
const unitKey = item => [item.faculty, item.course, item.year_of_study, item.semester, item.unit_code].join('|')
const normaliseCourse = value => String(value || '').toLocaleLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim()
const courseMatchesProgramme = (course, filter, programme) => {
  if (!filter) return true
  const actual = normaliseCourse(course)
  if (programme) {
    return [programme.name, ...programme.aliases].some(alias => {
      const candidate = normaliseCourse(alias)
      return actual === candidate || actual.includes(candidate) || candidate.includes(actual)
    })
  }
  return actual.includes(normaliseCourse(filter))
}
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
  const [programmeCatalogue, setProgrammeCatalogue] = useState(CHUKA_PROGRAMMES)
  const [catalogueSource, setCatalogueSource] = useState('Local catalogue fallback')
  const [resources, setResources] = useState([])
  const [savedLinks, setSavedLinks] = useState([])
  const [savingDiscoveryKey, setSavingDiscoveryKey] = useState('')
  const [selectedUnitByDiscovery, setSelectedUnitByDiscovery] = useState({})
  const [filters, setFilters] = useState(EMPTY)
  const [libraryMode, setLibraryMode] = useState('my-class')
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
  const [courseAutocompleteOpen, setCourseAutocompleteOpen] = useState(false)
  const [discoveryType, setDiscoveryType] = useState('papers')
  const [discoveryQuery, setDiscoveryQuery] = useState('')
  const [discoveryItems, setDiscoveryItems] = useState([])
  const [discoveryLoading, setDiscoveryLoading] = useState(false)
  const [discoveryError, setDiscoveryError] = useState('')
  const [discoveryNotice, setDiscoveryNotice] = useState('')

  const load = useCallback(async () => {
    if (!supabase || !user) return
    setLoading(true); setError('')
    try {
      let unitQuery = supabase.from('class_units').select('*').order('course').order('year_of_study').order('semester').order('unit_code').limit(5000)
      let resourceQuery = supabase.from('academic_library_resources').select('*').order('created_at', { ascending: false }).limit(5000)
      let savedLinkQuery = supabase.from('academic_library_saved_links').select('*').order('created_at', { ascending: false }).limit(5000)
      if (libraryMode === 'my-class') {
        unitQuery = unitQuery.eq('faculty', profile.faculty).eq('course', profile.course).eq('year_of_study', Number(profile.year_of_study)).eq('semester', Number(profile.semester))
        resourceQuery = resourceQuery.eq('faculty', profile.faculty).eq('course', profile.course).eq('year_of_study', Number(profile.year_of_study)).eq('semester', Number(profile.semester))
        savedLinkQuery = savedLinkQuery.eq('faculty', profile.faculty).eq('course', profile.course).eq('year_of_study', Number(profile.year_of_study)).eq('semester', Number(profile.semester))
      }
      const [unitResult, resourceResult, savedLinkResult, programmeResult] = await Promise.all([
        unitQuery,
        resourceQuery,
        savedLinkQuery,
        pythonApi.academic.programmes({ limit: 1000 }).catch(() => null),
      ])
      if (unitResult.error) throw unitResult.error
      if (resourceResult.error) throw resourceResult.error
      if (savedLinkResult.error && savedLinkResult.error.code !== '42P01') throw savedLinkResult.error
      setCatalogueUnits(unitResult.data || [])
      setResources([...(resourceResult.data || []), ...(savedLinkResult.data || []).map(item => ({ ...item, id: 'saved-' + item.id, is_saved_link: true, file_name: '', storage_path: null, uploaded_by: item.saved_by }))])
      setSavedLinks(savedLinkResult.data || [])
      if (Array.isArray(programmeResult?.items) && programmeResult.items.length) {
        setProgrammeCatalogue(programmeResult.items)
        setCatalogueSource(programmeResult.source || 'Chuka University programme catalogue')
      } else {
        setProgrammeCatalogue(CHUKA_PROGRAMMES)
        setCatalogueSource('Cached catalogue fallback')
      }
    } catch (err) { setError(err?.message || 'Could not load the academic catalogue.') }
    finally { setLoading(false) }
  }, [supabase, user, profile, libraryMode])
  useEffect(() => { load() }, [load])

  const selectedProgramme = useMemo(
    () => programmeCatalogue.find(programme => programme.name === applied.course) || null,
    [applied.course, programmeCatalogue]
  )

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
      const yearMatches = !applied.year || Number(group.year_of_study) === Number(applied.year)
      const semesterMatches = !applied.semester || Number(group.semester) === Number(applied.semester)
      const unitText = [group.unit_code, group.unit_name, group.course, group.faculty].join(' ').toLowerCase()
      const unitMatches = !term || unitText.includes(term)
      const matchingResources = group.items.filter(r => (!applied.category || r.category === applied.category) &&
        (!term || unitMatches || [r.title, r.description, r.category, r.academic_year, r.file_name].join(' ').toLowerCase().includes(term)))
      return { ...group, items: matchingResources, unitMatches }
    }).filter(group => {
      const basic = courseMatchesProgramme(group.course, applied.course, selectedProgramme) &&
        (!applied.year || Number(group.year_of_study) === Number(applied.year)) &&
        (!applied.semester || Number(group.semester) === Number(applied.semester))
      return basic && (!term || group.unitMatches || group.items.length > 0)
    }).sort((a,b) => String(a.course).localeCompare(String(b.course)) || Number(a.year_of_study)-Number(b.year_of_study) || Number(a.semester)-Number(b.semester) || String(a.unit_code).localeCompare(String(b.unit_code)))
  }, [catalogueUnits, resources, applied, selectedProgramme])

  const availableCourses = useMemo(() => {
    const databaseCourses = [...new Set(
      [...catalogueUnits, ...resources]
        .map(item => String(item.course || '').trim())
        .filter(Boolean)
    )].sort((a, b) => a.localeCompare(b))
    if (libraryMode !== 'all') return databaseCourses.map(name => ({ name, level: 'Current class', faculty: '', campus: '', aliases: [] }))
    const knownNames = new Set(programmeCatalogue.map(programme => normaliseCourse(programme.name)))
    const additionalDatabaseCourses = databaseCourses
      .filter(name => !knownNames.has(normaliseCourse(name)))
      .map(name => ({ name, level: 'In library data', faculty: '', campus: '', aliases: [] }))
    return [...programmeCatalogue, ...additionalDatabaseCourses]
  }, [catalogueUnits, resources, libraryMode, programmeCatalogue])

  const courseSuggestions = useMemo(() => {
    const term = normaliseCourse(filters.course)
    const searchable = availableCourses.map(programme => ({
      ...programme,
      searchText: normaliseCourse([programme.name, programme.level, programme.faculty, programme.campus, ...(programme.aliases || [])].join(' '))
    }))
    const matches = term ? searchable.filter(programme => programme.searchText.includes(term)) : searchable
    return matches.slice(0, 10)
  }, [availableCourses, filters.course])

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
    const unit = units.find(x => x.id === draft.unit_id)
    if (!isRep || !unit || !file || !draft.title.trim()) { setNotice('Choose a unit, enter a title and select a file.'); return }
    if (file.size > 20 * 1024 * 1024) { setNotice('Files must be 20 MB or smaller.'); return }
    const id = crypto.randomUUID(), safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-140)
    const path = user.uid + '/' + id + '/' + safe
    setUploading(true); setNotice('')
    try {
      const { error: rowErr } = await supabase.from('academic_library_resources').insert({
        id, faculty: profile.faculty, course: profile.course,
        year_of_study: Number(profile.year_of_study), semester: Number(profile.semester),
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
      else result = await pythonApi.discovery.webSearch(query, 10)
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

  return <div className="academic-library">
    <header className="academic-library-heading"><div><span>CHUKA UNIVERSITY · SHARED ACADEMIC REPOSITORY</span><h2>Academic Library</h2><p>Every listed unit stays visible, with its resources grouped underneath.</p></div>
      {isRep && <button className="myclass-primary-btn" type="button" onClick={() => setUploadOpen(v => !v)}><Plus size={17}/> Contribute resource</button>}
    </header>
    {notice && <p className="myclass-notice" role="status">{notice}</p>}
    {uploadOpen && <form className="myclass-upload-form academic-library-upload" onSubmit={upload}>
      <div className="myclass-form-heading"><UploadCloud size={20}/><div><strong>Contribute to the permanent library</strong><small>Your upload is tagged to your current course, year and semester.</small></div></div>
      <label>Unit<select required value={draft.unit_id} onChange={e => setDraft(v => ({ ...v, unit_id: e.target.value }))}><option value="">Choose your class unit</option>{units.map(u => <option key={u.id} value={u.id}>{u.unit_code} · {u.unit_name}</option>)}</select></label>
      <label>Resource type<select value={draft.category} onChange={e => setDraft(v => ({ ...v, category: e.target.value }))}>{TYPES.map(t => <option key={t}>{t}</option>)}</select></label>
      <label>Title<input required maxLength={180} value={draft.title} onChange={e => setDraft(v => ({ ...v, title: e.target.value }))} placeholder="e.g. Revision notes"/></label>
      <label>Academic year<input value={draft.academic_year} onChange={e => setDraft(v => ({ ...v, academic_year: e.target.value }))} placeholder="e.g. 2025/2026"/></label>
      <label className="myclass-full-field">Description<textarea rows={2} value={draft.description} onChange={e => setDraft(v => ({ ...v, description: e.target.value }))}/></label>
      <label className="myclass-file-field">Choose file<input required type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.png,.jpg,.jpeg" onChange={e => setFile(e.target.files?.[0] || null)}/><small>{file ? file.name : 'PDF, Word, PowerPoint, Excel or image · Max 20 MB'}</small></label>
      <div className="myclass-form-actions"><button className="myclass-primary-btn" disabled={uploading}>{uploading ? 'Publishing…' : 'Publish resource'}</button><button className="myclass-secondary-btn" type="button" onClick={() => setUploadOpen(false)}>Cancel</button></div>
    </form>}
    <div className="academic-library-scope-switch" role="group" aria-label="Library scope"><button type="button" className={libraryMode==='my-class'?'is-active':''} onClick={()=>setLibraryMode('my-class')}>My class materials</button><button type="button" className={libraryMode==='all'?'is-active':''} onClick={()=>setLibraryMode('all')}>Explore all courses & years</button></div>
    <form className="academic-library-search" onSubmit={e => { e.preventDefault(); setApplied({ ...filters }) }}>
      <label className="academic-library-query"><Search size={18}/><input value={filters.search} onChange={e => setFilters(v => ({ ...v, search: e.target.value }))} placeholder="Search unit code, unit name, notes, course or topic…"/></label>
      <label className="academic-library-course-filter">Course / programme
        <input
          value={filters.course}
          onFocus={() => setCourseAutocompleteOpen(true)}
          onBlur={() => setCourseAutocompleteOpen(false)}
          onChange={e => { setFilters(v => ({ ...v, course: e.target.value })); setCourseAutocompleteOpen(true) }}
          placeholder={libraryMode === 'all' ? 'Type e.g. Engineering, Nursing…' : 'Search your class course…'}
          autoComplete="off"
          aria-label="Search and select a course or programme"
          aria-expanded={courseAutocompleteOpen}
          aria-controls="chuka-programme-suggestions"
          role="combobox"
          aria-autocomplete="list"
        />
        {courseAutocompleteOpen && <div className="academic-library-autocomplete" id="chuka-programme-suggestions" role="listbox">
          {courseSuggestions.length ? courseSuggestions.map(programme => (
            <button
              key={programme.name}
              type="button"
              role="option"
              aria-selected={filters.course === programme.name}
              onMouseDown={event => event.preventDefault()}
              onClick={() => { setFilters(v => ({ ...v, course: programme.name })); setCourseAutocompleteOpen(false) }}
            >
              <strong>{programme.name}</strong>
              <small>{[programme.level, programme.faculty, programme.campus].filter(Boolean).join(' · ')}</small>
            </button>
          )) : <p>No matching programmes found. Try another keyword.</p>}
        </div>}
      </label>
      <label>Year<select value={filters.year} onChange={e => setFilters(v => ({ ...v, year: e.target.value }))}><option value="">All years</option>{[1,2,3,4,5,6].map(y => <option key={y} value={y}>Year {y}</option>)}</select></label>
      <label>Semester<select value={filters.semester} onChange={e => setFilters(v => ({ ...v, semester: e.target.value }))}><option value="">All semesters</option><option value="1">Semester 1</option><option value="2">Semester 2</option></select></label>
      <label>Resource type<select value={filters.category} onChange={e => setFilters(v => ({ ...v, category: e.target.value }))}><option value="">All types</option>{TYPES.map(t => <option key={t}>{t}</option>)}</select></label>
      <div className="academic-library-search-actions"><button className="myclass-primary-btn">Search library</button><button className="myclass-secondary-btn" type="button" onClick={() => { setFilters(EMPTY); setApplied(EMPTY) }}>Clear</button></div>
    </form>
    {error && <div className="myclass-alert" role="alert">{error}</div>}
    <section className="academic-library-discovery" aria-labelledby="academic-library-discovery-title">
      <div className="academic-library-discovery-heading">
        <div><span>RESEARCH BEYOND UPLOADED FILES</span><h3 id="academic-library-discovery-title">Discover academic sources</h3><p>Search Chuka University's Library, past papers, research repository and the wider web.</p></div>
        <span className="academic-library-discovery-mark">DISCOVERY</span>
      </div>
      <form className="academic-library-discovery-form" onSubmit={searchOfficialSources}>
        <label>Source
          <select value={discoveryType} onChange={event => setDiscoveryType(event.target.value)}>
            <option value="papers">Chuka past papers</option>
            <option value="research">Chuka research & theses</option>
            <option value="library">Chuka Library pages</option>
            <option value="units">Discover unit codes</option>
            <option value="web">Wider web search</option>
          </select>
        </label>
        <label className="academic-library-discovery-query">Search topic or unit
          <input value={discoveryQuery} onChange={event => setDiscoveryQuery(event.target.value)} placeholder="e.g. EENG 361, power systems, renewable energy…" maxLength={180}/>
        </label>
        <button className="myclass-primary-btn" type="submit" disabled={discoveryLoading}><Search size={16}/>{discoveryLoading ? 'Searching…' : 'Discover sources'}</button>
      </form>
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
              <small>{item.date || item.modified_at || item.source || 'External discovery'} · External source link</small>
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
    {libraryMode === 'all' && <p className="academic-library-catalogue-note">{selectedProgramme ? <><strong>{selectedProgramme.level}</strong> · {selectedProgramme.faculty} · Campus: {selectedProgramme.campus}</> : `Browse all ${programmeCatalogue.length} programme entries from the university catalogue (${catalogueSource}). Search by programme name, qualification level, faculty or campus; entries remain visible even when no library resources have been uploaded.`}</p>}
    <div className="academic-library-results-heading"><strong>{loading ? 'Loading…' : groups.length + ' unit' + (groups.length === 1 ? '' : 's') + ' found'}</strong><small>{libraryMode==='my-class'?'All units in your current class':'Units/resources currently available for the selected programme'}</small></div>
    {loading ? <div className="myclass-loading">Loading academic units and resources…</div> : !groups.length ? <div className="myclass-empty"><BookOpen size={30}/><h3>No units found in this scope</h3><p>{libraryMode === 'all' ? (selectedProgramme ? 'This programme is in the Chuka programme catalogue, but no matching units or learning resources have been added to the library yet.' : 'No matching course units have been added to the library yet. Try another programme or keyword.') : 'Your class units will appear here once they are added by your class representative.'}</p></div> :
      <div className="academic-library-groups">{groups.map(g => <article className="academic-library-group" key={unitKey(g)}>
        <div className="academic-library-group-head"><span>{g.unit_code}</span><div><strong>{g.unit_name}</strong><small>{g.course} · Year {g.year_of_study} · Semester {g.semester}</small><small>{g.faculty}{g.academic_year ? ' · ' + g.academic_year : ''}</small></div></div>
        <div className="academic-library-items">{g.items.length ? g.items.map(r => <div className="academic-library-item" key={r.id}><FileText size={18}/><div><strong>{r.title}</strong><small>{r.category}{r.academic_year ? ' · ' + r.academic_year : ''}{r.description ? ' · ' + r.description : ''}{r.source_url ? ' · External link' : ''}</small></div><button type="button" aria-label={(r.source_url ? 'Open ' : 'Download ') + r.title} onClick={() => download(r)}><ArrowDownToLine size={18}/></button>{r.uploaded_by === user.uid && <button type="button" aria-label={'Delete ' + r.title} onClick={() => remove(r)}><Trash2 size={16}/></button>}</div>) : <div className="academic-library-no-resources">No resources uploaded for this unit yet.</div>}</div>
        <div className="academic-library-video-area">
          <button type="button" className="academic-library-video-toggle" aria-expanded={videoPanelUnit === unitKey(g)} onClick={() => setVideoPanelUnit(current => current === unitKey(g) ? '' : unitKey(g))}>
            <span><Youtube size={17}/> Find learning videos</span><ChevronDown size={17} className={videoPanelUnit === unitKey(g) ? 'is-open' : ''}/>
          </button>
          {videoPanelUnit === unitKey(g) && <div className="academic-library-video-panel">
            <form className="academic-library-video-search" onSubmit={event => { event.preventDefault(); searchUnitVideos(g) }}>
              <input aria-label={`Search YouTube videos for ${g.unit_name}`} value={videoTopics[unitKey(g)] || ''} onChange={event => setVideoTopics(current => ({ ...current, [unitKey(g)]: event.target.value }))} placeholder="Optional topic, e.g. transformer calculations"/>
              <button type="submit" disabled={videoLoadingUnit === unitKey(g)}><Search size={15}/>{videoLoadingUnit === unitKey(g) ? 'Searching…' : 'Search videos'}</button>
            </form>
            <small className="academic-library-video-hint">Search is combined with {g.unit_name}. Videos open and play inside Chuka Comrades.</small>
            {videoErrors[unitKey(g)] && <p className="academic-library-video-error" role="alert">{videoErrors[unitKey(g)]}</p>}
            {videosByUnit[unitKey(g)] && <div className="academic-library-video-results">
              <strong>{videosByUnit[unitKey(g)].length ? `${videosByUnit[unitKey(g)].length} learning videos found` : 'No videos found. Try a more specific topic.'}</strong>
              {activeVideo?.unitKey === unitKey(g) && <div className="academic-library-inline-player" id="academic-library-video-player">
                <div className="academic-library-player-heading"><div><strong>Now watching</strong><small>{activeVideo.video.title}</small></div><button type="button" aria-label="Close video player" onClick={() => setActiveVideo(null)}><X size={18}/></button></div>
                <div className="academic-library-player-frame">
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(activeVideo.video.videoId)}?autoplay=1&rel=0&modestbranding=1`}
                    title={activeVideo.video.title || 'Academic learning video'}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    referrerPolicy="strict-origin-when-cross-origin"
                    sandbox="allow-scripts allow-same-origin allow-presentation"
                    allowFullScreen
                  />
                </div>
                <small className="academic-library-player-note">Playing inside Chuka Comrades. Videos that do not permit embedded playback cannot be opened externally.</small>
              </div>}
              {videosByUnit[unitKey(g)].map(video => <article className={activeVideo?.video?.videoId === video.videoId ? 'academic-library-video-card is-playing' : 'academic-library-video-card'} key={video.videoId}>
                <span className="academic-library-video-thumb"><img src={video.thumbnail || `https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`} alt="" loading="lazy"/><span><Play size={17} fill="currentColor"/></span>{formatVideoDuration(video.duration) && <small>{formatVideoDuration(video.duration)}</small>}</span>
                <span className="academic-library-video-copy"><strong>{video.title}</strong><small>{video.channel || 'YouTube'} · {formatVideoViews(video.views)}</small><span>{video.description || 'Learning video from YouTube.'}</span>
                  <span className="academic-library-video-actions">
                    {video.videoId
                      ? <button type="button" onClick={() => setActiveVideo({ unitKey: unitKey(g), video })}><Play size={13} fill="currentColor"/> Watch in app</button>
                      : <small>In-app playback unavailable for this result.</small>}
                  </span>
                </span>
              </article>)}
            </div>}
          </div>}
        </div>
      </article>)}</div>}
    {!isRep && <p className="myclass-rep-note">All units remain visible even before resources are uploaded. Switch to Explore all courses & years to browse the wider university catalogue and resources from previous student generations.</p>}
  </div>
}
