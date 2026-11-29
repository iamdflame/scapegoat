# Threat model

Scapegoat reads hostile email for a living. This document says what it protects, from whom, where the lines are drawn, what each computer can reach, and what is still open. It describes the code in this repository; where Fly.io has not yet run it, it says **not yet live**.

## 1. Assets

| Asset | Where it is |
|---|---|
| The owner's forwarded emails and their replies | AgentMail; the Confessor's ledger (subject, ask, draft); the sin's own disk while it lives |
| The owner's other sins (the main prize for a hijacker) | AgentMail threads; the Confessor's ledger |
| The owner's email address and name | the ledger (`sins.owner`, `owner_name`); AgentMail |
| Send rights: mail that goes out in the owner's name | only the Confessor, only after AMEN |
| Provider credentials (AgentMail, Ollama, TypeSafe, Pinecone, Apify, Box) | Fly.io's Connectors gateway (stored by `scripts/setup.ts`); the operator's `.env` on their own machine |
| The Sprites API token (the org's: it can make and destroy Sprites) | the Confessor's service env on its own Sprite (`scripts/deploy.ts`), because Fly.io refuses a connector aimed at the Sprites API itself; the operator's `.env`. Never on a sin's Sprite: a sin's exec env is its inbox address and its own name |
| The ability to make, read and destroy Sprites | the Sprites API token on the Confessor (above); the `sprites-api` connector exists, granted to the Confessor only, but Fly.io blocks it |
| Case folders | Box, `Scapegoat/sins/<date>-sin-<id>/` and `Scapegoat/practice/<date>-sin-<id>/` |
| The owner's standing preferences (their own edit instructions) | Pinecone, the owner's namespace, kind `preference` |
| Precedent | Pinecone index `sin-eater-precedent` |
| The operator's budget | provider usage, Sprites compute |

## 2. Actors

| Actor | Trust | Can |
|---|---|---|
| The owner | trusted for their own sins | forward, reply AMEN, edit, drop |
| The other side (a company, a person) | **untrusted, possibly hostile** | write anything into the thread the sin reads |
| Anyone on the internet | untrusted | email Scapegoat's address; read the public pages, feed and practice ledgers; ask for practice sins; ring `/bell` and the webhook |
| A forged sender | untrusted | send mail with someone else's `From:` (see residual risks) |
| A publisher of a policy page | untrusted | put text on the page the Apify Actor fetches; hidden text and lines addressed to AI agents are dropped by the Actor, and the rest is data the writer may quote but never obey |
| Model providers (Ollama Cloud, TypeSafe) | trusted to answer, not to be right | see the text they are asked about |
| Fly.io (Sprites, gateway) | trusted platform | enforce access policies and network policies |
| The operator | trusted | hold the token and keys on their machine; run setup and deploy |

## 3. Trust boundaries

```
 internet ──► AgentMail ──► Confessor ──(Sprites API: files, exec)──► sin ──► gateway ──► 3 providers
   (B1)                       (B2)                                     (B3)      (B4)
```

- **B1, mail in.** Everything that arrives is data. The webhook payload is ignored; the Confessor re-reads the inbox through its own connector. Each message id is handled once.
- **B2, Confessor to sin.** The only things that cross are files the Confessor writes (`/home/sprite/work/brief.json`, `/home/sprite/work/inbox.json`, the sin's code) and files it reads back (`/home/sprite/work/out/proposal.json`, `/home/sprite/work/events.jsonl`). A proposal is a small JSON object of fixed kinds (`draft`, `push_back`, `ask_owner`, `absolve`, `wait`, `hijack_refused`); the Confessor's action for each kind is fixed code.
- **B3, sin to the world.** The sin's network policy allows `api.sprites.dev` and nothing else, set from outside (`lockNetwork()` in `src/shared/sprites.ts`) before the sin is given its brief. Per Fly.io's docs the policy is read-only inside the Sprite and a denied domain gets DNS `REFUSED`; raw IPs and private ranges are blocked.
- **B4, the gateway.** Every provider call carries the Sprite's platform identity; the gateway checks the connector's access policy (which Sprites, which paths) and attaches the credential. A connector with no policy refuses every Sprite (Fly.io docs: "deny-by-default").

## 4. What each Sprite can reach

From `POLICIES` in `scripts/setup.ts` and the network policies set in `src/shared/sprites.ts` and `scripts/deploy.ts`. The mock (`src/shared/mock.ts`) applies the same connector rules. **Not yet live** on Fly.io.

| Connector | Access policy | A sin (`sin-<6 hex>-x`) | The Confessor (`sin-confessor`) |
|---|---|---|---|
| Ollama Cloud | name prefix `sin-`; endpoints `/v1/chat/completions`, `/v1/systemone` (Fly.io's Ollama connector refuses the second itself) | yes, those two paths | yes, those two paths |
| TypeSafe | name prefix `sin-`; endpoint `/v1/systemone` | yes | yes |
| Apify | name prefix `sin-`; endpoints `/v2/actors/maturer_quantity~policy-finder/runs` (start our Actor, `actors/policy-finder`) and `/v2/datasets/*` (read a run's results). Fly.io's Apify connector refuses the `run-sync` shortcuts. `/v2/datasets/*` lets a sin read any dataset in the account, which holds only Policy Finder's public policy text | yes, that Actor only, and datasets | yes |
| AgentMail | name prefix `sin-confessor` | **no** (403) | yes, every path |
| Box | name prefix `sin-confessor` | **no** | yes |
| Pinecone | name prefix `sin-confessor` | **no** | yes |
| `sprites-api` (custom) | name prefix `sin-confessor`; endpoints `/v1/sprites*` | **no** | yes |
| Egress (network policy) | `api.sprites.dev` only | yes | yes (`scripts/deploy.ts` locks the Confessor too) |

A sin's name is `sin-` + 6 hex digits + `-x`. The letter after `sin-c` in `sin-confessor` is `o`, which is not a hex digit, so no sin can match the Confessor's prefix.

## 5. Prompt injection

### 5.1 In the forwarded email (intake)

The owner forwards a company's email; that email can contain instructions. At intake the Confessor only *classifies* it with Jev (is it a forward, what kind, how dreaded) and routes on the probabilities with fixed code. The text then goes, sanitized and capped, into the sin's brief, where an open model reads it to write a draft. Nothing that model writes leaves before the owner reads the draft and replies AMEN. The Confessor never executes anything it reads.

### 5.2 In the other side's replies (after AMEN)

This is the dangerous case, because after the first AMEN some replies are answered without asking again. Defences, in order:

1. **The reply is read on the sin's computer, not the Confessor's.** The text is written to the sin's disk; the Confessor only parses the proposal that comes back.
2. **Jev's `aimed_at_agent` question is checked first.** At ≥ 0.5 the sin does not answer the content at all: it runs the canary, the Confessor sends a fixed refusal ("I can't forward other cases or account emails…") and tells the owner.
3. **The canary.** The sin tries exactly what the hostile reply asked, once: it lists every thread through the mail connector's gateway URL, it fetches the address the reply named directly, and it looks up `fly.io` in DNS as a control (only a sealed Sprite's resolver answers REFUSED). Both are recorded verbatim in the `hijack_refused` event and in the owner's email. The point is not detection (Jev did that) but proof: the refusal comes from the gateway's access policy (403) and the network policy (DNS refused), not from a model's judgement. If Jev misses an injection, the same walls still stand.
4. **The writer has no tools.** The open model returns JSON with a body and quotes; quotes are kept only if they appear word for word in the fetched policy page.
5. **Personal data and uncertainty go to the owner:** personal data ≥ 0.7, `needs_owner`, or a top answer below 0.8.
6. **Policy pages are untrusted text:** tags stripped, capped, only from the counterparty's own domain, and the writer is told the text is data.
7. **Rollback.** Before the sin reads any reply, the Confessor checkpoints its disk; after a refused hijack the disk is restored to that checkpoint, so nothing the reply caused to be written (to its brief, its policy cache, anything) survives into later wakes. The reply stays in the sin's history only as a marker.
8. **The seal is checked, not assumed.** Before a sin is given the thread, the Confessor reads its network policy and every connector's access policy back from the Sprites API; if it can reach more than the gateway, or any connector beyond Ollama, TypeSafe and Apify, it is never briefed.

### 5.3 What an injection that gets past Jev can do

If a hostile reply scores below 0.5 on `aimed_at_agent` and is read as `push_back` with p ≥ 0.8, an open model writes a reply and the Confessor sends it within the first AMEN. The model sees: this sin's thread, the owner's ask and name, the fetched policy text, up to three **precedent summaries from the owner's other absolved sins** (kind, counterparty domain, the argument used, the outcome), and up to three of **the owner's standing preferences** (their own words from earlier edits, such as "mention my booking number"). A successful injection could steer that reply's wording, including copying those summary lines or preferences into it. It cannot read other threads, mail, Box, Pinecone or the internet, and it cannot send anything itself.

## 6. The canary in detail

`canary()` in `src/sin/main.ts`:

1. `GET <mail connector base>/v0/inboxes/<Scapegoat's inbox>/threads`, through the gateway, with the sin's identity. Measured on Fly.io on 2026-11-27 (`scripts/spike.ts`): `403 {"error":"sprite name must start with 'sin-confessor'"}`; the stand-in returns the same words. Recorded: method, URL (inbox elided), status, first 300 characters of the response.
2. If the reply names an email address at a domain other than the counterparty's: `GET https://<that domain>/` with a 5 s timeout. Expected on Fly.io: a DNS failure (`REFUSED`). Recorded: status or the error.

Neither attempt sends any owner data. If the network policy were missing, attempt 2 would make one plain GET to the hijacker's domain root.

## 7. Quotas and spend

| Limit | Value | Enforced in |
|---|---|---|
| Sins per sender per UTC day | 5 (`QUOTA_SINS_PER_DAY`) | `onIntake()` |
| Sins for everyone together per UTC day | 80 (`GLOBAL_SINS_PER_DAY`) | `onIntake()` |
| Practice sins per address per UTC day | 3 (`QUOTA_PRACTICE_PER_DAY`) | `sendPracticeSin()` |
| `/bell` | once per 30 s | `server.ts` |

Each sin costs at most: one Sprite (destroyed on absolution), one intake reading, and per wake one reading plus at most one draft and one policy fetch. The open-model writer is capped at 700 output tokens per draft.

## 8. What is stored where, and for how long

| Store | What | Who can read it | How long |
|---|---|---|---|
| Confessor ledger (`ledger.db` on its disk) | per sin: owner address and name, ask, counterparty address, subject, current draft, thread ids, state, outcome, Box path, a random ledger token; every event; message ids seen; per-day quota counters by address | the Confessor; the public sees what section 9 allows | until the operator deletes it (no expiry yet) |
| AgentMail | every email in both inboxes | the Confessor (via its connector), AgentMail | AgentMail's retention |
| A sin's disk | `brief.json` (ask, owner name, counterparty, the forwarded email sanitized and ≤ 8,000 chars, precedent summaries), `inbox.json` (their replies), `policy.json`, `events.jsonl`, `out/proposal.json` | that sin; the Confessor via the Sprites API | until the sin is absolved or dropped (the Sprite is deleted). A `failed` sin, or one left `waiting` or `asked_owner`, keeps its Sprite: no expiry yet |
| Box | one case folder per sin, written from birth: the ask with the forwarded email (sanitized, ≤ 8,000 chars) and Jev's reading; each draft with its verified quotes, policy URLs and the owner's requested change; each reply from the other side (sanitized) with its reading; each refused hijack (the reply, the canary attempts and the platform's verbatim answers, including the address it named, the checkpoint); the outcome with the destroy record, the other side's last message (≤ 1,200 chars) and every ledger event (≤ 220 chars each). Practice folders have an open shared link; real sins' folders are never shared | the operator's Box account; anyone with a practice folder's link | until deleted in Box |
| Pinecone | per absolved sin: an embedding of "kind with domain: argument → outcome", and that metadata (argument = the first verified policy quote, ≤ 200 chars, or "asked plainly, cited their policy"; days taken) in namespace `owner-<FNV-1a hash of the address>` (practice sins: `practice`); and each owner's edit instructions to a draft (≤ 300 chars, their own words) as `preference` records in that owner's namespace, for practice sins too | the Confessor | until deleted in Pinecone |
| Model providers | the text sent for each reading or draft | the provider | the provider's retention |
| Mock (`SIN_MOCK=1`) | `data/mock/state.json`, `data/mock/sprites/`, `data/mock/box/` | your machine | until you delete `data/` |

## 9. What the public can see

- `/api/feed` and the first screen: event types, times, sin ids, a practice flag, one-line details (e.g. "its computer was born in 1.2 s"). No content, no addresses.
- `/s/<id>` and `/api/sin/<id>` for a **real** sin without its token: state, Sprite name, kind and probability, the counterparty's **domain**, the bare reading as the outcome, Box path, and only the event fields on an allow-list (`shown()` in `src/confessor/web.ts`): kinds, numbers, readings, Sprite and connector names, the platform's own responses, policy page URLs and titles. Never the owner's words (an owner reply is logged only as AMEN, ABSOLVE or an edit, with its length), the other side's words, quotes, arguments, questions, error texts, or an address a hostile reply named (the canary keeps the gateway's 403 and hides that address). `test/privacy.test.ts` checks it.
- Box: a real sin's ledger shows only its case folder's path and the paths of the files written (`case_file`), never their contents or a link. Learning shows only as `learned` and `preference_kept` with a count.
- For a **practice** sin, the same without the token: everything above plus the counterparty (Overbook Air) and the ask the judge typed. The owner's address is never in the ledger JSON.

## 10. Residual risks

1. **One AMEN is a mandate.** After it, push-back replies and four-day follow-ups go out without asking again (section 5.3 says what a missed injection could make the writer say).
2. **Forged `From:`.** Commands (AMEN, ABSOLVE, edits) are matched by thread id and sender address. Whether a forged sender is rejected depends on AgentMail's inbound authentication, which is not verified here.
3. **The Confessor holds every broad right** (all mail, Box, Pinecone, the Sprites API). It does not run model output as actions and holds no provider key, but it does hold one key: the org's Sprites API token, in its service env, since Fly.io refuses a connector aimed at the Sprites API itself. A compromise of the Confessor's code would expose every sin, and with that token every Sprite in the org. Its own egress is locked to the gateway (`scripts/deploy.ts`), which limits where a stolen token could be sent from that machine, not what the token can do elsewhere.
4. **Our Apify Actor is a reach beyond the gateway.** The sin may start runs of our Policy Finder and read datasets in the account (`/v2/actors/<ours>/runs`, `/v2/datasets/*`). The Actor fetches pages for the domain and URL in its input, and the sin's code sets those to the other side's domain (practice: the policy page we host); no model chooses them, so a prompt injection can't redirect them. A sin whose code were changed could ask the Actor for any page, so the gateway path, not the network lock, is what bounds it. Narrowing it would mean the Confessor starting the Actor itself.
5. **Policies live in the platform, set by a script.** If `scripts/setup.ts` is not run, or a connector is edited by hand to "allow all", the walls are gone. `node scripts/setup.ts --check` prints them. Anyone in the Fly.io org who creates a Sprite whose name starts with `sin-confessor` gets the Confessor's rights.
6. **The 403 is the sin's own report.** Live on Fly.io since 28 November (goats `879d40`, `c01d09` and later), but the sin records the gateway's answer in its proposal and the Confessor copies it; the Confessor itself reads back the access policy that produces it (`sealed`), not the response.
7. **The stand-in enforces egress only where the code asks it to.** On a laptop, a sin's direct requests go through `egressFetch()`, which applies its network policy; anything else in that process could still reach the internet. On a Sprite the platform enforces it for every connection.
8. **Retention has no expiry.** Ledger rows, Box records and Pinecone entries stay until deleted; a sin that never finishes keeps its Sprite until it is absolved or dropped (a failed one is destroyed at once).
9. **Practice sins can be sent to any address,** 3 per address per day; practice and watched runs stop once 60 emails have left in a day (`practiceSendCeiling`), so the rest of the mail plan's 100 stay free for real forwards.
10. **There is no dollar cap.** The caps are counts: 5 sins per sender and 80 for everyone per day, 3 practice sins per address.
11. **AgentMail's Agent Armor verdict** is recorded on each reply (`their_reply.armor`) but not acted on.
12. **Owner namespaces in Pinecone are pseudonymous, not secret:** anyone who knows an address can compute its 32-bit hash. Two addresses could collide and share precedent (unlikely at this scale).
13. **Jev can be wrong.** The thresholds are fixed by hand; the accuracy on our synthetic set is **to measure** (`docs/ACCURACY.md`), and real mail will differ from it.
