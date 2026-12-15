import test from 'node:test'
import assert from 'node:assert/strict'
import { makeQbReport, reportText, financialRows, costAnalysisRows } from '../src/project-sof-data.js'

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
