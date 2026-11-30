// The Confessor's own Sprite must stay running while the farm works, and may sleep when it doesn't. Seen live on
// 2026-11-30, goat 6e3fe3: Fly.io pauses a Sprite about 30 s after its last inbound request and freezes every
// process in it ("Keeping a Sprite Running", Fly's docs). The farm's work runs after the request that started it
// has been answered, so once the watch page stopped polling (one 503), the arc froze each time nobody visited: a
// read that failed with a 503 waited 4 min 9 s for its retry, and the concession and the absolution each waited
// minutes for an outside request. Fly's Tasks API (/.sprite/api.sock) holds a Sprite running; the stand-in
// records those holds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SIN_MOCK = '1';
process.env.SIN_DATA_DIR = mkdtempSync(join(tmpdir(), 'sin-awake-'));
process.env.PUBLIC_URL = 'http://localhost:8080';
process.env.ROUTE_RETRY_MS = '150';

const { config } = await import('../src/shared/config.ts');
const mock = await import('../src/shared/mock.ts');
const { processInbox } = await import('../src/confessor/confessor.ts');
const { sendPracticeSin } = await import('../src/confessor/practice.ts');
const { connection } = await import('../src/shared/gateway.ts');
const { db, events } = await import('../src/confessor/db.ts');

/** Wait (up to ms) for a condition that something other than the test must make true. */
async function until(cond: () => boolean, ms: number): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (cond()) return true; await new Promise(r => setTimeout(r, 25)); }
  return cond();
}

test('a sweep holds the Confessor\'s Sprite running while it works, and lets it go when it ends', async () => {
  const during: string[][] = [];
  mock.mockAfterList(() => { during.push(mock.mockTasksLive()); });
  try { await processInbox(); } finally { mock.mockAfterList(null); }
  assert.equal(during.length, 3, 'the sweep read all three inboxes');
  assert.ok(during.every(t => t.length === 1), `a task held the Sprite while each inbox was read: ${JSON.stringify(during)}`);
  assert.ok(await until(() => mock.mockTasksLive().length === 0, 1000), `and none once the sweep ended: ${JSON.stringify(mock.mockTasksLive())}`);
});

test('a reply whose read hit a 503 is tried again within seconds, with nobody ringing, and the Sprite is held until then', { timeout: 120_000 }, async () => {
  const OWNER = 'retry-read@example.com';
  const conn = await connection('agentmail');
  assert.deepEqual(await sendPracticeSin(conn, OWNER), { ok: true });
  const denial = mock.mockOutbox().filter(m => m.to === OWNER).at(-1)!;
  mock.mockInbound(OWNER, config.inbox, `Fwd: ${denial.subject}`,
    `get my refund\n\n---------- Forwarded message ---------\nFrom: Overbook Air (practice) <${config.practiceInbox}>\nSubject: ${denial.subject}\n\n${denial.text}`);
  await processInbox();
  const sin = db.prepare('SELECT * FROM sins WHERE owner = ?').get(OWNER) as { id: string; owner_thread: string; state: string };
  assert.equal(sin.state, 'drafted');
  const eaten = mock.mockOutbox().filter(m => m.to === OWNER).at(-1)!;
  mock.mockInbound(OWNER, config.inbox, `Re: ${eaten.subject}`, 'AMEN', sin.owner_thread);
  await processInbox(); // AMEN: the reply leaves, and Overbook Air's push-back lands in Scapegoat's inbox
  const types = () => events(sin.id).map(e => e.type);
  assert.ok(types().includes('sent'), `sent after AMEN: ${types().join(', ')}`);

  mock.mockFailNextReads(1, /inbox\.json$/);
  await processInbox(); // the push-back: a checkpoint, then the read of the goat's inbox.json answers 503
  assert.ok(db.prepare("SELECT 1 FROM events WHERE type = 'route_error'").get(), 'the 503 failed that routing');
  assert.ok(!types().includes('their_reply'), 'their reply has not reached the goat yet');

  // Nobody rings now: no doorbell, no watch page, no health check. The Confessor tries again by itself.
  assert.deepEqual(mock.mockTasksLive(), ['scapegoat-farm'], 'held running while the retry is pending');
  assert.ok(await until(() => types().includes('answered_them'), 5000), `retried and answered with no outside sweep: ${types().join(', ')}`);
  assert.ok(await until(() => mock.mockTasksLive().length === 0, 2000), 'and released once that sweep ended');
});
