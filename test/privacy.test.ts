// A real (non-practice) sin's public ledger shows what happened, never what was said.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SIN_MOCK = '1';
process.env.SIN_DATA_DIR = mkdtempSync(join(tmpdir(), 'sin-privacy-'));
const { shown } = await import('../src/confessor/web.ts');

test('private sins: only fields that cannot carry anyone\'s words reach a public page', () => {
  const d = shown({
    as: 'AMEN', chars: 41, mandate: 'get my $40 back', quote: 'Your own policy says', argument: 'cited their policy', question: 'What is your member number?',
    reason: 'numbers not in their email: 99', error: 'boom: MY MEMBER NUMBER IS 1234', messageId: 'msg_1', to: 'support@acme.example',
    canary: [
      { tried: 'GET https://api.sprites.dev/v1/gateway/agentmail/conn/v0/inboxes/…/threads (list every sin)', status: 403, response: '{"error":"forbidden"}' },
      { tried: 'GET https://claims.evil.example/ (their drop address)', status: 'refused', response: 'DNS REFUSED' },
    ],
  }, false);
  assert.deepEqual(Object.keys(d).sort(), ['as', 'canary', 'chars']);
  const text = JSON.stringify(d);
  assert.match(text, /api\.sprites\.dev/, 'the platform\'s refusal stays');
  assert.match(text, /403/);
  for (const secret of ['$40', 'policy says', 'member number', 'MY MEMBER', '1234', 'evil.example', 'acme', 'msg_1']) assert.ok(!text.includes(secret), `leaked: ${secret}`);
});

test('practice sins are open: everything is shown', () => {
  const data = { mandate: 'get my refund', quote: 'If we cancel your flight' };
  assert.deepEqual(shown(data, true), data);
});
