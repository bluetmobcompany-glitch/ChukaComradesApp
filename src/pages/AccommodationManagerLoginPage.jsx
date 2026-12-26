import { useEffect, useState } from 'react'
import { ArrowLeft, Eye, EyeOff, LockKeyhole, ShieldCheck } from 'lucide-react'
import { GoogleAuthProvider, onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup, signOut } from 'firebase/auth'
import { auth, firebaseReady } from '../lib/firebase.js'

const OFFICER_EMAIL = 'naobst88@gmail.com'
const BASE = import.meta.env.BASE_URL
const hasVerifiedGoogleIdentity = user => Boolean(user?.providerData?.some(provider => provider.providerId === 'google.com'))

export default function AccommodationManagerLoginPage() {
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, user => {
      if (user?.email?.toLowerCase() === OFFICER_EMAIL && (user.emailVerified || hasVerifiedGoogleIdentity(user))) window.location.hash = '#/accommodation-manager'
    })
  }, [])

  async function googleSignIn() {
    setError('')
    if (!firebaseReady || !auth) { setError('Staff authentication is not configured. Please contact the system administrator.'); return }
    setBusy(true)
    try {
      const provider = new GoogleAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account', login_hint: OFFICER_EMAIL })
      const credential = await signInWithPopup(auth, provider)
      if (credential.user.email?.toLowerCase() !== OFFICER_EMAIL) {
        await signOut(auth)
        throw new Error(`This Google account is not authorised. Sign in with ${OFFICER_EMAIL}.`)
      }
      if (!credential.user.emailVerified && !hasVerifiedGoogleIdentity(credential.user)) {
        await signOut(auth)
        throw new Error('This Google account must have a verified email address before staff access is allowed.')
      }
      window.location.hash = '#/accommodation-manager'
    } catch (e) {
      const messages = {
        'auth/popup-closed-by-user': 'Google sign-in was cancelled.',
        'auth/popup-blocked': 'Your browser blocked the Google sign-in window. Allow pop-ups and try again.',
        'auth/unauthorized-domain': 'This website domain is not authorised for Google sign-in in Firebase Authentication.'
      }
      setError(messages[e?.code] || e?.message || 'Google sign-in could not be completed.')
    } finally { setBusy(false) }
  }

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
        <div className="acm-login-divider"><span>OR</span></div>
        <button className="gsi-button acm-google-signin" type="button" onClick={googleSignIn} disabled={busy}>
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>
          Continue with Google
        </button>
        <div className="acm-login-divider"><span>OR SIGN IN WITH EMAIL</span></div>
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
