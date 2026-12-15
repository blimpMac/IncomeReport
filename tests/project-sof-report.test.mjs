import test from 'node:test'
import assert from 'node:assert/strict'
import { makeQbReport, reportText, financialRows, costAnalysisRows, buildAnnualActuals, savedCostComparison, accountYearColumns } from '../src/project-sof-data.js'

// Synthetic ledger fixture; no real company financial figures in test files.
const rows = [
  { sof_base: '100', sof_key: '100', sof_label: 'SOF100', transaction_count: 1, revenue: 0, labor: 100, total_cost: 100 },
  { sof_base: '100', sof_key: '100-EXAMPLE', sof_label: 'SOF100 - Example', transaction_count: 9, revenue: 1000, materials: 300, labor: 500, overhead: 200, total_cost: 1000 },
]
test('a selected SOF uses actual ledger rows without reference data', () => {
  const report = makeQbReport(rows, null, '100')
  assert.equal(report.projectNameSource, 'QuickBooks')
  assert.equal(report.revenue, 1000)
  assert.equal(report.cost, 1100)
  assert.equal(report.profit, -100)
  assert.equal(report.count, 10)
  assert.equal(report.categoriesMatch, true)
  assert.equal(financialRows(report)[2].share, -10)
  assert.equal(costAnalysisRows(report).find(row => row.label === 'Labor').remark, 'Largest recorded cost category.')
})
test('missing metadata and zero revenue do not become blank display fields', () => {
  for (const value of [null, '', ' ', '—', 'Unclassified', 'N/A']) assert.equal(reportText(value), '')
  assert.equal(reportText('Example project'), 'Example project')
  assert.ok(financialRows({ revenue: 0, cost: 10, profit: -10 }).every(row => row.share === null))
  assert.deepEqual(costAnalysisRows({ revenue: 0, categories: [] }), [])
  assert.equal(makeQbReport(rows, null, '999'), null)
})

test('yearly actuals reconcile and missing years do not introduce blanks', () => {
  const report = makeQbReport(rows, null, '100')
  const periods = buildAnnualActuals(report, [
    { year: '2025', transaction_count: 5, revenue: 600, materials: 200, labor: 300, overhead: 100, other: 0 },
    { year: '2026', transaction_count: 5, revenue: 400, materials: 100, labor: 300, overhead: 100, other: 0 },
  ])
  assert.equal(periods.length, 2)
  assert.equal(periods[0].profit, 0)
  assert.equal(periods[1].profit, -100)
  assert.equal(buildAnnualActuals(report, []), null)
})
test('saved cost comparison is absent without positive budgets and uses saved progress only', () => {
  const report = makeQbReport(rows, null, '100')
  assert.equal(savedCostComparison(report, null), null)
  assert.equal(savedCostComparison(report, { progress_pct: 0, estimated_labor: 0 }), null)
  const comparison = savedCostComparison(report, { progress_pct: 50, estimated_labor: 1000 })
  assert.equal(comparison.rows.length, 1)
  assert.equal(comparison.rows[0].target, 500)
  assert.equal(comparison.rows[0].actual, 600)
  assert.equal(comparison.rows[0].variance, -100)
  assert.equal(savedCostComparison(report, { progress_pct: 0, estimated_labor: 1000 }).progress, null)
})
test('other income is separated only from reconciled explicitly named ledger accounts', () => {
  const ledger = [{ sof_base: '100', sof_key: '100', sof_label: 'SOF100', transaction_count: 3, revenue: 1000, labor: 1100, other_cost: -200, total_cost: 900 }]
  const accountRows = [{ category: 'Labor', account: 'Labor cost', net_cost: 1100 }, { category: 'Other', account: 'Other Income/Loss', net_cost: -200 }]
  const report = makeQbReport(ledger, accountRows, '100')
  assert.equal(report.cost, 1100)
  assert.equal(report.profit, -100)
  assert.equal(report.otherIncome, 200)
  assert.equal(report.netIncome, 100)
  assert.equal(financialRows(report).at(-1).amount, 100)
  assert.equal(makeQbReport(ledger, null, '100').otherIncome, null)
  assert.equal(makeQbReport(ledger, [accountRows[1]], '100').otherIncome, null)
})

test('yearly cost-account amounts appear only when each account reconciles', () => {
  const report = { accountsMatch: true, accounts: [{ account: 'Labor', cost: 300 }] }
  const periods = [{ year: '2025', cost: 100, accounts: [{ account: 'Labor', value: 100 }] }, { year: '2026', cost: 200, accounts: [{ account: 'Labor', value: 200 }] }]
  assert.equal(accountYearColumns(report, periods).length, 2)
  assert.deepEqual(accountYearColumns({ ...report, accounts: [{ account: 'Labor', cost: 301 }] }, periods), [])
  assert.deepEqual(accountYearColumns(report, [{ ...periods[0], accounts: [] }, periods[1]]), [])
})
