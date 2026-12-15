export function makeQbReport(rows, accountRows, base) {
  const cents = value => Math.round(Number(value || 0) * 100)
  const sum = (items, field) => items.reduce((total, row) => total + cents(row[field]), 0) / 100
  const clean = value => String(value ?? '').trim()
  const selected = rows.filter(row => clean(row.sof_base) === String(base))
  if (!selected.length) return null
  const count = selected.reduce((total, row) => total + Number(row.transaction_count || 0), 0)
  const variants = selected.map(row => ({
    key: clean(row.sof_key),
    label: clean(row.sof_label) || clean(row.sof_key) || 'SOF ' + base,
    projectName: reportText(row.project_name),
    count: Number(row.transaction_count || 0),
    revenue: cents(row.revenue) / 100,
    cost: cents(row.total_cost) / 100,
    profit: (cents(row.revenue) - cents(row.total_cost)) / 100,
  })).sort((a,b) => b.count - a.count || a.label.localeCompare(b.label))
  const preferred = variants.find(row => row.label.replace(/[^a-z0-9]/gi, '').toUpperCase() !== 'SOF' + base && row.label !== String(base)) || variants[0]
  const revenue = sum(selected, 'revenue')
  const cost = sum(selected, 'total_cost')
  const profit = (cents(revenue) - cents(cost)) / 100
  const accounts = (accountRows || []).map(row => ({
    category: clean(row.category) || 'Other',
    account: clean(row.account) || 'Unspecified',
    count: Number(row.transaction_count || 0),
    cost: cents(row.net_cost) / 100,
  })).sort((a,b) => a.category.localeCompare(b.category) || Math.abs(b.cost) - Math.abs(a.cost) || a.account.localeCompare(b.account))
  const categories = [
    ['Materials', 'materials'], ['Labor', 'labor'], ['Overhead', 'overhead'], ['Other / unmapped', 'other_cost']
  ].map(([label, field]) => ({ label, field, cost: sum(selected, field) }))
    .filter(row => row.cost !== 0 || accounts.some(a => a.category === (row.field === 'other_cost' ? 'Other' : row.label)))
    .map(row => ({ ...row, share: cost === 0 ? null : row.cost / cost * 100 }))
  return {
    label: preferred.label,
    preferredKey: preferred.key,
    projectName: preferred.projectName || preferred.label,
    projectNameSource: preferred.projectName ? 'Reference Data' : 'QuickBooks',
    count, revenue, cost, profit,
    margin: revenue === 0 ? null : profit / revenue * 100,
    firstDate: selected.map(row => row.first_transaction_date).filter(Boolean).sort()[0],
    lastDate: selected.map(row => row.last_transaction_date).filter(Boolean).sort().at(-1),
    variants, categories, accounts,
    accountsMatch: accountRows == null ? null : accounts.reduce((total, row) => total + cents(row.cost), 0) === cents(cost),
    categoriesMatch: categories.reduce((total, row) => total + cents(row.cost), 0) === cents(cost),
  }
}

// The group comes from the selected SOF's uploaded QuickBooks transactions, not the
// counterparty/vendor name. Do not label an unclassified transaction as a project group.
export function usableQbGroup(row) {
  return reportText(row?.project_group)
}

export function reportText(value) {
  const text = String(value ?? '').trim()
  return /^(?:unclassified|unassigned|unknown|unspecified|n\/?a|none|null|undefined|not available|not recorded|[-–—]+)$/i.test(text) ? '' : text
}

export function financialRows(report) {
  const share = value => report.revenue === 0 ? null : value / report.revenue * 100
  return [
    { label: 'Recorded revenue', amount: report.revenue, share: share(report.revenue), remark: report.revenue === 0 ? 'No net revenue recorded.' : report.revenue < 0 ? 'Net revenue adjustments exceed recorded sales.' : 'Revenue recorded in QuickBooks.' },
    { label: 'Total cost', amount: report.cost, share: share(report.cost), remark: report.cost > report.revenue ? 'Recorded costs exceed revenue.' : report.cost === report.revenue ? 'Recorded costs equal revenue.' : 'Recorded costs are below revenue.' },
    { label: report.profit < 0 ? 'Gross loss' : 'Gross profit', amount: report.profit, share: share(report.profit), result: true, remark: report.profit < 0 ? 'The recorded project costs exceed revenue, resulting in a gross loss.' : report.profit > 0 ? 'Recorded revenue exceeds project costs, resulting in a gross profit.' : 'Recorded revenue and costs are equal.' },
  ]
}

export function costAnalysisRows(report) {
  const largest = Math.max(0, ...report.categories.map(row => row.cost))
  return report.categories.map(row => ({
    ...row,
    revenueShare: report.revenue === 0 ? null : row.cost / report.revenue * 100,
    remark: row.cost < 0 ? 'Net credit / adjustment.' : row.cost === 0 ? 'Recorded entries net to zero.' : row.cost === largest ? 'Largest recorded cost category.' : 'Recorded project cost.',
  }))
}
