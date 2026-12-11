import React, { useEffect, useMemo, useState } from 'react'
import { supabase, money, number, pct, shortDate, parseQuickBooksFile, uploadQuickBooks, buildRemarks, monthInput } from './lib.js'

const PAGE_SIZE = 10
const NAV = [['dashboard','Dashboard'],['upload','QB Upload'],['monthly','Monthly Report'],['sof','SOF Analysis'],['cost-monitoring','SOF Cost Monitoring'],['transactions','Transactions'],['reference','Reference Data'],['worksheets','QB Worksheets']]
const pageNow = () => { const p = (location.hash || '#/dashboard').replace(/^#\/?/, ''); return NAV.some(([x]) => x === p) ? p : 'dashboard' }
const go = (p) => { location.hash = `#/${p}` }
const cleanRemark = (value) => String(value || '').replace(/\s+/g, ' ').trim()
const compactMoney = (value) => new Intl.NumberFormat('en-PH', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(value || 0))
const monthLabel = (value) => {
  if (!value) return 'Selected month'
  const [y, m] = String(value).split('-').map(Number)
  if (!y || !m) return value
  return new Date(y, m - 1, 1).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' })
}
const monthBounds = (value) => {
  const [y, m] = String(value || '').split('-').map(Number)
  if (!y || !m) return { start: null, end: null }
  const start = `${y}-${String(m).padStart(2, '0')}-01`
  const end = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10)
  return { start, end }
}
const sofBaseNumber = (row) => {
  const raw = row?.sof_base ?? row?.sof_key ?? row?.sof_number ?? row?.sof_label ?? ''
  const match = String(raw).match(/\d+/)
  return match ? Number(match[0]) : null
}
const sofSortText = (row) => String(row?.sof_number ?? row?.sof_key ?? row?.sof_label ?? '')
const compareSof = (a, b) => {
  const an = sofBaseNumber(a)
  const bn = sofBaseNumber(b)
  if (an == null && bn != null) return 1
  if (an != null && bn == null) return -1
  if (an != null && bn != null && an !== bn) return an - bn
  return sofSortText(a).localeCompare(sofSortText(b), undefined, { numeric: true, sensitivity: 'base' })
}
const displaySof = (row) => {
  const n = sofBaseNumber(row)
  return n == null ? (row?.sof_number || row?.sof_label || 'Unassigned') : `SOF ${n}`
}
const referenceBases = (row) => {
  const raw = String(row?.sof_number || '').replace(/^SOF\s*/i, '').trim()
  if (/^\d+(?:\s*(?:,|&)\s*\d+)+$/.test(raw)) return [...new Set(raw.match(/\d+/g).map(Number))]
  const range = raw.match(/^(\d+)\s*-\s*(\d+)$/)
  if (range && Number(range[2]) === Number(range[1]) + 1) return [Number(range[1]), Number(range[2])]
  const n = sofBaseNumber(row)
  return n == null ? [] : [n]
}
const sum = (a, b) => Number(a || 0) + Number(b || 0)

function Card({ children, className = '', style }) {
  return <div style={style} className={`min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>{children}</div>
}
function Button({ children, secondary = false, className = '', ...p }) {
  return <button {...p} className={`${secondary ? 'border border-slate-300 bg-white text-slate-700' : 'bg-slate-900 text-white'} rounded-lg px-3.5 py-2 text-sm font-medium disabled:opacity-50 ${className}`}>{children}</button>
}
function Header({ title, sub, actions }) {
  return <div className="mb-5 flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0"><h1 className="text-2xl font-semibold text-slate-950">{title}</h1><p className="mt-1 max-w-3xl text-sm leading-6 text-slate-500">{sub}</p></div>
    {actions && <div className="no-print flex max-w-full flex-wrap items-end gap-2">{actions}</div>}
  </div>
}
const STAT_TONES = {
  emerald: { accent: '#10b981', soft: '#ecfdf5', text: '#047857', border: '#d1fae5' },
  rose: { accent: '#ef4444', soft: '#fff1f2', text: '#be123c', border: '#ffe4e6' },
  amber: { accent: '#f59e0b', soft: '#fffbeb', text: '#b45309', border: '#fef3c7' },
  indigo: { accent: '#6366f1', soft: '#eef2ff', text: '#4f46e5', border: '#e0e7ff' },
  cyan: { accent: '#06b6d4', soft: '#ecfeff', text: '#0e7490', border: '#cffafe' },
  slate: { accent: '#64748b', soft: '#f8fafc', text: '#475569', border: '#e2e8f0' },
}
function Stat({ label, value, note, tone = 'slate' }) {
  const t = STAT_TONES[tone] || STAT_TONES.slate
  return <Card className="relative p-4" style={{ borderColor: t.border }}>
    <div className="absolute inset-x-0 top-0 h-1" style={{ background: t.accent }} />
    <div className="flex items-center gap-2">
      <span className="inline-grid h-6 w-6 place-items-center rounded-md" style={{ background: t.soft }}><span className="h-2.5 w-2.5 rounded-full" style={{ background: t.accent }} /></span>
      <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
    </div>
    <div className="mt-2 break-words text-xl font-semibold sm:text-2xl" style={{ color: t.text }}>{value}</div>
    {note && <div className="mt-1 text-xs text-slate-500">{note}</div>}
  </Card>
}
function ErrorBox({ v }) { return v ? <div className="mb-4 break-words rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{v}</div> : null }
function Pager({ page, total, setPage }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  return <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 p-3 text-sm text-slate-500">
    <span>{total ? `${page * PAGE_SIZE + 1}-${Math.min((page + 1) * PAGE_SIZE, total)} of ${number(total)}` : '0 records'}</span>
    <div className="flex items-center gap-2"><Button secondary disabled={!page} onClick={() => setPage(page - 1)}>Previous</Button><span className="whitespace-nowrap">{page + 1}/{pages}</span><Button secondary disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</Button></div>
  </div>
}
function Table({ heads, rows, row, minWidth = 680, compact = false }) {
  return <div className="scrollbar-thin w-full max-w-full overflow-x-auto overscroll-x-contain">
    <table className={`finance-table w-full text-left text-sm ${compact ? "transactions-compact-table" : ""}`} style={{ minWidth }}>
      <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{heads.map(x => <th key={x} className={`px-3 py-3 font-medium ${x === 'Debit' || x === 'Credit' ? 'whitespace-nowrap text-right' : ''}`}>{x}</th>)}</tr></thead>
      <tbody className="divide-y divide-slate-100">{rows.map(row)}</tbody>
    </table>
    {!rows.length && <div className="p-8 text-center text-sm text-slate-500">No data found.</div>}
  </div>
}
function CostCell({ row }) {
  return <><div className="whitespace-nowrap font-medium">{money(row.total_cost)}</div><div className="mt-1 text-[11px] leading-4 text-slate-500">M {money(row.materials)} · L {money(row.labor)} · O {money(row.overhead)}</div></>
}
function SearchInput({ value, onChange, placeholder = 'Search SOF…' }) {
  return <label className="relative block min-w-[220px] max-w-full">
    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">⌕</span>
    <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-9 text-sm" />
    {value && <button type="button" aria-label="Clear search" onClick={() => onChange('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700">×</button>}
  </label>
}
function MonthPicker({ value, onChange, label = 'Review month' }) {
  return <label className="block">
    <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">{label}</span>
    <input type="month" value={value} onChange={e => onChange(e.target.value)} className="min-w-[154px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
  </label>
}

function Shell({ children }) {
  return <div className="app-page"><main className="app-page-main">{children}</main></div>
}

function useLatest() {
  const [d, setD] = useState(null)
  useEffect(() => { supabase.from('income_qb_uploads').select('*').eq('status', 'ready').order('report_date', { ascending: false }).limit(1).maybeSingle().then(({ data }) => setD(data)) }, [])
  return d
}

function expandedRemarks(report, sofRows = []) {
  if (!report) return []
  const revenue = Number(report.revenue || 0)
  const cost = Number(report.total_cost || 0)
  const gross = Number(report.gross_profit || 0)
  const materials = Number(report.materials || 0)
  const labor = Number(report.labor || 0)
  const overhead = Number(report.overhead || 0)
  const other = Number(report.other_cost || 0)
  const active = sofRows.filter(x => Number(x.transaction_count || 0) > 0)
  const lossSofs = active.filter(x => Number(x.gross_profit || 0) < 0)
  const noRevenueCost = active.filter(x => Number(x.total_cost || 0) > 0 && Number(x.revenue || 0) <= 0)
  const topCost = [...active].sort((a, b) => Number(b.total_cost || 0) - Number(a.total_cost || 0))[0]
  const topLoss = [...lossSofs].sort((a, b) => Number(a.gross_profit || 0) - Number(b.gross_profit || 0))[0]
  const topRevenue = [...active].sort((a, b) => Number(b.revenue || 0) - Number(a.revenue || 0))[0]
  const topAccounts = Array.isArray(report.top_cost_accounts) ? report.top_cost_accounts : []

  const remarks = []
  remarks.push(`Financial position — Revenue is ${money(revenue)} against ${money(cost)} of cost, producing ${gross < 0 ? 'a gross loss' : 'gross profit'} of ${money(Math.abs(gross))}${report.margin_pct == null ? '' : ` and a ${Number(report.margin_pct).toFixed(1)}% margin`}. ${cost > revenue ? 'Cost is running above recognized revenue and requires project-level review before month-end close.' : 'Recognized revenue currently covers the recorded monthly cost.'}`)

  if (cost > 0) {
    remarks.push(`Cost mix — Materials represent ${(materials / cost * 100).toFixed(1)}%, labor ${(labor / cost * 100).toFixed(1)}%, overhead ${(overhead / cost * 100).toFixed(1)}%, and Other/unmapped ${(other / cost * 100).toFixed(1)}% of total cost. ${other / cost >= 0.2 ? 'The unmapped share is material and should be reclassified to the correct project cost buckets where support exists.' : 'The cost mix is reasonably classified, subject to normal reconciliation.'}`)
  }

  if (topCost) {
    const share = cost > 0 ? Number(topCost.total_cost || 0) / cost * 100 : 0
    remarks.push(`SOF exposure — ${displaySof(topCost)} carries the highest monthly cost at ${money(topCost.total_cost)}, or ${share.toFixed(1)}% of total cost${Number(topCost.revenue || 0) > 0 ? `, against ${money(topCost.revenue)} of recognized revenue` : ', with no recognized revenue in the same period'}. Review billing cut-off, subcontractor postings, and cost allocation for this SOF first.`)
  }

  if (active.length) {
    remarks.push(`SOF exceptions — ${number(lossSofs.length)} of ${number(active.length)} active SOFs currently show negative gross profit, and ${number(noRevenueCost.length)} carry cost without matching revenue. Prioritize these SOFs for billing completeness, accrual timing, and project-cost validation.`)
  }

  if (topLoss) {
    remarks.push(`Largest project loss — ${displaySof(topLoss)} shows a gross loss of ${money(Math.abs(Number(topLoss.gross_profit || 0)))}. Its cost is ${money(topLoss.total_cost)} versus ${money(topLoss.revenue)} revenue, making it the highest-impact SOF exception in the current month.`)
  }

  if (topRevenue && Number(topRevenue.revenue || 0) > 0) {
    const share = revenue > 0 ? Number(topRevenue.revenue || 0) / revenue * 100 : 0
    remarks.push(`Revenue concentration — ${displaySof(topRevenue)} contributes ${money(topRevenue.revenue)} or ${share.toFixed(1)}% of monthly revenue. Confirm that revenue recognition and corresponding project costs are aligned for this SOF.`)
  }

  if (topAccounts.length) {
    const top3 = topAccounts.slice(0, 3).map(x => `${String(x.account || 'Unspecified')} (${money(x.net_cost)})`).join(', ')
    remarks.push(`Account review — The largest cost accounts are ${top3}. Compare these balances with supporting invoices, payroll, and subcontractor schedules and confirm they are assigned to the correct SOFs.`)
  }

  for (const base of buildRemarks(report)) {
    if (!remarks.some(x => x.toLowerCase().includes(base.slice(0, 24).toLowerCase()))) remarks.push(base)
  }
  return remarks.slice(0, 8)
}

function CostMixChart({ report, periodLabel = 'Selected month' }) {
  const parts = [
    { label: 'Materials', value: Number(report?.materials || 0), color: '#5b6cf9' },
    { label: 'Labor', value: Number(report?.labor || 0), color: '#23b7a4' },
    { label: 'Overhead', value: Number(report?.overhead || 0), color: '#f3a24f' },
    { label: 'Other / unmapped', value: Number(report?.other_cost || 0), color: '#ef6b73' },
  ]
  const total = parts.reduce((t, x) => t + x.value, 0)
  let cursor = 0
  const stops = parts.map(x => {
    const start = cursor
    cursor += total ? x.value / total * 100 : 0
    return `${x.color} ${start}% ${cursor}%`
  }).join(', ')
  return <Card className="p-5">
    <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold">Cost composition</h2><p className="mt-1 text-xs text-slate-500">{periodLabel} · classified project costs</p></div><span className="rounded-full bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-500">{money(total)}</span></div>
    <div className="mt-5 grid items-center gap-5 sm:grid-cols-[180px_1fr]">
      <div className="relative mx-auto h-40 w-40 rounded-full" style={{ background: total ? `conic-gradient(${stops})` : '#eef1f5' }}>
        <div className="absolute inset-[22px] grid place-items-center rounded-full bg-white text-center"><div><div className="text-[11px] uppercase tracking-wide text-slate-400">Total cost</div><div className="mt-1 text-lg font-semibold text-slate-800">₱{compactMoney(total)}</div></div></div>
      </div>
      <div className="space-y-3">{parts.map(x => <div key={x.label}>
        <div className="flex items-center justify-between gap-3 text-xs"><span className="flex items-center gap-2 font-medium text-slate-600"><span className="h-2.5 w-2.5 rounded-full" style={{ background: x.color }} />{x.label}</span><span className="tabular-nums text-slate-500">{total ? (x.value / total * 100).toFixed(1) : '0.0'}%</span></div>
        <div className="mt-1 text-sm font-semibold text-slate-800">{money(x.value)}</div>
      </div>)}</div>
    </div>
  </Card>
}

function TopSofChart({ rows, periodLabel = 'Selected month' }) {
  const data = [...(rows || [])].filter(x => Number(x.total_cost || 0) > 0 || Number(x.revenue || 0) > 0).sort((a, b) => Number(b.total_cost || 0) - Number(a.total_cost || 0)).slice(0, 6)
  const max = Math.max(1, ...data.flatMap(x => [Number(x.total_cost || 0), Number(x.revenue || 0)]))
  return <Card className="p-5">
    <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold">Highest exposure SOFs</h2><p className="mt-1 text-xs text-slate-500">Cost vs revenue · {periodLabel}</p></div><button onClick={() => go('sof')} className="text-xs font-semibold text-indigo-600 hover:text-indigo-800">Open SOF analysis →</button></div>
    <div className="mt-5 space-y-4">
      {data.map(x => <div key={x.sof_key || x.sof_label}>
        <div className="mb-1.5 flex items-center justify-between gap-3 text-xs"><span className="font-semibold text-slate-700">{displaySof(x)}</span><span className="text-slate-400">Cost {money(x.total_cost)}</span></div>
        <div className="space-y-1">
          <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-indigo-500" style={{ width: `${Math.max(1.5, Number(x.total_cost || 0) / max * 100)}%` }} /></div>
          <div className="h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-emerald-400" style={{ width: `${Number(x.revenue || 0) ? Math.max(1.5, Number(x.revenue || 0) / max * 100) : 0}%` }} /></div>
        </div>
      </div>)}
      {!data.length && <div className="py-10 text-center text-sm text-slate-500">No SOF data available for charting.</div>}
    </div>
    <div className="mt-4 flex items-center gap-4 border-t border-slate-100 pt-3 text-[11px] text-slate-500"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-indigo-500" />Cost</span><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-400" />Revenue</span></div>
  </Card>
}

function RemarksPanel({ report, sofRows, title = 'Management remarks' }) {
  const items = expandedRemarks(report, sofRows)
  return <Card className="p-5">
    <div className="mb-4 flex items-start justify-between gap-3"><div><h2 className="font-semibold">{title}</h2><p className="mt-1 text-xs text-slate-500">Exceptions, concentration risks, and month-end actions</p></div><span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-600">{items.length} insights</span></div>
    <div className="space-y-2.5">{items.map((x, i) => <div key={i} className="management-remark-item rounded-lg border p-3.5 text-sm leading-6"><span className="management-remark-index mr-2 inline-grid h-5 w-5 place-items-center rounded-full text-[11px] font-bold shadow-sm">{i + 1}</span><span className="management-remark-text">{x}</span></div>)}</div>
  </Card>
}

function Dashboard() {
  const latest = useLatest()
  const [month, setMonth] = useState(monthInput())
  const [r, setR] = useState(null)
  const [tx, setTx] = useState([])
  const [sofRows, setSofRows] = useState([])
  const [err, setErr] = useState('')
  useEffect(() => { if (latest?.report_date) setMonth(latest.report_date.slice(0, 7)) }, [latest])
  useEffect(() => {
    if (!month) return
    const { start, end } = monthBounds(month)
    if (!start || !end) return
    let active = true
    setR(null); setTx([]); setSofRows([]); setErr('')
    const load = async () => {
      try {
        const [a, b, c] = await Promise.all([
          supabase.rpc('income_monthly_report', { p_month: start }),
          supabase.from('income_transactions_ready').select('*').gte('transaction_date', start).lt('transaction_date', end).order('transaction_date', { ascending: false }).limit(10),
          supabase.rpc('income_monthly_sof_summary', { p_month: start }),
        ])
        if (a.error || b.error || c.error) throw (a.error || b.error || c.error)
        if (!active) return
        setR(a.data)
        setTx(b.data || [])
        setSofRows([...(c.data || [])].sort(compareSof))
      } catch (loadError) {
        if (active) setErr(loadError?.message || 'Unable to load the selected dashboard month.')
      }
    }
    load()
    return () => { active = false }
  }, [month])
  const period = monthLabel(month)
  const grossTone = Number(r?.gross_profit || 0) < 0 ? 'rose' : 'emerald'
  return <>
    <Header title="Dashboard" sub={`${period} financial position with visual cost exposure, SOF concentration, and management review remarks.`} actions={<><MonthPicker value={month} onChange={setMonth} /><Button onClick={() => go('upload')}>Upload QB file</Button></>} />
    <ErrorBox v={err} />
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Revenue" value={money(r?.revenue)} tone="emerald" /><Stat label="Total Cost" value={money(r?.total_cost)} tone="amber" /><Stat label="Gross Profit" value={money(r?.gross_profit)} note={`Margin ${pct(r?.margin_pct)}`} tone={grossTone} /><Stat label="Active SOFs" value={number(r?.unique_sof)} note={`${number(r?.unassigned_count)} unassigned`} tone="indigo" /></div>
    <div className="mt-5 grid min-w-0 gap-5 xl:grid-cols-2"><CostMixChart report={r} periodLabel={period} /><TopSofChart rows={sofRows} periodLabel={period} /></div>
    <div className="mt-5 grid min-w-0 gap-5 2xl:grid-cols-[minmax(0,1fr)_440px]">
      <Card><div className="border-b border-slate-100 px-4 py-3"><h2 className="text-sm font-semibold">{period} transactions</h2><p className="mt-1 text-xs text-slate-500">Most recent QuickBooks activity within the selected month</p></div><Table minWidth={750} heads={['Date','SOF','Type','Account','Debit','Credit']} rows={tx} row={x => <tr key={x.id}><td className="px-3 py-3 whitespace-nowrap">{shortDate(x.transaction_date)}</td><td className="px-3 py-3 font-medium">{displaySof(x)}</td><td className="px-3 py-3 break-words">{x.type}</td><td className="px-3 py-3 break-words">{x.account || '—'}</td><td className="px-3 py-3 whitespace-nowrap text-right tabular-nums">{money(x.debit)}</td><td className="px-3 py-3 whitespace-nowrap text-right tabular-nums">{money(x.credit)}</td></tr>} /></Card>
      <RemarksPanel report={r} sofRows={sofRows} title={`${period} management remarks`} />
    </div>
  </>
}

function Upload() {
  const [p, setP] = useState(null)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [company, setCompany] = useState('Greenlight Power Inc.')
  async function choose(e) {
    setErr(''); setMsg('')
    try { setBusy(true); setP(await parseQuickBooksFile(e.target.files[0])) } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  async function send() {
    try { setBusy(true); await uploadQuickBooks(p, setProgress, company); setMsg(`${p.sheetName} imported: ${number(p.transactions.length)} transactions`) } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  return <>
    <Header title="QB Upload" sub="Upload CSV/XLS/XLSX. The site detects the QB layout and reads it immediately." />
    <ErrorBox v={err} />
    {msg && <div className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{msg}</div>}
    <Card className="p-5"><label className="block rounded-xl border-2 border-dashed p-8 text-center"><input hidden type="file" accept=".csv,.xlsx,.xls" onChange={choose} /><b>{busy && !p ? 'Reading file…' : 'Choose QuickBooks export'}</b><div className="mt-1 text-sm text-slate-500">CSV, XLSX or XLS</div></label></Card>
    {p && <Card className="mt-5"><div className="grid gap-4 border-b p-4 sm:grid-cols-2 xl:grid-cols-5"><label><small className="block">Company</small><select value={company} onChange={e => setCompany(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="Greenlight Power Inc.">Greenlight Power Inc.</option><option value="Gemcor (Greenmetal Electric)">Gemcor (Greenmetal Electric)</option></select></label><div><small>Worksheet</small><b className="block break-words">{p.sheetName}</b></div><div><small>Report date</small><b className="block">{shortDate(p.reportDate)}</b></div><div><small>Transactions</small><b className="block">{number(p.transactions.length)}</b></div><Button disabled={busy} onClick={send}>{busy ? `Uploading ${progress}%` : 'Import now'}</Button></div><Table minWidth={760} heads={['Date','SOF','Type','Account / Category','Debit','Credit']} rows={p.transactions.slice(0, 10)} row={x => <tr key={x.source_row}><td className="px-3 py-3 whitespace-nowrap">{shortDate(x.transaction_date)}</td><td className="px-3 py-3 font-medium">{displaySof(x)}</td><td className="px-3 py-3 break-words">{x.type}</td><td className="px-3 py-3 break-words"><div>{x.account || '—'}</div><div className="text-xs text-slate-500">{x.category}</div></td><td className="px-3 py-3 whitespace-nowrap text-right tabular-nums">{money(x.debit)}</td><td className="px-3 py-3 whitespace-nowrap text-right tabular-nums">{money(x.credit)}</td></tr>} /></Card>}
  </>
}

function Monthly() {
  const [company, setCompany] = useState('Greenlight Power Inc.')
  const [month, setMonth] = useState('')
  const [availableMonths, setAvailableMonths] = useState([])
  const [r, setR] = useState(null)
  const [rows, setRows] = useState([])
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [err, setErr] = useState('')
  useEffect(() => {
    let cancelled = false
    setAvailableMonths([]); setMonth(''); setR(null); setRows([]); setErr('')
    supabase.rpc('income_dashboard_filtered_by_company', { p_month: null, p_sof_base: null, p_company: company }).then(({ data, error }) => {
      if (cancelled) return
      if (error) { setErr(error.message); return }
      const months = [...new Set((data?.months || []).filter(value => /^\d{4}-\d{2}$/.test(value)))].sort().reverse()
      setAvailableMonths(months)
      setMonth(current => months.includes(current) ? current : months[0] || '')
    }).catch(loadError => { if (!cancelled) setErr(loadError?.message || 'Unable to load company reporting periods.') })
    return () => { cancelled = true }
  }, [company])
  useEffect(() => {
    let cancelled = false
    if (!month) { setR(null); setRows([]); return () => { cancelled = true } }
    setErr('')
    Promise.all([
      supabase.rpc('income_monthly_report_by_company', { p_month: month + '-01', p_company: company }),
      supabase.rpc('income_monthly_sof_summary_by_company', { p_month: month + '-01', p_company: company }),
    ]).then(([a, b]) => {
      if (cancelled) return
      if (a.error || b.error) setErr(a.error?.message || b.error?.message)
      else { setR(a.data); setRows([...(b.data || [])].sort(compareSof)); setPage(0); setErr('') }
    }).catch(loadError => { if (!cancelled) setErr(loadError?.message || 'Unable to load the company monthly report.') })
    return () => { cancelled = true }
  }, [month, company])
  const availableYears = [...new Set(availableMonths.map(value => value.slice(0, 4)))].sort().reverse()
  const selectedYear = month.slice(0, 4)
  const yearMonths = availableMonths.filter(value => value.startsWith(`${selectedYear}-`))
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(x => `${displaySof(x)} ${x.sof_label || ''} ${x.sof_key || ''}`.toLowerCase().includes(q))
  }, [rows, search])
  useEffect(() => setPage(0), [search])
  const data = filtered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)
  const grossTone = Number(r?.gross_profit || 0) < 0 ? 'rose' : 'emerald'
  return <>
    <Header title="Monthly Report" sub="End-of-month financial report. Search an SOF or review the month in numeric SOF order." actions={<><label className="block"><span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Company</span><select value={company} onChange={e => setCompany(e.target.value)} className="min-w-[180px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="Greenlight Power Inc.">Greenlight Power Inc.</option><option value="Gemcor (Greenmetal Electric)">Gemcor (Greenmetal Electric)</option></select></label><SearchInput value={search} onChange={setSearch} placeholder="Search SOF…" /><label className="block"><span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Report year</span><select value={selectedYear} onChange={e => setMonth(availableMonths.find(value => value.startsWith(`${e.target.value}-`)) || '')} disabled={!availableYears.length} className="min-w-[110px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">{availableYears.map(year => <option key={year} value={year}>{year}</option>)}</select></label><label className="block"><span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Report month</span><select value={month} onChange={e => setMonth(e.target.value)} disabled={!yearMonths.length} className="min-w-[154px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">{yearMonths.map(value => <option key={value} value={value}>{monthLabel(value)}</option>)}</select></label><Button secondary onClick={() => window.print()}>Print / PDF</Button></>} />
    {!availableMonths.length && !err && <div className="mb-4 rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">No reports found in the stacked transaction data.</div>}
    <ErrorBox v={err} />
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"><Stat label="Revenue" value={money(r?.revenue)} tone="emerald" /><Stat label="Materials" value={money(r?.materials)} tone="indigo" /><Stat label="Labor" value={money(r?.labor)} tone="cyan" /><Stat label="Overhead" value={money(r?.overhead)} tone="amber" /><Stat label="Gross Profit" value={money(r?.gross_profit)} note={`Margin ${pct(r?.margin_pct)}`} tone={grossTone} /></div>
    <div className="mt-5 grid min-w-0 gap-5 2xl:grid-cols-[minmax(0,1fr)_440px]">
      <Card><Table minWidth={680} heads={['SOF','Tx','Revenue','Total Cost','Gross Profit','Margin']} rows={data} row={x => <tr key={x.sof_key}><td className="px-3 py-3 font-medium">{displaySof(x)}</td><td className="px-3 py-3">{number(x.transaction_count)}</td><td className="px-3 py-3 whitespace-nowrap">{money(x.revenue)}</td><td className="px-3 py-3"><CostCell row={x} /></td><td className="px-3 py-3 whitespace-nowrap">{money(x.gross_profit)}</td><td className="px-3 py-3 whitespace-nowrap">{pct(x.margin_pct)}</td></tr>} /><Pager page={page} total={filtered.length} setPage={setPage} /></Card>
      <RemarksPanel report={r} sofRows={rows} title={`${monthLabel(month)} review remarks`} />
    </div>
  </>
}

function buildSofRegister(summaries, references) {
  const summaryByBase = new Map()
  for (const s of summaries || []) {
    const base = sofBaseNumber(s)
    if (base == null) continue
    const prev = summaryByBase.get(base) || { base, transaction_count: 0, revenue: 0, materials: 0, labor: 0, overhead: 0, other_cost: 0, total_cost: 0, gross_profit: 0, first_transaction_date: null, last_transaction_date: null }
    prev.transaction_count += Number(s.transaction_count || 0)
    prev.revenue = sum(prev.revenue, s.revenue)
    prev.materials = sum(prev.materials, s.materials)
    prev.labor = sum(prev.labor, s.labor)
    prev.overhead = sum(prev.overhead, s.overhead)
    prev.other_cost = sum(prev.other_cost, s.other_cost)
    prev.total_cost = sum(prev.total_cost, s.total_cost)
    prev.gross_profit = sum(prev.gross_profit, s.gross_profit)
    prev.first_transaction_date = !prev.first_transaction_date || (s.first_transaction_date && s.first_transaction_date < prev.first_transaction_date) ? s.first_transaction_date : prev.first_transaction_date
    prev.last_transaction_date = !prev.last_transaction_date || (s.last_transaction_date && s.last_transaction_date > prev.last_transaction_date) ? s.last_transaction_date : prev.last_transaction_date
    summaryByBase.set(base, prev)
  }

  const refByBase = new Map()
  for (const r of references || []) {
    for (const base of referenceBases(r)) {
      if (!refByBase.has(base)) refByBase.set(base, [])
      refByBase.get(base).push(r)
    }
  }

  const allBases = [...new Set([...summaryByBase.keys(), ...refByBase.keys()])].sort((a, b) => a - b)
  return allBases.map(base => {
    const s = summaryByBase.get(base) || { base, transaction_count: 0, revenue: 0, materials: 0, labor: 0, overhead: 0, other_cost: 0, total_cost: 0, gross_profit: 0 }
    const refs = refByBase.get(base) || []
    const primary = [...refs].sort((a, b) => {
      const aExact = String(a.sof_key || '').trim() === String(base) ? 1 : 0
      const bExact = String(b.sof_key || '').trim() === String(base) ? 1 : 0
      if (aExact !== bExact) return bExact - aExact
      const aProject = a.project_name ? 1 : 0
      const bProject = b.project_name ? 1 : 0
      if (aProject !== bProject) return bProject - aProject
      return Number(a.source_row || 0) - Number(b.source_row || 0)
    })[0]
    const project = refs.find(x => x.project_name)?.project_name || primary?.project_name || null
    const status = primary?.project_status || refs.find(x => x.project_status)?.project_status || null
    const sourceRemarks = [...new Set(refs.map(x => cleanRemark(x.remarks)).filter(Boolean))]
    const sharedReference = primary ? referenceBases(primary).length > 1 : false
    const budget = Number(primary?.total_cost_budget || 0)
    const budgetVariance = s.transaction_count && budget > 0 && !sharedReference ? budget - Number(s.total_cost || 0) : null
    const margin = Number(s.revenue || 0) !== 0 ? Number(s.gross_profit || 0) / Number(s.revenue || 0) * 100 : null
    let remark = sourceRemarks.join(' • ')
    if (!remark && !refs.length) remark = 'No Reference Data match.'
    else if (!remark && !s.transaction_count) remark = 'No QB transactions found.'
    else if (!remark) remark = 'Matched; no reference remark.'
    if (sharedReference) remark = `${remark} Shared reference covers multiple SOFs.`.trim()
    return { ...s, sof_base: String(base), sof_key: String(base), sof_label: `SOF ${base}`, project_name: project, project_status: status, margin_pct: margin, budget_variance: budgetVariance, remark, has_reference: !!refs.length }
  })
}

function SofAnalysis() {
  const [summaries, setSummaries] = useState([])
  const [references, setReferences] = useState([])
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [err, setErr] = useState('')
  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const [a, b] = await Promise.all([
          supabase.from('income_sof_summary').select('*').limit(5000),
          supabase.from('income_reference_projects').select('*').limit(5000),
        ])
        if (a.error || b.error) throw (a.error || b.error)
        if (!active) return
        setSummaries(a.data || [])
        setReferences(b.data || [])
        setErr('')
      } catch (loadError) {
        if (active) setErr(loadError?.message || 'Unable to load SOF analysis data.')
      }
    }
    load()
    return () => { active = false }
  }, [])
  const rows = useMemo(() => buildSofRegister(summaries, references), [summaries, references])
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(x => `${displaySof(x)} ${x.project_name || ''} ${x.project_status || ''} ${x.remark || ''}`.toLowerCase().includes(q))
  }, [rows, search])
  useEffect(() => setPage(0), [search])
  const data = filtered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)
  return <>
    <Header title="SOF Analysis" sub="All known SOFs from Reference Data and QB are combined and sorted numerically. Use the search box to find a specific SOF, project, status, or remark." actions={<SearchInput value={search} onChange={setSearch} placeholder="Search SOF or project…" />} />
    <ErrorBox v={err} />
    <div className="mb-3 text-xs text-slate-500">{search ? `${number(filtered.length)} matching SOF${filtered.length === 1 ? '' : 's'} out of ${number(rows.length)}` : `${number(rows.length)} SOFs in register`}</div>
    <Card>
      <Table minWidth={760} heads={['SOF / Project','Status','Revenue','Total Cost','Gross Profit','Margin / Budget','Remarks']} rows={data} row={x => <tr key={x.sof_key}>
        <td className="px-3 py-3"><b>{displaySof(x)}</b><div className="mt-1 break-words text-xs leading-5 text-slate-500">{x.project_name || 'No reference project'}</div></td>
        <td className="px-3 py-3"><span className="inline-block rounded-full bg-slate-100 px-2 py-1 text-xs">{x.project_status || '—'}</span></td>
        <td className="px-3 py-3 whitespace-nowrap">{money(x.revenue)}</td>
        <td className="px-3 py-3"><CostCell row={x} /></td>
        <td className="px-3 py-3 whitespace-nowrap">{money(x.gross_profit)}</td>
        <td className="px-3 py-3"><div className="whitespace-nowrap">{pct(x.margin_pct)}</div><div className="mt-1 text-xs text-slate-500">{x.budget_variance == null ? 'Budget —' : `Var ${money(x.budget_variance)}`}</div></td>
        <td className="px-3 py-3 break-words text-xs leading-5 text-slate-600">{x.remark}</td>
      </tr>} />
      <Pager page={page} total={filtered.length} setPage={setPage} />
    </Card>
  </>
}

function ReferenceData() {
  const [allRows, setAllRows] = useState([])
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [err, setErr] = useState('')
  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const { data, error } = await supabase.from('income_reference_projects').select('*').limit(5000)
        if (error) throw error
        if (!active) return
        setAllRows([...(data || [])].sort(compareSof))
        setErr('')
      } catch (loadError) {
        if (active) setErr(loadError?.message || 'Unable to load Reference Data.')
      }
    }
    load()
    return () => { active = false }
  }, [])
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return allRows
    return allRows.filter(x => `${x.sof_number || ''} ${x.project_name || ''} ${x.project_status || ''} ${cleanRemark(x.remarks)}`.toLowerCase().includes(q))
  }, [allRows, search])
  useEffect(() => setPage(0), [search])
  const rows = filtered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)
  return <>
    <Header title="Reference Data" sub="Project/SOF master data sorted numerically by SOF. Search by SOF, project, status, or remark." actions={<SearchInput value={search} onChange={setSearch} placeholder="Search SOF or project…" />} />
    <ErrorBox v={err} />
    <Card>
      <Table minWidth={720} heads={['SOF','Project','Status','Contract','Budget','Remarks']} rows={rows} row={x => <tr key={x.id}>
        <td className="px-3 py-3 font-medium">{x.sof_number || '—'}</td>
        <td className="px-3 py-3 break-words">{x.project_name || 'Continuation row'}</td>
        <td className="px-3 py-3">{x.project_status || '—'}</td>
        <td className="px-3 py-3 whitespace-nowrap">{money(x.final_contract_value || x.contract_value)}</td>
        <td className="px-3 py-3"><div className="whitespace-nowrap font-medium">{money(x.total_cost_budget)}</div><div className="mt-1 text-[11px] leading-4 text-slate-500">M {money(x.materials_budget)} · L {money(x.labor_budget)} · O {money(x.overhead_budget)}</div></td>
        <td className="px-3 py-3 break-words text-xs leading-5 text-slate-600">{cleanRemark(x.remarks) || '—'}</td>
      </tr>} />
      <Pager page={page} total={filtered.length} setPage={setPage} />
    </Card>
  </>
}

function PagedTable({ kind }) {
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [err, setErr] = useState('')
  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        let q
        if (kind === 'transactions') q = supabase.from('income_transactions_ready').select('*', { count: 'exact' }).order('transaction_date', { ascending: false })
        if (kind === 'worksheets') q = supabase.from('income_qb_uploads').select('*', { count: 'exact' }).order('report_date', { ascending: false })
        if (!q) throw new Error('Unknown table view.')
        const { data, count, error } = await q.range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)
        if (error) throw error
        if (!active) return
        setRows(data || [])
        setTotal(count || 0)
        setErr('')
      } catch (loadError) {
        if (active) setErr(loadError?.message || 'Unable to load the selected records.')
      }
    }
    load()
    return () => { active = false }
  }, [kind, page])
  let title, sub, heads, row, minWidth = 650
  if (kind === 'transactions') {
    title = 'Transactions'
    sub = 'All QuickBooks transactions, 10 rows per page.'
    heads = ['Date','SOF','Type / Name','Account','Category','Debit','Credit']
    minWidth = 860
    row = x => <tr key={x.id}><td className="px-3 py-3 whitespace-nowrap">{shortDate(x.transaction_date)}</td><td className="px-3 py-3 font-medium">{displaySof(x)}</td><td className="px-3 py-3 break-words"><div>{x.type || '—'}</div><div className="text-xs text-slate-500">{x.name || '—'}</div></td><td className="px-3 py-3 break-words">{x.account || '—'}</td><td className="px-3 py-3">{x.category}</td><td className="px-3 py-3 whitespace-nowrap text-right tabular-nums">{money(x.debit)}</td><td className="px-3 py-3 whitespace-nowrap text-right tabular-nums">{money(x.credit)}</td></tr>
  } else {
    title = 'QB Worksheets'
    sub = 'Date-based imported QB batches. Re-uploading the same date replaces the batch.'
    heads = ['Worksheet','Report Date','File','Coverage','Transactions','Status']
    minWidth = 620
    row = x => <tr key={x.id}><td className="px-3 py-3 font-medium">{x.sheet_name}</td><td className="px-3 py-3 whitespace-nowrap">{shortDate(x.report_date)}</td><td className="px-3 py-3 break-words">{x.file_name}</td><td className="px-3 py-3 whitespace-nowrap">{shortDate(x.detected_min_date)} – {shortDate(x.detected_max_date)}</td><td className="px-3 py-3">{number(x.transaction_count)}</td><td className="px-3 py-3">{x.status}</td></tr>
  }
  return <>
    <Header title={title} sub={sub} actions={kind === 'worksheets' ? <Button onClick={() => go('upload')}>New upload</Button> : null} />
    <ErrorBox v={err} />
    <Card><Table compact={kind === 'transactions'} minWidth={minWidth} heads={heads} rows={rows} row={row} /><Pager page={page} total={total} setPage={setPage} /></Card>
  </>
}


function SofCostMonitoring() {
  const [company, setCompany] = useState('Greenlight Power Inc.')
  const [summaries, setSummaries] = useState([])
  const [references, setReferences] = useState([])
  const [saved, setSaved] = useState({})
  const [drafts, setDrafts] = useState({})
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [message, setMessage] = useState('')

  const load = async (isCurrent = () => true) => {
    if (!supabase) {
      if (isCurrent()) { setErr('Supabase environment variables are missing.'); setLoading(false) }
      return
    }
    if (isCurrent()) { setLoading(true); setErr(''); setMessage('') }
    try {
      const [summaryResult, referenceResult, estimateResult] = await Promise.all([
        supabase.rpc('income_sof_summary_by_company', { p_company: company }),
        supabase.from('income_reference_projects').select('id,sof_number,sof_key,sof_base,project_name,actual_pct').limit(5000),
        supabase.from('income_sof_cost_estimates').select('sof_base,progress_pct,estimated_materials,estimated_labor,estimated_overhead').eq('company', company).limit(5000),
      ])
      const queryError = summaryResult.error || referenceResult.error || estimateResult.error
      if (queryError) throw queryError
      if (!isCurrent()) return
      setSummaries(summaryResult.data || [])
      setReferences(referenceResult.data || [])
      const next = {}
      for (const row of estimateResult.data || []) next[String(row.sof_base)] = {
        progress_pct: Number(row.progress_pct || 0),
        estimated_materials: Number(row.estimated_materials || 0),
        estimated_labor: Number(row.estimated_labor || 0),
        estimated_overhead: Number(row.estimated_overhead || 0),
      }
      setSaved(next)
      setDrafts(next)
    } catch (loadError) {
      if (isCurrent()) setErr(loadError?.message || 'Unable to load SOF cost monitoring data.')
    } finally {
      if (isCurrent()) setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    load(() => active)
    return () => { active = false }
  }, [company])

  const bases = useMemo(() => {
    const values = new Set()
    for (const row of summaries) {
      const raw = row.sof_base ?? row.sof_key ?? row.sof_label ?? ''
      const match = String(raw).match(/\d+/)
      if (match) values.add(String(Number(match[0])))
    }
    for (const row of references) {
      const raw = row.sof_base ?? row.sof_key ?? row.sof_number ?? ''
      const match = String(raw).match(/\d+/)
      if (match) values.add(String(Number(match[0])))
    }
    return [...values].sort((a,b) => Number(a)-Number(b))
  }, [summaries, references])

  const rows = useMemo(() => bases.map(base => {
    const summaryRows = summaries.filter(row => {
      const raw = row.sof_base ?? row.sof_key ?? row.sof_label ?? ''
      const match = String(raw).match(/\d+/)
      return match && String(Number(match[0])) === base
    })
    const actual = summaryRows.reduce((acc, row) => ({
      income: acc.income + Number(row.revenue || 0),
      materials: acc.materials + Number(row.materials || 0),
      labor: acc.labor + Number(row.labor || 0),
      overhead: acc.overhead + Number(row.overhead || 0),
      other: acc.other + Number(row.other_cost || 0),
      total: acc.total + Number(row.materials || 0) + Number(row.labor || 0) + Number(row.overhead || 0) + Number(row.other_cost || 0),
    }), { income:0, materials:0, labor:0, overhead:0, other:0, total:0 })
    const ref = references.find(row => {
      const raw = row.sof_base ?? row.sof_key ?? row.sof_number ?? ''
      const match = String(raw).match(/\d+/)
      return match && String(Number(match[0])) === base
    })
    const draft = drafts[base] || { progress_pct:0, estimated_materials:0, estimated_labor:0, estimated_overhead:0 }
    const estimated = Number(draft.estimated_materials || 0) + Number(draft.estimated_labor || 0) + Number(draft.estimated_overhead || 0)
    return { base, sof: 'SOF ' + base, project: ref?.project_name || summaryRows[0]?.project_name || '—', ...actual, ...draft, estimated, variance: estimated - actual.total }
  }), [bases, summaries, references, drafts])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter(row => !q || row.sof.toLowerCase().includes(q) || String(row.base).includes(q) || row.project.toLowerCase().includes(q))
  }, [rows, search])

  const setField = (base, field, value) => {
    if (busy) return
    setErr('')
    setMessage('')
    setDrafts(current => ({ ...current, [base]: { ...(current[base] || { progress_pct:0, estimated_materials:0, estimated_labor:0, estimated_overhead:0 }), [field]: value } }))
  }
  const dirty = Object.keys(drafts).some(base => JSON.stringify(drafts[base]) !== JSON.stringify(saved[base] || { progress_pct:0, estimated_materials:0, estimated_labor:0, estimated_overhead:0 }))
  const save = async () => {
    if (busy) return
    const changed = bases.filter(base => JSON.stringify(drafts[base] || {}) !== JSON.stringify(saved[base] || {}))
    if (!changed.length) return
    let payload
    try {
      payload = changed.map(base => {
        const row = drafts[base] || {}
        const values = [row.progress_pct, row.estimated_materials, row.estimated_labor, row.estimated_overhead].map(value => Number(value || 0))
        if (!values.every(Number.isFinite) || values.slice(1).some(value => value < 0)) {
          throw new Error(`Enter valid non-negative estimates for SOF ${base}.`)
        }
        return { company, sof_base:base, progress_pct:Math.min(100,Math.max(0,values[0])), estimated_materials:values[1], estimated_labor:values[2], estimated_overhead:values[3] }
      })
    } catch (validationError) {
      setErr(validationError?.message || 'Check estimate values before saving.')
      return
    }
    setBusy(true); setErr(''); setMessage('')
    try {
      const { data, error } = await supabase.from('income_sof_cost_estimates')
        .upsert(payload, { onConflict:'company,sof_base' })
        .select('sof_base')
      if (error) throw error
      if ((data || []).length !== payload.length) {
        throw new Error(`Only ${(data || []).length} of ${payload.length} SOF estimates were confirmed as saved.`)
      }
      const next = Object.fromEntries(payload.map(row => [row.sof_base, {
        progress_pct:row.progress_pct,
        estimated_materials:row.estimated_materials,
        estimated_labor:row.estimated_labor,
        estimated_overhead:row.estimated_overhead,
      }]))
      setSaved(current => ({ ...current, ...next }))
      setDrafts(current => ({ ...current, ...next }))
      setMessage(payload.length + ' SOF estimate(s) saved successfully.')
    } catch (saveError) {
      setErr(saveError?.message || 'Unable to save SOF estimates. Your unsaved entries have been kept on screen.')
    } finally {
      setBusy(false)
    }
  }

  const totals = filtered.reduce((acc,row) => ({ income:acc.income+row.income, estimated:acc.estimated+row.estimated, actual:acc.actual+row.total, variance:acc.variance+row.variance }), {income:0,estimated:0,actual:0,variance:0})
  const inputClass = "w-32 rounded-md border border-slate-300 bg-white px-2.5 py-2 text-right text-sm tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
  const currencyInput = (row, field) => <input aria-label={row.sof + ' ' + field} type="number" min="0" step="0.01" disabled={busy} value={row[field] ?? 0} onChange={e => setField(row.base,field,e.target.value)} className={inputClass} />
  return <>
    <Header title="SOF Cost Monitoring" sub="Editable estimated costs per SOF, matched with QuickBooks income and actual project expenses." actions={<><label className="block"><span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Company</span><select value={company} disabled={busy} onChange={e => setCompany(e.target.value)} className="min-w-[190px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option>Greenlight Power Inc.</option><option>Gemcor (Greenmetal Electric)</option></select></label><SearchInput value={search} onChange={setSearch} placeholder="Search SOF or project…" /><Button secondary disabled={loading || busy} onClick={load}>Refresh</Button><Button disabled={!dirty || busy} onClick={save}>{busy ? 'Saving…' : 'Save estimates'}</Button></>} />
    <ErrorBox v={err} />
    {message && <div className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{message}</div>}
    <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Stat label="QB Income" value={money(totals.income)} tone="emerald" />
      <Stat label="Total Estimated Cost" value={money(totals.estimated)} tone="indigo" />
      <Stat label="Total Actual Cost" value={money(totals.actual)} tone="amber" />
      <Stat label="Cost Variance" value={money(totals.variance)} tone={totals.variance < 0 ? 'rose' : 'emerald'} />
    </div>
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3"><div><h2 className="font-semibold text-slate-800">SOF estimated vs actual expenses</h2><p className="mt-1 text-xs text-slate-500">Estimated columns are editable. QB actuals and income refresh from imported transactions. Variance = estimated cost less actual cost.</p></div><span className="text-xs text-slate-500">{number(filtered.length)} SOFs</span></div>
      {loading ? <div className="p-8 text-center text-sm text-slate-500">Loading SOF cost data…</div> : <Table minWidth={1900} heads={['SOF #','Project Progress (%)','INCOME','Est. Materials','Est. Labor','Est. Overhead','Total Estimated Cost','Actual Materials','Actual Labor','Actual Overhead','Actual Other','Total Actual Cost','Cost Variance']} rows={filtered} row={row => <tr key={row.base}>
        <td className="px-3 py-3 font-semibold whitespace-nowrap">{row.sof}</td>
        <td className="px-3 py-3"><div className="flex items-center gap-1"><input aria-label={row.sof + ' project progress'} type="number" min="0" max="100" step="1" disabled={busy} value={row.progress_pct ?? 0} onChange={e => setField(row.base,'progress_pct',e.target.value)} className="w-20 rounded-md border border-slate-300 px-2 py-2 text-right text-sm" /><span className="text-xs text-slate-500">%</span></div></td>
        <td className="px-3 py-3 whitespace-nowrap font-medium">{money(row.income)}</td>
        <td className="px-3 py-3">{currencyInput(row,'estimated_materials')}</td>
        <td className="px-3 py-3">{currencyInput(row,'estimated_labor')}</td>
        <td className="px-3 py-3">{currencyInput(row,'estimated_overhead')}</td>
        <td className="px-3 py-3 whitespace-nowrap font-semibold">{money(row.estimated)}</td>
        <td className="px-3 py-3 whitespace-nowrap">{money(row.materials)}</td>
        <td className="px-3 py-3 whitespace-nowrap">{money(row.labor)}</td>
        <td className="px-3 py-3 whitespace-nowrap">{money(row.overhead)}</td>
        <td className="px-3 py-3 whitespace-nowrap">{money(row.other)}</td>
        <td className="px-3 py-3 whitespace-nowrap font-semibold" title="Sum of QuickBooks Materials, Labor, Overhead, and Other">{money(row.total)}</td>
        <td className={`px-3 py-3 whitespace-nowrap font-semibold ${row.variance < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{money(row.variance)}</td>
      </tr>} />}
      {!loading && !filtered.length && <div className="p-8 text-center text-sm text-slate-500">No SOFs found. Import a QuickBooks export or sync project references first.</div>}
      <div className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">Actual cost total includes QB Other / unmapped expenses where present. Income is the QB Revenue amount for each SOF. Changes are saved separately from Reference Data.</div>
    </Card>
  </>
}

function Missing() { return <div className="p-8">Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.</div> }
export default function App() {
  const [page, setPage] = useState(pageNow())
  useEffect(() => { const f = () => setPage(pageNow()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  if (!supabase) return <Missing />
  const pages = { dashboard: <Dashboard />, upload: <Upload />, monthly: <Monthly />, sof: <SofAnalysis />, 'cost-monitoring': <SofCostMonitoring />, transactions: <PagedTable kind="transactions" />, reference: <ReferenceData />, worksheets: <PagedTable kind="worksheets" /> }
  return <Shell>{pages[page]}</Shell>
}
