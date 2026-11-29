# On_HARU layout system — alignment pass 1

Status: Write-only implementation on isolated branch; rendered QA pending.
The existing DESIGN.md was not found at the repository root. This supplement does not replace the original design authority.

## Rules
- Outer rail: use the existing page container; sibling sections should share its edges. Target 16px screen gutters for future validated passes; do not change the shell globally before measuring.
- Inner rail: 16px horizontal card/content padding; 12px below 360px to preserve editing space.
- Section rhythm: 20px; 16px below 360px. Related row controls: 8px.
- Free-standing section heading aligns to outer rail; its note content aligns to inner rail. Icons and subordinate text may have intentional indentation.
- Keep the established palette, type, card surfaces, navigation, emoji ordering, input font sizes, and user data. Do not introduce new dependencies.
- Use common tokens from public/legacy/layout-system.v1.css when adopting the rails on Check-in, Plan, Focus, Review and Settings. Avoid global selector overrides and changes to the existing responsive grid.
- Aim for 44px touch targets where possible; 8 columns cannot fit 44px targets on narrow phones without changing the grid. Preserve current behavior until a dedicated responsive test.

## Acceptance gates before merge/deployment
1. Isolated browser profiles at 320/360/390/430/768/1024px; English/Korean, light/dark, normal and enlarged text.
2. Measure anchor, composer, scripture, tasks and recent notes outer edges; matching rails within 1 CSS px where applicable. Card content rails match within 1px, excluding intentional icon/label indentation. Compare before/after screenshots.
3. Verify no horizontal overflow, clipped labels or overlapping controls; collapsed/expanded tags and schedule menu, typing with mobile keyboard, note saving, tasks, recent notes and scripture entry.
4. Check focus rings, touch targets, keyboard navigation, scroll, PWA cache version consistency and offline shell.
5. Run existing static and smoke tests. No production merge unless rendered and functional checks pass.
6. After Write passes, apply tokens to other tabs one at a time, preserving deliberate layouts and visual hierarchy.

Rollback: close/discard this branch before merge; production and browser-local storage remain unchanged.
