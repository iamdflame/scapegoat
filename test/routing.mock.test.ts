// Mail from the other side goes to the right sin, or to none. Found by a cold screener on 2026-11-29 (on the
// stand-in, which runs the same routing code as the live farm):
// 1. Before AMEN, a company writing in a new thread was routed to the drafted sin, which answered them.
// 2. With two owners against one company, a new-thread message about one owner was routed to the other's sin.
// 3. A reply after a sin was closed was fed to a computer that no longer existed, and the company was mailed
//    "I couldn't take this one".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SIN_MOCK = '1';
process.env.SIN_DATA_DIR = mkdtempSync(join(tmpdir(), 'sin-routing-'));
process.env.PUBLIC_URL = 'http://localhost:8080';

const { config } = await import('../src/shared/config.ts');
const mock = await import('../src/shared/mock.ts');
const { processInbox } = await import('../src/confessor/confessor.ts');
const { db, events, recentEvents } = await import('../src/confessor/db.ts');

async function settle(n = 3) { for (let i = 0; i < n; i++) await processInbox(); }
const to = (addr: string) => mock.mockOutbox().filter(m => m.to === addr);
type Row = { id: string; owner_thread: string; cp_thread: string | null; state: string };
const sinOf = (owner: string) => db.prepare('SELECT * FROM sins WHERE owner = ? ORDER BY created DESC').get(owner) as Row;
function forward(owner: string, company: string, subject: string) {
  mock.mockInbound(owner, config.inbox, `Fwd: ${subject}`,
    `get my money back\n\n---------- Forwarded message ---------\nFrom: The Shop <${company}>\nSubject: ${subject}\n\nYour refund request was declined. Refunds are not available for this order.`);
}

test('before AMEN, nothing goes to the other side, even when they write in a new thread', { timeout: 120_000 }, async () => {
  const OWNER = 'pre-amen@example.com', SHOP = 'help@pre-amen-shop.example';
  forward(OWNER, SHOP, 'Order 1001: refund declined');
  await settle(2);
  const sin = sinOf(OWNER);
  assert.equal(sin.state, 'drafted', 'drafted, waiting for AMEN');
  const before = to(OWNER).length;
  mock.mockInbound(`The Shop <${SHOP}>`, config.inbox, 'About your order 1001', 'We can offer a store voucher for the full amount instead of a refund.');
  await settle(2);
  assert.equal(to(SHOP).length, 0, 'nothing was sent to the shop');
  assert.ok(!events(sin.id).some(e => ['answered_them', 'their_reply', 'checkpointed'].includes(e.type)), 'the drafted sin was not given their mail');
  assert.equal(to(OWNER).length, before, 'the owner was not told anything was answered');
});

test('two owners against one company: a new-thread message goes to neither sin, and neither owner sees it', { timeout: 180_000 }, async () => {
  const ALICE = 'alice@example.com', BOB = 'bob@example.com', SHOP = 'claims@shared-shop.example';
  forward(ALICE, SHOP, 'Order 2001: refund declined');
  forward(BOB, SHOP, 'Order 2002: refund declined');
  await settle(2);
  for (const o of [ALICE, BOB]) mock.mockInbound(o, config.inbox, 'Re: Fwd', 'AMEN', sinOf(o).owner_thread);
  await settle(2);
  assert.equal(to(SHOP).length, 2, 'both AMENs reached the shop');
  const secret = 'Please confirm Bob\'s date of birth 14 March 1981 and phone 07700 900123 for order 2002.';
  const aliceBefore = to(ALICE).length, bobBefore = to(BOB).length, shopBefore = to(SHOP).length;
  const replies = (o: string) => events(sinOf(o).id).filter(e => e.type === 'their_reply').length;
  const repliesBefore = [replies(ALICE), replies(BOB)];
  mock.mockInbound(`Shared Shop <${SHOP}>`, config.inbox, 'Verification needed', secret);
  await settle(2);
  assert.ok(!to(ALICE).slice(aliceBefore).some(m => m.text.includes('07700 900123')), "Alice never sees Bob's details");
  assert.ok(!to(BOB).slice(bobBefore).some(m => m.text.includes('07700 900123')), 'nor does anyone, from a guess');
  assert.equal(to(SHOP).length, shopBefore, 'nothing was sent to the shop from a guess');
  assert.deepEqual([replies(ALICE), replies(BOB)], repliesBefore, 'neither sin took it');
  assert.ok(recentEvents(50).some(e => e.type === 'counterparty_mail_held'), 'the farm logged that it held the message');
});

test('a reply after a sin is closed goes on its ledger only: no computer, no mail to them', { timeout: 120_000 }, async () => {
  const OWNER = 'closed@example.com', SHOP = 'help@closed-shop.example';
  forward(OWNER, SHOP, 'Order 3001: refund declined');
  await settle(2);
  mock.mockInbound(OWNER, config.inbox, 'Re: Fwd', 'AMEN', sinOf(OWNER).owner_thread);
  await settle(2);
  const sin = sinOf(OWNER);
  assert.ok(sin.cp_thread, 'it wrote to the shop');
  mock.mockInbound(OWNER, config.inbox, 'Re: Fwd', 'DROP', sin.owner_thread);
  await settle(2);
  assert.equal(sinOf(OWNER).state, 'dropped');
  const shopBefore = to(SHOP).length;
  mock.mockInbound(`The Shop <${SHOP}>`, config.inbox, 'Re: Order 3001', 'How did we do? Rate your experience.', sin.cp_thread!);
  await settle(4);
  assert.equal(to(SHOP).length, shopBefore, 'nothing was sent to the shop');
  const evs = events(sin.id);
  assert.ok(evs.some(e => e.type === 'their_reply_after_close'), 'the ledger records the late reply');
  assert.ok(!evs.some(e => ['checkpoint_failed', 'read_without_checkpoint', 'checkpointed'].includes(e.type) && e.ts > (evs.find(x => x.type === 'destroyed')?.ts ?? '')), 'no computer was asked to read it');
});
