---
name: sin-eater-design
description: "Sin-Eater's design system and review standard: brand, tokens, type, color, the lantern, motion, components, voice, the tells to reject and the review format. Load it before building, changing or reviewing any Sin-Eater UI (src/confessor/web.ts, web/assets/*), email HTML (src/confessor/mailviews.ts), brand asset, OG/card image, video frame or UI copy, even small tweaks."
---

# Sin-Eater design: "Candlelight ledger"

## The idea

A precise, kind product doing a solemn old job. Warm vellum pages with a candlelit soot **alcove** (an arched niche), a 17th-century ritual serif for the three lines, a precise sans for everything you operate. The one memorable element is **the sealed lantern**: the sin's own computer, drawn. Everything else stays quiet around it. Archetype: live product (the real feed and ledger) staged inside a drawn object. Full rationale: `design/BRAND.md`.

## Non-negotiables

1. The first screen says what it is and what to do: the line, the lead (an AI agent; AMEN is a word you reply), the `eat@` address with Copy, the practice form, what comes back (the three emails a practice sin sends, ending with the refund won) and one live line, all above the fold at 1440×900. The live activity sits right below as one plain row per sin. Machine words (ids, event types, "destroyed" on its own) stay off the first screen: the cold test read them as logs and errors (design/CLARITY.md).
2. Only three things are set in IM Fell English inside product copy: "I have eaten it.", "Say AMEN.", "Absolved." Plus page titles, section titles, the wordmark and email titles. Nothing else.
3. Never set ids, counts, codes or dates in IM Fell (old-style figures: 1 reads as I, 0 as o). Use Geist (counts) or Geist Mono (sin ids, sprite names, event types, the 403).
4. Fire is light, not paint: `--ember` and `--flame` only where a candle would throw light, on the primary button's glow, links (`--ember-ink`), and focus. Never ember text on light grounds.
5. Seal red (`--seal`) is reserved for refusals (the 403) and wax seals. A hijack row is always unmissable: seal-wash panel, a stamped 403, and the verbatim gateway response.
6. Practice is labelled "practice" everywhere; Overbook Air's page looks like a plain airline help page, not like Sin-Eater.
7. Private sins: show what happened, never what was said; the private notice sits above the ledger.
8. Real data only. Seed with the practice arc; never lorem, never invented stats.

## Brand

- **Personality:** solemn, kind, exact · not spooky, not cute, not corporate · Caregiver with a Magician's ritual.
- **Logo:** `web/assets/logo.svg` (light), `logo-reversed.svg` (soot), `mark.svg`, `mark-reversed.svg`, `wordmark.svg` (outlined, currentColor), `favicon.svg`, `apple-touch-icon.png`, `icon-512.png`, `mark-email.png`. Clear space = cap height; min 16px (favicon), 24px with seal.
- **Voice:** short declaratives, sentence case, no hype, no horror. Headline: "Forward the email you've been avoiding. It eats it." CTA: "Send me a practice sin", "Copy", "Open the ledger". Empty: "Nothing yet. Forward one." Error: "Not this time." + the reason.

## Tokens

All live on `:root` in `web/assets/site.css`. Use the variables; never paste hex into components.

```css
:root {
  --salt: oklch(0.988 0.006 85); --vellum: oklch(0.958 0.018 82); --vellum-2: oklch(0.925 0.026 80); --rule: oklch(0.875 0.03 75);
  --ink: oklch(0.215 0.018 55); --ink-2: oklch(0.36 0.022 60); --muted: oklch(0.5 0.026 62);
  --soot: oklch(0.185 0.02 48); --soot-2: oklch(0.245 0.025 50); --soot-3: oklch(0.31 0.028 52);
  --tallow: oklch(0.93 0.03 85); --tallow-muted: oklch(0.76 0.035 75); --brass: oklch(0.76 0.075 78);
  --flame: oklch(0.8 0.15 68); --ember: oklch(0.66 0.18 45); --ember-ink: oklch(0.5 0.15 42);
  --seal: oklch(0.5 0.18 27); --seal-ink: oklch(0.42 0.15 27); --seal-wash: oklch(0.95 0.03 30);
  --absolved: oklch(0.48 0.06 155); --absolved-wash: oklch(0.94 0.025 150); --waiting: oklch(0.55 0.1 75); --focus: var(--ember-ink);
  --font-ritual: "IM Fell English", "Iowan Old Style", "Palatino Linotype", Georgia, serif;
  --font-ui: "Geist", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  --font-code: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  --step-display: clamp(2.75rem, 1.55rem + 4.1vw, 5.25rem); --step-h1: clamp(2.5rem, 1.6rem + 3vw, 4.25rem); --step-h2: clamp(2rem, 1.45rem + 2.1vw, 3.25rem);
  --step-lead: clamp(1.0625rem, 1rem + .3vw, 1.25rem); --step-body: 1rem; --step-small: .875rem;
  --space-1: 4px … --space-8: 64px; --section: clamp(72px, 9vw, 136px); --gutter: clamp(16px, 4vw, 48px); --container: 1240px;
  --r-sm: 8px; --r-md: 12px; --r-lg: 20px; --r-xl: 28px; --r-pill: 999px; /* arch: 999px 999px var(--r-xl) var(--r-xl) */
  --shadow-1/2/3: layered, tinted hue 45–50; --glow-ember: 0 10px 26px -10px oklch(0.66 0.18 45 / .55);
  --ease-out: cubic-bezier(0.22, 1, 0.36, 1); --dur-micro: 140ms; --dur-color: 180ms; --dur-ui: 220ms; --dur-reveal: 800ms;
}
```

Hex fallbacks and measured contrast: `design/BRAND.md` §3. Dark mode: not built (light first); the dark is the alcove and the rite band, designed as surfaces.

## Typography

IM Fell English 400 (+ italic) for display and the three lines, tracking −0.01 to −0.02em, line height .98–1.05, `text-wrap: balance`. Geist 400–700 for UI and body (16–17px, 1.6). Geist Mono for machine text only. Tally numbers: Geist 500 tabular, −0.045em. Links: `--ember-ink`, 1px underline offset .18em.

## Imagery

- **Primary language:** drawn objects in candlelight + the real product.
- **The lantern:** `lantern(state, label)` in `src/confessor/web.ts` (exported). States: `lit` (working or waiting for AMEN), `asleep` (waiting on them), `out` (destroyed/absolved). Gradient ids are unique per call; reuse the function, never copy the SVG.
- **Rite art:** `ART.eaten` (bread and salt), `ART.amen` (wax seal), `ART.absolved` (snuffed candle): tallow 2.2–2.4px strokes on soot, one fire accent each.
- **Icons:** the sprite `ICON_PATHS` in web.ts (24 grid, stroke 1.6, round caps, currentColor), referenced as `<svg class="i"><use href="#i-name"/></svg>`. Add icons there; never emoji, never another set.
- **Social images:** `node design/render/render.ts` renders `web/assets/og.png`, `docs/card.png`, `docs/hero.png` and the PNG icons with headless Edge from HTML/SVG. Change the scene there.
- Don't: stock, generated people, terminal screenshots as hero, purple/blue gradients, skulls, blackletter, church iconography.

## Motion

- **Orchestrated moment:** home only: `.hero .alcove` kindles (800ms), first six feed rows rise with 80ms stagger.
- **Ambient:** `.flame` flicker 3.8s (origin at the wick), `.halo` breathe 4.6s, `.smoke` drift 5s, `.live` dot breathe.
- **Micro:** buttons `scale .96` on press, brightness on hover 180ms; copy swaps icon and label for 1.6s and announces via a `role=status` region; new feed rows glow once (`.f-new`).
- **Reduced motion:** the global rule in site.css stops all animation and transitions. Keep it last-in-wins.

## Components (all in web/assets/site.css, markup in web.ts)

- **Buttons:** `.btn.btn-primary` (soot gradient, tallow label, inner highlight, ember glow, 48px), `.btn.btn-secondary` (salt, 1px inner ink-14% border). Icon first, label second, `white-space: nowrap`, full width under 560px in forms.
- **Address card** `.address`: mail icon, "Forward to", the address in Geist 600, Copy button (`data-copy`).
- **Field** `.field`: 48px, salt, inset border, ember focus ring.
- **Alcove** `.alcove`: arched soot niche with radial candlelight and grain; holds a lantern and optionally a salt card (the feed).
- **Feed row** `.f.f-<type>`: icon tile, text with sin link, time in mono, practice tag. `.f-hijack_refused` = seal wash. `site.js` renders the same markup; change both together.
- **Tally** `.tally`: four real counts between rules; hijacks in seal red.
- **Rite** `.rite`: soot band, three drawn objects, the three lines.
- **Diagram** `.diagram`: You → sealed computer (`.node-sin`) → three allowed endpoints and "Everything else" with `.stamp` 403s. Stacks vertically under 1040px.
- **Ledger:** `.ledger-head` (title + `.state.state-<state>` pill with human words), `.private` notice, `.relic` (alcove with lantern state + `.facts`), `.timeline` with `.ev`, `.ev-inside` (events inside the sin's computer on an ember rail, introduced by `.inside-label`), `.chip` per datum, and `.refusal` for the hijack (stamped 403 + `.try` blocks with the verbatim responses).
- **Notice pages** `.notice` (practice sent, 404): title, text, actions; lantern in an alcove on the right.
- **Practice airline** `body.airline`: navy bar, practice banner, white article. Deliberately not the brand.
- **Email** (`mailviews.ts` `shell()`): vellum page, 560px salt card, soot band with mark and the title in the ritual serif, 3px fire rule, body in system sans, draft as a Georgia letter, `replies()` table for AMEN / changes / ABSOLVE, 403 stamp table for hijacks, "Open the ledger" button. Tables and inline CSS only; never change the plain-text versions.

## Copy

Sentence case, active voice, the product's own words. Same action, same name throughout ("Copy", "Send me a practice sin", "Open the ledger", "Forward one"). Errors say what happened ("Not this time." + reason). Empty states invite the first action.

## Tells to reject

The five AI clusters and the tells in studio's craft.md, plus: ember text on vellum; IM Fell on numbers or ids; a second drawn object competing with the lantern; seal red used for anything but refusals and seals; cards with identical shadows everywhere (use the alcove, rules and salt surfaces); horror kitsch; the 403 rendered as a quiet grey row; raw JSON where a list would read.

## Review format

- **Shots** (`.apex/design/shots/`): home, ledger (absolved, in progress, private), /how, practice sent, 404, policy, empty feed at 1440×900; home, ledger, /how at 390×844. Edge headless has a ~500px minimum window, so phone shots render through a 390px iframe and are cropped (see the design report).
- **Arena references** (`.apex/design/refs/`): Pine AI, Linear, Superhuman, sprites.dev first screens, captured 2026-11-27.
- **Reviewers:** an Apple-level product designer; a person with a dreaded email open in another tab; a brand creative director.
- **The bar:** a cold viewer names what it is and what to do from the first screen in five seconds; no AI tells; AA contrast; reduced motion honored; `npx tsc --noEmit` and `node --test test/` pass.

## Assets

All hand-built SVG or rendered from HTML in this repo; no stock, no generated bitmaps. Fonts from Google Fonts (IM Fell English: SIL OFL; Geist, Geist Mono: SIL OFL). The wordmark outlines were made from IM Fell English with fontTools.
