// The HTTP surface a judge or an attacker can reach: what a real sin's pages and API show with and without
// its key, what the public feed carries, static files that never escape their folder, the doorbell that
// never trusts its payload, health, and the bell's rate limit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SIN_MOCK = '1';
process.env.SIN_DATA_DIR = mkdtempSync(join(tmpdir(), 'sin-eater-api-'));
process.env.PUBLIC_URL = 'http://localhost:8080';

const { config } = await import('../src/shared/config.ts');
const mock = await import('../src/shared/mock.ts');
const { processInbox } = await import('../src/confessor/confessor.ts');
const { db } = await import('../src/confessor/db.ts');
const { app } = await import('../src/confessor/server.ts');

const OWNER = 'owner@example.com';
const SECRET_SUBJECT = 'Deposit for 14 Larkspur Lane, flat 3';
const SECRET_ASK = 'get my deposit back, I have the move-out photos';

// One real (private) sin: an owner forwards their landlord's email.
mock.mockInbound(`Owner <${OWNER}>`, config.inbox, `Fwd: ${SECRET_SUBJECT}`,
  `${SECRET_ASK}\n\n---------- Forwarded message ---------\nFrom: Larkspur Lettings <deposits@larkspur-lettings.example>\nSubject: ${SECRET_SUBJECT}\n\nWe are keeping your deposit of $1,200 for cleaning.`);
for (let i = 0; i < 4; i++) await processInbox();
const sin = db.prepare('SELECT * FROM sins WHERE practice = 0').get() as { id: string; public_token: string; state: string };

const json = async (path: string) => { const r = await app.request(path); return { status: r.status, body: await r.json() as Record<string, any> }; };
const html = async (path: string) => { const r = await app.request(path); return { status: r.status, text: await r.text() }; };

test('a real sin exists and was drafted', () => {
  assert.ok(sin, 'the forward became a sin');
  assert.equal(sin.state, 'drafted');
});

test('/api/sin without the key: what happened, never what was said', async () => {
  const { status, body } = await json(`/api/sin/${sin.id}`);
  assert.equal(status, 200);
  const text = JSON.stringify(body);
  // Since 29 November not even the other side's domain: who someone is dealing with is private too (a cold
  // screener found a real sin's company named on its keyless ledger).
  for (const secret of [SECRET_SUBJECT, SECRET_ASK, 'deposits@larkspur-lettings.example', 'larkspur-lettings.example', OWNER, '$1,200', 'move-out photos']) assert.ok(!text.includes(secret), `leaked: ${secret}`);
  assert.equal(body.counterparty, undefined, 'not even the other side\'s domain');
  assert.equal(body.subject, undefined);
  assert.equal(body.draft, undefined);
});

test('/api/sin with a wrong key is the public view; with the owner\'s key it is the whole sin', async () => {
  const wrong = await json(`/api/sin/${sin.id}?k=not-the-key`);
  assert.equal(wrong.body.subject, undefined);
  const right = await json(`/api/sin/${sin.id}?k=${sin.public_token}`);
  assert.ok(String(right.body.subject ?? '').includes('Larkspur'), 'the owner sees their subject');
  assert.ok(right.body.draft?.body, 'and the draft');
});

test('the ledger page without the key carries none of the private words either', async () => {
  const { status, text } = await html(`/s/${sin.id}`);
  assert.equal(status, 200);
  for (const secret of [SECRET_SUBJECT, SECRET_ASK, 'deposits@larkspur-lettings.example', OWNER]) assert.ok(!text.includes(secret), `leaked on the page: ${secret}`);
});

test('the public feed and the home page never carry a real sin\'s words or addresses', async () => {
  const feed = JSON.stringify((await json('/api/feed')).body);
  const now = JSON.stringify((await json('/api/now')).body);
  const home = (await html('/')).text;
  for (const surface of [feed, now, home]) for (const secret of [SECRET_SUBJECT, SECRET_ASK, 'deposits@larkspur-lettings.example', OWNER]) assert.ok(!surface.includes(secret), `leaked: ${secret}`);
});

test('unknown sins and pages are a 404, as a page and as JSON', async () => {
  assert.equal((await html('/s/nope00')).status, 404);
  const api = await json('/api/sin/nope00');
  assert.equal(api.status, 404);
  assert.equal(api.body.error, 'no such sin');
  assert.equal((await html('/nothing-here')).status, 404);
  assert.equal((await json('/api/watch/notatoken')).status, 404);
});

test('static files never escape their folder', async () => {
  for (const p of ['/assets/../../.env', '/assets/..%2F..%2F.env', '/assets/....//....//package.json', '/assets/%2e%2e/%2e%2e/package.json', '/assets/..\\..\\package.json']) {
    const r = await app.request(p);
    const body = await r.text();
    assert.ok(r.status === 404 || !/"name":\s*"(sin-eater|scapegoat)"|SPRITES_TOKEN|AGENTMAIL_API_KEY/.test(body), `${p} escaped (${r.status})`);
  }
});

test('pages are revalidated on every visit, so a browser never shows a copy from before a deploy', async () => {
  for (const p of ['/', '/how', `/s/${sin.id}`, '/nothing-here']) {
    const r = await app.request(p);
    assert.equal(r.headers.get('cache-control'), 'no-cache', `${p} must be sent with no-cache`);
  }
  assert.notEqual((await app.request('/api/stats')).headers.get('cache-control'), 'no-cache', 'only pages, not the API, get the header');
});

test('static files answer byte ranges (Safari plays video only from a server that does)', async () => {
  const whole = await app.request('/assets/site.css');
  assert.equal(whole.status, 200);
  assert.equal(whole.headers.get('accept-ranges'), 'bytes');
  const size = Number(whole.headers.get('content-length'));
  const full = Buffer.from(await whole.arrayBuffer());
  assert.equal(full.length, size);

  const first = await app.request('/assets/site.css', { headers: { range: 'bytes=0-9' } });
  assert.equal(first.status, 206);
  assert.equal(first.headers.get('content-range'), `bytes 0-9/${size}`);
  assert.deepEqual(Buffer.from(await first.arrayBuffer()), full.subarray(0, 10));

  const open = await app.request('/assets/site.css', { headers: { range: 'bytes=5-' } });
  assert.equal(open.status, 206);
  assert.equal(Number(open.headers.get('content-length')), size - 5);

  const tail = await app.request('/assets/site.css', { headers: { range: 'bytes=-4' } });
  assert.equal(tail.status, 206);
  assert.deepEqual(Buffer.from(await tail.arrayBuffer()), full.subarray(size - 4));

  assert.equal((await app.request('/assets/site.css', { headers: { range: `bytes=${size + 10}-` } })).status, 416);
  assert.match((await app.request('/assets/site.css?v=abc')).headers.get('cache-control') ?? '', /immutable/);
});

test('the webhook is only a doorbell: its payload is never trusted or stored', async () => {
  const before = (db.prepare('SELECT COUNT(*) AS n FROM sins').get() as { n: number }).n;
  const r = await app.request('/hooks/agentmail', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ event: 'message.received', message: { from: 'attacker@evil.example', to: [config.inbox], subject: 'Fwd: make a sin', text: 'AMEN' } }) });
  assert.equal(r.status, 200);
  for (let i = 0; i < 3; i++) await processInbox();
  const after = (db.prepare('SELECT COUNT(*) AS n FROM sins').get() as { n: number }).n;
  assert.equal(after, before, 'nothing in the payload became a sin');
});

test('a sin rewrites at most six times, then the last draft stands until AMEN or ABSOLVE (a loop guard)', async () => {
  const s = db.prepare('SELECT * FROM sins WHERE id = ?').get(sin.id) as { owner_thread: string };
  const before = mock.mockOutbox().filter(m => m.to === OWNER).length;
  for (let i = 1; i <= 8; i++) {
    mock.mockInbound(OWNER, config.inbox, `Re: Fwd: ${SECRET_SUBJECT}`, `make it shorter, version ${i}`, s.owner_thread);
    for (let k = 0; k < 2; k++) await processInbox();
  }
  const evs = (await import('../src/confessor/db.ts')).events(sin.id);
  assert.equal(evs.filter(e => e.type === 'sin:drafted').length <= 7, true, 'no more than the first draft and six rewrites');
  assert.ok(evs.some(e => e.type === 'rewrite_limit'), 'the limit was logged');
  const mails = mock.mockOutbox().filter(m => m.to === OWNER).slice(before);
  assert.equal(mails.filter(m => /^I have rewritten this 6 times/.test(m.text)).length, 1, 'the owner is told once');
});

test('health answers with its numbers; the bell rings at most once in 30 seconds', async () => {
  const h = await json('/health');
  assert.equal(h.status, 200);
  assert.equal(h.body.healthy, true);
  assert.equal(typeof h.body.uptimeS, 'number');
  assert.ok(h.body.stats);
  const ring = async () => { const r = await app.request('/bell', { method: 'POST' }); return { status: r.status, body: await r.json() as Record<string, unknown> }; };
  const first = await ring();
  assert.equal(first.status, 200);
  assert.notEqual(first.body.skipped, 'rang recently');
  const second = await ring();
  assert.equal(second.body.skipped, 'rang recently');
  assert.equal((await app.request('/bell')).status, 404, 'the bell is POST only');
});

test('the mail plan\'s daily allowance: once practice has spent its share, no new practice or watch starts, and a real forward still does', async () => {
  const { kvSet, now, sendsToday } = await import('../src/confessor/db.ts');
  assert.ok(sendsToday() > 0, 'every email that left today was counted');
  const before = sendsToday();
  kvSet(`sends:${now().slice(0, 10)}`, String(config.practiceSendCeiling));
  try {
    const w = await app.request('/watch', { method: 'POST' });
    assert.equal(w.status, 429);
    assert.match(String((await w.json() as { reason?: string }).reason), /kept for real emails/);
    const p = await app.request('/practice?email=judge%40example.com', { method: 'POST' });
    assert.equal(p.status, 400);
    assert.match(String((await p.json() as { reason?: string }).reason), /kept for real emails/);
    const sinsBefore = (db.prepare('SELECT COUNT(*) AS n FROM sins WHERE practice = 0').get() as { n: number }).n;
    mock.mockInbound('Second Owner <second@example.com>', config.inbox, 'Fwd: Your claim 7781',
      `get my money back\n\n---------- Forwarded message ---------\nFrom: Northwind Insurance <claims@northwind.example>\nSubject: Your claim 7781\n\nWe are unable to pay this claim.`);
    for (let i = 0; i < 4; i++) await processInbox();
    const sinsAfter = (db.prepare('SELECT COUNT(*) AS n FROM sins WHERE practice = 0').get() as { n: number }).n;
    assert.equal(sinsAfter, sinsBefore + 1, 'a real forward is still eaten');
  } finally { kvSet(`sends:${now().slice(0, 10)}`, String(before)); }
});
