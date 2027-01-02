import { useState } from 'react'
import { BrainCircuit, Sparkles, Send, BookOpen, GraduationCap } from 'lucide-react'
import pythonApi from '../lib/pythonApi'

const MODES = [
  ['explain', 'Explain topic'], ['solve', 'Solve question'], ['practice', 'Practice questions'],
  ['quiz', 'Quiz me'], ['summarise', 'Revision summary'],
]

export default function AcademicStudyAssistant({ user, profile, selectedUnit }) {
  const [topic, setTopic] = useState('')
  const [question, setQuestion] = useState('')
  const [mode, setMode] = useState('explain')
  const [context, setContext] = useState('')
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const unit = selectedUnit || null

  async function ask(event) {
    event.preventDefault()
    if (!topic.trim() || !question.trim()) return
    setBusy(true); setError(''); setAnswer('')
    try {
      const token = await user.getIdToken()
      const result = await pythonApi.study.ask({
        topic: topic.trim(), question: question.trim(), mode,
        unit_code: unit?.unit_code || '', unit_name: unit?.unit_name || '',
        course: profile?.course || '', context: context.trim(),
      }, token)
      setAnswer(result.answer || 'No answer was returned.')
    } catch (err) {
      setError(err?.message || 'The AI tutor could not answer. Please try again.')
    } finally { setBusy(false) }
  }

  return <section className="academic-study-assistant" aria-labelledby="academic-study-title">
    <div className="academic-study-heading">
      <span className="academic-study-icon"><BrainCircuit size={21}/></span>
      <div><span>AI-POWERED LEARNING</span><h3 id="academic-study-title">Chuka AI Study Assistant</h3><p>Understand a topic, work through questions and prepare for CATs and exams.</p></div>
      <Sparkles size={19} className="academic-study-sparkle"/>
    </div>
    {unit && <div className="academic-study-unit"><GraduationCap size={15}/><span>Studying: <strong>{unit.unit_code} · {unit.unit_name}</strong></span></div>}
    <form className="academic-study-form" onSubmit={ask}>
      <label>Topic or concept<input value={topic} onChange={e => setTopic(e.target.value)} placeholder="e.g. Laplace transforms, power systems, data structures" required maxLength={240}/></label>
      <label>What should the AI do?<select value={mode} onChange={e => setMode(e.target.value)}>{MODES.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="academic-study-full">Your question or instruction<textarea value={question} onChange={e => setQuestion(e.target.value)} placeholder="Explain this topic from the basics, show worked examples, or answer a specific question…" rows={3} required maxLength={4000}/></label>
      <label className="academic-study-full">Study material context (optional)<textarea value={context} onChange={e => setContext(e.target.value)} placeholder="Paste lecture notes, a question or an extract from your study material…" rows={2} maxLength={12000}/></label>
      <button type="submit" className="myclass-primary-btn" disabled={busy}><Send size={15}/>{busy ? 'Preparing your answer…' : 'Ask AI tutor'}</button>
    </form>
    {error && <p className="academic-study-error" role="alert">{error}</p>}
    {answer && <article className="academic-study-answer"><div><BookOpen size={16}/><strong>Study explanation</strong></div><div className="academic-study-answer-content">{answer}</div><small>AI-generated study support. Check important facts and calculations against your lecturer’s notes and trusted sources.</small></article>}
  </section>
}
