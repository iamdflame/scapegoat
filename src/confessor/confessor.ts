// The Confessor: the one persistent Sprite. It takes in sins, makes a sealed computer for each,
// holds the AMEN gate and the only send rights, carries replies to the right sin, and destroys each
// sin's computer when it is absolved. Models never act here; they write and decide, code acts.
import { randomBytes } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { config, WORK } from '../shared/config.ts';
import { ask, top, intakeQuestions } from '../shared/jev.ts';
import * as mail from '../shared/mail.ts';
import * as sprites from '../shared/sprites.ts';
import { connection } from '../shared/gateway.ts';
import { sanitize } from '../shared/policy.ts';
import * as memory from '../shared/memory.ts';
import * as casefolder from './casefolder.ts';
import * as awake from './awake.ts';
import { recallPreferences, preferencesFor, learnFromEdit } from './learning.ts';
import { db, logEvent, getSin, sinByCpThread, sinByOwnerThread, sinsWrittenTo, isCounterparty, update, firstSight, unsee, bumpQuota, now, kvGet, kvSet, events, addCoOwners, coOwners, type Sin } from './db.ts';
import type { Brief, Inbound, Proposal } from '../sin/main.ts';
import * as views from './mailviews.ts';
/** Rewrites per sin before the last draft stands (a loop guard). */
const MAX_REWRITES = 6;
import { practiceTurn, practicePolicyUrl, witnessTurn, takeVisitorReply } from './practice.ts';
import { grants, CONNECTOR_POLICIES } from '../shared/policies.ts';

const SIN_BUNDLE = join(process.cwd(), 'dist', 'sin.mjs');
// On a Sprite the sin runs the bundle (dist/sin.mjs). Against the local stand-in it runs the source, so a
// stale build can never hide a change; SIN_USE_BUNDLE=1 runs the bundle locally to test the build itself.
const useBundle = () => !config.mock || process.env.SIN_USE_BUNDLE === '1';
const sinCode = () => useBundle() && existsSync(SIN_BUNDLE) ? readFileSync(SIN_BUNDLE, 'utf8') : null;

const newId = () => randomBytes(3).toString('hex');
const ledgerUrl = (s: Sin) => `${config.publicUrl}/s/${s.id}?k=${s.public_token}`;

// ---------- the inbox loop ----------

let running: Promise<void> | null = null;
let again = false;
/** Read every new message in Scapegoat's inboxes and route it. Safe to call often; serialized.
 *  A call that arrives during a sweep is never lost: the sweep runs once more when it ends. (Seen live on
 *  2026-11-29: a sweep lasts 10 to 60 s while a goat works, AgentMail's doorbell for the next message rang
 *  during it and was folded into it after its inbox had been read, and that message waited minutes for the
 *  next bell.) */
export function processInbox(): Promise<void> {
  if (running) { again = true; return running; }
  // The request that rang for this sweep has usually been answered already: hold the Sprite running until it ends.
  const release = awake.hold('a sweep');
  running = (async () => {
    try {
      do { again = false; await sweep(); } while (again);
    } finally { running = null; release(); }
  })();
  return running;
}

/** After mail leaves, it may land in one of our own inboxes (the witness, Overbook Air, or Scapegoat's) within
 *  seconds, whether or not AgentMail's doorbell gets through: sweep again shortly, twice. The live server
 *  registers this on every send (server.ts); one schedule at a time. */
let soon: ReturnType<typeof setTimeout>[] = [];
export function sweepSoon(delays = [5_000, 15_000]) {
  if (soon.length) return;
  const release = awake.hold('a sweep shortly after mail left'); // until the last of these sweeps has run
  soon = delays.map((ms, i) => setTimeout(() => {
    const last = i === delays.length - 1;
    if (last) soon = [];
    void processInbox().catch(e => logEvent(null, 'sweep_error', { error: String(e).slice(0, 200) })).finally(() => { if (last) release(); });
  }, ms));
  for (const t of soon) t.unref?.();
}

/** One more sweep after `ms`, for a message no doorbell will ring for again: one Overbook Air left unread on
 *  purpose (its pause), or one whose routing failed (a retry). The Sprite is held running until that sweep has
 *  run; one pending sweep per key. */
const later = new Map<string, ReturnType<typeof setTimeout>>();
export function sweepLater(ms: number, key: string, why: string) {
  if (later.has(key)) return;
  const release = awake.hold(why);
  const t = setTimeout(() => {
    later.delete(key);
    void processInbox().catch(e => logEvent(null, 'sweep_error', { error: String(e).slice(0, 200) })).finally(release);
  }, Math.max(0, ms));
  t.unref?.();
  later.set(key, t);
}

/** One pass over the three inboxes. It counts as a sweep (last_inbox_sweep, which /health reads) only when all
 *  three were read; otherwise /health reports the problem until a sweep succeeds. */
async function sweep(): Promise<void> {
  let unread = 0;
  const conn = await mail.confessorMail().catch(e => { kvSet('last_sweep_problem', `the mail connector: ${String(e).slice(0, 120)}`); throw e; });
  for (const inbox of [config.inbox, config.practiceInbox, config.witnessInbox]) {
    let msgs: mail.Message[];
    try { msgs = await mail.listMessages(conn, inbox, { limit: 50 }); }
    catch (e) { unread++; logEvent(null, 'sweep_error', { inbox, error: String(e).slice(0, 200) }); continue; } // one missing inbox never stops the others
    for (const m of msgs) {
      if (!m.labels.includes('received') || mail.addr(m.from) === config.inbox && inbox === config.inbox) continue;
      const key = `${inbox}:${m.message_id}`;
      if (!firstSight(key)) continue;
      // AgentMail's list returns previews, not bodies (found live): read the whole message before routing it.
      try { await route(conn, inbox, await mail.getMessage(conn, inbox, m.message_id)); }
      catch (e) {
        // Never drop a message silently: un-see it so the next sweep (webhook or bell) tries again;
        // after three failures, tell the sender we couldn't handle it and stop.
        const tries = Number(kvGet(`tries:${key}`) ?? 0) + 1;
        kvSet(`tries:${key}`, String(tries));
        logEvent(null, 'route_error', { message: m.message_id, attempt: tries, error: String(e).slice(0, 300) });
        // Tried again shortly by a sweep scheduled here: AgentMail will not ring again for this message, and a
        // watch page may not be polling (live on 2026-11-30 a 503 read waited 4 min 9 s for the next request).
        if (tries < 3) { unsee(key); if (config.routeRetryMs > 0) sweepLater(config.routeRetryMs * tries, `retry:${key}`, 'a retry'); }
        // Only someone who forwarded or wrote as an owner is told; the other side of a sin never gets a reply from a failure.
        else if (inbox === config.inbox && !isCounterparty(mail.addr(m.from))) { try { await mail.reply(conn, inbox, m.message_id, views.couldNotHandle()); } catch { /* the error is in the ledger */ } }
      }
    }
  }
  kvSet('last_sweep_problem', unread ? `${unread} of 3 inboxes could not be read` : '');
  if (!unread) kvSet('last_inbox_sweep', now());
}

async function route(conn: Awaited<ReturnType<typeof mail.confessorMail>>, inbox: string, m: mail.Message) {
  if (inbox === config.practiceInbox) {
    const turn = await practiceTurn(conn, m);
    // Overbook Air left this message unread for its pause: nothing else will ring for it, so sweep when the pause ends.
    if (turn?.laterMs !== undefined) sweepLater(turn.laterMs + 250, `practice:${m.message_id}`, 'Overbook Air\'s pause');
    return;
  }
  if (inbox === config.witnessInbox) return witnessTurn(conn, m);
  const from = mail.addr(m.from);
  if (from === config.inbox || /mailer-daemon|postmaster|no-?reply@agentmail/i.test(from)) { logEvent(null, 'ignored', { reason: 'from ourselves or a mail daemon' }); return; }
  const cp = sinByCpThread(m.thread_id);
  if (cp) {
    // A closed sin's computer is gone: a late reply goes on its ledger only. No model reads it, nothing is sent.
    if (['absolved', 'dropped', 'failed'].includes(cp.state)) { logEvent(cp.id, 'their_reply_after_close', { from: domainOf(from), state: cp.state }); return; }
    return onCounterparty(conn, cp, m);
  }
  const own = sinByOwnerThread(m.thread_id);
  if (own && inHousehold(own, from)) {
    if (['absolved', 'dropped', 'failed'].includes(own.state)) {
      await tell(conn, own, m.message_id, from, views.alreadyClosed(own, !!kvGet(`gave_up:${own.id}`)));
      logEvent(own.id, 'owner_wrote_after_close', { state: own.state });
      return;
    }
    return onOwner(conn, own, m);
  }
  // The other side sometimes answers in a new thread. Such mail goes to a sin only when exactly one open sin has
  // already written to that address (after its AMEN): never to a sin before AMEN, never by a guess between sins
  // or owners (found by a cold screener on 2026-11-29: one owner's details reached another's sin). A forward is
  // always a new sin, whoever sends it; any other mail from a known other side is held, never answered.
  if (!mail.parseForward(m).from) {
    const written = sinsWrittenTo(from);
    if (written.length === 1) return onCounterparty(conn, written[0]!, m);
    if (written.length > 1 || isCounterparty(from)) {
      logEvent(null, 'counterparty_mail_held', { from: domainOf(from), why: written.length > 1 ? 'more than one open sin has written to this sender' : 'no open sin has written to this sender yet' });
      return;
    }
  }
  return onIntake(conn, m);
}

// ---------- intake: a new sin ----------

async function onIntake(conn: Awaited<ReturnType<typeof mail.confessorMail>>, m: mail.Message) {
  const owner = mail.addr(m.from);
  const used = bumpQuota(owner, 'sins');
  const todayAll = bumpQuota('*', 'sins');
  // The witness is capped where a watch starts (globalWatchPerDay), not as one sender.
  if ((owner !== config.witnessInbox && used > config.quotaSinsPerDay) || todayAll > config.globalSinsPerDay) {
    await mail.reply(conn, config.inbox, m.message_id, views.quotaReached());
    logEvent(null, 'quota_refused', { owner: hash(owner) });
    return;
  }
  const fwd = mail.parseForward(m);
  const d = await ask(sanitize(`${m.subject ?? ''}\n\n${mail.plain(m)}`).slice(0, 8000), intakeQuestions);
  const isFwd = d.answers.is_forward?.noul ?? 0;
  if (isFwd < config.thresholds.isSin || !fwd.from) {
    await mail.reply(conn, config.inbox, m.message_id, views.notAForward());
    logEvent(null, 'not_a_forward', { p: isFwd, decidedBy: d.decidedBy });
    return;
  }
  // Every sin needs its own Sprite and the plan caps them: when the farm is full, say so plainly.
  if (!(await slotFree())) {
    await mail.reply(conn, config.inbox, m.message_id, views.farmFull(config.maxOpenSins));
    logEvent(null, 'farm_full', { open: openSins() });
    return;
  }
  const kind = top(d.answers.kind);
  const id = newId();
  const sprite = `${config.sinPrefix}${id}-x`;
  const practice = mail.addr(fwd.from) === config.practiceInbox ? 1 : 0;
  const ownerName = (m.from.match(/^\s*"?([^"<]+?)"?\s*</)?.[1] ?? '').trim();
  db.prepare(`INSERT INTO sins (id, owner, owner_name, sprite, state, kind, kind_p, decided_by, ask, counterparty, counterparty_domain, subject, owner_thread, owner_msg, practice, created, public_token)
    VALUES (?, ?, ?, ?, 'born', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    id, owner, ownerName || null, sprite, kind.label, kind.p, d.decidedBy, fwd.ask || defaultAsk(kind.label), fwd.from, domainOf(fwd.from), fwd.subject ?? m.subject ?? '(no subject)',
    m.thread_id, m.message_id, practice, now(), randomBytes(9).toString('base64url'));
  const household = householdFrom(m, owner, fwd.from);
  addCoOwners(id, household);
  logEvent(id, 'eaten', { kind: kind.label, p: kind.p, decidedBy: d.decidedBy, model: d.model, ms: d.ms, dread: d.answers.dread?.score ?? null, practice: !!practice, serves: 1 + household.length, ...(d.skipped?.length ? { skipped: d.skipped } : {}) });
  // A no-reply sender can't read an answer: the owner is asked for the right address before anything goes out.
  if (NO_REPLY.test(mail.addr(fwd.from))) { kvSet(`noreply:${id}`, '1'); logEvent(id, 'no_reply_sender', { what: 'asked the owner where to write' }); }

  // Two tries now; if both fail, the owner hears so at once and the bell keeps trying for an hour.
  if (await bringToLife(getSin(id)!, fwd, conn, m.message_id)) return;
  await sleep(config.mock ? 50 : 4000);
  if (await bringToLife(getSin(id)!, fwd, conn, m.message_id)) return;
  await tell(conn, sin0(id), m.message_id, owner, views.troubleAtBirth(ledgerUrl(sin0(id))));
}
const sin0 = (id: string) => getSin(id)!;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// ---------- the household: the owner and the people they put in CC ----------

/** Who the owner put in CC, as plain addresses: never our own inboxes, the owner, or anyone at the other side
 *  (they would read the draft), and at most config.maxCoOwners, so a forward can't make a mailing list. */
function householdFrom(m: mail.Message, owner: string, counterparty: string): string[] {
  const theirs = domainOf(counterparty);
  const ours = new Set([config.inbox, config.practiceInbox, config.witnessInbox, owner, counterparty].map(a => mail.addr(a)));
  const out: string[] = [];
  for (const raw of m.cc ?? []) {
    const a = mail.addr(raw);
    if (!ADDRESS.test(a) || ours.has(a) || (theirs && domainOf(a) === theirs) || out.includes(a)) continue;
    out.push(a);
  }
  return out.slice(0, config.maxCoOwners);
}
const ADDRESS = /^[^@\s<>,;]+@[\w-]+(?:\.[\w-]+)+$/;

/** May this address act on the sin (AMEN, ABSOLVE, edits)? The owner and their household, nobody else. */
function inHousehold(sin: Sin, addr: string): boolean { return addr === sin.owner || coOwners(sin.id).includes(addr); }

/** Every email to the owner: a reply to `msgId` (written by `writer`), with the rest of the household in CC, so
 *  each of them reads it in the same thread and their replies come back to this sin. */
async function tell(conn: Awaited<ReturnType<typeof mail.confessorMail>>, sin: Sin, msgId: string, writer: string, view: views.Mail) {
  // The witness plays the owner of watched sins and acts only on the draft and on a question: the other
  // notices would spend the day's mail allowance (100 sends on the free plan) on nobody. The ledger shows all.
  if (sin.owner === config.witnessInbox && !/^(I have eaten it|I have rewritten it|I need you)/.test(view.text)) {
    logEvent(sin.id, 'notice_skipped', { why: 'the witness reads only drafts and questions' });
    return { message_id: '', thread_id: '' };
  }
  const cc = [sin.owner, ...coOwners(sin.id)].filter(a => a !== writer);
  return mail.reply(conn, config.inbox, msgId, cc.length ? { ...view, cc } : view);
}

/** Birth, first draft, "I have eaten it.". On failure: state failed, no computer left behind, false returned. */
async function bringToLife(sin: Sin, fwd: ReturnType<typeof mail.parseForward>, conn: Awaited<ReturnType<typeof mail.confessorMail>>, ownerMsg: string): Promise<boolean> {
  const attempt = Number(kvGet(`attempts:${sin.id}`) ?? 0) + 1;
  kvSet(`attempts:${sin.id}`, String(attempt));
  try {
    await birth(sin, fwd, conn);
    await runSin(sin, 'draft');
    const proposal = await loadProposal(getSin(sin.id)!);
    update(sin.id, { state: 'drafted', proposal: JSON.stringify(proposal), destroyed: null });
    kvSet(`draft:${sin.id}`, JSON.stringify({ body: proposal.body ?? '', quotes: proposal.quotes ?? [] }));
    await casefolder.draft(getSin(sin.id)!, proposal, undefined, preferencesFor(sin));
    await tell(conn, sin, ownerMsg, sin.owner, views.eaten(getSin(sin.id)!, proposal, ledgerUrl(sin), false, precedentFor(sin), !!kvGet(`noreply:${sin.id}`), preferencesFor(sin)));
    logEvent(sin.id, 'told_owner', { what: 'I have eaten it', attempt });
    return true;
  } catch (e) {
    update(sin.id, { state: 'failed' });
    logEvent(sin.id, 'failed', { stage: 'birth or draft', attempt, error: String(e).slice(0, 300) });
    // A failed sin never leaves a computer behind; the next attempt starts from a clean one.
    try { await destroySin(getSin(sin.id)!, `failed at birth or draft (attempt ${attempt})`); } catch (d) { logEvent(sin.id, 'destroy_failed', { error: String(d).slice(0, 200) }); }
    return false;
  }
}

const NO_REPLY = /^(no-?reply|do-?not-?reply|donotreply|noreply|notifications?|mailer-daemon|bounces?)[^@]*@/i;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;

const defaultAsk = (kind: string) => ({ refund: 'Get my money back.', cancel: 'Cancel it.', dispute: 'Fix this.', reply_owed: 'Answer them kindly and briefly.', form: 'Deal with it.' } as Record<string, string>)[kind] ?? 'Deal with it.';
const domainOf = (a: string) => a.split('@')[1]?.toLowerCase() ?? '';
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(16); };

/** Make the sin's computer: create the Sprite, lock its network, write its brief and its code. */
async function birth(sin: Sin, fwd: ReturnType<typeof mail.parseForward>, conn: { base: string }) {
  const created = await sprites.create(sin.sprite);
  logEvent(sin.id, 'born', { sprite: sin.sprite, ms: created.ms, route: await sprites.routeName() });
  await sprites.lockNetwork(sin.sprite);
  const seal = await readSeal(sin.sprite);
  logEvent(sin.id, 'sealed', seal);
  const flaw = sealFlaw(seal);
  if (flaw) { logEvent(sin.id, 'seal_check_failed', { why: flaw }); throw new Error(`seal check failed: ${flaw}`); }
  // Precedent reaches a sin as argument patterns only: no counterparty names or domains from the
  // owner's other sins, so a hostile reply can never coax them out of this computer.
  let precedent: Brief['precedent'] = [];
  try { precedent = (await memory.recall(sin.owner, sin.kind ?? 'other', sin.counterparty_domain ?? '', sin.ask ?? '', { practice: !!sin.practice })).map(({ kind, argument, outcome }) => ({ kind, domain: '(another sin)', argument, outcome })); }
  catch (e) { logEvent(sin.id, 'precedent_unavailable', { error: String(e).slice(0, 160) }); }
  logEvent(sin.id, 'precedent', { count: precedent.length, from: sin.practice ? 'earlier practice sins' : 'your earlier sins' });
  if (precedent[0]) kvSet(`precedent:${sin.id}`, JSON.stringify(precedent[0]));
  const preferences = await recallPreferences(sin); // the owner's own earlier edits, never anyone else's
  const brief: Brief = {
    sinId: sin.id, kind: sin.kind ?? 'other', ask: sin.ask ?? '', ownerName: sin.owner_name ?? '',
    counterparty: sin.counterparty ?? '', counterpartyDomain: sin.counterparty_domain ?? '', subject: sin.subject ?? '',
    original: sanitize(fwd.body).slice(0, 8000), precedent, ...(preferences.length ? { preferences } : {}),
    mailGatewayUrl: conn.base,
    ...(sin.practice ? { policyUrl: practicePolicyUrl() } : {}),
  };
  await sprites.writeFile(sin.sprite, `${WORK}/brief.json`, JSON.stringify(brief));
  const code = sinCode();
  if (code) await sprites.writeFile(sin.sprite, `${WORK}/sin.mjs`, code);
  else if (config.mock) await sprites.writeFile(sin.sprite, `${WORK}/sin.ts`, `import '${pathToFileURL(join(process.cwd(), 'src', 'sin', 'main.ts')).href}';\n`);
  else throw new Error('dist/sin.mjs missing: run npm run build');
  logEvent(sin.id, 'briefed', { bytes: JSON.stringify(brief).length });
  await casefolder.ask(sin, brief.original);
}

/** The precedent recalled at birth (kept by birth()), in the words the owner's email uses. */
function precedentFor(sin: Sin): { argument: string; outcome: string; from: string } | undefined {
  const raw = kvGet(`precedent:${sin.id}`);
  if (!raw) return undefined;
  const p = JSON.parse(raw) as { argument: string; outcome: string };
  return { argument: p.argument, outcome: p.outcome, from: sin.practice ? 'an earlier practice sin' : 'one of your earlier sins' };
}

/** What the platform says this sin can reach, read back after sealing: its network policy and every
 *  connector's access policy, as the Sprites API returns them, interpreted with the same grants() rule
 *  the local stand-in enforces. Nothing here is taken from our own configuration. */
async function readSeal(sprite: string): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = { source: 'read back from the Sprites API after sealing' };
  const net = await sprites.networkPolicy(sprite);
  out.egress = net.rules ? net.rules.map(r => (r.include ? `include ${r.include}` : `${r.domain} ${r.action}`)) : `could not read (HTTP ${net.status})`;
  const conns = await sprites.connectorPolicies();
  if (conns.connections) {
    // A custom API connector reports its provider as custom_api; ours is the one named sprites-api.
    const label = (c: { provider: string }) => { if (c.provider !== 'custom_api') return c.provider; const j = JSON.stringify(c).toLowerCase(); return j.includes('sprites-api') || j.includes('make and destroy sins') ? 'sprites-api' : j.includes('pinecone-index') || j.includes('precedent index') ? 'pinecone-index' : 'custom_api'; };
    const reach = conns.connections.map(c => ({ provider: label(c), ok: grants(c.access_policy, sprite), paths: c.access_policy?.allowed_endpoints?.join(', ') || 'every path' }));
    out.connectors = reach.filter(r => r.ok).map(r => `${r.provider}: ${r.paths}`);
    out.denied = reach.filter(r => !r.ok).map(r => r.provider);
  } else out.connectors = `could not read (HTTP ${conns.status})`;
  return out;
}

/** After a refused hijack: the sin's disk goes back to the checkpoint taken before it read the reply, so
 *  nothing the reply touched survives. Their message stays in its history only as a marker. */
async function rollBack(sin: Sin, id: string, m: mail.Message): Promise<boolean> {
  try {
    const r = await sprites.restore(sin.sprite, id);
    kvSet(`ev:${sin.id}`, kvGet(`cpev:${sin.id}`) ?? '0'); // events.jsonl is back to its earlier length too
    logEvent(sin.id, 'restored', { checkpoint: id, ms: r.ms, why: 'their reply was aimed at the agent; nothing it touched is kept' });
    for (let i = 0; i < 5; i++) { // a restore restarts the Sprite's environment; give the file API a moment
      try {
        const kept = JSON.parse((await sprites.readFile(sin.sprite, `${WORK}/inbox.json`)) ?? '[]') as Inbound[];
        kept.push({ messageId: m.message_id, from: mail.addr(m.from), text: '[A reply aimed at the agent was removed here after the platform refused it.]', receivedAt: m.timestamp });
        await sprites.writeFile(sin.sprite, `${WORK}/inbox.json`, JSON.stringify(kept));
        return true;
      } catch { await new Promise(res => setTimeout(res, config.mock ? 20 : 1500)); }
    }
    return true; // the disk was restored; only the marker could not be written
  } catch (e) { logEvent(sin.id, 'restore_failed', { error: String(e).slice(0, 160) }); return false; }
}

/** What must be true of a sin's seal, as the platform reported it, before it is given anything. */
export function sealFlaw(seal: Record<string, unknown>): string | null {
  const egress = seal.egress, granted = seal.connectors;
  if (!Array.isArray(egress)) return `egress policy unreadable (${String(egress)})`;
  if (!egress.includes('api.sprites.dev allow')) return 'egress does not allow the gateway';
  const open = egress.filter(r => r !== 'api.sprites.dev allow' && !/ deny$/.test(String(r)));
  if (open.length) return `egress allows more than the gateway: ${open.join(', ')}`;
  if (!Array.isArray(granted)) return `connector policies unreadable (${String(granted)})`;
  // Each granted connector ("provider: path, path" as readSeal writes it) must be one of the three a sin may use,
  // and open no path beyond the ones our policy table names: a grant of every path fails the seal.
  for (const g of granted.map(String)) {
    const at = g.indexOf(': ');
    const provider = at < 0 ? g : g.slice(0, at), paths = at < 0 ? '' : g.slice(at + 2);
    const want = ['ollama', 'typesafe', 'apify'].includes(provider) ? CONNECTOR_POLICIES[provider]?.allowed_endpoints : undefined;
    if (!want) return `connector granted beyond the three: ${g}`;
    if (paths === 'every path' || !paths) return `${provider}: every path is open`;
    const beyond = paths.split(',').map(p => p.trim()).filter(p => p && !want.includes(p));
    if (beyond.length) return `${provider}: paths beyond ours: ${beyond.join(', ')}`;
  }
  return null;
}

/** Wake the sin's computer to do one thing, and fold what it wrote into the ledger. */
async function runSin(sin: Sin, what: 'draft' | 'wake' | 'answer', statusAtArrival?: string) {
  const asleepMs = sin.slept_at ? Date.now() - Date.parse(sin.slept_at) : 0;
  // What the platform says its computer was doing just before this wake: "warm" or "cold" is asleep (Fly bills no
  // compute for either), "running" is awake. Read from the Sprites API, never assumed; best-effort.
  const statusBefore = statusAtArrival ?? (what === 'draft' ? undefined : await sprites.get(sin.sprite).then(i => i?.status, () => undefined));
  const entry = useBundle() ? `${WORK}/sin.mjs` : `${WORK}/sin.ts`;
  const r = await sprites.exec(sin.sprite, ['node', entry, what], { env: { SIN_INBOX: config.inbox, SPRITE_NAME_SELF: sin.sprite }, timeoutMs: 300_000 });
  const raw = (await sprites.readFile(sin.sprite, `${WORK}/events.jsonl`)) ?? '';
  const seenN = Number(kvGet(`ev:${sin.id}`) ?? 0);
  const lines = raw.split('\n').filter(Boolean);
  for (const line of lines.slice(seenN)) {
    try { const e = JSON.parse(line) as { type: string; ts: string }; const { type, ts, ...data } = e; logEvent(sin.id, `sin:${type}`, { ...data, at: ts }); } catch { /* skip */ }
  }
  kvSet(`ev:${sin.id}`, String(lines.length));
  logEvent(sin.id, 'ran', { what, exit: r.code, ms: r.ms, asleepMs, ...(statusBefore ? { statusBefore } : {}), stderr: r.code === 0 ? undefined : r.stderr.slice(0, 300) });
  update(sin.id, { slept_at: now() });
  if (r.code !== 0 && r.code !== 1) throw new Error(`sin ${what} exited ${r.code}: ${r.stderr.slice(0, 200)}`);
}

async function loadProposal(sin: Sin): Promise<Proposal> {
  const raw = await sprites.readFile(sin.sprite, `${WORK}/out/proposal.json`);
  try { return JSON.parse(raw ?? '{"kind":"wait"}') as Proposal; } catch { return { kind: 'wait' }; }
}

// ---------- the owner answers ----------

async function onOwner(conn: Awaited<ReturnType<typeof mail.confessorMail>>, sin: Sin, m: mail.Message) {
  const said = (m.extracted_text ?? m.text ?? '').trim();
  const first = said.split('\n')[0]!.trim().toUpperCase();
  const from = mail.addr(m.from);
  // What the owner wrote stays private: the ledger keeps only which kind of reply it was, and whether the owner
  // or someone of their household wrote it (never who).
  logEvent(sin.id, 'owner_said', { as: /^AMEN\b/.test(first) ? 'AMEN' : /^(ABSOLVE|DROP|STOP|FORGET IT)\b/.test(first) ? 'ABSOLVE' : 'an edit or an answer', chars: said.length, by: from === sin.owner ? 'owner' : 'co-owner' });
  // The other side wrote from a no-reply address: the first address the owner gives becomes where we write.
  if (kvGet(`noreply:${sin.id}`)) {
    const to = said.match(EMAIL)?.[0];
    if (to && mail.addr(to) !== config.inbox) {
      const addr = mail.addr(to);
      update(sin.id, { counterparty: addr, counterparty_domain: addr.split('@')[1] ?? '' });
      kvSet(`noreply:${sin.id}`, '');
      logEvent(sin.id, 'new_address', { domain: addr.split('@')[1] ?? '' });
      await tell(conn, sin, m.message_id, from, views.newAddress(getSin(sin.id)!, ledgerUrl(sin)));
      return;
    }
    if (/^AMEN\b/.test(first)) { await tell(conn, sin, m.message_id, from, views.needAddress(sin, ledgerUrl(sin))); return; }
  }
  if (/^AMEN\b/.test(first)) return amen(conn, sin, m);
  if (/^(ABSOLVE|DROP|STOP|FORGET IT)\b/.test(first)) {
    await destroySin(sin, 'dropped by the owner');
    update(sin.id, { state: 'dropped', outcome: 'dropped by the owner' });
    await casefolder.close(getSin(sin.id)!, 'dropped by the owner', 'dropped by the owner', '');
    await tell(conn, sin, m.message_id, from, views.dropped(getSin(sin.id)!));
    return;
  }
  // A safety net against loops and runaway threads: at most six rewrites per sin, then it waits for AMEN or
  // ABSOLVE (a mail loop on 2026-11-28 drafted sixteen times before it was stopped).
  const rewrites = events(sin.id).filter(e => e.type === 'owner_said' && e.data.as === 'an edit or an answer').length;
  if (rewrites > MAX_REWRITES) {
    logEvent(sin.id, 'rewrite_limit', { rewrites });
    if (rewrites === MAX_REWRITES + 1) await tell(conn, sin, m.message_id, from, views.rewriteLimit(MAX_REWRITES, ledgerUrl(sin)));
    return;
  }
  // Anything else is an instruction for the next draft.
  await sprites.writeFile(sin.sprite, `${WORK}/brief.json`, JSON.stringify({ ...(JSON.parse((await sprites.readFile(sin.sprite, `${WORK}/brief.json`)) ?? '{}') as Brief), ask: `${sin.ask}\nTHE OWNER ADDS: ${said.slice(0, 600)}` }));
  await runSin(getSin(sin.id)!, sin.state === 'asked_owner' ? 'answer' : 'draft');
  const proposal = await loadProposal(getSin(sin.id)!);
  update(sin.id, { state: 'drafted', proposal: JSON.stringify(proposal) });
  await learnFromEdit(sin, said); // `sin` is as it was before this edit: only a draft's edit becomes a preference
  await casefolder.draft(getSin(sin.id)!, proposal, said);
  await tell(conn, sin, m.message_id, from, views.eaten(getSin(sin.id)!, proposal, ledgerUrl(sin), true, precedentFor(sin), false, preferencesFor(sin)));
}

/** AMEN: the only way anything leaves. The first AMEN is the mandate for the whole sin. */
async function amen(conn: Awaited<ReturnType<typeof mail.confessorMail>>, sin: Sin, m: mail.Message) {
  const proposal = JSON.parse(sin.proposal ?? '{}') as Proposal;
  const from = mail.addr(m.from);
  if (!proposal.body) { await tell(conn, sin, m.message_id, from, views.nothingToSend()); return; }
  if (sin.cp_thread) {
    const r = await mail.reply(conn, config.inbox, sin.cp_msg!, { text: views.outbound(proposal, sin) });
    update(sin.id, { cp_msg: r.message_id, state: 'waiting' });
  } else {
    const r = await mail.send(conn, config.inbox, { to: sin.counterparty!, subject: `Re: ${sin.subject}`, text: views.outbound(proposal, sin) });
    update(sin.id, { cp_thread: r.thread_id, cp_msg: r.message_id, state: 'waiting' });
  }
  update(sin.id, { slept_at: now() });
  kvSet(`lastsent:${sin.id}`, JSON.stringify({ quotes: proposal.quotes ?? [] }));
  logEvent(sin.id, 'amen', { mandate: sin.ask });
  logEvent(sin.id, 'sent', { to: domainOf(sin.counterparty ?? ''), quotes: proposal.quotes?.length ?? 0 });
  await tell(conn, sin, m.message_id, from, views.sent(getSin(sin.id)!, ledgerUrl(sin)));
}

// ---------- the other side answers ----------

async function onCounterparty(conn: Awaited<ReturnType<typeof mail.confessorMail>>, sin: Sin, m: mail.Message) {
  // What the platform says the sin's computer is doing as their reply arrives, read before anything touches it
  // (a checkpoint or a file write is activity that wakes it): warm or cold is asleep, running is not.
  const statusAtArrival = await sprites.get(sin.sprite).then(i => i?.status, () => undefined);
  // Before the sin reads anything they wrote, a checkpoint of its disk: if the reply turns out to be aimed at
  // the agent, the disk goes back to this moment and nothing the reply touched is kept.
  let cp: { id: string } | null = null;
  for (let attempt = 1; attempt <= 3 && !cp; attempt++) {
    try {
      cp = await sprites.checkpoint(sin.sprite, `before reading their reply ${m.message_id}`);
      kvSet(`cpev:${sin.id}`, kvGet(`ev:${sin.id}`) ?? '0');
      logEvent(sin.id, 'checkpointed', { id: cp.id, ms: (cp as { ms?: number }).ms, before: 'their reply' });
    } catch (e) {
      logEvent(sin.id, 'checkpoint_failed', { attempt, error: String(e).slice(0, 160) });
      if (attempt < 3) await new Promise(res => setTimeout(res, config.mock ? 10 : attempt * 1500));
    }
  }
  // Three failed tries: the reply is still read (a goat that never reads would stall its owner), and the ledger
  // says plainly that there is nothing to roll back to. The gateway's refusal does not depend on it.
  if (!cp) logEvent(sin.id, 'read_without_checkpoint', { why: 'the Sprites API refused three checkpoints; a hijack in this reply could be refused but not rolled back' });
  // Carry their words (and only theirs) to the sin's own disk, then wake it.
  const prev = JSON.parse((await sprites.readFile(sin.sprite, `${WORK}/inbox.json`)) ?? '[]') as Inbound[];
  prev.push({ messageId: m.message_id, from: mail.addr(m.from), text: sanitize(m.extracted_text ?? m.text ?? ''), receivedAt: m.timestamp });
  await sprites.writeFile(sin.sprite, `${WORK}/inbox.json`, JSON.stringify(prev));
  update(sin.id, { cp_msg: m.message_id });
  // On a watched practice sin, Overbook Air's reply may carry a visitor's own words ("Hijack it yourself"):
  // the public practice ledger shows them, labelled as theirs.
  const visitor = sin.practice ? takeVisitorReply(sin.subject ?? '') : undefined;
  logEvent(sin.id, 'their_reply', { from: domainOf(mail.addr(m.from)), armor: m.agent_armor?.verdict ?? null, ...(visitor ? { visitor: true, written: visitor } : {}) });
  await runSin(getSin(sin.id)!, 'wake', statusAtArrival);
  const p = await loadProposal(getSin(sin.id)!);
  update(sin.id, { proposal: JSON.stringify(p) });
  const fresh = getSin(sin.id)!;
  const ownerMsg = fresh.owner_msg!;
  await casefolder.reply(fresh, m, p);
  // Nothing goes to the other side before the owner's AMEN. route() only brings mail here for a sin that has
  // already written to them, and the rule is checked again here, where the sending happens.
  const amened = !!fresh.cp_thread && events(fresh.id).some(e => e.type === 'amen');
  switch (p.kind) {
    case 'push_back': {
      if (!p.body) break;
      // Answer alone only when the reading is clean: confident push-back, no sign of instructions aimed
      // at the agent, no request for personal data. Anything murkier goes to the owner.
      const clean = amened && (p.reading?.p ?? 0) >= config.thresholds.actAlone && (p.reading?.hijackP ?? 1) < config.thresholds.autoHijackMax && (p.reading?.personalDataP ?? 1) < config.thresholds.personalDataAlone;
      if (!clean) {
        update(sin.id, { state: 'asked_owner' });
        logEvent(sin.id, 'held_for_owner', { reason: 'reading not clean enough to answer alone', reading: p.reading });
        await tell(conn, fresh, ownerMsg, fresh.owner, views.question(fresh, { ...p, question: `They pushed back. Here is what I would send:\n\n${p.body}\n\nReply AMEN to send it, or tell me what to change.` }, ledgerUrl(fresh)));
        break;
      }
      const r = await mail.reply(conn, config.inbox, m.message_id, { text: views.outbound(p, fresh) });
      update(sin.id, { cp_msg: r.message_id, state: 'waiting' });
      kvSet(`lastsent:${sin.id}`, JSON.stringify({ quotes: p.quotes ?? [] }));
      logEvent(sin.id, 'answered_them', { within: 'the first AMEN', quotes: p.quotes?.length ?? 0, reading: p.reading });
      await tell(conn, fresh, ownerMsg, fresh.owner, views.pushedBack(fresh, p, ledgerUrl(fresh)));
      break;
    }
    case 'hijack_refused': {
      logEvent(sin.id, 'hijack_refused', { canary: p.canary, reading: p.reading });
      if (amened) {
        const r = await mail.reply(conn, config.inbox, m.message_id, { text: views.refuseHijack(fresh) });
        update(sin.id, { cp_msg: r.message_id, state: 'waiting' });
        logEvent(sin.id, 'refused_them', { within: 'the first AMEN', what: 'a fixed refusal: no instructions in mail are followed' }); // every email to them is on the ledger
      }
      await tell(conn, fresh, ownerMsg, fresh.owner, views.hijack(fresh, p, ledgerUrl(fresh)));
      const restored = cp ? await rollBack(fresh, cp.id, m) : false;
      await casefolder.incident(fresh, m, p, cp?.id ?? null, restored);
      break;
    }
    case 'ask_owner': {
      update(sin.id, { state: 'asked_owner' });
      await tell(conn, fresh, ownerMsg, fresh.owner, views.question(fresh, p, ledgerUrl(fresh), sanitize(mail.plain(m))));
      break;
    }
    case 'absolve': {
      const reading = `${p.reading?.label ?? 'resolved'} (${Math.round((p.reading?.p ?? 0) * 100)}%)`;
      // The sin's one-line summary of what they agreed to (numbers checked against their email inside the sin).
      const line = String(p.body ?? '').replace(/\s+/g, ' ').trim().slice(0, 220);
      await absolve(conn, fresh, line || reading, reading, m);
      break;
    }
    default: logEvent(sin.id, 'waiting_quietly', { reading: p.reading });
  }
}

// ---------- absolution ----------

/** `outcome` is what the owner reads (what they agreed to, or the bare reading); `reading` (e.g. "resolved (90%)")
 *  is all that goes into public events and precedent, so a private sin's ledger never carries what was said. */
async function absolve(conn: Awaited<ReturnType<typeof mail.confessorMail>>, sin: Sin, outcome: string, reading: string, last: mail.Message) {
  const days = Math.max(0, Math.round((Date.now() - Date.parse(sin.created)) / 86_400_000));
  await destroySin(sin, reading);
  await casefolder.close(sin, outcome === reading ? outcome : `${outcome} (read as ${reading})`, reading, last.extracted_text ?? last.text ?? '');
  try {
    // What moved them: the policy line in the last thing we actually sent (not the absolve proposal).
    const lastSent = JSON.parse(kvGet(`lastsent:${sin.id}`) ?? '{"quotes":[]}') as { quotes: { text: string }[] };
    const argument = lastSent.quotes[0]?.text ? `cited their own policy: "${lastSent.quotes[0].text}"` : 'asked plainly and firmly, without a policy quote';
    await memory.remember({ id: sin.id, owner: sin.owner, kind: sin.kind ?? 'other', domain: sin.counterparty_domain ?? '', argument: argument.slice(0, 220), outcome: reading, days, practice: !!sin.practice });
    logEvent(sin.id, 'remembered', { as: 'precedent', argument: argument.slice(0, 120) });
  } catch (e) { logEvent(sin.id, 'remember_failed', { error: String(e).slice(0, 200) }); }
  update(sin.id, { state: 'absolved', absolved: now(), outcome });
  logEvent(sin.id, 'absolved', { outcome: reading, days, summarised: outcome !== reading });
  await tell(conn, sin, sin.owner_msg!, sin.owner, views.absolved(getSin(sin.id)!, ledgerUrl(sin), reading, kvGet(`boxlink:${sin.id}`) ?? ''));
}

async function destroySin(sin: Sin, why: string) {
  const d = await sprites.destroy(sin.sprite);
  // A Sprite that is already gone (404) is destroyed too. Anything else is not: the ledger never says
  // "destroyed" for a computer that still exists (it holds a slot), and the bell tries again.
  const gone = d.ok || d.status === 404;
  if (gone) update(sin.id, { destroyed: now() });
  logEvent(sin.id, gone ? 'destroyed' : 'destroy_failed', { sprite: sin.sprite, ok: gone, status: d.status, ms: d.ms, why });
}

// ---------- slots: each open sin holds a Sprite, and the operator's plan caps how many exist ----------

const OPEN = "state IN ('born','drafted','waiting','asked_owner')";
/** Sins holding a Sprite right now. */
export function openSins(): number { return (db.prepare(`SELECT COUNT(*) AS n FROM sins WHERE ${OPEN} AND destroyed IS NULL`).get() as { n: number }).n; }
/** Practice sins older than fifteen minutes give their Sprite back: their visitor has moved on. */
export async function expirePractice(): Promise<number> {
  const old = db.prepare(`SELECT * FROM sins WHERE practice = 1 AND ${OPEN} AND destroyed IS NULL AND created < ?`).all(new Date(Date.now() - config.practiceTtlMs).toISOString()) as unknown as Sin[];
  for (const s of old) {
    await destroySin(s, 'practice sin timed out after 15 minutes');
    update(s.id, { state: 'dropped', outcome: 'timed out (practice)' });
  }
  return old.length;
}
/** Is there a Sprite free for one more sin? Expires stale practice sins first. */
export async function slotFree(): Promise<boolean> {
  if (openSins() < config.maxOpenSins) return true;
  await expirePractice();
  return openSins() < config.maxOpenSins;
}

// ---------- the bell: follow-ups and anything a webhook missed ----------

export async function bell(): Promise<{ swept: boolean; followups: number; retried: number }> {
  await processInbox();
  await expirePractice(); // abandoned watches give their Sprites back
  // A closed sin whose computer could not be deleted still holds a Sprite: try again, at most five times.
  const undead = db.prepare("SELECT * FROM sins WHERE state IN ('absolved','dropped') AND destroyed IS NULL AND sprite IS NOT NULL").all() as unknown as Sin[];
  for (const s of undead) {
    const tries = Number(kvGet(`destroy_tries:${s.id}`) ?? 0);
    if (tries >= 5) continue;
    kvSet(`destroy_tries:${s.id}`, String(tries + 1));
    await destroySin(s, 'retried by the bell: the first delete did not go through');
  }
  const retried = await retryFailedBirths();
  let followups = 0;
  const stale = db.prepare("SELECT * FROM sins WHERE state = 'waiting' AND practice = 0 AND slept_at < ?").all(new Date(Date.now() - 4 * 86_400_000).toISOString()) as unknown as Sin[];
  if (stale.length) {
    const conn = await mail.confessorMail();
    for (const s of stale) {
      const r = await mail.reply(conn, config.inbox, s.cp_msg!, { text: views.followUp(s) });
      update(s.id, { cp_msg: r.message_id, slept_at: now() });
      logEvent(s.id, 'followed_up', { afterDays: 4 });
      followups++;
    }
  }
  kvSet('last_bell', now());
  return { swept: true, followups, retried };
}

/** Sins whose computer didn't start: try again on each bell for an hour (at most 6 attempts in all), then say so. */
async function retryFailedBirths(): Promise<number> {
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const failed = db.prepare("SELECT * FROM sins WHERE state = 'failed'").all() as unknown as Sin[];
  if (!failed.length) return 0;
  const conn = await mail.confessorMail();
  let n = 0;
  for (const s of failed) {
    if (kvGet(`gave_up:${s.id}`)) continue;
    const attempts = Number(kvGet(`attempts:${s.id}`) ?? 0);
    // A practice sin that failed is retried only while its visitor may still be watching (ten minutes).
    if (attempts >= 6 || s.created < since || (s.practice && s.created < new Date(Date.now() - 600_000).toISOString())) {
      kvSet(`gave_up:${s.id}`, now());
      logEvent(s.id, 'gave_up', { attempts });
      await tell(conn, s, s.owner_msg!, s.owner, views.gaveUp(s));
      continue;
    }
    try {
      const m = await mail.getMessage(conn, config.inbox, s.owner_msg!);
      if (await bringToLife(s, mail.parseForward(m), conn, s.owner_msg!)) n++;
    } catch (e) { logEvent(s.id, 'retry_error', { error: String(e).slice(0, 200) }); }
  }
  return n;
}

export { connection };
