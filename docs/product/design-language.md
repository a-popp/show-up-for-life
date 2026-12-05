# Design language

The authoritative reference for what this product looks, feels, and sounds like. All UI work — human or agent — must conform to this document. When it is silent, prefer the more restrained option and propose an amendment rather than improvising.

This document is human-owned. Agents may draft amendments; they never take effect without human review.

## 1. Principles

Each principle exists because of a product requirement. The traceability is deliberate: design decisions that violate them are product-requirement violations, not taste differences.

1. **Calm, not urgent.** The interface never hurries anyone. No countdown-pressure styling, no red badges demanding attention, no animation designed to pull the eye. (design.md Task 7: no dark patterns or time-in-app maximization.)
2. **Warm, not saccharine.** Warmth comes from color, space, and humane copy — never from cheerleading, excessive exclamation marks, or guilt-tinted encouragement. (design.md 1.2: the product supports without pressure.)
3. **Honest, not coercive.** Visual weight reflects actual importance. Primary actions are visually primary because they are the user's stated intent, not because we want the click. Destructive actions are clearly labeled and never disguised, but also never dramatized. (design.md 7.1.)
4. **Supportive, not judicial.** Commitment UI reads as an invitation to follow through on something the user chose, not a contract being enforced. Empty states never imply deficiency. (design.md 7.3: non-judgmental tone; 1.2: no shaming.)
5. **Plain, inclusive language.** Interface copy is written at a plain reading level, avoids jargon, and never assumes ability, family structure, or social context. (design.md 8.2.)
6. **Accessibility is the floor, not the ceiling.** WCAG 2.2 AA conformance is the minimum bar for shipping, embedded in tokens rather than retrofitted. (design.md 8.1.)

## 2. Color

The palette is warm-neutral paper tones with a single terracotta accent. One accent only: restraint is what makes it mean something.

### Tokens

Every token is defined in `src/app/globals.css` as a Tailwind v4 `@theme` color. Use semantic tokens (`bg-canvas`, `text-ink`, `bg-accent-strong`) — never raw hex or default palette utilities (`slate`, `gray`, `blue`, …) in product UI.

| Token | Value | Role |
| --- | --- | --- |
| `canvas` | `#FBF6EF` | Page background — warm paper |
| `surface` | `#FFFDF9` | Card/panel background |
| `surface-muted` | `#F3EBE0` | Inset areas, disabled fills |
| `line` | `#E3D9C8` | Borders and dividers — warm, low-contrast by design; never the sole carrier of meaning |
| `ink` | `#292524` | Primary text |
| `ink-soft` | `#57534E` | Secondary text, hints, metadata |
| `accent` | `#B44A1F` | Links and inline accents — terracotta |
| `accent-strong` | `#9A3F16` | Primary-action fill |
| `accent-hover` | `#82350F` | Primary-action hover/active fill |
| `accent-soft` | `#F7E4D7` | Accent-tinted backgrounds (selected states, quiet emphasis) |
| `success-ink` / `success-bg` | `#276749` / `#E7F2E8` | Confirmations |
| `warning-ink` / `warning-bg` | `#7C4A03` / `#FCF0D4` | Non-urgent notices |
| `error-ink` / `error-bg` | `#9B2C2C` / `#F9E8E4` | Genuine errors only |

### Measured contrast (WCAG 2.2 AA requires ≥ 4.5:1 for text, ≥ 3:1 for large text and non-text UI)

| Pairing | Ratio | Use |
| --- | --- | --- |
| `ink` on `canvas` | 14.11:1 | body text |
| `ink-soft` on `canvas` | 7.10:1 | secondary text |
| `ink-soft` on `surface` | 7.51:1 | secondary text in cards |
| `accent` on `surface` | 5.25:1 | links in cards |
| `accent` on `canvas` | 4.96:1 | links on page background |
| white on `accent-strong` | 6.78:1 | primary button label |
| white on `accent-hover` | 8.52:1 | hover state |
| `success-ink` on `success-bg` | 5.85:1 | confirmation messages |
| `warning-ink` on `warning-bg` | 6.54:1 | notices |
| `error-ink` on `error-bg` | 6.34:1 | error messages |

Ratios were computed with the WCAG relative-luminance formula. If you change any hex value, recompute and update this table in the same commit — a palette change without a contrast table update is incomplete work.

### Color rules

- **Error red is for genuine errors only.** Never for urgency, deadlines, cancellation counts, or anything a user might read as blame. Late or sensitive states use `ink`/`ink-soft` with neutral copy.
- **Color is never the sole carrier of meaning.** States get text or iconography as well. (WCAG 1.4.1.)
- **Focus indication** uses a 2px `accent`-colored outline with 2px offset, everywhere, no exceptions.
- The default Tailwind cool palettes (slate/gray/zinc/blue) are off-limits in product UI. They survive only in legacy markup scheduled for polish.

## 3. Typography

System font stack — no webfont. This is deliberate: zero download cost, zero third-party privacy surface, instant rendering, and native feel on every platform. The personality comes from scale and rhythm, not typeface novelty.

```css
font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto,
  "Helvetica Neue", Arial, sans-serif;
```

### Scale

| Role | Size / weight / line-height | Tailwind |
| --- | --- | --- |
| Page title | 30px / 700 / 1.2 | `text-3xl font-bold tracking-tight` |
| Section heading | 20px / 600 / 1.3 | `text-xl font-semibold` |
| Subsection / card heading | 16px / 600 / 1.4 | `text-base font-semibold` |
| Body | 16px / 400 / 1.5 | `text-base` |
| Secondary / metadata | 14px / 400 / 1.45 | `text-sm text-ink-soft` |
| Small legal / hints | 14px / 400 / 1.45 | `text-sm text-ink-soft` — never smaller than 14px for content |

Rules:

- Body text is never smaller than 16px; secondary text never smaller than 14px.
- Bold is for headings and genuine emphasis only — not for making labels louder.
- Measure: comfortable reading widths use `max-w-2xl` (42rem) or narrower for prose.

## 4. Space, radius, shadow

- **Spacing rhythm**: 4px base scale (Tailwind default). Generous whitespace is a first-class value — when in doubt, add space rather than a divider or a border. Section gaps are typically `space-y-6` to `space-y-8`; card internal padding `p-5` to `p-6`.
- **Radius**: `rounded-lg` (8px) for cards and panels; `rounded-md` (6px) for inputs and buttons; `rounded-full` only for avatars and pills.
- **Shadow**: one soft shadow only — `shadow-sm` equivalent, warm-neutral tinted. Never layered heavy shadows; elevation is whispered, not shouted.
- **Borders**: 1px `line` color. Prefer whitespace over borders; prefer borders over shadows.

## 5. Voice and tone

Copy is written as a considerate friend would speak: plain, warm, unhurried, and non-judgmental. Some examples of the standard:

| Context | Wrong | Right |
| --- | --- | --- |
| Empty state (events) | "You haven't committed to anything yet!" | "Nothing yet — when you say Yes to an event, it shows up here." |
| Error | "Invalid input." | "That code did not match. Check your authenticator app and try again." |
| Commitment warning | "You will lose your spot!" | "There are people waiting for a spot. If you step back from your Yes, it will be offered to them." |
| Cancellation | "Cancellation recorded." | "We've let the host know. Thank you for telling them early." |
| Deadline reminder | "Hurry — 2 hours left!" | "The response deadline for [event] is [time]." |

Rules:

- Never use exclamation marks in system copy. (Warmth is carried by word choice, not punctuation.)
- Never quantify the user's social behavior back at them ("you've cancelled twice") unless a product requirement explicitly demands it — and even then, expect design.md Task 6/7 scrutiny.
- Blame-free errors: say what happened and what to do next, never whose fault it is.

## 6. Motion

- Motion is functional only: state changes that benefit from continuity (hover color, disclosure expansion).
- Durations 100–150ms, ease-out. Nothing bounces, nothing pulses, nothing demands attention.
- `prefers-reduced-motion` reduces everything to near-instant — the global rule in `globals.css` enforces this and must never be weakened.

## 7. Component patterns

Canonical implementations live in `src/components/`. Extend them rather than creating one-off styled elements in pages. If a page needs something the component can't express, extend the component API — that keeps quality compounding in one place.

- **Button** (`src/components/ui/button.tsx`): `primary` = accent-strong fill, white text — the user's primary intent, one per view region. `secondary` = surface with `line` border. `ghost` = borderless, for low-emphasis inline actions. All buttons `min-h-11` (44px touch target, WCAG 2.2 target-size AA).
- **Text field** (`src/components/forms/text-field.tsx`): label above input, always visible — no placeholder-as-label. Hints in `ink-soft` below the label. Required fields marked with `*` plus a legend or contextual copy, never color alone.
- **Form messages** (`src/components/forms/form-message.tsx`): feedback uses the semantic ink/bg pairs, with text that says what happened and what to do next.
- **Cards**: `surface` background, `line` border, `rounded-lg`, `p-5`–`p-6`, optional `shadow-sm`. Card headings are `text-base font-semibold` unless the card is a major section (`text-xl`).
- **Empty states**: one calm sentence in `ink-soft`. Never a metric of absence, never an exhortation. Offer the relevant action as a plain link or quiet button if one exists.
- **Notices/banners** (e.g. unverified-email): `warning` pair, statically displayed, dismissible only if dismissal is remembered. No animation.
- **Navigation** (`src/components/layout/app-shell.tsx`): the wordmark is text, not a logo image. Links are `ink-soft`, active section is `ink` with `accent` underline. Badge counts are small, `ink-soft`, neutral — a number, not an alarm.

## 8. Interaction and states

- Every interactive element has a visible focus state (Section 2) and a hover state.
- Loading states are quiet: disabled control + verb-progress label ("Signing in…"). No spinners larger than text-size, no skeleton shimmer.
- Touch targets are at least 44×44px except where text links in running prose are exempt by WCAG.
- Nothing in the UI auto-plays, auto-refreshes visibly, or moves without user initiation.

## 9. Dark mode

Not currently shipped. Token structure is semantic (`canvas`, `ink`, …) precisely so a dark variant can be added later by redefining tokens rather than rewriting components. Do not hard-code light-mode assumptions (e.g. white text checks, explicit `#fff`) in components.
