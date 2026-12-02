import React, { useCallback, useEffect, useState } from 'react'
import { supabase } from './lib.js'

export default function UserAdministration({ user }) {
  const [requests, setRequests] = useState([])
  const [accounts, setAccounts] = useState([])
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const load = useCallback(async () => {
    setError('')
    const [r, a] = await Promise.all([
      supabase.from('income_user_requests').select('*').order('created_at', { ascending: false }),
      supabase.from('income_app_access').select('*').order('created_at', { ascending: false }),
    ])
    if (r.error || a.error) { setError(r.error?.message || a.error?.message); return }
    setRequests(r.data || [])
    setAccounts(a.data || [])
  }, [])
  useEffect(() => { load() }, [load])

  const approve = async request => {
    setBusy(request.user_id); setError(''); setNotice('')
    const { error: accessError } = await supabase.from('income_app_access').upsert({
      user_id: request.user_id, role: 'finance', is_active: true,
      email: request.email, full_name: request.full_name, username: request.username,
    }, { onConflict: 'user_id' })
    if (accessError) { setError(accessError.message); setBusy(''); return }
    const { error: requestError } = await supabase.from('income_user_requests').update({ status: 'approved', updated_at: new Date().toISOString() }).eq('user_id', request.user_id)
    if (requestError) setError(requestError.message)
    else setNotice('Account approved and Finance access enabled.')
    setBusy(''); await load()
  }
  const reject = async request => {
    setBusy(request.user_id); setError(''); setNotice('')
    const { error: e } = await supabase.from('income_user_requests').update({ status: 'rejected', updated_at: new Date().toISOString() }).eq('user_id', request.user_id)
    if (e) setError(e.message); else setNotice('Registration rejected.')
    setBusy(''); await load()
  }
  const toggle = async account => {
    if (account.role === 'superuser') return
    setBusy(account.user_id); setError(''); setNotice('')
    const { error: e } = await supabase.from('income_app_access').update({ is_active: !account.is_active, updated_at: new Date().toISOString() }).eq('user_id', account.user_id)
    if (e) setError(e.message); else setNotice(account.is_active ? 'Account access disabled.' : 'Account access restored.')
    setBusy(''); await load()
  }
  const remove = async account => {
    if (account.role === 'superuser' || !window.confirm('Remove this account from the E-WORKS access list? The Auth account remains, but will no longer access the workspace.')) return
    setBusy(account.user_id); setError(''); setNotice('')
    const { error: e } = await supabase.from('income_app_access').delete().eq('user_id', account.user_id)
    if (e) setError(e.message); else setNotice('Account removed from the access list.')
    setBusy(''); await load()
  }

  return <div className="mx-auto w-full max-w-6xl p-4 sm:p-6">
    <div className="mb-6"><p className="text-xs font-bold uppercase tracking-widest text-emerald-700">Superuser</p><h1 className="mt-1 text-2xl font-semibold text-slate-950">User administration</h1><p className="mt-1 text-sm text-slate-500">Review registrations and manage E-WORKS workspace access.</p></div>
    {error && <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
    {notice && <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</div>}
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
