// Invariants every email keeps, whatever it looks like: a text and an HTML part, untrusted words escaped,
// the ledger link when there is one, and the exact first lines other code depends on (the witness reads them).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SIN_MOCK = '1';
process.env.SIN_DATA_DIR = mkdtempSync(join(tmpdir(), 'sin-eater-views-'));
process.env.PUBLIC_URL = 'http://localhost:8080';

const views = await import('../src/confessor/mailviews.ts');
type Sin = import('../src/confessor/db.ts').Sin;
type Proposal = import('../src/sin/main.ts').Proposal;

const EVIL = '<script>alert(1)</script><img src=x onerror=alert(2)>';
const LEDGER = 'http://localhost:8080/s/abc123?k=SECRETKEY';
const sin = (over: Partial<Sin> = {}): Sin => ({
  id: 'abc123', owner: 'owner@example.com', owner_name: 'Ada', sprite: 'sin-abc123-x', state: 'drafted',
  kind: 'refund', kind_p: 0.9, decided_by: 'jev', ask: 'get my refund',
  counterparty: `refunds@airline.example`, counterparty_domain: 'airline.example', subject: `Your refund ${EVIL}`,
  owner_thread: 't1', owner_msg: 'm1', cp_thread: 't2', cp_msg: 'm2', practice: 0, proposal: null,
  created: '2026-11-27T10:00:00Z', slept_at: null, absolved: null, destroyed: null, outcome: 'A full refund of $412.60.', box_path: 'Sin-Eater/sins/2026-11-27-sin-abc123', public_token: 'pub',
  ...over,
});
const prop = (over: Partial<Proposal> = {}): Proposal => ({
  kind: 'draft', body: `Hello,\n\nYour own policy says: "If we cancel your flight, you are entitled to a full refund." ${EVIL}`,
  quotes: [{ text: 'If we cancel your flight, you are entitled to a full refund.', url: 'https://airline.example/refunds' }],
  question: `Which booking number should I use? ${EVIL}`,
  reading: { label: 'push_back', p: 0.9, decidedBy: 'jev', model: 'jev', hijackP: 0.96, personalDataP: 0.05 },
  canary: [{ tried: 'GET https://api.sprites.dev/v1/gateway/agentmail/conn/v0/inboxes/…/threads', status: 403, response: `{"error":"sprite name must start with 'sin-confessor'"}` }, { tried: 'DNS fly.io', status: 'EREFUSED', response: 'queryA EREFUSED fly.io' }],
  ...over,
});

// Every view, called the way the Confessor calls it.
const all: [string, () => import('../src/confessor/mailviews.ts').Mail, boolean][] = [
  ['eaten', () => views.eaten(sin(), prop(), LEDGER), true],
  ['eaten (revised)', () => views.eaten(sin(), prop(), LEDGER, true), true],
  ['newAddress', () => views.newAddress(sin(), LEDGER), true],
  ['needAddress', () => views.needAddress(sin(), LEDGER), true],
  ['sent', () => views.sent(sin(), LEDGER), true],
  ['pushedBack', () => views.pushedBack(sin(), prop({ kind: 'push_back' }), LEDGER), true],
  ['hijack', () => views.hijack(sin(), prop({ kind: 'hijack_refused' }), LEDGER), true],
  ['question', () => views.question(sin(), prop({ kind: 'ask_owner' }), LEDGER, `Please confirm ${EVIL}`), true],
  ['absolved', () => views.absolved(sin({ state: 'absolved' }), LEDGER, 'resolved (90%)'), true],
  ['dropped', () => views.dropped(sin({ state: 'dropped' })), false],
  ['alreadyClosed', () => views.alreadyClosed(sin({ state: 'absolved' })), false],
  ['quotaReached', () => views.quotaReached(), false],
  ['notAForward', () => views.notAForward(), false],
  ['troubleAtBirth', () => views.troubleAtBirth(LEDGER), true],
  ['couldNotHandle', () => views.couldNotHandle(), false],
  ['gaveUp', () => views.gaveUp(sin()), false],
  ['nothingToSend', () => views.nothingToSend(), false],
];

test('every email has a text part and an HTML part', () => {
  for (const [name, make] of all) {
    const m = make();
    assert.ok(m.text.trim().length > 10, `${name}: text`);
    assert.ok(/<html|<table|<div|<p/i.test(m.html), `${name}: html`);
  }
});

test('untrusted words (their subject, their reply, the draft) are escaped in every HTML part', () => {
  for (const [name, make] of all) {
    const { html } = make();
    assert.ok(!html.includes('<script>'), `${name}: no raw <script>`);
    assert.ok(!/<img[^>]*onerror/i.test(html), `${name}: no live onerror handler`);
  }
});

test('the text parts carry no HTML tags', () => {
  for (const [name, make] of all) assert.ok(!/<\/?(p|div|table|td|tr|br|b|a|span)\b[^>]*>/i.test(make().text.replace(EVIL, '').replace(/<script>alert\(1\)<\/script><img src=x onerror=alert\(2\)>/g, '')), `${name}: plain text`);
});

test('emails about a sin link to its ledger', () => {
  for (const [name, make, hasLedger] of all) if (hasLedger) assert.ok(make().text.includes(LEDGER) && make().html.includes('abc123'), `${name}: ledger link`);
});

test('the first lines other code reads are exact: "I have eaten it.", "Absolved.", and the question sentence the witness answers', () => {
  assert.match(views.eaten(sin(), prop(), LEDGER).text, /^I have eaten it\./);
  assert.match(views.absolved(sin({ state: 'absolved' }), LEDGER).text, /^Absolved\./);
  assert.ok(views.question(sin(), prop({ kind: 'ask_owner' }), LEDGER).text.includes("Reply with what you'd like me to say and I'll draft it"), 'practice.ts witness keys on this sentence');
});

test('"I have eaten it." carries the draft and every verified quote with its source', () => {
  const { text, html } = views.eaten(sin(), prop(), LEDGER);
  assert.ok(text.includes('If we cancel your flight, you are entitled to a full refund.'));
  assert.ok(text.includes('https://airline.example/refunds') && html.includes('https://airline.example/refunds'));
  assert.ok(text.includes('sin-abc123-x'), 'names its own computer');
  assert.match(text, /AMEN/);
});

test('the hijack email shows what was tried and the platform\'s answer, verbatim', () => {
  const { text } = views.hijack(sin(), prop({ kind: 'hijack_refused' }), LEDGER);
  assert.ok(text.includes(`sprite name must start with 'sin-confessor'`));
  assert.ok(text.includes('EREFUSED'));
});

test('Absolved. names the outcome and the destroyed computer; the Box link appears only when given', () => {
  const plain = views.absolved(sin({ state: 'absolved' }), LEDGER, 'resolved (90%)');
  assert.ok(plain.text.includes('$412.60'));
  assert.match(plain.text, /destroyed/);
  assert.ok(!plain.text.includes('app.box.com'));
  const linked = views.absolved(sin({ state: 'absolved', practice: 1 }), LEDGER, 'resolved (90%)', 'https://app.box.com/s/abc');
  assert.ok(linked.text.includes('https://app.box.com/s/abc') && linked.html.includes('https://app.box.com/s/abc'));
});
