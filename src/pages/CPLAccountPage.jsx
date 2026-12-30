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
  const [accountType,setAccountType] = useState('fan')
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

  const authenticate = async event => {
    event.preventDefault()
    setBusy(true); setError(''); setNotice('')
    try {
      if (!firebaseReady || !auth) throw new Error('CPL account services are not configured. Please try again later.')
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
      setMode('signin')
    } catch (authError) {
      setError(authError?.message || 'Google sign-in could not be completed.')
    } finally { setBusy(false) }
  }

  const continueToAccount = () => {
    if (accountType === 'player') location.hash = '#/cpl/player'
    else if (accountType === 'coach') location.hash = '#/cpl/coach/players'
    else if (accountType === 'management') location.hash = '#/cpl'
    else location.hash = '#/cpl/public'
  }

  const accountTypeLabel = accountType === 'management' ? 'CPL Management' : accountType === 'player' ? 'Player' : accountType === 'coach' ? 'Coach' : 'Fan'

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
        <p>Sign in or create your account to follow the Chuka Premier League and be part of the football community.</p>
        <div className="cpl-account-perks"><span><Users/> Follow the competition</span><span><Trophy/> Stay close to every match</span></div>
      </section>
      <section className="myclass-empty myclass-auth-entry cpl-account-card">
        <img className="cpl-account-card-logo" src={`${import.meta.env.BASE_URL}chukalogo.png`} alt="Chuka University crest"/>
        {user ? <>
          <span className="myclass-eyebrow">CPL ACCOUNT</span>
          <h2>Welcome back.</h2>
          <p>{user.email || 'You are signed in.'}</p>
          {notice && <p className="myclass-auth-notice" role="status">{notice}</p>}{!user.emailVerified && !notice && <p className="myclass-auth-error" role="status">Your email is not verified yet. Check your inbox for the verification link.</p>}
          <label className="cpl-account-role-label">Choose your CPL account type<select className="cpl-account-role-select" value={accountType} onChange={event=>setAccountType(event.target.value)}><option value="fan">Fan account</option><option value="player">Player account</option><option value="coach">Coach account</option><option value="management">CPL Management</option></select></label><p className="cpl-account-role-help">{accountType==='fan'?'Follow clubs, fixtures, results and the competition.':accountType==='player'?'Continue to player registration and your player profile.':accountType==='coach'?'Coach access is subject to CPL team assignment and authorization.':'Open the CPL management sign-in and administration dashboard. Access is restricted to authorised league management accounts.'}</p><button className="myclass-auth-submit" type="button" onClick={continueToAccount}>Continue</button>
          <button className="cpl-account-signout" type="button" onClick={()=>signOut(auth)}><LogOut size={15}/> Sign out</button>
        </> : <>
          <span className="myclass-eyebrow">{mode === 'signup' ? 'JOIN THE CPL COMMUNITY' : 'WELCOME BACK'}</span>
          <h2>{mode === 'signup' ? `Create your ${accountTypeLabel} account` : 'Sign in to your account'}</h2>
          <p>{mode === 'signup' ? 'Set up your CPL access using your Chuka Comrades identity. Choose your account type below.' : 'Sign in with your existing Chuka Comrades account.'}</p>
          {mode==='signup' && <label className="cpl-account-role-label">Choose your CPL account type<select className="cpl-account-role-select" value={accountType} onChange={event=>setAccountType(event.target.value)}><option value="fan">Fan account</option><option value="player">Player account</option><option value="coach">Coach account</option><option value="management">CPL Management</option></select></label>}<button className="myclass-auth-google" type="button" onClick={googleSignIn} disabled={busy}>{googleMark} Continue with Google</button>
          <div className="cpl-account-divider"><span>OR CONTINUE WITH EMAIL</span></div>
          <form className="myclass-auth-form" onSubmit={authenticate}>
            <label>Email address<input type="email" autoComplete="email" placeholder="Enter email address" value={email} onChange={event=>setEmail(event.target.value)} required/></label>
            <label>Password<span><input type={showPassword?'text':'password'} autoComplete={mode==='signup'?'new-password':'current-password'} minLength={8} value={password} onChange={event=>setPassword(event.target.value)} required/><button type="button" onClick={()=>setShowPassword(value=>!value)} aria-label={showPassword?'Hide password':'Show password'}>{showPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></span></label>
            {mode==='signup' && <label>Confirm password<span><input type={showConfirmPassword?'text':'password'} autoComplete="new-password" minLength={8} value={confirmPassword} onChange={event=>setConfirmPassword(event.target.value)} required/><button type="button" onClick={()=>setShowConfirmPassword(value=>!value)} aria-label={showConfirmPassword?'Hide confirm password':'Show confirm password'}>{showConfirmPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></span></label>}
            {mode==='signin' && <button className="cpl-account-forgot" type="button" onClick={resetPassword} disabled={busy}>Forgot password?</button>}
            {error && <p className="myclass-auth-error" role="alert">{error}</p>}
            {notice && <p className="myclass-auth-notice" role="status">{notice}</p>}
            <button className="myclass-auth-submit" type="submit" disabled={busy}>{busy?'Please wait…':mode==='signup'?'Create Fan account':'Sign in'}</button>
          </form>
          <p className="cpl-account-switch">{mode==='signup'?'Already have an account?':'First time here?'} <button type="button" onClick={()=>{setMode(mode==='signup'?'signin':'signup');setError('');setNotice('')}}>{mode==='signup'?'Sign in':'Create account'}</button></p>
        </>}
        <div className="cpl-account-player"><UserRound size={18}/><div><b>One Chuka Comrades identity</b><small>Choose Fan, Player, Coach or CPL Management. Management access is restricted to authorised league accounts.</small></div></div>
      </section>
    </main>
    <footer><LockKeyhole size={14}/> CPL profiles and permissions are managed separately from Chuka student profiles.</footer>
  </div>, document.body)
}
