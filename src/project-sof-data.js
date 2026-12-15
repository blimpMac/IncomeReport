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
  const ledgerCost = sum(selected, 'total_cost')
  const ledgerProfit = (cents(revenue) - cents(ledgerCost)) / 100
  const ledgerAccounts = (accountRows || []).map(row => ({
    category: clean(row.category) || 'Other',
    account: clean(row.account) || 'Unspecified',
    count: Number(row.transaction_count || 0),
    cost: cents(row.net_cost) / 100,
  })).sort((a,b) => a.category.localeCompare(b.category) || Math.abs(b.cost) - Math.abs(a.cost) || a.account.localeCompare(b.account))
  // The importer currently puts explicitly named Other Income/Loss in Other.
  // Separate it only when the detailed ledger accounts reconcile to the summary.
  const reconciled = accountRows != null && ledgerAccounts.reduce((total, row) => total + cents(row.cost), 0) === cents(ledgerCost)
  const otherIncomeAccounts = reconciled ? ledgerAccounts.filter(row => row.category === 'Other' && isOtherIncomeAccount(row.account)) : []
  const otherIncome = otherIncomeAccounts.length ? -otherIncomeAccounts.reduce((total, row) => total + cents(row.cost), 0) / 100 : null
  const accounts = ledgerAccounts.filter(row => !otherIncomeAccounts.includes(row))
  const cost = (cents(ledgerCost) + cents(otherIncome)) / 100
  const profit = (cents(revenue) - cents(cost)) / 100
  const categories = [
    ['Materials', 'materials'], ['Labor', 'labor'], ['Overhead', 'overhead'], ['Other / unmapped', 'other_cost']
  ].map(([label, field]) => ({ label, field, cost: field === 'other_cost' ? (cents(sum(selected, field)) + cents(otherIncome)) / 100 : sum(selected, field) }))
    .filter(row => row.cost !== 0 || accounts.some(a => a.category === (row.field === 'other_cost' ? 'Other' : row.label)))
    .map(row => ({ ...row, share: cost === 0 ? null : row.cost / cost * 100 }))
  return {
    label: preferred.label,
    preferredKey: preferred.key,
    projectName: preferred.projectName || preferred.label,
    projectNameSource: preferred.projectName ? 'Reference Data' : 'QuickBooks',
    count, revenue, cost, profit, ledgerCost, ledgerProfit, otherIncome,
    netIncome: otherIncome == null ? null : ledgerProfit,
    otherIncomeNames: otherIncomeAccounts.map(row => row.account),
    margin: revenue === 0 ? null : profit / revenue * 100,
    firstDate: selected.map(row => row.first_transaction_date).filter(Boolean).sort()[0],
    lastDate: selected.map(row => row.last_transaction_date).filter(Boolean).sort().at(-1),
    variants, categories, accounts,
    accountsMatch: accountRows == null ? null : reconciled && accounts.reduce((total, row) => total + cents(row.cost), 0) === cents(cost),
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
  const rows = [
    { label: 'Recorded revenue', amount: report.revenue, share: share(report.revenue), remark: report.revenue === 0 ? 'No net revenue recorded.' : report.revenue < 0 ? 'Net revenue adjustments exceed recorded sales.' : 'Revenue recorded in QuickBooks.' },
    { label: 'Total cost', amount: report.cost, share: share(report.cost), remark: report.cost > report.revenue ? 'Recorded costs exceed revenue.' : report.cost === report.revenue ? 'Recorded costs equal revenue.' : 'Recorded costs are below revenue.' },
    { label: report.profit < 0 ? 'Gross loss' : 'Gross profit', amount: report.profit, share: share(report.profit), result: true, remark: report.profit < 0 ? 'The recorded project costs exceed revenue, resulting in a gross loss.' : report.profit > 0 ? 'Recorded revenue exceeds project costs, resulting in a gross profit.' : 'Recorded revenue and costs are equal.' },
  ]
  if (report.otherIncome != null) {
    rows.push({ label: 'Other income', amount: report.otherIncome, share: share(report.otherIncome), remark: 'Separately identified Other Income account in the uploaded ledger.' })
    rows.push({ label: 'Net income (recorded)', amount: report.netIncome, share: share(report.netIncome), result: true, remark: 'Gross profit / loss plus separately recorded other income.' })
  }
  return rows
}

export function costAnalysisRows(report) {
  const largest = Math.max(0, ...report.categories.map(row => row.cost))
  return report.categories.map(row => ({
    ...row,
    revenueShare: report.revenue === 0 ? null : row.cost / report.revenue * 100,
    remark: row.cost < 0 ? 'Net credit / adjustment.' : row.cost === 0 ? 'Recorded entries net to zero.' : row.cost === largest ? 'Largest recorded cost category.' : 'Recorded project cost.',
  }))
}


export function isOtherIncomeAccount(value) {
  return /^other income(?:\s*\/\s*loss)?$/i.test(String(value ?? '').trim())
}

export function buildAnnualActuals(report, periodRows) {
  const cents = value => Math.round(Number(value || 0) * 100)
  const amount = value => cents(value) / 100
  const add = (rows, field) => rows.reduce((total, row) => total + cents(row[field]), 0)
  const knownIncomeNames = new Set(report.otherIncomeNames || [])
  const periods = periodRows.filter(row => Number(row.transaction_count) > 0).map(row => {
    const accounts = Array.isArray(row.accounts) ? row.accounts : []
    const ledgerCost = ['materials','labor','overhead','other'].reduce((total, field) => total + cents(row[field]), 0)
    const otherIncome = report.otherIncome == null ? null : -accounts.filter(a => knownIncomeNames.has(a.account)).reduce((total, a) => total + cents(a.value), 0) / 100
    const cost = (ledgerCost + cents(otherIncome)) / 100
    const revenue = amount(row.revenue)
    return { year: String(row.year), count: Number(row.transaction_count), revenue, cost, profit: (cents(revenue) - cents(cost)) / 100,
      materials: amount(row.materials), labor: amount(row.labor), overhead: amount(row.overhead), other: (cents(row.other) + cents(otherIncome)) / 100,
      otherIncome, netIncome: otherIncome == null ? null : (cents(revenue) - ledgerCost) / 100,
      accounts: accounts.filter(a => !knownIncomeNames.has(a.account)) }
  }).sort((a,b) => a.year.localeCompare(b.year))
  if (!periods.length || periods.reduce((total, row) => total + row.count, 0) !== report.count || add(periods,'revenue') !== cents(report.revenue) || add(periods,'cost') !== cents(report.cost) || (report.otherIncome != null && add(periods,'otherIncome') !== cents(report.otherIncome))) return null
  return periods
}

export function savedCostComparison(report, estimate) {
  if (!estimate) return null
  const round = value => Math.round(value * 100) / 100
  const definitions = [['Materials','materials','estimated_materials'],['Labor','labor','estimated_labor'],['Overhead','overhead','estimated_overhead']]
  // The existing editor stores blank and zero estimates identically.
  // Show only positive estimates; zero saved progress is also ambiguous.
  const progress = Number(estimate.progress_pct)
  const hasProgress = Number.isFinite(progress) && progress > 0 && progress <= 100
  const rows = definitions.flatMap(([label,field,column]) => {
    const budget = Number(estimate[column])
    if (!Number.isFinite(budget) || budget <= 0) return []
    const actual = report.categories.find(row => row.field === field)?.cost ?? 0
    const target = hasProgress ? round(budget * progress / 100) : budget
    const variance = round(target - actual)
    return [{ label, budget, target, actual, variance, variancePct: target > 0 ? variance / target * 100 : null }]
  })
  if (!rows.length) return null
  const fields = ['budget','target','actual','variance']
  const totals = Object.fromEntries(fields.map(field => [field,round(rows.reduce((sum,row) => sum + row[field],0))]))
  totals.variancePct = totals.target > 0 ? totals.variance / totals.target * 100 : null
  return { rows, totals, progress: hasProgress ? progress : null, showVariancePct: rows.every(row => row.variancePct != null) && totals.variancePct != null }
}


export function accountYearColumns(report, periods) {
  if (!report.accountsMatch || periods.length < 2 || !report.accounts.length) return []
  // The yearly RPC groups by account name. A duplicate name across different
  // categories cannot safely be allocated to its individual category rows.
  if (new Set(report.accounts.map(row => row.account)).size !== report.accounts.length) return []
  const cents = value => Math.round(Number(value || 0) * 100)
  const known = new Set(report.accounts.map(row => row.account))
  const columns = []
  for (const period of periods) {
    const amounts = new Map()
    for (const row of period.accounts) {
      if (amounts.has(row.account) || !known.has(row.account)) return []
      amounts.set(row.account, cents(row.value))
    }
    if ([...amounts.values()].reduce((total, amount) => total + amount, 0) !== cents(period.cost)) return []
    columns.push({ year: period.year, amounts })
  }
  if (report.accounts.some(row => columns.reduce((sum,column) => sum + (column.amounts.get(row.account) ?? 0),0) !== cents(row.cost))) return []
  return columns
}
