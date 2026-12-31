import { ArrowLeft, Bell, CalendarDays, ExternalLink, GraduationCap, ShieldCheck, Vote, Wallet } from 'lucide-react'
import './StudentUpdatesPage.css'

const fundingLinks = [
  { title: 'HELB undergraduate loans', detail: 'Eligibility, first-time and subsequent applications, and application requirements.', url: 'https://www.helb.co.ke/helb-products/helb-loans/undergraduate-loans/' },
  { title: 'HEF student portal', detail: 'Use the official portal to access your student funding account and application.', url: 'https://www.hef.co.ke/' },
  { title: 'Universities Fund scholarships', detail: 'Official information about government scholarships and the student-centred funding model.', url: 'https://www.universitiesfund.go.ke/' },
  { title: 'Chuka University financial aid', detail: 'University guidance on loans, bursaries and student financial support.', url: 'https://www.chuka.ac.ke/financial-aid/' },
  { title: 'Chuka Student Welfare', detail: 'Where to get HELB and bursary forms signed and find student support.', url: 'https://www.chuka.ac.ke/welfare-students/' }
]

export default function StudentUpdatesPage() {
  return <main className="student-updates-page">
    <a className="updates-back" href="#/my-class"><ArrowLeft size={17}/> Chuka Comrades</a>
    <header className="updates-hero"><span><Bell size={16}/> CHUKA STUDENT INFORMATION CENTRE</span><h1>Start 2027 <em>informed.</em></h1><p>Important student funding, university notices, opportunities and election information in one place.</p><div className="updates-trust"><ShieldCheck size={16}/> We link to official sources and identify information that is still awaiting confirmation.</div></header>
    <section className="updates-section">
      <div className="updates-section-title"><Wallet/><div><h2>HELB & student funding</h2><p>Official guidance for first-time and continuing students.</p></div></div>
      <div className="updates-notice"><strong>Before you apply</strong><p>Use the official HEF/HELB channels. Funding windows, eligibility and disbursement dates can change. We have not published an unverified 2027 application opening date or upkeep payment date.</p></div>
      <div className="updates-link-grid">{fundingLinks.map(item=><a key={item.title} href={item.url} target="_blank" rel="noreferrer"><span><strong>{item.title}</strong><small>{item.detail}</small></span><ExternalLink size={17}/></a>)}</div>
      <div className="updates-tip"><strong>Application preparation checklist</strong><ul><li>Keep access to your own email address and mobile number.</li><li>Prepare your National ID or KCSE index details as applicable.</li><li>Check the current portal instructions for required documents and guarantor details.</li><li>Continuing applicants should check the official subsequent-application process.</li><li>Never pay an intermediary to submit a funding application.</li></ul></div>
    </section>
    <section className="updates-section">
      <div className="updates-section-title"><CalendarDays/><div><h2>Chuka University notices</h2><p>Academic dates and official student announcements.</p></div></div>
      <a className="updates-feature-link" href="https://www.chuka.ac.ke/storage/2026/12/FINAL_REGULAR_JANUARY_2027_EXAMINATION_TIMETABLE18_12_2026_compressed.pdf" target="_blank" rel="noreferrer"><span><strong>January 2027 regular examinations timetable</strong><small>Official timetable published by the Directorate of Examinations and Timetabling. Check your unit, venue and session in the original PDF.</small></span><ExternalLink size={18}/></a>
      <a className="updates-feature-link" href="https://www.chuka.ac.ke/" target="_blank" rel="noreferrer"><span><strong>Chuka University official website</strong><small>Check for new reporting dates, registration notices, fee guidance and academic calendar updates.</small></span><ExternalLink size={18}/></a>
    </section>
    <section className="updates-section">
      <div className="updates-section-title"><Vote/><div><h2>Student elections</h2><p>Neutral, factual election information for students.</p></div></div>
      <div className="updates-election"><span className="updates-pending">OFFICIAL 2027 TIMETABLE NOT YET VERIFIED</span><h3>Know the process. Hear every candidate.</h3><p>When official notices are released, this section will share nomination dates, available positions, candidate-submitted manifestos, debate schedules, voting procedures and verified results.</p><p>Candidate information will be presented using equal formats and clear source labels. Chuka Comrades does not endorse candidates.</p><a href="https://www.chuka.ac.ke/" target="_blank" rel="noreferrer">Check official university announcements <ExternalLink size={14}/></a></div>
    </section>
    <section className="updates-section updates-opportunities">
      <div className="updates-section-title"><GraduationCap/><div><h2>Opportunities & student support</h2><p>Useful links for your university journey.</p></div></div>
      <a className="updates-feature-link" href="https://www.chuka.ac.ke/welfare-students/" target="_blank" rel="noreferrer"><span><strong>Student welfare and support services</strong><small>Find student support offices and guidance on campus.</small></span><ExternalLink size={18}/></a>
      <a className="updates-feature-link" href="https://www.universitiesfund.go.ke/" target="_blank" rel="noreferrer"><span><strong>Scholarship information</strong><small>Check current eligibility and application guidance directly with the Universities Fund.</small></span><ExternalLink size={18}/></a>
    </section>
    <footer className="updates-footer">CHUKA COMRADES · BUILT FOR CHUKA STUDENTS · Information checked 31 December 2026</footer>
  </main>
}
