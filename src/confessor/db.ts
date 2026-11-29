// The Confessor's ledger: every sin, every event in its life, on the Confessor Sprite's own disk.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { config } from '../shared/config.ts';

mkdirSync(config.dataDir, { recursive: true });
export const db = new DatabaseSync(join(config.dataDir, 'ledger.db'));
db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS sins (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  owner_name TEXT,
  sprite TEXT NOT NULL,
  state TEXT NOT NULL,
  kind TEXT, kind_p REAL, decided_by TEXT,
  ask TEXT,
  counterparty TEXT, counterparty_domain TEXT,
  subject TEXT,
  owner_thread TEXT, owner_msg TEXT,
  cp_thread TEXT, cp_msg TEXT,
  practice INTEGER NOT NULL DEFAULT 0,
  proposal TEXT,
  created TEXT NOT NULL,
  slept_at TEXT,
  absolved TEXT, destroyed TEXT,
  outcome TEXT, box_path TEXT,
  public_token TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sins_owner ON sins(owner);
CREATE INDEX IF NOT EXISTS sins_cp_thread ON sins(cp_thread);
CREATE INDEX IF NOT EXISTS sins_owner_thread ON sins(owner_thread);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sin_id TEXT,
  ts TEXT NOT NULL,
  type TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS events_sin ON events(sin_id, id);
CREATE TABLE IF NOT EXISTS seen (message_id TEXT PRIMARY KEY, ts TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS quota (owner TEXT NOT NULL, day TEXT NOT NULL, sins INTEGER NOT NULL DEFAULT 0, practice INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(owner, day));
CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS coowners (sin_id TEXT NOT NULL, addr TEXT NOT NULL, PRIMARY KEY(sin_id, addr));
`);

export type SinState = 'born' | 'drafted' | 'waiting' | 'asked_owner' | 'absolved' | 'dropped' | 'failed';

export interface Sin {
  id: string; owner: string; owner_name: string | null; sprite: string; state: SinState;
  kind: string | null; kind_p: number | null; decided_by: string | null; ask: string | null;
  counterparty: string | null; counterparty_domain: string | null; subject: string | null;
  owner_thread: string | null; owner_msg: string | null; cp_thread: string | null; cp_msg: string | null;
  practice: number; proposal: string | null; created: string; slept_at: string | null;
  absolved: string | null; destroyed: string | null; outcome: string | null; box_path: string | null; public_token: string;
}

export const now = () => new Date().toISOString();

export function logEvent(sinId: string | null, type: string, data: Record<string, unknown> = {}) {
  db.prepare('INSERT INTO events (sin_id, ts, type, data) VALUES (?, ?, ?, ?)').run(sinId, now(), type, scrub(JSON.stringify(data)));
}

/** Events can reach public ledgers, and platform errors can name the operator's account (a fly.io plan link
 *  carried the org slug, seen live on 2026-11-28): account paths are cut to their first segment. */
export function scrub(s: string): string {
  return s.replace(/(https?:\/\/(?:[\w-]+\.)*fly\.io\/(?:change-plan|dashboard|orgs?|billing|organizations)\/)[^\s"'\\/]+(?:\/[^\s"'\\]*)?/gi, '$1…');
}

export function getSin(id: string): Sin | undefined { return db.prepare('SELECT * FROM sins WHERE id = ?').get(id) as Sin | undefined; }
export function sinByCpThread(t: string): Sin | undefined { return db.prepare('SELECT * FROM sins WHERE cp_thread = ?').get(t) as Sin | undefined; }
export function sinByOwnerThread(t: string): Sin | undefined { return db.prepare("SELECT * FROM sins WHERE owner_thread = ? ORDER BY created DESC").get(t) as Sin | undefined; }
/** Open sins that have already written to this address (after AMEN, so they hold a thread with it): the only sins a
 *  reply in a new thread may go to, and only when there is exactly one (never a guess across sins or owners). */
export function sinsWrittenTo(addr: string): Sin[] { return db.prepare("SELECT * FROM sins WHERE counterparty = ? AND state IN ('waiting','asked_owner') AND cp_thread IS NOT NULL AND destroyed IS NULL").all(addr) as unknown as Sin[]; }
/** Is this address the other side of any sin, in any state? Such mail is never treated as a new forward's owner. */
export function isCounterparty(addr: string): boolean { return !!db.prepare('SELECT 1 FROM sins WHERE counterparty = ? LIMIT 1').get(addr); }
export function sinBySubject(fragment: string): Sin | undefined { return db.prepare('SELECT * FROM sins WHERE subject LIKE ? ORDER BY created DESC').get(`%${fragment}%`) as Sin | undefined; }
export function events(sinId: string) { return (db.prepare('SELECT * FROM events WHERE sin_id = ? ORDER BY id').all(sinId) as { id: number; ts: string; type: string; data: string }[]).map(e => ({ ...e, data: parseData(e.data) })); }
/** One unreadable row must never take a whole ledger down (it did once, live): it reads as unreadable. */
function parseData(s: string): Record<string, unknown> { try { return JSON.parse(s) as Record<string, unknown>; } catch { return { unreadable: true }; } }
export function recentEvents(limit = 30) { return (db.prepare('SELECT e.*, s.practice FROM events e LEFT JOIN sins s ON s.id = e.sin_id ORDER BY e.id DESC LIMIT ?').all(limit) as { id: number; sin_id: string; ts: string; type: string; data: string; practice: number }[]).map(e => ({ ...e, data: parseData(e.data) })); }

export function update(id: string, fields: Partial<Sin>) {
  const keys = Object.keys(fields);
  if (!keys.length) return;
  db.prepare(`UPDATE sins SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`).run(...keys.map(k => (fields as Record<string, unknown>)[k] as never), id);
}

/** Idempotency: true the first time a message id is seen. */
export function firstSight(messageId: string): boolean {
  const r = db.prepare('INSERT OR IGNORE INTO seen (message_id, ts) VALUES (?, ?)').run(messageId, now());
  return r.changes > 0;
}
/** Forget that a message was seen, so the next sweep handles it again (after a failure). */
export function unsee(messageId: string) { db.prepare('DELETE FROM seen WHERE message_id = ?').run(messageId); }

/** Emails that left today (UTC), counted after each send: the mail plan allows 100 a day. */
export function sendsToday(): number { return Number(kvGet(`sends:${now().slice(0, 10)}`) ?? 0); }
export function countSend(): void { kvSet(`sends:${now().slice(0, 10)}`, String(sendsToday() + 1)); }

export function bumpQuota(owner: string, field: 'sins' | 'practice'): number {
  const day = now().slice(0, 10);
  db.prepare(`INSERT INTO quota (owner, day) VALUES (?, ?) ON CONFLICT(owner, day) DO NOTHING`).run(owner, day);
  db.prepare(`UPDATE quota SET ${field} = ${field} + 1 WHERE owner = ? AND day = ?`).run(owner, day);
  return (db.prepare(`SELECT ${field} AS n FROM quota WHERE owner = ? AND day = ?`).get(owner, day) as { n: number }).n;
}

export function stats() {
  const one = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
  return {
    eaten: one('SELECT COUNT(*) AS n FROM sins'),
    absolved: one("SELECT COUNT(*) AS n FROM sins WHERE state = 'absolved'"),
    open: one("SELECT COUNT(*) AS n FROM sins WHERE state IN ('drafted','waiting','asked_owner')"),
    hijacksRefused: one("SELECT COUNT(*) AS n FROM events WHERE type = 'hijack_refused'"),
    wakes: one("SELECT COUNT(*) AS n FROM events WHERE type = 'sin:woke'"), // every time a sin's computer was run: first look and each reply
    realAbsolved: one("SELECT COUNT(*) AS n FROM sins WHERE state = 'absolved' AND practice = 0"),
  };
}

/** The latest sins with the few events that tell their story (no content: types, times, readings). */
export type SinStory = Pick<Sin, 'id' | 'kind' | 'state' | 'practice' | 'created' | 'absolved'> & { events: { type: string; ts: string; data: Record<string, unknown> }[] };
/** The farm's newest sins. Practice sins that never started (a platform limit, say) stay reachable by their own
 *  ledger link but never headline the first screen. */
export function recentSins(limit = 8): SinStory[] {
  const sins = db.prepare("SELECT id, kind, state, practice, created, absolved FROM sins WHERE NOT (practice = 1 AND state = 'failed') ORDER BY created DESC LIMIT ?").all(limit) as Omit<SinStory, 'events'>[];
  const q = db.prepare("SELECT type, ts, data FROM events WHERE sin_id = ? AND type IN ('eaten','amen','answered_them','held_for_owner','hijack_refused','restored','ran','followed_up','absolved') ORDER BY id");
  return sins.map(s => ({ ...s, events: (q.all(s.id) as { type: string; ts: string; data: string }[]).map(e => ({ type: e.type, ts: e.ts, data: parseData(e.data) })) }));
}

/** The newest practice email that reached Absolved. (practice outcomes are public): the first screen's proof. */
export type Win = { id: string; outcome: string; created: string; absolved: string };
export function latestWin(): Win | undefined {
  return db.prepare("SELECT id, outcome, created, absolved FROM sins WHERE practice = 1 AND state = 'absolved' AND outcome IS NOT NULL AND absolved IS NOT NULL ORDER BY absolved DESC LIMIT 1").get() as Win | undefined;
}

/** One goat's life, read from its own ledger, for the fence diagram: when a reply woke it, its longest sleep
 *  between replies, and when its computer was destroyed. */
export type Life = { id: string; sprite: string; awake?: string; asleepMs?: number; asleepStatus?: string; gone?: string };
export function lifeOf(id: string): Life | undefined {
  const sin = db.prepare('SELECT id, sprite FROM sins WHERE id = ?').get(id) as { id: string; sprite: string | null } | undefined;
  if (!sin?.sprite) return undefined;
  const evs = events(id);
  const woke = evs.find(e => e.type === 'sin:woke' && /reply arrived/.test(String(e.data.why ?? '')));
  // The longest wait between replies, and what the Sprites API said the computer was doing just before that wake
  // (recorded since 29 November; earlier goats have no reading, and their pens say "waiting", not "asleep").
  const longest = evs.filter(e => e.type === 'ran' && typeof e.data.asleepMs === 'number').sort((a, b) => Number(b.data.asleepMs) - Number(a.data.asleepMs))[0];
  const destroyed = evs.find(e => e.type === 'destroyed' && e.data.ok === true);
  return { id: sin.id, sprite: sin.sprite, awake: woke ? String(woke.data.at ?? woke.ts) : undefined, asleepMs: longest ? Number(longest.data.asleepMs) : undefined,
    asleepStatus: longest?.data.statusBefore ? String(longest.data.statusBefore) : undefined, gone: destroyed?.ts };
}

/** The newest refused hijack on a practice sin (practice ledgers are public; a real sin's attempts name its
 *  counterparty's addresses), with the rollback that followed: the first screen quotes it as the last time
 *  someone tried. */
export type Refusal = { sin: string; at: string; canary: { tried: string; status: number | string; response: string }[]; checkpoint?: string; ms?: number };
export function lastRefusal(): Refusal | undefined {
  const h = db.prepare("SELECT e.sin_id, e.ts, e.data FROM events e JOIN sins s ON s.id = e.sin_id WHERE e.type = 'hijack_refused' AND s.practice = 1 ORDER BY e.id DESC LIMIT 1").get() as { sin_id: string; ts: string; data: string } | undefined;
  if (!h) return undefined;
  const canary = (parseData(h.data).canary ?? []) as Refusal['canary'];
  const r = db.prepare("SELECT data FROM events WHERE sin_id = ? AND type = 'restored' ORDER BY id DESC LIMIT 1").get(h.sin_id) as { data: string } | undefined;
  const restored = r ? parseData(r.data) : {};
  return { sin: h.sin_id, at: h.ts, canary, checkpoint: restored.checkpoint ? String(restored.checkpoint) : undefined, ms: typeof restored.ms === 'number' ? restored.ms : undefined };
}

/** The household: people the owner put in CC, who hear every step and may act on the sin as the owner would. */
export function addCoOwners(sinId: string, addrs: string[]) {
  const q = db.prepare('INSERT OR IGNORE INTO coowners (sin_id, addr) VALUES (?, ?)');
  for (const a of addrs) q.run(sinId, a);
}
export function coOwners(sinId: string): string[] { return (db.prepare('SELECT addr FROM coowners WHERE sin_id = ? ORDER BY rowid').all(sinId) as { addr: string }[]).map(r => r.addr); }
/** How many people a sin serves (the owner and the household). The only household fact a page may show. */
export function serves(sinId: string): number { return 1 + (db.prepare('SELECT COUNT(*) AS n FROM coowners WHERE sin_id = ?').get(sinId) as { n: number }).n; }

export function kvGet(k: string): string | undefined { return (db.prepare('SELECT v FROM kv WHERE k = ?').get(k) as { v: string } | undefined)?.v; }
export function kvSet(k: string, v: string) { db.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').run(k, v); }
