import React, { useMemo, useState } from 'react'
import { number, parseQuickBooksFile, shortDate, uploadQuickBooks, supabase } from './lib.js'
import { parseMasterWorkbook, syncMasterWorkbook } from './master-sync.js'

const norm = value => String(value ?? '').trim().toLowerCase()
const signature = row => JSON.stringify([
  norm(row.division), norm(row.project_group), norm(row.sof_key), norm(row.type),
  row.transaction_date || '', norm(row.num), norm(row.name), norm(row.memo),
  norm(row.account), Number(row.debit || 0), Number(row.credit || 0),
  row.balance == null ? null : Number(row.balance),
])

function analyzeDuplicates(transactions = []) {
  const exact = new Map()
  const sofGroups = new Map()
  transactions.forEach((row, index) => {
    const key = signature(row)
    if (!exact.has(key)) exact.set(key, [])
    exact.get(key).push(index)
    if (row.sof_key) {
      if (!sofGroups.has(row.sof_key)) sofGroups.set(row.sof_key, [])
      sofGroups.get(row.sof_key).push({ ...row, index })
    }
  })
  const exactGroups = [...exact.values()].filter(group => group.length > 1)
  const sameSofDifferentClients = [...sofGroups.entries()].map(([sof, rows]) => {
    const clients = [...new Set(rows.map(row => norm(row.name)).filter(Boolean))]
    return clients.length > 1 ? { sof, rows, clients } : null
  }).filter(Boolean)
  const included = new Set(transactions.map((_, index) => index))
  exactGroups.forEach(group => group.slice(1).forEach(index => included.delete(index)))
  return { exactGroups, sameSofDifferentClients, included }
}

export default function DataUpload({ role = 'finance' }) {
  const [master, setMaster] = useState(true)
  const [company, setCompany] = useState('Greenlight Power Inc.')
  const [parsed, setParsed] = useState(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [stage, setStage] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [reviewOpen, setReviewOpen] = useState(false)
  const [reviewSelection, setReviewSelection] = useState(new Set())

  const qb = master ? parsed?.qb : parsed
  const duplicateAnalysis = useMemo(() => analyzeDuplicates(qb?.transactions || []), [qb])
  const duplicateCount = duplicateAnalysis.exactGroups.reduce((sum, group) => sum + group.length - 1, 0)

  async function choose(file) {
    setParsed(null); setError(''); setMessage(''); setProgress(0); setReviewOpen(false)
    if (!file) return
    try {
      setBusy(true)
      setParsed(master ? await parseMasterWorkbook(file) : await parseQuickBooksFile(file))
    } catch (e) {
      setError(e.message || 'File could not be read.')
    } finally {
      setBusy(false)
    }
  }

  async function send(selectedTransactions) {
    try {
      setBusy(true); setError(''); setMessage(''); setProgress(0)
      const selectedQb = { ...qb, transactions: selectedTransactions }
      if (master) {
        const payload = { ...parsed, qb: selectedQb }
        const result = await syncMasterWorkbook(payload, (value, text) => { setProgress(value); setStage(text) }, company)
        setMessage(`Import complete for ${company}: ${number(result.qbTransactions)} QuickBooks transactions${result.referenceRows ? ` and ${number(result.referenceRows)} Reference Data rows updated` : '. Existing Reference Data was left unchanged.'}`)
      } else {
        await uploadQuickBooks(selectedQb, setProgress, company)
        setMessage(`${selectedQb.sheetName} imported to ${company}: ${number(selectedQb.transactions.length)} transactions.`)
      }
      setReviewOpen(false)
    } catch (e) {
      setError(e.message || 'Upload failed.')
    } finally {
      setBusy(false)
    }
  }

  async function startImport() {
    if (!qb?.transactions?.length) return
    const hasReviewItems = duplicateAnalysis.exactGroups.length || duplicateAnalysis.sameSofDifferentClients.length
    if (role === 'superuser' && hasReviewItems) {
      setReviewSelection(new Set(duplicateAnalysis.included))
      setReviewOpen(true)
      return
    }
    const selected = qb.transactions.filter((_, index) => duplicateAnalysis.included.has(index))
    await send(selected)
  }

  async function confirmReviewedImport() {
    const selected = qb.transactions.filter((_, index) => reviewSelection.has(index))
    if (!selected.length) { setError('Select at least one transaction to import.'); return }
    await send(selected)
  }

  const updateSelection = (index, checked) => setReviewSelection(current => {
    const next = new Set(current)
    if (checked) next.add(index)
    else next.delete(index)
    return next
  })

  return <div className="w-full min-w-0">
    <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
      <div><h1 className="text-2xl font-semibold text-slate-950">QuickBooks Data Upload</h1><p className="mt-1 max-w-3xl text-sm leading-6 text-slate-500">Import a QuickBooks-generated report directly. Reference Data is optional and is only updated when it is included in the selected workbook.</p></div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs font-semibold text-slate-600">Company
          <select value={company} disabled={busy} onChange={e => setCompany(e.target.value)} className="mt-1 block min-w-[210px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800">
            <option value="Greenlight Power Inc.">Greenlight Power Inc.</option>
            <option value="Gemcor (Greenmetal Electric)">Gemcor (Greenmetal Electric)</option>
          </select>
        </label>
        <button type="button" disabled={busy} onClick={() => { setMaster(true); setParsed(null); setError(''); setMessage('') }} className={`rounded-lg px-4 py-2 text-sm font-semibold ${master ? 'bg-slate-900 text-white' : 'border bg-white text-slate-600'}`}>QB + optional Reference Data</button>
        <button type="button" disabled={busy} onClick={() => { setMaster(false); setParsed(null); setError(''); setMessage('') }} className={`rounded-lg px-4 py-2 text-sm font-semibold ${!master ? 'bg-slate-900 text-white' : 'border bg-white text-slate-600'}`}>QuickBooks file only</button>
      </div>
    </div>

    {error && <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
    {message && <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">{message}</div>}
    <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800"><b>Reference Data is optional.</b> Upload a workbook containing QB FILE and, if available, REFERENCE DATA. The reference sheet accepts the standard project register or the budget layout with S.O #, CLIENT, PROJECT NAME, TOTAL AMOUNT, and PROJECT COST; PROJECT COST is used as the allocated budget. If the reference sheet is absent, only QuickBooks transactions are imported; existing reference records are not deleted or replaced.</div>

    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><label className="block cursor-pointer rounded-xl border-2 border-dashed border-slate-300 p-8 text-center"><input hidden type="file" accept=".xlsx,.xls,.csv" disabled={busy} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; choose(file) }} /><b>{busy && !parsed ? 'Reading file…' : master ? 'Choose QB workbook (Reference Data optional)' : 'Choose QuickBooks export'}</b><div className="mt-1 text-xs text-slate-500">{master ? 'XLSX/XLS/CSV · QB FILE required · REFERENCE DATA optional' : 'CSV, XLSX or XLS'}</div></label></section>

    {parsed && qb && <section className="mt-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Info label="Company" value={company} />
        {master && <Info label="Reference Data" value={parsed.hasReferenceData ? `${number(parsed.references.length)} projects detected` : 'Not included — optional'} />}
        <Info label="Worksheet" value={qb.sheetName} /><Info label="Report date" value={shortDate(qb.reportDate)} /><Info label="QB transactions" value={number(qb.transactions.length)} />
        {master && parsed.hasReferenceData && <p className="col-span-full rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">Reference Data is shared across companies. Importing this sheet updates the shared project master, while QuickBooks transactions are saved under the selected company.</p>}
      </div>
      {(duplicateCount > 0 || duplicateAnalysis.sameSofDifferentClients.length > 0) && <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><b>Duplicate review required.</b> Found {duplicateCount} repeated transaction row(s) and {duplicateAnalysis.sameSofDifferentClients.length} SOF group(s) with different client/name values. {role === 'superuser' ? 'The superuser can review these before import.' : 'Repeated identical rows will be skipped automatically; different clients under one SOF are kept separate.'}</div>}
      <div className="mt-5 flex justify-end"><button disabled={busy} onClick={startImport} className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? `${stage || 'Uploading'} ${progress}%` : 'Review & import QuickBooks data'}</button></div>
    </section>}

    {reviewOpen && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="qb-duplicate-title">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5"><div><div className="text-xs font-bold uppercase tracking-wider text-amber-700">Superuser review</div><h2 id="qb-duplicate-title" className="mt-1 text-xl font-semibold text-slate-950">Check possible duplicate entries</h2><p className="mt-1 text-sm text-slate-500">Choose which repeated transaction rows to import. Same SOF with different clients are displayed separately and kept unless you change your selection.</p></div><button onClick={() => setReviewOpen(false)} className="rounded-lg border px-3 py-1.5 text-sm">Close</button></div>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
          {duplicateAnalysis.exactGroups.length > 0 && <section><h3 className="font-semibold text-slate-900">Exact repeated transaction rows</h3><p className="mb-3 text-xs text-slate-500">The first matching row is selected by default. Uncheck any row you do not want imported.</p>
            {duplicateAnalysis.exactGroups.map((group, groupIndex) => <div key={groupIndex} className="mb-3 overflow-x-auto rounded-lg border border-slate-200"><table className="w-full min-w-[700px] text-left text-xs"><thead className="bg-slate-50 text-slate-500"><tr><th className="p-2">Import</th><th className="p-2">Source row</th><th className="p-2">Date</th><th className="p-2">SOF</th><th className="p-2">Client / Name</th><th className="p-2">Type / Ref</th><th className="p-2">Account</th><th className="p-2">Debit</th><th className="p-2">Credit</th></tr></thead><tbody>{group.map((index, rowIndex) => { const row = qb.transactions[index]; return <tr key={index} className="border-t"><td className="p-2"><input type="checkbox" checked={reviewSelection.has(index)} onChange={e => updateSelection(index, e.target.checked)} /></td><td className="p-2">{row.source_row}</td><td className="p-2">{shortDate(row.transaction_date)}</td><td className="p-2">{row.sof_label || '—'}</td><td className="p-2">{row.name || '—'}</td><td className="p-2">{row.type} {row.num || ''}</td><td className="p-2">{row.account || '—'}</td><td className="p-2">{number(row.debit)}</td><td className="p-2">{number(row.credit)}</td></tr> })}</tbody></table></div>)}
          </section>}
          {duplicateAnalysis.sameSofDifferentClients.length > 0 && <section><h3 className="font-semibold text-slate-900">Same SOF, different clients / names</h3><p className="mb-3 text-xs text-slate-500">These are not automatically treated as duplicates. Each client/name remains a separate transaction group.</p><div className="overflow-x-auto rounded-lg border border-slate-200"><table className="w-full min-w-[560px] text-left text-xs"><thead className="bg-slate-50 text-slate-500"><tr><th className="p-2">SOF</th><th className="p-2">Client / Name</th><th className="p-2">Rows</th><th className="p-2">Transaction dates</th></tr></thead><tbody>{duplicateAnalysis.sameSofDifferentClients.map(group => <tr key={group.sof} className="border-t"><td className="p-2 font-semibold">{group.sof}</td><td className="p-2">{group.clients.join(' · ')}</td><td className="p-2">{group.rows.length}</td><td className="p-2">{[...new Set(group.rows.map(row => row.transaction_date))].sort().join(', ')}</td></tr>)}</tbody></table></div></section>}
        </div>
        <div className="flex flex-col-reverse gap-3 border-t border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between"><div className="text-xs text-slate-500">{number(reviewSelection.size)} of {number(qb.transactions.length)} transaction rows selected for import.</div><div className="flex justify-end gap-2"><button onClick={() => setReviewOpen(false)} className="rounded-lg border px-4 py-2 text-sm font-semibold">Cancel</button><button disabled={busy || !reviewSelection.size} onClick={confirmReviewedImport} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? `Importing ${progress}%` : 'Confirm & import selected rows'}</button></div></div>
      </div>
    </div>}
  </div>
}

function Info({ label, value }) {
  return <div className="rounded-lg bg-slate-50 p-3"><div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</div><div className="mt-1 break-words font-semibold text-slate-800">{value}</div></div>
}
