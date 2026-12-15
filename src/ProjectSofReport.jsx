import React, { useEffect, useState } from 'react'
import { money, number, pct, shortDate, supabase } from './lib.js'
import { makeQbReport, usableQbGroup, reportText, financialRows, costAnalysisRows } from './project-sof-data.js'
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
  const content = reportText(value)
  if (!content) return null
  return <div className="sof-progress-info"><dt>{label}</dt><dd>{content}</dd></div>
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
function Percent({ value, profit = false }) {
  return <td className={'sof-progress-number' + (profit ? value < 0 ? ' sof-progress-negative' : ' sof-progress-positive' : '')}>{pct(value)}</td>
}
function FinancialSummary({ report }) {
  const showShare = report.revenue !== 0
  return <ReportSection title="Project Financial Summary" note="Actual finance record from uploaded QuickBooks data.">
    <ReportTable label="Project financial summary">
      <thead>
        <tr className="sof-progress-group-header"><th scope="col" rowSpan={2}>Item</th><th scope="colgroup" colSpan={showShare ? 2 : 1}>Actual Finance Record (QuickBooks)</th><th scope="col" rowSpan={2} className="sof-progress-analysis-header">Analysis / remarks</th></tr>
        <tr><th scope="col">Actual amount</th>{showShare && <th scope="col">% of revenue</th>}</tr>
      </thead>
      <tbody>{financialRows(report).map(row => <tr key={row.label} className={row.result ? 'sof-progress-total' : ''}><th scope="row">{row.label}</th><Amount value={row.amount} profit={row.result}/>{showShare && <Percent value={row.share} profit={row.result}/>}<td className="sof-progress-remarks">{row.remark}</td></tr>)}</tbody>
    </ReportTable>
  </ReportSection>
}
function CostBreakdown({ report }) {
  if (!report.categories.length && report.cost === 0) return null
  const showShare = report.cost !== 0
  const showRevenueShare = report.revenue !== 0
  return <ReportSection title="Project Cost Analysis" note="Actual cost by recorded QuickBooks category.">
    <ReportTable label="Project cost analysis">
      <thead><tr><th scope="col">Account / category</th><th scope="col">Actual cost</th>{showShare && <th scope="col">% of total cost</th>}{showRevenueShare && <th scope="col">% of revenue</th>}<th scope="col" className="sof-progress-analysis-header">Analysis</th></tr></thead>
      <tbody>{costAnalysisRows(report).map(row => <tr key={row.field}><th scope="row">{row.label}</th><Amount value={row.cost}/>{showShare && <Percent value={row.share}/>} {showRevenueShare && <Percent value={row.revenueShare}/>}<td className="sof-progress-remarks">{row.remark}</td></tr>)}</tbody>
      <tfoot><tr className="sof-progress-total"><th scope="row">Total actual cost</th><Amount value={report.cost}/>{showShare && <Percent value={100}/>} {showRevenueShare && <Percent value={report.cost / report.revenue * 100}/>}<td className="sof-progress-remarks">{report.cost > report.revenue ? 'Costs exceed recorded revenue.' : report.cost === report.revenue ? 'Costs equal recorded revenue.' : 'Costs are below recorded revenue.'}</td></tr></tfoot>
    </ReportTable>
    {!report.categoriesMatch && <p role="alert" className="sof-progress-note">Category totals differ from the recorded project cost; review the source transactions.</p>}
  </ReportSection>
}

function Accounts({ report }) {
  const [page, setPage] = useState(0)
  const pageCount = Math.max(1, Math.ceil(report.accounts.length / PAGE_SIZE))
  const visible = report.accounts.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
  if (!report.accounts.length) return null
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
        <header className="sof-progress-report-heading"><div><span>E-WORKS</span><h2>{reportText(report.division) === 'EWORKS' ? 'Electrical Works' : 'Project Financial Report'}</h2><p>Project Financial &amp; Cost Monitoring Report</p></div><div className="sof-progress-id">SOF # {base}</div></header>
        <dl className="sof-progress-info-grid">
          {reportText(report.projectName) && report.projectName.replace(/[^a-z0-9]/gi, '').toUpperCase() !== 'SOF' + base && report.projectName !== base && <Info label="Project name / SOF label" value={report.projectName}/>}
          <Info label="Company" value={company}/>
          {reportText(report.projectGroup) && reportText(report.projectGroup).toLowerCase() !== reportText(report.projectName).toLowerCase() && <Info label="QuickBooks project group" value={report.projectGroup}/>}
          <Info label="Division" value={report.division}/>
          {report.firstDate && report.lastDate && <Info label="Transaction coverage" value={report.firstDate === report.lastDate ? shortDate(report.lastDate) : shortDate(report.firstDate) + ' – ' + shortDate(report.lastDate)}/>}
          {(!report.firstDate || !report.lastDate) && (report.firstDate || report.lastDate) && <Info label="Recorded transaction date" value={shortDate(report.firstDate || report.lastDate)}/>}
          <Info label="QuickBooks transactions" value={number(report.count)}/>
        </dl>
      </section>
      <FinancialSummary report={report}/>
      {report.variants.length > 1 && <ReportSection title="SOF Details" note="Recorded QuickBooks labels grouped under this SOF; these are not assumed to be variation orders.">
        <ReportTable label="QuickBooks SOF labels"><thead><tr><th scope="col">Recorded SOF label</th><th scope="col">Transactions</th><th scope="col">Revenue</th><th scope="col">Actual cost</th><th scope="col">Gross profit / loss</th></tr></thead>
          <tbody>{report.variants.map(row => <tr key={row.key}><th scope="row">{row.label}</th><td className="sof-progress-number">{number(row.count)}</td><Amount value={row.revenue}/><Amount value={row.cost}/><Amount value={row.profit} profit/></tr>)}</tbody>
          <tfoot><tr className="sof-progress-total"><th scope="row">Total SOF {base}</th><td className="sof-progress-number">{number(report.count)}</td><Amount value={report.revenue}/><Amount value={report.cost}/><Amount value={report.profit} profit/></tr></tfoot>
        </ReportTable>
      </ReportSection>}
      <CostBreakdown report={report}/>
      {(state.accountError || report.accounts.length > 0) && <ReportSection title="QuickBooks Account Breakdown">
        {state.accountError ? <p role="alert" className="sof-progress-negative">Unable to load cost accounts: {state.accountError}</p> : <Accounts report={report}/>}
      </ReportSection>}
    </>}
  </div>
}
