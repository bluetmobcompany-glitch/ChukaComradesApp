import { useState } from 'react'
import { ArrowLeft, Eye, EyeOff, Mail, ShieldCheck } from 'lucide-react'
import { auth, firebaseReady } from '../lib/firebase.js'
import { GoogleAuthProvider, createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup } from 'firebase/auth'

const BASE = import.meta.env.BASE_URL

export default function LandlordAuthPage({ initialMode = 'signup' }) {
  const [mode, setMode] = useState(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const changeMode = value => { setMode(value); setError(''); setNotice(''); setPassword(''); setConfirmPassword('') }

  async function submit(event) {
    event.preventDefault()
    setError(''); setNotice('')
    if (!firebaseReady || !auth) { setError('Authentication is temporarily unavailable. Please try again later.'); return }
    if (mode === 'signup' && password !== confirmPassword) { setError('The passwords do not match.'); return }
    setBusy(true)
    try {
      if (mode === 'signup') {
        const result = await createUserWithEmailAndPassword(auth, email.trim(), password)
        await sendEmailVerification(result.user)
        setNotice('Your login account has been created. Check your email and verify your address. Your landlord profile and property details will be collected in the next setup step.')
        setPassword(''); setConfirmPassword('')
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password)
        setNotice('You are signed in. Your landlord account setup will continue in the next step.')
        setPassword('')
      }
    } catch (e) {
      const messages = {
        'auth/email-already-in-use':'An account already exists with this email. Try signing in instead.',
        'auth/invalid-credential':'The email or password is incorrect.',
        'auth/weak-password':'Choose a stronger password with at least 6 characters.',
        'auth/too-many-requests':'Too many attempts. Please wait and try again.'
      }
      setError(messages[e?.code] || e?.message || 'We could not complete your request. Please try again.')
    } finally { setBusy(false) }
  }

  async function googleSignIn() {
    if (!firebaseReady || !auth) { setError('Authentication is temporarily unavailable.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      await signInWithPopup(auth, new GoogleAuthProvider())
      setNotice('You are signed in with Google. Your landlord account setup will continue in the next step.')
    } catch (e) { setError(e?.message || 'Google sign-in could not be completed.') }
    finally { setBusy(false) }
  }

  async function forgotPassword() {
    if (!email.trim()) { setError('Enter your email address first.'); return }
    if (!auth) { setError('Authentication is temporarily unavailable.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      await sendPasswordResetEmail(auth, email.trim())
      setNotice('If an account exists for this email, a password reset link has been sent.')
    } catch (e) { setError(e?.message || 'Could not send the reset email.') }
    finally { setBusy(false) }
  }

  return <div className="landlord-auth-page">
    <header className="landlord-auth-header">
      <a href="#/landlord" className="landlord-auth-brand"><img src={`${BASE}hostel-logo.png`} alt="Chuka House Connect"/><span><strong>CHUKA HOUSE CONNECT</strong><small>LANDLORD PORTAL</small></span></a>
      <a href="#/landlord" className="landlord-auth-back"><ArrowLeft size={15}/> Back to welcome page</a>
    </header>
    <main className="landlord-auth-main">
      <section className="landlord-auth-card">
        <div className="landlord-auth-mark"><ShieldCheck size={22}/></div>
        <span className="landlord-auth-kicker">LANDLORD ACCESS</span>
        <h1>{mode === 'signup' ? 'Create your login' : 'Welcome back'}</h1>
        <p>{mode === 'signup' ? 'Start with a secure login. We will collect your landlord and property details in the next setup step.' : 'Sign in to continue to your landlord account.'}</p>
        <div className="landlord-auth-tabs"><button type="button" className={mode==='signup'?'active':''} onClick={()=>changeMode('signup')}>Create account</button><button type="button" className={mode==='signin'?'active':''} onClick={()=>changeMode('signin')}>Sign in</button></div>
        <form onSubmit={submit} className="landlord-auth-form">
          <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required/></label>
          <label>Password<span className="landlord-auth-password"><input type={showPassword?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 6 characters" minLength={6} autoComplete={mode==='signup'?'new-password':'current-password'} required/><button type="button" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?'Hide password':'Show password'}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></span></label>
          {mode==='signup' && <label>Confirm password<input type="password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="Enter password again" minLength={6} autoComplete="new-password" required/></label>}
          {mode==='signin' && <button type="button" className="landlord-auth-forgot" onClick={forgotPassword} disabled={busy}>Forgot password?</button>}
          {error && <div className="landlord-auth-error" role="alert">{error}</div>}
          {notice && <div className="landlord-auth-notice" role="status"><Mail size={17}/><span>{notice}</span></div>}
          <button className="landlord-auth-submit" type="submit" disabled={busy}>{busy?'Please wait…':mode==='signup'?'Create landlord login':'Sign in'}</button>
        </form>
        <div className="landlord-auth-divider"><span>OR</span></div>
        <button className="landlord-auth-google" type="button" onClick={googleSignIn} disabled={busy}><b>G</b> Continue with Google</button>
        <small className="landlord-auth-footnote">Creating a login does not publish a property. Identity and property verification are completed separately.</small>
      </section>
    </main>
    <footer className="landlord-auth-footer">© {new Date().getFullYear()} Chuka House Connect</footer>
  </div>
}
