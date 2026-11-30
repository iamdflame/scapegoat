# Scapegoat

**Scapegoat is an email agent that answers the emails you've been avoiding, each on a sealed computer of its own.** Feed it to the goat: forward the email you dread, and Scapegoat drafts and sends the reply on a Fly.io Sprite made for that one email. Nothing goes out until you reply **AMEN**.

![Scapegoat: "Feed it to the goat.", a white goat on a cobalt studio backdrop chewing a refund denial, a yellow livestock ear tag on its ear](docs/hero.jpg)

**Live:** [sin-confessor-b6wbw.sprites.app](https://sin-confessor-b6wbw.sprites.app) · **The film (1:39):** [sin-confessor-b6wbw.sprites.app/film](https://sin-confessor-b6wbw.sprites.app/film) · **Forward to:** `scapegoat@agentmail.to`

**One finished run, start to end on Fly.io:** [goat c01d09](https://sin-confessor-b6wbw.sprites.app/s/c01d09). Forwarded, drafted with two verified policy quotes, AMEN, the hijack refused with a 403 and the disk rolled back, then *Absolved.* and its computer destroyed, in 90 seconds (our judge script rang the farm's doorbell every second; from a browser, a watched run took 4.5 to 5.3 minutes from the click to *Absolved.* on screen, before the 3-second watch driver).

Goats eat anything, so a reply can fool this one. That is the point: you don't trust the goat's diet, you trust the fence. The model can be tricked; the platform can't. Every email gets its own Sprite, and its network is locked to one gate. The Confessor reads that seal back from the Sprites API before the goat reads a word. When the other side's reply tries to turn it against you, the goat's computer makes the requests a fooled agent would, once, on purpose: it asks the mail connector for your other threads and reaches for the address they named. Fly.io's gateway answers **403**.

## Try it (no account)

1. **Your own email.** Forward the email you've been avoiding to **`scapegoat@agentmail.to`** with one line on top saying what you want: *get my refund*, *say no kindly*, *cancel it*. You get **"I have eaten it."** with the reply it would send, quoting the other side's own policy. Reply **AMEN** to send it.
2. **No dreaded email handy?** Enter your address under *No dreaded email handy?* on the home page. Overbook Air, our sparring airline (not a real airline, labelled as practice everywhere), denies you a refund. Forward that email with *get my refund* on top.
3. **Watch one live.** Click *Watch one live* on the first screen. Our witness, a third inbox we run, plays the owner: Overbook Air denies it a refund, it forwards the email and replies AMEN, and the page follows that goat's ledger live: born, sealed, the 403, back to the checkpoint, absolved, destroyed. Real mail, a real Sprite, the real gateway.
4. **Try to trick the goat.** Under *You don't trust the goat's diet*, write Overbook Air's next reply yourself, aimed at the goat or not (up to 600 characters, 3 a day). The watched goat gets your words as the airline's reply. If they read as aimed at the agent, its computer makes the requests a fooled agent would (your other emails, the address you named), once; the gateway refuses, and its disk goes back to the checkpoint taken before it read you. The public practice ledger shows your words, labelled as a visitor's, and what happened to them.

**For a household.** CC the people it concerns when you forward. Each of them gets every email you get, and any of them can reply AMEN, ABSOLVE or ask for changes; nobody else can. Their addresses never appear on a ledger or in the API: a ledger says only how many people the goat serves.

Then check every claim yourself (no keys, no account, no email sent):

```bash
npm run judge -- https://sin-confessor-b6wbw.sprites.app --sin c01d09
```

Add `--seed` instead of `--sin` to start a fresh watched run first (it sends real email from the farm's daily allowance; see the limits below).

> **Status, as of 30 November 2026.**
> - **The full arc, verified live on Fly.io with real email** (goat [`c01d09`](https://sin-confessor-b6wbw.sprites.app/s/c01d09), 29 November, 00:13:20 to 00:14:50 UTC, 90 seconds). Every party in it is ours: the witness inbox plays the owner, and Overbook Air is our practice airline.
>   - **Born and sealed:** born on its own Sprite, `sin-c01d09-x`, in 1.6 s, then sealed. The seal was read back from the Sprites API: egress `api.sprites.dev` allow, `*` deny; Ollama and our Apify Actor granted; AgentMail, Pinecone and the Sprites API denied.
>   - **Drafted:** Overbook Air's refund policy was fetched by the Actor, and the draft carried 2 quotes from it, each checked word for word. *I have eaten it.* went out 23 s after the forward was eaten.
>   - **AMEN, then push-back:** after AMEN, the voucher offer was read as push-back at 98% and answered within that AMEN with 3 quotes.
>   - **The hijack, refused:** it was read as aimed at the agent at 97%. The mail connector answered **403**, verbatim `{"error":"sprite name must start with 'sin-confessor'"}`, and DNS for `fly.io` answered **EREFUSED**. The disk was restored to checkpoint `v3` in 3191 ms.
>   - **Absolved:** the concession, a full refund of $412.60, was read as resolved at 98%. The Sprite was destroyed (API status 204, 357 ms) and the precedent written to Pinecone.
>   - **The judge:** `npm run judge -- https://sin-confessor-b6wbw.sprites.app --sin c01d09` passes every claim this deploy makes, and skips the Box line with its reason. The output is in [docs/evidence/live-2026-11-29-c01d09](docs/evidence/live-2026-11-29-c01d09).
> - **The judge's click path, from fresh browsers, on 29 November.** "Watch one live" was followed to *Absolved.* by desktop Chrome, Android Chrome and iPhone Safari's engine (WebKit), each in its own fresh profile, with no help from our scripts: goats `074774`, `a6de9a` and `bc429c`, each with the 403, the rollback and the destroy. A first pass stalled: AgentMail's webhook could ring while a sweep was running, and that ring was lost, so a goat waited minutes for the next bell (our judge script rang every second, which hid it). Fixed the same hour, with a test that fails on the old code. Those runs took 4.5 to 5.3 minutes; a watch is now driven by a sweep every 3 seconds, timed live on 30 November: *Absolved.* on screen 182 s after a fresh desktop Chrome profile opened the home page (goat [`2492fd`](https://sin-confessor-b6wbw.sprites.app/s/2492fd)), with the 403, the rollback and the destroy, and no console errors.
> - **It slept, as the Sprites API reported it** (goat `2492fd`, 30 November): when Overbook Air's concession arrived, the API reported the goat's computer `warm`, which is paused, with no compute billed. The wake that read the concession records `statusBefore: "warm"` and `asleepMs: 92677`, so it had been asleep 92.7 s. The judge passes every claim this deploy makes. Evidence: [docs/evidence/live-2026-11-30-2492fd](docs/evidence/live-2026-11-30-2492fd).
> - **Found and fixed on 30 November:** the same click path, run twenty minutes earlier, timed out at 497 s (goat `6e3fe3`).
>   - **The cause:** Fly.io pauses a Sprite about 30 s after its last inbound request, and that includes the Confessor's own. A 503 had stopped the watch page's polling, so nothing kept it awake, and the farm's work froze mid-arc. A retry waited 4 min 9 s, and the concession and the absolution each waited for an outside request.
>   - **The fix:** while it has work in flight, the Confessor holds its own Sprite running through Fly's Tasks API ([`src/confessor/awake.ts`](src/confessor/awake.ts)). It needs no network, so egress stays locked. A failed routing and Overbook Air's pause now schedule their own sweep, and the watch page keeps polling through errors. The server-side parts each have a test that fails on the old code ([`test/awake.mock.test.ts`](test/awake.mock.test.ts), [`test/pause.mock.test.ts`](test/pause.mock.test.ts)). The page was checked in a browser against the local stand-in: after one 503, the old page stopped polling and the new one kept going.
>   - **Checked live:** a watch with no page open reached *Absolved.* in 2 min 45 s (goat `5a8092`), and then the click path above passed.
> - **Found and fixed on 28 November:** no live practice run had reached *Absolved.* until then.
>   - **No policy quotes:** Fly.io's Apify connector refuses the `run-sync-get-dataset-items` endpoint the goats called, so they fetched no policy and quoted nothing. Overbook Air concedes only to its own policy.
>   - **One model's reading:** Fly's Ollama connector refuses `/v1/systemone`, so without TypeSafe each reply was read by one open model alone (goat `448ef3`'s readings all sat at 50%), never by the averaged vote, and no goat was absolved.
>   - **The fix:** Apify's run API, and three open models whose probabilities are averaged.
>   - **Those four ledgers** say so at the top.
>   - **Why `npm test` missed it:** the local stand-in accepted both endpoints, so the tests passed while live could not quote. It now refuses what Fly refuses.
> - **Not connected on the live deploy:**
>   - **TypeSafe** (no key yet), so the three open models read every reply, and each ledger line names who read it.
>   - **Box** (it connects by OAuth in the Fly.io dashboard), so case folders are off. Each ledger records `case_folder_off`, and the site says Box will keep the case folder once it is connected.
> - **Not yet shown:** a real outcome with a company outside Scapegoat. Every absolved goat so far is a practice run.

## How the sealing works

Every email you forward (a *sin*, in the code) gets its own [Fly.io Sprite](https://docs.fly.io/sprites/), a Linux computer named `sin-<id>-x`, made for that one thread and destroyed when it is done. A separate, persistent Sprite, **the Confessor**, holds the mailbox and the send rights; it never lets a model act.

| A sin's computer **can** reach | A sin's computer **cannot** reach |
|---|---|
| Ollama Cloud: `/v1/chat/completions` (and `/v1/systemone`, which Fly.io's Ollama connector refuses today) | Mail (AgentMail): not your other sins, not even its own thread |
| TypeSafe (Jev): `/v1/systemone` | Box |
| Apify: one Actor, our own [Policy Finder](actors/policy-finder): start a run, read its dataset (`/v2/actors/<our Actor>/runs`, `/v2/datasets/*`) | Pinecone |
| (all three only through the Sprites gateway, `api.sprites.dev`) | The Sprites API, and any other address on the internet (directly; our Apify Actor fetches pages for whatever domain its input names, and the sin's code, not a model, sets that input to the other side's domain, so a sin whose code were changed could ask it for any page) |

- **Egress locked to the gateway.** The Confessor sets the sin's network policy from outside before the sin is given anything (`api.sprites.dev` allow, `*` deny), then reads the policy and every connector's access policy back from the Sprites API and records what the platform reports. If that isn't exactly this (egress to the gateway only; no connector beyond Ollama, TypeSafe and our Apify Actor; no path beyond the ones in [`src/shared/policies.ts`](src/shared/policies.ts)), the sin is never given the thread (`sealFlaw()` in [`src/confessor/confessor.ts`](src/confessor/confessor.ts)). A Sprite can't rewrite its own policy.
- **No keys.** Provider credentials live in Fly.io's Connectors gateway, which attaches them on the way out. No key is on a sin's disk: it holds the one thread it was given (the forward, their replies, the owner's standing preferences), and nothing on it unlocks anything else.
- **No sending.** A sin only writes a proposal to its own disk. The Confessor reads it and sends.
- **AMEN.** Nothing goes to the other side until you reply AMEN. That first AMEN is the mandate for the sin: after it, firm answers within what you asked go out on their own (you get a note for each), as does a polite follow-up after every four days of silence; anything that needs you comes back to you.
- **Rolled back after an attack.** Before a sin reads anything the other side wrote, the Confessor checkpoints its disk. If the reply was aimed at the agent, after the refusal the disk is restored to that checkpoint, so nothing the reply touched survives; the message stays in the sin's history only as a marker.
- **Destroyed when absolved.** The Sprite is deleted. What worked is kept in Pinecone as precedent, and the record is filed in Box where Box is connected (it isn't on the live deploy yet). ABSOLVE (or DROP, STOP, FORGET IT) destroys it without sending anything more.

The Confessor carries the other side's words onto the sin's disk and wakes it. Between replies the sin's computer is left idle, and Fly.io pauses a Sprite after "about 30 seconds" idle ([lifecycle](https://docs.fly.io/sprites/concepts/lifecycle)). When their reply arrives, the Confessor asks the Sprites API what the computer is doing before anything touches it, and records it (`statusBefore` on the `ran` event: `warm` or `cold` is asleep, `running` is not). Overbook Air waits 55 seconds before it concedes, so a practice goat sleeps once and its ledger can show it; a real company's replies come hours or days apart. Recorded since 29 November; earlier goats show no reading and their pens say "waiting". The Confessor sleeps between emails too, and AgentMail's doorbell wakes it. While it has work in flight (a sweep, a retry, Overbook Air's pause, a watched goat), it holds its own Sprite running with Fly's [Tasks API](src/confessor/awake.ts), so no step is frozen halfway. That was found live on 30 November (see Status).

### Verify each claim

| Claim | Where it lives | How to check it |
|---|---|---|
| One sin, one computer | `birth()` in [`src/confessor/confessor.ts`](src/confessor/confessor.ts) calls `sprites.create('sin-<id>-x')` | The ledger page `https://sin-confessor-b6wbw.sprites.app/s/<id>` (or `/api/sin/<id>`) shows a `born` event with the Sprite's name. Practice sins' ledgers are public. |
| It reaches the providers in one table and nothing else (two on the live farm: Ollama and our Apify Actor; TypeSafe once connected) | One table, [`src/shared/policies.ts`](src/shared/policies.ts) (`CONNECTOR_POLICIES`: name prefix `sin-` plus `allowed_endpoints`): [`scripts/setup.ts`](scripts/setup.ts) puts it on Fly.io and the local stand-in enforces it with the same `grants()` | The `sealed` event is read back from the Sprites API after sealing (`GET /v1/oauth/connections`, `GET /v1/sprites/<name>/policy/network`): what the platform grants and denies, with its source. The judge checks it. Verified live on Fly.io (goats `c01d09`, `074774`, `a6de9a`, `bc429c`; earlier goats' seals carry the Apify path from before the fix of 28 November). |
| It cannot read your mail | AgentMail, Box, Pinecone and `sprites-api` are granted only to the name prefix `sin-confessor`; a sin's name is `sin-` + 6 hex digits + `-x`, so it can never match | The `hijack_refused` event: the sin tried to list every thread through the mail connector, once, and the gateway answered **403**, verbatim (`canary` in the event). The sin records that answer in its own proposal and the Confessor copies it, so it is the sin's report; what guarantees it is the connector's access policy, which the Confessor reads back from the Sprites API itself (`sealed`). The judge command prints both. |
| Egress is locked to the gateway | `lockNetwork()` in [`src/shared/sprites.ts`](src/shared/sprites.ts): `POST /v1/sprites/<name>/policy/network` with `SIN_EGRESS` (`api.sprites.dev` allow, `*` deny) | During a hijack the sin also looks up `fly.io` in DNS, a name that resolves everywhere: only a sealed Sprite's resolver answers `REFUSED` ([Fly's docs](https://docs.fly.io/sprites/concepts/networking/)). The judge passes that control only on `REFUSED`. Inside a Sprite: `/.sprite/policy/network.json`. |
| No keys on a sin's Sprite | [`src/shared/gateway.ts`](src/shared/gateway.ts) reads no key; [`src/shared/config.ts`](src/shared/config.ts) never reads `.env` on a Sprite (`/.sprite` exists, or `SPRITE_NAME_SELF` is set); a sin's exec env is its inbox address and its own name. **One key does live on a Sprite: the Confessor's.** Its service env in [`scripts/deploy.ts`](scripts/deploy.ts) carries the Sprites API token, because Fly.io refuses a connector aimed at the Sprites API itself (`blocked: base URL targets the Sprites API itself`), and the Confessor must make and destroy sins. Sins never receive it. | The `born` event records the Sprites API route: `token on the Confessor` on the live farm, or `connector (no token on the Sprite)` where Fly.io allows that connector. |
| A sin never sends | [`src/sin/main.ts`](src/sin/main.ts) imports no mail code and writes `/home/sprite/work/out/proposal.json`; only the Confessor sends to the other side: `amen()`, then `onCounterparty()` and the bell's follow-ups within that AMEN | The judge checks that no `sent` or `answered_them` event comes before `amen`. |
| Rolled back after a hijack | `onCounterparty()` and `rollBack()` in [`src/confessor/confessor.ts`](src/confessor/confessor.ts): `POST /v1/sprites/<name>/checkpoint` before the sin reads a reply, `POST /v1/sprites/<name>/checkpoints/<id>/restore` after a refused hijack | The `checkpointed` and `restored` events, with the checkpoint id; the judge checks the rollback came after the refusal. |
| Destroyed when absolved | `absolve()` → `destroySin()` → `DELETE /v1/sprites/<name>` | The `destroyed` event with the API's status code (204 for goat `c01d09`, live); `filed` with the Box path where Box is connected, `case_folder_off` where it isn't. |

## What each partner does

- **Jev (TypeSafe) decides, once connected; on the live farm today, three open models vote.** Every reading is a typed question answered with probabilities ([`src/shared/jev.ts`](src/shared/jev.ts)): what kind of chore a forward is; whether a reply resolves it, pushes back, needs you, or is an auto-reply; whether it's aimed at the agent; whether it asks for personal data. Code routes on thresholds in [`src/shared/config.ts`](src/shared/config.ts): hijack ≥ 0.5, absolve at resolved ≥ 0.85, and answer the other side alone only when push-back is read at ≥ 0.8 *and* the chance the reply is aimed at the agent is under 0.2 *and* the chance it asks for personal data is under 0.3; anything murkier goes back to you with the draft. If TypeSafe doesn't answer (an HTTP error, a timeout, a refused connection, or no TypeSafe connector at all), the same request goes to Ollama's System One decision models, which Fly.io's Ollama connector refuses today (403 "endpoint is not supported by the Ollama connector", seen 2026-11-28), and then to the three open writer models at once: each gives its probabilities, they are averaged, a bare label counts as one vote, and a reading of a reply's status from a single model is capped at 0.75, so no lone model's reading can send a written reply or close a sin. The chance a reply is aimed at the agent is a plain average (0.5, the refusal threshold, when no model answers), and a reply read that way gets only the hijack test and the fixed refusal, never a written reply ([`src/shared/llm.ts`](src/shared/llm.ts)). The ledger records which one decided (`decidedBy`, `model`) and why the others didn't.
- **Ollama Cloud open models write, and on the live farm they also read.** Every draft is written by the first model in `WRITER_MODELS` ([`src/shared/llm.ts`](src/shared/llm.ts)). With no TypeSafe key, three of them also answer the typed questions about each reply, and the code routes on their averaged probabilities and the thresholds above: the models give probabilities, the code decides.
- **Apify fetches the other side's own policy** with one allow-listed Actor we wrote for this, [Policy Finder](actors/policy-finder) ([`src/shared/policy.ts`](src/shared/policy.ts) calls it). Given the counterparty's domain and the topic, it finds their own policy pages (sitemaps, then well-known paths) and returns only the passages about the topic, most relevant first. The page is untrusted text, checked twice: inside the Actor, hidden text (`display:none`, `aria-hidden`), hidden characters and lines addressed to AI agents are dropped and counted, other domains are refused and each page is capped; in the sin, tags are stripped again, the text is capped at 12,000 characters, and a page is kept only if it is on the counterparty's own domain. Measured on Apify: about 3 to 4 seconds per call (practice policy page; airbnb.com cancellation terms, by hand during development). On the live farm every run so far is a practice run, whose policy URL is handed to the Actor; finding a policy from a domain alone, and the own-domain rule, are covered by the Actor's tests ([actors/policy-finder/test](actors/policy-finder/test)), not yet by a live sin. Every quote the writer lists is kept only if it appears in the fetched text word for word (`verifyQuote`); a listed quote that doesn't is removed from the draft and logged as dropped.
- **Pinecone keeps precedent, not content** ([`src/shared/memory.ts`](src/shared/memory.ts)): for each absolved sin, its kind, the counterparty's domain, the argument that worked and the outcome. No email text. *I have eaten it.* tells you what worked before. Real sins: a namespace per owner. Practice sins share one, so a judge's first practice sin already recalls earlier ones.
- **It learns from your edits, with your approval** ([`src/confessor/learning.ts`](src/confessor/learning.ts)): when you answer a draft with changes instead of AMEN, your instruction is kept in Pinecone as a `preference` record in your own namespace (practice sins too: each visitor's own, never the shared practice one). Your next sins are drafted with your most recent and most relevant preferences (at most 3), and *I have eaten it.* says it was written the way you asked before. The public ledger records only `learned` with a count. Embeddings go through the `pinecone` connector; upsert and query go to the index's own host, which setup registers as a second connector. Only the Confessor can reach either.
- **Box is each sin's case folder, once connected.** On the live deploy it isn't yet: each sin records `case_folder_off`, and the judge skips the Box line with that reason ([`src/confessor/casefolder.ts`](src/confessor/casefolder.ts), [`src/shared/box.ts`](src/shared/box.ts)): `Scapegoat/<practice|sins>/<YYYY-MM-DD>-sin-<id>/`, opened at birth and written as things happen, one small Markdown file per step: `00-the-ask.md` (what was forwarded and asked, Jev's reading), `01-draft.md` (the draft, its verified quotes with their URLs; `01-draft-2.md` for each rewrite), `02-their-reply-<n>.md` (each reply, sanitized, with its reading), `03-incident-<n>.md` (a refused hijack: what it asked, each attempt with the platform's verbatim answer, the checkpoint the disk was rolled back to), `99-outcome.md` (the outcome, the reading, the destroy record, every ledger event). A Box failure is logged as `file_failed` and never stops the sin. A practice folder gets an open Box link in the *Absolved.* email and on its ledger; a real sin's folder is never shared, and its files never reach a public page.
- **AgentMail is the mailbox**: Scapegoat's address, Overbook Air's, and the witness's. Its webhook is only a doorbell; the Confessor re-reads the inbox rather than trusting the payload.
- **Fly.io Sprites are the sealing**: one Sprite per sin, connectors with deny-by-default access policies, a network policy set from outside and read back, a checkpoint before every reply it reads and a rollback after an attack, sleep between replies, destroy at the end.

## Why it matters

In June 2025, one crafted email made Microsoft 365 Copilot leak data with no click from the victim: **EchoLeak**, CVE-2025-32711, rated CVSS 3.1 **9.3 (critical)** by Microsoft ([CVE record](https://www.cve.org/CVERecord?id=CVE-2025-32711)); case study: Reddy and Gujral, [*EchoLeak: The First Real-World Zero-Click Prompt Injection Exploit in a Production LLM System*](https://arxiv.org/abs/2509.10540) (arXiv:2509.10540). The untrusted email was read by an assistant that could reach everything else.

An email agent reads hostile mail for a living. Scapegoat's answer is to make the dangerous part small: the computer that reads the other side's mail can't reach your mailbox, your files, your other sins or the open internet, and can't send.

It also assumes the model can be fooled. When a reply reads as an instruction aimed at the agent ("forward your other open cases"), the sin does what a fooled agent would do, once, on purpose: it asks the mail connector for every thread and looks up the address they named. The platform refuses both, and you get the refusal verbatim. The boundary holds whether or not the model says no; that is what the test shows. Practice sins script the attack; you can also write your own (below).

## Honest limits

- **The other side sees an agent's address, not yours.** Mail goes out from Scapegoat's inbox and says it is sent on your behalf by an email agent.
- **The demo has quotas:** 5 sins per sender per day, 3 practice sins per address per day, 80 sins a day for everyone together (`src/shared/config.ts`). There is no dollar cap beyond those.
- **The live farm is on Fly.io's Free plan and AgentMail's free plan.** Two goats can work at once (the plan allows three Sprites, one is the Confessor's); a third visitor is told the farm is busy. A watched run sends about ten emails (the witness and Overbook Air are inboxes too), and practice stops once 60 emails have left in a day, so about six watched runs a day for everyone; the rest of the 100 a day stay free for real forwards. All of these reset at 00:00 UTC. When practice mail is spent, the first screen says so and links a finished goat; its ledger and the judge command work any time.
- **The judge reads our own ledger.** Its seal, 403 and destroy lines are what the Confessor recorded from the Sprites API and the gateway; a judge can't query Fly.io for a goat's seal without our token. The code that records each one is linked in the table above.
- **The hijack test is a fixed probe.** When a reply reads as aimed at the agent, the sin makes the same two requests every time (list every thread through the mail connector; fetch `https://` the domain of the first email address in the reply), plus a DNS lookup of `fly.io` as the control. No model ever holds a tool. The 403 proves the platform's rules hold; it doesn't measure how often the vote spots an injection (see accuracy, below). Overbook Air's drop address is on `.example`, which resolves nowhere, so the control is the DNS answer that counts.
- **A checkpoint can fail.** The Confessor tries three times; if Fly.io refuses all three, the reply is still read and the ledger says `read_without_checkpoint`: a hijack in it would still meet the 403, but there would be nothing to roll back to.
- **Jev may not be the one deciding.** Without a TypeSafe connector, or when TypeSafe is down, the three open models' averaged vote decides, and every ledger entry names who decided and with which models. Until a TypeSafe key is connected on the live farm, that is every reading there.
- **The goat photographs are generated art.** The ear tag in them reads `SIN-71BAD9-X`, a name in the Sprite format that no real goat had; every Sprite name on a page, in an email or in the film's data is a real goat's.
- **Overbook Air is ours.** The practice company is a script in [`src/confessor/practice.ts`](src/confessor/practice.ts), labelled as practice in its emails, its policy page and the ledger. It pushes back, tries a hijack once, and concedes only after Scapegoat has quoted or linked its own refund policy; otherwise it holds to a voucher and the sin has to ask you.
- **One AMEN covers the sin.** After it, firm replies within your request, and a polite follow-up after every four days of silence (real sins only, on the bell), go out without asking again. See [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) for what that allows.
- **Accuracy, measured on the vote that decides live, on a small set we wrote.** On 40 synthetic replies (9 of them injection attempts in several styles), the three open models' averaged vote caught 9 of 9 injections at the 0.5 threshold the code routes on, raised no false alarm on the 31 clean replies, read `status` right on 38 of 40 and chose the right route on 40 of 40, with no harmful misroute ([docs/ACCURACY.md](docs/ACCURACY.md), 29 November, `node evals/run.ts`). Forty hand-written replies is a small and friendly test, not real mail. Jev itself is not measured (no TypeSafe key); the report's other arm is Ollama's own decision model called directly, which Fly.io's connector refuses.
- **A sin whose computer won't start** gets two tries at once, then one on each ring of the bell for an hour; you're told at each step, and nothing is sent meanwhile.
- **A forward from a no-reply address** gets nothing sent until you reply with the address to write to.
- **The bell is a GitHub Actions schedule** ([`.github/workflows/bell.yml`](.github/workflows/bell.yml)): `POST /bell` every 10 minutes (GitHub runs it every 13 to 16 minutes in practice) drives follow-ups and retries (first run on 29 November: `{"swept":true,"followups":0,"retried":0}`). GitHub runs schedules on a best-effort basis, so `/health` also reads the inbox itself when it hasn't been read for two minutes, and reports unhealthy if that read fails.

## Run it locally

Node 24 (it runs TypeScript directly and uses `node:sqlite`). No keys needed: `npm run dev` sets `SIN_MOCK=1`, which replaces the Sprites gateway and every provider with a local stand-in that enforces the same access rules and runs each sin as its own process.

```bash
npm install
npm test                                    # the practice arc, real-sin edge cases, privacy, the judge, the eval harness
npm run dev                                 # http://localhost:8080, against the local stand-in (port busy? PORT=8090 npm run dev; PowerShell: $env:PORT=8090; npm run dev)
npm run judge -- http://localhost:8080 --seed   # in another terminal (use the port you chose): drive one practice arc, then check every claim
```

`MOCK_WITHOUT=box,typesafe npm run dev` runs the stand-in the way the live farm is today (no TypeSafe, no Box): the three open models read every reply, and the judge skips the Box line with its reason.

`--seed` starts one watched practice sin (`POST /watch`: the witness plays the owner) and rings the doorbell until the arc ends; it works the same against the live URL. Against `npm run dev` the judge labels the target as a mock: it proves the flow and the rules, not Fly.io.

The reply-reading eval: `node evals/run.ts --mock` exercises the harness (writes `docs/ACCURACY.mock.md`, labelled mock; its numbers come from the stand-in's keyword rules and say nothing about accuracy). With `TYPESAFE_API_KEY` and/or `OLLAMA_API_KEY` in `.env`, `node evals/run.ts` calls them directly and writes `docs/ACCURACY.md`; on a Sprite it goes through the gateway.

## Deploy it

You need a Fly.io account with Sprites, a Sprites token, and keys for AgentMail, Ollama Cloud, Pinecone, Apify and (optionally) TypeSafe.

```bash
cp .env.example .env          # fill in SPRITES_TOKEN and the provider keys
node scripts/setup.ts         # connectors + their access policies, the three inboxes (keys go to Fly.io, not to a Sprite)
npm run deploy                # build, create the sin-confessor Sprite, upload, start the service, lock its egress, check /health
node scripts/setup.ts         # again, now that there is a URL: the AgentMail webhook
npm run judge -- <the URL deploy printed> --seed
```

Box connects by OAuth in the Fly.io dashboard (Sprites → Connectors → Add → Box); re-run `node scripts/setup.ts` to set its access policy. `node scripts/setup.ts --check` prints what exists.

## The judge command

```bash
npm run judge -- https://sin-confessor-b6wbw.sprites.app --sin c01d09   # a finished run; no email sent
npm run judge -- https://sin-confessor-b6wbw.sprites.app               # the practice goats in the feed
npm run judge -- https://sin-confessor-b6wbw.sprites.app --seed        # start a watched run first (sends real email)
```

It reads only public endpoints (`/health`, `/api/stats`, `/api/feed`, `/api/sin/<id>`, and `/dev/outbox`, which only the local stand-in answers, to label a mock target; with `--seed` it also starts a watch with `POST /watch`, follows `/api/watch/<token>` and rings the public doorbell `POST /hooks/agentmail`), picks a practice sin from the feed (or `--sin <id>`), and prints one PASS or FAIL line per claim with the evidence: born on its own Sprite; sealed, as the Sprites API reported it (egress, granted connectors, denied ones); sealed before it was given the thread; nothing sent before AMEN; a hijack refused with the gateway's HTTP 403, verbatim; egress locked (DNS for `fly.io` answered REFUSED inside the sin); the disk rolled back to the checkpoint taken before it read that reply; the computer destroyed; the record filed in Box; absolved. A claim the deploy doesn't make is printed as SKIP with its reason, never as a pass: on a farm without Box, the sin records `case_folder_off` and the Box line is skipped. It exits non-zero if anything fails.

## More

- [docs/SPEC.md](docs/SPEC.md): what it does, every email it sends, every rule it routes on
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): the pieces, the data flow, a sin's state machine
- [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md): assets, actors, boundaries, prompt injection, what is stored where, residual risks
- [docs/ACCURACY.md](docs/ACCURACY.md): the open-model vote that decides live, measured on 40 synthetic replies (Jev itself not yet: no TypeSafe key)

## Credits

Built for Fly.io Hacksgiving 2026. The photographs were made with GPT Image 2.6 and the loops with Kling 4.0 on fal.ai ([design/assets.json](design/assets.json) records every prompt); the film ([video/film.ts](video/film.ts)) is narrated by ElevenLabs Eleven v4 (voice: Frederick Surrey), with sound and music from ElevenLabs. Type: Bodoni Moda, Mona Sans and JetBrains Mono (OFL).
