import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { createUserWithEmailAndPassword, GoogleAuthProvider, onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, signOut } from 'firebase/auth'
import { ArrowLeft, Eye, EyeOff, LockKeyhole, LogOut, Trophy, Users, UserRound } from 'lucide-react'
import { auth, firebaseReady } from '../lib/firebase.js'
import './CPLAccountPage.css'

const googleMark = <svg className="myclass-google-logo" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.75 7.18l7.73 6C44.43 37.95 46.98 31.84 46.98 24.55Z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.14 1.44-4.89 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 43.62 14.62 48 24 48Z"/></svg>

export default function CPLAccountPage() {
  const [user,setUser] = useState(auth?.currentUser || null)
  const [mode,setMode] = useState('signin')
  const [accountType,setAccountType] = useState(() => { try { const saved = localStorage.getItem('cpl_account_type'); return ['player','coach','management'].includes(saved) ? saved : '' } catch { return '' } })
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const [confirmPassword,setConfirmPassword] = useState('')
  const [showPassword,setShowPassword] = useState(false)
  const [showConfirmPassword,setShowConfirmPassword] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')

  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, setUser)
  }, [])

  const saveAccountType = value => { setAccountType(value); setMode(value === 'player' ? 'signup' : 'signin'); try { localStorage.setItem('cpl_account_type', value) } catch {} }

  const authenticate = async event => {
    event.preventDefault()
    setBusy(true); setError(''); setNotice('')
    try {
      if (!firebaseReady || !auth) throw new Error('CPL account services are not configured. Please try again later.')
      if (accountType === 'coach' && mode === 'signup') throw new Error('Coach accounts are created by CPL Management. Sign in with your assigned email and password or Google account.')
      if (accountType === 'management' && mode === 'signup') throw new Error('CPL Management accounts cannot be created here. Sign in with an authorised management account.')
      if (mode === 'signup') {
        if (password !== confirmPassword) throw new Error('Your passwords do not match.')
        const credential = await createUserWithEmailAndPassword(auth,email.trim(),password)
        await sendEmailVerification(credential.user)
        setNotice('Your account is ready. Verify your email, then sign in and continue to your selected CPL account type.')
        setPassword(''); setConfirmPassword('')
      } else {
        await signInWithEmailAndPassword(auth,email.trim(),password)
        setPassword('')
        setMode('signin')
        if (accountType === 'management') location.hash = '#/cpl'
        else if (accountType === 'coach') location.hash = '#/cpl/coach/players'
        else if (accountType === 'player') location.hash = '#/cpl/player'
      }
    } catch (authError) {
      setError(authError?.message || 'Could not complete your account request.')
    } finally { setBusy(false) }
  }

  const googleSignIn = async () => {
    if (!firebaseReady || !auth) { setError('Firebase Authentication is not configured.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      await signInWithPopup(auth,new GoogleAuthProvider())
      if (accountType === 'management') location.hash = '#/cpl'
      else if (accountType === 'coach') location.hash = '#/cpl/coach/players'
      setMode('signin')
    } catch (authError) {
      setError(authError?.message || 'Google sign-in could not be completed.')
    } finally { setBusy(false) }
  }

  const continueToAccount = () => {
    if (accountType === 'player') location.hash = '#/cpl/player'
    else if (accountType === 'coach') location.hash = '#/cpl/coach/players'
    else if (accountType === 'management') location.hash = '#/cpl'
  }

  const accountTypeLabel = accountType === 'management' ? 'CPL Management' : accountType === 'player' ? 'Player' : 'Coach'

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

  return createPortal(<div className="cpl-account-page">
    <header className="cpl-account-header">
      <a href="#/cpl/public"><ArrowLeft size={17}/> CPL Public Page</a>
      <a className="cpl-account-brand" href="#/cpl/public"><img src={`${import.meta.env.BASE_URL}chukalogo.png`} alt="Chuka University crest"/><span><b>CHUKA PREMIER LEAGUE</b><small>MY ACCOUNT</small></span></a>
      <span className="cpl-account-secure"><LockKeyhole size={14}/> SECURE ACCOUNT</span>
    </header>
    <main className="cpl-account-main">
      <section className="cpl-account-intro">
        <span>YOUR PLACE IN THE LEAGUE</span>
        <h1>Welcome to<br/><em>your CPL account.</em></h1>
        <p>Set up your CPL access once on this phone, then continue to your league account.</p>
        <div className="cpl-account-perks"><span><Users/> Follow the competition</span><span><Trophy/> Stay close to every match</span></div>
      </section>
      <section className="myclass-empty myclass-auth-entry cpl-account-card">
        <img className="cpl-account-card-logo" src={`${import.meta.env.BASE_URL}chukalogo.png`} alt="Chuka University crest"/>
        {user && accountType ? <>
          <span className="myclass-eyebrow">CPL ACCOUNT</span>
          <h2>Welcome back.</h2>
          <p>{user.email || 'You are signed in.'}</p>
          {notice && <p className="myclass-auth-notice" role="status">{notice}</p>}{!user.emailVerified && !notice && <p className="myclass-auth-error" role="status">Your email is not verified yet. Check your inbox for the verification link.</p>}
          <div className="cpl-account-selected-type"><span>ACCOUNT TYPE</span><b>{accountTypeLabel}</b><small>This one-time choice is saved on this phone.</small></div><button className="myclass-auth-submit" type="button" onClick={continueToAccount}>Continue</button>
          <button className="cpl-account-signout" type="button" onClick={()=>signOut(auth)}><LogOut size={15}/> Sign out</button>
        </> : <>
          {!accountType ? <><span className="myclass-eyebrow">ONE-TIME ACCOUNT SETUP</span><h2>Choose your account type</h2><p>This choice is saved on this phone for future visits.</p><label className="cpl-account-role-label">CPL account type<select className="cpl-account-role-select" value="" onChange={event=>saveAccountType(event.target.value)}><option value="" disabled>Select account type</option><option value="player">Player</option><option value="coach">Coach</option><option value="management">CPL Management</option></select></label></> : <><span className="myclass-eyebrow">{accountType==='management'?'CPL MANAGEMENT':accountType==='coach'?'COACH ACCESS':mode==='signup'?'PLAYER REGISTRATION':'WELCOME BACK'}</span><h2>{accountType==='management'?'CPL Management sign in':accountType==='coach'?'Coach sign in':mode==='signup'?'Create your Player account':'Sign in to your Player account'}</h2><p>{accountType==='management'?'Sign in with the authorised CPL Management email and password or Google account.':accountType==='coach'?'Sign in with the email and password or Google account assigned to your coaching role.':'Create a player account, or sign in if you already registered.'}</p><div className="cpl-account-selected-type"><span>ACCOUNT TYPE</span><b>{accountTypeLabel}</b><small>Saved on this phone</small></div>{(accountType==='coach'||accountType==='management')&&<button className="myclass-auth-google" type="button" onClick={googleSignIn} disabled={busy}>{googleMark} Continue with Google</button>}</>}
          {accountType==='player' || accountType==='coach' || accountType==='management' ? <><div className="cpl-account-divider"><span>{accountType==='player'&&mode==='signup'?'REGISTER WITH EMAIL':'OR SIGN IN WITH EMAIL'}</span></div><form className="myclass-auth-form" onSubmit={authenticate}>
            <label>Email address<input type="email" autoComplete="email" placeholder="Enter email address" value={email} onChange={event=>setEmail(event.target.value)} required/></label>
            <label>Password<span><input type={showPassword?'text':'password'} autoComplete={mode==='signup'?'new-password':'current-password'} minLength={8} value={password} onChange={event=>setPassword(event.target.value)} required/><button type="button" onClick={()=>setShowPassword(value=>!value)} aria-label={showPassword?'Hide password':'Show password'}>{showPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></span></label>
            {mode==='signup' && <label>Confirm password<span><input type={showConfirmPassword?'text':'password'} autoComplete="new-password" minLength={8} value={confirmPassword} onChange={event=>setConfirmPassword(event.target.value)} required/><button type="button" onClick={()=>setShowConfirmPassword(value=>!value)} aria-label={showConfirmPassword?'Hide confirm password':'Show confirm password'}>{showConfirmPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></span></label>}
            {mode==='signin' && <button className="cpl-account-forgot" type="button" onClick={resetPassword} disabled={busy}>Forgot password?</button>}
            {error && <p className="myclass-auth-error" role="alert">{error}</p>}
            {notice && <p className="myclass-auth-notice" role="status">{notice}</p>}
            <button className="myclass-auth-submit" type="submit" disabled={busy}>{busy?'Please wait…':mode==='signup'?'Create Player account':'Sign in'}</button>
          </form>{accountType==='player'&&<p className="cpl-account-switch">{mode==='signup'?'Already have an account?':'First time here?'} <button type="button" onClick={()=>{setMode(mode==='signup'?'signin':'signup');setError('');setNotice('')}}>{mode==='signup'?'Sign in':'Create player account'}</button></p>}</> : null}
        </>}
        <div className="cpl-account-player"><UserRound size={18}/><div><b>One-time CPL account setup</b><small>Your selected account type is stored on this phone. CPL Management access is restricted to authorised league accounts; coach access is checked against league assignments.</small></div></div>
      </section>
    </main>
    <footer><LockKeyhole size={14}/> CPL profiles and permissions are managed separately from Chuka student profiles.</footer>
  </div>, document.body)
}
