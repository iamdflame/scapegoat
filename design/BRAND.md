# Sin-Eater brand book: "Candlelight ledger"

Folklore made modern. A precise, kind product that does a solemn old job: it takes the thing you can't face and carries it to the end. Every visual choice below traces to that.

## 1. Essence

- **Who it's for:** one person, late at night, looking at an email they have not opened for three weeks ("Re: Your refund request: DENIED").
- **The problem, in their words:** "I know I'm owed it. I just can't make myself reply."
- **Truth:** the dread is the cost, not the email. Take the dread and the task goes with it.
- **Feeling:** relief, and a little awe. The quiet of a lit candle in a dark room.
- **Tension:** an ancient, slightly eerie rite performed by a precise, auditable machine. Folklore on the surface; a ledger of every step underneath.
- **One word:** *absolved*.
- **Point of view:** an email agent should not be trusted, it should be sealed. The platform refuses, not the model.
- **Promise:** forward it once; it ends with "Absolved."
- **Personality:** solemn, kind, exact. Not spooky, not cute, not corporate.
- **Archetype:** the Caregiver with a Magician's ritual. It takes your burden; the ritual (three lines, a seal, a candle put out) makes the handover feel real.
- **Category map (captured 2026-11-27, `.apex/design/refs/`):** Pine AI (light grey, friendly sans with a green italic serif word, task box, outcome cards); Superhuman (sky photo, floating glass UI); Linear (near-black, white sans, real product); sprites.dev (lavender wash, modern serif, purple CTA, terminal). Sin-Eater stands apart with warm vellum and candlelit soot, a 17th-century ritual serif, and one drawn object: the sealed lantern.

## 2. Voice

Solemn, kind, brief, a little eerie. Short declaratives. It speaks as the Sin-Eater to the owner; to the other side it writes plain, firm, disclosed email and never pretends to be a person.

| Do | Don't |
|---|---|
| "I have eaten it." | "Great news! Your email has been processed 🎉" |
| "Say AMEN." / "Reply AMEN to send it." | "Click here to approve the AI-generated draft" |
| "Absolved." | "Task completed successfully" |
| "They tried to make me open your other sins. I couldn't: 403 from the gateway, not my judgement." | "Our advanced AI detected a malicious prompt!" |
| "Nothing yet. Forward one." | "No data available" |
| "Not this time. That address has had its practice sins for today." | "Oops! Something went wrong :(" |

- **Words we use:** sin, eat, seal, sealed computer, ledger, AMEN, absolved, asleep, woke, refused, the gateway, the other side.
- **Words we don't:** magic, AI-powered, revolutionary, seamless, demon, hell, damned, curse, skull, blood. No horror vocabulary; no hype.
- **Case:** sentence case everywhere. The three lines are the only words set in the ritual serif inside product copy (plus page titles and the wordmark).
- **Honesty:** practice is labelled "practice" wherever it appears; Overbook Air is "not a real airline"; simulated numbers are never shown as real.

## 3. Palette (OKLCH, hex fallback, contrast measured)

| Token | OKLCH | Hex | Use | Contrast |
|---|---|---|---|---|
| `--salt` | 0.988 0.006 85 | #fdfbf7 | surfaces, cards | |
| `--vellum` | 0.958 0.018 82 | #f7f0e4 | page | |
| `--vellum-2` | 0.925 0.026 80 | #f0e5d3 | sunk areas, footer | |
| `--rule` | 0.875 0.03 75 | #e2d4c1 | lines | |
| `--ink` | 0.215 0.018 55 | #201712 | text | 15.5:1 on vellum, 17.0:1 on salt |
| `--ink-2` | 0.36 0.022 60 | #463b32 | body copy | 9.7:1 on vellum |
| `--muted` | 0.5 0.026 62 | #6e6054 | secondary | 5.3:1 on vellum, 5.8:1 on salt |
| `--soot` | 0.185 0.02 48 | #1a100b | the candlelit dark | |
| `--soot-2` / `--soot-3` | 0.245 / 0.31 | #2a1d16 / #3c2c23 | raised dark surfaces | |
| `--tallow` | 0.93 0.03 85 | #f1e7d2 | text on soot | 15.2:1 on soot |
| `--tallow-muted` | 0.76 0.035 75 | #bfae99 | secondary on soot | 8.7:1 on soot |
| `--flame` | 0.8 0.15 68 | #fca942 | light itself (flame, glow, code on soot) | 9.7:1 on soot |
| `--ember` | 0.66 0.18 45 | #e86518 | decorative accent on dark only | 5.6:1 on soot; 2.95:1 on vellum (never text on light) |
| `--ember-ink` | 0.5 0.15 42 | #a63d02 | links, focus ring, accent text on light | 5.7:1 on vellum |
| `--seal` | 0.5 0.18 27 | #b32322 | the 403, wax seals | 6.4:1 on salt; salt on seal 6.4:1 |
| `--seal-ink` / `--seal-wash` | 0.42 0.15 27 / 0.95 0.03 30 | #8d1b19 / #ffe8e3 | refusal panels | 7.8:1 |
| `--absolved` / `--absolved-wash` | 0.48 0.06 155 / 0.94 0.025 150 | #41684f / #e0f0e3 | absolved, destroyed, filed | 6.1:1 on salt |
| `--waiting` | 0.55 0.1 75 | #936823 | asleep, waiting | 4.8:1 on salt |

Ratio: about 60% vellum and salt, 30% soot (the alcove, the rite band), 10% fire. Fire is light, not paint: it appears where a candle would throw light, on the primary button's glow, and on links. Seal red is reserved for refusals and wax seals; never for errors of the user's making.

Contrast computed in this session with a script (OKLCH to sRGB, WCAG relative luminance).

## 4. Type

- **Ritual serif:** IM Fell English (Google Fonts), regular and italic. The Fell types were bought for Oxford by John Fell c. 1670–1672; the earliest written account of the sin-eater is John Aubrey's manuscript of 1686–87. Same country, same generation. (Wikipedia, "Fell Types" and "Sin-eater", checked 2026-11-27.) It carries the three lines, page titles, the wordmark, and email titles. Its figures are old-style (a 1 reads like an I, a 0 like an o), so **never set ids, counts or codes in it.**
- **Product sans:** Geist 400/500/600/700. Everything you operate or read in the product.
- **Code:** Geist Mono 400/500/700, only for real machine text: sprite names, sin ids, event types, gateway responses, the 403.

| Role | Family | Size | Line height | Tracking |
|---|---|---|---|---|
| Display (home h1) | IM Fell English | clamp(2.75rem, 1.55rem + 4.1vw, 5.25rem) | .98 | −0.018em |
| Page title (h1) | IM Fell English | clamp(2.5rem, 1.6rem + 3vw, 4.25rem) | 1 | −0.015em |
| Section (h2) | IM Fell English | clamp(2rem, 1.45rem + 2.1vw, 3.25rem) | 1.02–1.05 | −0.012em |
| The three lines | IM Fell English | clamp(1.9rem, 1.4rem + 1.6vw, 2.75rem) | 1.05 | 0 |
| Lead | Geist 400 | clamp(1.0625rem, 1rem + .3vw, 1.25rem) | 1.55 | 0 |
| Body | Geist 400 | 16–17px | 1.6 | 0 |
| UI labels, buttons | Geist 500–600 | 14–15px | 1 | −0.005em |
| Numbers (tally) | Geist 500, tabular | clamp(2.4rem, 1.9rem + 2.2vw, 3.75rem) | 1 | −0.045em |
| Code chips | Geist Mono 400–500 | 12–13px | 1.45 | −0.01em |

Email: titles `'IM Fell English', 'Iowan Old Style', 'Palatino Linotype', Georgia, serif` (the web font loads where the client allows); body `-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif`; the draft to the other side in Georgia, set like a letter.

## 5. The mark

- **The sealed lantern:** a brass lantern (handle, cap, glazed body, base) holding a candle, with a wax seal on its base. It is the "sealed computer": one light, one thread, closed from outside.
- **Files:** `web/assets/mark.svg` (ink frame for light grounds), `mark-reversed.svg` (tallow frame for soot), `favicon.svg` (simplified, no seal; switches to tallow in dark tab bars), `logo.svg` / `logo-reversed.svg` (mark + outlined IM Fell wordmark), `wordmark.svg` (outlined, `currentColor`), `apple-touch-icon.png` (180), `icon-512.png`, `mark-email.png` (52, transparent, for email headers).
- **States of the drawn lantern** (`lantern()` in `src/confessor/web.ts`): *lit* (working, or waiting for your AMEN), *asleep* (small, steady flame: waiting on the other side, costing nothing), *out* (no flame, a curl of smoke: destroyed, absolved).
- **Clear space:** the height of the cap on every side. **Minimum size:** 16px (favicon form), 24px for the full mark with seal.
- **Tested** at 16, 32, 64 and 180px on vellum and soot (`.apex/design/shots` and this session's mark test). The seal drops out below 24px.
- Never: a letter in a rounded square, a skull, a cross, a gradient orb, a candle without its lantern (the seal is the point).

## 6. Imagery direction

One image language: **drawn objects in candlelight**, plus **the real product** (real ledger data, real emails).
- Drawn: flat fills with one gradient for brass and one for flame; 2.2–2.4px tallow strokes on soot; warm radial light where a candle would throw it; 2–4% grain on dark grounds. Objects: the lantern, bread and salt, the wax seal (AMEN), the snuffed candle. Hand-built SVG only.
- Product: real screens with seeded, realistic data (the practice arc). The 403 is always the verbatim gateway response.
- The **alcove**: an arched, candlelit niche (border-radius 999px on top). It frames the lantern, the feed, the sin's relic card. It is the brand's recurring shape.
- Don't: stock photos, generated people, dark terminal screenshots as hero, mermaid diagrams, purple/blue gradients, glows for their own sake, gothic horror (skulls, blood, blackletter), church iconography.

## 7. Motion

Motion is a candle: small, organic, never bouncy.
- **The orchestrated moment:** on the first screen the alcove kindles (opacity and brightness, 800ms, ease-out) and the newest feed rows arrive in a 80ms stagger. Nothing else on the page animates on load.
- **Ambient:** the flame flickers (3.8s, scale ≤4%, skew ≤1.6°, origin at the wick); the halo breathes (4.6s, opacity .85–1); smoke drifts on the out lantern. The live dot breathes.
- **Feedback:** buttons press to `scale .96` in 140ms; hover brightens 12% in 180ms; the copy button swaps its icon to a check and its label to "Copied" for 1.6s; a new live-feed row glows ember once (1.6s).
- **Easing:** `cubic-bezier(0.22, 1, 0.36, 1)`. Only transform, opacity, filter, background.
- **Reduced motion:** every animation and transition stops; the page is complete without them.
