import React, { useEffect, useState } from 'react'
import { money, number, pct, shortDate, supabase } from './lib.js'
import { makeQbReport, usableQbGroup } from './project-sof-data.js'
import './project-sof-report.css'

const PAGE_SIZE = 10

async function fetchAll(makeQuery) {
  const rows = []
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await makeQuery().range(offset, offset + 499)
    if (error) throw error
    rows.push(...(data || []))
    if (!data || data.length < 500) return rows
  }
}

// Metadata fallback is scoped to the same company and SOF. Select the most recent
// named record from the preferred QuickBooks label first. If it has no named
// group, look at other recorded labels for this same SOF, without inventing a client.
async function loadQbMetadata(company, base, preferredKey) {
  const namedQuery = key => {
    let query = supabase.from('income_all_transactions')
      .select('project_group,division')
      .eq('company', company).eq('sof_base', base)
      .not('project_group', 'is', null)
      .not('project_group', 'in', '("","Unclassified","Unassigned","Unknown","N/A","None","-")')
    if (key) query = query.eq('sof_key', key)
    return query.order('transaction_date', { ascending: false, nullsFirst: false }).order('id', { ascending: false }).limit(1)
  }
  const preferred = await namedQuery(preferredKey)
  if (preferred.error) throw preferred.error
  const first = preferred.data?.[0]
  if (usableQbGroup(first)) return { projectGroup: usableQbGroup(first), division: String(first.division ?? '').trim() }
  if (preferredKey) {
    const fallback = await namedQuery('')
    if (fallback.error) throw fallback.error
    const row = fallback.data?.[0]
    if (usableQbGroup(row)) return { projectGroup: usableQbGroup(row), division: String(row.division ?? '').trim() }
  }
  return {}
}

function Info({ label, value }) {
  if (value == null || value === '') return null
  return <div className="sof-progress-info"><dt>{label}</dt><dd>{value}</dd></div>
}
function Amount({ value, profit = false }) {
  return <td className={'sof-progress-number' + (profit ? value < 0 ? ' sof-progress-negative' : ' sof-progress-positive' : '')}>{money(value)}</td>
}
function ReportSection({ title, children, note }) {
  return <section className="sof-progress-section"><h3>{title}</h3>{note && <p className="sof-progress-note">{note}</p>}{children}</section>
}
function ReportTable({ label, children }) {
  return <div className="sof-progress-table-wrap" tabIndex={0} role="region" aria-label={label}><table className="sof-progress-table">{children}</table></div>
}
function Stat({ label, value, profit = false, percentage = false }) {
  return <div className="sof-progress-stat"><span>{label}</span><b className={profit ? value < 0 ? 'sof-progress-negative' : 'sof-progress-positive' : undefined}>{percentage ? pct(value) : money(value)}</b></div>
}

function Accounts({ report }) {
  const [page, setPage] = useState(0)
  const pageCount = Math.max(1, Math.ceil(report.accounts.length / PAGE_SIZE))
  const visible = report.accounts.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
  return <details className="sof-progress-accounts">
    <summary>View QuickBooks cost accounts ({number(report.accounts.length)})</summary>
    {report.accounts.length > 0 ? <>
      <ReportTable label="QuickBooks cost accounts"><thead><tr><th scope="col">Category</th><th scope="col">QuickBooks account</th><th scope="col">Transactions</th><th scope="col">Net cost</th></tr></thead>
      <tbody>{visible.map(row => <tr key={row.category + ':' + row.account}><td>{row.category}</td><td>{row.account}</td><td className="sof-progress-number">{number(row.count)}</td><Amount value={row.cost}/></tr>)}</tbody>
      {report.accountsMatch && <tfoot><tr className="sof-progress-total"><th scope="row" colSpan={3}>Total across all cost accounts</th><Amount value={report.cost}/></tr></tfoot>}</ReportTable>
      {report.accountsMatch === false && <p className="sof-progress-note">The account breakdown does not reconcile to the summary total. Review the underlying QuickBooks records.</p>}
      {pageCount > 1 && <div className="sof-progress-pagination"><span>Showing {number(page * PAGE_SIZE + 1)}–{number(Math.min((page + 1) * PAGE_SIZE, report.accounts.length))} of {number(report.accounts.length)}</span><div><button type="button" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</button><span>Page {page + 1} of {pageCount}</span><button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage(p => p + 1)}>Next</button></div></div>}
    </> : <p className="sof-progress-note">No cost accounts recorded.</p>}
  </details>
}

export default function ProjectSofReport({ company, base, onBack }) {
  const [state, setState] = useState({ loading: true, data: null, error: '', accountError: '' })
  useEffect(() => {
    let active = true
    setState({ loading: true, data: null, error: '', accountError: '' })
    const load = async () => {
      try {
        const [summaries, accountResult] = await Promise.all([
          fetchAll(() => supabase.rpc('income_sof_summary_by_company', { p_company: company }).eq('sof_base', base).order('sof_key')),
          fetchAll(() => supabase.rpc('income_cost_account_breakdown_by_company', { p_company: company, p_sof_base: base }).order('category').order('account')).then(data => ({ data })).catch(error => ({ error })),
        ])
        const report = makeQbReport(summaries, accountResult.data ?? null, base)
        // Failure to retrieve optional descriptive metadata must never hide QB actuals.
        const metadata = report ? await loadQbMetadata(company, base, report.preferredKey).catch(() => ({})) : {}
        if (active) setState({ loading: false, data: report ? { ...report, ...metadata } : null, error: '', accountError: accountResult.error?.message || '' })
      } catch (error) {
        if (active) setState({ loading: false, data: null, error: error?.message || 'Unable to load QuickBooks records for this SOF.', accountError: '' })
      }
    }
    load()
    return () => { active = false }
  }, [company, base])

  const report = state.data
  return <div className="sof-progress-report">
    <div className="sof-progress-toolbar"><button type="button" className="sof-progress-back" onClick={onBack}>← Back to Project Analysis</button><h1>SOF {base} · Project Analysis</h1><p>All available QuickBooks transactions for this SOF and company.</p></div>
    {state.loading ? <p className="sof-progress-message" role="status">Loading SOF {base} QuickBooks report…</p> : state.error ? <p className="sof-progress-message sof-progress-negative" role="alert">{state.error}</p> : !report ? <p className="sof-progress-message">No QuickBooks transactions recorded for this SOF and company.</p> : <>
      <section className="sof-progress-section">
        <header className="sof-progress-report-heading"><div><span>E-WORKS</span><h2>Project Financial Report</h2><p>Actual QuickBooks records</p></div><div className="sof-progress-id">SOF # {base}</div></header>
        <dl className="sof-progress-info-grid">
          <Info label={report.projectNameSource === 'Reference Data' ? 'Project name' : 'Project / QuickBooks SOF label'} value={report.projectName}/><Info label="Company" value={company}/>
          {report.projectNameSource === 'Reference Data' && report.projectName !== report.label && <Info label="QuickBooks SOF label" value={report.label}/>}
          <Info label="QuickBooks project group" value={report.projectGroup}/>
          <Info label="Division" value={report.division}/>
          {report.firstDate && <Info label="First recorded transaction" value={shortDate(report.firstDate)}/>}
          {report.lastDate && <Info label="Latest recorded transaction" value={shortDate(report.lastDate)}/>}
          <Info label="QuickBooks transactions" value={number(report.count)}/>
        </dl>
      </section>
      <ReportSection title="Financial Summary · Actual Finance Record">
        <div className="sof-progress-stats">
          <Stat label="Recorded revenue" value={report.revenue}/>
          <Stat label="Total actual project cost" value={report.cost}/>
          <Stat label={report.profit < 0 ? 'Gross loss' : 'Gross profit'} value={report.profit} profit/>
          {report.margin != null && <Stat label="Gross margin" value={report.margin} profit percentage/>}
        </div>
        <p className="sof-progress-note">Gross profit / loss = QuickBooks revenue less recorded project costs. This report does not include estimates or physical progress information.</p>
      </ReportSection>
      <ReportSection title="Actual Cost Breakdown" note="QuickBooks cost categories and their share of total recorded cost.">
        <ReportTable label="Actual cost breakdown"><thead><tr><th scope="col">Cost category</th><th scope="col">Actual cost</th>{report.cost !== 0 && <th scope="col">% of total cost</th>}</tr></thead>
          <tbody>{report.categories.map(row => <tr key={row.field}><th scope="row">{row.label}</th><Amount value={row.cost}/>{report.cost !== 0 && <td className="sof-progress-number">{pct(row.share)}</td>}</tr>)}{!report.categories.length && <tr><td colSpan={report.cost !== 0 ? 3 : 2}>No project costs recorded.</td></tr>}</tbody>
          <tfoot><tr className="sof-progress-total"><th scope="row">Total actual cost</th><Amount value={report.cost}/>{report.cost !== 0 && <td className="sof-progress-number">100.00%</td>}</tr></tfoot>
        </ReportTable>
        {!report.categoriesMatch && <p className="sof-progress-note">Category totals differ from the recorded project cost; review the source transactions.</p>}
      </ReportSection>
      {report.variants.length > 1 && <ReportSection title="SOF Details · Recorded QuickBooks Labels" note="Different QuickBooks labels for the same SOF number. These are not assumed to be variation orders.">
        <ReportTable label="QuickBooks SOF labels"><thead><tr><th scope="col">Recorded SOF label</th><th scope="col">Transactions</th><th scope="col">Revenue</th><th scope="col">Actual cost</th><th scope="col">Gross profit / loss</th></tr></thead>
          <tbody>{report.variants.map(row => <tr key={row.key}><th scope="row">{row.label}</th><td className="sof-progress-number">{number(row.count)}</td><Amount value={row.revenue}/><Amount value={row.cost}/><Amount value={row.profit} profit/></tr>)}</tbody>
          <tfoot><tr className="sof-progress-total"><th scope="row">Total SOF {base}</th><td className="sof-progress-number">{number(report.count)}</td><Amount value={report.revenue}/><Amount value={report.cost}/><Amount value={report.profit} profit/></tr></tfoot>
        </ReportTable>
      </ReportSection>}
      <ReportSection title="QuickBooks Account Breakdown">
        {state.accountError ? <p role="alert" className="sof-progress-negative">Unable to load cost accounts: {state.accountError}</p> : <Accounts report={report}/>}
      </ReportSection>
    </>}
  </div>
}
