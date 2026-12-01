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
    <span><strong>E-WORKS</strong><small>FINANCIAL WORKSPACE</small></span>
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
  const [mode, setMode] = useState('login')
  const [username, setUsername] = useState(LOGIN_USERNAME)
  const [password, setPassword] = useState('')
  const [email, setEmail] = useState('')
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
      .select('user_id')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data, error: lookupError }) => {
        if (!alive) return
        if (lookupError) {
          setAccessState('error')
          setAccessMessage(lookupError.message)
          return
        }
        setAccessState(data ? 'allowed' : 'denied')
      })
    return () => { alive = false }
  }, [session?.user?.id, mode])

  const submitLogin = async event => {
    event.preventDefault()
    setError('')
    setNotice('')
    const loginEmail = accountEmail(username)
    if (!loginEmail) {
      setError('The Finance account email is not configured. Register the Finance Auth account and set VITE_FINANCE_LOGIN_EMAIL to its mailbox.')
      return
    }
    setBusy(true)
    try {
      const { error: loginError } = await supabase.auth.signInWithPassword({ email: loginEmail, password })
      if (loginError) throw loginError
      setPassword('')
    } catch (err) {
      setError(err?.message || 'Unable to sign in. Check your username and password.')
    } finally {
      setBusy(false)
    }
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
  if (session && accessState === 'allowed') return children({ user: session.user, signOut })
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
      {mode === 'login' && <>
        <div className="auth-eyebrow">SECURE WORKSPACE ACCESS</div>
        <h1 id="auth-title">Welcome back</h1>
        <p className="auth-subtitle">Sign in to continue to E-WORKS Financial Monitoring.</p>
        <form onSubmit={submitLogin} className="auth-form">
          <label>Username<input autoComplete="username" value={username} onChange={event => setUsername(event.target.value)} placeholder="Enter your username" required /></label>
          <label>Password<input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} placeholder="Enter your password" required /></label>
          {error && <div className="auth-message is-error" role="alert">{error}</div>}
          {notice && <div className="auth-message is-notice" role="status">{notice}</div>}
          <button className="auth-primary-button" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
        <button type="button" className="auth-link-button" onClick={() => { setMode('forgot'); setError(''); setNotice('') }}>Forgot password?</button>
        <div className="auth-footnote">Authorized Finance users only</div>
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
}
