# E-WORKS design system

## Foundation

Tailwind 4 loads the tokens in `src/ui/theme.css` through `src/index.css`. The [color map](ui-audit.md#color-map) records the previous values. Use the semantic names below for new UI. Keep the original Tailwind utilities for specialized report fills and the original artwork for Greenlight Power.

| Role | CSS variable | Baseline |
| --- | --- | --- |
| Canvas, card, secondary background | `--color-canvas`, `--color-surface`, `--color-subtle` | #f5f7f7, #ffffff, #f0f4f4 |
| Borders and hover | `--color-line`, `--color-hover` | #dfe6e6, #edf5f1 |
| Title, body and metadata | `--color-heading`, `--color-ink`, `--color-muted` | #173243, #1b2d35, #63747b |
| Action, hover and selection | `--color-primary`, `--color-primary-hover`, `--color-accent-soft` | #087b60, #066650, #e9f4ef |
| Positive, negative, warning, information | `--color-positive`, `--color-negative`, `--color-warning`, `--color-info` | #08734d, #b4233c, #946313, #285f8d |
| Revenue, cost, materials, labor, overhead, other | `--color-chart-*` in the same order | #16876f, #477b9a, #5b6cf9, #23b7a4, #f3a24f, #ef6b73 |
| Credit, project labor, project overhead, budget | `--color-chart-credit`, `--color-chart-project-labor`, `--color-chart-project-overhead`, `--color-chart-budget` | #bd6670, #397da3, #d7973e, #94a3b8 |
| Greenlight logo | `--color-brand-green`, `--color-brand-blue` | #0ac63c, #0b5fae |

The gross profit line uses ink. The division series use the existing revenue, cost, materials and overhead swatches. Maintain source order, hover behavior and negative bars. The existing account preference continues to select the original alternate colors on screen. Brand tokens describe the PNG and are reserved for identity.

## Type and spacing

Inter falls back to the system sans stack. Use tabular figures and right align monetary, percentage and count columns, including their headings. Keep SOF identifiers, dates, filenames and narrative text left aligned. Allow names and comments to wrap. Do not truncate balances.

| Purpose | Token | Size |
| --- | --- | --- |
| Labels and table headings | label | 12px |
| Metadata and rows | detail | 13px |
| Body and form controls | body | 14px |
| Section headings | section | 16px |
| KPI values | metric | Up to 24px, scaled to fit |
| Page title | title | 24–30px |

Use the 4px spacing unit. Allow 8px between closely related actions, 12px between controls, 16px between cards and 20–24px between sections. Desktop panel padding is 20px. The outer gutter scales from 16px to 40px. Controls are 40px high with an 8px radius. Cards use a 12px radius and the panel shadow. Reserve the larger popover shadow for floating surfaces. Status badges use the pill radius.

## Composition

- AppShell owns the rail, drawer, skip link, company slot and account menu. The route owns the company value, disabled state, options and change handler. A shared reference screen has no company filter until the financial register opens.
- PageHeader identifies the route. FilterBar groups filters and actions. KpiCard shows a label, a value and optional context. ChartCard groups chart controls, legends and plots.
- DataTable preserves native table sections, row spans and column spans. Its scroll region keeps sticky grouped headings together. Use a full-width detail row for expansion and keep pagination outside the scroll region. Pages retain their cursor or offset calculations.
- Button, Input and Select forward native form props. Use a visible label or an accessible name. Keyboard focus uses the primary outline. Modal uses a native dialog and returns focus on close.
- Use Skeleton only while a load is pending. EmptyState describes the current selection. ErrorState announces the existing failure message. A dash for an unavailable metric retains the distinction from an actual zero.
- Keep the dedicated SOF print styles and hide navigation, controls and menus in print. Check both 1440px and 390px as well as a pinned sidebar. Use offline route checks for layout and record authenticated checks separately.

## Implementation notes

The static theme keeps SVG, inline chart and print paints available in optimized bundles. Active specialty values have exact source tokens from the audit. The original PNG and HTML theme metadata stay in place. Tailwind utility colors continue to use their existing definitions. The account preference changes semantic tokens on screen only.

Use the shared Card for a titled region, Pagination for its existing cursor controls, and CompanyField for a selector that belongs to the current report. Keep the toolbar outside the scrollable table. DataTable takes a label for its focusable region and a space-separated list of one-based numeric columns. Native row groups, detail rows, totals and the original event handlers stay in the report. Nested tables with row-spanning headers use explicit numeric cells.

The drawer and duplicate review share a native dialog. Check focus entry, Escape and focus return. For the upload control, the file input remains in the keyboard order and focus outlines the whole chooser.

## Navigation at different zoom levels

On desktops with at least 1280 CSS pixels available, the 72px rail previews the 248px sidebar when a pointer enters the navigation list or a keyboard user focuses a link. The report stays in place. Escape dismisses the preview and returns keyboard users to the toggle.

The 38px toggle stays at the top of the rail until the panel opens, then sits beside the original logo. Hover or focus reveals a “Pin sidebar” or “Unpin sidebar” hint. Pinning reserves the full width and saves the preference in the browser. Unpinning collapses the panel immediately. Below 780px of height the navigation uses tighter row spacing. Only the list scrolls when space runs out.

With 600–1279 CSS pixels available, the top-bar Menu button opens a grouped dropdown. Below 600px it opens the phone drawer. Both menus scroll on short screens and close on Escape or outside click. The breakpoint follows available space, including browser zoom.

Use the 150ms feedback and 220ms panel tokens for navigation. Motion is opt-in through the system's no-preference media query.

## Dashboard motion

Cards enter once, with a 35ms stagger between KPIs. The figure and its label appear together. Chart marks use the 340ms reveal token. Positive and negative bars grow away from the zero line, while axes and labels keep their positions. Progress tracks follow the underlying percentage. Report and control feedback uses short fades, a small lift on hover and a press response on enabled buttons.

Motion lives in `src/ui/motion.css` and the navigation rules in `src/ui/shell.css`. Use screen media queries so print captures finished content. The reduced-motion preference shows the final state immediately.
