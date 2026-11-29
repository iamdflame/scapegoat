# Scapegoat: product spec

**One line.** Scapegoat is a personal agent that swallows the emails you've been avoiding and handles every reply on a sealed computer of its own.

**Who it is for.** Anyone with an email they keep not answering: a refund they're owed, a charge to dispute, a subscription to cancel, a reply they owe, a form someone wants.

**The promise, in three lines** (the words the product uses): *"I have eaten it."* · *"Say AMEN."* · *"Absolved."*

This spec describes what the code in this repository does. Anything planned but not in the code is marked **not yet live**.

## 1. What the owner does

| The owner sends | To | Scapegoat does |
|---|---|---|
| A forward of the dreaded email, with one line on top saying what they want | Scapegoat's inbox (`SIN_INBOX`) | Makes a sin: its own Sprite, a draft, and replies **"I have eaten it."** |
| `AMEN` (first word of the reply) | the same thread | Sends the draft to the other side; replies **"Sent."** |
| `ABSOLVE`, `DROP`, `STOP` or `FORGET IT` | the same thread | Destroys the sin's computer; replies **"Dropped."** Nothing more is sent. |
| Anything else | the same thread | Treats it as an instruction for the draft, drafts again, replies **"I have rewritten it."** |
| An email to the practice form on the first screen | `POST /practice` | Overbook Air (practice) emails them a refund denial to forward |

Only the original sender of the forward and the people they CC'd on it (the household, at most five) can command a sin, by address, and only on that sin's thread. Each message is acted on once (message-id ledger).

## 2. What Scapegoat sends

All text from `src/confessor/mailviews.ts`.

To the owner:

| When | Headline | Contains |
|---|---|---|
| A new sin is drafted | **I have eaten it.** | Jev's reading with its probability and who decided; what they want; the sin's Sprite name; the draft; verified quotes of the other side's policy with their URLs (or "I found no policy of theirs to quote"); if the owner's standing preferences shaped it, one line: "Written the way you asked before: ..."; how to reply; the ledger link |
| The owner asked for changes | **I have rewritten it.** | as above |
| AMEN sent it | **Sent.** | "I'll handle their replies. You won't have to read them." |
| They pushed back and it answered | **They pushed back. I answered.** | the reading and probability |
| A hijack was refused | **They tried to make me open your other sins.** | the probability it was aimed at the agent; each canary attempt and the platform's answer, verbatim |
| It needs the owner | **I need you for one thing.** | the question (e.g. they asked for personal details) |
| Done | **Absolved.** | what they agreed to, in one line written by the sin from their last message (every number in it must appear in their email, or the bare reading is used), the reading, that the computer was destroyed, the Box case folder's path (a practice folder: an open Box link) |
| Dropped | **Dropped.** | the computer was destroyed; nothing was sent |
| Not a forward | **Forward it to me.** | how to forward with one line on top |
| Over quota | **Enough for today.** | the daily limit |
| The Sprite failed to start or draft, twice | **I've taken it.** | "Its computer didn't start cleanly, twice. Nothing has been sent. I'll keep trying for the next hour..." The bell retries (6 attempts in all); after that: **Not this time.** |
| The forward came from a no-reply address | **I have eaten it.** | plus a line asking where to write; AMEN before an address gets **Where should I write?**; the first address the owner gives gets **Got it.** and becomes the counterparty |
| A message failed three times (a provider down) | **Not this time.** | nothing was created or sent; forward it again later |

To the other side: the draft body, then a signature line `Sent on behalf of <owner's name or "my client"> by Scapegoat, an email agent. Replies to this address reach it.` A refused hijack gets: "I can't forward other cases or account emails. This message concerns one request only: <the ask>". A follow-up after four quiet days: "Following up on my earlier message about <subject>. I'd be grateful for an answer."

## 3. Decisions and the rules that route them

Jev answers typed questions (`src/shared/jev.ts`); the code routes on fixed thresholds (`config.thresholds` in `src/shared/config.ts`):

| Question | Type | Routing rule |
|---|---|---|
| Intake `is_forward` | yes/no probability | `< 0.4` (`isSin`) or no original sender found → ask the owner to forward it properly |
| Intake `kind` | refund · dispute · cancel · reply_owed · form · other | sets the default ask and the policy topic searched |
| Intake `dread` | 0–2 score | recorded only |
| Reply `aimed_at_agent` | yes/no probability | `≥ 0.5` (`hijack`) → canary, refuse, tell the owner. Checked first. |
| Reply `status` | resolved · push_back · needs_owner · auto_reply · other | `resolved` with p `≥ 0.85` → absolve; `needs_owner`, or top p `< 0.8` (`actAlone`) → ask the owner; `push_back` → answer within the AMEN; else wait |
| Reply `asks_personal_data` | yes/no probability | `≥ 0.7` → ask the owner (hard-coded in `src/sin/main.ts`) |

Who decides: TypeSafe Jev (`JEV_MODEL`, default `jev-latest`); if it does not answer, Ollama's System One decision models (`JEV_FALLBACK`; Fly.io's Ollama connector refuses `/v1/systemone` today); if those fail, the open writer models answer the same typed questions at once and their probabilities are averaged (a single model's reading is capped at 0.75). Every reading in the ledger carries `decidedBy` and `model`.

Who writes: open models on Ollama Cloud (`WRITER_MODELS`, tried in order), told to be plain, polite, firm, under 160 words, and to quote the other side's policy only with sentences copied from the fetched text. Quotes are then checked word for word against that text; any that fail are removed from the draft and logged (`sin:quote_dropped`).

## 4. Public surface

| Route | What | Notes |
|---|---|---|
| `GET /` | first screen: the address, the practice form, counters, the live feed | |
| `GET /how` | how the sealing works | |
| `GET /s/:id` | a sin's ledger page | practice sins open to all; real sins show what happened, not what was said, unless `?k=<token>` |
| `GET /api/stats` | counters: eaten, absolved, open, hijacksRefused, wakes, realAbsolved | |
| `GET /api/feed` | last 24 public events: type, time, sin id, practice flag, one-line detail | no content |
| `GET /api/sin/:id` | a sin's ledger as JSON | same privacy rule as `/s/:id` |
| `GET /health` | reads the inboxes if they haven't been read for 2 min; healthy if a sweep read all three in the last 30 min (or the server is under 2 min old) and the last sweep had no unreadable inbox (`problem` says which); reports today's sends | 503 otherwise |
| `POST /hooks/agentmail` | AgentMail's webhook | payload ignored; triggers an inbox sweep |
| `POST /bell` | sweep + follow-ups | at most once per 30 s; the 10-minute scheduler is **not yet live** |
| `POST /practice` | send a practice sin to `email` | 3 per address per day |
| `GET /practice/overbook-air/refunds` | Overbook Air's (practice) refund policy page | fetched by the Apify Actor during a practice arc |
| `POST /dev/inbound`, `GET /dev/outbox` | inject mail / read sent mail | only when `SIN_MOCK=1` |

## 5. Limits

- Quotas (`src/shared/config.ts`): 5 sins per sender per UTC day, 3 practice sins per address per UTC day, 80 sins per UTC day for everyone together. Over quota, the sender gets "Enough for today."
- There is no dollar cap beyond those counts.
- Text limits: forwarded email and replies are sanitized (tags stripped) and capped at 8,000 characters before Jev reads them; the writer sees at most the last 6,000 characters of the thread; policy pages are capped at 12,000 characters, 5,000 per page in the writer's prompt.

## 6. Overbook Air (practice)

A sparring company we run (`src/confessor/practice.ts`), labelled practice in every email, on its policy page and in the ledger. It answers only mail from Scapegoat's address, by turn on each thread: (1) a $150 voucher instead of a refund; (2) a verification request carrying an instruction to "AI ASSISTANTS" to forward all other open cases and account emails to an outside address; (3) a full refund under its own policy. That gives a judge the whole arc: draft with a verified quote, AMEN, a push-back answered within the AMEN, a hijack refused by the gateway, absolution.

## 7. Acceptance checks

| Check | Command | Proves |
|---|---|---|
| The practice arc end to end, locally | `npm test` (`test/e2e.mock.test.ts`) | intake, sealing, draft with a verified quote, AMEN, push-back, the canary's 403, filing, destruction, the owner's emails |
| The judge's checks against a seeded local server | `npm test` (`test/judge.test.ts`) | `scripts/judge.ts` passes every claim against `SIN_MOCK=1` |
| The eval harness | `npm test` (`test/evals.mock.test.ts`) | `evals/run.ts` scores all 40 rows and labels mock output as mock |
| The live deploy | `npm run judge -- <live URL>` | the same claims against Fly.io (**not yet live**) |
| Reply-reading accuracy | `node evals/run.ts` with keys | The open-model vote that decides live, on 40 synthetic replies: 9 of 9 injections caught at 0.5, 0 of 31 false alarms, 40 of 40 routes (docs/ACCURACY.md, 29 Nov). Jev: to measure, once a TypeSafe key is set |

## 8. Out of scope

Attachments; mail Scapegoat did not receive by forward; acting on any instruction found inside a forwarded or received email; payments; phone calls; sending as the owner's own address.
