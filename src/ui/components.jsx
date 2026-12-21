import React, { createContext, useContext, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

const CompanySlot = createContext(null)

export function AppShell({ navigation, children }) {
  const [slot, setSlot] = useState(null)
  return <CompanySlot.Provider value={slot}>
    {navigation(<div className="company-slot" ref={setSlot} />)}
    {children}
  </CompanySlot.Provider>
}

// Keep the control owned by its route, including its disabled and reset behavior.
export function CompanyField({ children }) {
  const slot = useContext(CompanySlot)
  const field = <label className="company-field"><span>Company</span>{children}</label>
  return slot ? createPortal(field, slot) : field
}

export function PageHeader({ eyebrow, title, sub, actions, children, className = '' }) {
  return <header className={`page-header ${className}`}>
    <div className="page-intro">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h1>{title}</h1>
      {sub && <p className="page-description">{sub}</p>}
      {children}
    </div>
    {actions && <FilterBar className="page-actions no-print">{actions}</FilterBar>}
  </header>
}

export function FilterBar({ className = '', ...props }) {
  return <div className={`filter-bar ${className}`} {...props} />
}

export function Card({ as: Element = 'div', className = '', children, title, note, ...props }) {
  return <Element className={`panel ${title ? 'panel-padded' : ''} ${className}`} {...props}>
    {title && <div className="panel-heading"><h2>{title}</h2>{note && <p>{note}</p>}</div>}
    {children}
  </Element>
}

export function KpiCard({ label, value, note, tone, className = '', ...props }) {
  return <Card className={`kpi ${className}`} data-tone={tone} {...props}>
    <div className="kpi-label">{label}</div>
    <div className="kpi-value" style={{ '--digits': String(value).length }}>{value}</div>
    {note && <div className="kpi-note">{note}</div>}
  </Card>
}

export function ChartCard({ className = '', ...props }) {
  return <Card as="section" className={`chart-card panel-padded ${className}`} {...props} />
}

export function Button({ variant = 'primary', size, className = '', ...props }) {
  return <button className={`ui-button ${className}`} data-variant={variant} data-size={size} {...props} />
}

export function Input({ className = '', ...props }) {
  return <input className={`ui-control ${className}`} {...props} />
}

export function Select({ className = '', ...props }) {
  return <select className={`ui-control ${className}`} {...props} />
}

export function Badge({ className = '', ...props }) {
  return <span className={`badge ${className}`} {...props} />
}

// Keep native sections and colSpans intact for expandable and grouped reports.
// Numeric columns are one-based and exclude full-width detail rows.
export function DataTable({ label, numeric, className = '', children, pagination, ...props }) {
  return <>
    <div className="table-viewport" role="region" aria-label={label} tabIndex={0}>
      <table className={`data-table ${className}`} data-numeric={numeric} {...props}>
        {children}
      </table>
    </div>
    {pagination}
  </>
}

export function Pagination({ className = '', ...props }) {
  return <div className={`pagination ${className}`} {...props} />
}

export function Modal({ onDismiss, className = '', children, ...props }) {
  const dialog = useRef(null)
  useLayoutEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])
  return <dialog ref={dialog} className={`modal ${className}`} {...props}
    onCancel={event => { event.preventDefault(); onDismiss() }}
    onClick={event => { if (event.target === event.currentTarget) onDismiss() }}>
    {children}
  </dialog>
}

export function EmptyState({ children, className = '' }) {
  return <div className={`empty-state ${className}`} role="status">
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
      <path d="M3 13 6 5h12l3 8v6H3zM3 13h5l2 3h4l2-3h5" />
    </svg>
    <span>{children}</span>
  </div>
}

export function Skeleton({ children, className = '' }) {
  return <div role="status" className={`skeleton ${className}`}>
    <div aria-hidden="true"><i /><i /><i /></div>
    <span>{children}</span>
  </div>
}

export function ErrorState({ children, className = '', ...props }) {
  return <div role="alert" className={`error-state ${className}`} {...props}>{children}</div>
}
