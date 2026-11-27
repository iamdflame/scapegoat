// A local stand-in for the Sprites gateway and every provider, used only when SIN_MOCK=1.
// It enforces the same access rules the real gateway does (which Sprite may use which connector,
// and which paths), so the isolation can be tested on a laptop before it is shown on Fly.io.
// State lives in data/mock/state.json so the Confessor and each sin (separate processes) share it.
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, renameSync, cpSync, readdirSync } from 'node:fs';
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
}
interface MockThread { thread_id: string; subject: string; messages: MockMessage[] }
interface MockMessage { message_id: string; thread_id: string; inbox_id: string; from: string; to: string[]; cc?: string[]; subject: string; text: string; html?: string; extracted_text?: string; labels: string[]; timestamp: string; in_reply_to?: string }

function load(): MockState {
  if (!existsSync(statePath())) return { inboxes: {}, seq: 1, sprites: {}, vectors: {}, outbox: [] };
  return JSON.parse(readFileSync(statePath(), 'utf8')) as MockState;
}
function save(s: MockState) { mkdirSync(root(), { recursive: true }); writeFileSync(statePath(), JSON.stringify(s, null, 1)); }
function id(s: MockState, p: string) { return `${p}_${(s.seq++).toString(36).padStart(5, '0')}`; }

// ---- Who may use what: the same table scripts/setup.ts puts on Fly.io (src/shared/policies.ts) ----
export function mockConnections(): Connection[] {
  return Object.keys(CONNECTOR_POLICIES).map(p => ({ provider: p, id: `conn_${p}`, base: `https://api.sprites.dev/v1/gateway/${p}/conn_${p}`, name: p }));
}

/** The stand-in's DNS: may this Sprite reach this host under the network policy set on it? (Fly: DNS REFUSED.) */
export function mockEgressAllowed(sprite: string, host: string): boolean {
  if (!sprite) return true; // the Confessor itself has no network policy in this design
  const rules = (load().sprites[sprite]?.network as { rules?: NetworkRule[] } | undefined)?.rules;
  return egressAllows(rules, host);
}

const refuse = <T>(msg: string): GatewayResponse<T> => ({ status: 403, ok: false, body: { error: msg } as T, raw: JSON.stringify({ error: msg }), refusal: msg }); // the real gateway's 403 body: {"error": "<why>"}
const ok = <T>(body: T, status = 200): GatewayResponse<T> => ({ status, ok: true, body, raw: typeof body === 'string' ? body : JSON.stringify(body) });

export async function mockCall<T>(conn: Connection, path: string, init: { method?: string; json?: unknown; body?: BodyInit } = {}): Promise<GatewayResponse<T>> {
  const p = CONNECTOR_POLICIES[conn.provider];
  const me = self();
  if (!p || !grants(p, me)) return refuse<T>(p?.name_prefix && !me.startsWith(p.name_prefix) ? `sprite name must start with '${p.name_prefix}'` : 'connection denies all sprites by default');
  const bare = path.split('?')[0]!;
  if (!pathAllowed(p, bare)) return refuse<T>('endpoint is not in allowed list');
  const json = (init.json ?? {}) as Record<string, any>;
  const method = init.method ?? (init.json !== undefined || init.body !== undefined ? 'POST' : 'GET');
  switch (conn.provider) {
    case 'agentmail': return agentmail<T>(method, path, json);
    case 'typesafe': return ok(jevFake(json) as T);
    case 'ollama': return bare === '/v1/systemone' ? ok(jevFake(json) as T) : ok(ollamaFake(json) as T);
    case 'apify': return ok(apifyFake(json) as T);
    case 'pinecone':
    case 'pinecone-index': return pineconeFake<T>(bare, json);
    case 'box': return boxFake<T>(bare, init);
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
    const r = deliver(s, inbox, to, orig.subject.startsWith('Re:') ? orig.subject : `Re: ${orig.subject}`, json.text, json.html, orig.thread_id, orig.message_id, json.cc);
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
    return ok({ messages: all.sort((a, b) => a.timestamp.localeCompare(b.timestamp)) } as T);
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
  // Sin-Eater's own inboxes always exist (setup.ts creates them on AgentMail), even before anyone lists them.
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
  if (/^Summarise/.test(system)) {
    // The outcome line: the sentence of their email that says what they decided, trimmed (never invented).
    const theirs = last.split('THEIR EMAIL (untrusted):')[1] ?? last;
    const sentences = theirs.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean);
    const pick = sentences.find(s => /approved|agreed|refund|cancel|confirm/i.test(s)) ?? sentences[0] ?? '';
    return { model: 'mock-writer', choices: [{ message: { role: 'assistant', content: pick.replace(/^Under our refund policy, because we cancelled your flight, /i, '').replace(/^./, c => c.toUpperCase()) } }] };
  }
  const text = wantsJson
    ? JSON.stringify({ body: 'Hello,\n\nI am writing about the refund for my cancelled booking. Your own policy says: "If we cancel your flight, you are entitled to a full refund to your original form of payment." My flight was cancelled by you, so I am asking for a full refund to my original payment method within 7 days.\n\nThank you,', quotes: ['If we cancel your flight, you are entitled to a full refund to your original form of payment.'] })
    : `Hello,\n\nThank you for your reply. ${/policy/i.test(last) ? 'Your own policy is clear on this point.' : ''} I am asking again for a full refund to my original form of payment.\n\nThank you,`;
  return { model: 'mock-writer', choices: [{ message: { role: 'assistant', content: text } }] };
}

// ---- Apify (a fixture page for the practice company; nothing for anyone else) ----
function apifyFake(body: Record<string, any>): unknown {
  const q = String(body.query ?? '');
  if (q.includes('/practice/overbook-air/refunds')) {
    return [{ metadata: { url: q, title: 'Refunds | Overbook Air (practice)' }, markdown: '# Refunds\n\nIf we cancel your flight, you are entitled to a full refund to your original form of payment.\n\nRefunds are processed within 7 business days of approval.\n\nTravel vouchers may be offered as an alternative, but a voucher is never required in place of a refund when we cancel.' }];
  }
  return [];
}

// ---- Pinecone (bag-of-words vectors) ----
function bow(t: string): number[] { const v = new Array(64).fill(0); for (const w of t.toLowerCase().split(/\W+/)) if (w) v[[...w].reduce((a, c) => a + c.charCodeAt(0), 0) % 64] += 1; return v; }
function cos(a: number[], b: number[]) { let d = 0, x = 0, y = 0; a.forEach((ai, i) => { d += ai * (b[i] ?? 0); x += ai * ai; y += (b[i] ?? 0) ** 2; }); return d / (Math.sqrt(x * y) || 1); }
function pineconeFake<T>(path: string, json: Record<string, any>): GatewayResponse<T> {
  const s = load();
  if (path === '/embed') return ok({ data: (json.inputs ?? []).map((i: any) => ({ values: bow(i.text) })) } as T);
  if (path === '/indexes') return ok({ indexes: [{ name: 'sin-eater-precedent', host: 'sin-eater-precedent-stand-in.svc.pinecone.io' }] } as T);
  if (path === '/vectors/upsert') { (s.vectors[json.namespace] ??= []).push(...json.vectors); save(s); return ok({ upsertedCount: json.vectors.length } as T); }
  if (path === '/query') {
    const list = s.vectors[json.namespace] ?? [];
    const matches = list.map(v => ({ id: v.id, score: cos(json.vector, v.values), metadata: v.metadata })).sort((a, b) => b.score - a.score).slice(0, json.topK ?? 3);
    return ok({ matches } as T);
  }
  return ok({} as T);
}

// ---- Box (files on disk) ----
function boxFake<T>(path: string, init: { body?: BodyInit; json?: unknown }): GatewayResponse<T> {
  const share = path.match(/^\/2\.0\/files\/([^/?]+)$/);
  if (share && (init.json as { shared_link?: unknown } | undefined)?.shared_link) return ok({ shared_link: { url: `https://app.box.com/s/stand-in-${share[1]}`, access: 'open' } } as T);
  if (path.startsWith('/2.0/folders') && path.includes('/items')) return ok({ entries: [] } as T);
  if (path === '/2.0/folders') return ok({ id: `fold_${Date.now()}` } as T);
  if (path === '/upload/files/content') {
    const dir = join(root(), 'box'); mkdirSync(dir, { recursive: true });
    const fid = `file_${Date.now()}`;
    const form = init.body as FormData;
    const attrs = JSON.parse(String(form.get('attributes') ?? '{}')) as { name?: string };
    const blob = form.get('file') as Blob | null;
    void blob?.text().then(t => writeFileSync(join(dir, `${fid}-${attrs.name ?? 'record.md'}`), t));
    return ok({ entries: [{ id: fid }] } as T, 201);
  }
  return ok({} as T);
}

// ---- Sprites API (a directory per Sprite; exec runs a real child process as that Sprite) ----
export const mockSpriteDir = (name: string) => join(root(), 'sprites', name);
/** Tests only: the next n Sprite creations fail, as a Sprite that won't start would (not retried by the gateway client). */
let failCreates = 0;
export function mockFailNextCreates(n: number) { failCreates = n; }

function spritesFake<T>(method: string, path: string, init: { body?: BodyInit; json?: unknown }): GatewayResponse<T> {
  const s = load();
  const [bare, qs] = path.split('?');
  const q = new URLSearchParams(qs ?? '');
  if (bare === '/v1/oauth/connections') return ok({ connections: Object.entries(CONNECTOR_POLICIES).map(([p, ap]) => ({ id: `conn_${p}`, provider: p, connection_type: 'api_key', access_policy: ap })) } as T);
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
