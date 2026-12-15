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
    projectName: clean(row.project_name),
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
  const value = String(row?.project_group ?? '').trim()
  return value && !/^(unclassified|unassigned|unknown|n\/a|none|-+)$/i.test(value) ? value : ''
}
