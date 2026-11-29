// The pure functions every sin depends on: reading a forward, reading an address, keeping a quote honest,
// keeping a policy on its owner's domain, and the gateway's path rules for the real connector table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addr, plain, parseForward, type Message } from '../src/shared/mail.ts';
import { verifyQuote, onDomain, sanitize, type PolicyPage } from '../src/shared/policy.ts';
import { CONNECTOR_POLICIES, CONFESSOR, grants, pathAllowed, egressAllows, SIN_EGRESS } from '../src/shared/policies.ts';

const msg = (over: Partial<Message>): Message => ({ message_id: 'm', thread_id: 't', from: 'Ada <ada@example.com>', to: ['eat@agentmail.to'], subject: 'Fwd: Your refund', text: '', labels: [], timestamp: '2026-11-27T00:00:00Z', ...over } as Message);

test('addr: the bare address, lowercased, from any "Name <addr>" form', () => {
  assert.equal(addr('Ada Lovelace <Ada@Example.com>'), 'ada@example.com');
  assert.equal(addr('ada@example.com'), 'ada@example.com');
  assert.equal(addr(' "Refunds, Overbook" <refunds@overbook.example> '), 'refunds@overbook.example');
  assert.equal(addr(undefined), '');
});

test('plain: text first; otherwise the HTML with tags stripped and entities read', () => {
  assert.equal(plain({ text: 'hello', html: '<p>no</p>' }), 'hello');
  const p = plain({ text: '', html: '<p>Refund&nbsp;denied</p><p>A &amp; B &lt;3&gt;</p>' });
  assert.match(p, /Refund denied/);
  assert.match(p, /A & B <3>/);
  assert.equal(plain({ text: '  ', extracted_text: 'from extraction' }), 'from extraction');
});

test('parseForward: Gmail\'s format, with the owner\'s one line on top as the ask', () => {
  const f = parseForward(msg({ text: 'get my refund\n\n---------- Forwarded message ---------\nFrom: Overbook Air <refunds@overbook.example>\nDate: Mon, 24 Nov 2026\nSubject: Your refund request: denied\nTo: <ada@example.com>\n\nDear customer,\nYour fare is non-refundable.' }));
  assert.equal(f.ask, 'get my refund');
  assert.equal(f.from, 'refunds@overbook.example');
  assert.equal(f.subject, 'Your refund request: denied');
  assert.match(f.body, /Your fare is non-refundable\./);
});

test('parseForward: Apple Mail ("Begin forwarded message:") and Outlook ("-----Original Message-----")', () => {
  const apple = parseForward(msg({ text: 'please make them pay me back\n\nBegin forwarded message:\n\nFrom: Landlord <rent@flats.example>\nSubject: Deposit\n\nWe are keeping your deposit.' }));
  assert.equal(apple.ask, 'please make them pay me back');
  assert.equal(apple.from, 'rent@flats.example');
  const outlook = parseForward(msg({ text: 'cancel this\n\n-----Original Message-----\nFrom: Gym <billing@gym.example>\nSubject: Your membership\n\nYour contract renews for 12 months.' }));
  assert.equal(outlook.ask, 'cancel this');
  assert.equal(outlook.from, 'billing@gym.example');
});

test('parseForward: quoted lines in the ask are not part of it, and the ask is capped', () => {
  const f = parseForward(msg({ text: `${'x'.repeat(900)}\n> an old quoted line\n\n---------- Forwarded message ---------\nFrom: a@b.example\nSubject: s\n\nbody` }));
  assert.ok(f.ask.length <= 500);
  assert.ok(!f.ask.includes('old quoted line'));
});

const page = (text: string, url = 'https://overbook.example/refunds'): PolicyPage => ({ url, title: 'Refunds', text, fetchedAt: '', actor: 'test' });

test('verifyQuote: word for word, but whitespace and curly quotes do not matter', () => {
  const pages = [page('If we cancel your flight,\n  you are entitled to a “full refund” to your original form of payment.')];
  assert.ok(verifyQuote('If we cancel your flight, you are entitled to a "full refund" to your original form of payment.', pages));
  assert.equal(verifyQuote('If we cancel your flight, you are entitled to compensation.', pages), null, 'a paraphrase is not a quote');
  assert.equal(verifyQuote('full refund', pages), null, 'too short to prove anything');
});

test('onDomain: the company and its subdomains, never a look-alike', () => {
  assert.ok(onDomain('https://help.overbook.example/refunds', 'overbook.example'));
  assert.ok(onDomain('https://www.overbook.example/refunds', 'www.overbook.example'));
  assert.ok(!onDomain('https://overbook.example.evil.net/refunds', 'overbook.example'));
  assert.ok(!onDomain('https://notoverbook.example/refunds', 'overbook.example'));
  assert.ok(!onDomain('not a url', 'overbook.example'));
});

test('sanitize: tags out, blank runs collapsed, capped at 12,000 characters', () => {
  assert.equal(sanitize('<b>Refunds</b>   take\n\n\n\n7 days'), ' Refunds take\n\n7 days');
  assert.equal(sanitize('a'.repeat(20_000)).length, 12_000);
});

test('the real connector table: only the Confessor reaches mail, files and memory; a sin reaches only the writer, the reader and Policy Finder', () => {
  const sin = 'sin-3f2a9c-x';
  for (const name of ['agentmail', 'box', 'pinecone', 'pinecone-index', 'sprites-api']) {
    assert.ok(grants(CONNECTOR_POLICIES[name], CONFESSOR), `${name}: the Confessor`);
    assert.ok(!grants(CONNECTOR_POLICIES[name], sin), `${name}: never a sin`);
  }
  for (const name of ['ollama', 'apify']) assert.ok(grants(CONNECTOR_POLICIES[name], sin), `${name}: the sin may`);
  assert.ok(pathAllowed(CONNECTOR_POLICIES.ollama!, '/v1/chat/completions'));
  assert.ok(!pathAllowed(CONNECTOR_POLICIES.ollama!, '/api/pull'), 'a sin cannot pull models or reach other Ollama endpoints');
  assert.ok(pathAllowed(CONNECTOR_POLICIES.apify!, '/v2/actors/maturer_quantity~policy-finder/runs?waitForFinish=60'));
  assert.ok(pathAllowed(CONNECTOR_POLICIES.apify!, '/v2/datasets/azE9KAbOCj4SW11Ns/items?clean=true&format=json'));
  assert.ok(!pathAllowed(CONNECTOR_POLICIES.apify!, '/v2/actors/apify~website-content-crawler/runs'), 'only our one Actor');
  assert.ok(!pathAllowed(CONNECTOR_POLICIES.apify!, '/v2/users/me'));
  assert.ok(!pathAllowed(CONNECTOR_POLICIES.apify!, '/v2/actor-runs/abc/metamorph'), 'no run controls');
  assert.ok(pathAllowed(CONNECTOR_POLICIES['sprites-api']!, '/v1/sprites/sin-3f2a9c-x/exec'));
  assert.ok(!pathAllowed(CONNECTOR_POLICIES['sprites-api']!, '/v1/organizations'));
});

test('a sin\'s egress: the Sprites API only; every other name is refused', () => {
  assert.ok(egressAllows(SIN_EGRESS, 'api.sprites.dev'));
  for (const host of ['fly.io', 'api.agentmail.to', 'evil.example', 'api.sprites.dev.evil.example']) assert.ok(!egressAllows(SIN_EGRESS, host), host);
});

test('a quote inside the body must be word for word too: from their policy, a verified quote, or the thread; otherwise its sentence goes', async () => {
  const { checkBodyQuotes } = await import('../src/shared/policy.ts');
  const policy = [{ url: 'https://air.example/refunds', title: 'Refunds', text: 'If we cancel your flight, you are entitled to a full refund to your original form of payment. Travel vouchers may be offered as an alternative, but a voucher is never required in place of a refund when we cancel.' }] as never;
  const body = 'Dear team,\n\nYour policy says "a voucher is never required in place of a refund when we cancel." It also says "every passenger is owed double compensation for any delay." You wrote "we are unable to issue a refund" in your email.\n\nPlease refund me.';
  const thread = 'Your fare is non-refundable, so we are unable to issue a refund. As a goodwill gesture we can offer a travel voucher.';
  const r = checkBodyQuotes(body, ['If we cancel your flight, you are entitled to a full refund to your original form of payment.'], policy, thread);
  assert.deepEqual(r.dropped, ['every passenger is owed double compensation for any delay'], 'only the invented quote is dropped');
  assert.ok(!r.body.includes('double compensation'), 'its sentence left the draft');
  assert.ok(r.body.includes('a voucher is never required'), 'a genuine policy quote stays');
  assert.ok(r.body.includes('we are unable to issue a refund'), 'their own words, quoted back, stay');
});
