import { useEffect, useState } from 'react'
import { ArrowLeft, CheckCircle2, FileImage, FileText, ShieldCheck, UploadCloud } from 'lucide-react'
import { onAuthStateChanged, reload, sendEmailVerification } from 'firebase/auth'
import { auth, firebaseReady } from '../lib/firebase.js'
import { supabase, supabaseReady } from '../lib/supabase.js'

const BUCKET = 'landlord-verification'
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
const MAX_FILE_SIZE = 10 * 1024 * 1024

function validateFile(file, label) {
  if (!file) return ''
  if (!ACCEPTED.includes(file.type)) return label + ' must be JPG, PNG, WebP or PDF.'
  if (file.size > MAX_FILE_SIZE) return label + ' must be 10 MB or smaller.'
  return ''
}

function extension(file) {
  const ext = file.name.split('.').pop()?.toLowerCase()
  return ['jpg','jpeg','png','webp','pdf'].includes(ext) ? ext : 'bin'
}

export default function LandlordSetupPage() {
  const [user, setUser] = useState(auth?.currentUser ?? null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [resending, setResending] = useState(false)
  const [fullName, setFullName] = useState('')
  const [idNumber, setIdNumber] = useState('')
  const [phone, setPhone] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [idFront, setIdFront] = useState(null)
  const [ownershipProof, setOwnershipProof] = useState(null)
  const [existing, setExisting] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!auth) { setLoading(false); return }
    return onAuthStateChanged(auth, async current => {
      setUser(current)
      if (!current) { setExisting(null); setLoading(false); return }
      try {
        const { data, error: readError } = await supabase.from('landlord_profiles').select('*').eq('id', current.uid).maybeSingle()
        if (readError) throw readError
        setExisting(data)
        if (data) {
          setFullName(data.full_name || '')
          setIdNumber(data.id_number || '')
          setPhone(data.phone || '')
          setWhatsapp(data.whatsapp || '')
        } else {
          setFullName(current.displayName || '')
        }
      } catch (e) {
        setError(e.message || 'Could not load your saved setup.')
      } finally { setLoading(false) }
    })
  }, [])

  async function refreshVerification() {
    if (!user) return
    setNotice(''); setError('')
    try {
      await reload(user)
      setUser(auth.currentUser)
      if (auth.currentUser?.emailVerified) setNotice('Email verified. You can now submit your landlord profile.')
      else setError('Your email is not verified yet. Open the verification email, then try again.')
    } catch (e) { setError(e.message || 'Could not refresh verification status.') }
  }

  async function resendVerification() {
    if (!user) return
    setResending(true); setError(''); setNotice('')
    try {
      await sendEmailVerification(user)
      setNotice('A new verification email has been sent.')
    } catch (e) { setError(e.message || 'Could not resend the verification email.') }
    finally { setResending(false) }
  }

  async function uploadDocument(file, kind) {
    const path = user.uid + '/' + kind + '-' + Date.now() + '.' + extension(file)
    const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false })
    if (uploadError) throw uploadError
    return path
  }

  async function submit(event) {
    event.preventDefault()
    setError(''); setNotice('')
    if (!user) { setError('Sign in to your landlord account to continue.'); return }
    if (!supabaseReady || !supabase) { setError('The profile service is not configured. Please try again later.'); return }
    if (!user.emailVerified) { setError('Please verify your email before submitting your landlord profile.'); return }
    if (!fullName.trim() || !idNumber.trim() || !phone.trim()) { setError('Complete your full name, ID number and phone number.'); return }
    const idFileError = validateFile(idFront, 'National ID front image')
    const proofFileError = validateFile(ownershipProof, 'Proof of ownership')
    if (idFileError || proofFileError) { setError(idFileError || proofFileError); return }
    if (!idFront && !existing?.id_front_path) { setError('Upload the front image of your national ID.'); return }
    if (!ownershipProof && !existing?.ownership_proof_path) { setError('Upload proof of property ownership.'); return }

    setSaving(true)
    const uploaded = []
    try {
      let idPath = existing?.id_front_path || null
      let proofPath = existing?.ownership_proof_path || null
      if (idFront) { idPath = await uploadDocument(idFront, 'national-id-front'); uploaded.push(idPath) }
      if (ownershipProof) { proofPath = await uploadDocument(ownershipProof, 'ownership-proof'); uploaded.push(proofPath) }
      const values = {
        id: user.uid,
        email: user.email || '',
        full_name: fullName.trim(),
        id_number: idNumber.trim(),
        phone: phone.trim(),
        whatsapp: whatsapp.trim() || null,
        id_front_path: idPath,
        ownership_proof_path: proofPath,
        status: 'pending_review',
        updated_at: new Date().toISOString()
      }
      const { data, error: saveError } = await supabase.from('landlord_profiles').upsert(values, { onConflict: 'id' }).select().single()
      if (saveError) throw saveError
      setExisting(data)
      setIdFront(null); setOwnershipProof(null)
      setNotice('Your landlord profile has been submitted for verification. You can return here to update your details if needed.')
    } catch (e) {
      if (uploaded.length) await supabase.storage.from(BUCKET).remove(uploaded).catch(() => {})
      setError(e.message || 'We could not submit your profile. Please try again.')
    } finally { setSaving(false) }
  }

  if (!firebaseReady || !auth) return <main className="landlord-setup-page"><section className="landlord-setup-card"><h1>Account unavailable</h1><p>Authentication is not configured. Please try again later.</p></section></main>
  if (loading) return <main className="landlord-setup-page"><section className="landlord-setup-card"><p>Loading your landlord setup…</p></section></main>
  if (!user) return <main className="landlord-setup-page"><section className="landlord-setup-card"><a className="landlord-setup-back" href="#/landlord-auth/login"><ArrowLeft size={16}/> Sign in</a><h1>Sign in to continue</h1><p>Your landlord profile setup is connected to your secure login.</p></section></main>

  return <div className="landlord-setup-page">
    <header className="landlord-setup-header">
      <a href="#/landlord" className="landlord-setup-brand"><img src={import.meta.env.BASE_URL + 'hostel-logo.png'} alt="Chuka House Connect"/><span><strong>CHUKA HOUSE CONNECT</strong><small>LANDLORD PORTAL</small></span></a>
      <a href="#/landlord" className="landlord-setup-back"><ArrowLeft size={15}/> Back</a>
    </header>
    <main className="landlord-setup-main">
      <section className="landlord-setup-card">
        <div className="landlord-setup-icon"><ShieldCheck size={23}/></div>
        <span className="landlord-setup-kicker">LANDLORD VERIFICATION</span>
        <h1>Complete your profile</h1>
        <p className="landlord-setup-intro">Provide your identity and property ownership documents. Your details will be reviewed before you can publish hostel listings.</p>
        {existing?.status && <div className="landlord-setup-status"><span>Profile status</span><strong>{existing.status.replaceAll('_',' ')}</strong></div>}
        {!user.emailVerified && <div className="landlord-setup-verify"><strong>Verify your email first</strong><p>We sent a verification link to {user.email}. Verify it before submitting your documents.</p><div><button type="button" onClick={resendVerification} disabled={resending}>{resending?'Sending…':'Resend email'}</button><button type="button" onClick={refreshVerification}>I have verified</button></div></div>}
        <form className="landlord-setup-form" onSubmit={submit}>
          <label>Full name <span>As shown on your national ID</span><input value={fullName} onChange={e=>setFullName(e.target.value)} placeholder="Enter your full name" autoComplete="name" required/></label>
          <label>National ID number<input value={idNumber} onChange={e=>setIdNumber(e.target.value)} placeholder="Enter your ID number" inputMode="numeric" required/></label>
          <label>Phone number<input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+254 7XX XXX XXX" type="tel" autoComplete="tel" required/></label>
          <label>WhatsApp number <span>Optional — leave blank if it is the same as your phone number</span><input value={whatsapp} onChange={e=>setWhatsapp(e.target.value)} placeholder="+254 7XX XXX XXX" type="tel"/></label>
          <div className="landlord-setup-upload-grid">
            <label className="landlord-setup-upload"><span className="landlord-setup-upload-icon"><FileImage size={20}/></span><strong>National ID — front side</strong><small>Upload a clear image of the front of your ID.</small><input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setIdFront(e.target.files?.[0] || null)}/><span className="landlord-setup-file">{idFront?.name || (existing?.id_front_path ? 'ID image already uploaded' : 'Choose image')}</span><small>JPG, PNG or WebP · Max 10 MB</small></label>
            <label className="landlord-setup-upload"><span className="landlord-setup-upload-icon"><FileText size={20}/></span><strong>Proof of property ownership</strong><small>Upload a title deed, ownership document or other supporting proof.</small><input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>setOwnershipProof(e.target.files?.[0] || null)}/><span className="landlord-setup-file">{ownershipProof?.name || (existing?.ownership_proof_path ? 'Ownership proof already uploaded' : 'Choose file')}</span><small>JPG, PNG, WebP or PDF · Max 10 MB</small></label>
          </div>
          {error && <div className="landlord-setup-error" role="alert">{error}</div>}
          {notice && <div className="landlord-setup-notice" role="status"><CheckCircle2 size={17}/>{notice}</div>}
          <button className="landlord-setup-submit" type="submit" disabled={saving || !user.emailVerified}>{saving?'Submitting securely…':existing?'Update and submit for review':'Submit landlord profile'}</button>
          <small className="landlord-setup-privacy"><ShieldCheck size={14}/> Your ID and ownership documents are kept in private storage and are not publicly accessible.</small>
        </form>
      </section>
    </main>
    <footer className="landlord-auth-footer">© {new Date().getFullYear()} Chuka House Connect</footer>
  </div>
}
