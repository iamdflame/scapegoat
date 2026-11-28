---
name: scapegoat-design
description: Scapegoat's design system and review standard: the photographed goat, its words, colour, type, photography and video, motion, every surface (home, ritual, hijack letter, fence flow, ledger, split pages, emails, OG and video frames) and the tells to reject. Load it before building, changing or reviewing any Scapegoat UI (src/confessor/web.ts, web/assets/*), email HTML (src/confessor/mailviews.ts), brand asset, OG or card image, video frame or UI copy, even small tweaks.
---

# Scapegoat: the design system (v2, the campaign)

## The idea
Every email you dread gets its own goat on its own sealed computer. Goats eat anything, so the platform builds the fence: **you don't trust the goat's diet; you trust the fence** (Fly.io's gateway 403, DNS REFUSED, the checkpoint). The execution is **an absurd subject shot like a luxury campaign**: a deadpan white goat, photographed on a seamless cobalt studio backdrop under hard light, set in fashion-magazine type. The joke lands because the production is dead serious.

## The goat (photographic)
- One white Saanen goat with short curved horns, pale amber eyes and **sideways pupils** (real goats have them), a **yellow livestock ear tag** in its left ear printing its Sprite's name (`SIN-71BAD9-X`).
- Always deadpan: staring into the lens, chewing, unimpressed. Never cute, never smiling on purpose, never cartoon.
- Scenes (design/art/v2, generated with GPT Image 2.6 as edits of the hero so it stays the same goat; loops with Kling 4.0, first frame = last frame):
  - `hero` chewing the "REFUND REQUEST: DENIED" letter; `portrait` the same, vertical (phones)
  - `fence` chin on a white gate with a red **403** sign, the letter on the floor out of reach (the hijack)
  - `asleep` curled on straw in a cobalt stall (asleep, costing nothing)
  - `herd` three goats with yellow, orange and mint tags (the household)
  - `hills` misty dawn hills, the goat walking away, its tag left on a fence-post nail (absolved: "Gone to the hills.")
  - `eye` a macro of the sideways pupil; `page404` chewing a page that says 404
- New scenes are made the same way: an edit of `design/art/v2/hero.jpg` with the same backdrop, light and tag; record each in `design/assets.json`; encode with `node scripts/media.ts`.

## Words
- **Name:** Scapegoat. **Line:** "Feed it to the goat."
- **Ritual:** "Forward it." · "I have eaten it." · "Say AMEN." · "The fence held." · "Asleep, costing nothing." · "Absolved." · "Gone to the hills." · "Try to trick the goat." · "The goat ate this page."
- **Voice:** the goat in the first person, short declaratives, deadpan, calm, a little ceremonial. Sentence case. Never cute, never legalese, never hype.
- **Never:** sandbox, robust, seamless, leverage, AI-powered, magic. Numbers are real or absent.

## Colour
| Token | Value | Use |
|---|---|---|
| `--cobalt` | oklch(0.45 0.23 268), #2838D2 | the studio backdrop, sampled from the photographs; page grounds that meet a photo |
| `--night` | #0A0E2E | footer, verbatim band, dock, the machine's words |
| `--ink` | #0E1437 | text on white |
| `--paper` / `--mist` | #FFF / #F2F3F8 | reading surfaces |
| `--tag` | #FFD60A | the ear tag: the mark, the Copy button, AMEN, the verified quote highlight |
| `--refuse` | oklch(0.57 0.22 28) | only the 403 and REFUSED |
The photograph's backdrop and the page's cobalt are the same colour, so the goat stands in the layout. Body text: white on cobalt or night, ink on white.

## Type (self-hosted in web/assets/fonts)
- **Display:** Bodoni Moda 500, optical sizing on, tight (-0.03 to -0.04em), huge (hero up to 178px, 10.4vw). Headlines, the goat's lines, numbers in the farm sentence.
- **Text and UI:** Mona Sans (variable, wdth 75–125). Eyebrows at 112% width, caps, 0.14em tracking, used once per section at most.
- **Mono:** JetBrains Mono only for verbatim machine output (the 403 body, `EREFUSED`, checkpoint ids, Sprite names, the airline's letter).
- Emails: `'Bodoni 72', Didot, Georgia` for titles, the system sans for text.

## Shape, light, motion
- Photographs in rounded frames (24–30px) or full bleed; no card grids, no hard offset shadows, no outlined pills, no glassmorphism, no gradient washes, no icon-in-a-circle.
- The mark is the ear tag (`web/assets/mark.svg`), tilted -8°.
- Motion: Lenis smooth scroll on the home page; the hero headline rises line by line once fonts load; loops play only in view and never under reduced motion or Save-Data; the ritual's stage cross-fades photo, loop and phone as each step crosses the middle of the screen; the Copy button takes bites out of the address. Animate transform and opacity only.

## Signatures (keep them; they are what the jury remembered)
- **The goat in front of the headline.** On desktop with WebGL, the hero sets a giant "Feed it to the goat." and a canvas (`[data-key]`) draws only the goat over it: a shader keys the studio cobalt (#2838D2) out of the hero's own frames (the video while it plays, else the still), so the motion stays in sync. Without WebGL, or on phones, the earlier layout stands. Ultrawide windows show the whole photograph anchored right.
- **The type behind the fence.** In "Try to trick the goat", the headline runs behind the gate: `fence-cut-*.webp` is the fence still keyed off its backdrop (ffmpeg chromakey), laid exactly over the still.
- **The film** (video/film.ts): a card in the hero (`[data-film]`) opens it full screen (`[data-filmbox]`), and `/film` is its own page. Re-render with `node video/film.ts` (or `--mix` for sound only).

## Surfaces
- **Home:** video hero (headline, the address pill with Copy, Watch one live, Try to trick the goat, the live line) → the ritual (six steps, sticky stage with the photo and a phone showing the real `mailviews` emails) → Try to trick the goat (fence photo with the headline on its empty half, the airline letter form, the platform's last answers verbatim on night) → the fence as a flow (Confessor, pens, gate, open roads and refused ones) → the herd (household) → the farm, live (one sentence with live numbers, the ledger list, the practice form) → footer (the giant cropped wordmark). The dock keeps the address one tap away after the hero.
- **Ledger:** a photo band for the goat's state (hero awake, asleep, fence after a refusal, hills when gone), then the swinging ear tag and facts, and the timeline; the refusal is a red 403 sign with the tries verbatim.
- **Split pages** (practice sent, watching, 404): photograph left, one message right.
- **Phone:** the hero is headline, then the goat square, then the address; the ritual stacks each step with its photo and phone; bands put the photo above the text; the dock sits at the bottom.
- **Emails:** a 560×200 photograph of the goat at that moment (`web/assets/email/*.jpg`, chosen by title in `artFor`), the tag and wordmark, the serif title, the draft as a letter, the verified quote in tag yellow, AMEN as the one action, the 403 as a red sign.

## Keep
The hooks the live script and the tests use: `#live`, `#recent`, `#pulse-text`, `#addr`, `#addr-hero`, `data-key`, `data-film`, `data-filmbox`, `data-raw`, `data-screen`, `data-k`, `data-stat`, `data-plural`, `data-copy`, `data-hijack-*`, `data-visitor-*`, `data-serves`, `data-loop`, `.ledger-head .badges`, `.ledger-grid`, `.events > li`, the `/api/*` shapes, and the ledger's `?upto=` and `?live=1`. Grep `test/` and `web/assets/site.js` before removing any id or `data-` attribute.

## Review
- The craft floor: `C:/Users/Dflame/.claude/skills/studio/references/craft.md`.
- Reject on sight: text over the goat or the gate (keep type on the empty backdrop), a cute or cartoon goat, a different goat, the five AI clusters, the rivals' looks (Probate's near-black and gold serif, Everett's cream and stat tiles, Airlock's console of pills).
- Done means: shot at desktop and phone, with real scroll (sticky stages) and looked at; no console errors; Lighthouse performance and accessibility 90+; keyboard and reduced motion work; the hero video plays in WebKit.
