import React, { useEffect, useRef, useState } from 'react'

import { Button, Modal } from './ui/components.jsx'

const NAV_GROUPS = [
  {
    label: 'OVERVIEW',
    items: [
      { id: 'dashboard', label: 'Financial monitor', description: 'Revenue, cost and gross profit', icon: 'dashboard' },
      { id: 'projects', label: 'Project analysis', description: 'Project budgets and actual costs', icon: 'projects' },
      { id: 'budget', label: 'Budget dashboard', description: 'Budget usage and remaining funds', icon: 'budget' },
      { id: 'sofbudget', label: 'Per-SOF budget tracker', description: 'Editable estimates and actual costs', icon: 'report' },
      { id: 'transactions', label: 'All transactions', description: 'Search and review ledger entries', icon: 'transactions' },
    ],
  },
  {
    label: 'REPORTS',
    items: [
      { id: 'monthly', label: 'Monthly report', description: 'Monthly financial summaries', icon: 'calendar' },
      { id: 'sof', label: 'SOF analysis', description: 'SOF-level financial progress', icon: 'report' },
      { id: 'costcompare', label: 'Project cost analysis', description: 'Budget and cost breakdowns', icon: 'costs' },
    ],
  },
  {
    label: 'DATA MANAGEMENT',
    items: [
      { id: 'upload', label: 'QuickBooks upload', description: 'Import QuickBooks workbooks', icon: 'upload' },
      { id: 'reference', label: 'Reference data', description: 'Project and budget references', icon: 'reference' },
      { id: 'worksheets', label: 'QB worksheets', description: 'Imported worksheet batches', icon: 'worksheets' },
      { id: 'users', label: 'User administration', description: 'Manage account access', icon: 'reference' },
    ],
  },
]

const THEME_KEY = 'eworks-theme'
const NAV_PIN_KEY = 'eworks-navigation-pinned-v4'
function initialPin() { try { return localStorage.getItem(NAV_PIN_KEY) === 'true' } catch { return false } }

function initialTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // Private browsing or sandbox previews may disable Web Storage.
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function Icon({ name, size = 19 }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }
  const shapes = {
    dashboard: <><rect x="3" y="3" width="8" height="8" rx="1.5" /><rect x="13" y="3" width="8" height="5" rx="1.5" /><rect x="13" y="10" width="8" height="11" rx="1.5" /><rect x="3" y="13" width="8" height="8" rx="1.5" /></>,
    projects: <><path d="M3 7.5 12 3l9 4.5-9 4.5-9-4.5Z" /><path d="m3 12 9 4.5 9-4.5M3 16.5 12 21l9-4.5" /></>,
    budget: <><rect x="3" y="5" width="18" height="15" rx="2" /><path d="M3 9h18M7 5V3h10v2M7 15h4" /><circle cx="17" cy="15" r="1" /></>,
    transactions: <><path d="M8 6h13M8 12h13M8 18h13" /><path d="M3 6h.01M3 12h.01M3 18h.01" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 10h18M8 14h3M8 17h6" /></>,
    report: <><path d="M5 3h10l4 4v14H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" /><path d="M14 3v5h5M7 12h10M7 16h10" /></>,
    costs: <><path d="M4 19V5M4 19h17" /><path d="M8 16v-4M13 16V8M18 16V4" /></>,
    upload: <><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" /></>,
    reference: <><ellipse cx="12" cy="5" rx="8.5" ry="3" /><path d="M3.5 5v7c0 1.7 3.8 3 8.5 3s8.5-1.3 8.5-3V5M3.5 12v7c0 1.7 3.8 3 8.5 3s8.5-1.3 8.5-3v-7" /></>,
    worksheets: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M9 9v12M15 9v12M3 15h18" /></>,
    'panel-open': <><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M9 4v16m5-11 3 3-3 3" /></>,
    'panel-close': <><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M9 4v16m7-11-3 3 3 3" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    user: <><circle cx="12" cy="8" r="3.5" /><path d="M5 21c.5-4 3-6 7-6s6.5 2 7 6" /></>,
    logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></>,
    moon: <path d="M20.5 14.2A8.6 8.6 0 0 1 9.8 3.5 8.8 8.8 0 1 0 20.5 14.2Z" />,
    chevron: <path d="m9 18 6-6-6-6" />,
    'chevron-down': <path d="m6 9 6 6 6-6" />,
  }
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" {...common}>{shapes[name] || shapes.dashboard}</svg>
}

export default function AppNavigation({ active, user, role, onProfile, onSignOut, companySlot }) {
  const [desktopNavigation, setDesktopNavigation] = useState(
    () => window.matchMedia('(min-width: 1280px)').matches,
  )
  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(initialPin)
  const [hoverPreview, setHoverPreview] = useState(false)
  const [keyboardPreview, setKeyboardPreview] = useState(false)
  const [hintDismissed, setHintDismissed] = useState(false)
  const pinButtonRef = useRef(null)
  const [theme, setTheme] = useState(initialTheme)
  const [accountOpen, setAccountOpen] = useState(false)
  const navigationDropdownRef = useRef(null)
  const accountDropdownRef = useRef(null)
  const navigationExpanded = !desktopNavigation || pinned
  const preview = !navigationExpanded && (hoverPreview || keyboardPreview)

  useEffect(() => {
    if (navigationExpanded) {
      setHoverPreview(false)
      setKeyboardPreview(false)
    }
    if (!desktopNavigation) return
    // A pointer preview and its hint can be open while focus is in the report.
    const dismiss = event => {
      if (event.key !== 'Escape') return
      if (keyboardPreview) pinButtonRef.current?.focus()
      setHoverPreview(false)
      setHintDismissed(true)
    }
    window.addEventListener('keydown', dismiss)
    return () => window.removeEventListener('keydown', dismiss)
  }, [desktopNavigation, navigationExpanded, keyboardPreview])

  useEffect(() => { try { localStorage.setItem(NAV_PIN_KEY, String(pinned)) } catch {} }, [pinned])

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1280px)')
    const onChange = () => {
      setDesktopNavigation(media.matches)
      setOpen(false)
      setAccountOpen(false)
    }
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    if (desktopNavigation || !open) return
    const onPointerDown = event => {
      if (navigationDropdownRef.current && !navigationDropdownRef.current.contains(event.target)) setOpen(false)
    }
    const onEscape = event => {
      if (event.key === 'Escape') {
        setOpen(false)
        document.querySelector('.eworks-dropdown-trigger')?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onEscape)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onEscape)
    }
  }, [desktopNavigation, open])

  useEffect(() => {
    const close = () => {
      setOpen(false)
      setAccountOpen(false)
    }
    window.addEventListener('hashchange', close)
    return () => window.removeEventListener('hashchange', close)
  }, [])

  useEffect(() => {
    if (!accountOpen) return
    const onPointerDown = event => {
      if (accountDropdownRef.current && !accountDropdownRef.current.contains(event.target)) setAccountOpen(false)
    }
    const onEscape = event => {
      if (event.key === 'Escape') {
        setAccountOpen(false)
        document.querySelector('.eworks-profile-button')?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onEscape)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onEscape)
    }
  }, [accountOpen])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      // Theme still applies for the current session when storage is unavailable.
    }
  }, [theme])

  const toggleSidebar = () => setPinned(current => !current)

  return <>
    <a className="eworks-skip-link" href="#eworks-main-content" onClick={event => { const target = document.getElementById('eworks-main-content'); if (target) { event.preventDefault(); target.focus(); target.scrollIntoView({ block: 'start' }) } }}>Skip to main content</a>
    <aside
      id="eworks-sidebar"
      className="eworks-sidebar"
      data-expanded={navigationExpanded}
      data-preview={preview}
      onPointerLeave={() => setHoverPreview(false)}
      aria-label="E-WORKS navigation"
      inert={!desktopNavigation}
    >
      <div className="eworks-sidebar-brand">
        <a className="sidebar-home" href="#/dashboard" aria-label="Greenlight Power home">
          <img src="/brands/greenlight-power.png" alt="Greenlight Power" />
        </a>
        <Button variant="plain"
          ref={pinButtonRef}
          type="button"
          className="eworks-navigation-trigger eworks-navigation-desktop"
          onClick={toggleSidebar}
          aria-label={pinned ? 'Collapse navigation' : 'Expand navigation'}
          aria-describedby="sidebar-pin-hint"
          onPointerEnter={() => setHintDismissed(false)}
          onFocus={() => setHintDismissed(false)}
          aria-pressed={pinned}
          aria-expanded={navigationExpanded || preview}
          aria-controls="eworks-sidebar"
        >
          <Icon name={pinned ? 'panel-close' : 'panel-open'} size={21} />
        </Button>
        <span id="sidebar-pin-hint" role="tooltip" hidden={hintDismissed}>
          {pinned ? 'Unpin sidebar' : 'Pin sidebar'}
        </span>
      </div>

      <nav
        id="eworks-main-navigation"
        className="eworks-sidebar-navigation"
        aria-label="Main navigation"
        onPointerEnter={event => {
          if (!pinned && event.pointerType !== 'touch') setHoverPreview(true)
        }}
        onFocus={event => setKeyboardPreview(!pinned && event.target.matches(':focus-visible'))}
        onBlur={() => setKeyboardPreview(false)}
      >
        {NAV_GROUPS.map(group => {
          const items = group.items.filter(item => item.id !== 'users' || role === 'superuser')
          if (!items.length) return null
          return <section className="eworks-nav-group" key={group.label}>
            <p className="eworks-nav-group-label">{group.label}</p>
            <div className="eworks-nav-items">
              {items.map(item => <a
                key={item.id}
                href={'#/' + item.id}
                className={'eworks-nav-link' + (active === item.id ? ' is-active' : '')}
                aria-current={active === item.id ? 'page' : undefined}
                aria-label={item.label}
                title={item.label}
                onClick={() => setOpen(false)}
              >
                <span className="eworks-nav-icon"><Icon name={item.icon} /></span>
                <span className="eworks-nav-copy">
                  <strong>{item.label}</strong>
                  <small>{item.description}</small>
                </span>
                {active === item.id && <span className="eworks-nav-active-mark" aria-hidden="true" />}
              </a>)}
            </div>
          </section>
        })}
      </nav>

    </aside>

    <header className="eworks-topbar">
      <div className="eworks-topbar-heading">
        <div className="eworks-navigation-dropdown" ref={navigationDropdownRef}>
          <Button variant="plain"
            type="button"
            className="eworks-dropdown-trigger"
            onClick={() => setOpen(current => !current)}
            aria-label={open ? 'Close navigation menu' : 'Open navigation'}
            title={open ? 'Close navigation' : 'Open navigation'}
            aria-expanded={open}
            aria-controls="eworks-navigation-dropdown-panel"
          >
            <Icon name="menu" size={20} />
            <span className="dropdown-caption" aria-hidden="true">Menu<Icon name="chevron-down" size={15} /></span>
          </Button>
          {open && !desktopNavigation && <Modal className="navigation-drawer" aria-label="Navigation" onDismiss={() => setOpen(false)}>
            <div>
              <div className="drawer-heading">
                <strong>E-WORKS</strong>
                <Button variant="plain" type="button" aria-label="Close navigation" onClick={() => setOpen(false)}><Icon name="close" /></Button>
              </div>
              <nav
                id="eworks-navigation-dropdown-panel"
                className="eworks-dropdown-panel"
                aria-label="E-WORKS navigation menu"
              >
                {NAV_GROUPS.map(group => {
                  const items = group.items.filter(item => item.id !== 'users' || role === 'superuser')
                  if (!items.length) return null
                  return <section className="eworks-dropdown-group" key={group.label}>
                    <p className="eworks-dropdown-heading">{group.label}</p>
                    {items.map(item => <a
                      key={item.id}
                      href={'#/' + item.id}
                      className={'eworks-dropdown-link' + (active === item.id ? ' is-active' : '')}
                      aria-current={active === item.id ? 'page' : undefined}
                      onClick={() => setOpen(false)}
                    >
                      <span className="eworks-dropdown-icon"><Icon name={item.icon} size={17} /></span>
                      <span>{item.label}</span>
                    </a>)}
                  </section>
                })}
                <section className="eworks-dropdown-group eworks-dropdown-account">
                  <p className="eworks-dropdown-heading">ACCOUNT</p>
                  <Button variant="plain" type="button" className="eworks-dropdown-link" onClick={() => { setOpen(false); onProfile?.() }}>
                    <span className="eworks-dropdown-icon"><Icon name="user" size={17} /></span><span>Edit profile</span>
                  </Button>
                  <Button variant="plain" type="button" className="eworks-dropdown-link" onClick={() => setTheme(value => value === 'dark' ? 'light' : 'dark')}>
                    <span className="eworks-dropdown-icon"><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={17} /></span><span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
                  </Button>
                  <Button variant="plain" type="button" className="eworks-dropdown-link" onClick={() => { setOpen(false); onSignOut?.() }}>
                    <span className="eworks-dropdown-icon"><Icon name="logout" size={17} /></span><span>Sign out</span>
                  </Button>
                </section>
              </nav>
            </div>
          </Modal>}
        </div>
        <a href="#/dashboard" className="eworks-topbar-brand" aria-label="E-WORKS financial workspace">
          <img src="/brands/greenlight-power.png" alt="Greenlight Power" />
          <span><strong>E-WORKS</strong><small>Financial Workspace</small></span>
        </a>
      </div>
      {companySlot}
      <div className="eworks-topbar-actions">
        <div className="eworks-account-menu" ref={accountDropdownRef}>
          <Button variant="plain"
            type="button"
            className="eworks-profile-button"
            onClick={() => setAccountOpen(current => !current)}
            aria-label="Open account menu"
            aria-expanded={accountOpen}
            aria-controls="eworks-account-dropdown"
            title="Account"
          >
            <span className="eworks-profile-avatar">{String(user?.user_metadata?.full_name || user?.user_metadata?.username || user?.email || 'F').trim().charAt(0).toUpperCase()}</span>
            <Icon name="chevron-down" size={15} />
          </Button>
          {accountOpen && <div id="eworks-account-dropdown" className="eworks-account-dropdown">
            <Button variant="plain" type="button" onClick={() => { setAccountOpen(false); onProfile?.() }}>
              <Icon name="user" size={17} /><span>Edit profile</span>
            </Button>
            <Button variant="plain" type="button" onClick={() => setTheme(value => value === 'dark' ? 'light' : 'dark')}>
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={17} /><span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
            </Button>
            <Button variant="plain" type="button" onClick={() => { setAccountOpen(false); onSignOut?.() }}>
              <Icon name="logout" size={17} /><span>Sign out</span>
            </Button>
          </div>}
        </div>
      </div>
    </header>
  </>
}
