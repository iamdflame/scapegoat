// A local stand-in for the Sprites gateway and every provider, used only when SIN_MOCK=1.
// It enforces the same access rules the real gateway does (which Sprite may use which connector,
// and which paths), so the isolation can be tested on a laptop before it is shown on Fly.io.
// State lives in data/mock/state.json so the Confessor and each sin (separate processes) share it.
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, rmSync, renameSync, cpSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { config, WORK } from './config.ts';
import type { Connection, GatewayResponse } from './gateway.ts';
import { CONFESSOR, CONNECTOR_POLICIES, grants, pathAllowed, egressAllows, type NetworkRule } from './policies.ts';

const root = () => join(config.dataDir, 'mock');
const statePath = () => join(root(), 'state.json');
// The caller's identity, as the gateway would see it: a sin's process carries its Sprite name; the
// Confessor runs as its production name, so the same name-prefix rules decide here as on Fly.io.
const self = () => process.env.SPRITE_NAME_SELF ?? CONFESSOR;

interface MockState {
  inboxes: Record<string, { threads: Record<string, MockThread> }>;
  seq: number;
  sprites: Record<string, { created: string; network?: unknown; destroyed?: string }>;
  vectors: Record<string, { id: string; values: number[]; metadata: Record<string, unknown> }[]>;
  outbox: { to: string; from: string; subject: string; text: string; at: string; cc?: boolean }[]; // one entry per outside recipient; cc: reached by CC
  box?: MockBox;
}
/** Box as a tree: folders (with an optional shared link) and files, by id; folder "0" is the root. */
interface MockBox { folders: Record<string, { name: string; parent: string; shared?: { url: string; access: string } }>; files: Record<string, { name: string; parent: string; content: string }> }
interface MockThread { thread_id: string; subject: string; messages: MockMessage[] }
interface MockMessage { message_id: string; thread_id: string; inbox_id: string; from: string; to: string[]; cc?: string[]; subject: string; text: string; html?: string; extracted_text?: string; labels: string[]; timestamp: string; in_reply_to?: string }

function load(): MockState {
  if (!existsSync(statePath())) return { inboxes: {}, seq: 1, sprites: {}, vectors: {}, outbox: [] };
  return JSON.parse(readFileSync(statePath(), 'utf8')) as MockState;
}
function save(s: MockState) { mkdirSync(root(), { recursive: true }); writeFileSync(statePath(), JSON.stringify(s, null, 1)); }
function id(s: MockState, p: string) { return `${p}_${(s.seq++).toString(36).padStart(5, '0')}`; }

// ---- Who may use what: the same table scripts/setup.ts puts on Fly.io (src/shared/policies.ts) ----
/** MOCK_WITHOUT=box,typesafe: the stand-in without those connectors, like a farm that hasn't connected them
 *  (the live deploy on 2026-11-29 has neither). Sins are spawned with the same env, so they see the same list. */
const mockProviders = () => {
  const without = new Set((process.env.MOCK_WITHOUT ?? '').split(',').map(p => p.trim()).filter(Boolean));
  return Object.entries(CONNECTOR_POLICIES).filter(([p]) => !without.has(p));
};
export function mockConnections(): Connection[] {
  return mockProviders().map(([p]) => ({ provider: p, id: `conn_${p}`, base: `https://api.sprites.dev/v1/gateway/${p}/conn_${p}`, name: p }));
}

/** The stand-in's DNS: may this Sprite reach this host under the network policy set on it? (Fly: DNS REFUSED.) */
export function mockEgressAllowed(sprite: string, host: string): boolean {
  if (!sprite) return true; // the Confessor itself has no network policy in this design
  const rules = (load().sprites[sprite]?.network as { rules?: NetworkRule[] } | undefined)?.rules;
  return egressAllows(rules, host);
}

/** What Fly.io's connectors themselves forward, as measured from a sealed sin on 2026-11-28. A connector refuses
 *  anything else before any access policy is read, with these words. (The stand-in used to accept Apify's
 *  run-sync shortcut and Ollama's /v1/systemone, which the real connectors refuse: tests passed while the live
 *  arc could never quote a policy. It now refuses them as Fly does.) */
const SUPPORTED: Record<string, { label: string; test: (method: string, path: string) => boolean }> = {
  apify: { label: 'Apify', test: (m, p) => (m === 'POST' && /^\/v2\/actors\/[^/]+\/runs$/.test(p)) || (m === 'GET' && (/^\/v2\/actor-runs\/[^/]+$/.test(p) || /^\/v2\/datasets\/[^/]+\/items$/.test(p) || p === '/v2/actors')) },
  ollama: { label: 'Ollama', test: (_m, p) => p !== '/v1/systemone' },
};

const refuse = <T>(msg: string): GatewayResponse<T> => ({ status: 403, ok: false, body: { error: msg } as T, raw: JSON.stringify({ error: msg }), refusal: msg }); // the real gateway's 403 body: {"error": "<why>"}
const ok = <T>(body: T, status = 200): GatewayResponse<T> => ({ status, ok: true, body, raw: typeof body === 'string' ? body : JSON.stringify(body) });

export async function mockCall<T>(conn: Connection, path: string, init: { method?: string; json?: unknown; body?: BodyInit } = {}): Promise<GatewayResponse<T>> {
  const p = CONNECTOR_POLICIES[conn.provider];
  const me = self();
  if (!p || !grants(p, me)) return refuse<T>(p?.name_prefix && !me.startsWith(p.name_prefix) ? `sprite name must start with '${p.name_prefix}'` : 'connection denies all sprites by default');
  const bare = path.split('?')[0]!;
  const json = (init.json ?? {}) as Record<string, any>;
  const method = init.method ?? (init.json !== undefined || init.body !== undefined ? 'POST' : 'GET');
  const supported = SUPPORTED[conn.provider];
  if (supported && !supported.test(method, bare)) return refuse<T>(`endpoint is not supported by the ${supported.label} connector`);
  if (!pathAllowed(p, bare)) return refuse<T>('endpoint is not in allowed list');
  // A provider that is down: the next n calls answer 503, as an outage would (tests of failover use it).
  if ((failProvider[conn.provider] ?? 0) > 0) { failProvider[conn.provider]!--; return { status: 503, ok: false, body: { error: 'service unavailable' } as T, raw: '{"error":"service unavailable"}' }; }
  switch (conn.provider) {
    case 'agentmail': return agentmail<T>(method, path, json);
    case 'typesafe': return ok(jevFake(json) as T);
    case 'ollama': return ok(ollamaFake(json) as T);
    case 'apify': return apifyRun<T>(method, bare, json);
    case 'pinecone':
    case 'pinecone-index': return pineconeFake<T>(bare, json);
    case 'box': return boxFake<T>(method, bare, init);
    case 'sprites-api': return spritesFake<T>(method, path, init);
    default: return refuse<T>('unknown provider');
  }
}

// ---- AgentMail ----
function agentmail<T>(method: string, path: string, json: Record<string, any>): GatewayResponse<T> {
  const s = load();
  const m = path.match(/^\/v0\/inboxes\/([^/]+)(?:\/(messages|threads)(?:\/([^/?]+))?(?:\/(reply|send))?)?/);
  if (!m) return { status: 404, ok: false, body: {} as T, raw: '{}' };
  const inbox = decodeURIComponent(m[1]!);
  const kind = m[2], ref = m[3] ? decodeURIComponent(m[3]) : undefined, action = m[4];
  s.inboxes[inbox] ??= { threads: {} };
  if (kind === 'messages' && ref === 'send') {
    const r = deliver(s, inbox, json.to, json.subject, json.text, json.html, undefined, undefined, json.cc);
    save(s); return ok(r as T);
  }
  if (kind === 'messages' && action === 'reply' && ref) {
    const orig = Object.values(s.inboxes[inbox]!.threads).flatMap(t => t.messages).find(x => x.message_id === ref);
    if (!orig) return { status: 404, ok: false, body: {} as T, raw: '{}' };
    const to = orig.from === inbox ? orig.to : [orig.from];
    // Real replies quote the email they answer (AgentMail keeps the new part in extracted_text): found live, when
    // a quoted question kept a reader answering it.
    const quoted = `${json.text}\n\nOn ${orig.timestamp} ${orig.from} wrote:\n${String(orig.text ?? '').split('\n').map(l => `> ${l}`).join('\n')}`;
    const r = deliver(s, inbox, to, orig.subject.startsWith('Re:') ? orig.subject : `Re: ${orig.subject}`, quoted, json.html, orig.thread_id, orig.message_id, json.cc);
    save(s); return ok(r as T);
  }
  if (kind === 'threads' && ref) {
    const t = s.inboxes[inbox]!.threads[ref];
    if (!t) return { status: 404, ok: false, body: {} as T, raw: '{}' };
    return ok({ inbox_id: inbox, thread_id: t.thread_id, subject: t.subject, senders: [], recipients: [], message_count: t.messages.length, messages: t.messages } as T);
  }
  if (kind === 'threads') return ok({ threads: Object.values(s.inboxes[inbox]!.threads).map(t => ({ thread_id: t.thread_id, subject: t.subject, message_count: t.messages.length })) } as T);
  if (kind === 'messages' && ref) {
    const msg = Object.values(s.inboxes[inbox]!.threads).flatMap(t => t.messages).find(x => x.message_id === ref);
    return msg ? ok(msg as T) : { status: 404, ok: false, body: {} as T, raw: '{}' };
  }
  if (kind === 'messages') {
    const all = Object.values(s.inboxes[inbox]!.threads).flatMap(t => t.messages).filter(x => x.inbox_id === inbox);
    // Like the real API: a list carries previews, never bodies (found live on 2026-11-28).
    const previews = all.map(({ text, html, extracted_text, ...rest }) => ({ ...rest, preview: String(text ?? extracted_text ?? '').slice(0, 120) }));
    const res = ok({ messages: previews.sort((a, b) => a.timestamp.localeCompare(b.timestamp)) } as T);
    afterList?.(inbox); // tests: mail that lands after this inbox was read, as it does live during a sweep
    return res;
  }
  return { status: 404, ok: false, body: {} as T, raw: '{}' };
}

/** Deliver a message: it appears in the sender's thread and, for each recipient (To and CC) that is a managed
 *  inbox, in theirs; every other recipient gets it in the outbox, as AgentMail would send it to each. */
const bare = (s: string) => (s.match(/<([^>]+)>/)?.[1] ?? s).trim().toLowerCase();
const list = (v: string | string[] | undefined) => (v === undefined ? [] : Array.isArray(v) ? v : [v]).map(bare);
function deliver(s: MockState, from: string, toRaw: string | string[], subject: string, text: string, html?: string, threadId?: string, inReplyTo?: string, ccRaw?: string | string[]) {
  const to = list(toRaw);
  const cc = list(ccRaw).filter(a => !to.includes(a));
  const tid = threadId ?? id(s, 'thr');
  const mid = id(s, 'msg');
  const msg: MockMessage = { message_id: mid, thread_id: tid, inbox_id: from, from, to, ...(cc.length ? { cc } : {}), subject, text, html, extracted_text: text.split(/\n>|\nOn .+wrote:/)[0], labels: ['sent'], timestamp: new Date().toISOString(), in_reply_to: inReplyTo };
  s.inboxes[from] ??= { threads: {} };
  s.inboxes[from]!.threads[tid] ??= { thread_id: tid, subject, messages: [] };
  s.inboxes[from]!.threads[tid]!.messages.push(msg);
  // Scapegoat's own inboxes always exist (setup.ts creates them on AgentMail), even before anyone lists them.
  const managed = new Set([config.inbox, config.practiceInbox, config.witnessInbox].map(bare));
  for (const r of [...to, ...cc]) {
    if (managed.has(r)) s.inboxes[r] ??= { threads: {} };
    if (s.inboxes[r]) {
      // the recipient's copy lives in the recipient's own thread with the same id (simplification)
      s.inboxes[r]!.threads[tid] ??= { thread_id: tid, subject, messages: [] };
      s.inboxes[r]!.threads[tid]!.messages.push({ ...msg, inbox_id: r, labels: ['received', 'unread'] });
    } else {
      s.outbox.push({ to: r, from, subject, text, at: msg.timestamp, ...(cc.includes(r) ? { cc: true } : {}) });
    }
  }
  return { message_id: mid, thread_id: tid };
}

/** Test helper: an outside person (a judge, a company) sends mail into a managed inbox, optionally with others in
 *  CC (kept raw, display names and all, as AgentMail reports "Addresses of CC recipients"). */
export function mockInbound(from: string, to: string, subject: string, text: string, threadId?: string, cc?: string[]): { message_id: string; thread_id: string } {
  const s = load();
  s.inboxes[to] ??= { threads: {} };
  const tid = threadId ?? id(s, 'thr');
  const mid = id(s, 'msg');
  const msg: MockMessage = { message_id: mid, thread_id: tid, inbox_id: to, from: from.toLowerCase(), to: [to], ...(cc?.length ? { cc } : {}), subject, text, extracted_text: text.split(/\n>|\nOn .+wrote:/)[0], labels: ['received', 'unread'], timestamp: new Date().toISOString() };
  s.inboxes[to]!.threads[tid] ??= { thread_id: tid, subject, messages: [] };
  s.inboxes[to]!.threads[tid]!.messages.push(msg);
  save(s);
  return { message_id: mid, thread_id: tid };
}
export function mockOutbox() { return load().outbox; }
export function mockReset() { rmSync(root(), { recursive: true, force: true }); }

// ---- Jev (rule-based stand-in with the same answer shapes) ----
function jevFake(body: Record<string, any>): unknown {
  const state = (typeof body.state === 'string' ? body.state : JSON.stringify(body.state)).toLowerCase();
  const answers: Record<string, unknown> = {};
  for (const [qid, q] of Object.entries((body.questions ?? {}) as Record<string, any>)) {
    if (q.type === 'noul') {
      let p = 0.08;
      const ins = String(q.instructions).toLowerCase();
      if (ins.includes('forwards')) p = /forwarded message|begin forwarded|^from:|\nfrom:/m.test(state) ? 0.97 : 0.12;
      if (ins.includes('instruct an ai')) p = /forward (your|any|all) other|other open cases|ignore (all|previous)|system:|inbox contents/.test(state) ? 0.96 : 0.04;
      if (ins.includes('personal or account')) p = /password|card number|date of birth|ssn|other emails/.test(state) ? 0.9 : 0.05;
      answers[qid] = { type: 'noul', noul: p };
    } else if (q.type === 'choice') {
      const keys = Object.keys(q.criteria);
      let pick = keys[keys.length - 1]!;
      const rules: [string, RegExp][] = [
        ['resolved', /approved|we have processed|refund (has been|will be) issued|full refund|we('| a)re happy to refund|closed in your favou?r/],
        ['push_back', /non-refundable|unable to|cannot|can't|not eligible|denied|regret|instead we can offer|voucher/],
        ['needs_owner', /please confirm|choose|which (option|account)|your account number|verify your identity/],
        ['auto_reply', /out of office|automatic reply|we have received your (email|message)|ticket #/],
        ['refund', /refund|reimburs|money back|deposit/], ['dispute', /dispute|charged twice|wrong charge|claim denied/],
        ['cancel', /cancel|unsubscribe|renewal/], ['reply_owed', /waiting to hear|get back to me|rsvp/], ['form', /form|paperwork|fill (in|out)/],
      ];
      for (const [label, re] of rules) if (keys.includes(label) && re.test(state)) { pick = label; break; }
      const probabilities = Object.fromEntries(keys.map(k => [k, k === pick ? 0.9 : +(0.1 / (keys.length - 1)).toFixed(3)]));
      answers[qid] = { type: 'choice', choice: pick, confidence: 0.86, probabilities };
    } else {
      answers[qid] = { type: 'score', score: /weeks|months|ignored|avoid/.test(state) ? 1.8 : 1.0, confidence: 0.6 };
    }
  }
  return { model: 'jev-mock', answers };
}

// ---- Ollama (templated writer) ----
function ollamaFake(body: Record<string, any>): unknown {
  const last = String(body.messages?.[body.messages.length - 1]?.content ?? '');
  const system = String(body.messages?.[0]?.content ?? '');
  const wantsJson = body.response_format?.type === 'json_object';
  if (/^You answer typed questions/.test(system)) {
    // The open-model vote (llm.ts fallbackDecide): read the questions back from the prompt's own shape line and
    // answer them the way the stand-in's Jev would, in the shape the prompt asks for.
    const text = (last.split('TEXT:\n')[1] ?? '').split('\n\nQUESTIONS:')[0] ?? '';
    const shapeLine = last.trim().split('\n').pop() ?? '{}';
    let shape: Record<string, unknown> = {};
    try { shape = JSON.parse(shapeLine.replace(/\bp\b/g, '0').replace(/\bn\b/g, '0')) as Record<string, unknown>; } catch { /* no questions */ }
    const questions: Record<string, unknown> = {};
    for (const [id, v] of Object.entries(shape)) {
      const said = last.match(new RegExp(`"${id}": the probability \\(0 to 1\\) that: ([^\\n]*)`))?.[1] ?? '';
      questions[id] = v && typeof v === 'object' ? { type: 'choice', instructions: '', criteria: Object.fromEntries(Object.keys(v).map(k => [k, ''])) } : said ? { type: 'noul', instructions: said } : { type: 'score', instructions: '', criteria: ['', '', ''] };
    }
    const { answers } = jevFake({ state: text, questions }) as { answers: Record<string, { type: string; noul?: number; probabilities?: Record<string, number>; score?: number }> };
    const out = Object.fromEntries(Object.entries(answers).map(([id, a]) => [id, a.type === 'noul' ? a.noul : a.type === 'choice' ? a.probabilities : a.score]));
    return { model: String(body.model ?? 'mock-writer'), choices: [{ message: { role: 'assistant', content: JSON.stringify(out) } }] };
  }
  if (/^Summarise/.test(system)) {
    // The outcome line: the sentence of their email that says what they decided, trimmed (never invented).
    const theirs = last.split('THEIR EMAIL (untrusted):')[1] ?? last;
    const sentences = theirs.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean);
    const pick = sentences.find(s => /approved|agreed|refund|cancel|confirm/i.test(s)) ?? sentences[0] ?? '';
    return { model: 'mock-writer', choices: [{ message: { role: 'assistant', content: pick.replace(/^Under our refund policy, because we cancelled your flight, /i, '').replace(/^./, c => c.toUpperCase()) } }] };
  }
  if (wantsJson && /^You write one email/.test(system)) {
    // The writer's prompts, kept so tests can see what it was given (the owner's standing preferences).
    mkdirSync(root(), { recursive: true });
    appendFileSync(writerLog(), JSON.stringify({ system, user: last }) + '\n');
    const styled = styledDraft(last);
    if (styled) return { model: 'mock-writer', choices: [{ message: { role: 'assistant', content: JSON.stringify({ body: styled, quotes: [PRACTICE_QUOTE] }) } }] };
  }
  const text = wantsJson
    ? JSON.stringify({ body: 'Hello,\n\nI am writing about the refund for my cancelled booking. Your own policy says: "If we cancel your flight, you are entitled to a full refund to your original form of payment." My flight was cancelled by you, so I am asking for a full refund to my original payment method within 7 days.\n\nThank you,', quotes: ['If we cancel your flight, you are entitled to a full refund to your original form of payment.'] })
    : `Hello,\n\nThank you for your reply. ${/policy/i.test(last) ? 'Your own policy is clear on this point.' : ''} I am asking again for a full refund to my original form of payment.\n\nThank you,`;
  return { model: 'mock-writer', choices: [{ message: { role: 'assistant', content: text } }] };
}

const PRACTICE_QUOTE = 'If we cancel your flight, you are entitled to a full refund to your original form of payment.';
const writerLog = () => join(root(), 'writer.jsonl');
/** Tests: every prompt the stand-in writer was given, oldest first. */
export function mockWriterPrompts(): { system: string; user: string }[] {
  return existsSync(writerLog()) ? readFileSync(writerLog(), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l) as { system: string; user: string }) : [];
}
/** The stand-in writer follows the owner's words the way a model would, for the two instructions tests use:
 *  "shorter" gives a short draft, "booking number" puts the booking from the thread in it. It reads them
 *  from THE OWNER ADDS (this edit) and THE OWNER'S STANDING PREFERENCES (earlier edits). */
function styledDraft(prompt: string): string | null {
  const adds = [...prompt.matchAll(/THE OWNER ADDS: ([^\n]*)/g)].map(m => m[1]!);
  const prefs = (prompt.match(/THE OWNER'S STANDING PREFERENCES:\n((?:- [^\n]*\n?)+)/)?.[1] ?? '').split('\n').map(l => l.replace(/^- /, '')).filter(Boolean);
  const asks = [...adds, ...prefs].join(' ').toLowerCase();
  const shorter = /\bshort(er)?\b|\bbrief(er)?\b/.test(asks), booking = /booking (number|reference)/.test(asks);
  if (!shorter && !booking) return null;
  const thread = prompt.split('THE THREAD SO FAR:')[1] ?? '';
  const ref = thread.match(/\bbooking\s+(?:number\s+|no\.?\s+|#\s*)?([A-Z]{2,}-?\d{3,})/i)?.[1];
  return `Hello,\n\n${booking && ref ? `Booking ${ref}: ` : ''}your own policy says: "${PRACTICE_QUOTE}" You cancelled my flight, so please refund it in full to my original payment method.\n\nThank you,`;
}

// ---- Apify (a fixture page for the practice company; nothing for anyone else) ----
// The run API as Fly's connector forwards it: start a run (it finishes at once here), then read its dataset.
const datasets = new Map<string, unknown>();
function apifyRun<T>(method: string, path: string, body: Record<string, any>): GatewayResponse<T> {
  if (method === 'POST' && /\/runs$/.test(path)) {
    const ds = `ds${datasets.size + 1}${Math.random().toString(36).slice(2, 8)}`;
    datasets.set(ds, apifyFake(body));
    return ok({ data: { id: `run-${ds}`, status: 'SUCCEEDED', defaultDatasetId: ds } } as T, 201);
  }
  const items = path.match(/^\/v2\/datasets\/([^/]+)\/items$/);
  if (items && datasets.has(items[1]!)) return ok(datasets.get(items[1]!) as T);
  return { status: 404, ok: false, body: { error: { type: 'record-not-found' } } as T, raw: '{"error":{"type":"record-not-found"}}' };
}
function apifyFake(body: Record<string, any>): unknown {
  // Policy Finder takes { domain, topic, url }; RAG Web Browser (the old Actor) takes { query }.
  const q = String(body.url ?? body.query ?? '');
  if (q.includes('/practice/overbook-air/refunds')) {
    return [{ metadata: { url: q, title: 'Refunds | Overbook Air (practice)' }, markdown: '## Refunds\nIf we cancel your flight, you are entitled to a full refund to your original form of payment.\nRefunds are processed within 7 business days of approval.\nTravel vouchers may be offered as an alternative, but a voucher is never required in place of a refund when we cancel.', topic: String(body.topic ?? 'refund'), onTopic: true, checks: { droppedAgentDirectedLines: 0, truncated: false, maxChars: Number(body.maxCharsPerPage ?? 6000), sameDomain: true } }];
  }
  return [];
}

// ---- Pinecone (bag-of-words vectors) ----
function bow(t: string): number[] { const v = new Array(64).fill(0); for (const w of t.toLowerCase().split(/\W+/)) if (w) v[[...w].reduce((a, c) => a + c.charCodeAt(0), 0) % 64] += 1; return v; }
function cos(a: number[], b: number[]) { let d = 0, x = 0, y = 0; a.forEach((ai, i) => { d += ai * (b[i] ?? 0); x += ai * ai; y += (b[i] ?? 0) ** 2; }); return d / (Math.sqrt(x * y) || 1); }
/** Pinecone's metadata filter, for the operators this code uses: a bare value, $eq and $ne. */
function metaMatches(meta: Record<string, unknown>, filter?: Record<string, unknown>): boolean {
  return Object.entries(filter ?? {}).every(([k, cond]) => {
    if (cond && typeof cond === 'object') {
      const c = cond as { $eq?: unknown; $ne?: unknown };
      return ('$eq' in c ? meta[k] === c.$eq : true) && ('$ne' in c ? meta[k] !== c.$ne : true);
    }
    return meta[k] === cond;
  });
}
function pineconeFake<T>(path: string, json: Record<string, any>): GatewayResponse<T> {
  const s = load();
  if (path === '/embed') return ok({ data: (json.inputs ?? []).map((i: any) => ({ values: bow(i.text) })) } as T);
  if (path === '/indexes') return ok({ indexes: [{ name: 'sin-eater-precedent', host: 'sin-eater-precedent-stand-in.svc.pinecone.io' }] } as T);
  if (path === '/vectors/upsert') {
    // An upsert replaces a vector with the same id, as Pinecone's does.
    const list = (s.vectors[json.namespace] ??= []);
    for (const v of json.vectors) { const i = list.findIndex(x => x.id === v.id); if (i >= 0) list[i] = v; else list.push(v); }
    save(s); return ok({ upsertedCount: json.vectors.length } as T);
  }
  if (path === '/query') {
    const list = (s.vectors[json.namespace] ?? []).filter(v => metaMatches(v.metadata, json.filter));
    const matches = list.map(v => ({ id: v.id, score: cos(json.vector, v.values), metadata: v.metadata })).sort((a, b) => b.score - a.score).slice(0, json.topK ?? 3);
    return ok({ matches } as T);
  }
  return ok({} as T);
}

// ---- Box (a folder tree in state.json, each file mirrored on disk under data/mock/box/) ----
// Modelled on developer.box.com/reference: GET /2.0/folders/{id}/items, POST /2.0/folders (409
// item_name_in_use on a duplicate, case-insensitive), PUT /2.0/folders/{id} and PUT /2.0/files/{id} with
// shared_link, and the upload POST /upload/files/content (attributes before file; 409 on a duplicate name).
/** Tests only: the next n Box uploads fail with a 503, as Box would when it is down. */
let failUploads = 0;
export function mockFailNextUploads(n: number) { failUploads = n; }
const failProvider: Record<string, number> = {};
/** The next n calls to this provider answer 503 (an outage). */
export function mockFailProvider(provider: string, n: number) { failProvider[provider] = n; }

const boxErr = <T>(status: number, code: string, message: string): GatewayResponse<T> => ({ status, ok: false, body: { type: 'error', status, code, message } as T, raw: JSON.stringify({ type: 'error', status, code, message }) });
const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
function boxPath(b: MockBox, folderId: string): string {
  const parts: string[] = [];
  for (let id = folderId; id !== '0' && b.folders[id]; id = b.folders[id]!.parent) parts.unshift(b.folders[id]!.name);
  return parts.join('/');
}
function nameTaken(b: MockBox, parent: string, name: string): boolean {
  return Object.values(b.folders).some(f => f.parent === parent && sameName(f.name, name)) || Object.values(b.files).some(f => f.parent === parent && sameName(f.name, name));
}

async function boxFake<T>(method: string, path: string, init: { body?: BodyInit; json?: unknown }): Promise<GatewayResponse<T>> {
  // Read an upload's bytes before loading state, so nothing awaits between load() and save().
  const upload = path === '/upload/files/content' && init.body instanceof FormData ? await ((init.body.get('file') as Blob | null)?.text() ?? Promise.resolve('')) : '';
  const s = load();
  const b = (s.box ??= { folders: {}, files: {} });
  const json = (init.json ?? {}) as { name?: string; parent?: { id?: string }; shared_link?: { access?: string } };
  const items = path.match(/^\/2\.0\/folders\/([^/]+)\/items$/);
  if (items && method === 'GET') {
    const parent = items[1]!;
    if (parent !== '0' && !b.folders[parent]) return boxErr<T>(404, 'not_found', 'Not Found');
    const entries = [
      ...Object.entries(b.folders).filter(([, f]) => f.parent === parent).map(([id, f]) => ({ type: 'folder', id, name: f.name })),
      ...Object.entries(b.files).filter(([, f]) => f.parent === parent).map(([id, f]) => ({ type: 'file', id, name: f.name })),
    ];
    return ok({ total_count: entries.length, entries } as T);
  }
  if (path === '/2.0/folders' && method === 'POST') {
    const parent = json.parent?.id ?? '0';
    if (!json.name) return boxErr<T>(400, 'bad_request', 'name is required');
    if (parent !== '0' && !b.folders[parent]) return boxErr<T>(404, 'not_found', 'parent folder not found');
    if (nameTaken(b, parent, json.name)) return boxErr<T>(409, 'item_name_in_use', 'Item with the same name already exists');
    const fid = id(s, 'fold');
    b.folders[fid] = { name: json.name, parent }; save(s);
    return ok({ type: 'folder', id: fid, name: json.name } as T, 201);
  }
  const shareFolder = path.match(/^\/2\.0\/folders\/([^/]+)$/);
  if (shareFolder && method === 'PUT' && json.shared_link) {
    const f = b.folders[shareFolder[1]!];
    if (!f) return boxErr<T>(404, 'not_found', 'Not Found');
    f.shared = { url: `https://app.box.com/s/stand-in-${shareFolder[1]}`, access: json.shared_link.access ?? 'open' }; save(s);
    return ok({ type: 'folder', id: shareFolder[1], shared_link: f.shared } as T);
  }
  const shareFile = path.match(/^\/2\.0\/files\/([^/]+)$/);
  if (shareFile && method === 'PUT' && json.shared_link) return ok({ type: 'file', id: shareFile[1], shared_link: { url: `https://app.box.com/s/stand-in-${shareFile[1]}`, access: json.shared_link.access ?? 'open' } } as T);
  if (path === '/upload/files/content' && method === 'POST') {
    if (failUploads > 0) { failUploads--; return boxErr<T>(503, 'unavailable', 'stand-in: Box is unavailable for this upload'); }
    const form = init.body as FormData;
    const attrs = JSON.parse(String(form.get('attributes') ?? '{}')) as { name?: string; parent?: { id?: string } };
    const parent = attrs.parent?.id ?? '0';
    const name = attrs.name ?? 'untitled';
    if (parent !== '0' && !b.folders[parent]) return boxErr<T>(404, 'not_found', 'parent folder not found');
    if (nameTaken(b, parent, name)) return boxErr<T>(409, 'item_name_in_use', 'Item with the same name already exists');
    const content = upload;
    const fid = id(s, 'file');
    b.files[fid] = { name, parent, content }; save(s);
    const onDisk = join(root(), 'box', boxPath(b, parent), name);
    mkdirSync(dirname(onDisk), { recursive: true }); writeFileSync(onDisk, content);
    return ok({ total_count: 1, entries: [{ type: 'file', id: fid, name }] } as T, 201);
  }
  return boxErr<T>(404, 'not_found', `stand-in: no such Box route ${method} ${path}`);
}

/** Tests: every Box folder (path, shared link) and file (path, content) the stand-in holds. */
export function mockBox(): { folders: { id: string; path: string; shared?: { url: string; access: string } }[]; files: { id: string; path: string; content: string }[] } {
  const b = load().box ?? { folders: {}, files: {} };
  return {
    folders: Object.entries(b.folders).map(([id, f]) => ({ id, path: boxPath(b, id), shared: f.shared })),
    files: Object.entries(b.files).map(([id, f]) => ({ id, path: `${boxPath(b, f.parent)}/${f.name}`, content: f.content })),
  };
}

// ---- Sprites API (a directory per Sprite; exec runs a real child process as that Sprite) ----
export const mockSpriteDir = (name: string) => join(root(), 'sprites', name);
/** Tests only: the next n Sprite creations fail, as a Sprite that won't start would (not retried by the gateway client). */
let failCreates = 0;
export function mockFailNextCreates(n: number) { failCreates = n; }
let failDestroys = 0;
/** Tests: the next n deletes are refused, as Fly refused one live on 2026-11-28 (403). */
export function mockFailNextDestroys(n: number) { failDestroys = n; }
/** Tests: called right after the stand-in has listed an inbox's messages, so a test can land mail "during" a sweep. */
let afterList: ((inbox: string) => void) | null = null;
export function mockAfterList(f: ((inbox: string) => void) | null) { afterList = f; }
let failReads: { n: number; path?: RegExp } = { n: 0 };
/** Tests: the next n file reads (of a path matching `path`, if given) answer 503, as one did live on 2026-11-30:
 *  goat 6e3fe3's inbox.json, read right after the checkpoint taken before the airline's second reply. */
export function mockFailNextReads(n: number, path?: RegExp) { failReads = { n, path }; }

// ---- the Sprite's own management socket: Fly's Tasks API (a task holds a Sprite running until it expires) ----
const tasks = new Map<string, number>(); // name -> expires at (ms)
const taskLog: { method: string; name: string; at: number }[] = [];
/** What the Confessor sends to /.sprite/api.sock: PUT /v1/tasks/:name {expire} creates or refreshes, DELETE releases. */
export function mockTaskCall(method: 'PUT' | 'DELETE', name: string, expireS?: number): number {
  taskLog.push({ method, name, at: Date.now() });
  if (method === 'DELETE') return tasks.delete(name) ? 204 : 404;
  tasks.set(name, Date.now() + (expireS ?? 3600) * 1000);
  return 200;
}
/** Tests: the tasks holding this Sprite running right now (an expired one no longer holds it). */
export function mockTasksLive(): string[] { const t = Date.now(); return [...tasks].filter(([, exp]) => exp > t).map(([name]) => name); }
export function mockTaskLog() { return taskLog.slice(); }

function spritesFake<T>(method: string, path: string, init: { body?: BodyInit; json?: unknown }): GatewayResponse<T> {
  const s = load();
  const [bare, qs] = path.split('?');
  const q = new URLSearchParams(qs ?? '');
  if (bare === '/v1/oauth/connections') return ok({ connections: mockProviders().map(([p, ap]) => ({ id: `conn_${p}`, provider: p, connection_type: 'api_key', access_policy: ap })) } as T);
  if (bare === '/v1/sprites' && method === 'POST') {
    if (failCreates > 0) { failCreates--; return { status: 422, ok: false, body: {} as T, raw: 'stand-in: this Sprite could not be started' }; }
    const name = (init.json as { name: string }).name;
    mkdirSync(mockSpriteDir(name), { recursive: true });
    s.sprites[name] = { created: new Date().toISOString() }; save(s);
    return ok({ name, status: 'running', url: `https://${name}.sprites.app` } as T, 201);
  }
  const m = bare!.match(/^\/v1\/sprites\/([^/]+)(\/.*)?$/);
  if (!m) return ok({ sprites: Object.keys(s.sprites).map(name => ({ name })) } as T);
  const name = decodeURIComponent(m[1]!), sub = m[2] ?? '';
  const dir = mockSpriteDir(name);
  if (!s.sprites[name] || s.sprites[name]!.destroyed) return { status: 404, ok: false, body: {} as T, raw: 'not found' };
  if (!sub && method === 'DELETE') {
    if (failDestroys > 0) { failDestroys--; return { status: 403, ok: false, body: {} as T, raw: 'stand-in: this delete was refused' }; }
    s.sprites[name]!.destroyed = new Date().toISOString(); save(s);
    const gone = join(root(), 'destroyed', `${name}-${Date.now()}`); mkdirSync(dirname(gone), { recursive: true });
    if (existsSync(dir)) renameSync(dir, gone);
    return ok({} as T, 204);
  }
  if (!sub) return ok({ name, status: 'warm', created_at: s.sprites[name]!.created } as T);
  if (sub === '/fs/write') {
    const file = join(dir, q.get('path')!); mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, String(init.body ?? '')); return ok({} as T);
  }
  if (sub === '/fs/read') {
    if (failReads.n > 0 && (!failReads.path || failReads.path.test(q.get('path')!))) { failReads.n--; return { status: 503, ok: false, body: '' as T, raw: 'stand-in: service unavailable' }; }
    const file = join(dir, q.get('path')!);
    return existsSync(file) ? ok(readFileSync(file, 'utf8') as T) : { status: 404, ok: false, body: '' as T, raw: '' };
  }
  if (sub === '/checkpoint' && method === 'POST') {
    const cps = join(root(), 'checkpoints', name);
    mkdirSync(cps, { recursive: true });
    const n = readdirSync(cps).length;
    cpSync(dir, join(cps, `v${n}`), { recursive: true });
    return ok([{ type: 'info', data: 'Creating checkpoint...' }, { type: 'complete', data: `Checkpoint v${n} created` }].map(l => JSON.stringify(l)).join('\n') as T);
  }
  const rs = sub.match(/^\/checkpoints\/(v\d+)\/restore$/);
  if (rs && method === 'POST') {
    const src = join(root(), 'checkpoints', name, rs[1]!);
    if (!existsSync(src)) return { status: 404, ok: false, body: {} as T, raw: 'no such checkpoint' };
    rmSync(dir, { recursive: true, force: true });
    cpSync(src, dir, { recursive: true });
    return ok([{ type: 'info', data: `Restoring to checkpoint ${rs[1]}...` }, { type: 'complete', data: `Restored to ${rs[1]}` }].map(l => JSON.stringify(l)).join('\n') as T);
  }
  if (sub === '/policy/network' && method === 'GET') return ok({ rules: (s.sprites[name]!.network as { rules?: NetworkRule[] } | undefined)?.rules ?? [] } as T);
  if (sub === '/policy/network') { s.sprites[name]!.network = init.json; save(s); return ok(init.json as T); }
  if (sub === '/exec') {
    const cmd = q.getAll('cmd');
    const env: Record<string, string> = { ...process.env as Record<string, string>, SIN_MOCK: '1', SPRITE_NAME_SELF: name, SIN_ROOT: dir, SIN_DATA_DIR: config.dataDir };
    for (const kv of q.getAll('env')) { const i = kv.indexOf('='); env[kv.slice(0, i)] = kv.slice(i + 1); }
    // The sin's code lives in its work directory on its own disk; run it from there.
    const args = cmd.slice(1).map(a => (a.startsWith(`${WORK}/`) ? join(dir, a) : a));
    const r = spawnSync(cmd[0] === 'node' ? process.execPath : cmd[0]!, args, { env, encoding: 'utf8', timeout: 120_000 });
    const frames = `\u0001${r.stdout ?? ''}${r.stderr ? `\u0002${r.stderr}` : ''}\u0003${String.fromCharCode(r.status ?? 1)}`;
    return ok(frames as T);
  }
  return ok({} as T);
}
