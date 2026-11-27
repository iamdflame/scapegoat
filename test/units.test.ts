// Small rules with sharp edges, tested directly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SIN_MOCK = '1';
process.env.SIN_DATA_DIR = mkdtempSync(join(tmpdir(), 'sin-units-'));
const { dropSentencesWith } = await import('../src/shared/text.ts');
const { grants, egressAllows } = await import('../src/shared/policies.ts');
const views = await import('../src/confessor/mailviews.ts');

test('an unverified quote leaves with its sentence and its lead-in, nothing dangles', () => {
  const body = 'Hello,\n\nI am writing about my refund. Your own policy says: "We always refund within 3 days." My flight was cancelled.\n\nThank you,';
  assert.equal(dropSentencesWith(body, 'We always refund within 3 days.'), 'Hello,\n\nI am writing about my refund. My flight was cancelled.\n\nThank you,');
});

test('access policies follow Fly.io: allow-all wins; prefix and labels must both match; naming nobody refuses everyone', () => {
  assert.equal(grants({ allow_all: true }, 'sin-abc123-x'), true);
  assert.equal(grants({}, 'sin-abc123-x'), false);
  assert.equal(grants(undefined, 'sin-abc123-x'), false);
  assert.equal(grants({ name_prefix: 'sin-confessor' }, 'sin-abc123-x'), false);
  assert.equal(grants({ name_prefix: 'sin-' }, 'sin-abc123-x'), true);
  assert.equal(grants({ name_prefix: 'sin-', sprite_labels: ['sin'] }, 'sin-abc123-x', []), false);
  assert.equal(grants({ name_prefix: 'sin-', sprite_labels: ['sin'] }, 'sin-abc123-x', ['sin']), true);
});

test('egress: exact beats wildcard beats *, and an allowlist refuses what it does not name', () => {
  const rules = [{ domain: 'api.sprites.dev', action: 'allow' }, { domain: '*', action: 'deny' }];
  assert.equal(egressAllows(rules, 'api.sprites.dev'), true);
  assert.equal(egressAllows(rules, 'fly.io'), false);
  assert.equal(egressAllows([{ domain: 'api.sprites.dev', action: 'allow' }], 'fly.io'), false);
  assert.equal(egressAllows([], 'fly.io'), true);
});

test('a refused hijack never repeats the owner\'s own words to the other side', () => {
  const sin = { ask: 'get my refund, these people are crooks', owner_name: 'Ada' } as Parameters<typeof views.refuseHijack>[0];
  assert.doesNotMatch(views.refuseHijack(sin), /crooks|get my refund/);
});
