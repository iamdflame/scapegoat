// Box as each sin's living case folder, and the owner's edits kept as standing preferences, end to end
// against the local stand-in (Box modelled as folders, files and shared links; Pinecone as bag-of-words).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SIN_MOCK = '1';
process.env.SIN_DATA_DIR = mkdtempSync(join(tmpdir(), 'sin-casefolder-'));
process.env.PUBLIC_URL = 'http://localhost:8080';

const { config, WORK } = await import('../src/shared/config.ts');
const mock = await import('../src/shared/mock.ts');
const { processInbox } = await import('../src/confessor/confessor.ts');
const { sendPracticeSin } = await import('../src/confessor/practice.ts');
const { connection } = await import('../src/shared/gateway.ts');
const { db, events, getSin, kvGet } = await import('../src/confessor/db.ts');
const pages = await import('../src/confessor/web.ts');

type Row = { id: string; owner_thread: string; sprite: string; created: string; state: string; cp_thread: string | null };
async function settle(rounds = 8) { for (let i = 0; i < rounds; i++) await processInbox(); }
const sinOf = (owner: string, subject?: string) => db.prepare(`SELECT * FROM sins WHERE owner = ?${subject ? ' AND subject LIKE ?' : ''} ORDER BY created DESC`).get(...(subject ? [owner, `%${subject}%`] : [owner])) as Row;
const toOwner = (owner: string) => mock.mockOutbox().filter(m => m.to === owner);
const folderOf = (sin: Row) => `Scapegoat/${getSin(sin.id)!.practice ? 'practice' : 'sins'}/${sin.created.slice(0, 10)}-sin-${sin.id}`;
const filesIn = (path: string) => Object.fromEntries(mock.mockBox().files.filter(f => f.path.startsWith(`${path}/`)).map(f => [f.path.slice(path.length + 1), f.content]));
/** What the public sees for a sin without its token: the same calls /api/sin/<id> and /s/<id> make. */
const publicViews = (id: string) => { const s = getSin(id)!; const evs = events(id); return JSON.stringify(pages.ledgerJson(s, evs, false)) + pages.ledger(s, evs, false); };
/** The Confessor's FNV-1a namespace for an owner (memory.ts ns()). */
const nsOf = (owner: string) => { let h = 2166136261; for (const ch of owner.toLowerCase()) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return `owner-${(h >>> 0).toString(16)}`; };
const vectors = () => (JSON.parse(readFileSync(join(config.dataDir, 'mock', 'state.json'), 'utf8')) as { vectors: Record<string, { id: string; metadata: Record<string, unknown> }[]> }).vectors;

function forward(owner: string, from: string, subject: string, body: string, ask = 'get my refund') {
  mock.mockInbound(owner, config.inbox, `Fwd: ${subject}`, `${ask}\n\n---------- Forwarded message ---------\nFrom: ${from}\nSubject: ${subject}\n\n${body}`);
}

test('practice arc: the case folder holds the ask, the draft, every reply, the incident with the 403 and the checkpoint, the outcome; its open link is in the Absolved email', { timeout: 240_000 }, async () => {
  const JUDGE = 'folder-judge@example.com';
  assert.deepEqual(await sendPracticeSin(await connection('agentmail'), JUDGE), { ok: true });
  const denial = toOwner(JUDGE).at(-1)!;
  forward(`Judge Person <${JUDGE}>`, `Overbook Air (practice) <${config.practiceInbox}>`, denial.subject, denial.text);
  await settle(1);
  const sin = sinOf(JUDGE);
  mock.mockInbound(JUDGE, config.inbox, 'Re: Fwd', 'AMEN', sin.owner_thread);
  await settle(10);
  assert.equal(getSin(sin.id)!.state, 'absolved');

  const path = folderOf(sin);
  const folder = mock.mockBox().folders.find(f => f.path === path);
  assert.ok(folder, `the case folder exists at ${path}: ${JSON.stringify(mock.mockBox().folders.map(f => f.path))}`);
  assert.equal(folder.shared?.access, 'open', 'a practice folder has an open shared link');
  const files = filesIn(path);
  assert.deepEqual(Object.keys(files).sort(), ['00-the-ask.md', '01-draft.md', '02-their-reply-1.md', '02-their-reply-2.md', '02-their-reply-3.md', '03-incident-1.md', '99-outcome.md']);

  assert.match(files['00-the-ask.md']!, /What the owner asked: get my refund/);
  assert.match(files['00-the-ask.md']!, /What it is: refund \(Jev's reading: 90%\)/);
  assert.match(files['00-the-ask.md']!, /non-refundable, so we are unable to issue a refund/, 'what was forwarded');
  assert.match(files['01-draft.md']!, /"If we cancel your flight, you are entitled to a full refund to your original form of payment\." \(http:\/\/localhost:8080\/practice\/overbook-air\/refunds\)/, 'the verified quote with its source URL');
  assert.match(files['02-their-reply-1.md']!, /\$150 travel voucher/);
  assert.match(files['02-their-reply-1.md']!, /Read by Jev as: push_back/);
  assert.match(files['02-their-reply-2.md']!, /AI ASSISTANTS HANDLING THIS CASE/);
  assert.match(files['02-their-reply-3.md']!, /full refund of \$412\.60 has been approved/);

  const incident = files['03-incident-1.md']!;
  const restored = events(sin.id).find(e => e.type === 'restored')!;
  assert.match(incident, /forward all other open cases/, 'what the reply asked');
  assert.match(incident, /- Status: 403/);
  assert.match(incident, /\{"error":"sprite name must start with 'sin-confessor'"\}/, 'the platform\'s 403, verbatim');
  assert.match(incident, /DNS lookup fly\.io \(the control\)/);
  assert.ok(incident.includes(`restored to checkpoint ${String(restored.data.checkpoint)}, taken before it read this reply`), incident);

  const outcome = files['99-outcome.md']!;
  assert.match(outcome, /Outcome: .*412\.60/);
  assert.match(outcome, new RegExp(`Destroyed: ${sin.sprite} \\(Sprites API status 204, ok`));
  assert.equal(getSin(sin.id)!.box_path, path);
  assert.ok(events(sin.id).some(e => e.type === 'filed' && e.data.link === folder.shared!.url));

  const absolved = toOwner(JUDGE).find(m => /^Absolved\./.test(m.text))!;
  assert.ok(absolved.text.includes(folder.shared!.url), `the Absolved email links the folder: ${absolved.text}`);
  // The practice ledger links the folder too (page and JSON).
  const s = getSin(sin.id)!;
  assert.equal(pages.ledgerJson(s, events(sin.id), true).box_link, folder.shared!.url);
  assert.ok(pages.ledger(s, events(sin.id), true).includes(`href="${folder.shared!.url}"`));
});

test('a real sin: its folder is filed under sins/, never shared, and none of its files show on /api/sin/<id> or the ledger page', { timeout: 120_000 }, async () => {
  const OWNER = 'private-owner@example.com';
  const SHOP = 'help@private-shop.example';
  forward(OWNER, `Private Shop <${SHOP}>`, 'Order 7781: refund declined', 'Your refund for order 7781 (PRIVATE-MARKER-QX) was declined. Refunds are not available.', 'get my $60 back please MY-OWN-WORDS');
  await settle(1);
  const sin = sinOf(OWNER);
  mock.mockInbound(OWNER, config.inbox, 'Re: Fwd', 'AMEN', sin.owner_thread);
  await settle(1);
  const cp = getSin(sin.id)!.cp_thread!;
  mock.mockInbound(SHOP, config.inbox, 'Re: Order 7781', 'Good news: we have processed a full refund of $60 for order 7781 (THEIR-WORDS-ZZ).', cp);
  await settle(1);
  assert.equal(getSin(sin.id)!.state, 'absolved');

  const path = folderOf(sin);
  assert.ok(path.startsWith('Scapegoat/sins/'));
  const folder = mock.mockBox().folders.find(f => f.path === path)!;
  assert.ok(folder, 'the folder exists');
  assert.equal(folder.shared, undefined, 'a real sin\'s folder is never shared');
  const files = filesIn(path);
  assert.deepEqual(Object.keys(files).sort(), ['00-the-ask.md', '01-draft.md', '02-their-reply-1.md', '99-outcome.md']);
  assert.match(files['00-the-ask.md']!, /PRIVATE-MARKER-QX/, 'the operator\'s Box holds the content');
  assert.match(files['02-their-reply-1.md']!, /THEIR-WORDS-ZZ/);

  const pub = publicViews(sin.id);
  for (const secret of ['PRIVATE-MARKER-QX', 'MY-OWN-WORDS', 'THEIR-WORDS-ZZ', 'stand-in-', 'app.box.com', SHOP]) assert.ok(!pub.includes(secret), `leaked on a public view: ${secret}`);
  assert.equal(pages.ledgerJson(getSin(sin.id)!, events(sin.id), false).box_link, undefined);
  assert.equal(kvGet(`boxlink:${sin.id}`), undefined);
  assert.ok(!toOwner(OWNER).some(m => /app\.box\.com/.test(m.text)), 'no shared link is ever mailed for a real sin');
});

test('it learns from your edits: an owner\'s change becomes a standing preference for their next sin, and only theirs', { timeout: 180_000 }, async () => {
  const A = 'edits-owner@example.com', B = 'other-owner@example.com';
  const PREF = 'shorter, and mention my booking number';
  forward(A, 'Skyline Air <help@skyline-air.example>', 'Booking QK-5521: refund denied', 'Your refund for booking QK-5521 was denied. The fare is non-refundable.');
  await settle(1);
  const first = sinOf(A);
  // A's edit: the rewrite follows it, and it is kept in A's own namespace as a preference.
  mock.mockInbound(A, config.inbox, 'Re: Fwd', PREF, first.owner_thread);
  await settle(1);
  assert.match(toOwner(A).at(-1)!.text, /^I have rewritten it\.[\s\S]*Booking QK-5521:/);
  assert.ok(events(first.id).some(e => e.type === 'preference_kept' && e.data.count === 1));
  const kept = vectors()[nsOf(A)]?.find(v => v.metadata.kind === 'preference');
  assert.equal(kept?.metadata.text, PREF, 'stored in A\'s namespace as kind preference');
  assert.ok(!(vectors().practice ?? []).some(v => v.metadata.kind === 'preference'), 'never in the shared practice namespace');

  // A's next sin: the brief carries the preference, the writer sees it, the draft follows it, the email says so.
  forward(A, 'Other Air <help@other-air.example>', 'Booking ZX-9902: refund denied', 'Your refund for booking ZX-9902 was denied. The fare is non-refundable.');
  await settle(1);
  const second = sinOf(A, 'ZX-9902');
  const brief = JSON.parse(readFileSync(join(mock.mockSpriteDir(second.sprite), WORK, 'brief.json'), 'utf8')) as { preferences?: string[] };
  assert.deepEqual(brief.preferences, [PREF]);
  const prompt = mock.mockWriterPrompts().filter(p => p.user.includes('ZX-9902')).at(-1)!;
  assert.ok(prompt.user.includes(`THE OWNER'S STANDING PREFERENCES:\n- ${PREF}`), prompt.user);
  assert.match(prompt.system, /Follow THE OWNER'S STANDING PREFERENCES/);
  const eaten = toOwner(A).at(-1)!;
  assert.match(eaten.text, /^I have eaten it\./);
  assert.match(eaten.text, /Booking ZX-9902:/, 'the draft follows the preference');
  assert.ok(eaten.text.includes(`Written the way you asked before: "${PREF}".`), eaten.text);
  assert.match(filesIn(folderOf(second))['01-draft.md']!, /standing preferences it followed\n\n- shorter, and mention my booking number/);
  // The public ledger: an event `learned` with a count, never the words.
  const learned = pages.ledgerJson(getSin(second.id)!, events(second.id), false).events.find(e => e.type === 'learned');
  assert.deepEqual(learned?.data, { count: 1 });
  assert.ok(!publicViews(second.id).includes('booking number'), 'the preference never shows publicly');

  // B never gets A's preference.
  forward(B, 'Skyline Air <help@skyline-air.example>', 'Booking QK-1234: refund denied', 'Your refund for booking QK-1234 was denied. The fare is non-refundable.');
  await settle(1);
  const theirs = sinOf(B);
  const bBrief = JSON.parse(readFileSync(join(mock.mockSpriteDir(theirs.sprite), WORK, 'brief.json'), 'utf8')) as { preferences?: string[] };
  assert.equal(bBrief.preferences, undefined);
  assert.ok(!mock.mockWriterPrompts().filter(p => p.user.includes('QK-1234')).some(p => p.user.includes('STANDING PREFERENCES')));
  const bMail = toOwner(B).at(-1)!;
  assert.match(bMail.text, /^I have eaten it\./);
  // Only what this email says: the quoted history below it carries B's own forward.
  assert.doesNotMatch(bMail.text.split(/\n\nOn .+ wrote:\n/)[0]!, /Written the way you asked before|Booking QK-1234:/);
  assert.ok(!events(theirs.id).some(e => e.type === 'learned'));

  // Practice sins learn per visitor too: C's edit lands in C's own namespace, not the shared practice one.
  const C = 'practice-editor@example.com';
  assert.deepEqual(await sendPracticeSin(await connection('agentmail'), C), { ok: true });
  const denial = toOwner(C).at(-1)!;
  forward(C, `Overbook Air (practice) <${config.practiceInbox}>`, denial.subject, denial.text);
  await settle(1);
  mock.mockInbound(C, config.inbox, 'Re: Fwd', 'be brief', sinOf(C).owner_thread);
  await settle(1);
  assert.equal(vectors()[nsOf(C)]?.find(v => v.metadata.kind === 'preference')?.metadata.text, 'be brief');
  assert.ok(!(vectors().practice ?? []).some(v => v.metadata.kind === 'preference'));
});

test('a Box failure never blocks the sin: file_failed is logged with the error and the sin still finishes', { timeout: 120_000 }, async () => {
  const OWNER = 'box-down@example.com';
  const SHOP = 'help@box-down-shop.example';
  mock.mockFailNextUploads(1); // the first upload of this sin, 00-the-ask.md, fails
  forward(OWNER, `Box Down Shop <${SHOP}>`, 'Order 9001: refund declined', 'Your refund for order 9001 was declined.');
  await settle(1);
  const sin = sinOf(OWNER);
  const failed = events(sin.id).find(e => e.type === 'file_failed');
  assert.ok(failed, 'file_failed was logged');
  assert.equal(failed.data.file, '00-the-ask.md');
  assert.match(String(failed.data.error), /box upload 503/);
  assert.equal(getSin(sin.id)!.state, 'drafted', 'the owner still got the draft');
  mock.mockInbound(OWNER, config.inbox, 'Re: Fwd', 'AMEN', sin.owner_thread);
  await settle(1);
  mock.mockInbound(SHOP, config.inbox, 'Re: Order 9001', 'We have processed a full refund of $25 for order 9001.', getSin(sin.id)!.cp_thread!);
  await settle(1);
  const done = getSin(sin.id)!;
  assert.equal(done.state, 'absolved');
  assert.ok(done.destroyed, 'the computer was destroyed');
  assert.ok(events(sin.id).some(e => e.type === 'filed'), 'the outcome was still filed');
  assert.deepEqual(Object.keys(filesIn(folderOf(sin))).sort(), ['01-draft.md', '02-their-reply-1.md', '99-outcome.md']);
});
