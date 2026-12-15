import React, { useEffect, useState } from 'react'
import { supabase } from './lib.js'

export default function ProfilePage({ user, onUpdated }) {
  const metadata = user?.user_metadata || {}
  const [fullName, setFullName] = useState(metadata.full_name || '')
  const [department, setDepartment] = useState(metadata.department || 'Finance')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    setFullName(metadata.full_name || '')
    setDepartment(metadata.department || 'Finance')
  }, [user?.id, metadata.full_name, metadata.department])

  const saveProfile = async event => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const { data, error: updateError } = await supabase.auth.updateUser({
        data: { ...metadata, full_name: fullName.trim(), department: department.trim() },
      })
      if (updateError) throw updateError
      onUpdated?.(data.user)
      setNotice('Your profile details have been saved.')
    } catch (saveError) {
      setError(saveError?.message || 'Your profile could not be saved. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="profile-page">
    <header className="ew-page-header"><div className="min-w-0"><p className="ew-eyebrow">ACCOUNT</p><h1>My profile</h1><p className="ew-page-sub">Update the name and department shown in your E-WORKS workspace.</p></div></header>
    <section className="profile-card">
      <div className="profile-identity"><span className="auth-brand-mark">{(fullName || metadata.username || 'F').trim().charAt(0).toUpperCase()}</span><div><strong>{fullName || metadata.username || 'Finance user'}</strong><small>{user?.email}</small></div></div>
      <form className="profile-form" onSubmit={saveProfile}>
        <label>Full name<input value={fullName} onChange={event => setFullName(event.target.value)} placeholder="Enter your full name" maxLength={120} /></label>
        <label>Department<input value={department} onChange={event => setDepartment(event.target.value)} placeholder="Department" maxLength={80} /></label>
        <label>Account email<input value={user?.email || ''} readOnly disabled /></label>
        {error && <div className="auth-message is-error" role="alert">{error}</div>}
        {notice && <div className="auth-message is-notice" role="status">{notice}</div>}
        <div className="profile-actions"><button className="ew-btn ew-btn--primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button></div>
      </form>
    </section>
  </div>
}
