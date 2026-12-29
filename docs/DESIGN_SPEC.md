## Owner decisions (override below)

- Background `#000000`, accent ember
- Font Inter + Hind Siliguri, সংখ্যায় JetBrains Mono
- Glass শুধু bottom dock-এ
- Desktop-এ top bar, mobile-এ dock
- Modal full-screen, focus trap-সহ
- Image Studio-তে floating composer
- Video Studio-তে left rail-এর বদলে এক column One Frame layout (composer max-width `760px`)

---

# AI Studio UI — Agent Instruction

## 1. Role, goal, hard rules

You are a senior product designer and frontend engineer. Build the web app for boooqd.com, a prepaid AI video and image studio, on Cloudflare Pages. The bar: flagship quality, minimal, never complex. One screen has one job and one primary action.

1. Backend first. No button, tab or field without a working endpoint. No “Coming soon”.
2. Call only same-origin `/api/v1/*`. No secret, admin key or provider key in browser code.
3. Never show provider names, wholesale cost or raw upstream errors.
4. Follow the reference’s layout and flow patterns closely (about 95%). Do not copy Higgsfield’s name, logo, colour identity, text, icons or media.
5. No fake discounts, countdowns, reviews, user counts or sample results presented as the user’s.
6. Judge every element in this order: does the backend support it, does it fit the owner’s taste (flagship, minimal), does it help the user. A “no” on the first or third removes it.
7. Talk to the owner in Bangla, technical terms in English. Say “unverified” when you have not tested something.

## 2. Design system: “Quiet Obsidian”

The user’s media is the only colourful thing on screen. The interface stays quiet. Define these as CSS tokens; dark theme only in version 1.

| Token | Value | Use |
| --- | --- | --- |
| bg | #0A0A0B | page |
| surface | #121214 | panels, cards |
| raised | #1A1A1E | inputs, popovers |
| border | white 8% (hover 16%) | 1px lines |
| text / muted | #F4F4F5 / #A1A1AA | content / labels |
| accent (ember) | #FF8A4C, text on it #160B05 | primary button, focus, progress |
| success / danger | #4ADE80 / #F87171 | status, always with icon and word |

- **Type:** Geist or Inter, with Noto Sans Bengali fallback. Sizes 12, 14, 16, 20, 28, 48. Weights 400, 500, 600. Tabular numbers for money and credits.
- **Space and shape:** 4px grid; control height 40px (44px on touch); radius 10px controls, 16px panels, full for chips.
- **Depth:** borders and surface steps. Shadows only on popovers and modals. No glassmorphism, neon glow or gradient text.
- **Icons:** Lucide, 1.5px stroke, 18px.
- **Motion:** 120ms hover, 200ms popover, 320ms panel; ease-out; transform and opacity only; honour reduced motion.
- **Signature 1:** the cost sits inside the primary button, for example “Generate · 80 credits”.
- **Signature 2:** the empty result frame reshapes to the chosen aspect ratio, and the finished media appears in that same frame.

## 3. Reference map and screens

Reference: [SaaSUI Higgsfield, 23 screens](https://www.saasui.design/application/higgsfield). Saved copies are reported to be in `/references/higgsfield/`; open `manifest.json`, match files to the numbers below, and look at each image before building its screen. Keep these files out of the production build.

| Ref | Screen | Decision |
| --- | --- | --- |
| 01, 12 | Create video, model presets | Build |
| 10, 11 | Create image, model picker | Build |
| 02, 03 | Explore home, landing | Build, simplified |
| 05 | Sign-up modal | Build: Google and email |
| 17 | Assets | Build as History |
| 20 | Account settings | Build as Wallet and Account |
| 04, 21, 22 | Pricing and plans | Card layout only, for credit packs |
| 06, 07, 08 | Onboarding | Skip |
| 09, 23 | Promo and upgrade modals | Skip |
| 13–16 | Effects, Layers, Influencer, Canvas | Skip |
| 18, 19 | Community, public profile | Skip |

**Top bar (56px):** logo, Explore, Video, Image, History; right side: credit balance chip and avatar. On mobile: bottom tabs Explore, Video, Image, History, Wallet.

- **Landing (signed out):** one headline, one “Start creating” button, real `/showcase` media, model families, credit packs, footer. Nothing else.
- **Explore (signed in):** two large cards (Video, Image), then the showcase grid. “Use this prompt” only if the response contains the prompt.
- **Video studio:** left composer 360px, right canvas. Order: model, reference uploads, prompt, settings chips (duration, ratio, resolution, audio), advanced (collapsed), sticky Generate. Recent results in a strip under the canvas.
- **Image studio:** centred canvas and grid; floating bottom composer, max 760px: prompt, model, ratio, quality, count, Generate. Show only the controls the model’s schema has.
- **Model picker:** search, family filter, capability chips, enabled models only. Desktop popover, mobile bottom sheet.
- **History:** Video and Image tabs, grid, detail drawer with prompt, settings, date, download, “Use again”.
- **Wallet:** balance, credit packs and custom amount, orders, ledger.
- **Later (phase 1.5):** Audio. **Out:** Text chat, API keys.

## 4. Interaction and states

**Generate flow**

1. Signed-out users can type and choose settings. Generate opens sign-in and keeps their draft.
2. Every setting change requests a new estimate (debounced 400ms; ignore stale replies). The button shows a small spinner until the cost is current.
3. Not enough credits: the button becomes “Add credits” and opens a top-up sheet without losing the draft.
4. On click, lock the button until the server accepts the job. Use the backend’s idempotency field so a retry never charges twice.
5. Show queued, then running with elapsed time, then done. No invented percentage.
6. Poll with backoff (3s up to 15s), pause in hidden tabs, resume jobs after reload.
7. Failure: a plain reason, the refunded credits only if the server confirms them, and “Try again”.

**Changing model:** keep the prompt and compatible values; reset the rest and name what was reset.

**Uploads:** drag, paste or tap; check type and size from the schema; thumbnail, progress, remove.

**Every data view** has four designed states: loading (skeleton in final shape), empty (one line and one action), error (reason and retry), success.

**Keyboard and access:** Ctrl/Cmd+Enter generates, Esc closes, `/` focuses the prompt. Visible focus ring, labels on icon buttons, focus trapped in modals, WCAG AA contrast.

**Responsive:** design at 360, 768 and 1440px. On mobile the canvas is on top, the composer is a bottom sheet and Generate stays above the keyboard. No horizontal scroll.

**Media:** lazy-load; videos autoplay muted only when visible; sound only on tap.

## 5. Backend, process, acceptance

Endpoints below come from an earlier agent report and are unverified here. All paths start with `/api/v1`. Read the code and live responses first; report any mismatch.

| Area | Endpoints |
| --- | --- |
| Catalog | `/models`, `/catalog/all`, `/showcase` |
| Video | `/jobs/estimate`, `/jobs`, `/jobs/:id`, cancel, `/uploads`, `/videos/:id` |
| Image | `/generations/estimate`, `/generations`, `/assets/:id` |
| Money | `/wallet`, `/ledger`, `/orders`, `/topup` |

- Generate controls from each model’s `input_schema`. Do not hardcode models, prices or the credit-to-taka rate.
- Check how `/videos/:id` and `/assets/:id` authenticate. A `<video src>` cannot send a Bearer header. If auth is required, propose short-lived signed URLs before building the player.
- Confirm which video models are enabled live; multi-model flags were reported off.

**Before public launch (backend):** block client read access on `jobs`; set `CREDITS_PER_USD`; run the multi-model cutover and a smoke test; set `INPUT_SIGNING_SECRET` and `REQUIRE_WEBHOOK_TIMESTAMP=true`. Do not change these without the owner’s approval.

**Build order, with a screenshot review after each step:**

1. Audit the API and list supported fields.
2. Tokens, components, app shell.
3. Video studio.
4. Image studio.
5. Auth, History, Wallet.
6. Landing and Explore.

**A screen is done when**

- [ ] Every control calls a real endpoint
- [ ] All four states and 360px layout are checked
- [ ] No provider name, wholesale data or secret appears in the UI or bundle
- [ ] Screenshot compared with its reference
- [ ] Lighthouse accessibility 95 or higher
- [ ] Owner has approved it

Ask the owner only when a choice changes money, data, security or scope. Otherwise decide, and list the decision in your report.
