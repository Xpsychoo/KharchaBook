# Kharcha

A private expense tracker: add expenses (including past ones), tag events like a wedding or New Year,
and see what you spend each week, month and year. Everything is stored on the device; there is no
server, account or tracking.

## Features

- **Quick add** with amount, category, any date (today, yesterday or any past date), optional tags, note
  and payment method. Tap a day on the calendar to add an expense to it.
- **Optional tags** for events and projects (`#marriage`, `#new-year`, `#household`) with suggestions,
  a per-tag report (total, month-by-month chart, categories), an optional total budget, and rename/merge.
- **Week, month and year views**: totals, daily or monthly bar chart, a calendar heatmap, category
  breakdown with monthly budgets, tag breakdown and the latest expenses.
- **Fair comparisons**: a period in progress is compared with the same number of days of the previous
  one, and only when tracking covered that whole period.
- **Insights** worked out on the device: budget warnings, category jumps, weekend spending,
  month-end projection, no-spend days. Plus a year-highlights summary.
- **Paste a bank SMS**: Indian bank and UPI debit alerts are parsed into amount, date, merchant,
  payment method and a category guess. Credits and OTPs are rejected.
- **Monthly repeats** for rent, EMIs and subscriptions, which add themselves each month, including
  months missed while the app was closed.
- **Search and filters** by date range, category, tag (or untagged) and payment method; CSV export.
- **Backup and restore** as JSON (replace or merge), with validation of imported files.
- Installable PWA with an offline service worker, strict CSP, mobile-first layout from 320px up.

## How it's built

Next.js, TypeScript and Tailwind CSS. Money is stored as integer paise and dates as local
`YYYY-MM-DD` strings, so totals never drift and dates never shift across time zones. Charts are
plain HTML/CSS (no chart library). Logic lives in `src/lib` and is covered by Vitest.

```bash
pnpm install
pnpm dev        # http://localhost:3000
pnpm check      # lint + typecheck + tests
pnpm build
```
