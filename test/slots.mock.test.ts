// The farm holds only so many goats: every open sin holds a Sprite, and Fly's Free plan caps Sprites.
// A full farm says so plainly (a watch gets "busy", a forward gets "the farm is full"); stale practice sins
// give their Sprites back after fifteen minutes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SIN_MOCK = '1';
process.env.SIN_DATA_DIR = mkdtempSync(join(tmpdir(), 'sin-eater-slots-'));
process.env.PUBLIC_URL = 'http://localhost:8080';
process.env.MAX_OPEN_SINS = '1';

const { config } = await import('../src/shared/config.ts');
const mock = await import('../src/shared/mock.ts');
const { processInbox, openSins } = await import('../src/confessor/confessor.ts');
const { db } = await import('../src/confessor/db.ts');
const { app } = await import('../src/confessor/server.ts');

const watch = async () => { const r = await app.request('/watch', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: '{}' }); return { status: r.status, body: await r.json() as { ok: boolean; reason?: string } }; };
async function settle(n = 6) { for (let i = 0; i < n; i++) await processInbox(); }

test('a full farm: the next watch is told "busy", a forward is told "the farm is full", nothing fails', { timeout: 240_000 }, async () => {
  assert.equal((await watch()).status, 200);
  await settle(3); // born and working, not yet absolved
  assert.equal(openSins(), 1, 'one goat working');
  const busy = await watch();
  assert.equal(busy.status, 429);
  assert.match(busy.body.reason ?? '', /busy/i);
  mock.mockInbound('Owner <owner@example.com>', config.inbox, 'Fwd: Deposit', 'get my deposit back\n\n---------- Forwarded message ---------\nFrom: Lettings <deposits@lettings.example>\nSubject: Deposit\n\nWe are keeping your deposit.');
  await settle(2);
  const told = mock.mockOutbox().filter(m => m.to === 'owner@example.com').at(-1);
  assert.match(told?.text ?? '', /^The farm is full/);
  assert.equal((db.prepare("SELECT COUNT(*) AS n FROM sins WHERE practice = 0").get() as { n: number }).n, 0, 'no sin was half-made');
});

test('a practice sin older than fifteen minutes gives its Sprite back, and the next watch starts', { timeout: 240_000 }, async () => {
  // A goat still working. The first test's goat may already have finished its arc: since 29 November a doorbell
  // that rings during a sweep runs one more sweep instead of being swallowed, so fewer calls finish an arc.
  if (openSins() === 0) { assert.equal((await watch()).status, 200); await settle(3); }
  assert.equal(openSins(), 1, 'one goat working');
  db.prepare("UPDATE sins SET created = ? WHERE practice = 1").run(new Date(Date.now() - 16 * 60_000).toISOString());
  assert.equal((await watch()).status, 200);
  const expired = db.prepare("SELECT state, outcome, destroyed FROM sins WHERE outcome = 'timed out (practice)'").all() as { destroyed: string | null }[];
  assert.equal(expired.length, 1);
  assert.ok(expired[0]!.destroyed, 'its computer was destroyed');
  await settle();
});
