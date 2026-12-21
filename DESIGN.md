---
name: waymark
description: First-party site analytics and operations workbench; an owner-only console for understanding people, pages, visits, funnels and demand.
colors:
  bg: "oklch(0.135 0.012 262)"          # dark default; light: oklch(0.985 0.004 80)
  surface: "oklch(0.165 0.013 262)"     # light: oklch(0.97 0.004 80)
  card: "oklch(0.185 0.014 262)"        # light: oklch(1 0 0)
  text: "oklch(0.965 0.005 255)"        # light: oklch(0.20 0.015 262); 18.1:1 on dark bg / 17.3:1 on light bg
  muted: "oklch(0.76 0.012 255)"        # light: oklch(0.43 0.015 260); 9.3:1 on dark bg / 7.8:1 on light bg
  faint: "oklch(0.70 0.012 255)"        # light: oklch(0.48 0.015 260); 7.5:1 on dark bg / 6.3:1 on light bg
  accent: "oklch(0.80 0.15 70)"         # light: oklch(0.52 0.15 55) amber; brand fill
  on-accent: "oklch(0.17 0.015 70)"     # light: oklch(0.99 0.005 80); 10.0:1 on dark amber / 5.6:1 on light amber
  border: "oklch(0.30 0.015 260)"       # light: oklch(0.88 0.01 80)
  positive: "oklch(0.80 0.15 155)"      # light: oklch(0.48 0.14 152); 10.6:1 / 6.0:1 on card
  negative: "oklch(0.70 0.19 25)"       # light: oklch(0.52 0.18 25); 6.4:1 / 6.1:1 on card
typography:
  label:   { fontFamily: "Inter", fontSize: "12px", fontWeight: 500, lineHeight: "16px" }
  body:    { fontFamily: "Inter", fontSize: "13px", fontWeight: 400, lineHeight: "20px" }
  body-lg: { fontFamily: "Inter", fontSize: "15px", fontWeight: 400, lineHeight: "24px" }
  figure:  { fontFamily: "Inter", fontSize: "28px", fontWeight: 600, lineHeight: "32px" }
  stat:    { fontFamily: "Inter", fontSize: "17px", fontWeight: 600, lineHeight: "24px" }
  section: { fontFamily: "Bricolage Grotesque", fontSize: "20px", fontWeight: 600, lineHeight: "24px" }
  title:   { fontFamily: "Bricolage Grotesque", fontSize: "28px", fontWeight: 600, lineHeight: "34px" }
  hero:    { fontFamily: "Bricolage Grotesque", fontSize: "46px", fontWeight: 600, lineHeight: "48px" }
rounded: { control: "6px", panel: "8px", pill: "999px" }
spacing: { 1: "4px", 2: "8px", 3: "12px", 4: "16px", 6: "24px", 10: "40px" }
components:
  button: { height: "36px", padding: "0 12px", rounded: "{rounded.control}", typography: "{typography.body}" }
  button-primary: { backgroundColor: "{colors.accent}", textColor: "{colors.on-accent}", height: "36px", rounded: "{rounded.control}" }
  input: { height: "36px", padding: "0 12px", rounded: "{rounded.control}", typography: "{typography.body}" }
  chip: { minHeight: "24px", padding: "0 12px", rounded: "{rounded.pill}", typography: "{typography.label}" }
  panel: { backgroundColor: "{colors.card}", borderColor: "{colors.border}", rounded: "{rounded.panel}", padding: "16px" }
  nav-item: { height: "32px", padding: "0 12px", rounded: "{rounded.control}" }
---

## Overview

Waymark is an owner-only, first-party site console. Its main job is **Operate**: help Yehor see what people did on the site, where demand comes from, how funnels convert, and whether recording and site operations are healthy. The console is dense and calm rather than decorative: numbers lead, charts explain, tables hold the evidence, and every report links to its detail view.

Design principles:

1. **Analytics with depth, one path through.** Every report shares range tabs, filters and CSV export; breakdown rows link to detail reports, detail reports link back to filtered lists.
2. **Show health, not just totals.** A low-traffic day must be distinguishable from a broken tracker: `RecordingStrip` and `/api/health` report events today, last 24 h and last event time.
3. **One system for dark and light.** The same token names switch under `prefers-color-scheme`; dark is the default.
4. **Privacy is visible.** Owner exclusion, first-party only, no cloud and one SQLite file appear in login, shell and settings copy.
5. **Mechanical craft is a floor.** 4 px spacing, fixed type roles, ≥ 4.5:1 text contrast, 24 px minimum chips, visible focus rings and reduced-motion support.

## Colors

All tokens are OKLCH custom properties in `src/app/globals.css`; Tailwind reads them through `@theme inline`. No component uses raw hex values.

| Role | Dark (default) | Light (`prefers-color-scheme: light`) | Contrast |
|---|---|---|---|
| `--background` | `oklch(0.135 0.012 262)` | `oklch(0.985 0.004 80)` | — |
| `--surface` | `oklch(0.165 0.013 262)` | `oklch(0.97 0.004 80)` | — |
| `--card` | `oklch(0.185 0.014 262)` | `oklch(1 0 0)` | — |
| `--foreground` | `oklch(0.965 0.005 255)` | `oklch(0.20 0.015 262)` | 18.1:1 bg / 16.9:1 card dark; 17.3:1 bg / 18.1:1 card light |
| `--muted-foreground` | `oklch(0.76 0.012 255)` | `oklch(0.43 0.015 260)` | 9.3:1 bg / 8.7:1 card dark; 7.8:1 bg / 8.1:1 card light |
| `--faint` | `oklch(0.70 0.012 255)` | `oklch(0.48 0.015 260)` | 7.5:1 bg / 7.0:1 card dark; 6.3:1 bg / 6.5:1 card light |
| `--brand` | `oklch(0.80 0.15 70)` amber | `oklch(0.52 0.15 55)` amber | fill only; with `--brand-foreground` 10.0:1 dark / 5.6:1 light |
| `--brand-text` | `oklch(0.86 0.12 75)` | `oklch(0.45 0.14 52)` | 12.9:1 bg dark / 7.5:1 bg light |
| `--positive` | `oklch(0.80 0.15 155)` | `oklch(0.48 0.14 152)` | 10.6:1 card dark / 6.0:1 card light |
| `--negative` | `oklch(0.70 0.19 25)` | `oklch(0.52 0.18 25)` | 6.4:1 card dark / 6.1:1 card light |
| `--border` | `oklch(0.30 0.015 260)` | `oklch(0.88 0.01 80)` | non-text UI edge |

Series colours are amber (`--series-1`) and a muted slate-blue (`--series-2`). Amber is reserved for the primary trend chart, current range, primary action and active nav mark; breakdown bars and the weekday/hour heatmap use slate-blue (`--series-2`) so one accent does not paint every data surface and the bars never compete with the primary trend. Positive/negative are reserved for deltas. Chart fills and bars use tokens directly, so themes switch with no JS.

Baseline: WCAG 2.2 contrast minimum read live at <https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html> — normal text at least 4.5:1, large-scale text at least 3:1. Every text pair above clears 4.5:1.

## Typography

Two families with distinct jobs:

- **Inter** for interface text, labels, tables and figures. Body is 13 px; prose blocks are 15 px.
- **Bricolage Grotesque** for display only: brand wordmark (20 px), page titles (28 px, login 28 px) and the login hero (46 px). Never below 20 px.

Fixed roles: `12 / 13 / 15 / 17 / 20 / 28 / 46` px. Four weights in use: 400 body, 500 labels and nav, 600 figures/headings/button emphasis. Metric-rail figures are 28 px semibold; inline summary stats are 17 px. Figures use `tabular-nums`. Monospace is used only inside semantic `code/pre/kbd/samp`.

## Layout

- Desktop ≥ 1024 px: 216 px sticky left rail with grouped **Analyze** (Overview, Live, Pages, Visits, Funnels, Events, People) and **Operate** (Business, Content, Site) navigation; Settings and Sign out pinned at the bottom.
- Below 1024 px: top bar with brand and horizontal scrollable navigation strip.
- Main column: max 1400 px, 16/24/32 px responsive padding. Overview reads top to bottom as full-width bands: compact Filters disclosure → metric rail → focal trend chart → paired Top pages / Top actions → full-width heatmap → one plain-list breakdown panel (referrers, campaigns, browsers/OS/devices, countries, entry and exit pages) → simplified recent activity. Only Top pages, Top actions and the heatmap use coloured data bars; secondary breakdowns are plain label/count rows so ranked bars keep their weight.
- Header telemetry is compact: Recording chip, last event, events today; timezone lives in report meta instead of wrapping as an orphan line. Filters collapse to a 40 px disclosure labelled Add filter.
- Detail pages avoid tall adjacent columns: Event detail pairs properties with pages and runs People full-width; Visit detail pairs Visitor and Attribution above a full-width timeline; Settings places long panels in balanced rows.
- Panels have 1 px borders on `--surface`/`--card`, no drop shadows except popovers and primary-button inset.
- Every list/table has empty copy; tables and bar lists use 13 px body text, 12 px is reserved for helper labels. Below `md` wide tables switch to stacked cards (Pages, Visits, Events, Funnels, Business leads, Activity) and keep source/device plus visit links; long paths wrap rather than truncate; desktop tables scroll inside their panel, never the page. Overview recent activity omits property payloads, pills and visit hashes; detail and live feeds keep properties.

## Elevation & Depth

Flat by default. Borders separate surfaces (`background` → `surface` → `card` → `surface-2`); shadows only on the Export popover and the subtle primary-button bevel. `--shadow-color` is tokenised per theme.

## Shapes

- Controls, inputs, buttons and nav items: 6 px radius, 36 px height (nav 32 px).
- Panels, cards, filter bar: 8 px radius.
- Chips, filter chips and status pills: fully rounded, minimum 24 px high.
- Icon set: one Lucide-derived inline set in `components/icon.tsx` with one stroke weight; sizes 14/16/18 px.

## Components

- **Shell** (`components/shell.tsx`): grouped nav, skip link, page header with title, subtitle, meta strip and actions.
- **Panel / MetricRail / Chip / ShareBar / EmptyState** (`components/panel.tsx`): panel header wraps on narrow screens; metric figures are 28 px semibold (inline stats 17 px); share bars track uses `--border`.
- **RangeTabs / Segmented / ExportLinks / FilterChip** (`components/range-tabs.tsx`, `controls.tsx`): active range is a solid amber pill; segmented controls wrap on mobile; export downloads CSV for the active range and filters.
- **FilterBar** (`components/filters.tsx`): collapsed by default, open when filters are active, shared by all main reports.
- **TrendChart / Heatmap / Sparkline** (`components/chart.tsx`): SVG with 12 px axis labels, tokenised series, `<title>`-free points to avoid SSR hydration mismatch, and a screen-reader table inside an `sr-only` wrapper.
- **BarList / BareList / ActivityTable** (`components/data.tsx`): BarList is reserved for ranked focal lists (linked rows with slate-blue bars, counts, percentages and people sublabels); BareList renders secondary breakdowns as plain label/count rows without bars. ActivityTable shows When (links to the visit), Who, Activity (name and page) and Source/device; props appear on Live and detail feeds, are hidden on Overview, and mobile cards keep source/device plus a visit link.
- **RecordingStrip / RecordingPanel** (`components/recording.tsx`): green pulsing dot when events arrived in the last 24 h; amber when idle; says whether owner exclusion may explain a quiet day.
- **AutoRefresh** (`components/auto-refresh.tsx`): live feed refresh control respecting reduced motion.

## Do's and Don'ts

- Do use tokens from `globals.css`; never hard-code hex, RGB or raw OKLCH in components.
- Do keep body at 13 px, labels at 12 px and only use display type at 20 px or above.
- Do keep spacing on the 4 px grid and chips at 24 px minimum height.
- Do keep the active range/action solid amber; all other actions outlined or text.
- Don't add a third font, a colored left nav rail, gradients on panels or rounded pills for primary navigation beyond range tabs.
- Don't truncate key evidence (paths, props, URLs) in tables; let them wrap.
- Don't introduce third-party analytics, scripts or cloud dependencies.

## Kept on purpose

Decisions from the 2026-12-21 analytics workbench and redesign, plus standing project rules; a refinement must not weaken these unless the owner changes them.

- 2026-12-21: Privacy rules stay visible and enforced: first-party only, no cloud, one SQLite file, owner sessions excluded at ingest, MIT visible in shell/settings/login.
- 2026-12-21: Dark slate console with amber accent as default; light palette follows `prefers-color-scheme` with the same token names.
- 2026-12-21: Grouped Analyze/Operate left rail on desktop and horizontal scroll strip on mobile; no colored nav rail.
- 2026-12-21: Metric-rail figures are the loudest text in their tile (28 px semibold tabular), inline stats 17 px, with 12 px labels and plain-language hints.
- 2026-12-21: Chips and status pills stay at least 24 px high; controls 36 px; 4 px spacing grid.
- 2026-12-21: Recording health is visible on Overview, Live and `/api/health` so "quiet day" is never confused with "not recording".
- 2026-12-21: Every main report shares the same range tabs, filter bar, period comparison and CSV export; cross-links open detail reports.
- 2026-12-21: Light and dark both meet 4.5:1 for normal text; chart points avoid SVG `<title>` children so server and client HTML match.
- 2026-12-21: Amber stays a sparing accent (trend series, active range, primary action, active nav); breakdown bars, share bars and the heatmap use the blue series, and standalone links use neutral text with an underline that warms on hover.
