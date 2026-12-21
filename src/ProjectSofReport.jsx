import { Button, Card, DataTable, EmptyState, ErrorState, PageHeader, Pagination, Skeleton } from './ui/components.jsx'
import React, { useEffect, useState } from 'react'
import { money, number, pct, shortDate, supabase } from './lib.js'
import { makeQbReport, usableQbGroup, reportText, financialRows, costAnalysisRows, buildAnnualActuals, savedCostComparison, accountYearColumns } from './project-sof-data.js'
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

async function loadAnnualActuals(company, base, report) {
  const first = Number(String(report.firstDate || '').slice(0, 4))
  const last = Number(String(report.lastDate || '').slice(0, 4))
  if (!first || !last || first > last || last - first > 30) return null
  if (first === last) return []
  const rows = []
  for (let year = first; year <= last; year += 1) {
    const { data, error } = await supabase.rpc('income_project_analysis_summary_v2', {
      p_start_date: year + '-01-01', p_end_date: year + '-12-31',
      p_company: company, p_category: 'all',
    }).eq('project_key', base)
    if (error) throw error
    for (const row of data || []) rows.push({ ...row, year: String(year) })
  }
  return buildAnnualActuals(report, rows)
}

async function loadSavedComparison(company, base, report) {
  const { data, error } = await supabase.from('income_sof_cost_estimates')
    .select('progress_pct,estimated_materials,estimated_labor,estimated_overhead')
    .eq('company', company).eq('sof_base', base).maybeSingle()
  if (error) throw error
  return savedCostComparison(report, data)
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
  return <Card as="section" className="sof-progress-section panel-padded"><h3>{title}</h3>{note && <p className="sof-progress-note">{note}</p>}{children}</Card>
}
function ReportTable({ label, children }) {
  return <DataTable label={label} className="sof-progress-table">{children}</DataTable>
}
function Percent({ value, profit = false }) {
  return <td className={'sof-progress-number' + (profit ? value < 0 ? ' sof-progress-negative' : ' sof-progress-positive' : '')}>{pct(value)}</td>
}
function SummaryComparison({ extras }) {
  const { comparison, loading, comparisonError } = extras
  const variance = comparison?.totals.variancePct
  const progress = comparison?.progress
  const tone = variance < 0 ? 'sof-progress-negative' : variance > 0 ? 'sof-progress-positive' : ''
  const basis = progress == null ? 'Full budget' : 'Progress-adjusted budget'
  return <section className="sof-summary-comparison" aria-busy={loading}>
    <h4>SOF cost comparison</h4>
    <dl>
      <div>
        <dt>Actual variance %</dt>
        <dd className={tone}>{loading ? '…' : pct(variance)}</dd>
        <dd className="sof-summary-basis">
          {loading ? 'Loading estimates…' : comparisonError || (comparison ? basis + ' for saved categories' : 'No budgeted categories available')}
        </dd>
      </div>
      <div>
        <dt>Actual progress</dt>
        <dd>{loading ? '…' : pct(progress)}</dd>
        {progress != null && <dd className="dashboard-progress-track" aria-hidden="true"><i style={{ width: progress + '%' }} /></dd>}
      </div>
    </dl>
  </section>
}
function FinancialSummary({ report, extras }) {
  const showShare = report.revenue !== 0
  return <ReportSection title="Project Financial Summary" note="Actual finance record from uploaded QuickBooks data.">
    <div className="sof-financial-summary">
      <ReportTable label="Project financial summary">
        <thead>
          <tr className="sof-progress-group-header">
            <th scope="col" rowSpan={2}>Item</th>
            <th scope="colgroup" colSpan={showShare ? 2 : 1}>Actual Finance Record (QuickBooks)</th>
          </tr>
          <tr><th scope="col">Actual amount</th>{showShare && <th scope="col">% of revenue</th>}</tr>
        </thead>
        <tbody>{financialRows(report).map(row =>
          <tr key={row.label} className={row.result ? 'sof-progress-total' : ''}>
            <th scope="row">{row.label}</th>
            <Amount value={row.amount} profit={row.result}/>
            {showShare && <Percent value={row.share} profit={row.result}/>}
          </tr>
        )}</tbody>
      </ReportTable>
      <SummaryComparison extras={extras}/>
    </div>
    {report.otherIncome == null && <p className="sof-progress-note">Net income is not shown because a separate Other Income account has not been verified in this ledger.</p>}
  </ReportSection>
}

function AnnualActuals({ report, periods }) {
  if (periods.length < 2) return null
  const total = { ...report, materials: report.categories.find(row => row.field === 'materials')?.cost ?? 0, labor: report.categories.find(row => row.field === 'labor')?.cost ?? 0, overhead: report.categories.find(row => row.field === 'overhead')?.cost ?? 0, other: report.categories.find(row => row.field === 'other_cost')?.cost ?? 0 }
  const columns = [...periods.map(row => ({ label: row.year, row })), { label: 'Total', row: total }]
  const rows = [
    { label: 'Recorded revenue', key: 'revenue' },
    ...[['Materials','materials'],['Labor','labor'],['Overhead','overhead'],['Other / unmapped','other']].filter(([,key]) => columns.some(column => column.row[key] !== 0)).map(([label,key]) => ({ label, key })),
    { label: 'Total cost', key: 'cost', total: true },
    { label: 'Gross profit / loss', key: 'profit', total: true, result: true },
    ...(report.otherIncome != null ? [{ label: 'Other income', key: 'otherIncome' }, { label: 'Net income (recorded)', key: 'netIncome', total: true, result: true }] : []),
  ]
  return <ReportSection title="Actual · Profit &amp; Loss by Year" note="QuickBooks transactions grouped by calendar year and reconciled to the selected SOF total.">
    <ReportTable label="Actual profit and loss by year"><thead>
      <tr className="sof-progress-group-header"><th rowSpan={2} scope="col">Account / item</th>{columns.map(column => <th key={column.label} scope="colgroup" colSpan={column.row.revenue === 0 ? 1 : 2}>{column.label}</th>)}</tr>
      <tr>{columns.map(column => <React.Fragment key={column.label}><th scope="col">Actual amount</th>{column.row.revenue !== 0 && <th scope="col">% of income</th>}</React.Fragment>)}</tr>
    </thead><tbody>{rows.map(item => <tr key={item.key} className={item.total ? 'sof-progress-total' : ''}><th scope="row">{item.label}</th>{columns.map(column => <React.Fragment key={column.label}><Amount value={column.row[item.key]} profit={item.result}/>{column.row.revenue !== 0 && <Percent value={column.row[item.key] / column.row.revenue * 100} profit={item.result}/>}</React.Fragment>)}</tr>)}</tbody></ReportTable>
  </ReportSection>
}

function SavedComparison({ comparison }) {
  if (!comparison) return null
  const progress = comparison.progress != null
  const varianceShare = comparison.showVariancePct
  const rowCells = row => <><Amount value={row.budget}/>{progress && <Amount value={row.target}/>}<Amount value={row.actual}/><Amount value={row.variance} profit/>{varianceShare && <Percent value={row.variancePct} profit/>}<td className="sof-progress-remarks">{row.variance < 0 ? 'Above comparison budget.' : row.variance > 0 ? 'Below comparison budget.' : 'Matches comparison budget.'}</td></>
  return <ReportSection title="Cost Comparison" note={progress ? 'Saved SOF cost estimates, based on reported progress of ' + pct(comparison.progress) + '. Only categories with saved positive estimates are included.' : 'Saved SOF cost estimates versus recorded actual costs. No verified progress value; comparison uses the full saved budget.'}>
    <ReportTable label="Saved cost estimates versus actual"><thead><tr><th scope="col">Account</th><th scope="col">Saved budget</th>{progress && <th scope="col">Budget based on progress</th>}<th scope="col">Actual</th><th scope="col">Variance</th>{varianceShare && <th scope="col">% variance</th>}<th scope="col" className="sof-progress-analysis-header">Analysis</th></tr></thead>
      <tbody>{comparison.rows.map(row => <tr key={row.label}><th scope="row">{row.label}</th>{rowCells(row)}</tr>)}</tbody>
      <tfoot><tr className="sof-progress-total"><th scope="row">Compared categories total</th>{rowCells(comparison.totals)}</tr></tfoot>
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
    {!report.categoriesMatch && <ErrorState>Category totals differ from the recorded project cost; review the source transactions.</ErrorState>}
  </ReportSection>
}

function Accounts({ report, periods }) {
  const [page, setPage] = useState(0)
  const pageCount = Math.max(1, Math.ceil(report.accounts.length / PAGE_SIZE))
  const visible = report.accounts.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
  const years = accountYearColumns(report, periods)
  if (!report.accounts.length) return null
  return <details className="sof-progress-accounts">
    <summary>View QuickBooks cost accounts ({number(report.accounts.length)})</summary>
    {report.accounts.length > 0 ? <>
      <ReportTable label="QuickBooks cost accounts"><thead><tr><th scope="col">Category</th><th scope="col" className="account-name">QuickBooks account</th>{years.length === 0 && <th scope="col">Transactions</th>}{years.map(column => <th scope="col" key={column.year}>{column.year} cost</th>)}<th scope="col">Total net cost</th></tr></thead>
      <tbody>{visible.map(row => <tr key={row.category + ':' + row.account}><td>{row.category}</td><td>{row.account}</td>{years.length === 0 && <td className="sof-progress-number">{number(row.count)}</td>}{years.map(column => <Amount key={column.year} value={(column.amounts.get(row.account) ?? 0) / 100}/>)}<Amount value={row.cost}/></tr>)}</tbody>
      {report.accountsMatch && <tfoot><tr className="sof-progress-total"><th scope="row" colSpan={years.length ? 2 : 3}>Total across all cost accounts</th>{years.map(column => <Amount key={column.year} value={[...column.amounts.values()].reduce((sum,value) => sum + value, 0) / 100}/>)}<Amount value={report.cost}/></tr></tfoot>}</ReportTable>
      {report.accountsMatch === false && <p className="sof-progress-note">The account breakdown does not reconcile to the summary total. Review the underlying QuickBooks records.</p>}
      {pageCount > 1 && <Pagination className="sof-progress-pagination"><span>Showing {number(page * PAGE_SIZE + 1)}–{number(Math.min((page + 1) * PAGE_SIZE, report.accounts.length))} of {number(report.accounts.length)}</span><div><Button variant="secondary" type="button" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</Button><span>Page {page + 1} of {pageCount}</span><Button variant="secondary" type="button" disabled={page + 1 >= pageCount} onClick={() => setPage(p => p + 1)}>Next</Button></div></Pagination>}
    </> : <p className="sof-progress-note">No cost accounts recorded.</p>}
  </details>
}

export default function ProjectSofReport({ company, base, onBack }) {
  const [state, setState] = useState({ loading: true, data: null, error: '', accountError: '' })
  const [extras, setExtras] = useState({ loading: false, periods: [], comparison: null, annualError: '', comparisonError: '' })
  useEffect(() => {
    let active = true
    setState({ loading: true, data: null, error: '', accountError: '' })
    setExtras({ loading: false, periods: [], comparison: null, annualError: '', comparisonError: '' })
    const load = async () => {
      try {
        const [summaries, accountResult] = await Promise.all([
          fetchAll(() => supabase.rpc('income_sof_summary_by_company', { p_company: company }).eq('sof_base', base).order('sof_key')),
          fetchAll(() => supabase.rpc('income_cost_account_breakdown_by_company', { p_company: company, p_sof_base: base }).order('category').order('account')).then(data => ({ data })).catch(error => ({ error })),
        ])
        const report = makeQbReport(summaries, accountResult.data ?? null, base)
        // Failure to retrieve optional descriptive metadata must never hide QB actuals.
        const metadata = report ? await loadQbMetadata(company, base, report.preferredKey).catch(() => ({})) : {}
        if (!active) return
        setState({ loading: false, data: report ? { ...report, ...metadata } : null, error: '', accountError: accountResult.error?.message || '' })
        if (!report) return
        setExtras({ loading: true, periods: [], comparison: null, annualError: '', comparisonError: '' })
        const [annual, comparison] = await Promise.allSettled([loadAnnualActuals(company, base, report), loadSavedComparison(company, base, report)])
        if (active) setExtras({
          loading: false,
          periods: annual.status === 'fulfilled' && Array.isArray(annual.value) ? annual.value : [],
          comparison: comparison.status === 'fulfilled' ? comparison.value : null,
          annualError: annual.status === 'rejected' ? 'Unable to load the yearly breakdown.' : annual.value == null ? 'Yearly totals could not be reconciled to the full SOF ledger.' : '',
          comparisonError: comparison.status === 'rejected' ? 'Unable to check saved cost estimates.' : '',
        })
      } catch (error) {
        if (active) setState({ loading: false, data: null, error: error?.message || 'Unable to load QuickBooks records for this SOF.', accountError: '' })
      }
    }
    load()
    return () => { active = false }
  }, [company, base])

  const report = state.data
  return <div className="sof-progress-report">
    <PageHeader eyebrow="OVERVIEW" title={<>SOF {base} · Project Analysis</>} sub="All available QuickBooks transactions for this SOF and company." actions={<Button variant="secondary" type="button" className="sof-progress-back" onClick={onBack}>← Back to Project Analysis</Button>} />
    {state.loading ? <Skeleton>Loading SOF {base} QuickBooks report…</Skeleton> : state.error ? <ErrorState>{state.error}</ErrorState> : !report ? <EmptyState>No QuickBooks transactions recorded for this SOF and company.</EmptyState> : <>
      <Card as="section" className="sof-progress-section panel-padded">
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
      </Card>
      <FinancialSummary report={report} extras={extras}/>
      {report.variants.length > 1 && <ReportSection title="SOF Details" note="Recorded QuickBooks labels grouped under this SOF; these are not assumed to be variation orders.">
        <ReportTable label="QuickBooks SOF labels"><thead><tr><th scope="col">Recorded SOF label</th><th scope="col">Transactions</th><th scope="col">Revenue</th><th scope="col">{report.otherIncome != null ? 'Ledger net cost' : 'Actual cost'}</th><th scope="col">{report.otherIncome != null ? 'Recorded result' : 'Gross profit / loss'}</th></tr></thead>
          <tbody>{report.variants.map(row => <tr key={row.key}><th scope="row">{row.label}</th><td className="sof-progress-number">{number(row.count)}</td><Amount value={row.revenue}/><Amount value={row.cost}/><Amount value={row.profit} profit/></tr>)}</tbody>
          <tfoot><tr className="sof-progress-total"><th scope="row">Total SOF {base}</th><td className="sof-progress-number">{number(report.count)}</td><Amount value={report.revenue}/><Amount value={report.ledgerCost}/><Amount value={report.ledgerProfit} profit/></tr></tfoot>
        </ReportTable>
      </ReportSection>}
      <CostBreakdown report={report}/>
      {extras.loading && <Skeleton>Loading yearly actuals and saved estimates…</Skeleton>}
      {extras.annualError && <p role="status" className="sof-progress-note">{extras.annualError}</p>}
      <AnnualActuals report={report} periods={extras.periods}/>
      {extras.comparisonError && <p role="status" className="sof-progress-note">{extras.comparisonError}</p>}
      <SavedComparison comparison={extras.comparison}/>
      {(state.accountError || report.accounts.length > 0) && <ReportSection title="QuickBooks Account Breakdown">
        {state.accountError ? <ErrorState>Unable to load cost accounts: {state.accountError}</ErrorState> : <Accounts report={report} periods={extras.periods}/>}
      </ReportSection>}
    </>}
  </div>
}
