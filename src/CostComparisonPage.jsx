import { Card, CompanyField, DataTable, EmptyState, ErrorState, KpiCard, PageHeader, Select, Skeleton } from './ui/components.jsx'
import React, { useEffect, useMemo, useState } from 'react'
import { money, supabase } from './lib.js'

const num = v => Number(v || 0)
const clamp = v => Math.min(1, Math.max(0, num(v)))
const clean = v => String(v ?? '').replace(/\s+/g, ' ').trim()

const baseOf = row => {
  const raw = row?.sof_base ?? row?.sof_number ?? row?.sof_key ?? row?.sof_label ?? ''
  const match = String(raw).match(/\d+/)
  return match ? Number(match[0]) : null
}

const refBases = row => {
  const raw = String(row?.sof_number || '').replace(/^SOF\s*/i, '').trim()
  if (/^\d+(?:\s*(?:,|&)\s*\d+)+$/.test(raw)) return [...new Set(raw.match(/\d+/g).map(Number))]
  const range = raw.match(/^(\d+)\s*-\s*(\d+)$/)
  if (range && Number(range[2]) === Number(range[1]) + 1) return [Number(range[1]), Number(range[2])]
  const base = baseOf(row)
  return base == null ? [] : [base]
}

const rowBudgetTotal = row => {
  const explicit = num(row?.total_cost_budget)
  if (explicit) return explicit
  return num(row?.materials_budget) + num(row?.labor_budget) + num(row?.overhead_budget)
}
const hasBomBudget = row => Math.abs(rowBudgetTotal(row)) > 0.005

function projectNameForBase(base, references) {
  const names = [...new Set(
    references
      .filter(row => refBases(row).includes(Number(base)))
      .map(row => clean(row.project_name))
      .filter(Boolean),
  )]
  return names[0] || 'Project name not available'
}

function Shell({ children }) {
  return <div className="app-page"><main className="app-page-main">{children}</main></div>
}

function summarize(selection, summaries, references) {
  const all = selection === 'all'
  const selectedBase = all ? null : Number(selection)
  const refs = references.filter(r => all || refBases(r).includes(selectedBase))
  const tx = summaries.filter(s => all || baseOf(s) === selectedBase)
  const uniqueRefs = [...new Map(refs.map(r => [r.source_row ?? r.id, r])).values()]
  const budgetRefs = uniqueRefs.filter(hasBomBudget)
  const budget = { materials:0, labor:0, overhead:0, total:0 }
  const progressBudget = { materials:0, labor:0, overhead:0, total:0 }

  for (const r of budgetRefs) {
    const p = clamp(r.actual_pct)
    const materials = num(r.materials_budget)
    const labor = num(r.labor_budget)
    const overhead = num(r.overhead_budget)
    const total = rowBudgetTotal(r)
    budget.materials += materials
    budget.labor += labor
    budget.overhead += overhead
    budget.total += total
    progressBudget.materials += materials * p
    progressBudget.labor += labor * p
    progressBudget.overhead += overhead * p
    progressBudget.total += total * p
  }

  const actual = tx.reduce((a,s) => ({
    revenue:a.revenue + num(s.revenue),
    materials:a.materials + num(s.materials),
    labor:a.labor + num(s.labor),
    overhead:a.overhead + num(s.overhead),
    other:a.other + num(s.other_cost),
    total:a.total + num(s.total_cost),
  }), { revenue:0,materials:0,labor:0,overhead:0,other:0,total:0 })

  const referenceRows = uniqueRefs.length
  const budgetRows = budgetRefs.length
  const hasBom = budgetRows > 0
  const coverageComplete = hasBom && budgetRows === referenceRows
  const varianceAvailable = hasBom && (!all || coverageComplete)
  const progress = hasBom && budget.total ? progressBudget.total / budget.total : null
  const project = all ? 'Portfolio summary' : projectNameForBase(selectedBase, references)
  const grossProfit = actual.revenue - actual.total
  const grossMargin = actual.revenue ? grossProfit / actual.revenue : null
  return { all, selectedBase, project, budget, progressBudget, actual, grossProfit, grossMargin, progress, referenceRows, budgetRows, hasBom, coverageComplete, varianceAvailable }
}

function comparisonRows(summary) {
  const specs = [
    ['Materials', 'materials'],
    ['Labor', 'labor'],
    ['Overhead', 'overhead'],
  ]
  const rows = specs.map(([label,key]) => {
    const budget = summary.hasBom ? summary.budget[key] : null
    const progressBudget = summary.hasBom ? summary.progressBudget[key] : null
    const actual = summary.actual[key]
    const variance = summary.varianceAvailable ? progressBudget - actual : null
    let analysis
    if (!summary.hasBom) analysis = 'No BOM cost budget is encoded in Reference Data for this SOF. Actual QuickBooks cost is shown only.'
    else if (summary.all && !summary.coverageComplete) analysis = 'Partial portfolio BOM only. Variance is withheld because many Reference Data rows do not contain a cost budget.'
    else if (actual <= 0.005) analysis = 'No QuickBooks cost posted against this category.'
    else if (variance < 0) analysis = `${money(Math.abs(variance))} over the budget allowed by current project progress.`
    else analysis = `${money(variance)} remains below the budget allowed by current project progress.`
    return { label,budget,progressBudget,actual,variance,analysis }
  })

  if (Math.abs(summary.actual.other) > 0.005) rows.push({
    label:'Other / Unmapped',
    budget:null,
    progressBudget:null,
    actual:summary.actual.other,
    variance:null,
    analysis:'This QuickBooks cost has no matching BOM category. Review account classification and SOF allocation.',
  })

  const totalVariance = summary.varianceAvailable ? summary.progressBudget.total - summary.actual.total : null
  let totalAnalysis
  if (!summary.hasBom) totalAnalysis = 'BOM cost budget is not encoded in Reference Data, so total budget and variance are unavailable.'
  else if (summary.all && !summary.coverageComplete) totalAnalysis = `Portfolio BOM coverage is incomplete (${summary.budgetRows} of ${summary.referenceRows} Reference Data rows). Actual cost is complete, but portfolio variance is intentionally not calculated.`
  else if (totalVariance < 0) totalAnalysis = `Total actual cost exceeds the progress-based budget by ${money(Math.abs(totalVariance))}.`
  else totalAnalysis = `Total actual cost is ${money(totalVariance)} below the progress-based budget.`
  rows.push({ label:'Total', budget:summary.hasBom ? summary.budget.total : null, progressBudget:summary.hasBom ? summary.progressBudget.total : null, actual:summary.actual.total, variance:totalVariance, analysis:totalAnalysis })
  return rows
}

function displayMoney(value, missingText = '—') {
  return value == null ? missingText : money(value)
}

function Stat({ label, note, value, danger=false, tone='green', missingText='—' }) {
  const toneClass = danger ? 'border-rose-200 bg-rose-50' : tone === 'blue' ? 'border-blue-200 bg-blue-50' : 'border-emerald-200 bg-emerald-50'
  return <KpiCard className={toneClass} label={label} note={note} tone={danger ? 'red' : tone}
    value={value == null ? missingText : money(value)} />

}

export default function CostComparisonPage() {
  const [company,setCompany] = useState('Greenlight Power Inc.')
  const [summaries,setSummaries] = useState([])
  const [references,setReferences] = useState([])
  const [selection,setSelection] = useState('all')
  const [error,setError] = useState('')
  const [breakdownCategory,setBreakdownCategory] = useState('Labor')
  const [breakdownRows,setBreakdownRows] = useState([])
  const [breakdownLoading,setBreakdownLoading] = useState(true)
  const [breakdownError,setBreakdownError] = useState('')

  useEffect(() => {
    let active = true
    setSelection('all')
    setSummaries([])
    setError('')
    Promise.all([
      supabase.rpc('income_sof_summary_by_company', { p_company: company }),
      supabase.from('income_reference_projects').select('*').limit(2000),
    ]).then(([a,b]) => {
      if (!active) return
      if (a.error || b.error) setError(a.error?.message || b.error?.message)
      else { setSummaries(a.data || []); setReferences(b.data || []); setError('') }
    }).catch(loadError => { if (active) setError(loadError?.message || 'Unable to load company profitability data.') })
    return () => { active = false }
  }, [company])

  // Source of truth: server-side sum of ready QB entries. Never fetch an
  // arbitrary 1,000-row subset or double-count repeated dated uploads.
  useEffect(() => {
    let cancelled = false
    setBreakdownLoading(true)
    setBreakdownError('')
    setBreakdownRows([])
    supabase.rpc('income_cost_account_breakdown_by_company', {
      p_company: company,
      p_sof_base: selection === 'all' ? null : String(selection),
    }).then(({ data, error: loadError }) => {
      if (cancelled) return
      if (loadError) setBreakdownError(loadError.message)
      else setBreakdownRows(data || [])
      setBreakdownLoading(false)
    }).catch(loadError => {
      if (cancelled) return
      setBreakdownError(loadError?.message || 'Unable to load account breakdown.')
      setBreakdownLoading(false)
    })
    return () => { cancelled = true }
  }, [selection, company])

  const options = useMemo(() => {
    const bases = [...new Set([...summaries.map(baseOf), ...references.flatMap(refBases)].filter(x => x != null))].sort((a,b) => a-b)
    return bases.map(base => {
      const refs = references.filter(row => refBases(row).includes(base))
      return { base, project: projectNameForBase(base, references), hasBom: refs.some(hasBomBudget) }
    })
  }, [summaries,references])

  const summary = useMemo(() => summarize(selection,summaries,references), [selection,summaries,references])
  const rows = useMemo(() => comparisonRows(summary), [summary])
  const total = rows[rows.length - 1]
  const accountRows = useMemo(() => (
    breakdownRows.filter(row => row.category === breakdownCategory)
      .sort((a,b) => Math.abs(num(b.net_cost)) - Math.abs(num(a.net_cost)))
  ), [breakdownRows,breakdownCategory])
  const accountTotal = accountRows.reduce((sum,row) => sum + num(row.net_cost),0)
  const expectedCategoryActual = summary.actual[breakdownCategory.toLowerCase()]
  const hasBreakdownMismatch = !breakdownLoading && !breakdownError &&
    Math.abs(accountTotal - expectedCategoryActual) > .015
  const selectedLabel = summary.all ? 'All SOFs' : `SOF ${summary.selectedBase}`
  const coverageMessage = summary.all
    ? `BOM coverage: ${summary.budgetRows} of ${summary.referenceRows} Reference Data rows currently have a cost budget.${summary.coverageComplete ? '' : ' Portfolio variance is intentionally unavailable until BOM coverage is complete.'}`
    : !summary.hasBom
      ? 'No BOM cost budget is encoded in Reference Data for this SOF. Actual QuickBooks costs are shown; budget and variance fields are unavailable.'
      : summary.budgetRows < summary.referenceRows
        ? `This SOF has BOM data on ${summary.budgetRows} of ${summary.referenceRows} matching Reference Data rows. The comparison uses the available encoded budget.`
        : ''

  return <Shell>
    <div className="costcompare-page min-w-0">
      <PageHeader eyebrow="REPORTS" title="Project cost analysis"
      sub="Project budgets, recorded costs, and gross profit from QuickBooks."
      actions={<>
        <CompanyField><Select value={company} onChange={e => setCompany(e.target.value)} className="w-full"><option value="Greenlight Power Inc.">Greenlight Power Inc.</option><option value="Gemcor (Greenmetal Electric)">Gemcor (Greenmetal Electric)</option></Select></CompanyField>
        <label className="block w-full min-w-0">
          <span className="ew-field-label">SOF scope</span>
          <Select value={selection} onChange={e => setSelection(e.target.value)} className="w-full">
            <option value="all">All SOFs — Portfolio Summary</option>
            {options.map(item => <option key={item.base} value={item.base}>SOF {item.base} — {item.project}{item.hasBom ? '' : ' — No BOM budget'}</option>)}
          </Select>
        </label>
      </>} />

      {error && <ErrorState className="mb-4">{error}</ErrorState>}
      {coverageMessage && <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900"><b>Data coverage:</b> {coverageMessage}</div>}

      <Card as="section" className="cost-comparison-section">
        <div className="cost-comparison-title">
          <div className="min-w-0"><h3>{summary.all ? 'Portfolio Summary' : summary.project}</h3><p className="costcompare-project-name">{selectedLabel} · budget, actual cost, and gross profit</p></div>
          <div className="cost-comparison-brand"><strong>GREENLIGHT POWER</strong></div>
        </div>

        <div className="cost-stat-grid">
          <Card className="costcompare-progress-stat border-emerald-200 bg-emerald-50 text-center">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-slate-700">Project Progress</div>
            <div className="costcompare-progress-ring" style={{ '--progress': `${summary.progress == null ? 0 : summary.progress * 100}%` }}><span>{summary.progress == null ? '—' : `${(summary.progress * 100).toFixed(1)}%`}</span></div>
            {!summary.hasBom && <div className="text-[10px] text-slate-500">No BOM budget</div>}
          </Card>
          <Stat label="Planned Cost" note="BOM budget based on progress" value={summary.hasBom ? summary.progressBudget.total : null} tone="blue" />
          <Stat label="Actual Cost to Date" note="QuickBooks recorded cost" value={summary.actual.total} />
          <Stat label="Cost Variance" note="Progress-based budget minus actual" value={total.variance} danger={total.variance != null && total.variance < 0} tone="blue" missingText="Unavailable" />
          <Stat label="Gross Profit / (Loss)" note={summary.grossMargin == null ? 'No recorded revenue' : `${(summary.grossMargin * 100).toFixed(1)}% gross margin`} value={summary.actual.revenue ? summary.grossProfit : null} danger={summary.grossProfit < 0} missingText="Unavailable" />
        </div>

        <DataTable label="Project cost analysis" numeric="2 3 4 5" className="cost-table costcompare-table">
            <thead><tr><th>Account</th><th>BOM</th><th>BOM Based on Progress</th><th>Actual</th><th>Variance vs. On Progress</th><th>Analysis</th></tr></thead>
            <tbody>{rows.map(r => <tr key={r.label} className={r.label === 'Total' ? 'cost-total-row' : ''}>
              <td>{r.label}</td>
              <td><span className="costcompare-money">{displayMoney(r.budget, r.label === 'Other / Unmapped' ? 'No BOM category' : '—')}</span></td>
              <td><span className="costcompare-money">{displayMoney(r.progressBudget)}</span></td>
              <td><span className="costcompare-money">{money(r.actual)}</span></td>
              <td className={r.variance == null ? '' : r.variance < 0 ? 'cost-negative' : 'cost-positive'}><span className="costcompare-money">{displayMoney(r.variance)}</span></td>
              <td>{r.analysis}</td>
            </tr>)}</tbody>
          </DataTable>
      </Card>

      <Card as="details" className="mt-4 overflow-hidden">
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-4 py-4 font-semibold text-slate-800 hover:bg-slate-50">
          <span className="flex items-center gap-2"><span aria-hidden="true" className="text-blue-600">▾</span> View Account Breakdown</span>
        </summary>
        <div className="border-t border-slate-200 px-4 pb-4 pt-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <label className="block min-w-0 sm:w-72">
              <span className="mb-1 block text-xs font-semibold text-slate-600">Choose cost category</span>
              <Select value={breakdownCategory} onChange={e => setBreakdownCategory(e.target.value)} className="w-full">
                <option value="Labor">Labor</option>
                <option value="Overhead">Overhead</option>
                <option value="Materials">Materials</option>
                <option value="Other">Other / Unmapped</option>
              </Select>
            </label>
            <div className="text-left sm:text-right">
              <div className="text-lg font-bold tabular-nums text-slate-900">{breakdownLoading ? 'Loading…' : breakdownError ? 'Unavailable' : money(accountTotal)}</div>
            </div>
          </div>

          {breakdownError && <ErrorState>{breakdownError}</ErrorState>}
          {hasBreakdownMismatch && <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800" role="alert">Account breakdown does not reconcile to the Cost Comparison summary. Please review this category before relying on the figures.</div>}
          {breakdownLoading ? <Skeleton>Loading the exact QuickBooks account totals…</Skeleton> :
            !breakdownError && (accountRows.length === 0
              ? <EmptyState>No {breakdownCategory} transactions for this selection.</EmptyState>
              : <div className="mt-4 overflow-hidden rounded-lg border border-slate-200">
                  <DataTable label="QuickBooks account breakdown" numeric="2 3 4 5" className="min-w-[700px]">
                    <thead><tr>
                      <th>QuickBooks Account</th><th>Entries</th><th>Debit</th><th>Credit</th><th>Net Actual Cost</th>
                    </tr></thead>
                    <tbody>{accountRows.map((item,index) => <tr key={`${item.account}-${index}`}>
                      <td className="font-semibold">{item.account}</td>
                      <td>{num(item.transaction_count).toLocaleString('en-PH')}</td>
                      <td>{money(item.debit)}</td>
                      <td>{money(item.credit)}</td>
                      <td className="font-bold">{money(item.net_cost)}</td>
                    </tr>)}</tbody>
                    <tfoot><tr>
                      <th scope="row" colSpan={4}>{breakdownCategory} Total</th>
                      <td className="text-right">{money(accountTotal)}</td>
                    </tr></tfoot>
                  </DataTable>
                </div>)
          }
        </div>
      </Card>

    </div>
  </Shell>
}
