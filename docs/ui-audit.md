# E-WORKS UI audit

Baseline `92eb96f0cf1116ec0b6e7d13b3a9b2ba7f579497` on main, 21 December 2026. The original build and all six existing report tests passed.

## What was inspected

Chromium at 1440 × 900 and 390 × 844 CSS pixels, light preference. Opened the actual sign-in, registration and recovery screens in Vite. A separate local component harness mounted the existing WorkspaceRouter with the superuser navigation visible and no session, then clicked through each link. External requests were blocked. Screenshots therefore cover controls and locally rendered loading, unavailable and empty layouts only. There were no injected ledger records, API responses, credentials, or production fixtures. Authenticated workflows and populated rows still need a permitted test environment. This is not a production sign-off.

## Findings by route

| Area | Desktop | Phone |
| --- | --- | --- |
| Navigation | The pinned rail leaves the sixth KPI alone. Several competing sidebar rules control sizing and focus. | The anchored dropdown overlays content and hides the profile trigger. Account items live at the bottom of the list. |
| Financial monitor | 31.68px title versus 28.8px elsewhere. Filters and narrative compete for one row. Tiny chart keys and 10px KPI notes. | Company text truncates in the two-column grid. The division legend crowds its caption. |
| Project analysis | A separate heading and filter panel use different padding. Coverage text sits below the input baseline. | Variable field widths leave a narrow empty month control. Long values need room in project rows. |
| Budget dashboard | Manual entry precedes the KPIs with almost no separation. Export controls and coverage notes do not align. | Five individually stacked KPIs delay access to the register. Tables lose their column headers. |
| Per-SOF budget tracker | 27px heading, 36px action and dense totals. Fixed-width rules target different historical column counts. | Search, save and year have different widths. Fifteen columns need their own scroll area. |
| All transactions | Separate panels for filtering, export and saving have large gaps. CSV is separated from its coverage fields. | The six-field stack pushes the ledger far down. Previous and Next share a tight row with the count. |
| Monthly report | Month controls and SOF search have conflicting internal spacing. Amount headings align left. | Narrow month controls lose their labels inside the fields. The empty table has a blank header strip. |
| SOF analysis | The loading branch omits the heading and leaves a detached company selector. Print actions float over content. | Only a chevron identifies report actions. Summary amounts need to stay aligned when space is tight. |
| Project cost analysis | A heavy banner, uppercase stat labels and colored tiles use a separate scale. | Repeated card labels make comparison difficult. The analysis column contains long paragraphs. |
| QuickBooks upload | Instructions visually outweigh the upload control. The hidden file input has no keyboard entry point. | Mode buttons wrap to unequal widths. Review tables and modal controls need independent overflow. |
| Reference data | The 12-column register clips Estimated GP %. Navy headings and tab controls differ from other tables. | Truncated search hint and table headings replaced by card labels. Register filters need consistent spacing. |
| QB worksheets | File counts align with text. Pager and empty feedback are separate patterns. | Header strip loses its column names, leaving a large blank area above the pager. |
| User administration | Denser buttons, inset tables and a narrower content column. Superuser only. | Multiple nested paddings leave only 296px for the tables. |
| Profile | 45px controls, a centered heading and an elevated card differ from the workspace. | Card padding and label scale differ from sign-in and reports. |
| Sign-in, recovery and registration | 32px title and 46px inputs. Unrelated corner decoration dominates the card. | 26.4px title, narrow gap to first field. Registration needs scrolling. |
| Legacy SOF cost monitoring | Separate card and table helpers duplicate the tracker. | Save and refresh wrap independently of the filters. |

The original CSS contains 1,262 important declarations. Inter has a system fallback. Small labels, inconsistent weights and an isolated monospace rule change density across routes. No page-level overflow appeared at either baseline width in these states. Several tables used visible overflow and switched to cards, so the absence of page scroll does not establish that populated columns fit.

## Measured controls

Computed heights in CSS pixels, including special compact buttons. An em dash means no such field was visible in that capture.

| Route | Input or select at 1440 | Input or select at 390 | Main buttons at 1440 | Main buttons at 390 |
| --- | --- | --- | --- | --- |
| login | 46.4 | 46.4 | — | — |
| recovery | 46.4 | 46.4 | — | — |
| register | 46.4 | 46.4 | — | — |
| dashboard | 40.0 | 40.0 | 21.7, 30.0 | 40.0, 30.0 |
| projects | 41.0 | 41.0 | — | — |
| budget | 41.0, 40.0 | 41.0, 40.0 | 40.0 | 40.0 |
| sofbudget | 40.0 | 40.0 | 36.0 | 40.0 |
| transactions | 40.0 | 40.0 | 35.8, 40.0, 34.0 | 40.0, 34.0 |
| monthly | 40.0 | 40.0 | 40.0 | 40.0 |
| sof | 41.0 | 41.0 | — | — |
| costcompare | 41.0 | 41.0 | — | — |
| upload | 40.0 | 40.0 | 40.0 | 40.0 |
| reference | 43.3 | 42.8 | 40.5, 35.3 | 40.0, 40.0 |
| register-table | 43.3, 40.0 | 42.8, 40.0 | 40.5, 35.3 | 40.0, 40.0 |
| worksheets | — | — | 40.0 | 40.0 |
| users | 40.0 | 40.0 | 40.0, 34.0 | 40.0, 34.0 |
| profile | 45.0 | 46.8 | 40.0 | 40.0 |
| cost-monitoring | 40.0 | 40.0 | 40.0 | 40.0 |

## Functional boundaries on main

The router calls the profitability view **Project cost analysis**. Project analysis opens an SOF report or expands a row without an SOF base. Saved budget comparison is part of the report. No separate two-project picker was found. All transactions offers CSV and Previous / Next 50. Budget exposes load-more and XLSX, and SOF exposes XLSX, print and PDF. The upload path includes duplicate review and staged processing. Keep these handlers and route names as found. The existing theme preference and account toggle predate this work.

## Color map

Every distinct authored literal from the original HTML, stylesheets, JSX and JS is listed below, including overridden declarations, chart paints, transparency, print and the already-existing alternate palette. Repeated whitespace, letter case and shorthand map to the same token. The last column records historical variable declarations, including superseded ones. Source identifiers preserve exact shades for specialized reports and historical lookup. Retired rules need no runtime variable. The primary, chart and signal colors are never approximated.

The only tracked brand file is `public/brands/greenlight-power.png` (514 × 97, SHA-256 `86a0899016bfb212d28a9475669a673870377cbccbf596381000d8e9e1269bf0`). Its two most frequent opaque fills are listed below. All other raster samples, including edge antialiasing, stay in the original PNG. The entry HTML has an existing theme-color meta value and no separate favicon file. Icons use currentColor.

| Old paint | Token | Previous variable names |
| --- | --- | --- |
| `#f5f7f7` | `--color-canvas` | `--eworks-canvas` |
| `#fff`, `#ffffff` | `--color-surface` | `--ew-danger-ink`, `--ew-primary-ink`, `--ew-surface`, `--eworks-surface`, `--eworks-surface-raised`, `--report-header-ink`, `--report-surface` |
| `#f0f4f4` | `--color-subtle` | `--eworks-subtle` |
| `#edf5f1` | `--color-hover` | `--eworks-hover` |
| `#1b2d35` | `--color-ink` | `--eworks-ink` |
| `#173243` | `--color-heading` | `--eworks-ink`, `--report-ink` |
| `#63747b` | `--color-muted` | `--eworks-muted` |
| `#dfe6e6` | `--color-line` | `--eworks-line` |
| `#087b60` | `--color-primary` | `--ew-primary`, `--eworks-teal` |
| `#066650` | `--color-primary-hover` | `--ew-primary-hover` |
| `#e9f4ef` | `--color-accent-soft` | `--eworks-teal-soft` |
| `#08734d` | `--color-positive` | `--eworks-positive` |
| `#b4233c` | `--color-negative` | `--ew-danger`, `--eworks-negative`, `--report-negative` |
| `#961c31` | `--color-danger-hover` | `--ew-danger-hover` |
| `#285f8d` | `--color-info` | `--eworks-blue` |
| `#946313` | `--color-warning` | `--eworks-amber` |
| `#16876f` | `--color-chart-revenue` |  |
| `#477b9a` | `--color-chart-cost` |  |
| `#5b6cf9` | `--color-chart-materials` |  |
| `#23b7a4` | `--color-chart-labor` |  |
| `#f3a24f` | `--color-chart-overhead` |  |
| `#ef6b73` | `--color-chart-other` |  |
| `#bd6670` | `--color-chart-credit` |  |
| `#397da3` | `--color-chart-project-labor` |  |
| `#d7973e` | `--color-chart-project-overhead` |  |
| `#94a3b8` | `--color-chart-budget` |  |
| `#16834f` | `--color-chart-progress` |  |
| `#d8e4ec` | `--color-chart-track` |  |
| `#0ac63c` | `--color-brand-green` |  |
| `#0b5fae` | `--color-brand-blue` |  |
| `#173c68` | `--color-report-navy` |  |
| `#17578d` | `--color-report-blue` | `--report-link` |
| `#dbe9f6` | `--color-report-field` |  |
| `#2164a8` | `--color-report-contract` |  |
| `#edf5fb` | `--color-report-contract-bg` |  |
| `#19a64b` | `--color-report-estimate` |  |
| `#effaf2` | `--color-report-estimate-bg` |  |
| `#2197c5` | `--color-report-progress` |  |
| `#eef8fc` | `--color-report-progress-bg` |  |
| `#0fa5a5` | `--color-report-actual` |  |
| `#eefafa` | `--color-report-actual-bg` |  |
| `#1f5fa9` | `--color-report-start` |  |
| `#174f91` | `--color-report-end` |  |
| `#dbeafe` | `--color-report-caption` |  |
| `#101a22` | `--color-night-canvas` | `--eworks-canvas` |
| `#172630` | `--color-night-surface` | `--eworks-surface` |
| `#1a2c37` | `--color-night-raised` | `--eworks-surface-raised` |
| `#1c303a` | `--color-night-subtle` | `--eworks-subtle` |
| `#203b40` | `--color-night-hover` | `--eworks-hover` |
| `#e6edf0` | `--color-night-ink` | `--eworks-ink` |
| `#afbec5` | `--color-night-muted` | `--eworks-muted` |
| `#344953` | `--color-night-line` | `--eworks-line` |
| `#8cddbf` | `--color-night-primary` | `--ew-primary`, `--eworks-teal` |
| `#a6e8cf` | `--color-night-primary-hover` | `--ew-primary-hover` |
| `#1d3a37` | `--color-night-accent-soft` | `--eworks-teal-soft` |
| `#8de0b6` | `--color-night-positive` | `--eworks-positive` |
| `#ffabb8` | `--color-night-negative` | `--ew-danger`, `--eworks-negative` |
| `#a8d3f4` | `--color-night-info` | `--eworks-blue` |
| `#f1c985` | `--color-night-warning` | `--eworks-amber` |
| `#07231b` | `--color-night-on-primary` | `--ew-primary-ink` |
| `#3a0a13` | `--color-night-on-danger` | `--ew-danger-ink` |
| `#ffc2cb` | `--color-night-danger-hover` | `--ew-danger-hover` |
| `#3a2028` | `--color-night-error-bg` |  |
| `#392e1b` | `--color-night-warning-bg` |  |
| `#12332d` | `--color-night-success-bg` |  |
| `#142f42` | `--color-night-info-bg` |  |
| `rgba(18, 43, 52, .035)` | `--color-shadow-card` | `--eworks-shadow` |
| `rgba(12,34,43,.12)` | `--color-shadow-menu` |  |
| `#047857` | `--color-source-047857` |  |
| `#059669` | `--color-source-059669` |  |
| `#061b29` | `--color-source-061b29` | `--eworks-navy-deep` |
| `#067348` | `--color-source-067348` | `--report-positive` |
| `#075d4e` | `--color-source-075d4e` |  |
| `#075f50` | `--color-source-075f50` |  |
| `#086a58` | `--color-source-086a58` |  |
| `#08735e` | `--color-source-08735e` |  |
| `#08735f` | `--color-source-08735f` |  |
| `#08795f` | `--color-source-08795f` |  |
| `#087d67` | `--color-source-087d67` |  |
| `#087f68` | `--color-source-087f68` | `--finance-green` |
| `#087f83` | `--color-source-087f83` | `--report-analysis-header` |
| `#091b27` | `--color-source-091b27` |  |
| `#09283a` | `--color-source-09283a` | `--eworks-navy` |
| `#0b1722` | `--color-source-0b1722` | `--eworks-canvas`, `--finance-bg` |
| `#0b3545` | `--color-source-0b3545` |  |
| `#0c8b72` | `--color-source-0c8b72` |  |
| `#0c9478` | `--color-source-0c9478` |  |
| `#0c9879` | `--color-source-0c9879` |  |
| `#0d1d29` | `--color-source-0d1d29` |  |
| `#0d987b` | `--color-source-0d987b` | `--eworks-teal` |
| `#0e202b` | `--color-source-0e202b` |  |
| `#0f172a` | `--color-source-0f172a` |  |
| `#0f2748` | `--color-source-0f2748` |  |
| `#0f294a` | `--color-source-0f294a` |  |
| `#102b34` | `--color-source-102b34` |  |
| `#102c2a` | `--color-source-102c2a` |  |
| `#10b981` | `--color-source-10b981` |  |
| `#111` | `--color-source-111111` |  |
| `#11232f` | `--color-source-11232f` |  |
| `#122330` | `--color-source-122330` | `--eworks-surface`, `--report-surface` |
| `#122b3b` | `--color-source-122b3b` | `--finance-ink` |
| `#123b2a` | `--color-source-123b2a` |  |
| `#126c50` | `--color-source-126c50` |  |
| `#132a38` | `--color-source-132a38` |  |
| `#13394a` | `--color-source-13394a` |  |
| `#142b38` | `--color-source-142b38` |  |
| `#142d3b` | `--color-source-142d3b` |  |
| `#155b91` | `--color-source-155b91` | `--report-badge`, `--report-header` |
| `#159477` | `--color-source-159477` |  |
| `#167447` | `--color-source-167447` |  |
| `#16a34a` | `--color-source-16a34a` |  |
| `#172c39` | `--color-source-172c39` | `--report-stripe` |
| `#172d39` | `--color-source-172d39` |  |
| `#17352f` | `--color-source-17352f` |  |
| `#17372f` | `--color-source-17372f` | `--report-stat` |
| `#173b4b` | `--color-source-173b4b` |  |
| `#183747` | `--color-source-183747` |  |
| `#18394a` | `--color-source-18394a` |  |
| `#19343d` | `--color-source-19343d` |  |
| `#193747` | `--color-source-193747` | `--report-stat-alt` |
| `#193b4b` | `--color-source-193b4b` |  |
| `#1a3540` | `--color-source-1a3540` |  |
| `#1b3744` | `--color-source-1b3744` | `--report-hover` |
| `#1c3a47` | `--color-source-1c3a47` |  |
| `#1d4ed8` | `--color-source-1d4ed8` |  |
| `#1e293b` | `--color-source-1e293b` | `--ew-ink` |
| `#1e3a8a` | `--color-source-1e3a8a` |  |
| `#1e40af` | `--color-source-1e40af` |  |
| `#203c4e` | `--color-source-203c4e` | `--report-info` |
| `#203f4f` | `--color-source-203f4f` |  |
| `#205e60` | `--color-source-205e60` | `--report-analysis-header` |
| `#233c49` | `--color-source-233c49` |  |
| `#234556` | `--color-source-234556` | `--report-total` |
| `#234e68` | `--color-source-234e68` | `--report-header` |
| `#23577b` | `--color-source-23577b` | `--report-badge` |
| `#242a32` | `--color-source-242a32` |  |
| `#243d4b` | `--color-source-243d4b` |  |
| `#245f78` | `--color-source-245f78` |  |
| `#253b46` | `--color-source-253b46` |  |
| `#2563eb` | `--color-source-2563eb` |  |
| `#263449` | `--color-source-263449` |  |
| `#263943` | `--color-source-263943` |  |
| `#263c49` | `--color-source-263c49` |  |
| `#284a45` | `--color-source-284a45` |  |
| `#285348` | `--color-source-285348` |  |
| `#285b4c` | `--color-source-285b4c` |  |
| `#28674f` | `--color-source-28674f` |  |
| `#294554` | `--color-source-294554` |  |
| `#2b414c` | `--color-source-2b414c` | `--eworks-line`, `--finance-border` |
| `#2e2026` | `--color-source-2e2026` |  |
| `#302619` | `--color-source-302619` |  |
| `#304957` | `--color-source-304957` |  |
| `#304a57` | `--color-source-304a57` |  |
| `#304b57` | `--color-source-304b57` |  |
| `#315f91` | `--color-source-315f91` | `--ew-accent` |
| `#334155` | `--color-source-334155` |  |
| `#344e5a` | `--color-source-344e5a` |  |
| `#345465` | `--color-source-345465` |  |
| `#354b58` | `--color-source-354b58` |  |
| `#354f5d` | `--color-source-354f5d` |  |
| `#35515e` | `--color-source-35515e` |  |
| `#36515e` | `--color-source-36515e` | `--report-line` |
| `#385361` | `--color-source-385361` |  |
| `#394d59` | `--color-source-394d59` |  |
| `#395361` | `--color-source-395361` |  |
| `#3977a3` | `--color-source-3977a3` |  |
| `#3a5360` | `--color-source-3a5360` |  |
| `#4338ca` | `--color-source-4338ca` |  |
| `#457b98` | `--color-source-457b98` |  |
| `#467260` | `--color-source-467260` |  |
| `#475569` | `--color-source-475569` |  |
| `#49ae91` | `--color-source-49ae91` |  |
| `#4bd4ae` | `--color-source-4bd4ae` |  |
| `#4c91b5` | `--color-source-4c91b5` |  |
| `#4dd5a8` | `--color-source-4dd5a8` |  |
| `#4f46e5` | `--color-source-4f46e5` |  |
| `#51343a` | `--color-source-51343a` |  |
| `#526776` | `--color-source-526776` | `--report-muted` |
| `#526975` | `--color-source-526975` |  |
| `#536b63` | `--color-source-536b63` |  |
| `#538ba4` | `--color-source-538ba4` |  |
| `#57432b` | `--color-source-57432b` |  |
| `#627985` | `--color-source-627985` |  |
| `#64748b` | `--color-source-64748b` | `--ew-muted` |
| `#647581` | `--color-source-647581` |  |
| `#647684` | `--color-source-647684` | `--finance-muted` |
| `#657986` | `--color-source-657986` |  |
| `#667481` | `--color-source-667481` |  |
| `#667781` | `--color-source-667781` |  |
| `#667b86` | `--color-source-667b86` |  |
| `#66b99c` | `--color-source-66b99c` |  |
| `#693742` | `--color-source-693742` |  |
| `#69a995` | `--color-source-69a995` |  |
| `#71828d` | `--color-source-71828d` | `--eworks-muted` |
| `#71838c` | `--color-source-71838c` |  |
| `#71858c` | `--color-source-71858c` |  |
| `#75d3b5` | `--color-source-75d3b5` | `--finance-green` |
| `#79b7a5` | `--color-source-79b7a5` |  |
| `#7d98a4` | `--color-source-7d98a4` |  |
| `#7ddfc2` | `--color-source-7ddfc2` |  |
| `#80532a` | `--color-source-80532a` |  |
| `#80b9e4` | `--color-source-80b9e4` |  |
| `#80bca9` | `--color-source-80bca9` |  |
| `#81909a` | `--color-source-81909a` |  |
| `#81929b` | `--color-source-81929b` |  |
| `#82919b` | `--color-source-82919b` |  |
| `#82929a` | `--color-source-82929a` |  |
| `#82959d` | `--color-source-82959d` |  |
| `#829ba5` | `--color-source-829ba5` |  |
| `#83929a` | `--color-source-83929a` |  |
| `#83e6c9` | `--color-source-83e6c9` |  |
| `#8492a6` | `--color-source-8492a6` |  |
| `#84939b` | `--color-source-84939b` |  |
| `#85949b` | `--color-source-85949b` |  |
| `#87959b` | `--color-source-87959b` |  |
| `#8a96a2` | `--color-source-8a96a2` |  |
| `#8af1d8` | `--color-source-8af1d8` |  |
| `#8be6ba` | `--color-source-8be6ba` | `--report-positive` |
| `#8ca5ae` | `--color-source-8ca5ae` |  |
| `#8da6b0` | `--color-source-8da6b0` |  |
| `#8eb9ad` | `--color-source-8eb9ad` |  |
| `#8fa4ad` | `--color-source-8fa4ad` |  |
| `#909aa6` | `--color-source-909aa6` |  |
| `#91a8b2` | `--color-source-91a8b2` |  |
| `#93c5fd` | `--color-source-93c5fd` |  |
| `#95620b` | `--color-source-95620b` |  |
| `#98a7ad` | `--color-source-98a7ad` |  |
| `#99b1bb` | `--color-source-99b1bb` |  |
| `#9ab6bd` | `--color-source-9ab6bd` |  |
| `#9bb0ba` | `--color-source-9bb0ba` | `--eworks-muted` |
| `#9bd7f4` | `--color-source-9bd7f4` | `--report-link` |
| `#9fc8ba` | `--color-source-9fc8ba` |  |
| `#9fcbbd` | `--color-source-9fcbbd` |  |
| `#a34145` | `--color-source-a34145` |  |
| `#a4b8c0` | `--color-source-a4b8c0` | `--finance-muted` |
| `#a7bbc4` | `--color-source-a7bbc4` |  |
| `#a8dcc8` | `--color-source-a8dcc8` |  |
| `#a8e5cd` | `--color-source-a8e5cd` |  |
| `#a8f0d9` | `--color-source-a8f0d9` |  |
| `#a9cfc1` | `--color-source-a9cfc1` |  |
| `#aac0c8` | `--color-source-aac0c8` |  |
| `#afd5c7` | `--color-source-afd5c7` |  |
| `#b0d9fa` | `--color-source-b0d9fa` |  |
| `#b1c4cd` | `--color-source-b1c4cd` | `--report-muted` |
| `#b42318` | `--color-source-b42318` |  |
| `#b4233b` | `--color-source-b4233b` |  |
| `#b7c9d0` | `--color-source-b7c9d0` |  |
| `#b8ccd2` | `--color-source-b8ccd2` |  |
| `#b8dfcf` | `--color-source-b8dfcf` |  |
| `#b8e4cc` | `--color-source-b8e4cc` |  |
| `#b9d8cc` | `--color-source-b9d8cc` |  |
| `#bcc6d4` | `--color-source-bcc6d4` |  |
| `#bfdbfe` | `--color-source-bfdbfe` |  |
| `#bfe7d6` | `--color-source-bfe7d6` |  |
| `#c3d2d8` | `--color-source-c3d2d8` |  |
| `#c4ded5` | `--color-source-c4ded5` |  |
| `#c5d6dc` | `--color-source-c5d6dc` |  |
| `#c65a58` | `--color-source-c65a58` |  |
| `#c7eadc` | `--color-source-c7eadc` |  |
| `#c8d8de` | `--color-source-c8d8de` |  |
| `#cad8dc` | `--color-source-cad8dc` |  |
| `#cbd5e1` | `--color-source-cbd5e1` |  |
| `#cbd8dd` | `--color-source-cbd8dd` |  |
| `#cf6d73` | `--color-source-cf6d73` |  |
| `#d2eee5` | `--color-source-d2eee5` |  |
| `#d3e0e5` | `--color-source-d3e0e5` |  |
| `#d48b36` | `--color-source-d48b36` |  |
| `#d5deea` | `--color-source-d5deea` |  |
| `#d5e1e5` | `--color-source-d5e1e5` |  |
| `#d5e2e7` | `--color-source-d5e2e7` |  |
| `#d5e2e8` | `--color-source-d5e2e8` | `--report-line` |
| `#d5e5e2` | `--color-source-d5e5e2` |  |
| `#d6dce5` | `--color-source-d6dce5` |  |
| `#d6deea` | `--color-source-d6deea` |  |
| `#d6e1e5` | `--color-source-d6e1e5` |  |
| `#d6e2e3` | `--color-source-d6e2e3` |  |
| `#d7ebe3` | `--color-source-d7ebe3` |  |
| `#d8dee8` | `--color-source-d8dee8` |  |
| `#d9e1e5` | `--color-source-d9e1e5` |  |
| `#d9e4e9` | `--color-source-d9e4e9` |  |
| `#d9e5e1` | `--color-source-d9e5e1` |  |
| `#dbaaaa` | `--color-source-dbaaaa` |  |
| `#dbe7e3` | `--color-source-dbe7e3` |  |
| `#dbe8ec` | `--color-source-dbe8ec` |  |
| `#dce2e9` | `--color-source-dce2e9` |  |
| `#dce2eb` | `--color-source-dce2eb` |  |
| `#dce6e8` | `--color-source-dce6e8` | `--finance-border` |
| `#dce6e9` | `--color-source-dce6e9` | `--eworks-line` |
| `#dce9ed` | `--color-source-dce9ed` |  |
| `#dcebe5` | `--color-source-dcebe5` |  |
| `#e07979` | `--color-source-e07979` |  |
| `#e0e5eb` | `--color-source-e0e5eb` |  |
| `#e0edf1` | `--color-source-e0edf1` |  |
| `#e11d48` | `--color-source-e11d48` |  |
| `#e1e5eb` | `--color-source-e1e5eb` |  |
| `#e1edf5` | `--color-source-e1edf5` | `--report-total` |
| `#e2e7ed` | `--color-source-e2e7ed` |  |
| `#e2e8f0` | `--color-source-e2e8f0` | `--ew-line` |
| `#e2edf1` | `--color-source-e2edf1` |  |
| `#e3e6ed` | `--color-source-e3e6ed` | `--eworks-line` |
| `#e3eee9` | `--color-source-e3eee9` |  |
| `#e4edf1` | `--color-source-e4edf1` |  |
| `#e4f5ef` | `--color-source-e4f5ef` | `--eworks-teal-soft` |
| `#e5e8ef` | `--color-source-e5e8ef` |  |
| `#e5edef` | `--color-source-e5edef` |  |
| `#e5eef2` | `--color-source-e5eef2` |  |
| `#e5f4ee` | `--color-source-e5f4ee` |  |
| `#e5f5ef` | `--color-source-e5f5ef` |  |
| `#e5f6f0` | `--color-source-e5f6f0` |  |
| `#e6e9ef` | `--color-source-e6e9ef` |  |
| `#e6eff2` | `--color-source-e6eff2` | `--finance-ink` |
| `#e6f0f3` | `--color-source-e6f0f3` |  |
| `#e6f0f7` | `--color-source-e6f0f7` | `--report-info` |
| `#e7edef` | `--color-source-e7edef` |  |
| `#e7eff2` | `--color-source-e7eff2` |  |
| `#e7f0f4` | `--color-source-e7f0f4` | `--report-ink` |
| `#e7f5f3` | `--color-source-e7f5f3` |  |
| `#e8eef0` | `--color-source-e8eef0` |  |
| `#e8f0f3` | `--color-source-e8f0f3` | `--eworks-ink` |
| `#e8f3f0` | `--color-source-e8f3f0` |  |
| `#eaf6f2` | `--color-source-eaf6f2` |  |
| `#eafff8` | `--color-source-eafff8` |  |
| `#ecfdf5` | `--color-source-ecfdf5` |  |
| `#edf0f4` | `--color-source-edf0f4` |  |
| `#edf1f2` | `--color-source-edf1f2` |  |
| `#edf1f3` | `--color-source-edf1f3` |  |
| `#edf1f6` | `--color-source-edf1f6` |  |
| `#edf2f3` | `--color-source-edf2f3` |  |
| `#edf5f8` | `--color-source-edf5f8` | `--report-hover` |
| `#edf5fa` | `--color-source-edf5fa` | `--report-stat-alt` |
| `#edf7f3` | `--color-source-edf7f3` |  |
| `#eef1f5` | `--color-source-eef1f5` |  |
| `#eef7f3` | `--color-source-eef7f3` |  |
| `#eff5f6` | `--color-source-eff5f6` |  |
| `#eff6ff` | `--color-source-eff6ff` |  |
| `#eff9f5` | `--color-source-eff9f5` |  |
| `#effaf3` | `--color-source-effaf3` |  |
| `#effaf4` | `--color-source-effaf4` |  |
| `#effcf4` | `--color-source-effcf4` |  |
| `#f0c58c` | `--color-source-f0c58c` |  |
| `#f0dddd` | `--color-source-f0dddd` |  |
| `#f0dfc8` | `--color-source-f0dfc8` |  |
| `#f0f8f4` | `--color-source-f0f8f4` | `--report-stat` |
| `#f0f8f5` | `--color-source-f0f8f5` |  |
| `#f1f2f6` | `--color-source-f1f2f6` | `--eworks-canvas` |
| `#f1f5f6` | `--color-source-f1f5f6` |  |
| `#f1f7f5` | `--color-source-f1f7f5` |  |
| `#f1faf6` | `--color-source-f1faf6` |  |
| `#f2b9b9` | `--color-source-f2b9b9` |  |
| `#f2f6f5` | `--color-source-f2f6f5` | `--finance-bg` |
| `#f3d69b` | `--color-source-f3d69b` |  |
| `#f3f7f8` | `--color-source-f3f7f8` | `--eworks-canvas` |
| `#f3faf7` | `--color-source-f3faf7` |  |
| `#f4f6f7` | `--color-source-f4f6f7` |  |
| `#f4f8fa` | `--color-source-f4f8fa` |  |
| `#f4f9fc` | `--color-source-f4f9fc` | `--report-header-ink` |
| `#f4faf7` | `--color-source-f4faf7` |  |
| `#f4faf8` | `--color-source-f4faf8` |  |
| `#f4fbf7` | `--color-source-f4fbf7` |  |
| `#f5f7fa` | `--color-source-f5f7fa` |  |
| `#f5f8f7` | `--color-source-f5f8f7` |  |
| `#f5f8f9` | `--color-source-f5f8f9` |  |
| `#f5f8fa` | `--color-source-f5f8fa` | `--report-stripe` |
| `#f5faf7` | `--color-source-f5faf7` |  |
| `#f5fbfc` | `--color-source-f5fbfc` |  |
| `#f6f7fa` | `--color-source-f6f7fa` |  |
| `#f6f8fb` | `--color-source-f6f8fb` | `--ew-canvas` |
| `#f6f9f8` | `--color-source-f6f9f8` |  |
| `#f7faff` | `--color-source-f7faff` |  |
| `#f7fbf9` | `--color-source-f7fbf9` |  |
| `#f7fcf9` | `--color-source-f7fcf9` |  |
| `#f8fafb` | `--color-source-f8fafb` |  |
| `#f8fafc` | `--color-source-f8fafc` |  |
| `#f8fbfa` | `--color-source-f8fbfa` |  |
| `#fbfdfc` | `--color-source-fbfdfc` |  |
| `#fecaca` | `--color-source-fecaca` |  |
| `#ffadb8` | `--color-source-ffadb8` | `--report-negative` |
| `#ffbdc7` | `--color-source-ffbdc7` |  |
| `#fff1f1` | `--color-source-fff1f1` |  |
| `#fff1f2` | `--color-source-fff1f2` |  |
| `#fff8e8` | `--color-source-fff8e8` |  |
| `#fff9f0` | `--color-source-fff9f0` |  |
| `#fffafa` | `--color-source-fffafa` |  |
| `rgba(0,0,0,.12)` | `--color-source-rgba-0-0-0-12` |  |
| `rgba(0,0,0,.15)` | `--color-source-rgba-0-0-0-15` |  |
| `rgba(0, 0, 0, .18)`, `rgba(0,0,0,.18)` | `--color-source-rgba-0-0-0-18` | `--eworks-shadow` |
| `rgba(0,0,0,.2)` | `--color-source-rgba-0-0-0-2` |  |
| `rgba(0,0,0,.24)` | `--color-source-rgba-0-0-0-24` |  |
| `rgba(0, 0, 0, .32)` | `--color-source-rgba-0-0-0-32` |  |
| `rgba(11,49,70,.08)` | `--color-source-rgba-11-49-70-08` |  |
| `rgba(112, 220, 183, .28)` | `--color-source-rgba-112-220-183-28` |  |
| `rgba(112, 231, 202, .35)` | `--color-source-rgba-112-231-202-35` |  |
| `rgba(12,27,38,.95)` | `--color-source-rgba-12-27-38-95` |  |
| `rgba(12, 49, 43, .045)` | `--color-source-rgba-12-49-43-045` |  |
| `rgba(12, 49, 43, .08)` | `--color-source-rgba-12-49-43-08` |  |
| `rgba(13, 115, 108, .14)` | `--color-source-rgba-13-115-108-14` |  |
| `rgba(13,152,123,.035)` | `--color-source-rgba-13-152-123-035` |  |
| `rgba(13,152,123,.09)` | `--color-source-rgba-13-152-123-09` |  |
| `rgba(13,152,123,.1)` | `--color-source-rgba-13-152-123-1` |  |
| `rgba(13,152,123,.12)` | `--color-source-rgba-13-152-123-12` |  |
| `rgba(13,152,123,.15)` | `--color-source-rgba-13-152-123-15` |  |
| `rgba(13,152,123,.16)` | `--color-source-rgba-13-152-123-16` |  |
| `rgba(13,152,123,.18)` | `--color-source-rgba-13-152-123-18` |  |
| `rgba(13, 152, 123, .22)` | `--color-source-rgba-13-152-123-22` |  |
| `rgba(13, 152, 123, .28)` | `--color-source-rgba-13-152-123-28` |  |
| `rgba(13,46,61,.13)` | `--color-source-rgba-13-46-61-13` |  |
| `rgba(15,23,42,.025)` | `--color-source-rgba-15-23-42-025` |  |
| `rgba(15, 23, 42, .035)` | `--color-source-rgba-15-23-42-035` |  |
| `rgba(15,23,42,.045)` | `--color-source-rgba-15-23-42-045` |  |
| `rgba(15,23,42,.06)` | `--color-source-rgba-15-23-42-06` |  |
| `rgba(15,23,42,.11)` | `--color-source-rgba-15-23-42-11` |  |
| `rgba(15,23,42,.14)` | `--color-source-rgba-15-23-42-14` |  |
| `rgba(15,23,42,.18)` | `--color-source-rgba-15-23-42-18` |  |
| `rgba(15, 23, 42, 0.14)` | `--color-source-rgba-15-23-42-0-14` |  |
| `rgba(16, 185, 129, 0.22)` | `--color-source-rgba-16-185-129-0-22` |  |
| `rgba(17,153,124,.12)` | `--color-source-rgba-17-153-124-12` |  |
| `rgba(17,153,124,.25)` | `--color-source-rgba-17-153-124-25` |  |
| `rgba(18,43,59,.035)` | `--color-source-rgba-18-43-59-035` |  |
| `rgba(18,43,59,.04)` | `--color-source-rgba-18-43-59-04` |  |
| `rgba(18, 43, 59, .045)` | `--color-source-rgba-18-43-59-045` |  |
| `rgba(18,43,59,.08)` | `--color-source-rgba-18-43-59-08` |  |
| `rgba(19,46,59,.18)` | `--color-source-rgba-19-46-59-18` |  |
| `rgba(190,70,70,.09)` | `--color-source-rgba-190-70-70-09` |  |
| `rgba(193,211,215,.85)` | `--color-source-rgba-193-211-215-85` |  |
| `rgba(20, 170, 136, .09)` | `--color-source-rgba-20-170-136-09` |  |
| `rgba(20, 170, 136, .23)` | `--color-source-rgba-20-170-136-23` |  |
| `rgba(20, 36, 53, .025)` | `--color-source-rgba-20-36-53-025` |  |
| `rgba(209, 222, 226, .9)` | `--color-source-rgba-209-222-226-9` |  |
| `rgba(22, 163, 120, .08)` | `--color-source-rgba-22-163-120-08` |  |
| `rgba(22, 163, 120, .25)` | `--color-source-rgba-22-163-120-25` |  |
| `rgba(22, 34, 52, .045)` | `--color-source-rgba-22-34-52-045` | `--eworks-shadow` |
| `rgba(22,51,63,.035)` | `--color-source-rgba-22-51-63-035` |  |
| `rgba(22,51,63,.08)` | `--color-source-rgba-22-51-63-08` |  |
| `rgba(23, 184, 145, .16)` | `--color-source-rgba-23-184-145-16` |  |
| `rgba(255,255,255,.025)` | `--color-source-rgba-255-255-255-025` |  |
| `rgba(255,255,255,.035)` | `--color-source-rgba-255-255-255-035` |  |
| `rgba(255,255,255,.075)` | `--color-source-rgba-255-255-255-075` |  |
| `rgba(255,255,255,.08)` | `--color-source-rgba-255-255-255-08` |  |
| `rgba(255,255,255,.1)` | `--color-source-rgba-255-255-255-1` |  |
| `rgba(255,255,255,.12)` | `--color-source-rgba-255-255-255-12` |  |
| `rgba(255,255,255,.2)` | `--color-source-rgba-255-255-255-2` |  |
| `rgba(255,255,255,.88)` | `--color-source-rgba-255-255-255-88` |  |
| `rgba(255,255,255,.94)` | `--color-source-rgba-255-255-255-94` |  |
| `rgba(255,255,255,.95)` | `--color-source-rgba-255-255-255-95` |  |
| `rgba(255,255,255,.96)` | `--color-source-rgba-255-255-255-96` |  |
| `rgba(255,255,255,.97)` | `--color-source-rgba-255-255-255-97` |  |
| `rgba(255, 255, 255, 0.96)` | `--color-source-rgba-255-255-255-0-96` |  |
| `rgba(28, 181, 149, .16)` | `--color-source-rgba-28-181-149-16` |  |
| `rgba(29, 190, 155, .28)` | `--color-source-rgba-29-190-155-28` |  |
| `rgba(29, 40, 60, .035)` | `--color-source-rgba-29-40-60-035` |  |
| `rgba(3, 18, 28, .48)` | `--color-source-rgba-3-18-28-48` |  |
| `rgba(37,99,235,.2)` | `--color-source-rgba-37-99-235-2` |  |
| `rgba(4, 21, 31, .08)` | `--color-source-rgba-4-21-31-08` |  |
| `rgba(4,21,31,.18)` | `--color-source-rgba-4-21-31-18` |  |
| `rgba(4,21,31,.2)` | `--color-source-rgba-4-21-31-2` |  |
| `rgba(4,21,31,.22)` | `--color-source-rgba-4-21-31-22` |  |
| `rgba(4, 21, 31, .28)` | `--color-source-rgba-4-21-31-28` |  |
| `rgba(49,95,145,.25)` | `--color-source-rgba-49-95-145-25` |  |
| `rgba(68,190,155,.08)` | `--color-source-rgba-68-190-155-08` |  |
| `rgba(7, 36, 52, .055)`, `rgba(7,36,52,.055)` | `--color-source-rgba-7-36-52-055` | `--eworks-shadow` |
| `rgba(77,213,168,.14)` | `--color-source-rgba-77-213-168-14` |  |
| `rgba(8,125,103,.18)` | `--color-source-rgba-8-125-103-18` |  |
| `rgba(8,127,104,.08)` | `--color-source-rgba-8-127-104-08` |  |
| `rgba(8,127,104,.13)` | `--color-source-rgba-8-127-104-13` |  |
| `rgba(8,127,104,.55)` | `--color-source-rgba-8-127-104-55` |  |
| `rgba(8, 38, 56, .035)` | `--color-source-rgba-8-38-56-035` |  |
| `rgba(8,38,56,.14)` | `--color-source-rgba-8-38-56-14` |  |
| `rgba(8,38,56,.15)` | `--color-source-rgba-8-38-56-15` |  |
| `rgba(8,38,56,.16)` | `--color-source-rgba-8-38-56-16` |  |
| `rgba(9,135,113,.10)` | `--color-source-rgba-9-135-113-10` |  |
| `rgba(9,25,36,.9)` | `--color-source-rgba-9-25-36-9` |  |
| `rgba(9,90,72,.055)` | `--color-source-rgba-9-90-72-055` |  |
| `rgba(9, 90, 72, .07)` | `--color-source-rgba-9-90-72-07` |  |
| `rgba(91, 108, 249, 0.22)` | `--color-source-rgba-91-108-249-0-22` |  |
| `rgba(96, 222, 188, .2)` | `--color-source-rgba-96-222-188-2` |  |

### Tailwind 4 utilities

Existing theme values come from the installed Tailwind 4.3.3 theme. The same token is used for text, borders, fills, gradients and backgrounds. Slash modifiers retain their original opacity. White is the surface token. Transparent means zero opacity, currentColor inherits the relevant text token and none disables paint.

| Original utility color | Resolved value | Token | Opacity modifiers |
| --- | --- | --- | --- |
| amber-200 | `oklch(92.4% 0.12 95.746)` | `--color-amber-200` |  |
| amber-50 | `oklch(98.7% 0.022 95.277)` | `--color-amber-50` |  |
| amber-500 | `oklch(76.9% 0.188 70.08)` | `--color-amber-500` |  |
| amber-600 | `oklch(66.6% 0.179 58.318)` | `--color-amber-600` |  |
| amber-700 | `oklch(55.5% 0.163 48.998)` | `--color-amber-700` |  |
| amber-800 | `oklch(47.3% 0.137 46.201)` | `--color-amber-800` |  |
| amber-900 | `oklch(41.4% 0.112 45.904)` | `--color-amber-900` |  |
| blue-100 | `oklch(93.2% 0.032 255.585)` | `--color-blue-100` |  |
| blue-200 | `oklch(88.2% 0.059 254.128)` | `--color-blue-200` |  |
| blue-50 | `oklch(97% 0.014 254.604)` | `--color-blue-50` |  |
| blue-500 | `oklch(62.3% 0.214 259.815)` | `--color-blue-500` |  |
| blue-600 | `oklch(54.6% 0.245 262.881)` | `--color-blue-600` |  |
| blue-700 | `oklch(48.8% 0.243 264.376)` | `--color-blue-700` |  |
| blue-800 | `oklch(42.4% 0.199 265.638)` | `--color-blue-800` |  |
| blue-900 | `oklch(37.9% 0.146 265.522)` | `--color-blue-900` |  |
| emerald-100 | `oklch(95% 0.052 163.051)` | `--color-emerald-100` |  |
| emerald-200 | `oklch(90.5% 0.093 164.15)` | `--color-emerald-200` |  |
| emerald-400 | `oklch(76.5% 0.177 163.223)` | `--color-emerald-400` |  |
| emerald-50 | `oklch(97.9% 0.021 166.113)` | `--color-emerald-50` | /40, /60 |
| emerald-600 | `oklch(59.6% 0.145 163.225)` | `--color-emerald-600` |  |
| emerald-700 | `oklch(50.8% 0.118 165.612)` | `--color-emerald-700` |  |
| emerald-800 | `oklch(43.2% 0.095 166.913)` | `--color-emerald-800` |  |
| emerald-900 | `oklch(37.8% 0.077 168.94)` | `--color-emerald-900` |  |
| emerald-950 | `oklch(26.2% 0.051 172.552)` | `--color-emerald-950` |  |
| gray-100 | `oklch(96.7% 0.003 264.542)` | `--color-gray-100` |  |
| gray-200 | `oklch(92.8% 0.006 264.531)` | `--color-gray-200` |  |
| gray-50 | `oklch(98.5% 0.002 247.839)` | `--color-gray-50` |  |
| gray-500 | `oklch(55.1% 0.027 264.364)` | `--color-gray-500` |  |
| gray-600 | `oklch(44.6% 0.03 256.802)` | `--color-gray-600` |  |
| gray-800 | `oklch(27.8% 0.033 256.848)` | `--color-gray-800` |  |
| gray-900 | `oklch(21% 0.034 264.665)` | `--color-gray-900` |  |
| green-50 | `oklch(98.2% 0.018 155.826)` | `--color-green-50` |  |
| green-600 | `oklch(62.7% 0.194 149.214)` | `--color-green-600` |  |
| green-700 | `oklch(52.7% 0.154 150.069)` | `--color-green-700` |  |
| green-800 | `oklch(44.8% 0.119 151.328)` | `--color-green-800` |  |
| indigo-100 | `oklch(93% 0.034 272.788)` | `--color-indigo-100` |  |
| indigo-50 | `oklch(96.2% 0.018 272.314)` | `--color-indigo-50` | /30 |
| indigo-500 | `oklch(58.5% 0.233 277.117)` | `--color-indigo-500` |  |
| indigo-600 | `oklch(51.1% 0.262 276.966)` | `--color-indigo-600` |  |
| indigo-700 | `oklch(45.7% 0.24 277.023)` | `--color-indigo-700` |  |
| indigo-800 | `oklch(39.8% 0.195 277.366)` | `--color-indigo-800` |  |
| red-50 | `oklch(97.1% 0.013 17.38)` | `--color-red-50` |  |
| red-600 | `oklch(57.7% 0.245 27.325)` | `--color-red-600` |  |
| red-700 | `oklch(50.5% 0.213 27.518)` | `--color-red-700` |  |
| red-800 | `oklch(44.4% 0.177 26.899)` | `--color-red-800` |  |
| rose-200 | `oklch(89.2% 0.058 10.001)` | `--color-rose-200` |  |
| rose-50 | `oklch(96.9% 0.015 12.422)` | `--color-rose-50` |  |
| rose-500 | `oklch(64.5% 0.246 16.439)` | `--color-rose-500` |  |
| rose-600 | `oklch(58.6% 0.253 17.585)` | `--color-rose-600` |  |
| rose-700 | `oklch(51.4% 0.222 16.935)` | `--color-rose-700` |  |
| rose-800 | `oklch(45.5% 0.188 13.697)` | `--color-rose-800` |  |
| rose-900 | `oklch(41% 0.159 10.272)` | `--color-rose-900` |  |
| slate-100 | `oklch(96.8% 0.007 247.896)` | `--color-slate-100` |  |
| slate-200 | `oklch(92.9% 0.013 255.508)` | `--color-slate-200` |  |
| slate-300 | `oklch(86.9% 0.022 252.894)` | `--color-slate-300` |  |
| slate-400 | `oklch(70.4% 0.04 256.788)` | `--color-slate-400` |  |
| slate-50 | `oklch(98.4% 0.003 247.858)` | `--color-slate-50` | /50, /60, /70 |
| slate-500 | `oklch(55.4% 0.046 257.417)` | `--color-slate-500` |  |
| slate-600 | `oklch(44.6% 0.043 257.281)` | `--color-slate-600` |  |
| slate-700 | `oklch(37.2% 0.044 257.287)` | `--color-slate-700` |  |
| slate-800 | `oklch(27.9% 0.041 260.031)` | `--color-slate-800` |  |
| slate-900 | `oklch(20.8% 0.042 265.755)` | `--color-slate-900` |  |
| slate-950 | `oklch(12.9% 0.042 264.695)` | `--color-slate-950` | /60 |
| white | `#fff` | `--color-surface` |  |
| yellow-50 | `oklch(98.7% 0.026 102.212)` | `--color-yellow-50` |  |
| yellow-700 | `oklch(55.4% 0.135 66.442)` | `--color-yellow-700` |  |

### Derived colors

The original sRGB mixes use primary over surface at 5%, 7% and 8%, primary over transparent at 12% and 22%, and subtle over transparent at 52%. They correspond to `--color-primary/5`, `/7`, `/8`, `/12`, `/22` and `--color-subtle/52` with their original backdrops. Gradient stops are included in the literal map. No extra gradient or palette is needed.
