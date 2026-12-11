import React, { useCallback, useEffect, useState } from 'react'
import { supabase } from './lib.js'

export default function UserAdministration({ user }) {
  const [requests, setRequests] = useState([])
  const [accounts, setAccounts] = useState([])
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [handoffTargetId, setHandoffTargetId] = useState('')
  const [handoffId, setHandoffId] = useState('')
  const [handoffOtp, setHandoffOtp] = useState('')
  const [handoffStage, setHandoffStage] = useState('idle')
  const load = useCallback(async () => {
    setError('')
    try {
      const [r, a] = await Promise.all([
        supabase.from('income_user_requests').select('*').order('created_at', { ascending: false }),
        supabase.from('income_app_access').select('*').order('created_at', { ascending: false }),
      ])
      if (r.error || a.error) throw (r.error || a.error)
      setRequests(r.data || [])
      setAccounts(a.data || [])
    } catch (loadError) {
      setError(loadError?.message || 'Unable to load user administration records.')
    }
  }, [])
  useEffect(() => { load() }, [load])

  const approve = async request => {
    setBusy(request.user_id); setError(''); setNotice('')
    try {
      const { error: accessError } = await supabase.from('income_app_access').upsert({
        user_id: request.user_id, role: 'finance', is_active: true,
        email: request.email, full_name: request.full_name, username: request.username,
      }, { onConflict: 'user_id' })
      if (accessError) throw accessError
      const { error: requestError } = await supabase.from('income_user_requests')
        .update({ status: 'approved', updated_at: new Date().toISOString() })
        .eq('user_id', request.user_id)
      if (requestError) throw new Error('Finance access was enabled, but the registration status could not be updated: ' + requestError.message)
      setNotice('Account approved and Finance access enabled.')
    } catch (actionError) {
      setError(actionError?.message || 'Unable to approve this account.')
    } finally {
      setBusy('')
      await load()
    }
  }
  const reject = async request => {
    setBusy(request.user_id); setError(''); setNotice('')
    try {
      const { error: actionError } = await supabase.from('income_user_requests')
        .update({ status: 'rejected', updated_at: new Date().toISOString() })
        .eq('user_id', request.user_id)
      if (actionError) throw actionError
      setNotice('Registration rejected.')
    } catch (error) {
      setError(error?.message || 'Unable to reject this registration.')
    } finally {
      setBusy('')
      await load()
    }
  }
  const toggle = async account => {
    if (account.role === 'superuser') return
    setBusy(account.user_id); setError(''); setNotice('')
    try {
      const { error: actionError } = await supabase.from('income_app_access')
        .update({ is_active: !account.is_active, updated_at: new Date().toISOString() })
        .eq('user_id', account.user_id)
      if (actionError) throw actionError
      setNotice(account.is_active ? 'Account access disabled.' : 'Account access restored.')
    } catch (error) {
      setError(error?.message || 'Unable to update this account.')
    } finally {
      setBusy('')
      await load()
    }
  }
  const remove = async account => {
    if (account.role === 'superuser' || !window.confirm('Remove this account from the E-WORKS access list? The Auth account remains, but will no longer access the workspace.')) return
    setBusy(account.user_id); setError(''); setNotice('')
    try {
      const { error: actionError } = await supabase.from('income_app_access')
        .delete().eq('user_id', account.user_id)
      if (actionError) throw actionError
      setNotice('Account removed from the access list.')
    } catch (error) {
      setError(error?.message || 'Unable to remove this account.')
    } finally {
      setBusy('')
      await load()
    }
  }

  const beginHandoff = async () => {
    const target = accounts.find(account => account.user_id === handoffTargetId && account.is_active && account.role !== 'superuser')
    if (!target) { setError('Choose an active Finance account to receive access.'); return }
    if (!user?.email) { setError('A verified email address is required for the superuser handoff.'); return }
    if (!window.confirm(`Transfer superuser access to ${target.full_name || target.email}? A verification code will be sent to ${user.email}. Your account will become Finance access after the transfer.`)) return
    setBusy('handoff')
    setError(''); setNotice('')
    try {
      const { data: newHandoffId, error: beginError } = await supabase.rpc('income_begin_superuser_handoff', { p_target_user_id: target.user_id })
      if (beginError) throw beginError
      const { error: otpError } = await supabase.auth.signInWithOtp({ email: user.email, options: { shouldCreateUser: false } })
      if (otpError) {
        await supabase.rpc('income_cancel_superuser_handoff', { p_handoff_id: newHandoffId })
        throw otpError
      }
      setHandoffId(newHandoffId)
      setHandoffStage('otp')
      setNotice(`A one-time code was sent to ${user.email}. Enter it here to verify and complete the handoff.`)
    } catch (err) {
      setError(err?.message || 'Could not start the superuser handoff.')
    } finally { setBusy('') }
  }

  const verifyHandoffOtp = async event => {
    event.preventDefault()
    setBusy('handoff-verify')
    setError(''); setNotice('')
    try {
      const { error: verifyError } = await supabase.auth.verifyOtp({ email: user.email, token: handoffOtp.trim(), type: 'email' })
      if (verifyError) throw verifyError
      setHandoffStage('verified')
      setNotice('Email code verified. Complete the transfer to replace your superuser role.')
    } catch (err) {
      setError(err?.message || 'The email code could not be verified.')
    } finally { setBusy('') }
  }

  const completeHandoff = async () => {
    setBusy('handoff-complete')
    setError(''); setNotice('')
    try {
      const { error: completeError } = await supabase.rpc('income_complete_superuser_handoff', { p_handoff_id: handoffId })
      if (completeError) throw completeError
      window.alert('Superuser access was transferred. This account now has Finance access and will sign out.')
      await supabase.auth.signOut()
    } catch (err) {
      setError(err?.message || 'The superuser handoff could not be completed.')
    } finally { setBusy('') }
  }

  const cancelHandoff = async () => {
    if (handoffId) await supabase.rpc('income_cancel_superuser_handoff', { p_handoff_id: handoffId })
    setHandoffId(''); setHandoffOtp(''); setHandoffStage('idle'); setNotice('')
  }

  return <div className="mx-auto w-full max-w-6xl p-4 sm:p-6">
    <div className="mb-6"><p className="text-xs font-bold uppercase tracking-widest text-emerald-700">Superuser</p><h1 className="mt-1 text-2xl font-semibold text-slate-950">User administration</h1><p className="mt-1 text-sm text-slate-500">Review registrations and manage E-WORKS workspace access.</p></div>
    {error && <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
    {notice && <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</div>}
    <section className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
      <h2 className="font-semibold text-slate-900">Transfer superuser access</h2>
      <p className="mt-1 text-sm text-slate-600">Choose an active Finance account. A one-time email code goes to your current account's email to confirm the handoff. After transfer, your account returns to Finance access and signs out.</p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <select value={handoffTargetId} onChange={event => setHandoffTargetId(event.target.value)} disabled={handoffStage !== 'idle' || !!busy} className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
          <option value="">Select receiving account</option>
          {accounts.filter(account => account.is_active && account.role !== 'superuser').map(account => <option key={account.user_id} value={account.user_id}>{account.full_name || account.email || account.user_id} — {account.email}</option>)}
        </select>
        {handoffStage === 'idle' && <button type="button" onClick={beginHandoff} disabled={!handoffTargetId || !!busy} className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy === 'handoff' ? 'Sending code…' : 'Send handoff code'}</button>}
        {handoffStage === 'otp' && <form onSubmit={verifyHandoffOtp} className="flex flex-1 flex-col gap-2 sm:flex-row">
          <input aria-label="Email verification code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={handoffOtp} onChange={event => setHandoffOtp(event.target.value)} placeholder="6-digit email code" required className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <button type="submit" disabled={!!busy || handoffOtp.length !== 6} className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy === 'handoff-verify' ? 'Verifying…' : 'Verify code'}</button>
          <button type="button" onClick={cancelHandoff} disabled={!!busy} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm">Cancel</button>
        </form>}
        {handoffStage === 'verified' && <div className="flex gap-2">
          <button type="button" onClick={completeHandoff} disabled={!!busy} className="rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy === 'handoff-complete' ? 'Transferring…' : 'Complete handoff'}</button>
          <button type="button" onClick={cancelHandoff} disabled={!!busy} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm">Cancel</button>
        </div>}
      </div>
    </section>
    <section className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between"><div><h2 className="font-semibold text-slate-900">Registration requests</h2><p className="text-xs text-slate-500">New registrations remain blocked until approved.</p></div><button onClick={load} className="rounded-lg border px-3 py-2 text-xs">Refresh</button></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead><tr className="border-b text-xs text-slate-500"><th className="p-2">Name</th><th className="p-2">Email</th><th className="p-2">Status</th><th className="p-2">Action</th></tr></thead><tbody>
        {requests.map(x => <tr key={x.user_id} className="border-b last:border-0"><td className="p-2 font-medium">{x.full_name || '—'}</td><td className="p-2">{x.email}</td><td className="p-2 capitalize">{x.status}</td><td className="p-2"><div className="flex gap-2">{x.status !== 'approved' && <button disabled={!!busy} onClick={() => approve(x)} className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">{busy === x.user_id ? 'Saving…' : 'Approve'}</button>}{x.status !== 'rejected' && <button disabled={!!busy} onClick={() => reject(x)} className="rounded-md border px-3 py-1.5 text-xs disabled:opacity-50">Reject</button>}</div></td></tr>)}
        {!requests.length && <tr><td colSpan="4" className="p-6 text-center text-sm text-slate-500">No registration requests.</td></tr>}
      </tbody></table></div>
    </section>
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="mb-1 font-semibold text-slate-900">Authorized accounts</h2><p className="mb-3 text-xs text-slate-500">Superuser access is protected and cannot be disabled or removed here.</p>
      <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead><tr className="border-b text-xs text-slate-500"><th className="p-2">Account</th><th className="p-2">Role</th><th className="p-2">Status</th><th className="p-2">Actions</th></tr></thead><tbody>
        {accounts.map(x => <tr key={x.user_id} className="border-b last:border-0"><td className="p-2"><div className="font-medium">{x.full_name || x.email || x.user_id}</div><div className="text-xs text-slate-500">{x.email || x.user_id}</div></td><td className="p-2 capitalize">{x.role}</td><td className="p-2">{x.is_active ? 'Active' : 'Disabled'}</td><td className="p-2">{x.role === 'superuser' ? <span className="text-xs font-semibold text-emerald-700">Protected superuser</span> : <div className="flex gap-2"><button disabled={!!busy} onClick={() => toggle(x)} className="rounded-md border px-3 py-1.5 text-xs disabled:opacity-50">{x.is_active ? 'Disable' : 'Enable'}</button><button disabled={!!busy} onClick={() => remove(x)} className="rounded-md border border-rose-200 px-3 py-1.5 text-xs text-rose-700 disabled:opacity-50">Remove</button></div>}</td></tr>)}
        {!accounts.length && <tr><td colSpan="4" className="p-6 text-center text-sm text-slate-500">No authorized accounts.</td></tr>}
      </tbody></table></div>
    </section>
  </div>
}
