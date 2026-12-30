import { useEffect, useState } from 'react'
import { createUserWithEmailAndPassword, onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { ArrowLeft, LockKeyhole, LogOut, Trophy, Users, UserRound } from 'lucide-react'
import { auth, firebaseReady } from '../lib/firebase.js'
import './CPLAccountPage.css'

export default function CPLAccountPage() {
  const [user,setUser] = useState(auth?.currentUser || null)
  const [mode,setMode] = useState('signin')
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const [confirmPassword,setConfirmPassword] = useState('')
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')

  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, setUser)
  }, [])

  const authenticate = async event => {
    event.preventDefault()
    setBusy(true); setError(''); setNotice('')
    try {
      if (!firebaseReady || !auth) throw new Error('CPL account services are not configured. Please try again later.')
      if (mode === 'signup') {
        if (password !== confirmPassword) throw new Error('Your passwords do not match.')
        const credential = await createUserWithEmailAndPassword(auth,email.trim(),password)
        await sendEmailVerification(credential.user)
        setNotice('Your Fan account has been created. Check your email to verify it.')
        setPassword(''); setConfirmPassword('')
      } else {
        await signInWithEmailAndPassword(auth,email.trim(),password)
        setPassword('')
      }
    } catch (authError) {
      setError(authError?.message || 'Could not complete your account request.')
    } finally { setBusy(false) }
  }

  const resetPassword = async () => {
    setError(''); setNotice('')
    if (!auth || !email.trim()) { setError('Enter your email address first.'); return }
    setBusy(true)
    try {
      await sendPasswordResetEmail(auth,email.trim())
      setNotice('If an account exists for that email, a password reset link has been sent.')
    } catch (resetError) { setError(resetError?.message || 'Could not send the reset email.') }
    finally { setBusy(false) }
  }

  return <div className="cpl-account-page">
    <header className="cpl-account-header">
      <a href="#/cpl/public"><ArrowLeft size={17}/> CPL Public Page</a>
      <div><span><Trophy size={22}/></span><b>CHUKA PREMIER LEAGUE<small>MY ACCOUNT</small></b></div>
      <span className="cpl-account-secure"><LockKeyhole size={14}/> SECURE ACCOUNT</span>
    </header>
    <main className="cpl-account-main">
      <section className="cpl-account-intro">
        <span>YOUR PLACE IN THE LEAGUE</span>
        <h1>Welcome to<br/><em>your CPL account.</em></h1>
        <p>Sign in to your existing account or create a Fan account to follow the Chuka Premier League.</p>
        <div className="cpl-account-perks"><span><Users/> Follow the competition</span><span><Trophy/> Stay close to every match</span></div>
      </section>
      <section className="cpl-account-card">
        <div className="cpl-account-card-brand"><img src={`${import.meta.env.BASE_URL}chukalogo.png`} alt="Chuka University crest"/><span>CHUKA COMRADES</span></div>
        {user ? <>
          <span className="cpl-account-eyebrow">YOU ARE SIGNED IN</span>
          <h2>Welcome back.</h2>
          <p>{user.email}</p>
          {!user.emailVerified && <div className="cpl-account-notice">Your email is not verified yet. Check your inbox for the verification link sent when you created your account.</div>}
          <button className="cpl-account-primary" onClick={()=>location.hash='#/cpl/public'}>Continue to CPL Public Page</button>
          <button className="cpl-account-secondary" onClick={()=>signOut(auth)}><LogOut size={16}/> Sign out</button>
        </> : <>
          <span className="cpl-account-eyebrow">{mode === 'signup' ? 'NEW TO CPL?' : 'WELCOME BACK'}</span>
          <h2>{mode === 'signup' ? 'Create your Fan account' : 'Sign in to your account'}</h2>
          <p>{mode === 'signup' ? 'Join the community and follow your favourite clubs.' : 'Use the email and password linked to your CPL account.'}</p>
          <form onSubmit={authenticate}>
            <label>Email address<input type="email" autoComplete="email" value={email} onChange={event=>setEmail(event.target.value)} placeholder="you@example.com" required/></label>
            <label>Password<input type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={6} value={password} onChange={event=>setPassword(event.target.value)} required/></label>
            {mode === 'signup' && <label>Confirm password<input type="password" autoComplete="new-password" minLength={6} value={confirmPassword} onChange={event=>setConfirmPassword(event.target.value)} required/></label>}
            {mode === 'signin' && <button className="cpl-account-forgot" type="button" onClick={resetPassword} disabled={busy}>Forgot password?</button>}
            {error && <p className="cpl-account-error" role="alert">{error}</p>}
            {notice && <p className="cpl-account-notice" role="status">{notice}</p>}
            <button className="cpl-account-primary" type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'signup' ? 'Create Fan account' : 'Sign in'}</button>
          </form>
          <button className="cpl-account-switch" onClick={()=>{setMode(mode === 'signup' ? 'signin' : 'signup');setError('');setNotice('')}}>{mode === 'signup' ? 'Already have an account? Sign in' : 'First time here? Create account'}</button>
        </>}
        <div className="cpl-account-player">
          <span><UserRound size={18}/></span><div><b>Are you registering as a player?</b><small>Player accounts include player registration and season participation.</small></div>
          <a href="#/cpl/player">Player portal →</a>
        </div>
      </section>
    </main>
    <footer><LockKeyhole size={14}/> CPL accounts are separate from Chuka University student accounts.</footer>
  </div>
}
