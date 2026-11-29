# Architecture

Two kinds of computer, one gateway. Everything below is read from the code; file names are given so each line can be checked.

## The pieces

```
                         the internet
   you ──forward / AMEN──►┐                ┌◄──replies── the other side (or Overbook Air, practice)
                          ▼                ▼
                    ┌──────────────────────────┐
                    │  AgentMail  (2 inboxes)  │   eat@…  and  overbook-air@…
                    └────────────┬─────────────┘
                     webhook = doorbell only; the Confessor re-reads the inbox
                                 │
 ┌───────────────────────────────▼───────────────────────────────┐
 │ THE CONFESSOR  (persistent Sprite "sin-confessor")            │
 │ Hono server + node:sqlite ledger on its own disk              │
 │ intake · AMEN gate · the only send rights · routing replies   │
 │ precedent (Pinecone) · records (Box) · make/destroy Sprites   │
 └───────┬───────────────────────────────────────────▲───────────┘
         │ Sprites API (via the "sprites-api" connector):      │ reads /home/sprite/work/out/proposal.json
         │ create · set network policy · write brief & replies  │ and /home/sprite/work/events.jsonl
         │ · exec "node /home/sprite/work/sin.mjs draft|wake" · DELETE      │
 ┌───────▼───────────────────────────────────────────┴───────────┐
 │ A SIN  (ephemeral Sprite "sin-<6 hex>-x", one per thread)      │
 │ egress: api.sprites.dev only (network policy, set outside)     │
 │ no mail · no Box · no Pinecone · no Sprites API · no keys      │
 │ reads with Jev · writes with an open model · fetches policy    │
 └───────┬───────────────────────────────────────────────────────┘
         │  https://api.sprites.dev/v1/gateway/<provider>/<conn>/<path>
 ┌───────▼───────────────────────────────────────────────────────┐
 │ SPRITES CONNECTORS GATEWAY  (Fly.io)                           │
 │ checks the caller's Sprite name against each connector's       │
 │ access policy and allowed endpoints; attaches the credential   │
 └──┬──────────┬──────────┬──────────┬──────────┬──────────┬──────┘
  Ollama    TypeSafe     Apify    AgentMail     Box     Pinecone      (+ sprites-api: a custom connector)
  sins+C    sins+C       sins+C   C only        C only  C only        C only
```

`sins+C`: the access policy's name prefix is `sin-`, which matches every sin and the Confessor (`sin-confessor`). `C only`: the name prefix is `sin-confessor`, which no sin's name (`sin-` + 6 hex digits + `-x`) can match. Source: `POLICIES` in `scripts/setup.ts`; the local stand-in mirrors it in `POLICY` in `src/shared/mock.ts`.

| Piece | Code | Runs on |
|---|---|---|
| HTTP front door: first screen, ledgers, `/api/*`, webhook, `/bell`, `/practice` | `src/confessor/server.ts`, pages in `src/confessor/web.ts` | the Confessor |
| Inbox loop, intake, AMEN, routing, absolution, follow-ups | `src/confessor/confessor.ts` | the Confessor |
| Ledger (sins, events, seen message ids, quotas, kv) | `src/confessor/db.ts` (SQLite file `ledger.db` in `SIN_DATA_DIR`) | the Confessor's disk |
| Every email Scapegoat writes | `src/confessor/mailviews.ts` | the Confessor |
| Overbook Air, the practice company | `src/confessor/practice.ts` | the Confessor (its own inbox) |
| A sin's program: `draft` and `wake` | `src/sin/main.ts`, bundled to `dist/sin.mjs` by `scripts/build.ts` | each sin's Sprite |
| Gateway client (discovery, calls, retries; never retries a 403) | `src/shared/gateway.ts` | both |
| Jev questions and fallbacks | `src/shared/jev.ts` | both |
| Open-model writer | `src/shared/llm.ts` | sins (and the Confessor's last-resort decider) |
| Policy fetch, sanitising, verbatim quote check | `src/shared/policy.ts` | sins |
| Sprites API client (create, policy, fs, exec, destroy) | `src/shared/sprites.ts` | the Confessor |
| Precedent memory | `src/shared/memory.ts` | the Confessor |
| Box case folders | `src/confessor/casefolder.ts`, `src/shared/box.ts` | the Confessor |
| Standing preferences from the owner's edits | `src/confessor/learning.ts`, `src/shared/memory.ts` | the Confessor |
| Local stand-in for the gateway and every provider (`SIN_MOCK=1`) | `src/shared/mock.ts` | your laptop |
| Operator scripts: connectors and policies, deploy, build | `scripts/setup.ts`, `scripts/deploy.ts`, `scripts/build.ts`, `scripts/fly.ts` | your laptop |

## Data flow of one sin

1. **Intake.** A forward lands in Scapegoat's inbox. The webhook (or the bell) makes the Confessor list new messages; each message id is handled once (`seen` table). Mail from Scapegoat itself or a mail daemon is ignored. Quotas are checked (per sender, then everyone together). Jev answers `intakeQuestions` on the sanitized text: is it a forward, what kind of chore, how dreaded. Below `isSin` (0.4) or with no original sender found, the owner is asked to forward it properly and nothing is created.
2. **Birth.** The Confessor inserts the sin (`born`), creates Sprite `sin-<id>-x`, sets its network policy (`api.sprites.dev` allow, `*` deny), reads that policy and every connector's access policy back from the Sprites API and records what the platform reports (`sealed`), recalls up to three precedents for this owner from Pinecone, and writes `/home/sprite/work/brief.json` (the owner's ask, the sanitized forwarded email capped at 8,000 characters, the counterparty, the precedents, and the mail gateway URL the sin is *not* allowed to use) and the sin's code (`briefed`).
3. **Draft.** The Confessor execs `node /home/sprite/work/sin.mjs draft`. The sin fetches the counterparty's policy through Apify (or, for practice, Overbook Air's policy page), asks an open model for a reply in JSON, keeps only quotes found word for word in the fetched text, and writes `/home/sprite/work/out/proposal.json`. The Confessor copies the sin's events into the ledger (prefixed `sin:`) and emails the owner **"I have eaten it."** with the draft.
4. **AMEN.** The owner replies on the same thread. `AMEN` sends the draft from Scapegoat's inbox to the counterparty (`amen`, `sent`). `ABSOLVE` / `DROP` / `STOP` / `FORGET IT` destroys the sin. Anything else is added to the brief as an instruction and the sin drafts again; an edit to a draft is also kept as the owner's standing preference (`preference_kept`) and given to their next sins' writer (`learned`, a count).
5. **Their reply.** A message on the counterparty thread: the Confessor appends their words (sanitized) to `/home/sprite/work/inbox.json` on the sin's disk (`their_reply`) and execs `wake`. The sin asks Jev `replyQuestions` and writes one proposal, in this order of precedence:
   - aimed at the agent ≥ 0.5 → run the **canary** (try the hostile request once: list every thread through the mail connector; fetch the address they named directly; fetch `https://fly.io/` as a control that only a real egress lock refuses), propose `hijack_refused` with what the platform answered;
   - resolved with p ≥ 0.85 → propose `absolve`;
   - needs the owner, or personal data ≥ 0.7, or the top answer's p < 0.8 → propose `ask_owner`;
   - push back → fetch policy, draft, propose `push_back`;
   - otherwise `wait`.
6. **The Confessor acts on the proposal.** `push_back`: sends the reply within the first AMEN (`answered_them`) and tells the owner. `hijack_refused`: logs the canary, tells the other side it won't forward anything, tells the owner with the verbatim refusal. `ask_owner`: asks the owner. `absolve`: step 7. `wait`: logs and does nothing.
7. **Absolution.** `99-outcome.md` is written to the sin's case folder in Box (`filed`; the folder was opened at birth and gets a file for the ask, each draft, each reply and each refused hijack as they happen), a content-free precedent is stored in Pinecone (`remembered`), the Sprite is deleted (`destroyed`), the sin is marked `absolved`, and the owner gets **"Absolved."**

The bell (`POST /bell`, at most every 30 s) sweeps the inbox and sends a follow-up on any real sin that has been `waiting` for more than four days. The scheduler that rings it is **not yet live**.

## A sin's states

`SinState` in `src/confessor/db.ts` is `'born' | 'drafted' | 'sent' | 'waiting' | 'asked_owner' | 'absolved' | 'dropped' | 'failed'`. The transitions, from `src/confessor/confessor.ts`:

```
                    intake (Jev: a forward, under quota)
                                 │
                                 ▼
                              [born] ──birth or draft throws──► [failed]
                                 │ birth + draft ok
                                 ▼
          owner writes ┌──► [drafted] ◄──────────────── owner writes anything else
          anything else│       │ AMEN (a draft with a body exists)       ▲
                       │       ▼                                         │
                       │   [waiting] ──their reply──► sin wakes:         │
                       │    ▲   ▲                        push_back  ──► [waiting] (answered within the AMEN)
                       └────┘   │                        hijack     ──► [waiting] (refused; the 403 recorded)
                                │                        wait       ──► state unchanged
                                └─ bell: 4 days quiet ── follow-up, still [waiting]
                                                         ask_owner  ──► [asked_owner] ──owner writes──┘
                                                         absolve    ──► [absolved]  (filed, remembered, destroyed)

   ABSOLVE / DROP / STOP / FORGET IT from the owner, in any state with an owner thread ──► [dropped] (destroyed)
```

Notes read from the code, not intentions:

- `sent` is declared in `SinState` but no code assigns it: AMEN moves a sin from `drafted` straight to `waiting`.
- `absolved` is a state, not an event: the ledger's last events of an absolved sin are `filed`, `remembered` and `destroyed`.
- `failed`: the sin's Sprite is destroyed at once. Intake tries twice; then the bell retries on each ring for up to an hour (6 attempts in all) and a success moves the sin to `drafted`; after that the owner is told (`gave_up`).
- A reply that arrives on the counterparty thread after a sin is absolved or dropped goes on that sin's ledger only (`their_reply_after_close`): no computer reads it and nothing is sent to them.
- Mail from the other side in a new thread goes to a sin only when exactly one open sin has already written to that address (after its AMEN). Otherwise it is held (`counterparty_mail_held`, a farm event with the sender's domain and the reason) and never answered: never a sin before AMEN, never a guess between two owners' sins against the same company.

## Why the sin runs as a file-in, file-out program

The Confessor's HTTP exec to a Sprite returns a frame stream without lengths (`decodeFrames` in `src/shared/sprites.ts`), so the sin writes its results to files the Confessor reads back (`/home/sprite/work/out/proposal.json`, `/home/sprite/work/events.jsonl`). It also keeps the sin's interface tiny: a brief and replies in, a proposal and events out.

## The local stand-in (`SIN_MOCK=1`)

`src/shared/mock.ts` plays the gateway and every provider for laptops and CI. It applies the same access rules, from the same table (`src/shared/policies.ts`), by Sprite name (`sin-confessor` for the Confessor, `sin-…` for sins), applies a sin's network policy to its direct requests (`src/shared/egress.ts`), runs each sin as a separate Node process with its own directory as `/`, keeps mail, vectors and Sprites in `data/mock/state.json`, answers Jev with keyword rules, and models Box as folders, files and shared links in that state, mirrored to `data/mock/box/`. It does **not** enforce egress: a sin process on a laptop can reach the internet. On Fly.io, the network policy does that.
