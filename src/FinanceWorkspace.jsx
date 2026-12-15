import React, { useEffect, useMemo, useRef, useState } from 'react'
import { money, number, normalizeSof, shortDate, supabase } from './lib.js'
import ProjectSofReport from './ProjectSofReport.jsx'

const monthName = value => value ? new Date(`${value}-01T00:00:00`).toLocaleDateString('en-PH', { month: 'short', year: 'numeric' }) : '—'
const categoryName = value => {
  const key = String(value || '').toUpperCase().replace(/[\s_-]+/g, '')
  if (key.includes('SUPPLY')) return 'Supply'
  if (key.includes('SERVIC')) return 'Service'
  if (key.includes('CIVIL')) return 'Civil'
  if (key.includes('EWORK')) return 'Eworks'
  if (!key || key === 'ALLTRANSACTIONS' || key === 'PROJECT') return 'Uncategorized'
  return value || 'Uncategorized'
}
const txCost = row => ['Materials', 'Labor', 'Overhead', 'Other'].includes(row.category) ? Number(row.debit || 0) - Number(row.credit || 0) : 0

function Shell({ children }) {
  return <div className="app-page"><main className="app-page-main workspace-content">{children}</main></div>
}

function Card({ title, note, children, className = '' }) {
  return <section className={`min-w-0 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm ${className}`}><div className="mb-4"><h2 className="font-semibold text-slate-900">{title}</h2>{note && <p className="mt-1 text-xs text-slate-500">{note}</p>}</div>{children}</section>
}

const monitorMoney = value => `₱${Number(value || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const COMPANY_OPTIONS = ['Greenlight Power Inc.', 'Gemcor (Greenmetal Electric)']
const NO_MONTHS = []
const projectNameForSof = (row, references) => {
  const sofKey = String(row?.sof_key || '').trim()
  const sofBase = String(row?.sof_base || '').trim()
  const ref = references.find(item => sofKey && String(item.sof_key || '').trim() === sofKey)
    || references.find(item => sofBase && String(item.sof_base || '').trim() === sofBase)
  return String(ref?.project_name || '').replace(/\s+/g, ' ').trim()
}


const OVERVIEW_CHART_COLORS = ['#16876f', '#477b9a', '#5b6cf9', '#23b7a4', '#f3a24f', '#ef6b73']

function compactChartMoney(value) {
  const amount = Number(value || 0)
  const absolute = Math.abs(amount)
  const divisor = absolute >= 1e9 ? 1e9 : absolute >= 1e6 ? 1e6 : absolute >= 1e3 ? 1e3 : 1
  const suffix = divisor === 1e9 ? 'B' : divisor === 1e6 ? 'M' : divisor === 1e3 ? 'k' : ''
  return (amount < 0 ? '-₱' : '₱') + (absolute / divisor).toLocaleString('en-PH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: suffix ? 1 : 0,
  }) + suffix
}

function OverviewTrendChart({ rows, loading, yearLabel, showYear }) {
  const [hoveredIndex, setHoveredIndex] = useState(-1)
  const [tooltipLeft, setTooltipLeft] = useState(0)
  const [visibleSeries, setVisibleSeries] = useState({ income:true, expenses:true, net:true })
  const shellRef = useRef(null)
  const data = rows || []
  const width = Math.max(720, data.length * 62 + 80)
  const height = 252
  const left = 60
  const right = 16
  const top = 18
  const bottom = showYear ? 48 : 38
  const plotWidth = width - left - right
  const plotHeight = height - top - bottom
  const groupWidth = data.length ? plotWidth / data.length : plotWidth
  const highest = Math.max(0, ...data.flatMap(row => [
    Number(row.revenue || 0),
    Number(row.total_cost || 0),
    Number(row.gross_profit || 0),
  ]))
  const lowest = Math.min(0, ...data.flatMap(row => [Number(row.revenue || 0), Number(row.total_cost || 0), Number(row.gross_profit || 0)]))
  const rawStep = Math.max(1, (highest - lowest) / 4)
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)))
  const normalizedStep = rawStep / magnitude
  const step = (normalizedStep <= 1 ? 1 : normalizedStep <= 2 ? 2 : normalizedStep <= 2.5 ? 2.5 : normalizedStep <= 5 ? 5 : 10) * magnitude
  const yMin = Math.floor(lowest / step) * step
  const calculatedMax = Math.ceil(highest / step) * step
  const yMax = calculatedMax <= yMin ? yMin + step : calculatedMax
  const y = value => top + ((yMax - value) / (yMax - yMin)) * plotHeight
  const zeroY = y(0)
  const tickCount = Math.max(1, Math.round((yMax - yMin) / step))
  const ticks = Array.from({ length: tickCount + 1 }, (_, index) => yMin + index * step)
  const barWidth = Math.min(16, Math.max(5, groupWidth * 0.25))
  const netPoints = data.map((row, index) => {
    const cx = left + groupWidth * (index + 0.5)
    return cx + ',' + y(Number(row.gross_profit || 0))
  }).join(' ')

  const updateHover = event => {
    const svgRect = event.currentTarget.getBoundingClientRect()
    if (!svgRect.width || !data.length) return
    const viewX = ((event.clientX - svgRect.left) / svgRect.width) * width
    const index = Math.floor((viewX - left) / groupWidth)
    if (index < 0 || index >= data.length) {
      setHoveredIndex(-1)
      return
    }
    setHoveredIndex(index)
    const shellRect = shellRef.current?.getBoundingClientRect()
    if (shellRect) {
      const halfTip = Math.min(112, Math.max(0, shellRect.width / 2 - 8))
      setTooltipLeft(Math.max(halfTip, Math.min(shellRect.width - halfTip, event.clientX - shellRect.left)))
    }
  }

  const focusMonth = index => {
    setHoveredIndex(index)
    const shellWidth = shellRef.current?.clientWidth || 0
    setTooltipLeft(shellWidth / 2)
  }

  return <section className="finance-overview-card">
    <div className="finance-overview-heading">
      <div>
        <h2>Revenue vs total cost</h2>
        <p>Monthly revenue, total cost, and gross profit · {yearLabel}</p>
      </div>
      <div className="finance-overview-legend" role="group" aria-label="Toggle chart series">
        {[
          ['income','Revenue'],['expenses','Total cost'],['net','Gross profit'],
        ].map(([key,label]) => <button type="button" key={key}
          className={!visibleSeries[key] ? 'is-muted' : ''}
          aria-pressed={visibleSeries[key]}
          onClick={() => setVisibleSeries(current => ({...current,[key]:!current[key]}))}>
          <i className={key} />{label}
        </button>)}
      </div>
    </div>
    {loading ? <p className="monitor-empty">Loading monthly totals…</p> : data.length ? <div className="finance-overview-chart-shell" ref={shellRef}>
      <div className="finance-overview-chart-scroll">
        <div className="finance-overview-axis-title">Amount (PHP)</div>
        <svg
          className="finance-overview-trend-svg"
          width={width}
          height={height}
          viewBox={'0 0 ' + width + ' ' + height}
          role="img"
          aria-label={'Monthly revenue, total cost, and gross profit for ' + yearLabel}
          onPointerMove={updateHover}
          onPointerDown={updateHover}
          onPointerLeave={() => setHoveredIndex(-1)}
        >
          {hoveredIndex >= 0 && <rect
            x={left + groupWidth * hoveredIndex}
            y={top}
            width={groupWidth}
            height={plotHeight}
            rx="6"
            fill="var(--finance-border)"
            opacity=".28"
          />}
          {ticks.map((tick, index) => <g key={'tick-' + index}>
            <line
              x1={left}
              x2={width - right}
              y1={y(tick)}
              y2={y(tick)}
              stroke="var(--finance-border)"
              strokeWidth="1"
              strokeDasharray={index === 0 ? undefined : '2 4'}
            />
            <text className="finance-overview-axis-label" x={left - 8} y={y(tick) + 4} textAnchor="end">{compactChartMoney(tick)}</text>
          </g>)}
          <line x1={left} x2={width - right} y1={zeroY} y2={zeroY} stroke="var(--finance-muted)" strokeWidth="1" opacity=".6" />
          {data.map((row, index) => {
            const cx = left + groupWidth * (index + 0.5)
            const revenue = Number(row.revenue || 0)
            const expenses = Number(row.total_cost || 0)
            const net = Number(row.gross_profit || 0)
            const revenueY = y(revenue)
            const expenseY = y(expenses)
            const revenueTop = Math.min(zeroY, revenueY)
            const expenseTop = Math.min(zeroY, expenseY)
            const revenueHeight = Math.abs(zeroY - revenueY)
            const expenseHeight = Math.abs(zeroY - expenseY)
            const date = new Date(row.month + '-01T00:00:00')
            const monthText = date.toLocaleDateString('en-PH', { month: 'short' })
            const yearText = date.getFullYear()
            return <g
              key={row.month}
              tabIndex={0}
              role="img"
              aria-label={monthName(row.month) + ': revenue ' + monitorMoney(revenue) + ', total cost ' + monitorMoney(expenses) + ', gross profit ' + monitorMoney(net)}
              onFocus={() => focusMonth(index)}
              onBlur={() => setHoveredIndex(-1)}
            >
              <title>{monthName(row.month)} · Revenue {monitorMoney(revenue)} · Total cost {monitorMoney(expenses)} · Gross profit {monitorMoney(net)}</title>
              {visibleSeries.income && revenueHeight > 0 && <rect
                x={cx - barWidth - 2}
                y={revenueTop}
                width={barWidth}
                height={Math.max(1, revenueHeight)}
                rx="3"
                fill={revenue < 0 ? '#bd6670' : '#16876f'}
              />}
              {visibleSeries.expenses && expenseHeight > 0 && <rect
                x={cx + 2}
                y={expenseTop}
                width={barWidth}
                height={Math.max(1, expenseHeight)}
                rx="3"
                fill={expenses < 0 ? '#bd6670' : '#477b9a'}
              />}
              <text className="finance-overview-month-label" x={cx} y={height - (showYear ? 19 : 10)} textAnchor="middle">{monthText}</text>
              {showYear && <text className="finance-overview-year-label" x={cx} y={height - 5} textAnchor="middle">{yearText}</text>}
            </g>
          })}
          {visibleSeries.net && data.length > 1 && <polyline
            points={netPoints}
            fill="none"
            stroke="var(--finance-ink)"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />}
          {visibleSeries.net && data.map((row, index) => {
            const cx = left + groupWidth * (index + 0.5)
            const net = Number(row.gross_profit || 0)
            return <circle
              key={'net-' + row.month}
              cx={cx}
              cy={y(net)}
              r={hoveredIndex === index ? 4 : 2.8}
              fill="var(--finance-ink)"
              stroke="var(--eworks-surface, #fff)"
              strokeWidth="1"
              pointerEvents="none"
            />
          })}
        </svg>
        <div className="finance-overview-axis-footer">Reporting month</div>
      </div>
      {hoveredIndex >= 0 && data[hoveredIndex] && <div className="finance-overview-tooltip" style={{ left: tooltipLeft + 'px' }}>
        <b>{monthName(data[hoveredIndex].month)}</b>
        <div><span>Revenue</span><strong>{monitorMoney(data[hoveredIndex].revenue)}</strong></div>
        <div><span>Total cost</span><strong>{monitorMoney(data[hoveredIndex].total_cost)}</strong></div>
        <div><span>Gross profit</span><strong>{monitorMoney(data[hoveredIndex].gross_profit)}</strong></div>
      </div>}
    </div> : <p className="monitor-empty">No monthly data for this selection.</p>}
  </section>
}


const DIVISION_SERIES = [
  { key:'Supply', label:'Supply', color:'#16876f' },
  { key:'Eworks', label:'E-WORKS', color:'#477b9a' },
  { key:'Civilworks', label:'Civil Works', color:'#5b6cf9' },
  { key:'Service', label:'Service', color:'#f3a24f' },
]

function MonthlyDivisionSofChart({ rows, months, loading, error, periodLabel, showYear }) {
  const countsByMonth = new Map()
  for (const row of rows || []) {
    const key = String(row.month || '').slice(0, 7)
    if (!key) continue
    if (!countsByMonth.has(key)) countsByMonth.set(key, {})
    countsByMonth.get(key)[row.division] = Number(row.sof_count || 0)
  }
  const data = (months || []).map(month => ({
    month,
    counts: Object.fromEntries(DIVISION_SERIES.map(series => [series.key, Number(countsByMonth.get(month)?.[series.key] || 0)])),
  }))
  const width = Math.max(760, data.length * 82 + 80)
  const height = 276
  const left = 48
  const right = 18
  const top = 18
  const bottom = showYear ? 48 : 38
  const plotWidth = width - left - right
  const plotHeight = height - top - bottom
  const groupWidth = data.length ? plotWidth / data.length : plotWidth
  const highest = Math.max(0, ...data.flatMap(row => DIVISION_SERIES.map(series => row.counts[series.key])))
  const yMax = Math.max(4, Math.ceil(highest / 4) * 4)
  const y = value => top + ((yMax - value) / yMax) * plotHeight
  const ticks = Array.from({ length: 5 }, (_, index) => yMax * index / 4)
  const clusterWidth = Math.min(62, groupWidth * 0.78)
  const gap = 3
  const barWidth = Math.max(3, (clusterWidth - gap * (DIVISION_SERIES.length - 1)) / DIVISION_SERIES.length)

  return <section className="finance-overview-card">
    <div className="finance-overview-heading">
      <div><h2>Monthly SOFs by division</h2><p>Distinct SOFs / projects per month · {periodLabel}</p></div>
      <div className="finance-division-legend" aria-label="Division chart legend">
        {DIVISION_SERIES.map(series => <span key={series.key}><i style={{ background:series.color }} />{series.label}</span>)}
      </div>
    </div>
    {loading ? <p className="monitor-empty">Loading monthly division counts…</p>
      : error ? <p className="monitor-empty" role="alert">Unable to load monthly division counts: {error}</p>
      : data.length ? <div className="finance-overview-chart-scroll">
        <div className="finance-overview-axis-title">Number of SOFs / projects</div>
        <svg className="finance-division-bar-svg" width={width} height={height}
          viewBox={'0 0 ' + width + ' ' + height} role="img"
          aria-label={'Monthly distinct SOF counts for Supply, E-WORKS, Civil Works, and Service · ' + periodLabel}>
          {ticks.map((tick, index) => <g key={'division-tick-' + index}>
            <line x1={left} x2={width - right} y1={y(tick)} y2={y(tick)}
              stroke="var(--finance-border)" strokeWidth="1" strokeDasharray={index === 0 ? undefined : '2 4'} />
            <text className="finance-overview-axis-label" x={left - 8} y={y(tick) + 4} textAnchor="end">{Math.round(tick)}</text>
          </g>)}
          <line x1={left} x2={width - right} y1={y(0)} y2={y(0)} stroke="var(--finance-muted)" strokeWidth="1" opacity=".6" />
          {data.map((row, index) => {
            const groupLeft = left + groupWidth * index + (groupWidth - clusterWidth) / 2
            const date = new Date(row.month + '-01T00:00:00')
            const monthText = date.toLocaleDateString('en-PH', { month:'short' })
            const yearText = date.getFullYear()
            return <g key={row.month}>
              {DIVISION_SERIES.map((series, seriesIndex) => {
                const value = row.counts[series.key]
                const barHeight = Math.max(1, plotHeight * value / yMax)
                const barY = value > 0 ? y(value) : y(0) - 1
                const x = groupLeft + seriesIndex * (barWidth + gap)
                return <rect key={series.key} x={x} y={barY}
                  width={barWidth} height={barHeight} rx="2.5" fill={series.color}>
                  <title>{monthName(row.month)} · {series.label}: {number(value)} SOFs / projects</title>
                </rect>
              })}
              <text className="finance-overview-month-label" x={left + groupWidth * (index + .5)}
                y={height - (showYear ? 19 : 10)} textAnchor="middle">{monthText}</text>
              {showYear && <text className="finance-overview-year-label" x={left + groupWidth * (index + .5)}
                y={height - 5} textAnchor="middle">{yearText}</text>}
            </g>
          })}
        </svg>
        <div className="finance-overview-axis-footer">Reporting month</div>
      </div> : <p className="monitor-empty">No monthly SOF counts are available for this selection.</p>}
  </section>
}

function OverviewCategoryChart({ rows, mode, onModeChange, loading, periodLabel }) {
  const [activeSlice, setActiveSlice] = useState('')
  const positiveRows = (rows || []).filter(row => Number(row.value || 0) > 0)
  const total = positiveRows.reduce((sum, row) => sum + Number(row.value || 0), 0)
  let cumulative = 0
  const slices = positiveRows.map((row, index) => {
    const percentage = total ? Number(row.value) / total * 100 : 0
    const slice = {
      ...row,
      percentage,
      dash: Math.max(0, percentage - 0.5),
      offset: 25 - cumulative,
      color: OVERVIEW_CHART_COLORS[index % OVERVIEW_CHART_COLORS.length],
    }
    cumulative += percentage
    return slice
  })

  return <section className="finance-overview-card">
    <div className="finance-overview-heading finance-overview-category-heading">
      <div>
        <h2>By category</h2>
        <p>{periodLabel} · {mode === 'revenue' ? 'Revenue by SOF / project' : 'Expenses by cost type'}</p>
      </div>
      <div className="finance-overview-segmented" role="group" aria-label="Category type">
        <button type="button" aria-pressed={mode === 'revenue'} onClick={() => onModeChange('revenue')}>Revenue</button>
        <button type="button" aria-pressed={mode === 'cost'} onClick={() => onModeChange('cost')}>Expenses</button>
      </div>
    </div>
    {loading ? <p className="monitor-empty">Loading category totals…</p> : <div className="finance-overview-donut-row">
      <div className="finance-overview-donut-wrap">
        <svg className="finance-overview-donut" viewBox="0 0 42 42" role="img" aria-label={mode === 'revenue' ? 'Revenue share by SOF or project' : 'Expense share by cost type'}>
          <circle cx="21" cy="21" r="15.9155" fill="none" stroke="var(--finance-border)" strokeWidth="6" />
          {slices.map((slice, index) => <circle
            key={slice.key || slice.label}
            cx="21"
            cy="21"
            r="15.9155"
            fill="none"
            stroke={slice.color}
            strokeWidth={activeSlice === slice.key ? '8' : '6'}
            pathLength="100"
            strokeDasharray={slice.dash + ' ' + (100 - slice.dash)}
            strokeDashoffset={slice.offset}
            opacity={!activeSlice || activeSlice === slice.key ? 1 : .35}
            onPointerEnter={() => setActiveSlice(slice.key)}
            onPointerLeave={() => setActiveSlice('')}
          />)}
          <text className="finance-overview-donut-total" x="21" y="20.5" textAnchor="middle">{activeSlice ? compactChartMoney(positiveRows.find(row => row.key === activeSlice)?.value) : compactChartMoney(total)}</text>
          <text className="finance-overview-donut-caption" x="21" y="26" textAnchor="middle">{activeSlice ? (positiveRows.find(row => row.key === activeSlice)?.label || 'SELECTED').slice(0,11).toUpperCase() : mode === 'revenue' ? 'REVENUE' : 'COSTS'}</text>
        </svg>
      </div>
      <div className="finance-overview-category-list">
        {(rows || []).length ? rows.map((row, index) => {
          const value = Number(row.value || 0)
          const percentage = value > 0 && total ? (value / total * 100).toFixed(0) + '%' : value < 0 ? 'Credit' : '0%'
          const color = value < 0 ? '#bd6670' : OVERVIEW_CHART_COLORS[index % OVERVIEW_CHART_COLORS.length]
          return <button type="button" className={'finance-overview-category-item' + (activeSlice === row.key ? ' is-active' : '')}
            key={row.key || row.label} aria-pressed={activeSlice === row.key}
            onPointerEnter={() => setActiveSlice(row.key)} onPointerLeave={() => setActiveSlice('')}
            onFocus={() => setActiveSlice(row.key)} onBlur={() => setActiveSlice('')}>
            <i className="finance-overview-category-swatch" style={{ backgroundColor: color }} />
            <span className="finance-overview-category-copy">
              <strong title={row.label}>{row.label}</strong>
              {row.detail && <small>{row.detail}</small>}
            </span>
            <span className="finance-overview-category-value">
              <b>{percentage}</b>
              <small>{monitorMoney(value)}</small>
            </span>
          </button>
        }) : <p className="monitor-empty">No {mode === 'revenue' ? 'income' : 'expense'} categories for this period.</p>}
      </div>
    </div>}
    {!loading && (rows || []).some(row => Number(row.value || 0) < 0) && <p className="finance-overview-credit-note">Negative balances are shown as credits and are not included in the positive-share ring.</p>}
  </section>
}

function useMonths(company = 'Greenlight Power Inc.') {
  const [months, setMonths] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let active = true
    // Reporting periods come from upload metadata, not a full scan of the
    // transaction view. This avoids loading thousands of transaction rows
    // just to populate the Year/Month selectors.
    const loadMonths = async () => {
      setMonths([])
      setLoading(true)
      setError('')
      try {
        const uploads = []
        const pageSize = 100
        for (let offset = 0; ; offset += pageSize) {
          const { data, error: queryError } = await supabase.from('income_qb_uploads')
            .select('detected_min_date,detected_max_date,status')
            .eq('status', 'ready')
            .eq('company', company)
            .order('created_at', { ascending: true })
            .range(offset, offset + pageSize - 1)
          if (queryError) throw queryError
          uploads.push(...(data || []))
          if (!data || data.length < pageSize) break
        }
        if (!active) return
        const available = new Set()
        for (const upload of uploads) {
          const start = upload.detected_min_date?.slice(0, 7)
          const end = upload.detected_max_date?.slice(0, 7)
          if (!start || !end) continue
          let cursor = new Date(`${start}-01T00:00:00`)
          const last = new Date(`${end}-01T00:00:00`)
          while (cursor <= last) {
            available.add(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`)
            cursor.setMonth(cursor.getMonth() + 1)
          }
        }
        setMonths([...available].sort().reverse())
        setError('')
      } catch (queryError) {
        if (active) setError(queryError?.message || 'Unable to load reporting periods.')
      } finally {
        if (active) setLoading(false)
      }
    }
    loadMonths()
    return () => { active = false }
  }, [company])
  return { months, error, loading }
}

function MainDashboard() {
  const [company, setCompany] = useState('Greenlight Power Inc.')
  const { months, error: monthsError } = useMonths(company)
  const [projectReferences, setProjectReferences] = useState([])
  const years = useMemo(() => [...new Set(months.map(value => value.slice(0, 4)))], [months])
  const [year, setYear] = useState('')
  const [month, setMonth] = useState('')
  const [monitorCategory, setMonitorCategory] = useState('all')
  const [reports, setReports] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [divisionCountRows, setDivisionCountRows] = useState([])
  const [divisionCountLoading, setDivisionCountLoading] = useState(false)
  const [divisionCountError, setDivisionCountError] = useState('')
  const [chartCategory, setChartCategory] = useState('costs')

  useEffect(() => {
    if (years.length && year !== 'all' && !years.includes(year)) setYear(years[0])
    if (!years.length) setYear('')
  }, [years, year])

  const yearMonths = useMemo(
    () => year === 'all' ? months : months.filter(value => value.startsWith(year)),
    [months, year]
  )
  useEffect(() => {
    if (!month || (month !== '__year_total__' && !yearMonths.includes(month))) setMonth('__year_total__')
  }, [yearMonths, month])

  const selectedMonths = useMemo(() => [...yearMonths].reverse(), [yearMonths])

  const divisionMonths = useMemo(
    () => month === '__year_total__' ? selectedMonths : month ? [month] : selectedMonths,
    [month, selectedMonths]
  )

  useEffect(() => {
    let active = true
    if (!divisionMonths.length) {
      setDivisionCountRows([])
      setDivisionCountError('')
      setDivisionCountLoading(false)
      return () => { active = false }
    }
    const startDate = divisionMonths[0] + '-01'
    const [lastYear, lastMonth] = divisionMonths[divisionMonths.length - 1].split('-').map(Number)
    const endDate = new Date(Date.UTC(lastYear, lastMonth, 1)).toISOString().slice(0, 10)
    setDivisionCountLoading(true)
    setDivisionCountError('')
    supabase.rpc('income_monthly_division_sof_counts', {
      p_start_date: startDate, p_end_date: endDate, p_company: company,
    }).then(({ data, error: queryError }) => {
      if (!active) return
      if (queryError) throw queryError
      setDivisionCountRows(data || [])
    }).catch(queryError => {
      if (active) {
        setDivisionCountRows([])
        setDivisionCountError(queryError?.message || 'Unable to load monthly SOF counts.')
      }
    }).finally(() => {
      if (active) setDivisionCountLoading(false)
    })
    return () => { active = false }
  }, [divisionMonths, company])

  useEffect(() => {
    let active = true
    if (!selectedMonths.length) {
      setReports([])
      setError('')
      setLoading(false)
      return () => { active = false }
    }

    setReports([])
    setError('')
    setLoading(true)

    const loadReports = async () => {
      try {
        const nextReports = []
        // Keep aggregate calls sequential to avoid database statement timeouts.
        for (const reportMonth of selectedMonths) {
          const { data, error: reportError } = await supabase.rpc('income_financial_monitor_month', {
            p_month: reportMonth + '-01',
            p_company: company,
            p_category: monitorCategory,
          })
          if (!active) return
          if (reportError) throw reportError
          nextReports.push({
            month: reportMonth,
            ...(data?.report || {}),
            sof_rows: data?.sof_rows || [],
          })
        }
        if (!active) return
        setReports(nextReports)
        setError('')
      } catch (reportError) {
        if (active) setError(reportError?.message || 'Unable to load financial totals.')
      } finally {
        if (active) setLoading(false)
      }
    }

    loadReports()
    return () => { active = false }
  }, [selectedMonths, monitorCategory, company])

  const visibleReports = year === 'all' ? reports : reports.filter(row => row.month.startsWith(year))
  const annualTotal = month === '__year_total__'
    ? (() => {
        const totals = visibleReports.reduce((total, row) => {
          for (const key of ['revenue', 'materials', 'labor', 'overhead', 'other_cost', 'transaction_count']) {
            total[key] = Number(total[key] || 0) + Number(row[key] || 0)
          }
          return total
        }, { revenue: 0, materials: 0, labor: 0, overhead: 0, other_cost: 0, transaction_count: 0 })
        totals.total_cost = totals.materials + totals.labor + totals.overhead + totals.other_cost
        totals.gross_profit = totals.revenue - totals.total_cost
        totals.margin_pct = totals.revenue ? totals.gross_profit / totals.revenue * 100 : 0
        return totals
      })()
    : null

  const selected = month === '__year_total__'
    ? (visibleReports.length ? annualTotal : null)
    : reports.find(row => row.month === month) || null
  const problem = error || monthsError
  const selectedPeriodLabel = month === '__year_total__'
    ? (year === 'all' ? 'All available years' : year + ' total')
    : month ? monthName(month) : 'No report selected'

  // Aggregate by the complete SOF key so distinct SOFs sharing a numeric base
  // remain separate in the financial monitor.
  const selectedSofRows = useMemo(() => {
    const scopedReports = year === 'all' ? reports : reports.filter(row => row.month.startsWith(year))
    const source = month === '__year_total__'
      ? scopedReports.flatMap(row => row.sof_rows || [])
      : (reports.find(row => row.month === month)?.sof_rows || [])
    const grouped = new Map()

    for (const row of source) {
      const sofKey = String(row.sof_key || '').trim()
      const sofBase = String(row.sof_base || '').trim()
      const identity = sofKey || sofBase || 'UNASSIGNED'
      const key = JSON.stringify([identity, sofBase])
      const current = grouped.get(key) || {
        sof_key: sofKey || identity,
        sof_base: sofBase,
        sof_label: row.sof_label || (sofBase ? 'SOF ' + sofBase : 'Unassigned / no SOF'),
        transaction_count: 0,
        revenue: 0,
        materials: 0,
        labor: 0,
        overhead: 0,
        other_cost: 0,
      }
      for (const field of ['transaction_count', 'revenue', 'materials', 'labor', 'overhead', 'other_cost']) {
        current[field] += Number(row[field] || 0)
      }
      if (row.sof_label) current.sof_label = row.sof_label
      grouped.set(key, current)
    }

    return [...grouped.values()]
      .map(row => {
        row.total_cost = row.materials + row.labor + row.overhead + row.other_cost
        row.gross_profit = row.revenue - row.total_cost
        row.margin_pct = row.revenue ? row.gross_profit / row.revenue * 100 : null
        return row
      })
      .sort((a, b) => Math.abs(b.revenue) - Math.abs(a.revenue))
  }, [month, reports, year])

  useEffect(() => {
    let active = true
    const bases = [...new Set(selectedSofRows.map(row => String(row.sof_base || '').trim()).filter(Boolean))]
    const keys = [...new Set(selectedSofRows.map(row => String(row.sof_key || '').trim()).filter(Boolean))]
    if (!bases.length && !keys.length) { setProjectReferences([]); return () => { active = false } }
    const loadReferences = async () => {
      try {
        const rows = []
        const batches = []
        for (let i = 0; i < Math.max(bases.length, keys.length); i += 200) {
          const baseBatch = bases.slice(i, i + 200)
          const keyBatch = keys.slice(i, i + 200)
          const clauses = []
          if (baseBatch.length) clauses.push(supabase.from('income_reference_projects').select('id,sof_base,sof_key,sof_number,project_name,actual_pct,materials_budget,labor_budget,overhead_budget,project_status').in('sof_base', baseBatch))
          if (keyBatch.length) clauses.push(supabase.from('income_reference_projects').select('id,sof_base,sof_key,sof_number,project_name,actual_pct,materials_budget,labor_budget,overhead_budget,project_status').in('sof_key', keyBatch))
          batches.push(...clauses)
        }
        const results = await Promise.all(batches)
        const failed = results.find(result => result.error)
        if (failed) throw failed.error
        for (const result of results) rows.push(...(result.data || []))
        if (active) setProjectReferences([...new Map(rows.map(row => [row.id, row])).values()])
      } catch (error) {
        if (active) setProjectReferences([])
        console.error('Unable to load project names:', error)
      }
    }
    loadReferences()
    return () => { active = false }
  }, [selectedSofRows])

  const projectReferenceForSof = row => {
    const key = String(row.sof_key || '').trim()
    const base = String(row.sof_base || '').trim()
    const exact = projectReferences.find(item => key && String(item.sof_key || '').trim() === key)
    if (exact) return exact
    const matches = projectReferences.filter(item => base && String(item.sof_base || '').trim() === base && String(item.sof_number || '').trim() === base)
    return matches.length === 1 ? matches[0] : null
  }

  const chartReports = [...visibleReports].sort((a, b) => a.month.localeCompare(b.month))
  const costBreakdown = [
    ['Materials', selectedSofRows.reduce((sum, row) => sum + Number(row.materials || 0), 0)],
    ['Labor', selectedSofRows.reduce((sum, row) => sum + Number(row.labor || 0), 0)],
    ['Overhead', selectedSofRows.reduce((sum, row) => sum + Number(row.overhead || 0), 0)],
    ['Other costs', selectedSofRows.reduce((sum, row) => sum + Number(row.other_cost || 0), 0)],
  ]
  const revenueBySof = [...selectedSofRows]
    .filter(row => Number(row.revenue || 0) !== 0)
    .sort((a, b) => Math.abs(Number(b.revenue || 0)) - Math.abs(Number(a.revenue || 0)))
  const revenueBreakdown = revenueBySof.filter(row => Number(row.revenue || 0) > 0).slice(0, 5).map(row => ({
    key: row.sof_key,
    label: projectNameForSof(row, projectReferences) || row.sof_label || (row.sof_base ? 'SOF ' + row.sof_base : 'Unassigned'),
    detail: row.sof_base ? 'SOF ' + row.sof_base : row.sof_label,
    value: Number(row.revenue || 0),
  }))
  const remainingRevenue = revenueBySof.filter(row => Number(row.revenue || 0) > 0).slice(5).reduce((sum, row) => sum + Number(row.revenue || 0), 0)
  if (remainingRevenue > 0) revenueBreakdown.push({ key: 'other-sofs', label: 'Other SOFs', detail: 'Remaining projects', value: remainingRevenue })
  const revenueCredits = revenueBySof.filter(row => Number(row.revenue || 0) < 0).reduce((sum, row) => sum + Number(row.revenue || 0), 0)
  if (revenueCredits < 0) revenueBreakdown.push({ key: 'revenue-credits', label: 'Net credits', detail: 'Negative SOF revenue balances', value: revenueCredits })
  const costCategoryRows = costBreakdown
    .filter(([, value]) => Number(value || 0) !== 0)
    .map(([label, value]) => ({ key: label, label, value: Number(value || 0) }))
  const overviewCategoryRows = chartCategory === 'revenue'
    ? revenueBreakdown
    : costCategoryRows

  const activeSofRows = selectedSofRows.filter(row => String(row.sof_base || '').trim())
  const transactionCount = selectedSofRows.reduce((sum,row) => sum + Number(row.transaction_count || 0),0)
  const progressRows = selectedSofRows.map(row => {
    const reference = projectReferenceForSof(row)
    return {
      key:row.sof_key,
      label:projectNameForSof(row,projectReferences) || row.sof_label || (row.sof_base ? 'SOF '+row.sof_base : 'Unassigned'),
      sof:row.sof_base ? 'SOF '+row.sof_base : 'Unassigned',
      progress:reference?.actual_pct == null ? null : Math.max(0,Math.min(100,Number(reference.actual_pct))),
      status:reference?.project_status || '',
    }
  }).filter(row => row.progress != null)
  const averageProgress = progressRows.length
    ? progressRows.reduce((sum,row) => sum + row.progress,0) / progressRows.length
    : null
  const completedProjects = progressRows.filter(row => row.progress >= 100).length
  const topCostSofs = [...selectedSofRows]
    .filter(row => Number(row.total_cost || 0) > 0)
    .sort((a,b) => Number(b.total_cost || 0) - Number(a.total_cost || 0))
    .slice(0,5)
  const projectProgressRows = [...progressRows].sort((a,b) => b.progress-a.progress).slice(0,5)

  return <Shell>
    <div className="monitor-heading dashboard-heading">
      <div>
        <p className="monitor-eyebrow">E-WORKS · BUSINESS OVERVIEW</p>
        <h1>Overall dashboard</h1>
        <p>Company-wide financial performance, project delivery, and cost trends.</p>
      </div>
      <div className="monitor-period dashboard-filters">
        <label>Company
          <select value={company} onChange={event => { setCompany(event.target.value); setYear(''); setMonth('__year_total__') }}>
            {COMPANY_OPTIONS.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label>Year
          <select value={year} onChange={event => setYear(event.target.value)}>
            <option value="all">All years</option>
            {years.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label>Period
          <select value={month} onChange={event => setMonth(event.target.value)}>
            <option value="__year_total__">{year === 'all' ? 'All years total' : year + ' total'}</option>
            {yearMonths.map(value => <option key={value} value={value}>{monthName(value)}</option>)}
          </select>
        </label>
        <label>Category
          <select value={monitorCategory} onChange={event => setMonitorCategory(event.target.value)}>
            <option value="all">All categories</option>
            <option value="Eworks">Eworks</option>
            <option value="Supply">Supply</option>
            <option value="Service">Service</option>
            <option value="Civil">Civil</option>
          </select>
        </label>
      </div>
    </div>

    {problem && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{problem}</div>}

    <div className="dashboard-section-heading">
      <div><h2>Financial snapshot</h2><p>{selectedPeriodLabel} · {company}</p></div>
      <a href="#/sofbudget" className="dashboard-action-link">Open per-SOF budget tracker <span aria-hidden="true">↗</span></a>
    </div>
    <div className="monitor-metrics dashboard-kpis">
      <Metric label="Revenue" value={selected ? monitorMoney(selected.revenue) : '—'} note="QuickBooks income" tone="green" />
      <Metric label="Total cost" value={selected ? monitorMoney(selected.total_cost) : '—'} note="Materials, labor, overhead & other" tone="blue" />
      <Metric label="Gross profit" value={selected ? monitorMoney(selected.gross_profit) : '—'} note="Revenue less total cost" tone={Number(selected?.gross_profit || 0) < 0 ? 'red' : 'green'} />
      <Metric label="Gross margin" value={selected ? Number(selected.margin_pct || 0).toFixed(1) + '%' : '—'} note="Gross profit as % of revenue" tone={Number(selected?.margin_pct || 0) < 0 ? 'red' : 'green'} />
      <Metric label="Active SOFs" value={number(activeSofRows.length)} note="SOFs with transactions" tone="blue" />
      <Metric label="QuickBooks transactions" value={number(transactionCount)} note="Transactions in selected period" tone="green" />
    </div>

    <div className="finance-overview-grid dashboard-charts">
      <OverviewTrendChart
        rows={chartReports}
        loading={loading}
        yearLabel={year === 'all' ? 'All available years' : year || 'Selected year'}
        showYear={year === 'all'}
      />
      <OverviewCategoryChart
        rows={overviewCategoryRows}
        mode={chartCategory}
        onModeChange={setChartCategory}
        loading={loading}
        periodLabel={selectedPeriodLabel}
      />
    </div>

    <div className="dashboard-insight-grid">
      <section className="dashboard-insight-card">
        <div className="dashboard-card-heading">
          <div><h2>Project delivery progress</h2><p>Latest recorded completion for SOFs with project references.</p></div>
          <span className="dashboard-card-count">{number(progressRows.length)} tracked</span>
        </div>
        {progressRows.length > 0 && <div className="dashboard-progress-summary">
          <div><strong>{averageProgress == null ? '—' : averageProgress.toFixed(1) + '%'}</strong><span>Average progress</span></div>
          <div><strong>{number(completedProjects)}</strong><span>Completed projects</span></div>
          <div><strong>{number(progressRows.length - completedProjects)}</strong><span>Not yet completed</span></div>
        </div>}
        {loading ? <p className="monitor-empty">Loading project progress…</p> : projectProgressRows.length ? <div className="dashboard-progress-list">
          {projectProgressRows.map(row => <div className="dashboard-progress-row" key={row.key}>
            <div className="dashboard-progress-copy"><span title={row.label}>{row.label}</span><b>{row.progress.toFixed(1)}%</b></div>
            <div className="dashboard-progress-track"><i style={{width:row.progress+'%'}} /></div>
            <small>{row.sof}{row.status ? ' · '+row.status : ''}</small>
          </div>)}
        </div> : <p className="monitor-empty">Project progress data is not available for this period.</p>}
      </section>

      <section className="dashboard-insight-card">
        <div className="dashboard-card-heading">
          <div><h2>Highest total costs</h2><p>SOFs ranked by actual QuickBooks total cost.</p></div>
          <span className="dashboard-card-count">Top {number(topCostSofs.length)}</span>
        </div>
        {loading ? <p className="monitor-empty">Loading SOF costs…</p> : topCostSofs.length ? <div className="dashboard-cost-list">
          {topCostSofs.map((row,index) => {
            const label = projectNameForSof(row,projectReferences) || row.sof_label || (row.sof_base ? 'SOF '+row.sof_base : 'Unassigned')
            const max = Math.max(1,...topCostSofs.map(item => Number(item.total_cost || 0)))
            return <div className="dashboard-cost-row" key={row.sof_key}>
              <div className="dashboard-cost-copy"><span><i>{index+1}</i>{label}</span><b>{monitorMoney(row.total_cost)}</b></div>
              <div className="dashboard-cost-track"><i style={{width:(Number(row.total_cost || 0)/max*100)+'%'}} /></div>
            </div>
          })}
        </div> : <p className="monitor-empty">No total costs for this period.</p>}
      </section>
    </div>

    <MonthlyDivisionSofChart rows={divisionCountRows} months={divisionMonths}
      loading={divisionCountLoading} error={divisionCountError}
      periodLabel={selectedPeriodLabel} showYear={year === 'all'} />
  </Shell>
}
function Metric({ label, value, note, tone }) {
  return <div className={`monitor-metric ${tone}`}><div className="monitor-metric-label">{label}</div><div className="monitor-metric-value">{value}</div><div className="monitor-metric-note">{note}</div></div>
}

function dateInputValue(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function dateMinusDays(value, days) {
  const [year, month, day] = String(value || '').split('-').map(Number)
  if (!year || !month || !day) return ''
  const date = new Date(year, month - 1, day)
  date.setDate(date.getDate() - days)
  return dateInputValue(date)
}

function dateLabel(value) {
  if (!value) return '—'
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

const projectCost = row => Number(row.materials || 0) + Number(row.labor || 0) + Number(row.overhead || 0) + Number(row.other || 0)

function ProjectBars({ budget, actual }) {
  const max = Math.max(1, Number(budget || 0), Number(actual || 0))
  return <div className="space-y-3">
    {[{ label: 'Budget', value: Number(budget || 0), color: '#94a3b8' }, { label: 'Actual cost', value: Number(actual || 0), color: '#16876f' }].map(item => <div key={item.label}>
      <div className="mb-1 flex items-center justify-between gap-3 text-xs"><span className="font-medium text-slate-600">{item.label}</span><b className="tabular-nums text-slate-800">{money(item.value)}</b></div>
      <div className="h-3 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${Math.max(item.value > 0 ? 1 : 0, item.value / max * 100)}%`, background: item.color }} /></div>
    </div>)}
  </div>
}


function ProjectTransactions({ projectKey, startDate, endDate, transactionCount, company }) {
  const [rows, setRows] = useState([])
  const [offset, setOffset] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const pageSize = 50

  const loadPage = async (reset = false) => {
    if (loading) return
    setLoading(true)
    setError('')
    const pageOffset = reset ? 0 : offset
    try {
      const { data, error: queryError } = await supabase.rpc('income_project_transaction_page_v2', {
        p_start_date: startDate,
        p_end_date: endDate,
        p_project_key: projectKey,
        p_company: company,
        p_category: 'all',
        p_limit: pageSize,
        p_offset: pageOffset,
      })
      if (queryError) throw queryError
      const nextRows = data || []
      setRows(current => reset ? nextRows : [...current, ...nextRows])
      setOffset(pageOffset + nextRows.length)
      setLoaded(true)
    } catch (queryError) {
      setError(queryError?.message || 'Unable to load transaction details.')
    } finally {
      setLoading(false)
    }
  }

  return <details className="mt-5 rounded-xl border border-slate-200 bg-white" onToggle={event => {
    if (event.currentTarget.open && !loaded && !loading) loadPage(true)
  }}>
    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
      <span className="flex items-center gap-2"><span className="transition-transform group-open:rotate-90">›</span> Actual transactions</span>
      <span className="text-xs font-medium text-slate-500">{number(transactionCount)} records · load on expand</span>
    </summary>
    <div className="border-t border-slate-100">
      {error && <p role="alert" className="p-3 text-xs text-rose-700">{error}</p>}
      {loading && !rows.length && <p className="p-4 text-xs text-slate-500">Loading first 50 transactions…</p>}
      {rows.length > 0 && <div className="max-h-[420px] overflow-auto">
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="sticky top-0 bg-slate-50 text-slate-500"><tr>{['Actual date','Description / payee','QB account','Type','Revenue','Cost'].map(label => <th key={label} className="whitespace-nowrap px-3 py-2 font-semibold">{label}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">{rows.map((tx,index) => {
            const revenue = tx.category === 'Revenue' ? Number(tx.credit || 0) - Number(tx.debit || 0) : 0
            const cost = tx.category === 'Revenue' ? 0 : Number(tx.debit || 0) - Number(tx.credit || 0)
            return <tr key={tx.id || index}>
              <td className="whitespace-nowrap px-3 py-2 font-medium text-slate-700">{dateLabel(tx.transaction_date)}</td>
              <td className="max-w-[260px] px-3 py-2"><div className="truncate text-slate-700" title={tx.name || tx.memo}>{tx.name || tx.memo || tx.type || 'QuickBooks transaction'}</div><div className="text-[10px] text-slate-400">{tx.num || tx.sof_label || tx.sof_base || '—'} · {tx.category || '—'}</div></td>
              <td className="max-w-[190px] truncate px-3 py-2 text-slate-600" title={tx.account}>{tx.account || '—'}</td>
              <td className="whitespace-nowrap px-3 py-2 text-slate-500">{tx.type || '—'}</td>
              <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{revenue ? money(revenue) : '—'}</td>
              <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{cost ? money(cost) : '—'}</td>
            </tr>
          })}</tbody>
        </table>
      </div>}
      {!loading && loaded && !rows.length && <p className="p-4 text-xs text-slate-500">No transaction details in this date range.</p>}
      <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3">
        <span className="text-xs text-slate-500">Showing {number(rows.length)} of {number(transactionCount)}</span>
        {rows.length < transactionCount && <button type="button" disabled={loading} onClick={() => loadPage(false)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">{loading ? 'Loading…' : 'Load 50 more'}</button>}
      </div>
    </div>
  </details>
}

function ProjectAnalysis() {
  const [company, setCompany] = useState('Greenlight Power Inc.')
  const { months: availableMonths, error: periodError, loading: periodsLoading } = useMonths(company)
  const [coverage, setCoverage] = useState('month')
  const [selectedYear, setSelectedYear] = useState('')
  const [selectedMonth, setSelectedMonth] = useState('')
  const [selectedDate, setSelectedDate] = useState(() => dateInputValue())
  const [projects, setProjects] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [loadingProgress, setLoadingProgress] = useState('')
  const [loadingMonth, setLoadingMonth] = useState('')
  const [lastLoadedMonth, setLastLoadedMonth] = useState('')
  const [page, setPage] = useState(0)
  const [openSof, setOpenSof] = useState('')
  const [projectSearch, setProjectSearch] = useState('')
  const availableYears = [...new Set(availableMonths.map(value => value.slice(0, 4)))]
  const monthsInYear = availableMonths.filter(value => value.startsWith(selectedYear))
  useEffect(() => {
    if (availableYears.length && !availableYears.includes(selectedYear)) setSelectedYear(availableYears[0])
    else if (!availableYears.length && !periodsLoading) setSelectedYear('')
  }, [availableYears.join(','), selectedYear, periodsLoading])
  useEffect(() => {
    if (monthsInYear.length && !monthsInYear.includes(selectedMonth)) setSelectedMonth(monthsInYear[0])
    else if (!monthsInYear.length && !periodsLoading) setSelectedMonth('')
  }, [monthsInYear.join(','), selectedMonth, periodsLoading])
  const monthsToLoad = coverage === 'all' ? availableMonths : coverage === 'year' ? monthsInYear : NO_MONTHS
  const monthsAreLoading = (coverage === 'all' || coverage === 'year') && periodsLoading
  const monthsError = coverage !== 'window' ? periodError : ''
  const startDate = useMemo(() => coverage === 'window' ? dateMinusDays(selectedDate, 14) : null, [coverage, selectedDate])
  const endDate = useMemo(() => coverage === 'window' ? selectedDate : null, [coverage, selectedDate])
  const rangeLabel = coverage === 'all' ? 'All available dates' : coverage === 'year' ? selectedYear : coverage === 'month' ? monthName(selectedMonth) : `${dateLabel(startDate)} – ${dateLabel(endDate)} (14 days before selected date)`
  const projectPageHeading = coverage === 'month' ? (selectedMonth ? `${monthName(selectedMonth)} Projects` : 'No monthly project data') : coverage === 'year' ? `${selectedYear} Projects` : coverage === 'all' ? 'All Available Dates Projects' : `${rangeLabel} Projects`

  useEffect(() => {
    if (coverage === 'window' && (!startDate || !endDate)) return
    if (monthsError) { setError(monthsError); setLoading(false); return }
    if (coverage === 'month' && periodsLoading) { setLoading(true); return }
    if (monthsAreLoading) { setLoading(true); return }
    if (coverage === 'month' && !selectedMonth) { setProjects([]); setLoading(false); return }
    if ((coverage === 'all' || coverage === 'year') && !monthsToLoad.length) { setProjects([]); setLoading(false); return }
    let active = true
    const load = async () => {
      setLoading(true)
      setError('')
      setProjects([])
      setPage(0)
      setLoadingMonth('')
      setLastLoadedMonth('')
      try {
        const summaryByProject = new Map()
        const mergeRows = rows => {
          for (const row of rows || []) {
            const key = String(row.project_key || 'Unassigned')
            const current = summaryByProject.get(key) || { ...row, transaction_count: 0, revenue: 0, materials: 0, labor: 0, overhead: 0, other: 0, accountsByName: new Map() }
            for (const field of ['transaction_count', 'revenue', 'materials', 'labor', 'overhead', 'other']) current[field] += Number(row[field] || 0)
            for (const account of Array.isArray(row.accounts) ? row.accounts : []) {
              const accountName = account.account || 'Unspecified'
              current.accountsByName.set(accountName, Number(current.accountsByName.get(accountName) || 0) + Number(account.value || 0))
            }
            for (const field of ['division', 'project_group', 'sof_label', 'sof_key', 'sof_base']) if (row[field]) current[field] = row[field]
            summaryByProject.set(key, current)
          }
        }
        const requestSummary = async (from, through) => {
          const { data, error: summaryError } = await supabase.rpc('income_project_analysis_summary_v2', {
            p_start_date: from,
            p_end_date: through,
            p_company: company,
            p_category: 'all',
          })
          if (summaryError) throw summaryError
          mergeRows(data)
        }

        if (coverage === 'window') {
          setLoadingMonth(monthName(endDate.slice(0, 7)))
          setLoadingProgress('Loading project activity for the selected 14-day window…')
          await requestSummary(startDate, endDate)
          setLastLoadedMonth(monthName(endDate.slice(0, 7)))
        } else if (coverage === 'month') {
          const [yearPart, monthPart] = selectedMonth.split('-').map(Number)
          const lastDay = new Date(yearPart, monthPart, 0).getDate()
          setLoadingMonth(monthName(selectedMonth))
          setLoadingProgress(`Loading ${monthName(selectedMonth)} projects…`)
          await requestSummary(`${selectedMonth}-01`, `${selectedMonth}-${String(lastDay).padStart(2, '0')}`)
          setLastLoadedMonth(monthName(selectedMonth))
        } else {
          for (let index = 0; index < monthsToLoad.length; index++) {
            if (!active) return
            const month = monthsToLoad[index]
            const [yearPart, monthPart] = month.split('-').map(Number)
            const lastDay = new Date(yearPart, monthPart, 0).getDate()
            const from = `${month}-01`
            const through = `${month}-${String(lastDay).padStart(2, '0')}`
            setLoadingMonth(monthName(month))
            setLoadingProgress(`Loading ${monthName(month)} (${index + 1} of ${monthsToLoad.length} months)…`)
            await requestSummary(from, through)
            setLastLoadedMonth(monthName(month))
            const partialRows = [...summaryByProject.values()].map(row => ({ ...row, accounts: [...row.accountsByName].map(([account, value]) => ({ account, value })) }))
            setProjects(makeProjects(partialRows, []))
          }
        }
        if (!active) return
        const summaryRows = [...summaryByProject.values()].map(row => ({ ...row, accounts: [...row.accountsByName].map(([account, value]) => ({ account, value })) }))
        setLoadingMonth('')
        setLoadingProgress('Loading project names for the loaded SOFs…')
        const bases = [...new Set(summaryRows.map(row => String(row.sof_base || '').trim()).filter(Boolean))]
        const keys = [...new Set(summaryRows.map(row => String(row.sof_key || '').trim()).filter(Boolean))]
        const referenceRequests = []
        for (let offset = 0; offset < Math.max(bases.length, keys.length); offset += 200) {
          const baseBatch = bases.slice(offset, offset + 200)
          const keyBatch = keys.slice(offset, offset + 200)
          if (baseBatch.length) referenceRequests.push(supabase.from('income_reference_projects').select('id,sof_base,sof_key,sof_number,project_name,construction_classification,contract_value,final_contract_value,total_cost_budget').in('sof_base', baseBatch))
          if (keyBatch.length) referenceRequests.push(supabase.from('income_reference_projects').select('id,sof_base,sof_key,sof_number,project_name,construction_classification,contract_value,final_contract_value,total_cost_budget').in('sof_key', keyBatch))
        }
        const referenceResults = await Promise.all(referenceRequests)
        const referenceFailure = referenceResults.find(result => result.error)
        if (referenceFailure) throw referenceFailure.error
        const refs = [...new Map(referenceResults.flatMap(result => result.data || []).map(ref => [ref.id, ref])).values()]
        const rows = makeProjects(summaryRows, refs)
        setProjects(rows)
      } catch (loadError) {
        if (active) setError(loadError?.message || 'Unable to load project activity for the selected date range.')
      } finally {
        if (active) { setLoading(false); setLoadingProgress(''); setLoadingMonth('') }
      }
    }
    const makeProjects = (summaryRows, refs) => summaryRows.map(row => {
          const ref = refs.find(item =>
            (row.sof_key && item.sof_key === row.sof_key) ||
            (row.sof_base && String(item.sof_base || '') === String(row.sof_base)) ||
            (!row.sof_base && !row.sof_key && row.project_group && item.project_name === row.project_group)
          )
          const project = {
            key: String(row.project_key || 'Unassigned'),
            sofBase: /^\d+$/.test(String(row.sof_base || '')) ? String(row.sof_base) : '',
            label: [row.sof_base ? `SOF ${row.sof_base}` : '', ref?.project_name || row.project_group || row.sof_label || 'Unassigned project'].filter(Boolean).join(' - '),
            categoryLabel: categoryName(row.division || ref?.division || ref?.construction_classification),
            budget: Number(ref?.total_cost_budget || 0),
            contractValue: Number(ref?.final_contract_value || ref?.contract_value || 0),
            revenue: Number(row.revenue || 0),
            materials: Number(row.materials || 0),
            labor: Number(row.labor || 0),
            overhead: Number(row.overhead || 0),
            other: Number(row.other || 0),
            transactionCount: Number(row.transaction_count || 0),
            accounts: Array.isArray(row.accounts) ? row.accounts : [],
          }
          const actual = projectCost(project)
          return {
            ...project,
            actual,
            cogs: project.materials + project.labor,
            variance: project.budget > 0 ? project.budget - actual : null,
            grossProfit: project.revenue - actual,
            margin: project.revenue > 0 ? (project.revenue - actual) / project.revenue * 100 : null,
          }
        })
    load()
    return () => { active = false }
  }, [coverage, startDate, endDate, company, selectedYear, selectedMonth, monthsToLoad, monthsError, monthsAreLoading, periodsLoading])

  const filteredProjects = projects.filter(project => !projectSearch.trim() || `${project.label} ${project.sofBase} ${project.key}`.toLowerCase().includes(projectSearch.trim().toLowerCase()))
  const pageCount = Math.max(1, Math.ceil(filteredProjects.length / 50))
  const pageProjects = [...filteredProjects].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true })).slice(page * 50, page * 50 + 50)

  const categories = useMemo(() => {
    const map = new Map()
    for (const project of pageProjects) {
      if (!map.has(project.categoryLabel)) map.set(project.categoryLabel, { name: project.categoryLabel, projects: [], revenue: 0, actual: 0, budget: 0, cogs: 0 })
      const group = map.get(project.categoryLabel)
      group.projects.push(project)
      group.revenue += project.revenue
      group.actual += project.actual
      group.budget += project.budget
      group.cogs += project.cogs
    }
    const order = ['Eworks', 'Supply', 'Service', 'Civil', 'Uncategorized']
    return [...order.filter(name => map.has(name)), ...[...map.keys()].filter(name => !order.includes(name))].map(name => map.get(name))
  }, [pageProjects])


  const totals = useMemo(() => projects.reduce((acc, project) => ({
    revenue: acc.revenue + project.revenue,
    actual: acc.actual + project.actual,
    budget: acc.budget + project.budget,
    cogs: acc.cogs + project.cogs,
  }), { revenue: 0, actual: 0, budget: 0, cogs: 0 }), [projects])
  const variance = totals.budget > 0 ? totals.budget - totals.actual : null

  if (openSof) return <Shell page="projects"><ProjectSofReport key={`${company}-${openSof}`} company={company} base={openSof} onBack={() => setOpenSof('')} /></Shell>

  return <Shell page="projects">
    <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">Project monitoring</p><h1 className="mt-1 text-2xl font-semibold text-slate-950">Project Analysis</h1><p className="mt-1 text-sm text-slate-500">Review project budgets, actual costs, and income. Click an SOF to open its complete progress and cost monitoring report.</p></div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block text-xs font-semibold text-slate-500">Company<select value={company} onChange={event => setCompany(event.target.value)} className="mt-1 block min-w-[190px] rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800">{COMPANY_OPTIONS.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
        <label className="block text-xs font-semibold text-slate-500">Report period<select value={coverage} onChange={event => setCoverage(event.target.value)} className="mt-1 block min-w-[160px] rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800"><option value="month">Monthly</option><option value="year">Yearly</option><option value="all">All Dates</option><option value="window">14-day window</option></select></label>
        {(coverage === 'month' || coverage === 'year') && <label className="block text-xs font-semibold text-slate-500">Year<select value={selectedYear} onChange={event => setSelectedYear(event.target.value)} className="mt-1 block min-w-[120px] rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800">{availableYears.map(value => <option key={value} value={value}>{value}</option>)}</select></label>}
        {coverage === 'month' && <label className="block text-xs font-semibold text-slate-500">Month<select value={selectedMonth} onChange={event => setSelectedMonth(event.target.value)} className="mt-1 block min-w-[160px] rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800">{monthsInYear.map(value => <option key={value} value={value}>{monthName(value)}</option>)}</select></label>}
        {coverage === 'window' && <label className="block text-xs font-semibold text-slate-500">Selected date<input type="date" value={selectedDate} onChange={event => setSelectedDate(event.target.value)} className="mt-1 block min-w-[170px] rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800" /></label>}
        <span className="pb-2 text-xs text-slate-400">Coverage: {rangeLabel}</span>
      </div>
    </div>
    {error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Metric label="Project budget" value={money(totals.budget)} note="Mapped project cost budgets" tone="green" />
      <Metric label="Actual project cost" value={money(totals.actual)} note="Materials, labor, overhead and other" tone="blue" />
      <Metric label="Income" value={money(totals.revenue)} note={rangeLabel} tone="green" />
      <Metric label="Net income" value={money(totals.revenue - totals.actual)} note="Income less actual project cost" tone={totals.revenue - totals.actual < 0 ? 'red' : 'green'} />
    </div>
    {loading && !projects.length ? <div className="rounded-xl border border-emerald-100 bg-white p-8 text-center text-sm text-slate-500">{loadingProgress || 'Loading project activity…'}</div> : <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3"><div><h2 className="text-base font-semibold text-slate-900">{projectPageHeading}</h2><p className="mt-1 text-xs text-slate-500">{filteredProjects.length ? `Showing projects ${page * 50 + 1}–${Math.min((page + 1) * 50, filteredProjects.length)} of ${number(filteredProjects.length)} for ${rangeLabel}.` : `Project results for ${rangeLabel}.`}</p></div><label className="block min-w-0 text-xs font-semibold text-slate-600">Find SOF or project<input type="search" value={projectSearch} onChange={event => { setProjectSearch(event.target.value); setPage(0) }} placeholder="Search SOF or project…" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" /></label></header>
      {projects.length > 0 && <Card title="Budget utilization" note={`Actual costs against mapped project budgets · ${rangeLabel}`}>
        <ProjectBars budget={totals.budget} actual={totals.actual} />
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${variance != null && variance < 0 ? 'bg-rose-500' : totals.budget > 0 && totals.actual / totals.budget >= .8 ? 'bg-amber-500' : 'bg-emerald-600'}`} style={{width:`${totals.budget > 0 ? Math.min(100, Math.max(0, totals.actual / totals.budget * 100)) : 0}%`}} /></div>
        <div className="mt-3 grid gap-3 text-xs text-slate-500 sm:grid-cols-4"><span>Remaining budget <b className="text-slate-800">{variance == null ? '—' : money(variance)}</b></span><span>Utilization <b className="text-slate-800">{totals.budget > 0 ? `${(totals.actual / totals.budget * 100).toFixed(1)}%` : '—'}</b></span><span>COGS <b className="text-slate-800">{money(totals.cogs)}</b></span><span>Projects <b className="text-slate-800">{number(projects.length)}</b></span></div>
      </Card>}
      {filteredProjects.length > 50 && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600"><span>Projects {page * 50 + 1}–{Math.min((page + 1) * 50, filteredProjects.length)} of {number(filteredProjects.length)}</span><div className="flex gap-2"><button type="button" disabled={page === 0} onClick={() => setPage(value => Math.max(0, value - 1))} className="rounded-lg border border-slate-200 px-3 py-2 disabled:opacity-40">Previous 50</button><button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage(value => Math.min(pageCount - 1, value + 1))} className="rounded-lg border border-slate-200 px-3 py-2 disabled:opacity-40">Next 50</button></div></div>}
      {categories.map(category => <section key={category.name} className="overflow-hidden rounded-2xl border border-emerald-100 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-emerald-50 px-4 py-4">
          <div><h2 className="font-semibold text-emerald-950">{category.name}</h2><p className="mt-1 text-xs text-slate-500">{number(category.projects.length)} projects on this page · {rangeLabel}</p></div>
          <div className="flex flex-wrap gap-4 text-right text-xs"><span><b className="block text-emerald-800">{money(category.revenue)}</b>Revenue</span><span><b className="block text-blue-800">{money(category.actual)}</b>Actual cost</span><span><b className="block text-slate-700">{money(category.cogs)}</b>COGS</span></div>
        </div>
        {category.projects.length ? <div className="divide-y divide-slate-100">{[...category.projects].sort((a, b) => a.label.localeCompare(b.label)).map(project => project.sofBase ? <button key={project.key} type="button" onClick={() => setOpenSof(project.sofBase)} className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-4 text-left hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-emerald-700">
          <div className="flex min-w-0 items-center gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-700">›</span><div className="min-w-0"><b className="block break-words text-sm text-slate-800">{project.label}</b><span className="text-xs text-slate-500">{number(project.transactionCount)} transactions · Open SOF report</span></div></div>
          <div className="grid grid-cols-2 gap-x-5 gap-y-1 text-right text-xs sm:grid-cols-4"><span><b className="block text-slate-800">{money(project.revenue)}</b>Revenue</span><span><b className="block text-slate-800">{money(project.actual)}</b>Actual cost</span><span><b className="block text-slate-800">{money(project.cogs)}</b>COGS</span><span><b className={`block ${project.variance != null && project.variance < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{project.variance == null ? '—' : money(project.variance)}</b>Variance</span></div>
        </button> : <details key={project.key} className="group">
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-4 py-4 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
            <div className="flex min-w-0 items-center gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-700 transition-transform group-open:rotate-90">›</span><div className="min-w-0"><b className="block truncate text-sm text-slate-800">{project.label}</b><span className="text-xs text-slate-500">SOF {project.key} · {number(project.transactionCount)} transactions</span></div></div>
            <div className="grid grid-cols-2 gap-x-5 gap-y-1 text-right text-xs sm:grid-cols-4"><span><b className="block text-slate-800">{money(project.revenue)}</b>Revenue</span><span><b className="block text-slate-800">{money(project.actual)}</b>Actual cost</span><span><b className="block text-slate-800">{money(project.cogs)}</b>COGS</span><span><b className={`block ${project.variance != null && project.variance < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{project.variance == null ? '—' : money(project.variance)}</b>Variance</span></div>
          </summary>
          <div className="grid gap-4 border-t border-slate-100 bg-slate-50/60 p-4 lg:grid-cols-2">
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-slate-200 bg-white p-3"><p className="text-xs text-slate-500">Actual project cost</p><b className="mt-1 block text-lg text-slate-900">{money(project.actual)}</b></div><div className="rounded-xl border border-slate-200 bg-white p-3"><p className="text-xs text-slate-500">Budget variance</p><b className={`mt-1 block text-lg ${project.variance != null && project.variance < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{project.variance == null ? 'No budget' : money(project.variance)}</b><p className="mt-1 text-[11px] text-slate-400">{project.variance == null ? 'No mapped budget available' : project.variance >= 0 ? 'Under budget' : 'Over budget'}</p></div></div>
              <div className="rounded-xl border border-slate-200 bg-white p-4"><h3 className="mb-3 text-sm font-semibold text-slate-800">Budget vs actual</h3><ProjectBars budget={project.budget} actual={project.actual} /></div>
              <div className="rounded-xl border border-slate-200 bg-white p-4"><h3 className="mb-3 text-sm font-semibold text-slate-800">Cost breakdown</h3>
                {[['Materials', project.materials], ['Labor', project.labor], ['Overhead', project.overhead], ['Other / unmapped', project.other]].map(([label, value], index) => <div key={label} className="mb-3 last:mb-0"><div className="mb-1 flex justify-between gap-3 text-xs"><span className="text-slate-600">{label}</span><b className="text-slate-800">{money(value)}</b></div><div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full" style={{ width: `${project.actual > 0 ? Math.max(0, Number(value) / project.actual * 100) : 0}%`, background: ['#16876f', '#397da3', '#d7973e', '#bd6670'][index] }} /></div></div>)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4"><h3 className="mb-3 text-sm font-semibold text-slate-800">Cost by QuickBooks account</h3>{project.accounts.length ? <div className="space-y-3">{project.accounts.slice(0, 8).map(account => <div key={account.account}><div className="mb-1 flex justify-between gap-3 text-xs"><span className="min-w-0 truncate text-slate-600">{account.account}</span><b className="shrink-0 text-slate-800">{money(account.value)}</b></div><div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-indigo-500" style={{ width: `${project.actual > 0 ? Math.max(0, account.value / project.actual * 100) : 0}%` }} /></div></div>)}</div> : <p className="text-sm text-slate-500">No cost transactions in this date range.</p>}
              <div className="mt-5 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2"><div><p className="text-xs text-slate-500">Gross profit / (loss)</p><b className={`mt-1 block text-base ${project.grossProfit < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{money(project.grossProfit)}</b></div><div><p className="text-xs text-slate-500">Gross margin</p><b className="mt-1 block text-base text-slate-900">{project.margin == null ? '—' : `${project.margin.toFixed(1)}%`}</b></div></div>
              <ProjectTransactions key={`${company}-${project.key}-${startDate || 'all'}-${endDate || 'all'}`} projectKey={project.key} startDate={startDate} endDate={endDate} transactionCount={project.transactionCount} company={company} />
            </div>
          </div>
        </details>)}</div> : <div className="px-4 py-4 text-xs text-slate-500">No project transactions recorded for this coverage.</div>}
      </section>)}
      {!filteredProjects.length && <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">{projectSearch.trim() ? 'No matching SOF or project found.' : `No project transactions found from ${rangeLabel}.`}</div>}
      {filteredProjects.length > 50 && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600"><span>Projects {page * 50 + 1}–{Math.min((page + 1) * 50, filteredProjects.length)} of {number(filteredProjects.length)}</span><div className="flex gap-2"><button type="button" disabled={page === 0} onClick={() => setPage(value => Math.max(0, value - 1))} className="rounded-lg border border-slate-200 px-3 py-2 disabled:opacity-40">Previous 50</button><button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage(value => Math.min(pageCount - 1, value + 1))} className="rounded-lg border border-slate-200 px-3 py-2 disabled:opacity-40">Next 50</button></div></div>}
    </div>}
  </Shell>
}


function BudgetDashboard() {
  const [company, setCompany] = useState('Greenlight Power Inc.')
  const { months } = useMonths(company)
  const years = useMemo(() => [...new Set(months.map(value => value.slice(0,4)))].sort(), [months])
  const [projects, setProjects] = useState([])
  const [rows, setRows] = useState([])
  const [offset, setOffset] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const rowsRequestRef = useRef(0)
  const [exporting, setExporting] = useState(false)
  const [exportingRegister, setExportingRegister] = useState(false)
  const [exportSuccess, setExportSuccess] = useState('')
  const [manualOpen, setManualOpen] = useState(false)
  const [manualSaving, setManualSaving] = useState(false)
  const [manualSuccess, setManualSuccess] = useState('')
  const [manualBudget, setManualBudget] = useState({ sof: '', project: '', client: '', amount: '', materials: '', labor: '', overhead: '' })
  const parseManualBudgetAmount = value => value === '' ? 0 : Number(String(value).replace(/[$,\s]/g, ''))
  const manualMaterialsTotal = parseManualBudgetAmount(manualBudget.materials)
  const manualLaborTotal = parseManualBudgetAmount(manualBudget.labor)
  const manualOverheadTotal = parseManualBudgetAmount(manualBudget.overhead)
  const manualBudgetTotal = manualMaterialsTotal + manualLaborTotal + manualOverheadTotal
  const [exportType, setExportType] = useState('year')
  const [exportYear, setExportYear] = useState(years.includes(String(new Date().getFullYear())) ? String(new Date().getFullYear()) : years.at(-1) || '')
  const [exportMonth, setExportMonth] = useState(months[0] || '')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const pageSize = 100

  useEffect(() => {
    if (years.length && !years.includes(exportYear)) setExportYear(years.at(-1))
    if (months.length && !months.includes(exportMonth)) setExportMonth(months[0])
  }, [years, months, exportYear, exportMonth])

  // The selected coverage controls both the visible transaction ledger and XLSX export.
  // Keep the end date inclusive so the final day of a selected month is not omitted.
  const selectedRange = useMemo(() => {
    if (exportType === 'year') return {
      from: exportYear ? `${exportYear}-01-01` : '',
      to: exportYear ? `${exportYear}-12-31` : '',
    }
    if (exportType === 'month') {
      if (!exportMonth) return { from: '', to: '' }
      const [year, month] = exportMonth.split('-').map(Number)
      const lastDay = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
      return { from: `${exportMonth}-01`, to: lastDay }
    }
    return { from: startDate, to: endDate }
  }, [exportType, exportYear, exportMonth, startDate, endDate])

  const projectMap = useMemo(() => new Map(projects.flatMap(project => [[String(project.project_key), project], ...(project.matched_sof_base ? [[String(project.matched_sof_base), project]] : [])])), [projects])
  const allocated = projects.reduce((sum, project) => sum + Number(project.allocated_budget || 0), 0)
  const actual = projects.reduce((sum, project) => sum + Number(project.actual_cost || 0), 0)
  const remaining = allocated - actual
  const utilization = allocated > 0 ? actual / allocated * 100 : 0
  const overBudget = projects.filter(project => Number(project.actual_cost || 0) > Number(project.allocated_budget || 0)).length

  useEffect(() => {
    let active = true
    setLoading(true); setError('')
    supabase.rpc('income_budget_projects', { p_company: company }).then(({data,error:queryError}) => {
      if (!active) return
      if (queryError) throw queryError
      setProjects(data || [])
    }).catch(e => { if (active) setError(e?.message || 'Unable to load project budget records.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [company])

  const loadRows = async (reset = false, isCurrent = () => true) => {
    const requestId = ++rowsRequestRef.current
    const isRequestCurrent = () => isCurrent() && rowsRequestRef.current === requestId
    if (!projects.length) {
      if (isRequestCurrent()) { setRows([]); setHasMore(false); setLoadingMore(false) }
      return
    }
    const pageOffset = reset ? 0 : offset
    if (isRequestCurrent()) { setLoadingMore(true); setError('') }
    try {
      const exactKeys = projects.map(project => String(project.project_key)).filter(Boolean)
      const baseKeys = projects.map(project => String(project.matched_sof_base || '')).filter(Boolean)
      let query = supabase.from('income_all_transactions')
        .select('id,transaction_date,type,num,name,memo,account,debit,credit,sof_base,sof_key,company')
        .eq('company', company)
        .neq('category', 'Revenue')
        .or([exactKeys.length ? `sof_key.in.(${exactKeys.join(',')})` : '', baseKeys.length ? `sof_base.in.(${baseKeys.join(',')})` : ''].filter(Boolean).join(','))
        .gte('transaction_date', selectedRange.from)
        .lte('transaction_date', selectedRange.to)
        .order('transaction_date', {ascending:false})
        .order('id', {ascending:false})
        .range(pageOffset,pageOffset+pageSize)
      const {data,error:queryError}=await query
      if(queryError) throw queryError
      if (!isRequestCurrent()) return
      const result=data||[]
      setHasMore(result.length>pageSize)
      setRows(current=>reset?result.slice(0,pageSize):[...current,...result.slice(0,pageSize)])
      setOffset(pageOffset+Math.min(result.length,pageSize))
    } catch(e) {
      if (isRequestCurrent()) setError(e?.message||'Unable to load budget transactions.')
    } finally {
      if (isRequestCurrent()) setLoadingMore(false)
    }
  }

  useEffect(() => {
    let active = true
    setRows([])
    setOffset(0)
    setHasMore(false)
    if (!projects.length) {
      setLoadingMore(false)
      return () => { active = false }
    }
    if (!selectedRange.from || !selectedRange.to || selectedRange.from > selectedRange.to) {
      setError('Select a valid transaction coverage period.')
      setLoadingMore(false)
      return () => { active = false }
    }
    loadRows(true, () => active)
    return () => {
      active = false
      rowsRequestRef.current += 1
    }
  }, [projects, company, selectedRange.from, selectedRange.to])

  const coverage = () => selectedRange

  const exportWorkbook = async () => {
    if(exporting) return
    const range=coverage()
    if(!range.from||!range.to) {setError('Select a valid export period before exporting.');return}
    if(range.from>range.to) {setError('Start date must be on or before end date.');return}
    setExporting(true);setError('');setExportSuccess('')
    try {
      const XLSX = await import('xlsx')
      const exactKeys=projects.map(project=>String(project.project_key)).filter(Boolean)
      const baseKeys=projects.map(project=>String(project.matched_sof_base||'')).filter(Boolean)
      const all=[]
      const batchSize=1000
      for(let offset=0;;offset+=batchSize){
        let query=supabase.from('income_all_transactions')
          .select('id,company,division,transaction_date,type,num,name,memo,account,debit,credit,sof_base,sof_key')
          .eq('company',company).neq('category','Revenue')
          .or([exactKeys.length ? `sof_key.in.(${exactKeys.join(',')})` : '', baseKeys.length ? `sof_base.in.(${baseKeys.join(',')})` : ''].filter(Boolean).join(','))
          .gte('transaction_date',range.from).lte('transaction_date',range.to)
          .order('transaction_date',{ascending:true}).order('id',{ascending:true})
          .range(offset,offset+batchSize-1)
        const {data,error:queryError}=await query
        if(queryError)throw queryError
        all.push(...(data||[]))
        if(!data||data.length<batchSize)break
      }
      const workbook=XLSX.utils.book_new()
      const summary=[
        ['Budget Monitoring Summary'],['Company',company],['Export coverage',`${range.from} to ${range.to}`],
        ['All-time Allocated Budget',allocated],['All-time Actual Expenses',actual],['All-time Remaining Budget',remaining],
        ['All-time Budget Utilization (%)',utilization],['Projects Exceeding Budget (all-time)',overBudget],
        ['Budgeted Projects',projects.length],['Transactions exported in selected period',all.length],
        ['Net Expenses in selected export period',all.reduce((sum,row)=>sum+Number(row.debit||0)-Number(row.credit||0),0)],
        [],['Project','SOF','Materials Budget','Labor Budget','Overhead Budget','Allocated Budget','Actual Cost','Remaining Budget','Utilization (%)','Status'],
        ...projects.map(p=>[p.project_name,p.project_key,Number(p.materials_budget||0),Number(p.labor_budget||0),Number(p.overhead_budget||0),Number(p.allocated_budget||0),Number(p.actual_cost||0),Number(p.allocated_budget||0)-Number(p.actual_cost||0),Number(p.allocated_budget||0)?Number(p.actual_cost||0)/Number(p.allocated_budget||0)*100:0,Number(p.actual_cost||0)>Number(p.allocated_budget||0)?'Over budget':'Within budget'])
      ]
      XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet(summary),'Budget Summary')
      const grouped=new Map()
      for(const row of all){const key=String(row.transaction_date||'').slice(0,7)||'Undated';if(!grouped.has(key))grouped.set(key,[]);const p=projectMap.get(String(row.sof_key||''))||projectMap.get(String(row.sof_base||''));const amount=Number(row.debit||0)-Number(row.credit||0);grouped.get(key).push([row.transaction_date,row.type,row.num,row.name,row.memo||row.account,amount,p?Number(p.actual_cost||0):''])}
      const headers=['Date','Type','Ref. No.','Entity','Particulars','Amount','Project Cost']
      for(const [month,items] of grouped){XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet([headers,...items]),month.slice(0,31))}
      const filename=`budget-monitor-${company==='Greenlight Power Inc.'?'greenlight':'gemcor'}-${range.from}-to-${range.to}.xlsx`
      XLSX.writeFile(workbook,filename)
      setExportSuccess(`${number(all.length)} budget-linked transactions exported across ${grouped.size} monthly worksheets.`)
    } catch(e){setError(e?.message||'Unable to export budget workbook.')}
    finally{setExporting(false)}
  }

  const addManualBudget = async event => {
    event.preventDefault()
    if (manualSaving) return
    const sof = normalizeSof(manualBudget.sof)
    const projectName = manualBudget.project.trim()
    const clientName = manualBudget.client.trim()
    const amount = parseManualBudgetAmount(manualBudget.amount)
    const materialsBudget = manualMaterialsTotal
    const laborBudget = manualLaborTotal
    const overheadBudget = manualOverheadTotal
    const projectCost = materialsBudget + laborBudget + overheadBudget
    if (!sof.key || !sof.base || !projectName || !Number.isFinite(amount) || amount < 0
      || ![materialsBudget, laborBudget, overheadBudget].every(value => Number.isFinite(value) && value >= 0)
      || projectCost <= 0) {
      setError('Enter a valid SOF number, project name, and non-negative Materials, Labor, and Overhead budgets. Their combined total must be greater than zero.')
      return
    }
    setManualSaving(true); setError(''); setManualSuccess('')
    try {
      const { data: matches, error: lookupError } = await supabase.from('income_reference_projects')
        .select('id').eq('sof_key', sof.key).order('source_updated_at', { ascending: false }).limit(1)
      if (lookupError) throw lookupError
      const now = new Date().toISOString()
      const marker = { __manual_budget__: true }
      const payload = {
        project_name: projectName,
        sof_number: sof.label,
        sof_key: sof.key,
        sof_base: sof.base,
        client_name: clientName || null,
        contract_value: amount,
        final_contract_value: amount,
        materials_budget: materialsBudget,
        labor_budget: laborBudget,
        overhead_budget: overheadBudget,
        total_cost_budget: projectCost,
        source_sheet: 'MANUAL BUDGET',
        source_cells: [sof.label, clientName, projectName, amount, materialsBudget, laborBudget, overheadBudget, projectCost, marker],
        source_file_id: `manual-budget:${sof.key}`,
        source_modified_at: now,
        source_updated_at: now,
      }
      if (matches?.length) {
        const { error: updateError } = await supabase.from('income_reference_projects').update(payload).eq('id', matches[0].id)
        if (updateError) throw updateError
      } else {
        const { error: insertError } = await supabase.from('income_reference_projects').insert({
          ...payload,
          source_row: -Date.now(),
        })
        if (insertError) throw insertError
      }
      const { data, error: refreshError } = await supabase.rpc('income_budget_projects', { p_company: company })
      if (refreshError) throw refreshError
      setProjects(data || [])
      setManualBudget({ sof: '', project: '', client: '', amount: '', materials: '', labor: '', overhead: '' })
      setManualSuccess(`Budget saved for ${sof.label}.`)
    } catch (saveError) {
      setError(saveError?.message || 'Unable to save the manual project budget.')
    } finally {
      setManualSaving(false)
    }
  }

  const exportBudgetRegister = async () => {
    if (exportingRegister || !projects.length) return
    setExportingRegister(true); setError(''); setManualSuccess('')
    try {
      const XLSX = await import('xlsx')
      const { data: references, error: referenceError } = await supabase.from('income_reference_projects')
        .select('sof_key,sof_number,project_name,client_name,contract_value,final_contract_value,materials_budget,labor_budget,overhead_budget,total_cost_budget,source_updated_at,id')
        .order('source_updated_at', { ascending: false }).order('id', { ascending: false }).limit(5000)
      if (referenceError) throw referenceError
      const byKey = new Map()
      for (const reference of references || []) {
        if (reference.sof_key && !byKey.has(String(reference.sof_key))) byKey.set(String(reference.sof_key), reference)
      }
      const headings = ['DATE', 'S.O #', 'REV. LEVEL', 'CLIENT', 'PROJECT NAME', 'AMOUNT', 'M.U %', 'PROFIT', 'TOTAL AMOUNT', 'MATERIALS BUDGET', 'LABOR BUDGET', 'OVERHEAD BUDGET', 'PROJECT COST']
      const values = projects.map(project => {
        const ref = byKey.get(String(project.project_key))
        const totalAmount = Number(ref?.final_contract_value || ref?.contract_value || project.contract_value || 0)
        const materialsBudget = Number(project.materials_budget ?? ref?.materials_budget ?? 0)
        const laborBudget = Number(project.labor_budget ?? ref?.labor_budget ?? 0)
        const overheadBudget = Number(project.overhead_budget ?? ref?.overhead_budget ?? 0)
        const projectCost = Number(project.allocated_budget || ref?.total_cost_budget || materialsBudget + laborBudget + overheadBudget)
        const profit = totalAmount > 0 ? totalAmount - projectCost : 0
        const markup = totalAmount > 0 ? profit / totalAmount : 0
        return ['', ref?.sof_number || project.project_key, '', ref?.client_name || '', ref?.project_name || project.project_name || '', totalAmount, markup, profit, totalAmount, materialsBudget, laborBudget, overheadBudget, projectCost]
      })
      const totalLine = values.reduce((totals, row) => {
        totals.amount += Number(row[5] || 0)
        totals.profit += Number(row[7] || 0)
        totals.total += Number(row[8] || 0)
        totals.materials += Number(row[9] || 0)
        totals.labor += Number(row[10] || 0)
        totals.overhead += Number(row[11] || 0)
        totals.cost += Number(row[12] || 0)
        return totals
      }, { amount: 0, profit: 0, total: 0, materials: 0, labor: 0, overhead: 0, cost: 0 })
      values.push(['', '', '', '', 'TOTAL', totalLine.amount, totalLine.amount ? totalLine.profit / totalLine.amount : 0, totalLine.profit, totalLine.total, totalLine.materials, totalLine.labor, totalLine.overhead, totalLine.cost])
      const sheet = XLSX.utils.aoa_to_sheet([headings, ...values])
      sheet['!cols'] = [{ wch: 13 }, { wch: 12 }, { wch: 12 }, { wch: 32 }, { wch: 48 }, { wch: 17 }, { wch: 11 }, { wch: 17 }, { wch: 17 }, { wch: 17 }, { wch: 17 }, { wch: 17 }, { wch: 17 }]
      sheet['!autofilter'] = { ref: `A1:M${values.length + 1}` }
      sheet['!freeze'] = { xSplit: 0, ySplit: 1, topLeftCell: 'A2', activePane: 'bottomLeft', state: 'frozen' }
      for (let row = 2; row <= values.length + 1; row += 1) {
        for (const col of ['F', 'H', 'I', 'J', 'K', 'L', 'M']) {
          const cell = sheet[`${col}${row}`]
          if (cell) cell.z = '#,##0.00;[Red](#,##0.00);-'
        }
        const percentage = sheet[`G${row}`]
        if (percentage) percentage.z = '0%'
      }
      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, sheet, 'Budget Register')
      XLSX.writeFile(workbook, `project-budget-register-${company === 'Greenlight Power Inc.' ? 'greenlight' : 'gemcor'}.xlsx`)
      setExportSuccess(`${number(projects.length)} projects exported in the supplied budget sample format.`)
    } catch (exportError) {
      setError(exportError?.message || 'Unable to export the sample-format budget register.')
    } finally {
      setExportingRegister(false)
    }
  }

  return <Shell>
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div><h1 className="text-2xl font-semibold text-slate-950">Budget Dashboard</h1><p className="mt-1 text-sm text-slate-500">Monitor allocated project budgets against actual QuickBooks costs.</p><p className="mt-1 text-xs text-slate-400">Budget reference register · actual QuickBooks costs filtered by company.</p></div>
      <label className="block min-w-[220px] text-xs font-semibold text-slate-600">Company<select value={company} onChange={event => setCompany(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800">{COMPANY_OPTIONS.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
    </div>
    {error&&<div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
    {exportSuccess&&<div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{exportSuccess}</div>}
    {manualSuccess&&<div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{manualSuccess}</div>}
    <Card title="Manual project budget" note="Add or update a project allocation by SOF. Materials, Labor, and Overhead are summed automatically for budget monitoring and exports.">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setManualOpen(value => !value)} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700">{manualOpen ? 'Close manual entry' : 'Add budget manually'}</button>
        <button type="button" onClick={exportBudgetRegister} disabled={exportingRegister || loading || !projects.length} className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{exportingRegister ? 'Preparing XLSX…' : 'Export Budget Sample XLSX'}</button>
      </div>
      {manualOpen && <form onSubmit={addManualBudget} className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 xl:grid-cols-4">
        <label className="text-xs font-semibold text-slate-600">S.O #<input required value={manualBudget.sof} onChange={event => setManualBudget(current => ({ ...current, sof: event.target.value }))} placeholder="252" className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" /></label>
        <label className="text-xs font-semibold text-slate-600">Project name<input required value={manualBudget.project} onChange={event => setManualBudget(current => ({ ...current, project: event.target.value }))} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" /></label>
        <label className="text-xs font-semibold text-slate-600">Client<input value={manualBudget.client} onChange={event => setManualBudget(current => ({ ...current, client: event.target.value }))} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" /></label>
        <label className="text-xs font-semibold text-slate-600">Total amount<input inputMode="decimal" value={manualBudget.amount} onChange={event => setManualBudget(current => ({ ...current, amount: event.target.value }))} placeholder="Optional" className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" /></label>
        <label className="text-xs font-semibold text-slate-600">Materials budget<input required type="number" min="0" step="0.01" value={manualBudget.materials} onChange={event => setManualBudget(current => ({ ...current, materials: event.target.value }))} placeholder="0.00" className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" /></label>
        <label className="text-xs font-semibold text-slate-600">Labor budget<input required type="number" min="0" step="0.01" value={manualBudget.labor} onChange={event => setManualBudget(current => ({ ...current, labor: event.target.value }))} placeholder="0.00" className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" /></label>
        <label className="text-xs font-semibold text-slate-600">Overhead budget<input required type="number" min="0" step="0.01" value={manualBudget.overhead} onChange={event => setManualBudget(current => ({ ...current, overhead: event.target.value }))} placeholder="0.00" className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" /></label>
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 px-3 py-2.5">
          <span className="block text-[10px] font-bold uppercase tracking-wide text-emerald-800">Total project cost / budget</span>
          <strong className="mt-1 block text-base tabular-nums text-emerald-900">{money(manualBudgetTotal)}</strong>
          <span className="text-[10px] text-emerald-800">Materials + Labor + Overhead</span>
        </div>
        <div className="flex items-end xl:col-span-4"><button type="submit" disabled={manualSaving} className="rounded-lg bg-[#173b68] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{manualSaving ? 'Saving budget…' : 'Save project budget'}</button></div>
      </form>}
    </Card>
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <Metric label="Total allocated budget" value={money(allocated)} note={`${number(projects.length)} projects with budget data`} tone="green"/>
      <Metric label="Total actual expenses" value={money(actual)} note="Matched to budgeted SOFs" tone="blue"/>
      <Metric label="Remaining budget" value={money(remaining)} note={remaining<0?'Over allocated budget':'Available budget'} tone={remaining<0?'red':'green'}/>
      <Metric label="Budget utilization" value={allocated? `${utilization.toFixed(1)}%`:'—'} note="Actual expenses ÷ allocated budget" tone={utilization>=100?'red':utilization>=80?'amber':'green'}/>
      <Metric label="Projects over budget" value={number(overBudget)} note="Actual cost exceeds allocation" tone={overBudget?'red':'green'}/>
    </div>
    <Card title="Budget utilization" note="Green: within budget · Amber: 80% or more utilized · Red: over budget">
      <div className="h-4 overflow-hidden rounded-full bg-slate-100"><div className={remaining<0?'h-full bg-rose-500':utilization>=80?'h-full bg-amber-500':'h-full bg-emerald-600'} style={{width:`${Math.min(100,Math.max(0,utilization))}%`}}/></div>
      <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-slate-500"><span>{utilization.toFixed(1)}% utilized</span><span>Variance: <b className={remaining<0?'text-rose-700':'text-emerald-700'}>{money(remaining)}</b></span></div>
    </Card>
    <Card title="Budget monitoring transactions" note="Budget-linked QuickBooks expenses for the selected period.">
      <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <label className="text-xs font-semibold text-slate-600">Transaction coverage<select value={exportType} onChange={e=>setExportType(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"><option value="year">Per Year</option><option value="month">Per Month</option><option value="range">Customized Date Range</option></select></label>
          {exportType==='year'&&<label className="text-xs font-semibold text-slate-600">Year<select value={exportYear} onChange={e=>setExportYear(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">{years.map(y=><option key={y} value={y}>{y}</option>)}</select></label>}
          {exportType==='month'&&<label className="text-xs font-semibold text-slate-600">Month<input type="month" value={exportMonth} onChange={e=>setExportMonth(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/></label>}
          {exportType==='range'&&<><label className="text-xs font-semibold text-slate-600">Start date<input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/></label><label className="text-xs font-semibold text-slate-600">End date<input type="date" min={startDate||undefined} value={endDate} onChange={e=>setEndDate(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/></label></>}
        </div>
        <p className="text-xs text-slate-500 xl:max-w-[240px]">The selected period filters the transaction table below and is also used for the XLSX export.</p>
        <button type="button" onClick={exportWorkbook} disabled={exporting||loading||!projects.length} className="rounded-lg bg-[#173b68] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{exporting?'Preparing XLSX…':'Export Budget XLSX'}</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1150px] border-collapse text-xs">
          <thead className="bg-[#242a32] text-white"><tr>{['Date','Type','Ref. No.','Entity','Particulars','Amount','Project Cost'].map(h=><th key={h} className="border border-slate-500 px-2.5 py-2.5 text-left font-bold">{h}</th>)}</tr></thead>
          <tbody>{rows.map(row=>{const p=projectMap.get(String(row.sof_key||''))||projectMap.get(String(row.sof_base||''));const amount=Number(row.debit||0)-Number(row.credit||0);return <tr key={row.id} className="odd:bg-white even:bg-slate-50"><td className="border border-slate-200 px-2 py-2 whitespace-nowrap">{shortDate(row.transaction_date)}</td><td className="border border-slate-200 px-2 py-2">{row.type||'—'}</td><td className="border border-slate-200 px-2 py-2">{row.num||row.sof_base||'—'}</td><td className="border border-slate-200 px-2 py-2">{row.name||'—'}</td><td className="border border-slate-200 px-2 py-2 max-w-[320px] whitespace-normal">{row.memo||row.account||'—'}</td><td className="border border-slate-200 px-2 py-2 text-right tabular-nums">{money(amount)}</td><td className="border border-slate-200 bg-emerald-50 px-2 py-2 text-right font-semibold tabular-nums">{p?money(p.actual_cost):'—'}</td></tr>})}</tbody>
        </table>
        {!rows.length&&!loading&&!loadingMore&&<p className="p-6 text-center text-sm text-slate-500">No budget-linked transactions found.</p>}
        {loadingMore&&<p className="p-4 text-center text-xs text-slate-500">Loading budget transactions…</p>}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500"><span>{number(rows.length)} loaded rows · {number(projects.length)} budgeted projects</span>{hasMore&&<button type="button" onClick={()=>loadRows(false)} disabled={loadingMore} className="rounded-lg border border-slate-300 px-3 py-2 font-semibold text-slate-700 disabled:opacity-50">Load more</button>}</div>
    </Card>
    <Card title="Project budget register" note="Budget components are shown separately. Actual cost is matched by SOF to QuickBooks transactions.">
      <div className="overflow-x-auto"><table className="w-full min-w-[1180px] text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Project','SOF','Materials budget','Labor budget','Overhead budget','Total budget','Actual cost','Remaining','Utilization','Status'].map(h=><th key={h} className="px-3 py-3 text-left">{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{projects.map(p=>{const left=Number(p.allocated_budget||0)-Number(p.actual_cost||0);const pctValue=Number(p.allocated_budget||0)?Number(p.actual_cost||0)/Number(p.allocated_budget||0)*100:0;return <tr key={p.project_key}><td className="px-3 py-3 font-medium">{p.project_name||'Unnamed project'}</td><td className="px-3 py-3">{p.project_key}</td><td className="px-3 py-3 text-right tabular-nums">{money(p.materials_budget)}</td><td className="px-3 py-3 text-right tabular-nums">{money(p.labor_budget)}</td><td className="px-3 py-3 text-right tabular-nums">{money(p.overhead_budget)}</td><td className="px-3 py-3 text-right font-semibold tabular-nums">{money(p.allocated_budget)}</td><td className="px-3 py-3 text-right tabular-nums">{money(p.actual_cost)}</td><td className={`px-3 py-3 text-right tabular-nums ${left<0?'text-rose-700':'text-emerald-700'}`}>{money(left)}</td><td className="px-3 py-3 text-right tabular-nums">{pctValue.toFixed(1)}%</td><td className="px-3 py-3"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${left<0?'bg-rose-50 text-rose-700':pctValue>=80?'bg-amber-50 text-amber-700':'bg-emerald-50 text-emerald-700'}`}>{left<0?'Over budget':pctValue>=80?'Near limit':'Within budget'}</span></td></tr>})}</tbody></table></div>
    </Card>
  </Shell>
}

function TransactionDetails() {
  const [company, setCompany] = useState('Greenlight Power Inc.')
  const { months: availableMonths } = useMonths(company)
  const exportYears = useMemo(() => [...new Set(availableMonths.map(value => value.slice(0,4)))].sort(), [availableMonths])
  const [exportType, setExportType] = useState('year')
  const [exportYear, setExportYear] = useState('')
  const [exportMonth, setExportMonth] = useState('')
  const [exportStartDate, setExportStartDate] = useState('')
  const [exportEndDate, setExportEndDate] = useState('')
  const [rows, setRows] = useState([])
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [division, setDivision] = useState('all')
  const [category, setCategory] = useState('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [savedViews, setSavedViews] = useState([])
  const [viewName, setViewName] = useState('')
  const [expandedTransactionId, setExpandedTransactionId] = useState(null)
  const [cursorStack, setCursorStack] = useState([])
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportSuccess, setExportSuccess] = useState('')
  const pageSize = 50
  const cursor = cursorStack[cursorStack.length - 1] || null
  useEffect(() => { if (exportYears.length && !exportYears.includes(exportYear)) setExportYear(exportYears.at(-1)); if (availableMonths.length && !availableMonths.includes(exportMonth)) setExportMonth(availableMonths[0]); }, [exportYears, availableMonths, exportYear, exportMonth])

  useEffect(() => {
    try { setSavedViews(JSON.parse(window.localStorage.getItem(`eworks.transactionViews.${company}`) || '[]')) }
    catch { setSavedViews([]) }
  }, [company])

  const saveCurrentView = () => {
    const name = viewName.trim()
    if (!name) return
    const view = { id: Date.now(), name, division, category, startDate, endDate, appliedSearch }
    setSavedViews(current => {
      const next = [...current.filter(item => item.name.toLowerCase() !== name.toLowerCase()), view]
      try { window.localStorage.setItem(`eworks.transactionViews.${company}`, JSON.stringify(next)) } catch { /* Storage may be unavailable in private browsing. */ }
      return next
    })
    setViewName('')
  }
  const applySavedView = view => {
    setDivision(view.division || 'all')
    setCategory(view.category || 'all')
    setStartDate(view.startDate || '')
    setEndDate(view.endDate || '')
    setSearchTerm(view.appliedSearch || '')
    setAppliedSearch(view.appliedSearch || '')
    setCursorStack([])
  }
  const resetTransactionFilters = () => {
    setDivision('all'); setCategory('all'); setStartDate(''); setEndDate('')
    setSearchTerm(''); setAppliedSearch(''); setCursorStack([])
  }

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    const load = async () => {
      try {
        let query = supabase.from('income_all_transactions')
          .select('id,company,division,project_group,type,transaction_date,name,sof_base,sof_label,memo,account,debit,credit,balance,category')
          .eq('company', company)
          .order('transaction_date', { ascending: false })
          .order('id', { ascending: false })
          .limit(pageSize + 1)
        if (division !== 'all') query = query.eq('division', division)
        if (startDate) query = query.gte('transaction_date', startDate)
        if (endDate) query = query.lte('transaction_date', endDate)
        if (category !== 'all') query = query.eq('category', category)
        const searchValue = appliedSearch.trim().replace(/[,%()]/g, ' ').replace(/\s+/g, ' ')
        const orFilters = []
        if (searchValue) orFilters.push(`or(project_group.ilike.%${searchValue}%,name.ilike.%${searchValue}%,memo.ilike.%${searchValue}%,account.ilike.%${searchValue}%,sof_base.ilike.%${searchValue}%,sof_label.ilike.%${searchValue}%,type.ilike.%${searchValue}%)`)
        if (cursor) orFilters.push(`or(transaction_date.lt.${cursor.date},and(transaction_date.eq.${cursor.date},id.lt.${cursor.id}))`)
        if (orFilters.length) query = query.or(orFilters.length === 1 ? orFilters[0] : `and(${orFilters.join(',')})`)
        const { data, error: queryError } = await query
        if (queryError) throw queryError
        if (!active) return
        const result = data || []
        setHasMore(result.length > pageSize)
        setRows(result.slice(0, pageSize))
      } catch (loadError) {
        if (active) { setError(loadError?.message || 'Unable to load transactions.'); setRows([]); setHasMore(false) }
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => { active = false }
  }, [startDate, endDate, company, division, category, appliedSearch, cursor?.date, cursor?.id])

  const resetFilters = () => setCursorStack([])
  const nextPage = () => {
    if (!rows.length || !hasMore) return
    const last = rows[rows.length - 1]
    setCursorStack(current => [...current, { date: last.transaction_date, id: last.id }])
  }
  const previousPage = () => setCursorStack(current => current.slice(0, -1))

  const exportCsv = async () => {
    if (exporting) return
    let exportFrom = ''; let exportTo = ''
    if (exportType === 'year' && exportYear) { exportFrom = `${exportYear}-01-01`; exportTo = `${exportYear}-12-31` }
    else if (exportType === 'month' && exportMonth) { const [y,m] = exportMonth.split('-').map(Number); exportFrom = `${exportMonth}-01`; exportTo = new Date(Date.UTC(y,m,0)).toISOString().slice(0,10) }
    else if (exportType === 'range') { exportFrom = exportStartDate; exportTo = exportEndDate }
    if (!exportFrom || !exportTo) { setError('Choose a complete export coverage period.'); return }
    if (exportFrom > exportTo) { setError('Export start date must be on or before the end date.'); return }
    setExporting(true)
    setError(''); setExportSuccess('')
    try {
      const exported = []
      const batchSize = 1000
      for (let offset = 0; ; offset += batchSize) {
        let query = supabase.from('income_all_transactions')
          .select('id,company,division,project_group,type,transaction_date,name,sof_base,sof_label,memo,account,debit,credit,balance,category')
          .eq('company', company)
          .order('transaction_date', { ascending: false })
          .order('id', { ascending: false })
          .range(offset, offset + batchSize - 1)
        if (division !== 'all') query = query.eq('division', division)
        query = query.gte('transaction_date', exportFrom).lte('transaction_date', exportTo)
        if (category !== 'all') query = query.eq('category', category)
        const searchValue = appliedSearch.trim().replace(/[,%()]/g, ' ').replace(/\s+/g, ' ')
        if (searchValue) query = query.or([`project_group.ilike.%${searchValue}%`, `name.ilike.%${searchValue}%`, `memo.ilike.%${searchValue}%`, `account.ilike.%${searchValue}%`, `sof_base.ilike.%${searchValue}%`, `sof_label.ilike.%${searchValue}%`, `type.ilike.%${searchValue}%`].join(','))
        const { data, error: queryError } = await query
        if (queryError) throw queryError
        const batch = data || []
        exported.push(...batch)
        if (batch.length < batchSize) break
      }
      const headers = ['COMPANY','DIVISION','TYPE','DATE','PROJECT CLIENT','NAME / PAYEE','SOF #','MEMO DESC.','ACCOUNT','DEBIT','CREDIT','RUNNING BALANCE','CATEGORY']
      const csvCell = value => {
        const text = value == null ? '' : String(value)
        return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text
      }
      const lines = [headers, ...exported.map(row => [
        row.company, row.division, row.type, row.transaction_date, row.project_group, row.name,
        row.sof_base || row.sof_label, row.memo, row.account, row.debit, row.credit,
        row.balance, row.category,
      ])].map(line => line.map(csvCell).join(','))
      const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      const companySlug = company === 'Greenlight Power Inc.' ? 'greenlight' : 'gemcor'
      const divisionSlug = division === 'all' ? 'all-divisions' : division.toLowerCase()
      anchor.href = url
      anchor.download = `e-works-${companySlug}-${divisionSlug}-transactions-${exportFrom}-to-${exportTo}.csv`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      setExportSuccess(`${number(exported.length)} transactions exported for ${exportFrom} to ${exportTo}.`)
    } catch (exportError) {
      setError(exportError?.message || 'Unable to export the filtered transactions.')
    } finally {
      setExporting(false)
    }
  }

  return <Shell page="transactions">
    <div className="mb-6 flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div><h1 className="text-2xl font-semibold text-slate-950">All Transactions</h1><p className="mt-1 text-sm text-slate-500">Company-separated QuickBooks ledger. Filters are applied in the database before rows are returned.</p></div>
        <a href="#/dashboard" className="text-sm font-semibold text-emerald-700 hover:text-emerald-900">← Back to Financial Monitor</a>
      </div>
      <div className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-sm font-semibold text-slate-800">Transaction filters</h2><p className="text-xs text-slate-500">Use one set of filters to narrow the ledger and its search results.</p></div><button type="button" onClick={() => { resetTransactionFilters(); setCompany('Greenlight Power Inc.') }} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Reset filters</button></div>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <label className="text-xs font-semibold text-slate-600">Company<select value={company} onChange={e => {setCompany(e.target.value);setCursorStack([])}} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800"><option value="Greenlight Power Inc.">Greenlight Power Inc.</option><option value="Gemcor (Greenmetal Electric)">Gemcor (Greenmetal Electric)</option></select></label>
          <label className="text-xs font-semibold text-slate-600">Division<select value={division} onChange={e => {setDivision(e.target.value);setCursorStack([])}} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800"><option value="all">All divisions</option><option value="CIVILWORKS">Civilworks</option><option value="EWORKS">Eworks</option><option value="SUPPLY">Supply</option><option value="All Transactions">All Transactions</option></select></label>
          <label className="text-xs font-semibold text-slate-600">From date<input type="date" value={startDate} onChange={e => {setStartDate(e.target.value);setCursorStack([])}} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-800" /></label>
          <label className="text-xs font-semibold text-slate-600">To date<input type="date" value={endDate} min={startDate || undefined} onChange={e => {setEndDate(e.target.value);setCursorStack([])}} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-800" /></label>
          <label className="text-xs font-semibold text-slate-600">Category<select value={category} onChange={e => {setCategory(e.target.value);setCursorStack([])}} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800"><option value="all">All categories</option><option value="Revenue">Revenue</option><option value="Materials">Materials</option><option value="Overhead">Overhead</option><option value="Labor">Labor</option><option value="Other">Other</option></select></label>
          <label className="min-w-0 text-xs font-semibold text-slate-600 xl:col-span-1">Search transactions<input value={searchTerm} onChange={event => setSearchTerm(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { setAppliedSearch(searchTerm.trim()); setCursorStack([]) } }} placeholder="Client, SOF, memo, account or type" className="mt-1 block w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-slate-500">Company, division, date and category filters update the ledger automatically. Search by keyword and press Search.</p><button type="button" onClick={() => {setAppliedSearch(searchTerm.trim());setCursorStack([])}} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800">Search</button></div>
      </div>
    </div>
    <div className="mb-4 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
      <label className="text-xs font-semibold text-slate-600">Export coverage
        <select value={exportType} onChange={e => setExportType(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
          <option value="year">Per Year</option><option value="month">Per Month</option><option value="range">Customized Date Range</option>
        </select>
      </label>
      {exportType === 'year' ? (
        <label className="text-xs font-semibold text-slate-600">Year
          <select value={exportYear} onChange={e => setExportYear(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            {exportYears.map(year => <option key={year} value={year}>{year}</option>)}
          </select>
        </label>
      ) : null}
      {exportType === 'month' ? (
        <label className="text-xs font-semibold text-slate-600">Month
          <input type="month" value={exportMonth} onChange={e => setExportMonth(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </label>
      ) : null}
      {exportType === 'range' ? (
        <>
          <label className="text-xs font-semibold text-slate-600">Start date
            <input type="date" value={exportStartDate} onChange={e => setExportStartDate(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="text-xs font-semibold text-slate-600">End date
            <input type="date" min={exportStartDate || undefined} value={exportEndDate} onChange={e => setExportEndDate(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
        </>
      ) : null}
    </div>
    <div className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">

      <div className="mt-3 flex min-w-0 flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-end">
        <label className="min-w-0 flex-1 text-xs font-semibold text-slate-600">Save current filters<input value={viewName} onChange={event => setViewName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') saveCurrentView() }} placeholder="e.g. Eworks monthly expenses" maxLength={50} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
        <button type="button" onClick={saveCurrentView} disabled={!viewName.trim()} className="rounded-lg border border-emerald-700 px-3 py-2 text-sm font-semibold text-emerald-800 disabled:cursor-not-allowed disabled:opacity-40">Save view</button>
        {savedViews.length > 0 && <label className="min-w-0 flex-1 text-xs font-semibold text-slate-600">Saved views<select defaultValue="" onChange={event => { const view = savedViews.find(item => String(item.id) === event.target.value); if (view) applySavedView(view); event.target.value = '' }} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"><option value="">Choose a saved view…</option>{savedViews.map(view => <option key={view.id} value={view.id}>{view.name}</option>)}</select></label>}
      </div>
      {appliedSearch && <p className="mt-2 text-xs text-slate-500">Search results for <b className="text-slate-700">{appliedSearch}</b> · company-scoped records only.</p>}
    </div>
    {error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
    {exportSuccess && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{exportSuccess}</div>}
    <div className="overflow-hidden rounded-2xl border border-emerald-100 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-sm font-semibold text-slate-900">QuickBooks transaction ledger · {company}</h2><p className="mt-1 text-xs text-slate-500">Actual transaction dates · newest first · 50-row keyset pagination · category retained</p></div><div className="flex items-center gap-2"><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">{rows.length} records on this page</span><button type="button" onClick={exportCsv} disabled={exporting || loading} className="rounded-lg bg-[#173b68] px-3 py-2 text-xs font-semibold text-white hover:bg-[#102d50] disabled:cursor-not-allowed disabled:opacity-50">{exporting ? 'Preparing CSV…' : 'Export CSV'}</button></div></div>
      <div className="overflow-x-auto"><table className="all-transactions-table w-full text-left text-sm"><colgroup><col style={{ width: '6%' }} /><col style={{ width: '10%' }} /><col style={{ width: '9%' }} /><col style={{ width: '14%' }} /><col style={{ width: '7%' }} /><col style={{ width: '21%' }} /><col style={{ width: '12%' }} /><col style={{ width: '7%' }} /><col style={{ width: '7%' }} /><col style={{ width: '7%' }} /></colgroup><thead className="bg-[#173b68] text-xs uppercase text-white"><tr><th className="px-3 py-3">Details</th>{['TYPE','DATE','PROJECT CLIENT','SOF #','MEMO DESC.','ACCOUNT','DEBIT','CREDIT','RUNNING BALANCE'].map(x => <th key={x} className="whitespace-normal px-3 py-3">{x}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{rows.map(row => <React.Fragment key={row.id}><tr className={expandedTransactionId === row.id ? 'bg-emerald-50/60' : ''}><td className="px-3 py-3"><button type="button" aria-expanded={expandedTransactionId === row.id} onClick={() => setExpandedTransactionId(current => current === row.id ? null : row.id)} className="rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 hover:border-emerald-600 hover:text-emerald-800">{expandedTransactionId === row.id ? 'Hide' : 'View'}</button></td><td className="px-3 py-3">{row.type || '—'}</td><td className="px-3 py-3">{shortDate(row.transaction_date)}</td><td className="truncate px-3 py-3" title={row.project_group}>{row.project_group || '—'}</td><td className="px-3 py-3">{row.sof_base || row.sof_label || '—'}</td><td className="whitespace-normal break-words px-3 py-3"><div className="text-slate-700" title={row.memo}>{row.memo || '—'}</div></td><td className="truncate px-3 py-3" title={row.account}>{row.account || '—'}</td><td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{money(row.debit)}</td><td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{money(row.credit)}</td><td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{money(row.balance)}</td></tr>{expandedTransactionId === row.id && <tr className="bg-emerald-50/40"><td colSpan={10} className="px-4 py-4"><div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4"><div><span className="block text-[11px] font-semibold uppercase text-slate-500">Company</span><b className="break-words text-sm text-slate-800">{row.company || company}</b></div><div><span className="block text-[11px] font-semibold uppercase text-slate-500">Division</span><b className="break-words text-sm text-slate-800">{row.division || '—'}</b></div><div><span className="block text-[11px] font-semibold uppercase text-slate-500">Category</span><b className="break-words text-sm text-slate-800">{row.category || '—'}</b></div><div><span className="block text-[11px] font-semibold uppercase text-slate-500">Name / Payee</span><b className="break-words text-sm text-slate-800">{row.name || '—'}</b></div><div><span className="block text-[11px] font-semibold uppercase text-slate-500">Transaction ID</span><b className="break-all text-sm text-slate-800">{row.id}</b></div><div className="sm:col-span-2 lg:col-span-4"><span className="block text-[11px] font-semibold uppercase text-slate-500">Memo description</span><p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700">{row.memo || 'No memo recorded.'}</p></div></div></td></tr>}</React.Fragment>)}</tbody></table>{!rows.length && !loading && !error && <div className="p-8 text-center text-sm text-slate-500">No transactions found for these filters. Check whether a QuickBooks upload exists for the selected company.</div>}{loading && <div className="p-5 text-center text-sm text-slate-500">Loading transactions…</div>}</div>
      <div className="flex items-center justify-between gap-3 border-t border-slate-100 p-3 text-sm text-slate-500"><span>Page {cursorStack.length + 1} · {rows.length} records shown</span><div className="flex items-center gap-2"><button disabled={!cursorStack.length || loading} onClick={previousPage} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Previous</button><button disabled={!hasMore || loading} onClick={nextPage} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Next 50</button></div></div>
    </div>
  </Shell>
}


function SofBudgetWorkspace() {
  const [company, setCompany] = useState('Greenlight Power Inc.')
  const { months, error: monthsError, loading: monthsLoading } = useMonths(company)
  const years = [...new Set(months.map(value => value.slice(0,4)))].sort((a,b) => b.localeCompare(a))
  const [year, setYear] = useState('')
  const [reports, setReports] = useState([])
  const [references, setReferences] = useState([])
  const [saved, setSaved] = useState({})
  const [drafts, setDrafts] = useState({})
  const [loadingEstimates, setLoadingEstimates] = useState(true)
  const [loadingActuals, setLoadingActuals] = useState(true)
  const loading = loadingEstimates || loadingActuals
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const PAGE_SIZE = 20

  useEffect(() => {
    if (years.length && !years.includes(year)) setYear(years[0])
    if (!years.length) setYear('')
  }, [months.join('|')])

  useEffect(() => {
    let active = true
    const load = async () => {
      setLoadingEstimates(true)
      setError('')
      setMessage('')
      try {
        const [referenceResult, estimateResult] = await Promise.all([
          supabase.from('income_reference_projects')
            .select('sof_number,sof_key,sof_base,project_name,client_name')
            .limit(5000),
          supabase.from('income_sof_cost_estimates')
            .select('sof_base,progress_pct,estimated_materials,estimated_labor,estimated_overhead')
            .eq('company', company)
            .limit(5000),
        ])
        if (referenceResult.error) throw referenceResult.error
        if (estimateResult.error) throw estimateResult.error
        if (!active) return
        setReferences(referenceResult.data || [])
        const next = {}
        for (const row of estimateResult.data || []) {
          next[String(row.sof_base)] = {
            progress: String(row.progress_pct ?? ''),
            materials: String(row.estimated_materials ?? ''),
            labor: String(row.estimated_labor ?? ''),
            overhead: String(row.estimated_overhead ?? ''),
          }
        }
        setSaved(next)
        setDrafts(next)
      } catch (e) {
        if (active) setError(e?.message || 'Unable to load saved SOF estimates.')
      } finally {
        if (active) setLoadingEstimates(false)
      }
    }
    load()
    return () => { active = false }
  }, [company])

  const yearMonths = year ? months.filter(value => value.startsWith(year)) : months
  useEffect(() => {
    let active = true
    const loadActuals = async () => {
      if (!yearMonths.length) {
        setReports([])
        setLoadingActuals(false)
        return
      }
      setLoadingActuals(true)
      setError('')
      try {
        const next = []
        const monthsToLoad = [...yearMonths].reverse()
        // Limit concurrency to two months (four RPCs) to reduce wait time
        // without creating the burst that previously caused database timeouts.
        for (let i = 0; i < monthsToLoad.length; i += 2) {
          const monthBatch = monthsToLoad.slice(i, i + 2)
          const batch = await Promise.all(monthBatch.map(async m => {
            const [financialResult, metadataResult] = await Promise.all([
              supabase.rpc('income_financial_monitor_month', {
                p_month: m + '-01', p_company: company, p_category: 'all',
              }),
              supabase.rpc('income_sof_metadata_month', {
                p_month: m + '-01', p_company: company,
              }),
            ])
            if (financialResult.error) throw financialResult.error
            if (metadataResult.error) throw metadataResult.error
            return {
              month:m,
              sof_rows:financialResult.data?.sof_rows || [],
              metadata_rows:metadataResult.data || [],
            }
          }))
          next.push(...batch)
        }
        if (active) setReports(next)
      } catch (e) {
        if (active) setError(e?.message || 'Unable to load QuickBooks actuals.')
      } finally {
        if (active) setLoadingActuals(false)
      }
    }
    loadActuals()
    return () => { active = false }
  }, [company, yearMonths.join('|')])

  const rows = useMemo(() => {
    const groups = new Map()
    const metadataBySof = new Map()

    for (const report of reports.filter(item => !year || item.month.startsWith(year))) {
      for (const item of report.metadata_rows || []) {
        const rawBase = String(item.sof_base || item.sof_key || '').trim()
        const match = rawBase.match(/\d+/)
        const base = match ? String(Number(match[0])) : ''
        const key = !base || String(item.sof_key || '').toUpperCase() === 'UNASSIGNED' ? 'UNASSIGNED' : base
        const current = metadataBySof.get(key) || {
          projectClients:new Set(),
          memoDescriptions:new Set(),
          memoDate:'',
          memoEntries:0,
        }
        if (item.project_client) current.projectClients.add(String(item.project_client).trim())
        if (item.memo_description) {
          const memoDate = String(item.memo_date || '')
          if (!current.memoDate || memoDate > current.memoDate) {
            current.memoDescriptions = new Set([String(item.memo_description).trim()])
            current.memoDate = memoDate
          } else if (memoDate === current.memoDate) {
            current.memoDescriptions.add(String(item.memo_description).trim())
          }
        }
        current.memoEntries += Number(item.memo_entries || 0)
        metadataBySof.set(key, current)
      }
      for (const row of report.sof_rows || []) {
        const rawBase = String(row.sof_base || row.sof_key || '').trim()
        const baseMatch = rawBase.match(/\d+/)
        const base = baseMatch ? String(Number(baseMatch[0])) : ''
        const unassigned = !base || String(row.sof_key || '').toUpperCase() === 'UNASSIGNED'
        const key = unassigned ? 'UNASSIGNED' : base
        const current = groups.get(key) || {
          key, base, displayBase:baseMatch?.[0] || base, unassigned, project: '', projectClient:'', memoDescription:'', memoDate:'', memoEntries:0, income:0, materials:0, labor:0, overhead:0, other:0,
        }
        current.income += Number(row.revenue || 0)
        current.materials += Number(row.materials || 0)
        current.labor += Number(row.labor || 0)
        current.overhead += Number(row.overhead || 0)
        current.other += Number(row.other_cost || 0)
        groups.set(key,current)
      }
    }

    for (const ref of references) {
      const raw = String(ref.sof_base || ref.sof_key || ref.sof_number || '').trim()
      const match = raw.match(/\d+/)
      if (!match) continue
      const base = String(Number(match[0]))
      const current = groups.get(base) || {
        key:base, base, displayBase:raw, unassigned:false, project:'', projectClient:'', memoDescription:'', memoDate:'', memoEntries:0, income:0, materials:0, labor:0, overhead:0, other:0,
      }
      if (!current.project && ref.project_name) current.project = ref.project_name
      if (!current.projectClient && ref.client_name) current.projectClient = String(ref.client_name).trim()
      groups.set(base,current)
    }

    for (const base of Object.keys(drafts)) {
      if (!/^\d+$/.test(base)) continue
      if (!groups.has(base)) groups.set(base, {
        key:base, base, displayBase:base, unassigned:false, project:'', projectClient:'', memoDescription:'', memoDate:'', memoEntries:0, income:0, materials:0, labor:0, overhead:0, other:0,
      })
    }

    for (const [key, metadata] of metadataBySof) {
      const current = groups.get(key)
      if (!current) continue
      if (metadata.projectClients.size) {
        const classifiedClients = [...metadata.projectClients].filter(value => value && value.toLowerCase() !== 'unclassified')
        const clientLabels = classifiedClients.length
          ? classifiedClients
          : current.projectClient ? [] : [...metadata.projectClients]
        if (clientLabels.length) {
          current.projectClient = [...new Set([
            ...(current.projectClient ? [current.projectClient] : []),
            ...clientLabels,
          ])].sort((a,b) => a.localeCompare(b)).join(' / ')
        }
      }
      current.memoDescription = [...(metadata.memoDescriptions || [])]
        .filter(Boolean)
        .sort((a,b) => a.localeCompare(b))
        .join(' / ')
      current.memoDate = metadata.memoDate
      current.memoEntries = metadata.memoEntries
    }

    return [...groups.values()].sort((a,b) => {
      if (a.unassigned) return 1
      if (b.unassigned) return -1
      return Number(a.base)-Number(b.base)
    }).map(row => {
      const estimate = drafts[row.key] || {}
      const estimatedMaterials = row.unassigned ? null : Number(estimate.materials || 0)
      const estimatedLabor = row.unassigned ? null : Number(estimate.labor || 0)
      const estimatedOverhead = row.unassigned ? null : Number(estimate.overhead || 0)
      const estimatedTotal = row.unassigned ? null : estimatedMaterials + estimatedLabor + estimatedOverhead
      const actualTotal = row.materials + row.labor + row.overhead + row.other
      return {
        ...row,
        progress: row.unassigned ? null : estimate.progress,
        estimatedMaterials, estimatedLabor, estimatedOverhead,
        estimatedTotal, actualTotal,
        variance: row.unassigned ? null : estimatedTotal - actualTotal,
      }
    })
  }, [reports, references, year, drafts])

  useEffect(() => { setPage(0) }, [company, year, search])

  const visibleRows = rows.filter(row => {
    const query = search.trim().toLowerCase()
    return !query || (row.unassigned ? 'n/a unassigned' : 'sof ' + row.base).includes(query) || String(row.project || '').toLowerCase().includes(query) || String(row.projectClient || '').toLowerCase().includes(query) || String(row.memoDescription || '').toLowerCase().includes(query)
  })

  const pageCount = Math.max(1, Math.ceil(visibleRows.length / PAGE_SIZE))
  const pageRows = visibleRows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
  const firstRow = visibleRows.length ? page * PAGE_SIZE + 1 : 0
  const lastRow = Math.min((page + 1) * PAGE_SIZE, visibleRows.length)

  const setField = (row, field, value) => {
    if (row.unassigned || saving) return
    setError('')
    setMessage('')
    setDrafts(current => ({ ...current, [row.key]: { ...(current[row.key] || {}), [field]: value } }))
  }

  const defaultDraft = { progress:'', materials:'', labor:'', overhead:'' }
  const isDirty = Object.keys(drafts).some(key => {
    const current = drafts[key] || defaultDraft
    const previous = saved[key] || defaultDraft
    return ['progress','materials','labor','overhead'].some(field => String(current[field] ?? '') !== String(previous[field] ?? ''))
  })

  const save = async () => {
    const changed = [...new Set([...Object.keys(drafts), ...Object.keys(saved)])].filter(key => {
      const current = drafts[key] || defaultDraft
      const previous = saved[key] || defaultDraft
      return ['progress','materials','labor','overhead'].some(field => String(current[field] ?? '') !== String(previous[field] ?? ''))
    })
    if (!changed.length || saving) return

    let payload
    try {
      payload = changed.map(base => {
        const row = drafts[base] || defaultDraft
        const progress = Number(row.progress || 0)
        const materials = Number(row.materials || 0)
        const labor = Number(row.labor || 0)
        const overhead = Number(row.overhead || 0)
        if (![progress, materials, labor, overhead].every(Number.isFinite)) {
          throw new Error(`Enter valid numeric estimates for SOF ${base}.`)
        }
        if ([materials, labor, overhead].some(value => value < 0)) {
          throw new Error(`Estimated costs cannot be negative for SOF ${base}.`)
        }
        return {
          company,
          sof_base:base,
          progress_pct:Math.min(100,Math.max(0,progress)),
          estimated_materials:materials,
          estimated_labor:labor,
          estimated_overhead:overhead,
        }
      })
    } catch (validationError) {
      setError(validationError?.message || 'Check the estimate values before saving.')
      return
    }

    setSaving(true)
    setError('')
    setMessage('')
    try {
      const { data, error: saveError } = await supabase.from('income_sof_cost_estimates')
        .upsert(payload, { onConflict:'company,sof_base' })
        .select('sof_base')
      if (saveError) throw saveError
      if ((data || []).length !== payload.length) {
        throw new Error(`Only ${(data || []).length} of ${payload.length} SOF estimates were confirmed as saved. Refresh and verify before continuing.`)
      }
      const next = { ...saved }
      for (const row of payload) next[row.sof_base] = {
        progress:String(row.progress_pct), materials:String(row.estimated_materials),
        labor:String(row.estimated_labor), overhead:String(row.estimated_overhead),
      }
      setSaved(next)
      setDrafts(current => ({ ...current, ...next }))
      setMessage(changed.length + ' SOF estimate(s) saved successfully.')
    } catch (saveError) {
      setError(saveError?.message || 'Unable to save SOF estimates. Your unsaved entries have been kept on screen.')
    } finally {
      setSaving(false)
    }
  }

  const formatAmount = value => value == null || !Number.isFinite(Number(value)) ? 'N/A' : Number(value).toLocaleString('en-PH', { minimumFractionDigits:2, maximumFractionDigits:2 })
  const moneyInput = (row, field, label) => <input
    aria-label={label}
    type="number" min="0" step="0.01"
    value={drafts[row.key]?.[field] ?? ''}
    onChange={e => setField(row,field,e.target.value)}
    disabled={saving}
    className="sof-sheet-input"
  />
  const progressInput = row => row.unassigned
    ? <span className="sof-sheet-na">N/A</span>
    : <div className="sof-sheet-progress"><input aria-label={'Project progress for SOF '+row.base}
        type="number" min="0" max="100" step="1"
        value={drafts[row.key]?.progress ?? ''}
        disabled={saving}
        onChange={e => setField(row,'progress',e.target.value)}
        className="sof-sheet-progress-input" /><span>%</span></div>

  const totalIncome = visibleRows.reduce((sum,row) => sum + row.income,0)
  const totalEstimated = visibleRows.reduce((sum,row) => sum + (row.estimatedTotal || 0),0)
  const totalActual = visibleRows.reduce((sum,row) => sum + row.actualTotal,0)
  const totalVariance = visibleRows.reduce((sum,row) => sum + (row.variance || 0),0)

  return <Shell>
    <div className="sof-sheet-page">
      <div className="sof-sheet-toolbar">
        <div>
          <h1>Per-SOF Budget Tracker</h1>
          <p>Estimated costs and progress compared with QuickBooks income and actual expenses.</p>
        </div>
        <div className="sof-sheet-controls">
          <label>Company<select value={company} disabled={saving} onChange={e => setCompany(e.target.value)}>{COMPANY_OPTIONS.map(value => <option key={value}>{value}</option>)}</select></label>
          <label>Year<select value={year} disabled={saving} onChange={e => setYear(e.target.value)}><option value="">All years</option>{years.map(value => <option key={value}>{value}</option>)}</select></label>
          <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search SOF, client, or memo…" aria-label="Search SOF" />
          <button type="button" className="sof-sheet-save" onClick={save} disabled={!isDirty || saving}>{saving ? 'Saving…' : 'Save estimates'}</button>
        </div>
      </div>
      {message && <div className="sof-sheet-message">{message}</div>}
      {(error || monthsError) && <div className="sof-sheet-error" role="alert">{error || monthsError}</div>}
      <section className="sof-sheet-panel">
        <div className="sof-sheet-panel-heading">
          <div><h2>SOF Cost Monitoring</h2><p>{year || 'All years'} · {number(visibleRows.length)} rows</p></div>
          <div className="sof-sheet-totals">
            <span>Income <b>{formatAmount(totalIncome)}</b></span>
            <span>Estimated <b>{formatAmount(totalEstimated)}</b></span>
            <span>Actual <b>{formatAmount(totalActual)}</b></span>
            <span>Variance <b>{formatAmount(totalVariance)}</b></span>
          </div>
        </div>
        {loading || monthsLoading ? <p className="sof-sheet-loading">Loading SOF actuals…</p> : <div className="sof-sheet-scroll">
          <table className="sof-budget-table sof-budget-sheet">
            <colgroup>
              <col className="sof-col-number"/><col className="sof-col-progress"/><col className="sof-col-income"/>
              <col className="sof-col-estimate"/><col className="sof-col-estimate"/><col className="sof-col-estimate"/>
              <col className="sof-col-total"/><col className="sof-col-actual"/><col className="sof-col-actual"/>
              <col className="sof-col-actual"/><col className="sof-col-actual"/><col className="sof-col-total"/><col className="sof-col-variance"/>
              <col className="sof-col-client"/><col className="sof-col-memo"/>
            </colgroup>
            <thead><tr>
              <th>SOF #</th><th>Project Progress (%)</th><th>INCOME</th>
              <th>Est. Materials</th><th>Est. Labor</th><th>Est. Overhead</th>
              <th>Total Estimated Cost</th><th>Actual Materials</th><th>Actual Labor</th>
              <th>Actual Overhead</th><th>Actual Other</th><th>Total Actual Cost</th><th>Cost Variance</th>
              <th>Project Client / Vendor</th><th>Memo Desc.</th>
            </tr></thead>
            <tbody>{pageRows.map(row => <tr key={row.key}>
              <td className="sof-sheet-sof">{row.unassigned ? 'N/A' : 'SOF ' + (row.displayBase || row.base)}</td>
              <td>{progressInput(row)}</td>
              <td>{formatAmount(row.income)}</td>
              <td>{row.unassigned ? <span className="sof-sheet-na">N/A</span> : moneyInput(row,'materials','Estimated materials for SOF '+row.base)}</td>
              <td>{row.unassigned ? <span className="sof-sheet-na">N/A</span> : moneyInput(row,'labor','Estimated labor for SOF '+row.base)}</td>
              <td>{row.unassigned ? <span className="sof-sheet-na">N/A</span> : moneyInput(row,'overhead','Estimated overhead for SOF '+row.base)}</td>
              <td className="sof-sheet-total">{formatAmount(row.estimatedTotal)}</td>
              <td>{formatAmount(row.materials)}</td><td>{formatAmount(row.labor)}</td><td>{formatAmount(row.overhead)}</td><td>{formatAmount(row.other)}</td>
              <td className="sof-sheet-total">{formatAmount(row.actualTotal)}</td>
              <td className={'sof-sheet-variance' + (row.variance == null ? '' : row.variance < 0 ? ' is-negative' : row.variance > 0 ? ' is-positive' : '')}>{formatAmount(row.variance)}</td>
              <td className="sof-sheet-client"><span className="sof-sheet-client-copy" title={row.projectClient || 'No project client or vendor recorded'}>{row.projectClient || '—'}</span></td>
              <td className="sof-sheet-memo"><span className="sof-sheet-memo-copy" title={row.memoDescription || 'No memo recorded'}>{row.memoDescription || '—'}</span></td>
            </tr>)}</tbody>
            <tfoot><tr>
              <td colSpan="2">TOTAL</td><td>{formatAmount(totalIncome)}</td>
              <td colSpan="3"></td><td>{formatAmount(totalEstimated)}</td>
              <td colSpan="4"></td><td>{formatAmount(totalActual)}</td><td>{formatAmount(totalVariance)}</td><td></td><td></td>
            </tr></tfoot>
          </table>
          {!visibleRows.length && <p className="sof-sheet-empty">No SOF records found for this selection.</p>}
          {visibleRows.length > 0 && <div className="sof-sheet-pagination">
            <span>Showing {firstRow.toLocaleString('en-PH')}–{lastRow.toLocaleString('en-PH')} of {visibleRows.length.toLocaleString('en-PH')} SOFs · 20 per page</span>
            <div className="sof-sheet-page-actions">
              <button type="button" onClick={() => setPage(0)} disabled={page === 0}>First</button>
              <button type="button" onClick={() => setPage(value => Math.max(0,value - 1))} disabled={page === 0}>Previous</button>
              <span>Page {page + 1} of {pageCount}</span>
              <button type="button" onClick={() => setPage(value => Math.min(pageCount - 1,value + 1))} disabled={page + 1 >= pageCount}>Next</button>
              <button type="button" onClick={() => setPage(pageCount - 1)} disabled={page + 1 >= pageCount}>Last</button>
            </div>
          </div>}
        </div>}
      </section>
    </div>
  </Shell>
}

export default function FinanceWorkspace() {
  const page = (location.hash || '#/dashboard').replace(/^#\/?/, '')
  if (page === 'sofbudget') return <SofBudgetWorkspace />
  if (page === 'projects') return <ProjectAnalysis />
  if (page === 'transactions') return <TransactionDetails />
  if (page === 'budget') return <BudgetDashboard />
  return <MainDashboard />
}
