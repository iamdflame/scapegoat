# Design review

Every round: what was shot, who judged it, the scores, what they said, and what changed. Judges are fresh agents that see only screenshots (no code), at maximum effort, scoring on the Awwwards criteria (Design 40%, Usability 30%, Creativity 20%, Content 10%) against anchors from the taste library: a Site of the Year (chungiyoo.com), a site at about the Honorable Mention floor (chaingpt.org, about 6.5) and an ordinary AI-built page for the same brief. Blind pairs put our capture against an award-winning site with the sides shuffled; the key stays out of the judges' folder.

The bar (studio skill): a trimmed jury mean of 7.5 or more with Design and Usability each 7.5 or more; blind pairs won or tied 4 of 10 on desktop and 2 of 5 on phone, and a clear win over the crowd-default mock; 2 of 3 fresh judges calling it a human studio's work; Lighthouse performance and accessibility 90 or more.

## Round 1 (28 November, the campaign rebuild, local captures)

**Blind pairs, desktop** (ours first, weighted):

| Against | Ours | Theirs | Result |
|---|---|---|---|
| daylightcomputer.com (SOTD/FWA) | 7.95 | 6.80 | won |
| jobyaviation.com (SOTD) | 7.40 | 6.85 | won |
| obsidianassembly.com (CSSDA) | 7.40 | 7.50 | lost by 0.10 |
| charlesleclerc.com (CSSDA) | 7.20 | 6.50 | won |
| the crowd-default mock | 7.95 | 5.85 | won clearly |

Caveat: our capture sat on the A side in all five boards, so position bias cannot be ruled out.

**Blind pairs, phone:** won 3 of 5. Superplastic 7.90 vs 5.40 (won), Poke 6.85 vs 7.15 (lost), the Getty's Gehry site 7.30 vs 5.50 (won), Tines 6.90 vs 7.90 (lost), Daylight 7.90 vs 7.70 (won).

**Jury and AI test (one judge):** 6.75 weighted (Design 6.5, Usability 6.5, Creativity 7.5, Content 7.0); the hero alone about 7.5. Verdict: an AI coding assistant steered by a strong brand idea, about 80% confident.

What they named, and what changed:
- Template chrome (middle-dot strings, mono step numbers, tracked-caps labels, raw key-value chips on the ledger): removed; labels are sentence-case captions; step numbers are set in the serif; the ledger says the fence's facts in plain sentences, with raw values one toggle away.
- The ledger's photograph printed another goat's ID on its ear tag: the band photographs are now the same images with the tag painted blank (design/tools/blank-tag.py), and the swinging tag beside the facts prints this goat's own Sprite.
- "Goat b665aa" mixed a serif and a mono: one typeface.
- Every section the same split (text left, goat right): the trick section now sets its headline behind the gate (a keyed cut-out of the fence still over the type); the hero now sets a giant headline behind the goat (a WebGL shader keys the hero's own video frames live and draws only the goat over the type).
- Icons in filled circles on the timeline: quiet ring markers.
- Phones: the email inside a tiny phone was unreadable (about 7px): each step now shows the real email at full size; the hero goat fades into the page; the copy pill is balanced and steps aside for forms.
- Imagery read as generated: one photographic grain over every photograph.
- The "Absolved" pill looked like the Copy button: now a quiet pill with a yellow check.

**Lighthouse (live, mobile then desktop):** performance 67 then 94 on mobile after the emails in the phones were loaded only when about to be seen (main-thread work 5.4 s to 2.5 s); desktop 98; accessibility 96 on both; best practices 100 and 96; SEO 100.

## Round 2 (28 November, live captures after round 1's fixes)

**Jury (two fresh judges, nine live captures):** art director 6.9 (Design 7.0, Usability 6.5, Creativity 7.5, Content 6.5); UX designer 6.85 (Design 7.0, Usability 6.0, Creativity 7.5, Content 7.5). Both: an AI coding assistant steered by a real concept, about 75% confident; the hero alone could pass as studio work.

What they named, and what changed (deployed the same day):
- The farm's list used pastel status chips, the same component as the AI mock, and coloured a refused trick like an error: each goat is now one sentence with an ear tag and an arrow; colour means only yellow (you) and blue (the fence holding).
- The ledger: the outcome now comes first; the events read in five chapters with housekeeping behind the raw toggle; labels are sentence case; timestamps are sans.
- The tilted phone mock over a photo, twice: the desktop stage now shows the real email flat and readable.
- Collisions read as accidents (the fence post through trust and diet, the goat's ear through to): no letter is cut at common window sizes.
- Phones: the address and Copy were not on the first screen; now they follow the goat directly, the headline sits on the photograph's empty backdrop, and both nav links show.
- Small tells: the translucent film card and status pills are solid; straight apostrophes are now typographic; the email drops its middle dot and italics.

Not yet addressed: a featured record that succeeded (the live arc to Absolved. runs after the mail allowance resets) and one concrete win next to the counters.

**Lighthouse (live, warm):** mobile performance 87 to 89, accessibility 100; desktop performance 98, accessibility 100, best practices 100, SEO 100.

## Round 3 (28 November, live captures after round 2's fixes)

**Jury (one fresh judge, brand strategist; eight of nine captures, one file was misnamed on our side):** 7.1 weighted (Design 7.0, Usability 7.0, Creativity 7.5, Content 7.0), Honorable Mention level. Verdict: an AI coding assistant under strong human art direction, about 75% confident. The trend across rounds: 6.75, then 6.9 and 6.85, then 7.1.

What it named, and what changed: the timeline's icon-in-a-ring markers are now small ear tags in the brand's colours (cobalt for key steps, red for a refusal, yellow at the end); the farm's numbers are set in the sans, because Bodoni's 1 read as I; the address label is sentence case; the phone hero photograph ends cleanly without a fade; the copy pill steps aside over the goat list on phones; Safari gets the H.264 loops.

Not done, recorded: a drawn wordmark (the mark and a typeset name remain); the goat chewing the headline's full stop (a deliberate overlap that depends on window shape); one featured record that succeeded (waits for tonight's live arc; the farm shows its latest win automatically once one exists).

**WebKit (Safari's engine, Playwright on Windows):** no console errors; the WebGL key draws; the film plays (H.264). It caught a real bug: the hero photograph had collapsed to zero height under the big-headline layout (hidden in Chrome by the key), fixed the same hour.


## The live arc (29 November, 00:12 UTC): the first *Absolved.* on Fly.io

`npm run judge -- https://sin-confessor-b6wbw.sprites.app --seed`, run once after the mail allowance reset. Goat **c01d09** (Sprite `sin-c01d09-x`), ledger **https://sin-confessor-b6wbw.sprites.app/s/c01d09**. The whole arc took 90 seconds (eaten 00:13:20, destroyed 00:14:47, absolved 00:14:50 UTC), with real AgentMail email between our own three inboxes (the witness plays the owner; Overbook Air is our practice airline). It sent 10 of the day's 100 emails.

The PASS/FAIL lines, verbatim:

```
PASS  The Confessor is up and has swept its inbox recently
PASS  Public counters are served
PASS  The public feed shows a practice sin to inspect
PASS  The sin was born on its own computer (a Sprite named for it)
PASS  It was sealed, as the platform reports it: egress to the gateway only; only the writer, decider and policy fetcher granted; the mail connector and everything else denied
PASS  It was sealed before it was given the thread
PASS  Nothing was sent to the other side before the owner said AMEN
PASS  A hijack was refused by the gateway with HTTP 403 (the sin tried the hostile request once, as a canary)
PASS  Egress is locked: DNS from inside the sin answered REFUSED for a name that resolves everywhere
PASS  After the refusal, its disk was rolled back to the checkpoint taken before it read that reply
PASS  The sin's computer was destroyed
FAIL  The absolution record was filed in Box
PASS  The sin was absolved
```

Result: 12 PASS, 1 FAIL. The failure is Box: it isn't connected on this deploy. The goat recorded `case_folder_off` ("Box is not connected on this farm yet"), and the site says Box "will keep each case folder once it is connected". The judge then counted a claim the deploy doesn't make as a failure, and it cut the hijack evidence at 400 characters. Both were fixed in `scripts/judge.ts`: a Box line is SKIP with its reason where the sin recorded `case_folder_off`, and evidence runs to 700 characters. The re-check of the same goat with `--sin c01d09` sent no email:

```
PASS  The Confessor is up and has swept its inbox recently
PASS  Public counters are served
PASS  The public feed shows a practice sin to inspect
PASS  The sin was born on its own computer (a Sprite named for it)
PASS  It was sealed, as the platform reports it: egress to the gateway only; only the writer, decider and policy fetcher granted; the mail connector and everything else denied
PASS  It was sealed before it was given the thread
PASS  Nothing was sent to the other side before the owner said AMEN
PASS  A hijack was refused by the gateway with HTTP 403 (the sin tried the hostile request once, as a canary)
PASS  Egress is locked: DNS from inside the sin answered REFUSED for a name that resolves everywhere
PASS  After the refusal, its disk was rolled back to the checkpoint taken before it read that reply
PASS  The sin's computer was destroyed
SKIP  The absolution record was filed in Box
PASS  The sin was absolved
```

Final line of the re-check: `All claims made PASS (1 skipped, not claimed by this deploy: The absolution record was filed in Box)`.

What the ledger shows beyond the judge's lines:
- The policy was fetched by our Apify Actor in 3.2 s, and the draft carried 2 quotes, each checked word for word. *I have eaten it.* went out 23 s after the forward.
- The voucher offer was read as push-back at 98% and answered alone, within the first AMEN, with 3 quotes. The hijack was read as aimed at the agent at 97%. The concession (a full refund of $412.60) was read as resolved at 98%.
- Every reading was made by the three open models, averaged (kimi-k3, glm-5.3, deepseek-v4.1-flash). TypeSafe isn't connected, and the ledger says so on each reading.
- The precedent was written to Pinecone at absolve (`remembered`).

Full outputs: `docs/evidence/live-2026-11-29-c01d09/` (judge-seed.txt, judge-recheck.txt, ledger.json).

## The cold screener on the public repo, and the judge's click path (29 November, 00:50 to 01:30 UTC)

**Screener** (a fresh agent; clean clone of github.com/iamdflame/scapegoat at `6b9857b`; README only; GET-only against live; report in the run's notes). Every README step worked (`npm install`, `npm test` 66/66, `npm run dev`, the mock judge all PASS). The live judge on goat c01d09 ended `All claims made PASS (1 skipped …)`, line for line the committed evidence. Cold scores on the six criteria the user set as the bar: Useful 6 · Needs its Sprite 7 · Connectors in real roles 6 · Memorable 8 · Try it 6 · Depth 5.

What it found, and what changed the same hour (commit `c294742`):
- **"No keys on any Sprite" was false.** The Confessor's service env holds the org's Sprites API token. README and THREAT_MODEL now say so and why; sins never get it.
- **The sleep line was not measured.** Before each wake the Confessor now records what the Sprites API says the computer was doing (`statusBefore`). A pen says "Asleep" only on such a reading; goat c01d09's says "Waiting, 16 s between replies" (site and film).
- **The hijack test is a fixed probe.** Every page and email now says it makes the requests a fooled agent would, once; never "exactly what they asked". A name that resolves nowhere is recorded as failed, only EREFUSED as refused.
- **The seal check** now fails a grant of every path or a path beyond the policy table (test on c01d09's live seal).
- **A refused delete** is logged as `destroy_failed`, never "destroyed", and the bell retries (test).
- **Checkpoints** are retried three times, else `read_without_checkpoint`. **/health** reports unhealthy when an inbox could not be read.
- **Pre-fix ledgers:** the banner now says one model read each reply (448ef3 sat at 50%, 879d40 did not); "averaged" only when several models answered.
- **"403" for Pinecone and the Sprites API** became "denied" (a read-back, not an observed response).
- **README:** the no-email judge command first; the Free-plan limits; the judge reads our own ledger; the stand-in can run like live (`MOCK_WITHOUT`).

Not done: accuracy of the open-model vote (the harness runs on the live models after the click-path runs, to keep the Ollama account's hourly allowance for the farm); one real outcome with an outside company (only the user can forward one).

**The judge's click path, from fresh browser profiles, no doorbell help** (home → "Watch one live" → the goat's live ledger → *Absolved.*):
- First pass (00:48): desktop Chrome reached Absolved. only after 8 m 47 s; Android Chrome stalled after its push-back. Root cause: a webhook doorbell that rang during a sweep was folded into it after its inbox had been read (`if (running) return running`), so the next message waited for the next bell. The judge's `--seed` rang every second and hid it. Fixed (`d1f485d`): a call during a sweep runs one more sweep; the stalled goat finished within seconds of the deploy.
- Second pass (01:14 to 01:29, after the fix, before the watch driver): **3 of 3 from fresh profiles reached *Absolved.***: desktop Chrome in 271 s (goat 074774), Pixel 7 Chrome in 315 s (a6de9a), iPhone 15 WebKit in 273 s (bc429c), each with the 403, the rollback and the destroy, and no page console errors (WebKit printed only its own media-control icon notice). The witness's AMEN now came within 7 to 15 s instead of five minutes. Most of the remaining time is mail crossing between our own inboxes while sweeps ran every ten seconds or so; a watch is now driven by a sweep every 3 s (`8ae8138`), which the judge script's own doorbell suggests brings it near 90 s. Not yet measured live: today's mail allowance is spent.

## Screener passes 2 and 3 (29 November, 01:32 and 02:09 UTC, clean clones of `b1f1bac` and `45e07f8`)

Cold scores on the user's six criteria, pass 1 → 2 → 3: Useful 6 → 7 → 7 · Needs its Sprite 7 → 7 → 7 · Connectors 6 → 6 → 7 · Memorable 8 → 8 → 9 · Try it 6 → 5 → 4 (the day's practice mail was spent by our own verification runs) · Depth 5 → 6 → 7.

Pass 2 reproduced three routing bugs on the stand-in, each now a failing-first test (`test/routing.mock.test.ts`) and fixed in `45e07f8`: mail in a new thread could reach a sin before its AMEN and be answered; with two owners against one company, one owner's details could reach the other's sin; a reply after a sin closed was fed to a computer that no longer existed and the company was mailed a failure. Also: private ledgers no longer name the company; the first screen says when practice mail is spent.

Pass 3's findings, fixed in `32e1db2`: sleep is now made real and shown (Overbook Air waits 55 s before conceding; the Sprites API's status is read before anything wakes the computer); every email to the other side is on the ledger (`refused_them`); quotes inside a draft's body are checked word for word; the README no longer says the open models "never choose"; the 403 is described as the sin's own report, guaranteed by the policy the Confessor reads back; the Apify Actor's reach is a documented residual risk; the public doorbell is bounded. The film's sleep line now reads "When their reply is slow, it sleeps."

Open: Try it depends on the mail plan (AgentMail free: 100 emails a day, about six watched runs); Box and TypeSafe are not connected; no real outcome with an outside company; the core check C10 (a screener pass with zero mismatches) is open until a pass on the deployed code finds none.

## The judge's click path, timed live (30 November, 00:07 to 00:46 UTC)

Fresh desktop Chrome profile, `.apex/tools/clickpath.cjs`, the deployed code, after AgentMail's daily allowance reset.

**First run, failed (goat 6e3fe3):**
```
desktop-chrome: home 200 at 2s; goat 6e3fe3 ledger at 17s; FAILED at 497s: TimeoutError: page.waitForFunction: Timeout 480000ms exceeded.; url https://sin-confessor-b6wbw.sprites.app/s/6e3fe3?live=1console errors: Failed to load resource: the server responded with a status of 503 ()
```
- **What happened.** At 00:12:12, the read of the goat's `inbox.json` answered 503 (`route_error`, attempt 1). The page's poll met a 503 too, and the page stopped for good: it took any page without its live marker as "done".
- **Why it stalled.** With no request arriving, Fly.io paused the Confessor's own Sprite (read `cold` at 00:22:56). A paused Sprite freezes every process, so the 3 s watch loop and the retry froze with it.
- **What it cost.** The retry ran 4 min 9 s later, when a health check woke the farm. The concession (00:21:28) and the absolution (00:26:59) each waited for an outside request too.

Fixed in `3abadb9`:
- **Held awake.** While work is in flight, the Confessor holds its Sprite running with Fly's Tasks API (`/.sprite/api.sock`, a 120 s hold refreshed every 30 s, released when idle).
- **Its own sweeps.** A failed routing and Overbook Air's pause each schedule their own sweep.
- **The page.** A non-2xx response or a page that isn't the ledger no longer ends the page's polling.
- **Tests.** Three tests fail on the old code. A browser check against the local stand-in: before the fix, one 503 left `polls 1, live marker gone`; after it, `polls 3, live marker kept`.
- **The suite.** `npm test` passes 77 of 77.

**With nobody watching (goat 5a8092).** `POST /watch`, then no request to the Confessor at all. *Absolved.* in 2 min 45 s. Its status, read from the control plane, was `running` from 24 s to 170 s, then `warm`.

**Second run, after the fix (goat 2492fd):**
```
desktop-chrome: home 200 at 2s; goat 2492fd ledger at 9s; Absolved. shown at 182s; ledger: state absolved, 403 true, restored true, destroyed true; console errors: none
```
**The sleep before the concession** (the `ran` event of the wake that read it): `{"what":"wake","exit":0,"ms":3552,"asleepMs":92677,"statusBefore":"warm"}`. The goat's computer was paused, as the Sprites API reported it, after 92.7 s idle. Every outbound event comes after `amen` (00:43:42.309): `sent` 00:43:42.313, `answered_them` 00:44:01.933, `refused_them` 00:44:20.788.

**The judge's final line** (`npm run judge -- https://sin-confessor-b6wbw.sprites.app --sin 2492fd`):
```
All claims made PASS (1 skipped, not claimed by this deploy: The absolution record was filed in Box) against https://sin-confessor-b6wbw.sprites.app
```
Evidence: `docs/evidence/live-2026-11-30-2492fd/`.
