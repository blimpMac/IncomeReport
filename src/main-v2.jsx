import React, { Component, lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import AppNavigation from './AppNavigation.jsx'
import AuthGate from './AuthGate.jsx'

const App = lazy(() => import('./App.jsx'))
const FinanceWorkspace = lazy(() => import('./FinanceWorkspace.jsx'))
const SofReport = lazy(() => import('./SofReport.jsx'))
const CostComparisonPage = lazy(() => import('./CostComparisonPage.jsx'))
const DataUpload = lazy(() => import('./DataUpload.jsx'))
const ReferenceDataPage = lazy(() => import('./ReferenceDataPage.jsx'))
const ProfilePage = lazy(() => import('./ProfilePage.jsx'))
const UserAdministration = lazy(() => import('./UserAdministration.jsx'))
import './index.css'
import './hide-source-status.css'
import './sof-print.css'
import './sof-badge.css'
import './cost-comparison.css'
import './responsive-fixes.css'
import './costcompare-layout.css'
import './hover-action-fix.css'
import './reference-layout.css'
import './typography-responsive.css'
import './no-scroll-tables.css'
import './workspace-theme.css'
import './eworks-shell.css'
import './eworks-theme-overrides.css'
import './brand-refresh.css'
import './workspace-refinement.css'
import './ew-ui.css'

function openSofPrintDialog() {
  const selectedSof = document.querySelector('main select')?.value || 'Report'
  const previousTitle = document.title
  document.title = `E-WORKS SOF ${selectedSof} Financial Progress Report`
  document.body.classList.add('printing-sof')
  const cleanup = () => { document.body.classList.remove('printing-sof'); document.title = previousTitle }
  window.addEventListener('afterprint', cleanup, { once: true })
  requestAnimationFrame(() => window.print())
}

function SofActions() {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    const closeOutside = event => {
      if (!containerRef.current?.contains(event.target)) setOpen(false)
    }
    const closeOnEscape = event => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [])

  const print = () => {
    setOpen(false)
    openSofPrintDialog()
  }
  const exportXlsx = () => {
    setOpen(false)
    window.dispatchEvent(new Event('sof-export-xlsx'))
  }

  return <div ref={containerRef} className={`sof-print-actions${open ? ' is-open' : ''}`} aria-label="SOF report export actions">
    <div id="sof-report-action-items" className="sof-action-items" aria-hidden={!open}>
      <button type="button" className="sof-print-button" tabIndex={open ? 0 : -1} onClick={print}>Print</button>
      <button type="button" className="sof-pdf-button" tabIndex={open ? 0 : -1} onClick={print}>Save as PDF</button>
      <button type="button" className="sof-xlsx-button" tabIndex={open ? 0 : -1} onClick={exportXlsx}>Export as XLSX</button>
    </div>
    <button type="button" className="sof-actions-trigger" aria-label="Show report actions"
      aria-expanded={open} aria-controls="sof-report-action-items" onClick={() => setOpen(value => !value)}>
      <span>Report Actions</span><span className="sof-actions-chevron" aria-hidden="true">⌃</span>
    </button>
  </div>
}

function RouteShell({ children, active = 'upload' }) {
  return <div className="app-page" data-active-page={active}><main className="app-page-main">{children}</main></div>
}

// Existing report pages use native tables. Add accessible field labels to their
// cells so narrow cards can display every value without horizontal scrolling.
function ResponsiveTableLabels() {
  useEffect(() => {
    const root = document.getElementById('root')
    if (!root) return undefined

    const labelTables = () => {
      root.querySelectorAll('main table:not(.sof-budget-sheet)').forEach(table => {
        const headers = table.tHead ? [...table.tHead.rows] : []
        if (!headers.length) return
        // Grouped financial headings and report totals must stay in their
        // original table. Flattening them into generic cards loses column meaning.
        const grouped = headers.length > 1 || headers.some(row => [...row.cells].some(cell => cell.colSpan > 1 || cell.rowSpan > 1))
        const rowHeaders = Boolean(table.querySelector('tbody th, tfoot th'))
        const nativeReport = table.classList.contains('sof-progress-table')
        if (grouped || rowHeaders || nativeReport) {
          table.classList.remove('responsive-record-table')
          table.parentElement?.classList.remove('responsive-table-host')
          if (!table.classList.contains('eworks-grouped-table')) table.classList.add('eworks-grouped-table')
          const host = table.parentElement
          if (host && !host.classList.contains('eworks-grouped-table-host')) {
            host.classList.add('eworks-grouped-table-host')
            if (!host.hasAttribute('tabindex')) host.tabIndex = 0
            if (!host.hasAttribute('role')) host.setAttribute('role', 'region')
            if (!host.hasAttribute('aria-label')) host.setAttribute('aria-label', table.getAttribute('aria-label') || 'Financial table, scroll horizontally if needed')
          }
          return
        }
        table.classList.remove('eworks-grouped-table')
        table.parentElement?.classList.remove('eworks-grouped-table-host')
        const labels = [...headers[0].cells].map(th =>
          (th.textContent || '').replace(/\s+/g, ' ').trim()
        )
        if (!labels.length) return
        const density = labels.length <= 4 ? 'small' : labels.length <= 7 ? 'compact' : 'wide'
        if (table.dataset.tableDensity !== density) table.dataset.tableDensity = density

        if (!table.classList.contains('responsive-record-table')) {
          table.classList.add('responsive-record-table')
        }
        if (table.dataset.columnCount !== String(labels.length)) {
          table.dataset.columnCount = String(labels.length)
        }
        table.parentElement?.classList.add('responsive-table-host')

        table.querySelectorAll('tbody > tr').forEach(tr => {
          [...tr.children].filter(cell => cell.tagName === 'TD').forEach((cell, index) => {
            if (cell.colSpan > 1) return
            const label = labels[index] || 'Details'
            if (cell.getAttribute('data-label') !== label) cell.setAttribute('data-label', label)
          })
        })
      })
    }

    let frame = 0
    const scheduleLabelTables = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        labelTables()
      })
    }
    const observer = new MutationObserver(scheduleLabelTables)
    observer.observe(root, { childList: true, subtree: true })
    labelTables()
    return () => {
      observer.disconnect()
      if (frame) cancelAnimationFrame(frame)
    }
  }, [])
  return null
}

function RouteLoading() {
  return <RouteShell active="loading"><div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-sm" role="status" aria-live="polite">Loading workspace…</div></RouteShell>
}

const LEGACY_APP_PAGES = ['monthly', 'worksheets', 'cost-monitoring']

function WorkspaceRouter({ user, signOut, updateUser, role }) {
  const [hash, setHash] = useState(location.hash || '#/dashboard')
  useEffect(() => {
    const onHash = () => setHash(location.hash || '#/dashboard')
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])

  const page = hash.replace(/^#\/?/, '')
  let content
  if (page === 'users' && role === 'superuser') content = <RouteShell active="users"><UserAdministration user={user} /></RouteShell>
  else if (page === 'profile') content = <RouteShell active="profile"><ProfilePage user={user} onUpdated={updateUser} /></RouteShell>
  else if (['dashboard', 'projects', 'transactions', 'budget', 'sofbudget'].includes(page)) content = <FinanceWorkspace />
  else if (page === 'sof') content = <><SofActions /><SofReport /></>
  else if (page === 'costcompare') content = <CostComparisonPage />
  else if (page === 'upload') content = <RouteShell active="upload"><DataUpload role={role} /></RouteShell>
  else if (page === 'reference') content = <RouteShell active="reference"><div className="reference-route"><ReferenceDataPage /></div></RouteShell>
  else if (LEGACY_APP_PAGES.includes(page)) content = <App />
  else content = <FinanceWorkspace />

  return <><AppNavigation active={page} user={user} role={role} onProfile={() => { location.hash = '#/profile' }} onSignOut={signOut} /><ResponsiveTableLabels /><div id="eworks-main-content" className="eworks-route-enter" key={page} tabIndex={-1}><Suspense fallback={<RouteLoading />}>{content}</Suspense></div></>
}

function AuthenticatedWorkspace({ user, signOut, role }) {
  const [profileUser, setProfileUser] = useState(user)
  useEffect(() => setProfileUser(user), [user])
  return <WorkspaceRouter user={profileUser} signOut={signOut} updateUser={setProfileUser} role={role} />
}

class WorkspaceErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, info) {
    console.error('E-WORKS workspace rendering error:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return <main className="app-page-main" role="alert" aria-live="assertive">
        <section className="mx-auto mt-10 max-w-xl rounded-2xl border border-rose-200 bg-white p-6 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-rose-700">Workspace temporarily unavailable</p>
          <h1 className="mt-2 text-xl font-semibold text-slate-900">We couldn't display this page.</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">Your saved records have not been changed by this display error. Reload E-WORKS to try again. If the problem continues, contact your system administrator.</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-5 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">Reload workspace</button>
        </section>
      </main>
    }
    return this.props.children
  }
}

function RootRouter() {
  return <AuthGate>
    {({ user, signOut, role }) => <AuthenticatedWorkspace key={user.id} user={user} signOut={signOut} role={role} />}
  </AuthGate>
}

createRoot(document.getElementById('root')).render(<React.StrictMode><WorkspaceErrorBoundary><RootRouter /></WorkspaceErrorBoundary></React.StrictMode>)
