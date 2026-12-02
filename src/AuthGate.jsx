import React, { useEffect, useState } from 'react'
import { supabase } from './lib.js'
import './auth.css'

const LOGIN_USERNAME = String(import.meta.env.VITE_FINANCE_LOGIN_USERNAME || 'finance').trim()
const LOGIN_EMAIL = String(import.meta.env.VITE_FINANCE_LOGIN_EMAIL || '').trim()

function accountEmail(identifier) {
  const value = String(identifier || '').trim()
  if (value.includes('@')) return value
  if (value.toLowerCase() === LOGIN_USERNAME.toLowerCase()) return LOGIN_EMAIL
  return ''
}

function Brand() {
  return <div className="auth-brand">
    <span className="auth-brand-mark">E</span>
    <span><strong>E-WORKS</strong></span>
  </div>
}

function AuthSurface({ children }) {
  return <div className="auth-page">
    <div className="auth-backdrop-orb auth-backdrop-orb-one" />
    <div className="auth-backdrop-orb auth-backdrop-orb-two" />
    <section className="auth-card"><Brand />{children}</section>
  </div>
}

function AuthMessage({ title, message, detail, action }) {
  return <AuthSurface>
    <div className="auth-eyebrow">E-WORKS FINANCIAL WORKSPACE</div>
    <h1>{title}</h1>
    <p className="auth-subtitle">{message}</p>
    {detail && <div className="auth-message is-error">{detail}</div>}
    {action && <button type="button" className="auth-primary-button auth-message-action" onClick={action}>Sign out</button>}
  </AuthSurface>
}

export default function AuthGate({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [accessState, setAccessState] = useState('none')
  const [accessMessage, setAccessMessage] = useState('')
  const [accessRole, setAccessRole] = useState('finance')
  const [registerName, setRegisterName] = useState('')
  const [registerUsername, setRegisterUsername] = useState('')
  const [registerEmail, setRegisterEmail] = useState('')
  const [registerPassword, setRegisterPassword] = useState('')
  const [registerConfirm, setRegisterConfirm] = useState('')
  const [mode, setMode] = useState('login')
  const [username, setUsername] = useState(LOGIN_USERNAME)
  const [password, setPassword] = useState('')
  const [email, setEmail] = useState(LOGIN_USERNAME)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return undefined
    }
    let alive = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!alive) return
      setSession(nextSession || null)
      if (event === 'PASSWORD_RECOVERY') {
        setMode('reset')
        setError('')
        setNotice('')
      }
      if (!nextSession) setAccessState('none')
    })
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!alive) return
      if (sessionError) setError(sessionError.message)
      const currentSession = data?.session || null
      setSession(currentSession)
      if (currentSession && (window.location.search.includes('type=recovery') || window.location.hash.includes('type=recovery'))) {
        setMode('reset')
      }
      setLoading(false)
    })
    return () => {
      alive = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!supabase || !session?.user?.id || mode === 'reset') {
      if (!session) setAccessState('none')
      return undefined
    }
    let alive = true
    setAccessState('checking')
    setAccessMessage('')
    supabase.from('income_app_access')
      .select('user_id, role, is_active')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data, error: lookupError }) => {
        if (!alive) return
        if (lookupError) {
          setAccessState('error')
          setAccessMessage(lookupError.message)
          return
        }
        if (data?.is_active) { setAccessRole(data.role || 'finance'); setAccessState('allowed') }
        else setAccessState('denied')
      })
    return () => { alive = false }
  }, [session?.user?.id, mode])

  const submitLogin = async event => {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const value = username.trim()
      if (value.includes('@') || value.toLowerCase() === LOGIN_USERNAME.toLowerCase()) {
        const loginEmail = accountEmail(value)
        if (!loginEmail) throw new Error('The Finance sign-in account is not configured. Contact the system administrator.')
        const { error: loginError } = await supabase.auth.signInWithPassword({ email: loginEmail, password })
        if (loginError) throw loginError
      } else {
        const { data, error: loginError } = await supabase.functions.invoke('username-login', { body: { username: value, password } })
        if (loginError || !data?.access_token || !data?.refresh_token) throw new Error('Username or password is incorrect, or this account is not approved for E-WORKS access.')
        const { error: sessionError } = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token })
        if (sessionError) throw sessionError
      }
      setPassword('')
    } catch (err) {
      setError(err?.message || 'Unable to sign in. Check your username and password.')
    } finally {
      setBusy(false)
    }
  }

  const submitRegistration = async event => {
    event.preventDefault()
    setError(''); setNotice('')
    const fullName = registerName.trim()
    const newUsername = registerUsername.trim()
    const newEmail = registerEmail.trim().toLowerCase()
    if (!fullName || !newEmail.includes('@')) { setError('Enter your full name and a valid email address.'); return }
    if (!/^[a-zA-Z0-9._-]{3,32}$/.test(newUsername)) { setError('Username must be 3 to 32 characters using letters, numbers, periods, underscores, or hyphens.'); return }
    if (newUsername.toLowerCase() === LOGIN_USERNAME.toLowerCase()) { setError('That username is reserved. Choose another one.'); return }
    if (registerPassword.length < 8) { setError('Use at least 8 characters for the password.'); return }
    if (registerPassword !== registerConfirm) { setError('The passwords do not match.'); return }
    setBusy(true)
    try {
      const { data: available, error: availabilityError } = await supabase.rpc('income_username_available', { p_username: newUsername })
      if (availabilityError) throw availabilityError
      if (!available) throw new Error('That username is already in use. Choose another one.')
      const { error: signupError } = await supabase.auth.signUp({ email: newEmail, password: registerPassword, options: { data: { full_name: fullName, username: newUsername } } })
      if (signupError) throw signupError
      setNotice('Registration submitted. Verify your email if prompted. Your account will remain pending until the E-WORKS superuser approves access.')
      setMode('login'); setRegisterPassword(''); setRegisterConfirm('')
    } catch (err) { setError(err?.message || 'Registration could not be completed.') }
    finally { setBusy(false) }
  }

  const submitResetRequest = async event => {
    event.preventDefault()
    setError('')
    setNotice('')
    const resetEmail = accountEmail(email || username)
    if (!resetEmail) {
      setError('Enter the email address registered to your Finance account. Password recovery uses an email link, not an OTP.')
      return
    }
    setBusy(true)
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(resetEmail, {
        redirectTo: window.location.origin,
      })
      if (resetError) throw resetError
      setNotice('When an account matches that address, a secure password-reset link will be sent to its inbox.')
    } catch (err) {
      setError(err?.message || 'The reset link could not be sent. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const submitNewPassword = async event => {
    event.preventDefault()
    setError('')
    setNotice('')
    if (newPassword.length < 8) {
      setError('Use at least 8 characters for the new password.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.')
      return
    }
    setBusy(true)
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword })
      if (updateError) throw updateError
      await supabase.auth.signOut()
      window.history.replaceState(null, '', window.location.origin + window.location.pathname)
      setSession(null)
      setNewPassword('')
      setConfirmPassword('')
      setMode('login')
      setNotice('Your password was changed. Sign in using your new password.')
    } catch (err) {
      setError(err?.message || 'The password could not be updated. Reopen the latest reset link and try again.')
    } finally {
      setBusy(false)
    }
  }

  const signOut = async () => {
    await supabase.auth.signOut()
    setSession(null)
    setAccessState('none')
    setMode('login')
    setNotice('')
  }

  if (loading) return <div className="auth-loading"><span className="auth-spinner" />Checking your session…</div>
  if (!supabase) return <AuthMessage title="Login is unavailable" message="The E-WORKS Supabase connection is not configured. Contact the system administrator." />

  if (session && mode === 'reset') {
    return <AuthSurface>
      <div className="auth-eyebrow">SECURE ACCOUNT RECOVERY</div>
      <h1>Choose a new password</h1>
      <p className="auth-subtitle">Create a new password for your E-WORKS account.</p>
      <form onSubmit={submitNewPassword} className="auth-form">
        <label>New password<input type="password" autoComplete="new-password" value={newPassword} onChange={event => setNewPassword(event.target.value)} placeholder="At least 8 characters" required minLength={8} /></label>
        <label>Confirm new password<input type="password" autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} placeholder="Re-enter your password" required minLength={8} /></label>
        {error && <div className="auth-message is-error" role="alert">{error}</div>}
        <button className="auth-primary-button" type="submit" disabled={busy}>{busy ? 'Updating password…' : 'Update password'}</button>
      </form>
    </AuthSurface>
  }

  if (session && accessState === 'checking') return <div className="auth-loading"><span className="auth-spinner" />Verifying Finance access…</div>
  if (session && accessState === 'allowed') return children({ user: session.user, signOut, role: accessRole })
  if (session && (accessState === 'denied' || accessState === 'error')) {
    return <AuthMessage
      title="Access not enabled"
      message={accessState === 'denied'
        ? 'This account is not on the E-WORKS access list. Contact the administrator to enable the Finance account.'
        : 'The E-WORKS access control could not be checked. Contact the administrator before retrying.'}
      detail={accessState === 'error' ? accessMessage : ''}
      action={signOut}
    />
  }

  return <div className="auth-page">
    <div className="auth-backdrop-orb auth-backdrop-orb-one" />
    <div className="auth-backdrop-orb auth-backdrop-orb-two" />
    <section className="auth-card" aria-labelledby="auth-title">
      <Brand />
      {mode === 'register' && <>
        <div className="auth-eyebrow">NEW ACCOUNT</div><h1 id="auth-title">Create account</h1>
        <p className="auth-subtitle">Register for E-WORKS. Access requires approval by the superuser.</p>
        <form onSubmit={submitRegistration} className="auth-form">
          <label>Full name<input autoComplete="name" value={registerName} onChange={e => setRegisterName(e.target.value)} required /></label>
          <label>Username<input autoComplete="username" value={registerUsername} onChange={e => setRegisterUsername(e.target.value)} minLength={3} maxLength={32} pattern="[A-Za-z0-9._-]{3,32}" required /></label>
          <label>Email address<input type="email" autoComplete="email" value={registerEmail} onChange={e => setRegisterEmail(e.target.value)} required /></label>
          <label>Password<input type="password" autoComplete="new-password" value={registerPassword} onChange={e => setRegisterPassword(e.target.value)} minLength={8} required /></label>
          <label>Confirm password<input type="password" autoComplete="new-password" value={registerConfirm} onChange={e => setRegisterConfirm(e.target.value)} minLength={8} required /></label>
          {error && <div className="auth-message is-error" role="alert">{error}</div>}
          {notice && <div className="auth-message is-notice" role="status">{notice}</div>}
          <button className="auth-primary-button" type="submit" disabled={busy}>{busy ? 'Creating account…' : 'Register'}</button>
        </form>
        <button type="button" className="auth-link-button" onClick={() => { setMode('login'); setError(''); setNotice('') }}>Back to sign in</button>
      </>}
      {mode === 'login' && <>
        <h1 id="auth-title">Sign in</h1>
        <form onSubmit={submitLogin} className="auth-form">
          <label>Username or email<input autoComplete="username" value={username} onChange={event => setUsername(event.target.value)} placeholder="Enter your username or email" required /></label>
          <label>Password<input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} placeholder="Enter your password" required /></label>
          {error && <div className="auth-message is-error" role="alert">{error}</div>}
          {notice && <div className="auth-message is-notice" role="status">{notice}</div>}
          <button className="auth-primary-button" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
        <button type="button" className="auth-link-button" onClick={() => { setMode('forgot'); setError(''); setNotice('') }}>Forgot password?</button>
        <button type="button" className="auth-link-button" onClick={() => { setMode('register'); setError(''); setNotice('') }}>Create an account</button>
      </>}
      {mode === 'forgot' && <>
        <div className="auth-eyebrow">ACCOUNT RECOVERY</div>
        <h1 id="auth-title">Reset your password</h1>
        <p className="auth-subtitle">We’ll email a secure reset link to the address registered to your account.</p>
        <form onSubmit={submitResetRequest} className="auth-form">
          <label>Username or account email<input autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} placeholder="Username or email for the Finance account" required /></label>
          {error && <div className="auth-message is-error" role="alert">{error}</div>}
          {notice && <div className="auth-message is-notice" role="status">{notice}</div>}
          <button className="auth-primary-button" type="submit" disabled={busy}>{busy ? 'Sending link…' : 'Send reset link'}</button>
        </form>
        <button type="button" className="auth-link-button" onClick={() => { setMode('login'); setError(''); setNotice('') }}>Back to sign in</button>
      </>}
    </section>
  </div>
}\n