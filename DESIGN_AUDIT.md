> **OUTDATED** — This audit references deleted files (e.g. `StudioView.tsx`) and earlier commits. Do not treat as current source of truth.

# Design Audit Report — boooqd

> **Scope:** Task 1 (শুধু read-only audit report; কোনো source code বদলানো, delete বা install করা হয়নি)।  
> **Note:** Live browser render (360 / 768 / 1440px visual layout, Lighthouse, live `/api/v1/*` responses, animations runtime FPS) এই audit-এ চালানো হয়নি — সেগুলো স্পষ্টভাবে `unverified` হিসেবে চিহ্নিত।

---

## 1. Summary

1. বর্তমান কোড ও **Quiet Obsidian spec** (`public/assets/aistudio/AI_Studio_UI___Agent_Instruction_f6e133ff.md`)-এর মধ্যে **মৌলিক design token conflict** আছে: spec-এ `#0A0A0B` + ember `#FF8A4C` + flat border, আর code-এ pure OLED `#000000` + white `#FFFFFF` + liquid glass SVG refraction। (এর বেশ কিছু অংশ আগে owner-এর chat instruction থেকে এসেছে — তাই সিদ্ধান্ত ছাড়া বদলানো যাবে না।)
2. **Color sprawl ও contrast ঝুঁকি:** `27` unique hex, `125` unique `rgba()`/`rgb()` (`155` বার), `41` unique `white/*` (`165` বার), `17` unique `black/*` (`36` বার), `4` unique `zinc-*` (`43` বার), এবং `6`টি rogue palette class (`slate`, `sky`, `amber`) আছে। `--text-muted` (`#636366`) `3.51:1`, `text-zinc-500` (`#71717A`) `4.35:1`, ও `text-white/35` `3.00:1` — সবই **WCAG AA normal text (4.5:1) fail** করে।
3. **Typography & shape drift:** Spec-এর `6`টি size-এর জায়গায় `25` unique `text-[..px]` (`233` বার) এবং `400/500/600`-এর জায়গায় `font-bold` (`17` বার) ও `Cormorant Garamond` serif font ব্যবহৃত হয়েছে। Radius-এ `11`টি আলাদা pattern আছে; `.studio-chip` `full`-এর বদলে `10px`।
4. **Dead CSS:** `src/index.css`-এ `73`টি class selector-এর মধ্যে **`11`টি অব্যবহৃত** (পুরোনো pop-up modal রূপান্তরের অবশিষ্ট), এবং `29`টি `@keyframes`-এর মধ্যে **`4`টি সরাসরি dead** (`dialog-in`, `backdrop-in`, `dialog-iris`, `dialog-drawer`)।
5. **UX/Spec gaps:** Studio-তে `Cost` primary button-এর **বাইরে** আছে, `Ctrl/Cmd+Enter` ও `/` shortcut নেই, insufficient balance-এ button `"Add credits"` হয় না, Image Studio-তে floating composer ও `count`/`output_format` control নেই, upload-এ drag/paste নেই, আর `StudioDialog` ও `AuthSheet`-এ **focus trap নেই**।
6. **Touch target & media risk:** `20`-এর বেশি interactive control `44px`-এর নিচে (যেমন reference remove `h-5 w-5` = `20px`, hero dot `h-1.5`, auth bar `h-[3px]`, search clear `h-8 w-8`, `h-9`/`h-10` buttons)। `src/assets/images/`-এর ৬টি static JPEG মিলে **~4.8 MB** (প্রতিটি `657–973 KB`)।
7. **`public/` safety (verified):** `vite.config.ts:7`-এ `publicDir: false` এবং `dist/client/`-এ `AI_Studio_UI___Agent_Instruction_f6e133ff.md` **কপি হয়নি** — তাই বর্তমান Vite build-এ এটি public নয়। তবে ফাইলটি `public/` folder-এ রাখা ভবিষ্যৎ config change-এর জন্য ঝুঁকিপূর্ণ।
8. **Hardcoded / static data:** `src/lib/storage.ts:27` ও `src/lib/schema.ts:19`-এ `'kling-v4.5-preview'` hardcoded, `src/lib/schema.ts:54–62`-এ provider/vendor name mapping আছে (`Google`, `Kling`, `MiniMax`), এবং `src/lib/navConfig.ts:85`-এ `"theme"` কথাটি stale রয়ে গেছে।
9. **`git status`:** এই workspace-এ `.git` directory নেই (`fatal: not a git repository`), তাই `git status` যাচাই করা যায়নি (`unverified`)।
10. **মোট findings:** `P0`: **6**, `P1`: **14**, `P2`: **9** — নিচে প্রমাণসহ বিস্তারিত দেওয়া হলো।

---

## 2. Spec বনাম Code Table

| বিষয় | Spec (`AI_Studio_UI___Agent_Instruction_f6e133ff.md`) | Code (বর্তমান value) | `file:line` | মিল/অমিল |
| :--- | :--- | :--- | :--- | :--- |
| Background | `#0A0A0B` (`bg`) | `#000000` (`--bg`) | `src/index.css:11` | **অমিল** (owner পূর্বে pure OLED `#000000` চেয়েছিলেন) |
| Surface | `#121214` (`surface`), `#1A1A1E` (`raised`) | `#070708` (`--surface`), `#0C0C0E` (`--surface-elevated`), `#111113` (`--surface-subtle`), `#19191D` (`--surface-hover`) | `src/index.css:12-15` | **অমিল** (২ স্তরের জায়গায় ৪ স্তর) |
| Border | `white 8%` (hover `16%`) | `--line: #1C1C1F`, `--line-subtle: #141417`, `--line-strong: #2C2C31` + `rgba(255,255,255,0.09/0.11/0.22)` ও `border-white/[0.08/0.12/0.14/0.16]` | `src/index.css:20-22,107,151,160`; `src/views/HomeView.tsx:408` | **অমিল** (মিশ্র token ও hardcoded opacity) |
| Text / Muted | `#F4F4F5` / `#A1A1AA` | `--ink: #FFFFFF`, `--ink-secondary: #D4D4D8`, `--muted: #8E8E93`, `--text-muted: #636366` + `zinc-200/300/400/500`, `text-white/35..95`, `text-slate-200/42..54` | `src/index.css:16-19`; `src/views/WalletView.tsx:638`; `src/components/ShellChrome.tsx:716-717` | **অমিল** (`#636366`, `zinc-500`, `white/35` AA fail) |
| Accent | Ember `#FF8A4C`, text `#160B05` | Monochrome `#FFFFFF`, text `#000000` (button gradient `#FFFFFF -> #ECEEF2`, text `#050507`) | `src/index.css:24-27,128-129` | **অমিল** (owner decision দরকার) |
| Status color | Success `#4ADE80`, Danger `#F87171` (always with icon + word) | `--ok: #30D158`, `--warn: #FFD60A`, `--danger: #FF453A` | `src/index.css:29-34` | **অমিল** (hex আলাদা + `--warn` extra) |
| Font family | `Geist` বা `Inter`, fallback `Noto Sans Bengali` | `Plus Jakarta Sans`, `Hind Siliguri`, `JetBrains Mono`, **`Cormorant Garamond`** | `index.html:20`; `src/index.css:7-8,699-701` | **অমিল** |
| Type size | `12, 14, 16, 20, 28, 48` (৬টি) | `25` unique `text-[..px]` (`10.5px` থেকে `54px`, `1.16em` সহ) | `src/views/HomeView.tsx:302,304`; `src/components/AuthSheet.tsx:244,300`; `src/components/SettingsDialog.tsx:210` | **অমিল** |
| Font weight | `400, 500, 600` | `font-medium` (55×), `font-semibold` (40×), **`font-bold` (17×)**; Google Font-এ `700` loaded | `index.html:20`; `src/views/HomeView.tsx:302,444`; `src/views/WalletView.tsx:343,642` | **অমিল** |
| Spacing / Grid | `4px` grid | `p-1.5`, `p-2.5`, `p-3.5`, `py-1.5`, `gap-2.5`, `gap-3.5`, `px-3.5` এর মতো `2px`/`6px` মান ব্যাপকভাবে ব্যবহৃত | `src/components/ShellChrome.tsx:653,795`; `src/views/LibraryView.tsx:277,472` | **আংশিক অমিল** |
| Control height | `40px` (`44px` on touch) | Mixed: `h-5` (20px), `h-8` (32px), `h-9` (36px), `h-10` (40px), `h-11` (44px), `h-12` (48px), `h-14` (56px); `.studio-seg-btn` `36px`, `.studio-chip` `40px` | `src/index.css:339,354`; `src/views/StudioView.tsx:597,896,986`; `src/App.tsx:319,326` | **অমিল** |
| Radius | `10px` controls, `16px` panels, `full` chips | `--radius-control: 11px`, `--radius-card: 14px`, `--radius-panel: 16px`, `--radius-dialog: 24px`; `.studio-chip` **`10px`**, `.studio-seg-btn` `9px`, `rounded-[8/10/11/12/14/16/18/20px]`, `rounded-lg/xl/full` | `src/index.css:36-39,342,357`; `src/views/HomeView.tsx:317,326`; `src/components/SettingsDialog.tsx:183,225` | **অমিল** (chips `full` নয়) |
| Shadow / Depth | Borders + surface steps; shadow শুধু popover/modal-এ | Inset/drop shadows `studio-input`, `studio-btn-primary`, `studio-btn-secondary`, `studio-dialog-close`, `studio-modal-badge`, `liquid-dock-shell`, `liquid-active-drop`, `obsidian-crypto-card` সবখানে | `src/index.css:109,121,131,154,271,302,393,497,527,1094` | **অমিল** |
| Glass effect / Gradient | "No glassmorphism, neon glow or gradient text" | SVG displacement `backdrop-filter: url(#liquid-glass-refract)` + `blur(...)` dock, pill, header, menu, dialog header-এ; `bg-sky-300/20 blur-2xl` ও `bg-amber-100/15 blur-2xl` ambient glow `SettingsDialog`-এ; button/input/border gradients | `src/index.css:106,128,177,190,421,512,626`; `src/components/SettingsDialog.tsx:186,190,194`; `src/components/ShellChrome.tsx:146,788` | **অমিল** (owner পূর্বে liquid glass চেয়েছিলেন) |
| Icon size ও stroke | Lucide, `1.5px` stroke, `18px` | Sizes: `h-3`..`h-6`, `h-[18px]`, `h-[19px]`, `h-[20px]`. Strokes: `1.75` (4×), `1.85` (5×), `1.9` (8×), `2` (4×), `2.2` (SVG), `2.25` (Settings), `2.3` (dock active), `2.5` (1× Check) — **`1.5` কোথাও নেই** | `src/App.tsx:306,366`; `src/components/ShellChrome.tsx:186,724`; `src/views/HomeView.tsx:604,679`; `src/views/StudioView.tsx:1024` | **অমিল** |
| Motion duration | `120ms` hover, `200ms` popover, `320ms` panel; `ease-out`; `transform`+`opacity` only | Transitions `120–620ms`; keyframes `170ms` popover, `240–300ms` modal/screen, `420–1050ms` hero/calligraphy/glyph, `6s` progress bar, `34s` infinite marquee, `1.8s` shimmer; `clip-path`/`stroke-dashoffset` ও `box-shadow` transition ব্যবহৃত | `src/index.css:110,134,505,540,676-692,744-1052,1075,1117` | **অমিল** |
| Signature 1 (Cost inside button) | Button-এর ভেতরে cost: `"Generate · 80 credits"` | Separate row `"Estimated cost"` \| `priceLabel` উপরে, button text শুধু `"Generate video"` / `"Generate image"` | `src/views/StudioView.tsx:886-902` | **অমিল** |
| Signature 2 (Aspect frame) | Empty result frame selected aspect ratio-তে reshape হয় | ✅ Implemented: `style={{ aspectRatio: aspectCss }}` | `src/views/StudioView.tsx:909-912` | **মিল** |
| Top bar & mobile nav | Top bar `56px`: logo, Explore, Video, Image, History, balance chip, avatar। Mobile bottom: Explore, Video, Image, History, Wallet | Top bar `56px`/`64px` (`h-14 md:h-16`): শুধু logo, balance/`Sign in`, hamburger menu। Floating liquid bottom dock সব viewport-এ (`home, image, video, library` default) | `src/components/ShellChrome.tsx:148-187,648-653`; `src/lib/navConfig.ts:106` | **অমিল** |
| Keyboard & access | `Ctrl/Cmd+Enter` generate, `Esc` close, `/` focus prompt, focus trap, WCAG AA | শুধু `Escape` (AuthSheet, StudioDialog, Header menu); **`Ctrl/Cmd+Enter` ও `/` নেই**; **focus trap নেই** | `src/components/AuthSheet.tsx:94`; `src/components/ShellChrome.tsx:125,769` | **অমিল** |
| Image Studio layout | Centered canvas + floating bottom composer (`max 760px`) with count control | Video Studio-র মতোই 2-column left rail layout; `countKey` ও `outputFormatKey` render হয়নি | `src/views/StudioView.tsx:537,541,907`; `src/lib/schema.ts:122,126` | **অমিল** |
| Full-screen modals vs popovers | Model picker desktop popover/mobile bottom sheet; History drawer; Sign-up modal | সব modal/picker/detail এখন **full-screen `100vw × 100dvh` dedicated view** (`StudioDialog`, `AuthSheet`, `SettingsDialog`, `Search`) | `src/components/ShellChrome.tsx:783-854`; `src/components/AuthSheet.tsx:167`; `src/App.tsx:302` | **অমিল** (owner-এর শেষ instruction অনুযায়ী full-screen করা) |

### Reference Screenshot তুলনা (১–২৩টি দেখা হয়েছে)
- **Ref 01 & 12 (Video Studio):** Left rail `~360px` + right stage + model/preset strip + **cost inside Generate button**। বর্তমান কোডে `Generate` button-এর ভেতরে cost নেই ও preset strip নেই।
- **Ref 10 & 11 (Image Studio + Picker):** Centered canvas + floating bottom composer (`count 1/4` ও cost-সহ Generate) এবং anchored model picker popover। বর্তমান কোডে এটি 2-column rail + full-screen picker।
- **Ref 05 (Sign-up):** Split modal (বাঁয়ে media preview, ডানে Google/Apple/Microsoft + email)। বর্তমান `AuthSheet` full-screen split (Google + email/password) — layout pattern কাছাকাছি, তবে full-screen।
- **Ref 17 (Assets / Library):** বামে filter sidebar + বড় empty state। বর্তমান `LibraryView` top segmented tabs + full-screen detail view।
- **Ref 20–22 (Account / Pricing):** Sidebar + Credits card + Usage history; pricing cards। বর্তমান `WalletView` BDT top-up flow + ledger/orders, কোনো fake discount/countdown নেই (spec §1.5 মেনে চলে)।
- **Ref 02 & 03 (Explore / Landing):** Higgsfield-এর yellow promo banner, countdown, huge nav ইত্যাদি spec অনুযায়ী **সঠিকভাবে বাদ দেওয়া হয়েছে**।
- **Skipped refs (06–09, 13–16, 18–19, 23):** Onboarding, promo modals, effects, layers, influencer, canvas, community, profile — spec অনুযায়ী build করা হয়নি (মিল)।

---

## 3. Inventory

> স্ক্যানকৃত scope: `src/`-এর সব `.ts`, `.tsx`, `.css` ফাইল (`21`টি) + `index.html` (`22`টি ফাইল মোট)।

### 3.1 Colors

#### Hex (`27` unique, `47` total)
| Value | Count | Files | Sample |
| :--- | ---: | :--- | :--- |
| `#FFFFFF` | 9 | `index.css` | `src/index.css:16` |
| `#000000` | 6 | `index.css`, `index.html` | `src/index.css:11`, `index.html:16` |
| `#fff` | 6 | `index.css` | `src/index.css:214` |
| `#040406` | 3 | `SettingsDialog.tsx`, `HomeView.tsx`, `LibraryView.tsx` | `src/views/HomeView.tsx:696` |
| `#050507` | 1 | `index.css` | `src/index.css:129` |
| `#06070a` | 1 | `AuthSheet.tsx` | `src/components/AuthSheet.tsx:184` |
| `#070708` | 1 | `index.css` | `src/index.css:12` |
| `#0C0C0E` | 1 | `index.css` | `src/index.css:13` |
| `#101622` | 1 | `AuthSheet.tsx` | `src/components/AuthSheet.tsx:184` |
| `#111113` | 1 | `index.css` | `src/index.css:14` |
| `#141417` | 1 | `index.css` | `src/index.css:21` |
| `#19191D` | 1 | `index.css` | `src/index.css:15` |
| `#1C1C1F` | 1 | `index.css` | `src/index.css:20` |
| `#2C2C31` | 1 | `index.css` | `src/index.css:22` |
| `#30D158` | 1 | `index.css` | `src/index.css:29` |
| `#34A853` | 1 | `AuthSheet.tsx` (Google mark) | `src/components/AuthSheet.tsx:34` |
| `#4285F4` | 1 | `AuthSheet.tsx` (Google mark) | `src/components/AuthSheet.tsx:30` |
| `#636366` | 1 | `index.css` | `src/index.css:19` |
| `#8E8E93` | 1 | `index.css` | `src/index.css:18` |
| `#D4D4D8` | 1 | `index.css` | `src/index.css:17` |
| `#EA4335` | 1 | `AuthSheet.tsx` (Google mark) | `src/components/AuthSheet.tsx:42` |
| `#ECEEF2` | 1 | `index.css` | `src/index.css:128` |
| `#FBBC05` | 1 | `AuthSheet.tsx` (Google mark) | `src/components/AuthSheet.tsx:38` |
| `#FF453A` | 1 | `index.css` | `src/index.css:33` |
| `#FFD60A` | 1 | `index.css` | `src/index.css:31` |
| `#cfe3ff` | 1 | `AuthSheet.tsx` (tab underline gradient) | `src/components/AuthSheet.tsx:392` |
| `#ffecd6` | 1 | `AuthSheet.tsx` (tab underline gradient) | `src/components/AuthSheet.tsx:392` |

#### `rgba()` / `rgb()` (`125` unique, `155` total)
- শীর্ষ পুনরাবৃত্ত মান: `rgba(255, 255, 255, 0.06)` (5×, `index.css`), `rgba(255, 255, 255, 0.04)` (4×), `rgba(255, 255, 255, 0.08)` (4×), `rgba(255, 255, 255, 0.03)` (3×), `rgba(255, 255, 255, 0.11)` (3×), `rgba(0, 0, 0, 0.72)` (2×), `rgba(0, 0, 0, 0.95)` (2×), `rgba(0,0,0,0.75)` (2×, `ShellChrome.tsx`), `rgba(214, 230, 255, 0.16)` (2×), `rgba(226, 238, 255, 0.34)` (2×), `rgba(255, 236, 214, 0.08)` (2×), `rgba(255, 236, 214, 0.18)` (2×), `rgba(255, 255, 255, 0.055/0.07/0.09/0.12/0.14/0.26/0.72)` (প্রতিটি 2×), `rgba(255,255,255,0.12)` (2×, `AuthSheet.tsx`, `WalletView.tsx`), `rgba(255,255,255,0.92)` (2×, `MotionChrome.tsx`)।
- বাকিগুলো (`~104`টি মান) প্রায় সবই **1×** করে `index.css` (glass/caustic/rim/shadow gradients) ও `MotionChrome.tsx`-এ ছড়ানো — যেমন `rgba(12, 16, 24, 0.04)`, `rgba(16, 21, 30, 0.34)`, `rgba(34, 42, 58, 0.34)`, `rgba(4, 5, 8, 0.84)`, `rgba(6, 7, 10, 0.92)`, `rgba(190,220,255,0.45)`, `rgba(255,236,214,0.7)`। (Whitespace inconsistency: `rgba(255, 255, 255, 0.12)` বনাম `rgba(255,255,255,0.12)`।)

#### Tailwind `white/*` (`41` unique, `165` total + `19` unique bracket utils `44` total)
- শীর্ষ মান: `text-white` (44×), `border-white` (22× base token before bracket), `bg-white` (19×), `hover:text-white` (15×), `text-white/95` (5×), `hover:bg-white/6` (4×, `ShellChrome.tsx`), `text-white/60` (4×), `bg-white/10` (3×), `hover:bg-white` (3×), `text-white/75` (3×), `via-white` (3×), `bg-white/12`, `bg-white/15`, `bg-white/30`, `border-white/10`, `border-white/15`, `hover:bg-white/10`, `text-white/55`, `text-white/80`, `text-white/85`, `to-white` (প্রতিটি 2×), এবং আরও 20টি 1× মান (`text-white/35`, `bg-white/28`, `border-white/25/30/35/50/55`, ইত্যাদি)।
- Bracket `white/[...]`: `border-white/[0.08]` (10×), `bg-white/[0.08]` (6×), `border-white/[0.12]` (5×), `bg-white/[0.07]` (3×), `bg-white/[0.10]` (2×), `bg-white/[0.15]` (2×), `border-white/[0.09]` (2×), `to-white/[0.24]` (2×), `via-white/[0.14]` (2×), এবং `bg-white/[0.02/0.025/0.045/0.06]`, `border-white/[0.07/0.1/0.14/0.16]`, `divide-white/[0.06]`, `text-white/[0.12]` (প্রতিটি 1×)।

#### Tailwind `black/*` (`17` unique, `36` total)
- `bg-black` (10×), `bg-black/75` (5×), `bg-black/90` (3×), `text-black` (3×), `from-black/75` (2×), `to-black/35` (2×), এবং `bg-black/20`, `bg-black/55`, `bg-black/95`, `from-black/20/70/88/92`, `to-black`, `to-black/20`, `via-black/32/38` (প্রতিটি 1×)।

#### Tailwind `zinc-*` (`4` unique, `43` total) & Rogue palettes (`6` unique, `7` total)
- `zinc-*`: `text-zinc-400` (25×, সব 10টি view/component ফাইল), `text-zinc-500` (8×, `App.tsx`, `AuthSheet.tsx`, `SiteFooter.tsx`), `text-zinc-300` (7×), `text-zinc-200` (3×)।
- Rogue non-monochrome classes: `text-slate-200/54` (2×, `SettingsDialog.tsx:213`, `ShellChrome.tsx:717`), `text-slate-200/42` (1×, `ShellChrome.tsx:716`), `bg-sky-300/20` (1×, `SettingsDialog.tsx:186`), `bg-amber-100/15` (1×, `SettingsDialog.tsx:190`), `from-sky-200/10` (1×, `SettingsDialog.tsx:194`), `to-amber-100/20` (1×, `SettingsDialog.tsx:194`)।

### 3.2 `text-[..px]` (`25` unique, `233` total)
| Value | Count | Key Files |
| :--- | ---: | :--- |
| `text-[12px]` | 39 | প্রায় সব file |
| `text-[13px]` | 37 | প্রায় সব file |
| `text-[14px]` | 34 | প্রায় সব file |
| `text-[12.5px]` | 25 | `HomeView`, `LibraryView`, `StudioView`, `WalletView`, `AuthSheet`, `SettingsDialog`, `ShellChrome`, `SiteFooter` |
| `text-[13.5px]` | 24 | `HomeView`, `LibraryView`, `StudioView`, `WalletView`, `AuthSheet`, `SettingsDialog` |
| `text-[11.5px]` | 11 | `HomeView`, `StudioView`, `WalletView`, `AuthSheet`, `ShellChrome` |
| `text-[22px]` | 9 | `HomeView`, `LibraryView`, `StudioView`, `WalletView` |
| `text-[16px]` | 8 | `App`, `AuthSheet`, `SettingsDialog`, `ShellChrome`, `SiteFooter`, `HomeView`, `LibraryView`, `WalletView` |
| `text-[14.5px]` | 7 | `AuthSheet`, `HomeView`, `WalletView` |
| `text-[15px]` | 6 | `AuthSheet`, `MotionChrome`, `SiteFooter`, `HomeView`, `LibraryView`, `StudioView` |
| `text-[26px]` | 6 | `HomeView`, `LibraryView`, `StudioView`, `WalletView` |
| `text-[1.16em]` | 5 | `AuthSheet`, `HomeView`, `WalletView` |
| `text-[11px]` | 3 | `ShellChrome`, `LibraryView`, `WalletView` |
| `text-[28px]` | 3 | `AuthSheet`, `HomeView` |
| `text-[10.5px]` | 2 | `SettingsDialog:210`, `ShellChrome` |
| `text-[18px]` | 2 | `ShellChrome`, `WalletView:499` |
| `text-[20px]` | 2 | `HomeView`, `LibraryView:240` |
| `text-[30px]` | 2 | `AuthSheet`, `HomeView:444` |
| `text-[46px]` | 2 | `AuthSheet:244`, `HomeView:302` |
| `text-[17px]` | 1 | `ShellChrome:155` |
| `text-[24px]` | 1 | `HomeView:702` |
| `text-[32px]` | 1 | `WalletView:642` |
| `text-[36px]` | 1 | `AuthSheet:300` |
| `text-[40px]` | 1 | `HomeView:302` |
| `text-[54px]` | 1 | `AuthSheet:244` |

### 3.3 `rounded-*` (`11` unique incl. brackets)
| Value | Count | Files |
| :--- | ---: | :--- |
| `rounded-full` | 21 | সব major file |
| `rounded-[11px]` | 10 | `AuthSheet`, `SettingsDialog`, `ShellChrome`, `HomeView`, `LibraryView`, `StudioView`, `WalletView` |
| `rounded-xl` (`12px`) | 10 | `App`, `AuthSheet`, `SettingsDialog`, `ShellChrome`, `LibraryView`, `WalletView` |
| `rounded-[10px]` | 9 | `SettingsDialog`, `HomeView`, `LibraryView`, `StudioView`, `WalletView` |
| `rounded-lg` (`8px`) | 9 | `AuthSheet`, `ShellChrome`, `StudioView`, `WalletView` |
| `rounded` (`4px` — কিছু `rounded-*` CSS comment/string সহ) | 9 | `index.css`, `lib/api.ts`, `LibraryView`, `StudioView:597` |
| `rounded-[12px]` | 4 | `LibraryView`, `StudioView`, `WalletView` |
| `rounded-[14px]` | 2 | `HomeView`, `StudioView:910` |
| `rounded-[16px]` | 2 | `HomeView:317,408` |
| `rounded-[18px]` | 2 | `SettingsDialog`, `HomeView` |
| `rounded-[20px]` | 2 | `SettingsDialog:225` |
| `rounded-[8px]` | 1 | `HomeView:326` |

### 3.4 `h-*` / `min-h-*` / `max-h-*` (`24` unique, `200` total)
- `h-4` (49×, icons), `h-11` (23×, `44px`), `h-full` (19×), `h-5` (17×), `h-10` (16×, `40px`), `h-3.5` (13×), `h-6` (9×), `h-12` (8×, `48px`), `h-9` (8×, `36px`), `h-14` (5×, `56px`), `h-px` (5×), `h-3` (4×), `h-4.5` (4×), `h-8` (4×, `32px`), `h-2.5` (3×), `h-1` (2×), `h-16` (2×, `64px`), `h-20` (2×), `max-h-80` (2×), `h-0` (1×), `h-1.5` (1×), `h-64` (1×), `min-h-full` (1×), `min-h-screen` (1×)। *(এছাড়া arbitrary `h-[64px]` dock-এ এবং `h-[3px]` auth plate bar-এ ব্যবহৃত।)*

### 3.5 `@keyframes` (`29` total) ও Custom CSS Classes (`73` total)

- **সক্রিয় `@keyframes` (25টি):** `popover-in` (`L664`), `brand-aperture-in` (`L733`), `header-cta-in` (`L747`), `menu-item-cascade` (`L762`), `hero-iris-settle` (`L777`), `calligraphy-rise` (`L792`), `drift-left-in` (`L807`), `composer-float-in` (`L822`), `glyph-stroke-draw` (`L837`), `ribbon-marquee` (`L862`), `reveal-up-tilt` (`L878`), `reveal-left-skew` (`L888`), `reveal-right-skew` (`L898`), `reveal-clip-wipe` (`L908`), `film-gate-in` (`L920`), `deck-deal-in` (`L932`), `rail-glide-in` (`L942`), `stage-aperture-in` (`L952`), `chip-pop-in` (`L962`), `seal-stamp-in` (`L972`), `check-stroke-draw` (`L986`), `hero-progress-fill` (`L994`), `shimmer-sweep` (`L1002`), `auth-mode-swap` (`L1027`), `screen-enter` (`L1041`)।
- **অব্যবহৃত `@keyframes` (4টি — কোনো ব্যবহৃত class-এ নেই):**
  - `dialog-in` (`src/index.css:644`) → শুধু unused `.animate-dialog-in` (`L675`)
  - `backdrop-in` (`src/index.css:655`) → শুধু unused `.animate-backdrop-in` (`L687`)
  - `dialog-iris` (`src/index.css:710`) → শুধু unused `.animate-dialog-iris` (`L679`)
  - `dialog-drawer` (`src/index.css:721`) → শুধু unused `.animate-dialog-drawer` (`L683`)
- **অব্যবহৃত CSS classes (`11`টি — TS/TSX/HTML-এ কোনো reference নেই):**
  - `.animate-backdrop-in` (`L687`), `.animate-dialog-drawer` (`L683`), `.animate-dialog-in` (`L675`), `.animate-dialog-iris` (`L679`)
  - `.flagship-modal-backdrop` (`L170`)
  - `.no-scrollbar` (`L636, L640`)
  - `.studio-dialog` (`L181`), `.studio-dialog-glow` (`L223`), `.studio-dialog-rim` (`L201`), `.studio-dialog-sheen` (`L241`)
  - `.studio-modal-row` (`L306, L311, L316`)

### 3.6 Button, Input, Chip, Card, Dialog-এর আলাদা আলাদা Style Variants
- **Buttons (`7`+ pattern):**
  1. `.studio-btn-primary` (white gradient, `#050507` ink, `11px` radius) — `src/index.css:126`
  2. `.studio-btn-secondary` (translucent white gradient, `11px` radius) — `src/index.css:148`
  3. Inline bordered outline button (`border-[var(--line)]`, `rounded-[10px]` / `rounded-[11px]`, `h-9` / `h-10`) — `LibraryView.tsx:328,472`, `StudioView.tsx:877`, `SettingsDialog.tsx:249`
  4. Hero mode toggle (`bg-white text-black` vs `text-white/75`, `rounded-[8px]`, `h-9`) — `HomeView.tsx:326`
  5. Hero/media overlay button (`bg-black/75`, `rounded-[10px]`, `h-10`) — `HomeView.tsx:146,565`, `AuthSheet.tsx:220`
  6. Segmented tab `.studio-seg-btn` (`h-9` = `36px`, `rounded-[9px]`) — `src/index.css:335`
  7. Icon-only circular/rounded controls (`h-5 w-5`, `h-8 w-8`, `h-9 w-9`, `h-10 w-10`) — `StudioView.tsx:597,986`, `App.tsx:326`, `AuthSheet.tsx:451`, `SettingsDialog.tsx:143,152`, `ShellChrome.tsx:180`
- **Inputs (`3` pattern):**
  1. `.studio-input` (gradient fill + `border rgba(255,255,255,0.09)`, `11px` radius) — `src/index.css:104` (heights mixed: `h-11`, `h-12`, `h-14`)
  2. Hero inline composer transparent input (`bg-transparent`, `h-11`) — `HomeView.tsx:344`
  3. Native file input (`type="file"`, hidden) — `StudioView.tsx:576`
- **Chips (`3` pattern):**
  1. `.studio-chip` (`h-10` = `40px`, `rounded-[10px]`, active `#FFFFFF`/`#000000`) — `src/index.css:350`
  2. `.studio-seg-btn` inside `.studio-segmented` (`h-9` = `36px`, `rounded-[9px]`) — `src/index.css:325-345`
  3. Status / badge pills (inline rounded badges inside `HomeView`/`LibraryView`/`WalletView` ও `.studio-modal-badge`)
- **Cards (`4` pattern):**
  1. `.studio-panel` (`--surface`, `1px --line`, `16px` radius) — `src/index.css:87`
  2. `.studio-card` (`--surface`, `1px --line`, `14px` radius) — `src/index.css:93`
  3. `.obsidian-crypto-card` (gradient + glow shadow) — `src/index.css:1083` (`WalletView.tsx:606`)
  4. Inline bespoke card (`rounded-[20px] border-white/[0.08] bg-white/[0.025]`) — `SettingsDialog.tsx:225`
- **Dialogs (`3` pattern — 1 unused):**
  1. Full-screen `StudioDialog` (`100vw × 100dvh`, sticky black/95 header + Back/Close) — `ShellChrome.tsx:783-854`
  2. Full-screen split `AuthSheet` (`100vw × 100dvh`, cinema plate + auth form) — `AuthSheet.tsx:167`
  3. Unused legacy floating modal CSS (`.studio-dialog`, `.flagship-modal-backdrop`) — `src/index.css:170-241`

---

## 4. Screen অনুযায়ী Audit (11 Screens)

> **WCAG 2.1 Contrast Reference (গাণিতিকভাবে যাচাইকৃত):**
> - **PASS (≥ 4.5:1):** `#FFFFFF` on `#000000` (`21.00:1`), `#D4D4D8` on `#000000` (`14.21:1`), `zinc-400 #A1A1AA` on `#000000` (`8.19:1`), `--muted #8E8E93` on `#000000` (`6.44:1`), `--ok #30D158` (`10.39:1`), `--warn #FFD60A` (`14.88:1`), `--danger #FF453A` (`6.16:1`), `text-white/50` (`5.32:1`)।
> - **FAIL (< 4.5:1 normal text):** `--text-muted #636366` on `#000000` (**`3.51:1`**) ও `#111113` (**`3.15:1`**), `zinc-500 #71717A` on `#000000` (**`4.35:1`**) ও `#0C0C0E` (**`4.04:1`**), `text-white/35` (**`3.00:1`**), `text-white/40` (**`3.66:1`**), `text-white/45` (**`4.43:1`**)।

| Screen | Primary Action সংখ্যা | States (Load / Empty / Error / Success) | 360 / 768 / 1440px | Keyboard / Focus / `aria-label` / Reduced Motion | Contrast (WCAG AA) | Touch Target `< 44px` | Fake Data / Missing Endpoint |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Home** (`HomeView.tsx`) | `2` (Hero `Generate` submit `L347`, plus multiple tool/model cards) — spec-এ ১টি বলা | Load: `unverified` (showcase fetch); Empty: fallback hero/cards দেখায় (`L550`); Error: video/image fallback icon (`L78,136`), কোনো API error banner নেই; Success: rendered | Code-এ responsive grid (`grid-cols-1/2/3/4/5/6`), runtime **unverified** | 3 `aria-label` (`L277,364,407`); keyboard `/` নেই; reduced-motion CSS global (`index.css:1192`) ও JS hook (`motion.ts:4`) আছে | `text-white/55` (`6.25:1`) OK; `text-zinc-400` OK; video overlay text runtime **unverified** | Hero slide dots `h-1.5` (`L279`), mode toggle `h-9` (`L326`), overlay button `h-10` (`L146,565`) | Static `REIKAI_HERO_SLIDES` & `REIKAI_POSTER_CARDS` (`reikaiAssets.ts:21,50`) — `badge`/`rating`/`year: 'Portrait'` metadata hardcoded (`L26-99`); inspect view-এ static asset |
| **Video Studio** (`StudioView.tsx`) | `1` (`Generate video` `L893`) | Load: model catalog load `unverified`; Empty: viewfinder canvas placeholder (`L930`); Error: inline banner (`L832`); Success: submitted card (`L842`) — **কোনো polling/elapsed time নেই** | 12-col split (`lg:col-span-5/7 xl:col-span-4/8`); runtime **unverified** | `2` `aria-label` (`L596,985`); **`Ctrl/Cmd+Enter` ও `/` নেই**; no drag/paste upload (`L576`); no `"Add credits"` on low balance | `--muted` OK; `text-white/[0.12]` decorative aspect label (`L925`, `aria-hidden`) | Ref remove `X` **`h-5 w-5` (20px!)** (`L597`), picker clear **`h-8 w-8`** (`L986`), `.studio-chip` `40px` (`index.css:354`), secondary/cancel `h-10` (`L530,869,877`) | `storage.ts:27` ও `schema.ts:19` `'kling-v4.5-preview'` hardcoded; `schema.ts:54-62` provider names exposed; `Recent results` strip নেই |
| **Image Studio** (`StudioView.tsx`) | `1` (`Generate image` `L893`) | Video Studio-র মতোই — **cost button-এর বাইরে**, polling নেই | Same 2-col rail (Spec-এ centered canvas + floating `760px` bottom composer বলা); runtime **unverified** | Same gaps (`Ctrl/Cmd+Enter`, `/`, drag/paste missing) | Same as Video Studio | Same as Video Studio | `schema.ts:122,126` `countKey`/`outputFormatKey` extract করলেও UI-তে render হয়নি |
| **Library** (`LibraryView.tsx`) | `1` (`Refresh` `L302`; signed-out: `Sign in` `L246`) | Load: shimmer bar (`L443`); Empty: `"Your library is empty"` (`L365`); Error: banner + `Retry` (`L319-330`); Success: grid + full-screen detail | `pb-24 md:pb-12` responsive; runtime **unverified** | **`0` `aria-label`** (`LibraryView.tsx` scan-এ 0!); detail uses `StudioDialog` (no focus trap) | `--muted`/`--danger` OK | Cancel button `h-9` (`L472`), Retry `h-10` (`L328`), `.studio-seg-btn` `h-9` (`index.css:339`) | সব real API (`/jobs`, `/generations`, `/videos/:id`, `/assets/:id`); `loading="lazy"` **0টি** |
| **Wallet** (`WalletView.tsx`) | `1` (`Continue with bKash/Nagad/Rocket` `L411`) | Load: skeleton rows (`L677`); Empty: `"No top-up orders yet."` (`L683`); Error: inline banner (`L581`); Success: verification/balance card (`L297,606`) | Responsive; runtime **unverified** | **`0` `aria-label`** (`WalletView.tsx` scan-এ 0!); `tabular-nums` ব্যবহৃত ✅ | **`text-white/35`** (`L638`) = **`3.00:1` FAIL** (AA normal!) | Copy/action buttons `h-10` (`L506,626`), history tabs `h-9` (`index.css:339`) | `WalletView.tsx:43-45,411` MFS labels hardcoded (`bKash/Nagad/Rocket`), fallback `min/max` `50/50000` (`L140-141`); real `/wallet`, `/orders`, `/ledger`, `/topup/*` |
| **Auth** (`AuthSheet.tsx`) | `2` (`Continue with Google` `L346`, Submit `L511`) | Load: busy spinner; Empty: form; Error: inline message; Success: confirmation seal (`L498`) | Full-screen split (`100vw × 100dvh`); runtime **unverified** | `5` `aria-label`, `Escape` (`L94`), **no focus trap** | `text-zinc-500` **FAIL (`4.35:1`)** যদি label/hint-এ থাকে; Google button OK | Slide bar **`h-[3px]`** (`L272`), password toggle **`h-9 w-9`** (`L451`), Back button `h-10` (`L220`) | `REIKAI_POSTER_CARDS` marketing carousel ব্যবহৃত (`L14`); Google + email/password реальная Supabase auth (যদি configured) |
| **Settings** (`SettingsDialog.tsx`) | `1` (`Done` `L261`) | Local state (load/error/empty প্রযোজ্য নয় — pure dock prefs + account summary) | 2-col full-screen `StudioDialog`; runtime **unverified** | `2` `aria-label` (`L142,151`), no focus trap | **`text-slate-200/54`** (`L213`) rogue token; ambient blur glow `bg-sky-300/20`, `bg-amber-100/15` (`L186,190`) | Reorder arrows **`h-9 w-9`** (`L143,152`), pin toggle **`h-9`** (`L164`), Reset **`h-10`** (`L92`) | `navConfig.ts:85` stale copy `"theme"` (কোনো theme toggle নেই) |
| **Search** (`App.tsx:302-384`) | `0` (click-to-launch cards) | Load: `"Loading model catalog…"` (`L339`); Empty: `"No matching models found."` (`L343`); Error: **নেই**; Success: 4-col card grid (`L346`) | Full-screen `StudioDialog`; runtime **unverified** | `1` `aria-label` (`L325`), `autoFocus` (`L315`), **no focus trap**, **`/` global open নেই** | `text-zinc-500` arrow (`L378`, `4.35:1` non-text OK) | Clear button **`h-8 w-8` (32px)** (`L326`) | Real `/catalog/all` data; কোনো fake item নেই |
| **Header** (`ShellChrome.tsx:145-266`) | `1` (Balance / `Sign in` `L161`) | Static shell + dropdown menu | `h-14 md:h-16` sticky; runtime **unverified** | `aria-label`, `aria-expanded` (`L178-179`), `Escape` (`L125`), `role="menu"` (`L191`) | `--ink`/`--muted` OK | `Sign in`/balance `h-10` (`L164`), Menu icon `h-10 w-10` (`L180`) | Spec-এর primary desktop links (`Explore, Video, Image, History`) header-এ নেই; avatar নেই |
| **Bottom bar** (`ShellChrome.tsx:648-724`) | Navigation dock (4 default items) | Active optical lens + draggable slideable dock | Floating `h-[64px]` pill dock সব viewport-এ (`desktop`-এও visible); runtime **unverified** | `aria-label="Bottom navigation dock"` (`L648`); pointer drag (`L649-650`); keyboard arrow nav **unverified** | **`text-slate-200/42`** & **`/54`** (`L716-717`) — contrast **unverified** glass-এর ওপর | Item touch height ≈ `52px` (OK inside `h-[64px]` + `p-1.5`) | `liquid-dock-refract` SVG filter Android/WebView-তে GPU cost ও visual clarity **unverified** |
| **Footer** (`SiteFooter.tsx`) | Navigation links only (`0` primary CTA) | Static footer | Responsive grid; runtime **unverified** | **`0` `aria-label`** (`SiteFooter.tsx` scan-এ 0!) | **`text-[var(--text-muted)]`** (`L161`, **`3.51:1` FAIL**), **`text-zinc-500`** (`L163`, **`4.35:1` FAIL**) | Text-only link buttons (line-height ~`20px`, `< 44px` tap area) | `SiteFooter.tsx:143,148,153` — `"Wallet & top-up"`, `"bKash & Nagad direct"`, `"Order history"` তিনটিই একই `onNavigate('wallet')`-এ যায় (duplicate target, তবে working route) |

---

## 5. অতিরিক্ত যাচাই

### 5.1 `public/`-এর Internal Instruction File Production Build-এ Public হচ্ছে কি না?
- **Verified (নিরাপদ এখনকার config-এ):**
  - ফাইল: `public/assets/aistudio/AI_Studio_UI___Agent_Instruction_f6e133ff.md` (`8.0 KB`)
  - `vite.config.ts:7`-এ **`publicDir: false`** set করা আছে।
  - `dist/client/` inspect করে দেখা গেছে: শুধু `index.html` এবং `assets/index-*.js`, `assets/index-*.css`, ও ৬টি `reikai_*.jpg` আছে — **internal markdown ফাইলটি `dist/client/`-এ নেই**।
  - `server.ts:374` শুধু `distDir` (`dist/client`) serve করে, `public/` নয়।
  - **সতর্কতা (`P1`):** তবুও ফাইলটি `public/` folder-এর ভেতর থাকায় কেউ ভবিষ্যতে `publicDir: false` সরালে এটি public URL-এ expose হয়ে যাবে।

### 5.2 Image Asset Size ও Dimension

**App Bundled Images (`src/assets/images/` — মোট `4.70 MB` source / `dist/client/assets/`-এ সবই কপি হয়েছে!):**
| File | Size | Dimension |
| :--- | ---: | :--- |
| `reikai_hero_dune_1798439080875.jpg` | `704.0 KB` | `1376 × 768` |
| `reikai_hero_tokyo_1798439079663.jpg` | `906.2 KB` | `1376 × 768` |
| `reikai_poster_astronaut_1798439081681.jpg` | `657.2 KB` | `896 × 1200` |
| `reikai_poster_blade_1798439080721.jpg` | `791.0 KB` | `896 × 1200` |
| `reikai_poster_forest_1798439097949.jpg` | `972.8 KB` | `896 × 1200` |
| `reikai_poster_mech_1798439099027.jpg` | `785.2 KB` | `896 × 1200` |

> **Bundle impact:** `dist/client/assets/index-*.js` = `357 KB`, `index-*.css` = `82 KB`, কিন্তু ৬টি JPEG = **`~4.8 MB`** (`WebP`/`AVIF` বা compressed JPEG নেই, আর `<img>`-এ `loading="lazy"` = **`0`**!)

**Reference Screenshots (`references/higgsfield/` — সবই `dist/client/`-এর বাইরে, `25`টি file):**
- `00-higgsfield-logo.png`: `20.4 KB`, `256 × 256`
- `01` থেকে `23` (সব `23`টি screenshot): **`1280 × 800` PNG**, size `112.2 KB` (`10-create-image`) থেকে `1370.1 KB` (`03-public-landing`) পর্যন্ত।

### 5.3 Audit-এ পড়া ফাইল ও Screenshot তালিকা
- **Spec & Config:** `public/assets/aistudio/AI_Studio_UI___Agent_Instruction_f6e133ff.md` (`125` lines), `index.html` (`28`), `vite.config.ts` (`16`), `package.json` (`40`), `references/higgsfield/manifest.json` (`294`)
- **Styles & Entry:** `src/index.css` (`1203` lines), `src/App.tsx` (`387`)
- **Views (`src/views/`):** `HomeView.tsx` (`738`), `StudioView.tsx` (`1036`), `LibraryView.tsx` (`632`), `WalletView.tsx` (`753`)
- **Components (`src/components/`):** `AuthSheet.tsx` (`539`), `BrandLogo.tsx` (`33`), `MotionChrome.tsx` (`212`), `SettingsDialog.tsx` (`271`), `ShellChrome.tsx` (`861`), `SiteFooter.tsx` (`170`)
- **Lib (`src/lib/`):** `api.ts` (`362`), `aspect.ts` (`22`), `auth.tsx` (`159`), `motion.ts` (`86`), `navConfig.ts` (`139`), `reikaiAssets.ts` (`123`), `schema.ts` (`226`), `storage.ts` (`107`)
- **Screenshots visually inspected (`24 / 24`):** `00` থেকে `23` সবকটি PNG `view_file` দিয়ে খোলা হয়েছে।
- **Build check:** `dist/client/` listing যাচাই করা হয়েছে; `server.ts` grep করে static serving যাচাই করা হয়েছে।

---

## 6. Priority List

### P0 — ভাঙা বা ঝুঁকি (`6`)
1. **WCAG AA contrast failure (`#636366`, `zinc-500`, `text-white/35`)** — `src/index.css:19`, `src/views/WalletView.tsx:638`, `src/components/SiteFooter.tsx:161,163`, `src/App.tsx:378` (`3.00:1–4.35:1`, fails `4.5:1`).
2. **Focus trap অনুপস্থিত** — `StudioDialog` (`src/components/ShellChrome.tsx:783`) ও `AuthSheet` (`src/components/AuthSheet.tsx:167`) keyboard users-কে background-এ tab করে যেতে দেয়।
3. **Tiny touch targets (`< 44px`, সবচেয়ে মারাত্মক `20px`)** — Studio ref remove button `h-5 w-5` (`StudioView.tsx:597`), hero dots `h-1.5` (`HomeView.tsx:279`), auth plate bars `h-[3px]` (`AuthSheet.tsx:272`), search/picker clear `h-8 w-8` (`App.tsx:326`, `StudioView.tsx:986`)।
4. **Hardcoded model & provider names** — `'kling-v4.5-preview'` hardcoded (`src/lib/storage.ts:27`, `src/lib/schema.ts:19`); provider/brand strings `deriveImageFamily`-এ (`src/lib/schema.ts:54-62`)।
5. **Low-balance Generate flow broken** — `StudioView.tsx:893-902` balance কম হলেও `"Add credits"` দেখায় না এবং Studio screen-এ job polling / elapsed time নেই।
6. **Zero `aria-label` in `LibraryView`, `WalletView`, `SiteFooter` + missing `loading="lazy"`** — screen-reader accessibility ও `4.8 MB` static JPEG eager load (Android memory/LCP risk)।

### P1 — Flagship মান নষ্ট করে (`14`)
1. `Cost` primary button-এর ভেতরে না থাকা (`StudioView.tsx:886-902`)।
2. Image Studio-তে floating bottom composer ও `countKey` / `outputFormatKey` control নেই (`StudioView.tsx:537`, `schema.ts:122,126`)।
3. Studio keyboard shortcuts অনুপস্থিত: `Ctrl/Cmd+Enter` ও `/` (`StudioView.tsx`)।
4. Studio file upload-এ drag-and-drop ও paste নেই (`StudioView.tsx:576`)।
5. `25` unique `text-[..px]` এবং `font-bold` / `Cormorant Garamond` type sprawl (`index.html:20`, `src/index.css:699-701`)।
6. `125` unique `rgba()` ও `19` bracket `white/[...]` এবং `slate`/`sky`/`amber` rogue classes (`SettingsDialog.tsx:186,190,194,213`, `ShellChrome.tsx:716-717`)।
7. Icon stroke inconsistency (`1.75` থেকে `2.5` — spec-এ `1.5px` / `18px`)।
8. `11`টি unused CSS class ও `4`টি unused `@keyframes` (`src/index.css:170-241,644-721`)।
9. Static `REIKAI_*` marketing images (`4.8 MB`) + hardcoded `badge`/`rating`/`year` metadata (`reikaiAssets.ts:21-99`)।
10. Top bar ও desktop bottom dock overlap/duplication (`ShellChrome.tsx:148,648`)।
11. `HomeView` ও `Search`-এ API error/retry state নেই।
12. `WalletView`-এ hardcoded MFS list/copy (`WalletView.tsx:43-45,411`) এবং `SiteFooter.tsx:143-153` তিনটি আলাদা label একই route-এ।
13. `public/assets/aistudio/` ফাইলটি repo-এর `public/` folder-এ থাকা (এখন safe, কিন্তু ভবিষ্যতে exposure ঝুঁকি)।
14. `src/assets/images/` JPEG-গুলো unoptimized (`657–973 KB` প্রতিটি; `WebP` নয়)।

### P2 — Polish (`9`)
1. `navConfig.ts:85` stale description: `"Configure shortcuts, theme & account"` (theme toggle নেই)।
2. `rgba(...)` whitespace inconsistency (`0,0,0` vs `0, 0, 0`)।
3. `rounded-*` scale-এ `11` variant (`8, 9, 10, 11, 12, 14, 16, 18, 20, full`) — consolidate করা দরকার।
4. `4px` spacing grid drift (`p-1.5`, `p-2.5`, `p-3.5`, `gap-2.5`, `gap-3.5`)।
5. `StudioView.tsx:536` comment-এ `"Higgsfield-inspired"` লেখা আছে।
6. `HomeView.tsx:444` counter animation `680ms` + `ribbon-marquee` `34s` infinite animation spec-এর quiet motion-এর সাথে অসামঞ্জস্যপূর্ণ।
7. `WalletView.tsx:672-736` history skeleton ও row heights uniform নয় (`h-9` vs `py-3`)।
8. `AuthSheet.tsx:184` ও `SettingsDialog.tsx:186-194` rogue tinted gradients (`#101622`, `sky-300`, `amber-100`)।
9. `StudioView.tsx:925` `text-white/[0.12]` decorative watermark ছোট screen-এ readability test করা হয়নি (`unverified`)।

---

## 7. Owner-এর সিদ্ধান্ত দরকার (Spec বনাম Code দ্বন্দ্ব)

> কোনো একটি আমি নিজে বেছে নিইনি — নিচে প্রতিটি দ্বন্দ্বে ২টি option ও আমার recommendation দেওয়া হলো।

| বিষয় | Option A (Spec: Quiet Obsidian) | Option B (বর্তমান Code / আগের chat নির্দেশ) | Recommendation |
| :--- | :--- | :--- | :--- |
| **1. Background** | `#0A0A0B` (`surface #121214`, `raised #1A1A1E`) — subtle depth separation | Pure OLED `#000000` (`#070708`, `#0C0C0E`) — true black | **Option B (`#000000`)** রাখুন কারণ আপনি স্পষ্টভাবে Pure OLED চেয়েছেন, তবে surface step পরিষ্কার করতে `#0E0E10` / `#161619` ব্যবহার করুন। |
| **2. Accent color** | Ember `#FF8A4C` (ink `#160B05`, AA `8.29:1`) — warm flagship identity | Pure White `#FFFFFF` (ink `#000000`, AA `21:1`) — monochrome | **Option B (`#FFFFFF`)** যদি ultra-minimal luxury চান; **Option A (`#FF8A4C`)** যদি Higgsfield-এর মতো আলাদা brand recall চান (সকল `sky`/`amber` সরিয়ে)। |
| **3. Glassmorphism** | কোনো glassmorphism / blur / gradient text নয় (pure borders + surface steps) | Liquid glass dock + SVG refraction filter + header/menu blur | **Hybrid:** শুধু Bottom Dock-এ liquid glass রাখুন (Android fallback সহ), বাকি সব surface/card/modal-কে crisp solid OLED border-এ আনুন। |
| **4. Font family** | `Geist` বা `Inter` + `Noto Sans Bengali` (size `12–48`, weight `400–600`) | `Plus Jakarta Sans` + `Hind Siliguri` + `JetBrains Mono` + `Cormorant Garamond` (weight `700` সহ) | **Option A + Mono:** `Plus Jakarta Sans` বা `Inter` + `Hind Siliguri` + `JetBrains Mono` রাখুন; `Cormorant Garamond` সরান বা শুধু hero 1টি শব্দে সীমিত করুন। |
| **5. Navigation layout** | Desktop-এ `56px` top bar-এ primary links + mobile-এ `5`-tab bottom bar | Minimal top bar + desktop-ও mobile সবখানে floating liquid glass dock | **Option B (dock সবখানে)** যদি app-like feel চান, তবে header থেকে duplicate menu সরান; নয়তো **Option A** (desktop-এ clean top nav, mobile-এ dock)। |
| **6. Modals vs Full-screen** | Popover picker, split modal, drawer | সবকিছুই `100vw × 100dvh` full-screen dedicated page | **Option B (full-screen)** রাখুন কারণ এটি আপনার সর্বশেষ স্পষ্ট নির্দেশ — শুধু focus trap ও keyboard shortcut যোগ করুন। |
| **7. Image Studio composer** | Centered canvas + floating bottom composer (`max 760px`, count control সহ) | Video Studio-র মতো 2-column left rail layout | **Option A (floating composer)** — ইমেজ creation-এ অনেক বেশি flagship ও uncluttered দেখায় (`ref 10`)। |
| **8. `public/` instruction file** | ফাইলটি repo থেকে সরিয়ে `docs/` বা বাইরে রাখা | `public/assets/aistudio/`-তে রেখে `vite.config.ts:7`-এর `publicDir: false`-এর ওপর নির্ভর করা | **Option A** — `docs/`-এ সরালে ভবিষ্যতে ভুল করে `publicDir` চালু হলেও internal prompt leak হবে না। |

---

## Done Checklist
- [x] তালিকাভুক্ত সব file (`src/`, `index.html`, `vite.config.ts`, `manifest.json`, spec) পড়া হয়েছে ও তালিকা দেওয়া হয়েছে
- [x] `24 / 24` Higgsfield reference PNG (`00`–`23`) visually দেখা হয়েছে
- [x] ১১টি screen audit হয়েছে (visual/runtime বিষয়গুলো স্পষ্টভাবে `unverified`)
- [x] প্রতিটি finding-এ `file:line` ও বর্তমান value আছে
- [x] শুধু `/DESIGN_AUDIT.md` তৈরি করা হয়েছে (কোনো অন্য file edit/delete/install হয়নি)
- [ ] `git status` — `unverified` (এই workspace-এ `.git` repository নেই)
