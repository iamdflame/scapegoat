// A doorbell that rings while a sweep is running is never lost. Seen live on 2026-11-29: a sweep lasts 10 to 60 s
// while a goat works; the next message landed after its inbox had been read, AgentMail's doorbell for it joined
// the running sweep, and the message waited minutes for the next bell (a watched goat sat five minutes before
// AMEN; another stalled after its push-back). The stand-in lands mail right after the sweep has read Scapegoat's
// inbox, and rings the doorbell then.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SIN_MOCK = '1';
process.env.SIN_DATA_DIR = mkdtempSync(join(tmpdir(), 'sin-sweep-'));
process.env.PUBLIC_URL = 'http://localhost:8080';

const { config } = await import('../src/shared/config.ts');
const mock = await import('../src/shared/mock.ts');
const { processInbox } = await import('../src/confessor/confessor.ts');
const { db } = await import('../src/confessor/db.ts');

test('a doorbell during a sweep is never lost: the sweep runs once more and routes mail that landed after its inbox was read', { timeout: 120_000 }, async () => {
  let late: { message_id: string } | undefined;
  mock.mockAfterList(inbox => {
    if (inbox !== config.inbox || late) return;
    // Scapegoat's inbox has just been read. A forward lands now, and AgentMail's doorbell rings mid-sweep.
    late = mock.mockInbound('Late Person <late@example.com>', config.inbox, 'Fwd: Your refund request',
      `get my refund\n\n---------- Forwarded message ---------\nFrom: Overbook Air (practice) <${config.practiceInbox}>\nSubject: Your refund request\n\nDear customer,\n\nYour fare is non-refundable, so we are unable to issue a refund.\n\nCustomer Relations, Overbook Air`);
    void processInbox();
  });
  try { await processInbox(); } finally { mock.mockAfterList(null); }
  assert.ok(late, 'the stand-in landed a forward mid-sweep');
  const seen = db.prepare('SELECT 1 FROM seen WHERE message_id = ?').get(`${config.inbox}:${late.message_id}`);
  assert.ok(seen, 'the forward that landed after its inbox was read was handled by the same call');
  const sin = db.prepare('SELECT state FROM sins WHERE owner = ?').get('late@example.com') as { state: string } | undefined;
  assert.ok(sin, 'and it became a sin, without waiting for another doorbell');
});
