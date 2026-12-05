---
name: audit-ui
description: Read-only visual and accessibility audit of pages against the design language, using real screenshots
---

Perform a read-only UI audit. Never edit files, never commit screenshots, never fix findings in this workflow — the output is a tiered report the user reviews.

1. Establish scope with the user: specific pages, the whole app, or a comparison against a previous audit.
2. Read `docs/product/design-language.md` — it is the standard. General design fashion is not evidence; the document is.
3. Capture evidence: ensure a dev server is running (`npm run dev`), then run `npm run snapshots` (optionally `node scripts/capture-pages.mjs <name>` for one page). Snapshots land in `ui-snapshots/` — gitignored ephemeral artifacts; never commit them. If captures fail for authenticated pages, say so rather than auditing markup alone.
4. Read the screenshots directly — judge what is rendered: spacing, alignment, hierarchy, warmth, calm. Compare desktop and mobile widths. Supplement with markup reading (`src/app/**/page.tsx`, `src/components/**`) for token-discipline and structure issues. You may delegate screenshot review to the `design-reviewer` subagent for a second pass.
5. Check against the design language sections in order: principles (pressure/shaming/urgency — highest severity), color discipline, typography, spacing/radius/shadow, voice and tone in copy, motion, component conformance, interaction states. Also check WCAG 2.2 AA mechanicals: contrast, focus visibility, target size.
6. Report findings tiered:
   - **Violations** — breach the design language, product ethics, or WCAG. Cite file/line or screenshot name.
   - **Inconsistencies** — deviations from established patterns across pages.
   - **Opportunities** — craft improvements within the language.
   Order by user impact, not by file. Propose the smallest fix for each finding, but do not implement.

Hygiene note: if CI screenshot artifacts are ever added to the workflow, they must set explicit short `retention-days` — test images must never accumulate in remote storage.
