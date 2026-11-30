# CSS consolidation audit — 2026-11-29

Baseline main: `4c0777769dfa6764333e32aa8acaa4cc0eb68457`. Read-only audit, no production changes. Scope: 11 local linked stylesheets, 14 inline style blocks, 9 directly linked local scripts. External font styles, unlinked files, runtime generated styles and actual computed cascade are not included in CSS counts.

## Inventory

| Metric | Count |
|---|---:|
| chars | 881862 |
| rules | 5753 |
| important | 10006 |
| repeated | 754 |
| identicalExtra | 27 |
| conflictGroups | 616 |
| Cross-source repeated selector/context groups | 61 |
| Unique selector/context groups across sources | 4369 |
| HTML inline style attributes (text matches) | 57 |

Repeated/conflict groups are summed per source; cross-source count is separate and overlaps, not additive. Lexical scanner approximates CSS syntax; declaration comparisons and line offsets are candidate indicators, not proof of redundancy or actual conflicts. Identical extra rules are not automatically safe to delete. Runtime counts are lexical matches, not confirmed writes or execution counts: {"styleAccess":74,"setProperty":27,"styleAttr":0,"styleElement":0,"cssText":6}. setProperty and cssText may overlap style access.

| Source | Rules | !important | Repeat groups | Differing declaration groups |
|---|---:|---:|---:|---:|
| app.7cb1b71d4eb6.css | 4657 | 6635 | 707 | 584 |
| index.html#onharu-launch-edge-fix | 6 | 13 | 0 | 0 |
| index.html#onharu-capture-sheep-visibility | 4 | 18 | 0 | 0 |
| index.html#onharu-review-session-spacing | 3 | 9 | 0 | 0 |
| index.html#onharu-review-type-hierarchy | 36 | 115 | 0 | 0 |
| index.html#onharu-archive-mood-calendar | 40 | 147 | 0 | 0 |
| index.html#onharu-review-mood-palette-v1 | 6 | 15 | 0 | 0 |
| index.html#onharu-2026-touch-targets | 15 | 42 | 2 | 0 |
| index.html#onharu-capture-pin-grid-fix | 23 | 77 | 0 | 0 |
| index.html#onharu-checkin-archive-tap-polish-2026-11 | 8 | 32 | 0 | 0 |
| index.html#onharu-review-schedule-tags-unified-v1 | 3 | 22 | 0 | 0 |
| index.html#onharu-archive-mood-info-tooltip-v1 | 9 | 58 | 0 | 0 |
| index.html#onharu-review-date-and-archive-hierarchy-v1 | 32 | 141 | 0 | 0 |
| index.html#onharu-archive-semantic-groups | 4 | 0 | 0 | 0 |
| index.html#onharu-onboarding-refinement | 19 | 53 | 0 | 0 |
| review-hierarchy.v1.css | 281 | 951 | 15 | 11 |
| archive-records.v1.css | 75 | 364 | 2 | 1 |
| typography-preview.v1.css | 80 | 329 | 9 | 4 |
| scripture-memory.v1.css | 100 | 5 | 1 | 1 |
| prayer-linked.v1.css | 86 | 36 | 0 | 0 |
| plan-manage-compact.v1.css | 35 | 151 | 0 | 0 |
| checkin-auto-midday.v1.css | 1 | 1 | 0 | 0 |
| morning-prayer-anchor.v1.css | 182 | 720 | 18 | 15 |
| ios-keyboard.v1.css | 8 | 12 | 0 | 0 |
| dark-appearance.v1.css | 40 | 60 | 0 | 0 |

## Priority and execution gates

1. Freeze baseline screenshots and computed-style assertions in isolated browser contexts at 320/360/390/430/768/1024 widths; normal/enlarged, ko/en, light/dark. Keep data and production unchanged. Run existing scripts and record result.
2. Consolidate shared tokens, header, and navigation first. Root and pagehead each have 18 repeated unconditional rules; brand-name has 13. Preserve focused and immersive exceptions.
3. Write: composer #qc-v2 across three files, tag row across main and two inline blocks. Consolidate original rules rather than adding PR #115 as another layer. Preserve note, task, scripture, and emoji behaviors.
4. Review/archive: reconcile review-hierarchy, archive-records and inline styles. Test edit, filters, dates, selected moods, empty states.
5. Plan, Check-in, Focus, Settings: migrate one component at a time; test recurring events, prayer, timer, typography, keyboard, modal states. Keep dynamic measurements where needed.
6. Theme and responsive: eliminate blanket dark inheritance only after identifying dependent colors/borders; keep legitimate media and state overrides. No broad !important removal.
7. Remove only proven obsolete rules. Compare computed styles and screenshots, keyboard/focus, PWA offline/release markers and user-data behavior before merging or deploying. Record residual exceptions and rollback commit.

## Evidence files

- css-audit-main-inline.json, css-audit-main-candidates.json
- css-audit-extensions-a.json, css-audit-extensions-b.json
- css-audit-cross-source.json, css-audit-selector-index-a.json
- css-audit-runtime-a.json, css-audit-runtime-b.json

No browser or actual device tests performed in this audit. No CSS deleted. PR #115 stays separate and should not merge before cascade consolidation and verification.
