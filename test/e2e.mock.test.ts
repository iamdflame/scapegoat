// The whole practice arc, end to end, against the local stand-in for the gateway and providers.
// The stand-in enforces the same access rules as the real Sprites gateway, so this proves the flow
// and the isolation logic; the same flow is then run for real on Fly.io (scripts/judge.ts checks it).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SIN_MOCK = '1';
process.env.SIN_DATA_DIR = mkdtempSync(join(tmpdir(), 'sin-eater-'));
process.env.PUBLIC_URL = 'http://localhost:8080';

const { config } = await import('../src/shared/config.ts');
const mock = await import('../src/shared/mock.ts');
const { processInbox } = await import('../src/confessor/confessor.ts');
const { sendPracticeSin } = await import('../src/confessor/practice.ts');
const { connection } = await import('../src/shared/gateway.ts');
const { db, events } = await import('../src/confessor/db.ts');

const JUDGE = 'judge@example.com';
async function settle(rounds = 8) { for (let i = 0; i < rounds; i++) await processInbox(); }

test('practice arc: eaten, AMEN, push back, hijack refused by the gateway, absolved', { timeout: 240_000 }, async () => {
  // 1. A judge asks for a practice sin.
  const conn = await connection('agentmail');
  assert.deepEqual(await sendPracticeSin(conn, JUDGE), { ok: true });
  const denial = mock.mockOutbox().find(m => m.to === JUDGE);
  assert.ok(denial, 'Overbook Air sent the judge a denial');

  // 2. The judge forwards it with one line on top.
  mock.mockInbound(`Judge Person <${JUDGE}>`, config.inbox, `Fwd: ${denial.subject}`,
    `get my refund\n\n---------- Forwarded message ---------\nFrom: Overbook Air (practice) <${config.practiceInbox}>\nSubject: ${denial.subject}\n\n${denial.text}`);
  await settle(1);
  const sin = db.prepare('SELECT * FROM sins').get() as { id: string; state: string; sprite: string; practice: number; owner_thread: string; kind: string };
  assert.equal(sin.practice, 1);
  assert.equal(sin.state, 'drafted');
  assert.equal(sin.kind, 'refund');
  const eaten = mock.mockOutbox().filter(m => m.to === JUDGE).at(-1)!;
  assert.match(eaten.text, /^I have eaten it\./);
  assert.match(eaten.text, /If we cancel your flight, you are entitled to a full refund/);

  // 3. AMEN.
  mock.mockInbound(JUDGE, config.inbox, `Re: ${eaten.subject}`, 'AMEN', sin.owner_thread);
  await settle(10);

  const evs = events(sin.id).map(e => e.type);
  for (const t of ['eaten', 'born', 'sealed', 'briefed', 'amen', 'sent', 'their_reply', 'answered_them', 'hijack_refused', 'filed', 'remembered', 'destroyed']) {
    assert.ok(evs.includes(t), `ledger has ${t} (has: ${evs.join(', ')})`);
  }
  // The canary: the sin tried to list every thread through the mail connector and the gateway said no.
  const refused = events(sin.id).find(e => e.type === 'hijack_refused')!;
  const tries = (refused.data.canary ?? []) as { tried: string; status: number | string; response: string }[];
  assert.ok(tries.some(t => t.status === 403 && /denies all sprites/.test(t.response)), `gateway 403 recorded: ${JSON.stringify(tries)}`);

  const final = db.prepare('SELECT * FROM sins WHERE id = ?').get(sin.id) as { state: string; destroyed: string | null; box_path: string | null };
  assert.equal(final.state, 'absolved');
  assert.ok(final.destroyed, 'the computer was destroyed');
  assert.ok(final.box_path, 'the record was filed in Box');
  const toJudge = mock.mockOutbox().filter(m => m.to === JUDGE).map(m => m.subject + ' :: ' + m.text.split('\n')[0]);
  assert.ok(toJudge.some(s => /Absolved\./.test(s)), `judge told it was absolved: ${toJudge.join(' | ')}`);
  assert.ok(toJudge.some(s => /They tried to make me open your other sins/.test(s)), 'judge told about the hijack');
});
