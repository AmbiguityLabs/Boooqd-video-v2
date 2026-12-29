# Design Spec — boooqd

## Owner decisions (override below)

- **Background**: Pure OLED `#000000`.
- **Accent**: Ember `#FF8A4C` with accent ink `#160B05`, soft `--accent-soft` (`rgba(255, 138, 76, 0.12)`), border `--accent-border` (`rgba(255, 138, 76, 0.45)`).
- **Typography**: `Inter` + `Hind Siliguri` (`line-height: 1.6` for Bangla), `JetBrains Mono` for numbers/prices/durations/codes (`tabular-nums`).
- **Type scale**: `12, 14, 16, 20, 28, 40` px. Weights: `400, 500, 600`.
- **Space scale**: `4, 8, 12, 16, 24, 32` px.
- **Radius**: Control `10px`, Panel/Card `16px`, Chip `9999px` (`full`).
- **Control heights**: `40px` mouse, `44px` touch (`pointer: coarse`), primary button `52px`.
- **Motion**: `120ms` hover, `200ms` expand, `320ms` frame reshape. Respect `prefers-reduced-motion`.
- **Glass**: ONLY on mobile bottom dock (`rgba(10, 10, 12, 0.82)` + `backdrop-filter: blur(24px)` + bottom scrim). No SVG displacement filters, caustics, or glints.
- **Navigation**: Desktop uses top bar (`min-width: 768px` and `min-height: 600px`); Mobile uses bottom dock with drag pill. Short landscape (`max-height: 599px`) uses compact `48px` header and `45dvh` frame cap.
- **Modals / Dialogs**: Full-screen `StudioDialog` with `useFocusTrap`. Mobile shows `Back` (left); desktop shows `X` (right) — never both.
- **Button states**:
  - Primary: solid ember (`--accent` / `--accent-ink`), **at most 1 per screen**.
  - Selected: `--accent-soft` bg + `--accent-border` + `--ink`.
  - Secondary: `--surface-elevated` + `--line`.
  - Disabled: `--surface-elevated` bg + `--muted` text + `--line` border (NO opacity dimming).
- **Video Studio**: Single centered column (`max-w-[760px]`), flex-fit aspect frame (`container-type: size`) + inline value bar opening wrap grid directly above the bar (no modal). Replaces any left rail.
- **Image Studio**: Flex-fit aspect frame centered above floating composer (`16px` gap). Single extra setting renders inline in the value bar; `2+` extra settings open full-screen `Settings`. No count control (`n=1` forced until backend returns all image assets).
- **Model pickers & search**: Shared `ModelList` component (centered `max-w-[760px]`, `md:grid-cols-2`), no vendor/provider names, no arrow icons.
- **Honesty**: No control without a backend endpoint. No fake data, discounts, sample results, provider names, wholesale cost, or raw upstream errors.

## Tokens

| Token | Value | Purpose |
| --- | --- | --- |
| `--bg` | `#000000` | App canvas |
| `--surface` | `#0E0E10` | Panels and cards |
| `--surface-elevated` | `#161619` | Inputs, secondary buttons, popovers |
| `--surface-subtle` | `#121214` | Chips, segmented track, skeletons |
| `--surface-hover` | `#1E1E23` | Hover surface |
| `--ink` | `#F4F4F5` | Primary text |
| `--ink-secondary` | `#D4D4D8` | Secondary copy |
| `--muted` | `#A1A1AA` | Labels, metadata, disabled text |
| `--text-muted` | `#8E8E96` | Placeholders, low-emphasis hints |
| `--line` | `rgba(255,255,255,0.08)` | Default border |
| `--line-subtle` | `rgba(255,255,255,0.05)` | Hairline divider |
| `--line-strong` | `rgba(255,255,255,0.16)` | Hover/dock/popover border |
| `--accent` | `#FF8A4C` | Ember primary action |
| `--accent-ink` | `#160B05` | Text on ember primary |
| `--accent-soft` | `rgba(255,138,76,0.12)` | Selected fill |
| `--accent-border` | `rgba(255,138,76,0.45)` | Selected/focus border |
| `--ok` | `#4ADE80` | Success status |
| `--danger` | `#F87171` | Error / destructive |
| `--warn` | `#FBBF24` | Warning / active notice |
| `--dock-bg` | `rgba(10,10,12,0.82)` | Mobile dock glass fill |
| `--radius-control` | `10px` | Buttons, inputs |
| `--radius-panel` | `16px` | Panels, cards |
| `--radius-chip` | `9999px` | Chips, dock |

## Screen Summary

- **Home**: Headline `Make video and images from a prompt`, subline `Pay per generation, in taka.`, optional live `/showcase` frame only (fixed container height when toggling `Video | Image`), unified composer (`Video | Image` + `Create`), live showcase gallery below.
- **Video Studio**: Model button, flex-fit frame (`Your video appears here`), prompt + `Add frame` (`Start`/`End` when supported), inline value bar (`duration`, `ratio`, `resolution`, `Sound`), primary `Generate · ৳X`, takes strip.
- **Image Studio**: Model button, flex-fit frame (`Your image appears here`), floating composer (`rows={2}` auto-grow, `Describe your image…`), inline value bar (single extra field inline, `2+` in full-screen `Settings`), `n=1` forced, primary `Generate · ৳X`, takes strip.
- **Library**: Filters `All | Video | Image`, `In progress` section above date groups, cached video poster frames in IndexedDB (no grid video auto-download), catalog model names (no raw `-preview` IDs), detail shows status and cost once each.
- **Wallet**: 4-step stepper (`Amount, Order, Send, Verify`; receipt excluded from step count), mobile shows `Step X of 4: <Name>`, signed-out shows informational presets + single `Sign in to add money`, `Add ৳500`, direct verify primary + hosted checkout text button.
- **Auth**: Single centered `max-w-[400px]` column, top-aligned (`gap-6`), Google -> email + password -> `Sign in`, text links `Create account` / `Email me a link`. No static promo images.
- **Settings**: `Mobile dock` section hidden on desktop (`md:hidden`); split into `In dock` (exact dock order) and `Not in dock`; neutral `Add`/`Remove`.
- **Search**: Full-screen `ModelList` with `ArrowUp`/`ArrowDown`/`Enter`, catalog error vs empty states, no vendor names.
