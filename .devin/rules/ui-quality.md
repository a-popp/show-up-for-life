---
description: UI quality and design-language constraints for interface work
trigger: model_decision
---

For any user-interface work (pages, components, styling, copy): consult `docs/product/design-language.md` first and use `/craft-ui` for building or polishing UI. Use semantic design tokens (`bg-canvas`, `text-ink`, `accent`, …) — never ad-hoc hex values or default cool palettes (slate/gray/zinc/blue) in product UI. Extend shared components in `src/components/` rather than one-off styling in pages. Never use color, animation, countdowns, badges, or copy to create urgency, pressure, guilt, or fear of missing out. Every text/background pairing must meet WCAG 2.2 AA contrast. For read-only UI assessment use `/audit-ui`.
