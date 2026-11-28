---
name: scapegoat-design
description: Scapegoat's design system and review standard: the goat, its words, colour, type, fences, motion, every surface (home, ledger, watch, hijack box, emails, OG and video frames) and the tells to reject. Load it before building, changing or reviewing any Scapegoat UI (src/confessor/web.ts, web/assets/*), email HTML (src/confessor/mailviews.ts), brand asset, OG or card image, video frame or UI copy, even small tweaks.
---

# Scapegoat: the design system

## The idea
Every email you dread gets its own goat on its own tiny farm. Goats eat anything, so the platform builds the fence. **You don't trust the goat's diet; you trust the fence.** That is "platform, not model" as a farm joke: the goat can be fooled; the fence (Fly.io's gateway 403, DNS REFUSED, the checkpoint) holds. Every surface shows one goat per email, and the fence holding.

## The goat
- A white Saanen goat drawn in a deadpan skate-graphic line (think Krooked or Polar): a confident, slightly wobbly ink line, flat fills, no gradients, nothing cute.
- **Sideways pupils** (horizontal rectangles): the shiver. Never big round eyes, never a smile, never blush.
- **One yellow ear tag** printing its Sprite's real name in capitals (`SIN-71BAD9-X`): one sealed computer per email, on its ear. In a shared house the tag colour says whose email it is.
- 32 px silhouette: horns, beard, a yellow dot. Test it at 32 px before shipping any goat.
- States: chewing (3–4 frames, `steps()` at 6 fps); eaten (one blink); asleep in its barn (eyes shut); leaning at the fence (the hijack); gone to the hills (it walks off; the tag stays on a nail).
- It never screams, never eats outside its fence, never touches another farm.

## Words
- **Name:** Scapegoat. **Line:** "Feed it to the goat."
- **Ritual:** "Feed it to the goat." (forward) · "I have eaten it." (the draft) · "Say AMEN." · "Try to trick the goat." (the hijack box) · "The fence held." (the refusal) · "Back to checkpoint v2, before it read a word." (the rollback) · "Absolved." · "Gone to the hills." (the computer destroyed).
- **Voice:** the goat speaks in the first person, short declaratives, deadpan, calm, a little ceremonial. Never cute, never legalese, never hype. Sentence case.
- **Use:** forward, eaten, sealed, fence, refused, absolved, your email, their reply. **Never:** sandbox, robust, seamless, leverage, AI-powered, magic.
- Numbers are real or absent: the $412.60 practice refund is real on the stand-in and on the practice ledger; never invent counts, users or quotes.

## Colour (screenprint)
| Token | Value | Use |
|---|---|---|
| `--cobalt` | `#2B3FE0` (and lighter tints for farm layers) | the ground |
| `--paper` | `#FFFFFF` | the goat, text on cobalt, email bodies |
| `--ink` | `#0E1437` | text on white; the goat's line |
| `--tag` | `#FFD60A` | ear tags, the verified quote highlight, one action |
| `--refuse` | `#D91E18` | only the 403 / REFUSED signs |
Define them as OKLCH tokens. Body text: white on cobalt or ink on white (check 4.5:1); yellow on cobalt only for large text and marks. Dark mode is the same farm at night (deeper cobalt), designed, not inverted.

## Type
- **Display:** Tanker (Fontshare, free), huge and tight, a deliberate leap from body size.
- **Body and UI:** Schibsted Grotesk (Google Fonts), 16–18 px, 1.5–1.6 line height.
- **Mono** only for verbatim machine output (the 403 body, `EREFUSED fly.io`, checkpoint ids, commands). Never for labels or eyebrows.

## Shape, texture, light
- Die-cut sticker shapes. Every container is edged by a drawn **post-and-wire fence** (SVG), never a rounded card with a grey shadow.
- Flat screenprint colour, 2–4% halftone grain, 1 px misregistration on the goat and the display type.
- No glassmorphism, no gradient washes, no emoji, no icon-in-a-pastel-circle.

## Motion
- One orchestrated moment: the hero's chew, the letter gone, "I have eaten it.", one blink.
- The goat moves in `steps()`; the cut-paper farm layers parallax gently.
- The glitch (a datamosh or a hard cut) happens **only** at the refused hijack.
- Reduced motion: the still goat, the letter already eaten, no parallax. Animate only transform, opacity and filter.

## Surfaces
- **Home, first screen:** a giant goat head on cobalt, cropped big, sideways pupils, chewing a letter headed "Your refund request: denied"; "Feed it to the goat." at display size; the won outcome visible ("$412.60, refunded in full", from the practice arc); the actions: the forward address, watch one live, try to trick the goat.
- **Meet the herd (the everyday, the household):** a row of tagged farms, each a kind of dreaded email (a refund, a landlord's deposit, an insurer's claim, the reply you owe your sister), with whose it is.
- **Try to trick the goat (the hijack box):** the visitor writes the other side's reply on a letter and posts it; the goat leans toward the other farms; the fence sign prints the real 403 body, the gate prints `EREFUSED fly.io`, and the farm rewinds: "Back to checkpoint v2, before it read a word."
- **The ledger (`/s/:id`):** the fence posts carry the events with their real values (born, sealed and read back, checkpoint, asleep in its barn, Jev's readings with probabilities, restored, gone to the hills, filed in Box). Live updates in place.
- **Phone:** the eyes and the tag fill the top of the screen; the herd becomes one long field; the fence turns vertical as the ledger's spine. Tap targets at least 44 px; no horizontal scroll.
- **Emails (`mailviews.ts`):** email-safe tables and inline styles; a cobalt band with the goat's head (PNG); white body; the verified quote highlighted in tag yellow with its source; "Reply AMEN" as the one instruction; the 403 in a red fence-sign block. No web font is assumed (Schibsted then Arial).
- **OG, gallery card, README hero, video frames:** the goat's head on cobalt, the tag, "Feed it to the goat."

## Keep
The hooks the live script and the tests use: `#live`, `#recent`, `data-k`, `data-hijack-*`, `data-visitor-outcome`, the `/api/*` shapes, and the ledger's `?upto=` and `?live=1`. Grep `test/` and `web/assets/site.js` before removing any id or `data-` attribute.

## Review
- The craft floor: `C:/Users/Dflame/.claude/skills/studio/references/craft.md`.
- Reject on sight: the five AI clusters, the tells, the rivals' looks (Probate's near-black with a gold serif, Everett's cream with stat tiles, Airlock's console of pills), the SaaS card kit, a cute goat.
- Done means: shot at desktop and phone and looked at; Lighthouse performance and accessibility 95+; no console errors; keyboard and reduced motion work.
