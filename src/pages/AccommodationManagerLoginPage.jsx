import { useEffect, useState } from 'react'
import { ArrowLeft, Eye, EyeOff, LockKeyhole, ShieldCheck } from 'lucide-react'
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { auth, firebaseReady } from '../lib/firebase.js'

const OFFICER_EMAIL = 'naobst88@gmail.com'
const BASE = import.meta.env.BASE_URL

export default function AccommodationManagerLoginPage() {
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, user => {
      if (user?.email?.toLowerCase() === OFFICER_EMAIL) window.location.hash = '#/accommodation-manager'
    })
  }, [])

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (!firebaseReady || !auth) { setError('Staff authentication is not configured. Please contact the system administrator.'); return }
    setBusy(true)
    try {
      const credential = await signInWithEmailAndPassword(auth, OFFICER_EMAIL, password)
      if (credential.user.email?.toLowerCase() !== OFFICER_EMAIL) {
        await signOut(auth)
        throw new Error('This account is not authorised for Accommodation Manager access.')
      }
      if (!credential.user.emailVerified) {
        await signOut(auth)
        throw new Error('This staff email must be verified before access is allowed. Contact the system administrator.')
      }
      window.location.hash = '#/accommodation-manager'
    } catch (e) {
      const messages = {
        'auth/invalid-credential': 'The password is incorrect.',
        'auth/too-many-requests': 'Too many sign-in attempts. Please wait and try again.'
      }
      setError(messages[e?.code] || e?.message || 'Could not sign in. Please try again.')
    } finally { setBusy(false) }
  }

  return <div className="acm-login-page">
    <header className="acm-login-header">
      <a href="#/landlord"><img src={BASE + 'hostel-logo.png'} alt="Chuka House Connect"/><span><strong>CHUKA HOUSE CONNECT</strong><small>ACCOMMODATION MANAGEMENT</small></span></a>
      <a href="#home"><ArrowLeft size={15}/> Main site</a>
    </header>
    <main className="acm-login-main">
      <section className="acm-login-card">
        <div className="acm-login-icon"><ShieldCheck size={24}/></div>
        <span className="acm-kicker">RESTRICTED STAFF ACCESS</span>
        <h1>Accommodation Manager</h1>
        <p>Sign in to manage landlord verification and accommodation operations for Chuka House Connect.</p>
        <div className="acm-login-account"><LockKeyhole size={16}/><span><small>Authorised staff account</small><strong>{OFFICER_EMAIL}</strong></span></div>
        <form onSubmit={submit}>
          <label>Password<span className="acm-password-field"><input type={showPassword ? 'text' : 'password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter your staff password" autoComplete="current-password" required/><button type="button" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span></label>
          {error && <div className="acm-error" role="alert">{error}</div>}
          <button className="acm-submit" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in to dashboard'}</button>
        </form>
        <small className="acm-login-foot">This account is created and managed by the main Chuka Comrades administrator. There is no staff self-registration.</small>
      </section>
    </main>
    <footer>© {new Date().getFullYear()} Chuka House Connect · Staff portal</footer>
  </div>
}
