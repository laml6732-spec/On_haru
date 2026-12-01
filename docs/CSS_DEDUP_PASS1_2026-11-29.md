# CSS deduplication pass 1

Baseline main: 49d2467cfd825ff4101c70f769db8d4a39df5918. The isolated rendered baseline at Actions run 46352009382 passed six width jobs; artifacts captured in each job. External requests are blocked; real external font rendering and native-device behavior are not covered.

## Change
- Main CSS only: remove 586 earlier declarations whose same exact selector and property/value text (including importance) recur in a later top-level rule. 176 important declarations removed; 46 emptied rules removed; 639715 → 623725 characters. Leave custom properties, nested media/state conditions and declarations with different values untouched. Preserve comments and order of all retained rules.
- No runtime controller, data model, or dependencies modified. Update HTML/SW release and CSS query string together for a future release.
- Add same-runner before/after comparison across 48 isolated contexts and seven states per context. Compare computed geometry/style samples and screenshot hashes. Treat screenshot differences as review blockers, not necessarily visual defects.
- Baseline and candidate run against a local server using fabricated data only; service workers blocked in browser tests. Offline verification still required before deployment.

## Gates
- Candidate static checks and parity CI must pass; inspect visual artifacts and any differences before merging.
- No operation on main or production. If validation fails, keep the draft separate; revert candidate commit or close PR. Do not apply subsequent consolidation on unverified output.
