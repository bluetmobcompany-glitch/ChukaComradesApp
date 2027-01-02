import { BookOpen, BrainCircuit, CheckCircle2, Clock3, FileQuestion, Lightbulb, Sparkles } from 'lucide-react'

function BulletList({ items = [] }) {
  if (!items?.length) return null
  return <ul>{items.map((item, index) => <li key={index}>{typeof item === 'string' ? item : JSON.stringify(item)}</li>)}</ul>
}

export default function AcademicUnitStudyPack({ pack, unit }) {
  const content = pack?.content || {}
  return <section className="academic-unit-study-pack" aria-labelledby="academic-unit-study-pack-title">
    <header className="academic-unit-study-pack-heading">
      <span><BrainCircuit size={20}/></span>
      <div><small>CREATED AUTOMATICALLY BY CHUKA AI</small><h3 id="academic-unit-study-pack-title">Complete AI study pack</h3><p>Notes, worked examples, revision questions and flashcards for {unit.unit_code}.</p></div>
      {pack?.status === 'ready' && <span className="academic-unit-pack-ready"><CheckCircle2 size={15}/> Ready</span>}
    </header>
    {pack?.status === 'queued' && <div className="academic-unit-pack-status"><Clock3 size={17}/><div><strong>Your study pack is queued</strong><p>Chuka AI will prepare the notes and revision materials automatically. You do not need to request them.</p></div></div>}
    {pack?.status === 'generating' && <div className="academic-unit-pack-status"><Sparkles size={17}/><div><strong>Preparing your study materials…</strong><p>The AI is creating topic-by-topic notes, examples, CAT questions and flashcards.</p></div></div>}
    {pack?.status === 'failed' && <div className="academic-unit-pack-status is-warning"><Clock3 size={17}/><div><strong>Generation will be retried</strong><p>The unit is saved. The study pack will be retried automatically when the library runs its next generation check.</p></div></div>}
    {pack?.status === 'ready' && <>
      {content.overview && <div className="academic-unit-pack-overview"><h4>Unit overview</h4><p>{content.overview}</p>{content.syllabus_note && <small>{content.syllabus_note}</small>}</div>}
      {content.learning_outcomes?.length > 0 && <section className="academic-unit-pack-section"><h4><CheckCircle2 size={17}/> What you should learn</h4><BulletList items={content.learning_outcomes}/></section>}
      {content.topic_notes?.length > 0 && <section className="academic-unit-pack-section"><h4><BookOpen size={17}/> Lecture notes by topic</h4>{content.topic_notes.map((topic,index)=><article className="academic-unit-pack-topic" key={index}><h5>{index+1}. {topic.title}</h5><p>{topic.explanation}</p><BulletList items={topic.key_points}/></article>)}</section>}
      {content.key_terms?.length > 0 && <section className="academic-unit-pack-section"><h4>Key terms and definitions</h4><div className="academic-unit-pack-terms">{content.key_terms.map((item,index)=><article key={index}><strong>{item.term}</strong><p>{item.definition}</p></article>)}</div></section>}
      {content.formulas?.length > 0 && <section className="academic-unit-pack-section"><h4>Important formulas and principles</h4>{content.formulas.map((item,index)=><article className="academic-unit-pack-formula" key={index}><strong>{item.name}</strong><code>{item.formula}</code>{item.symbols && <p>{item.symbols}</p>}{item.when_to_use && <small>When to use: {item.when_to_use}</small>}</article>)}</section>}
      {content.worked_examples?.length > 0 && <section className="academic-unit-pack-section"><h4><Lightbulb size={17}/> Worked examples</h4>{content.worked_examples.map((item,index)=><article className="academic-unit-pack-example" key={index}><h5>{index+1}. {item.title}</h5><p><strong>Problem:</strong> {item.problem}</p><ol>{(item.solution_steps || []).map((step,i)=><li key={i}>{step}</li>)}</ol>{item.final_answer && <p><strong>Final answer:</strong> {item.final_answer}</p>}</article>)}</section>}
      {content.practice_questions?.length > 0 && <section className="academic-unit-pack-section"><h4><FileQuestion size={17}/> Practice questions</h4>{content.practice_questions.map((item,index)=><details className="academic-unit-pack-question" key={index}><summary><span>{index+1}. {item.question}</span><small>{item.difficulty || 'Practice'}</small></summary><div><p><strong>Answer:</strong> {item.answer}</p>{item.explanation && <p>{item.explanation}</p>}</div></details>)}</section>}
      {content.cat_exam_questions?.length > 0 && <section className="academic-unit-pack-section"><h4>CAT and examination practice</h4>{content.cat_exam_questions.map((item,index)=><details className="academic-unit-pack-question" key={index}><summary><span>{index+1}. {item.question}</span><small>{item.marks ? item.marks+' marks' : 'Exam practice'}</small></summary><div><BulletList items={item.answer_outline}/></div></details>)}</section>}
      {content.flashcards?.length > 0 && <section className="academic-unit-pack-section"><h4>Flashcards</h4><div className="academic-unit-pack-flashcards">{content.flashcards.map((item,index)=><details key={index}><summary>{item.front}</summary><p>{item.back}</p></details>)}</div></section>}
      {content.common_mistakes?.length > 0 && <section className="academic-unit-pack-section"><h4>Common mistakes to avoid</h4><BulletList items={content.common_mistakes}/></section>}
      {content.revision_checklist?.length > 0 && <section className="academic-unit-pack-section"><h4>Revision checklist</h4><BulletList items={content.revision_checklist}/></section>}
      {content.further_reading_searches?.length > 0 && <section className="academic-unit-pack-section"><h4>Further reading searches</h4><BulletList items={content.further_reading_searches}/></section>}
      <p className="academic-unit-pack-disclaimer">AI-generated learning support, not an official Chuka University syllabus or lecturer-issued notes. Confirm topic coverage, definitions and worked answers against your course outline and recommended textbooks.</p>
    </>}
  </section>
}
