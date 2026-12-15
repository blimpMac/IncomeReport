import React, { useEffect, useState } from 'react'
import { money, number, pct, shortDate, supabase } from './lib.js'
import './project-sof-report.css'

const clean = value => String(value ?? '').trim()
const num = value => Number(value || 0)
const sum = (rows, field) => rows.reduce((total, row) => total + num(row[field]), 0)
const round = value => Math.round(value * 100) / 100
const moneyCell = value => value == null ? '—' : money(value)
const rate = (value, denominator) => value == null || !denominator ? null : value / denominator * 100
const change = (estimate, actual) => estimate == null || actual == null ? null : round(estimate - actual)
const dateOnly = value => value ? shortDate(String(value).slice(0, 10)) : '—'
const sharedRef = row => /^(?:SOF\s*)?\d+\s*(?:,|&|\/|\band\b)\s*\d+/i.test(clean(row.sof_number)) || /^\d+\s*-\s*\d+$/.test(clean(row.sof_number))
const contractOf = row => num(row.final_contract_value) > 0 ? num(row.final_contract_value) : num(row.contract_value)
const bomOf = row => num(row.materials_budget) + num(row.labor_budget) + num(row.overhead_budget) + num(row.tpc_budget)
const costOf = row => num(row.total_cost_budget) || bomOf(row)
const otherIncomeAccount = row => row.category === 'Other' && /^other income(?:\s*\/\s*loss)?$/i.test(clean(row.account))
const missing = 'Not separately available in the current records.'

function uniqueReferences(rows) {
  const seen = new Set()
  return rows.filter(row => {
    const key = [clean(row.sof_number).toUpperCase(), clean(row.project_name), contractOf(row), costOf(row), clean(row.project_status)].join('|')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function makeSofProgressReport(base, references, summaries, accountRows) {
  const refs = uniqueReferences(references)
  const exclusive = refs.filter(row => !sharedRef(row))
  const primary = exclusive.find(row => clean(row.sof_number).replace(/^SOF\s*/i, '') === base) || exclusive[0] || refs[0] || {}
  const hasActual = summaries.length > 0
  const contract = exclusive.length && exclusive.every(row => contractOf(row) > 0) ? round(exclusive.reduce((total, row) => total + contractOf(row), 0)) : null
  const estimate = exclusive.length && exclusive.every(row => costOf(row) > 0) ? round(exclusive.reduce((total, row) => total + costOf(row), 0)) : null
  const progress = primary.actual_pct == null ? null : Math.max(0, Math.min(1, num(primary.actual_pct)))
  const revenue = hasActual ? round(sum(summaries, 'revenue')) : null
  const reportedCost = hasActual ? round(sum(summaries, 'total_cost')) : null
  // Only separate explicitly named other-income accounts when the account totals
  // reconcile to the same company/SOF ledger. Never treat a missing mapping as zero.
  const accountReconciles = hasActual && accountRows != null && Math.abs(sum(accountRows, 'net_cost') - reportedCost) < 0.02
  const otherIncomeRows = accountReconciles ? accountRows.filter(otherIncomeAccount) : []
  const otherIncome = otherIncomeRows.length ? round(-sum(otherIncomeRows, 'net_cost')) : null
  const actualCost = reportedCost == null ? null : round(reportedCost + (otherIncome ?? 0))
  const grossProfit = revenue == null || actualCost == null ? null : round(revenue - actualCost)
  const netIncome = grossProfit == null || otherIncome == null ? null : round(grossProfit + otherIncome)
  const plannedGp = contract == null || estimate == null ? null : round(contract - estimate)
  const progressAmount = value => value == null || progress == null ? null : round(value * progress)
  const expectedRevenue = progressAmount(contract)
  const expectedCost = progressAmount(estimate)
  const expectedGp = progressAmount(plannedGp)
  const financial = [
    { label: 'Total contract price', estimate: contract, expected: expectedRevenue, actual: revenue },
    { label: 'Total cost', estimate, expected: expectedCost, actual: actualCost },
    { label: 'Gross profit', estimate: plannedGp, expected: expectedGp, actual: grossProfit },
    { label: 'Other income', estimate: null, expected: null, actual: otherIncome },
    { label: 'Net income', estimate: null, expected: null, actual: netIncome },
  ].map((row, index) => {
    const variance = change(row.expected, row.actual)
    const direction = index === 1 ? 'cost' : index === 0 ? 'billing' : 'profit'
    let remarks = missing
    if (variance != null) {
      if (index === 0) remarks = variance > 0 ? 'Recorded revenue is below the progress estimate. Verify outstanding billing and retention.' : variance < 0 ? 'Recorded revenue exceeds the progress estimate.' : 'Recorded revenue matches the progress estimate.'
      if (index === 1) remarks = variance < 0 ? 'Actual cost exceeds the progress-based estimate.' : variance > 0 ? 'Actual cost is below the progress-based estimate.' : 'Actual cost matches the progress estimate.'
      if (index === 2) remarks = variance > 0 ? 'Actual gross profit is below the progress estimate.' : variance < 0 ? 'Actual gross profit exceeds the progress estimate.' : 'Actual gross profit matches the progress estimate.'
    }
    if (index === 3 && otherIncome != null) remarks = 'Explicitly mapped Other Income account; separated from the ledger cost total.'
    if (index === 4 && netIncome != null) remarks = 'Gross profit plus separately identified other income.'
    return { ...row, variance, estimatePct: rate(row.estimate, contract), progressPct: rate(row.expected, expectedRevenue), actualPct: rate(row.actual, revenue), variancePct: rate(variance, row.expected), remarks, adverse: variance != null && (direction === 'cost' ? variance < 0 : variance > 0) }
  })
  const bomRefs = exclusive.filter(row => bomOf(row) > 0)
  const bomComplete = exclusive.length > 0 && bomRefs.length === exclusive.length
  const otherCost = hasActual ? round(sum(summaries, 'other_cost') + (otherIncome ?? 0)) : null
  const parts = [
    ['Materials', 'materials_budget', hasActual ? round(sum(summaries, 'materials')) : null],
    ['Labor', 'labor_budget', hasActual ? round(sum(summaries, 'labor')) : null],
    ['Overhead', 'overhead_budget', hasActual ? round(sum(summaries, 'overhead')) : null],
    ['TPC', 'tpc_budget', null],
  ].map(([label, field, actual]) => {
    const budget = bomComplete ? round(sum(bomRefs, field)) : null
    const expected = progressAmount(budget)
    const variance = change(expected, actual)
    return { label, budget, expected, actual, variance, variancePct: rate(variance, expected), remarks: variance == null ? (label === 'TPC' ? 'No standalone actual TPC mapping.' : missing) : variance < 0 ? money(Math.abs(variance)) + ' over progress budget.' : money(variance) + ' below progress budget.' }
  })
  if (otherCost != null && Math.abs(otherCost) > 0.005) parts.push({ label: 'Other / unmapped', budget: null, expected: null, actual: otherCost, variance: null, variancePct: null, remarks: 'Not separately matched to a BOM category.' })
  const bomTotal = bomComplete ? round(bomRefs.reduce((total, row) => total + bomOf(row), 0)) : null
  const bomExpected = progressAmount(bomTotal)
  const totalVariance = change(bomExpected, actualCost)
  parts.push({ label: 'Total', budget: bomTotal, expected: bomExpected, actual: actualCost, variance: totalVariance, variancePct: rate(totalVariance, bomExpected), remarks: totalVariance == null ? missing : totalVariance < 0 ? 'Total cost exceeds progress budget by ' + money(Math.abs(totalVariance)) + '.' : 'Total cost is within progress budget by ' + money(totalVariance) + '.' })
  return { primary, refs, exclusive, progress, financial, parts, contract, estimate, plannedGp, bomComplete, transactionCount: sum(summaries, 'transaction_count'), lastDate: summaries.map(row => row.last_transaction_date).filter(Boolean).sort().at(-1), remarks: [...new Set(refs.map(row => clean(row.remarks)).filter(Boolean))], otherIncome, accountReconciles, accounts: accountRows?.filter(row => !otherIncomeRows.includes(row)) || [] }
}

async function fetchAll(makeQuery) {
  const rows = []
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await makeQuery().range(offset, offset + 499)
    if (error) throw error
    rows.push(...(data || []))
    if (!data || data.length < 500) return rows
  }
}

function Info({ label, value }) {
  return <div className="sof-progress-info"><dt>{label}</dt><dd>{value == null || value === '' ? '—' : value}</dd></div>
}
function Amount({ value, adverse = false }) {
  return <td className={`sof-progress-number ${adverse || value < 0 ? 'sof-progress-negative' : ''}`}>{moneyCell(value)}</td>
}
function Ratio({ value, adverse = false }) {
  return <td className={`sof-progress-number ${adverse || value < 0 ? 'sof-progress-negative' : ''}`}>{pct(value)}</td>
}
function ReportSection({ title, children, note }) {
  return <section className="sof-progress-section"><h3>{title}</h3>{note && <p className="sof-progress-note">{note}</p>}{children}</section>
}
function ReportTable({ label, children }) {
  return <div className="sof-progress-table-wrap" tabIndex={0} role="region" aria-label={label}><table className="sof-progress-table">{children}</table></div>
}
function Stat({ label, value }) {
  return <div className="sof-progress-stat"><span>{label}</span><b className={value < 0 ? 'sof-progress-negative' : ''}>{moneyCell(value)}</b></div>
}

export default function ProjectSofReport({ company, base, onBack }) {
  const [state, setState] = useState({ loading: true, data: null, error: '', accountError: '' })
  useEffect(() => {
    let active = true
    setState({ loading: true, data: null, error: '', accountError: '' })
    const load = async () => {
      try {
        const [references, summaries, accountResult] = await Promise.all([
          fetchAll(() => supabase.from('income_reference_projects').select('id,source_row,sof_base,sof_number,project_name,client_name,project_owner,pic,date_of_award,target_completion_date,actual_pct,project_status,source_modified_at,source_updated_at,contract_value,final_contract_value,total_cost_budget,materials_budget,labor_budget,overhead_budget,tpc_budget,remarks').eq('sof_base', base).order('id')),
          fetchAll(() => supabase.rpc('income_sof_summary_by_company', { p_company: company }).eq('sof_base', base).order('sof_key')),
          fetchAll(() => supabase.rpc('income_cost_account_breakdown_by_company', { p_company: company, p_sof_base: base }).order('category').order('account')).then(data => ({ data })).catch(error => ({ error })),
        ])
        if (active) setState({ loading: false, data: makeSofProgressReport(base, references, summaries, accountResult.data ?? null), error: '', accountError: accountResult.error?.message || '' })
      } catch (error) {
        if (active) setState({ loading: false, data: null, error: error?.message || 'Unable to load the selected SOF.', accountError: '' })
      }
    }
    load()
    return () => { active = false }
  }, [company, base])

  const report = state.data
  const project = report?.primary || {}
  return <div className="sof-progress-report">
    <div className="sof-progress-toolbar"><div><button type="button" className="sof-progress-back" onClick={onBack}>← Back to Project Analysis</button><h1>SOF {base} · Project Analysis</h1><p>{company} · All available QuickBooks dates for this SOF, including its recorded variation orders.</p></div></div>
    {state.loading ? <p className="sof-progress-message" role="status">Loading SOF {base} report…</p> : state.error ? <p className="sof-progress-message sof-progress-negative" role="alert">{state.error}</p> : <>
      <section className="sof-progress-section">
        <header className="sof-progress-report-heading"><div><span>E-WORKS</span><h2>Electrical Works</h2><p>Project Progress & Cost Monitoring Report</p></div><div className="sof-progress-id">SOF # {base}</div></header>
        <dl className="sof-progress-info-grid">
          <Info label="Project name" value={project.project_name}/><Info label="SOF #" value={base}/>
          <Info label="Client" value={project.client_name || project.project_owner}/><Info label="Award date" value={dateOnly(project.date_of_award)}/>
          <Info label="Project manager / PIC" value={project.pic}/><Info label="Target date of completion" value={dateOnly(project.target_completion_date)}/>
          <Info label="Overall progress" value={report.progress == null ? '—' : pct(report.progress * 100)}/><Info label="Status" value={project.project_status}/>
          <Info label="Progress source updated" value={dateOnly(project.source_modified_at || project.source_updated_at)}/><Info label="QB activity through" value={dateOnly(report.lastDate)}/>
        </dl>
      </section>
      <ReportSection title="Project Financial & Progress Summary" note="Variance = progress-based estimate less QuickBooks actual. Positive cost variance is below estimate; positive billing or profit variance is a shortfall. Percentages use the denominators in the workbook.">
        <ReportTable label="Financial and progress summary">
          <thead><tr className="sof-progress-group"><th colSpan={3} className="sof-progress-blue">SOF Based (Estimates)</th><th colSpan={2} className="sof-progress-green">Based on Actual Progress of Work</th><th colSpan={2} className="sof-progress-cyan">Actual Finance Record (QuickBooks)</th><th colSpan={3} className="sof-progress-teal">Analysis</th></tr>
          <tr><th>Item</th><th>Amount</th><th>% on Contract</th><th>Estimated Based on Progress</th><th>% on Contract</th><th>Actual Based on Progress</th><th>% on Invoice</th><th>Variance vs. Progress</th><th>% on Progress</th><th>Remarks</th></tr></thead>
          <tbody>{report.financial.map(row => <tr key={row.label} className={row.label === 'Net income' ? 'sof-progress-total' : ''}><th scope="row">{row.label}</th><Amount value={row.estimate}/><Ratio value={row.estimatePct}/><Amount value={row.expected}/><Ratio value={row.progressPct}/><Amount value={row.actual}/><Ratio value={row.actualPct}/><Amount value={row.variance} adverse={row.adverse}/><Ratio value={row.variancePct} adverse={row.adverse}/><td className="sof-progress-remarks">{row.remarks}</td></tr>)}</tbody>
        </ReportTable>
        {report.otherIncome == null && <p className="sof-progress-note">Other income and net income are withheld until a separately identified Other Income account can be reconciled. Actual cost and gross profit use the existing QuickBooks classifications.</p>}
      </ReportSection>
      <ReportSection title="SOF Details & File" note="Parent SOF and associated variation/extension records from Reference Data. Shared or incomplete amounts are not allocated by guesswork.">
        <ReportTable label="SOF details">
          <thead><tr><th>SOF No.</th><th>SOF Amount</th><th>Estimated Cost</th><th>Estimated GP</th><th>Status</th></tr></thead>
          <tbody>{report.refs.map((row, index) => { const included = report.exclusive.includes(row); const contract = included && contractOf(row) > 0 ? contractOf(row) : null; const cost = included && costOf(row) > 0 ? costOf(row) : null; return <tr key={row.id ?? index}><th scope="row">{row.sof_number || base}{!included ? ' (shared)' : ''}</th><Amount value={contract}/><Amount value={cost}/><Amount value={change(contract, cost)}/><td>{row.project_status || '—'}</td></tr> })}{!report.refs.length && <tr><td colSpan={5}>No Reference Data is recorded for this SOF.</td></tr>}</tbody>
          <tfoot><tr className="sof-progress-total"><th scope="row">Total</th><Amount value={report.contract}/><Amount value={report.estimate}/><Amount value={report.plannedGp}/><td/></tr></tfoot>
        </ReportTable>
      </ReportSection>
      <ReportSection title="Cost Comparison" note="BOM uses the separately mapped Reference Data materials, labor, overhead and TPC budgets. It is not the uploaded sample's tender sheet. Missing or incomplete category budgets are not assumed to be zero.">
        <div className="sof-progress-stats">{[['Total Project Cost (Budgeted)', 'budget'], ['Budgeted Based on Progress', 'expected'], ['Total Project Cost (Actual)', 'actual'], ['Variance vs. Progress', 'variance']].map(([label, field]) => <Stat key={field} label={label} value={report.parts.at(-1)[field]}/>)}</div>
        <ReportTable label="Cost comparison"><thead><tr className="sof-progress-cost-header"><th>Account</th><th>BOM</th><th>BOM Based on Progress</th><th>Actual</th><th>Variance</th><th>% on Progress</th><th>Analysis</th></tr></thead><tbody>{report.parts.map(row => <tr key={row.label} className={row.label === 'Total' ? 'sof-progress-total' : ''}><th scope="row">{row.label}</th><Amount value={row.budget}/><Amount value={row.expected}/><Amount value={row.actual}/><Amount value={row.variance}/><Ratio value={row.variancePct}/><td className="sof-progress-remarks">{row.remarks}</td></tr>)}</tbody></ReportTable>
        {!report.bomComplete && <p className="sof-progress-note">Complete BOM category data is unavailable for this SOF. Budget comparisons are withheld; actual costs remain visible.</p>}
      </ReportSection>
      <ReportSection title="Actual Finance Record · Account Breakdown" note={number(report.transactionCount) + ' QuickBooks records · All available dates'}>
        {state.accountError ? <p role="alert" className="sof-progress-negative">{state.accountError}</p> : <details className="sof-progress-accounts"><summary>View QuickBooks cost accounts ({number(report.accounts.length)})</summary><ReportTable label="QuickBooks accounts"><thead><tr><th>Category</th><th>Account</th><th>Transactions</th><th>Net Cost</th></tr></thead><tbody>{report.accounts.map((row, index) => <tr key={index}><td>{row.category}</td><td>{row.account}</td><td className="sof-progress-number">{number(row.transaction_count)}</td><Amount value={num(row.net_cost)}/></tr>)}{!report.accounts.length && <tr><td colSpan={4}>No cost accounts recorded.</td></tr>}</tbody></ReportTable></details>}
      </ReportSection>
      <ReportSection title="Project Remarks"><p className="sof-progress-note">{report.remarks.join(' • ') || 'No project remark recorded.'}</p></ReportSection>
    </>}
  </div>
}
