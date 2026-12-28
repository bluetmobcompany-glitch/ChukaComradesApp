import { useEffect, useMemo, useState } from 'react'
import { Download, FileSpreadsheet, FileText, Users, Search, Plus, Trash2, Save, Shuffle, X } from 'lucide-react'
import './ClassRepStudentGroups.css'

const csvCell = value => '"' + String(value ?? '').replace(/"/g, '""') + '"'
function downloadFile(name, content, type) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
function exportCsv(filename, rows) {
  downloadFile(filename, '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8')
}
function exportWord(filename, title, rows) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title></head><body><h1>${title}</h1><table border="1" cellspacing="0" cellpadding="6"><thead><tr>${rows[0].map(x => `<th>${escapeHtml(x)}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map(row => `<tr>${row.map(x => `<td>${escapeHtml(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></body></html>`
  downloadFile(filename, html, 'application/msword;charset=utf-8')
}
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]))
}
function shuffled(items) {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}
function distribute(students, count) {
  const groups = Array.from({ length: count }, (_, i) => ({ name: `Group ${i + 1}`, student_ids: [] }))
  students.forEach((student, index) => groups[index % count].student_ids.push(student.id))
  return groups
}

export default function ClassRepStudentGroups({ supabase, user, scope }) {
  const [students, setStudents] = useState([])
  const [savedSets, setSavedSets] = useState([])
  const [selectedSetId, setSelectedSetId] = useState('')
  const [search, setSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState([])
  const [arrangementName, setArrangementName] = useState('')
  const [activityType, setActivityType] = useState('General')
  const [groupMode, setGroupMode] = useState('groups')
  const [groupCount, setGroupCount] = useState('5')
  const [groupSize, setGroupSize] = useState('5')
  const [draftGroups, setDraftGroups] = useState([])
  const [manualGroupName, setManualGroupName] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const selectedSet = savedSets.find(item => item.id === selectedSetId)
  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase()
    return students.filter(student => !q || student.full_name.toLowerCase().includes(q) || student.registration_number.toLowerCase().includes(q))
  }, [students, search])
  const studentById = useMemo(() => new Map(students.map(student => [student.id, student])), [students])

  async function loadAll() {
    setLoading(true)
    setMessage('')
    const [directory, groups] = await Promise.all([
      supabase.rpc('get_class_rep_students', {
        p_faculty: scope.faculty, p_course: scope.course,
        p_year_of_study: scope.year_of_study, p_semester: scope.semester
      }),
      supabase.from('class_rep_group_sets').select('*')
        .eq('faculty', scope.faculty).eq('course', scope.course)
        .eq('year_of_study', scope.year_of_study).eq('semester', scope.semester)
        .order('updated_at', { ascending: false })
    ])
    if (directory.error || groups.error) setMessage(directory.error?.message || groups.error?.message || 'Could not load class records.')
    setStudents(directory.data || [])
    setSavedSets(groups.data || [])
    if (!selectedSetId && groups.data?.length) setSelectedSetId(groups.data[0].id)
    setLoading(false)
  }
  useEffect(() => { loadAll() }, [scope.faculty, scope.course, scope.year_of_study, scope.semester])

  function toggleStudent(id) {
    setSelectedIds(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id])
  }
  function exportDirectory(format) {
    const rows = [['No.', 'Student name', 'Registration number'], ...students.map((s, i) => [i + 1, s.full_name, s.registration_number])]
    if (format === 'csv') exportCsv('class-student-directory.csv', rows)
    else exportWord('class-student-directory.doc', 'Class Student Directory', rows)
  }
  function generateGroups() {
    if (!students.length) { setMessage('There are no students in this class directory yet.'); return }
    const roster = shuffled(students)
    if (groupMode === 'size') {
      const size = Math.max(1, Math.min(students.length, Number(groupSize) || 1))
      const groups = []
      for (let index = 0; index < roster.length; index += size) {
        groups.push({ name: `Group ${groups.length + 1}`, student_ids: roster.slice(index, index + size).map(student => student.id) })
      }
      setDraftGroups(groups)
      setMessage(`Generated ${groups.length} groups with up to ${size} students per group. The final group contains the remaining students.`)
    } else {
      const count = Math.max(1, Math.min(students.length, Number(groupCount) || 1))
      setDraftGroups(distribute(roster, count))
      setMessage(`Generated ${count} balanced groups from ${students.length} students.`)
    }
  }
  function createManualGroup() {
    if (!selectedIds.length) { setMessage('Select at least one student to create a group.'); return }
    const name = manualGroupName.trim() || `Group ${draftGroups.length + 1}`
    const remaining = draftGroups.map(group => ({ ...group, student_ids: group.student_ids.filter(id => !selectedIds.includes(id)) })).filter(group => group.student_ids.length)
    setDraftGroups([...remaining, { name, student_ids: [...selectedIds] }])
    setSelectedIds([])
    setManualGroupName('')
    setMessage(`Created ${name} with selected students. Any previous draft assignments for those students were replaced.`)
  }
  function renameGroup(index) {
    const name = window.prompt('Group name', draftGroups[index].name)
    if (name?.trim()) setDraftGroups(current => current.map((group, i) => i === index ? { ...group, name: name.trim() } : group))
  }
  function removeGroup(index) {
    setDraftGroups(current => current.filter((_, i) => i !== index))
  }
  async function saveArrangement() {
    if (!arrangementName.trim()) { setMessage('Enter a name for this arrangement before saving.'); return }
    if (!draftGroups.length) { setMessage('Generate or create at least one group first.'); return }
    const assigned = draftGroups.flatMap(group => group.student_ids)
    if (new Set(assigned).size !== assigned.length) { setMessage('A student cannot appear in more than one group in the same arrangement.'); return }
    setSaving(true); setMessage('')
    const payload = {
      ...scope, name: arrangementName.trim(), activity_type: activityType,
      groups: draftGroups, created_by: user.uid
    }
    const existing = savedSets.find(item => item.id === selectedSetId)
    const query = existing
      ? supabase.from('class_rep_group_sets').update(payload).eq('id', existing.id)
      : supabase.from('class_rep_group_sets').insert(payload)
    const { data, error } = await query.select('*').single()
    setSaving(false)
    if (error) { setMessage(error.message); return }
    setSavedSets(current => existing ? current.map(item => item.id === data.id ? data : item) : [data, ...current])
    setSelectedSetId(data.id)
    setMessage(existing ? 'Saved arrangement updated.' : 'Group arrangement saved.')
  }
  function loadArrangement(item) {
    setSelectedSetId(item.id)
    setArrangementName(item.name)
    setActivityType(item.activity_type || 'General')
    setDraftGroups(item.groups || [])
    setMessage(`Loaded ${item.name}.`)
  }
  async function deleteArrangement(item) {
    if (!window.confirm(`Delete the saved arrangement "${item.name}"? This does not change class membership.`)) return
    const { error } = await supabase.from('class_rep_group_sets').delete().eq('id', item.id)
    if (error) { setMessage(error.message); return }
    setSavedSets(current => current.filter(x => x.id !== item.id))
    if (selectedSetId === item.id) { setSelectedSetId(''); setDraftGroups([]); setArrangementName('') }
    setMessage('Arrangement deleted. Official class membership was not changed.')
  }
  function exportGroups(format, groups = draftGroups, label = arrangementName || 'Class groups') {
    const rows = [['Arrangement', label], ['Group', 'Student name', 'Registration number']]
    groups.forEach(group => {
      const members = group.student_ids.map(id => studentById.get(id)).filter(Boolean)
      if (!members.length) rows.push([group.name, '', ''])
      members.forEach(student => rows.push([group.name, student.full_name, student.registration_number]))
    })
    if (format === 'csv') exportCsv('class-groups.csv', rows)
    else exportWord('class-groups.doc', label, rows)
  }
  function addStudentToGroup(id, groupIndex) {
    setDraftGroups(current => {
      const without = current.map(group => ({ ...group, student_ids: group.student_ids.filter(value => value !== id) }))
      return without.map((group, index) => index === groupIndex ? { ...group, student_ids: [...group.student_ids, id] } : group)
    })
  }

  return <section className="myclass-panel cr-student-manager">
    <header className="cr-manager-heading"><div><span className="cr-manager-kicker">CLASS REPRESENTATIVE WORKSPACE</span><h2><Users size={20}/> Student directory &amp; groups</h2><p>Manage your class list and save separate group arrangements for different activities.</p></div><span className="cr-student-count">{students.length} students</span></header>
    {message && <p className="cr-manager-message" role="status">{message}</p>}
    {loading ? <p className="cr-manager-empty">Loading the class directory…</p> : <>
      <div className="cr-directory-toolbar"><label className="cr-directory-search"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search student name or registration number"/></label><div className="cr-export-actions"><button type="button" onClick={()=>exportDirectory('word')}><FileText size={16}/> Word</button><button type="button" onClick={()=>exportDirectory('csv')}><FileSpreadsheet size={16}/> CSV</button></div></div>
      <div className="cr-directory-table-wrap"><table className="cr-directory-table"><thead><tr><th><input aria-label="Select all visible students" type="checkbox" checked={filteredStudents.length>0&&filteredStudents.every(student=>selectedIds.includes(student.id))} onChange={e=>setSelectedIds(current=>e.target.checked?[...new Set([...current,...filteredStudents.map(student=>student.id)])]:current.filter(id=>!filteredStudents.some(student=>student.id===id)))}/></th><th>Student name</th><th>Registration number</th></tr></thead><tbody>{filteredStudents.map(student=><tr key={student.id}><td><input type="checkbox" aria-label={`Select ${student.full_name}`} checked={selectedIds.includes(student.id)} onChange={()=>toggleStudent(student.id)}/></td><td>{student.full_name}</td><td>{student.registration_number}</td></tr>)}</tbody></table>{!filteredStudents.length&&<p className="cr-manager-empty">No students match this search.</p>}</div>
      <div className="cr-groups-section">
        <div className="cr-groups-title"><div><h3><Users size={18}/> Group arrangements</h3><p>Save multiple sets, for example CAT groups, practical groups or project teams.</p></div><span>{savedSets.length} saved</span></div>
        {savedSets.length>0&&<div className="cr-saved-arrangements">{savedSets.map(item=><button type="button" key={item.id} className={selectedSetId===item.id?'is-selected':''} onClick={()=>loadArrangement(item)}>{item.name}<small>{item.activity_type} · {(item.groups||[]).length} groups</small></button>)}</div>}
        <div className="cr-group-builder">
          <div className="cr-builder-topline"><strong>{selectedSet ? 'Edit saved arrangement' : 'New arrangement'}</strong><button type="button" onClick={()=>{setSelectedSetId('');setArrangementName('');setActivityType('General');setDraftGroups([]);setSelectedIds([]);setMessage('Started a new group arrangement.')}}>New arrangement</button></div>
          <div className="cr-builder-fields"><label>Arrangement name<input value={arrangementName} onChange={e=>setArrangementName(e.target.value)} placeholder="e.g. CAT 1 Groups"/></label><label>Activity<select value={activityType} onChange={e=>setActivityType(e.target.value)}>{['General','CAT','Practical','Project','Discussion','Presentation','Other'].map(x=><option key={x}>{x}</option>)}</select></label></div>
          <div className="cr-generate-row"><label>Divide by<select value={groupMode} onChange={e=>setGroupMode(e.target.value)}><option value="groups">Number of groups</option><option value="size">Students per group</option></select></label><label>{groupMode==='groups'?'Number of groups':'Students per group'}<input type="number" min="1" max={students.length||1} value={groupMode==='groups'?groupCount:groupSize} onChange={e=>groupMode==='groups'?setGroupCount(e.target.value):setGroupSize(e.target.value)}/></label><button type="button" onClick={generateGroups}><Shuffle size={16}/> Generate groups</button></div>
          <div className="cr-manual-row"><label>Manual group name<input value={manualGroupName} onChange={e=>setManualGroupName(e.target.value)} placeholder="e.g. Project Team A"/></label><button type="button" onClick={createManualGroup} disabled={!selectedIds.length}><Plus size={16}/> Make group from selected ({selectedIds.length})</button><button type="button" className="cr-clear-selection" onClick={()=>setSelectedIds([])} disabled={!selectedIds.length}><X size={15}/> Clear selection</button></div>
          {selectedSet && <p className="cr-manager-hint">Selected saved arrangement: {selectedSet.name}. Saving creates a new version as a separate arrangement; your saved copy remains unchanged.</p>}
          {draftGroups.length>0&&<div className="cr-group-list">{draftGroups.map((group,index)=><article className="cr-group-card" key={`${group.name}-${index}`}><header><div><strong>{group.name}</strong><small>{group.student_ids.length} students</small></div><div><button type="button" onClick={()=>renameGroup(index)} aria-label="Rename group">Rename</button><button type="button" onClick={()=>removeGroup(index)} aria-label="Remove group"><Trash2 size={15}/></button></div></header>{group.student_ids.map(id=>{const student=studentById.get(id);return student?<div className="cr-group-member" key={id}><label><input type="checkbox" checked={selectedIds.includes(id)} onChange={()=>toggleStudent(id)}/><span>{student.full_name}<small>{student.registration_number}</small></span></label><select aria-label={`Move ${student.full_name} to another group`} value={index} onChange={e=>addStudentToGroup(id,Number(e.target.value))}><option value={index}>This group</option>{draftGroups.map((other,i)=>i!==index?<option key={i} value={i}>{other.name}</option>:null)}</select></div>:null})}</article>)}</div>}
          <div className="cr-save-row"><button type="button" onClick={saveArrangement} disabled={saving||!draftGroups.length}><Save size={16}/>{saving?'Saving…':'Save arrangement'}</button><button type="button" onClick={()=>exportGroups('word')} disabled={!draftGroups.length}><FileText size={16}/> Word</button><button type="button" onClick={()=>exportGroups('csv')} disabled={!draftGroups.length}><FileSpreadsheet size={16}/> CSV</button>{selectedSet&&<button type="button" className="cr-delete-arrangement" onClick={()=>deleteArrangement(selectedSet)}><Trash2 size={16}/> Delete saved</button>}</div>
        </div>
      </div>
    </>}
  </section>
}
