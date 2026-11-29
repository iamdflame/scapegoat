// What the ledger may say about a goat's computer, and only when the platform said so.
// 1. The seal check: the live seal of goat c01d09 (read back from the Sprites API on 2026-11-29) passes; a grant
//    of every path, a path beyond our policy table, or a connector beyond the three a sin may use fails it.
// 2. "Destroyed" only when the Sprite is gone: a refused delete (Fly refused one live on 2026-11-28, 403) is
//    logged as destroy_failed, the sin keeps no destroyed stamp, and the bell deletes it later.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SIN_MOCK = '1';
process.env.SIN_DATA_DIR = mkdtempSync(join(tmpdir(), 'sin-seal-'));
process.env.PUBLIC_URL = 'http://localhost:8080';

const { config } = await import('../src/shared/config.ts');
const mock = await import('../src/shared/mock.ts');
const { processInbox, bell, sealFlaw } = await import('../src/confessor/confessor.ts');
const { db, events } = await import('../src/confessor/db.ts');

test('the seal check: c01d09\'s live seal passes; every path, an extra path or an extra connector fails', () => {
  const live = JSON.parse(readFileSync('docs/evidence/live-2026-11-29-c01d09/ledger.json', 'utf8')) as { events: { type: string; data: Record<string, unknown> }[] };
  const sealed = live.events.find(e => e.type === 'sealed')!.data;
  assert.equal(sealFlaw(sealed), null, 'the seal Fly.io reported for goat c01d09 passes');
  const conns = sealed.connectors as string[];
  const ollama = conns.find(c => c.startsWith('ollama'))!;
  assert.match(sealFlaw({ ...sealed, connectors: [...conns.filter(c => c !== ollama), 'ollama: every path'] }) ?? '', /every path is open/);
  assert.match(sealFlaw({ ...sealed, connectors: [...conns.filter(c => c !== ollama), `${ollama}, /v1/models/pull`] }) ?? '', /paths beyond ours: \/v1\/models\/pull/);
  assert.match(sealFlaw({ ...sealed, connectors: [...conns, 'agentmail: every path'] }) ?? '', /beyond the three/);
  assert.match(sealFlaw({ ...sealed, egress: ['api.sprites.dev allow', 'example.com allow', '* deny'] }) ?? '', /more than the gateway/);
});

test('a refused delete is never called destroyed: destroy_failed, no stamp, and the bell deletes it', { timeout: 120_000 }, async () => {
  const OWNER = 'owner@example.com';
  mock.mockInbound(`Owner <${OWNER}>`, config.inbox, 'Fwd: Deposit', 'get my deposit back\n\n---------- Forwarded message ---------\nFrom: Lettings <deposits@lettings.example>\nSubject: Deposit\n\nWe are keeping the full deposit for cleaning.');
  for (let i = 0; i < 3; i++) await processInbox();
  const sin = db.prepare('SELECT * FROM sins WHERE owner = ?').get(OWNER) as { id: string; owner_thread: string; state: string };
  assert.equal(sin.state, 'drafted', 'born and drafted');
  mock.mockFailNextDestroys(1); // Fly refuses the delete once
  mock.mockInbound(OWNER, config.inbox, 'Re: Fwd: Deposit', 'DROP', sin.owner_thread);
  for (let i = 0; i < 2; i++) await processInbox();
  const after = db.prepare('SELECT state, destroyed FROM sins WHERE id = ?').get(sin.id) as { state: string; destroyed: string | null };
  assert.equal(after.destroyed, null, 'no destroyed stamp while the Sprite still exists');
  assert.ok(events(sin.id).some(e => e.type === 'destroy_failed'), 'the refusal is in the ledger');
  assert.ok(!events(sin.id).some(e => e.type === 'destroyed'), 'and no "destroyed" event');
  await bell();
  const done = db.prepare('SELECT destroyed FROM sins WHERE id = ?').get(sin.id) as { destroyed: string | null };
  assert.ok(done.destroyed, 'the bell deleted it');
  assert.equal(events(sin.id).filter(e => e.type === 'destroyed').at(-1)?.data.ok, true);
});
