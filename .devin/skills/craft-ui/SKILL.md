---
name: craft-ui
description: Build or polish user interface following the design language, with visual verification
---

Build or polish UI with quality compounding in shared components rather than pages.

1. If the work touches product behavior, run `/trace-requirements` first — visual polish of behavior-neutral markup does not require it, but new interactive behavior does.
2. Read `docs/product/design-language.md` fully. It is the standard: tokens, scale, voice, motion, component patterns. If the work needs something the language does not cover, prefer restraint and flag the gap to the user rather than improvising a new pattern.
3. Prefer extending `src/components/` primitives over page-local styling. If a page needs a variation the component cannot express, extend the component API — never copy-paste-tune a one-off.
4. Use semantic tokens only (`bg-canvas`, `text-ink`, `text-ink-soft`, `bg-surface`, `border-line`, `bg-accent-strong`, `text-accent`, feedback pairs). Default cool palettes (slate/gray/zinc/blue/red/green/amber utilities) are off-limits in product UI — the feedback pairs replace them.
5. Copy follows the voice rules: plain, warm, unhurried, no exclamation marks in system copy, blame-free errors, non-shaming empty states.
6. Verify before completion:
   - `npm run lint` and `npm run typecheck` pass.
   - Component tests covering the changed primitives pass; update them if markup intentionally changed.
   - Capture visual evidence: dev server running, then `node scripts/capture-pages.mjs <page>` and read the screenshots yourself. Check both widths. Iterate until the rendering matches the intent — do not present UI work as done based on markup alone.
   - If the change affects shared primitives or contrast, run the accessibility E2E spec (`npm run test:e2e -- accessibility.spec.ts` under CI-like conditions) or explain why it is unaffected.
7. Present before/after evidence when polishing existing pages. Never commit anything in `ui-snapshots/` — it is gitignored ephemeral working material.
