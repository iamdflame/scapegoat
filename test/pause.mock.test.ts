// Overbook Air takes its time before conceding, so a watched goat's computer is idle long enough for Fly.io to
// pause it, and the ledger can show what the Sprites API said. Live the pause is 55 s; here 300 ms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SIN_MOCK = '1';
process.env.SIN_DATA_DIR = mkdtempSync(join(tmpdir(), 'sin-pause-'));
process.env.PUBLIC_URL = 'http://localhost:8080';
process.env.PRACTICE_PAUSE_MS = '300';

const { config } = await import('../src/shared/config.ts');
const mock = await import('../src/shared/mock.ts');
const mail = await import('../src/shared/mail.ts');
const { practiceTurn } = await import('../src/confessor/practice.ts');
const { processInbox } = await import('../src/confessor/confessor.ts');
const { db, kvGet, kvSet, firstSight } = await import('../src/confessor/db.ts');
const { connection } = await import('../src/shared/gateway.ts');

test('Overbook Air waits before it concedes: too soon, the message stays unread and the turn unspent; then it concedes', async () => {
  const conn = await connection('agentmail');
  // Scapegoat's third message in a practice thread that has already quoted the policy.
  const text = 'Your own policy says you are entitled to a full refund when you cancel.';
  const subject = 'Re: Your refund request OB-W0123456789';
  const sent = mock.mockInbound(config.inbox, config.practiceInbox, subject, text);
  kvSet(`practice_turn:${sent.thread_id}`, '2');
  kvSet(`practice_cited:${sent.thread_id}`, '1');
  const msg = (ageMs: number) => ({ message_id: sent.message_id, thread_id: sent.thread_id, from: config.inbox, to: [config.practiceInbox], subject, text, labels: ['received'], timestamp: new Date(Date.now() - ageMs).toISOString() }) as never;
  // The concession goes to Scapegoat's own inbox (the stand-in's outbox records only outside recipients).
  const concessions = async () => (await mail.listMessages(conn, config.inbox, { limit: 50 }))
    .filter(m => /full refund of \$412\.60/.test(String((m as { preview?: string }).preview ?? ''))).length;
  const seenKey = `${config.practiceInbox}:${sent.message_id}`;

  firstSight(seenKey); // the sweep marks a message seen before it routes it
  await practiceTurn(conn, msg(10));
  assert.equal(await concessions(), 0, 'too soon: no concession yet');
  assert.equal(kvGet(`practice_turn:${sent.thread_id}`), '2', 'the turn is not spent');
  assert.equal(db.prepare('SELECT 1 FROM seen WHERE message_id = ?').get(seenKey), undefined, 'left unread for a later sweep');

  firstSight(seenKey);
  await practiceTurn(conn, msg(1000));
  assert.equal(await concessions(), 1, 'after the pause, it concedes');
  assert.equal(kvGet(`practice_turn:${sent.thread_id}`), '3');
});

test('the pause schedules its own sweep: with nobody ringing, the concession goes out after it, and the Sprite is held until then', async () => {
  // Live on 2026-11-30 (goat 6e3fe3) nothing swept when the pause ended: the concession waited until an outside
  // request woke the Confessor. A clean farm first: everything already in the stand-in's inboxes has been read.
  const conn = await connection('agentmail');
  for (const inbox of [config.inbox, config.practiceInbox, config.witnessInbox]) {
    for (const m of await mail.listMessages(conn, inbox, { limit: 50 })) firstSight(`${inbox}:${m.message_id}`);
  }
  const subject = 'Re: Your refund request OB-4242: denied';
  const sent = mock.mockInbound(config.inbox, config.practiceInbox, subject, 'Your own policy says you are entitled to a full refund when you cancel.');
  kvSet(`practice_turn:${sent.thread_id}`, '2');
  kvSet(`practice_cited:${sent.thread_id}`, '1');
  const conceded = async () => (await mail.listMessages(conn, config.inbox, { limit: 50 }))
    .some(m => m.thread_id === sent.thread_id && /full refund of \$412\.60/.test(String((m as { preview?: string }).preview ?? '')));

  await processInbox(); // too soon: Overbook Air leaves it unread
  assert.equal(await conceded(), false, 'not during the pause');
  assert.deepEqual(mock.mockTasksLive(), ['scapegoat-farm'], 'the Confessor is held running through the pause');
  const end = Date.now() + 5000;
  while (Date.now() < end && !(await conceded())) await new Promise(r => setTimeout(r, 25));
  assert.equal(await conceded(), true, 'it conceded after its pause, with no doorbell, page or health check');
  const free = Date.now() + 2000;
  while (Date.now() < free && mock.mockTasksLive().length) await new Promise(r => setTimeout(r, 25));
  assert.deepEqual(mock.mockTasksLive(), [], 'and the hold is released once that sweep has ended');
});
