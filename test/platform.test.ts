// The small decoders between us and the platform, and the deciders' failover: exec output frames, the
// gateway's connection list, Jev's answers, an owner's preferences, and what happens when Jev is down.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SIN_MOCK = '1';
process.env.SIN_DATA_DIR = mkdtempSync(join(tmpdir(), 'sin-eater-platform-'));

const { decodeFrames } = await import('../src/shared/sprites.ts');
const { parseList } = await import('../src/shared/gateway.ts');
const { top, ask, replyQuestions } = await import('../src/shared/jev.ts');
const { pickPreferences } = await import('../src/shared/memory.ts');
const { mockFailProvider } = await import('../src/shared/mock.ts');

test('exec frames: stdout and stderr are separated and the exit code is read from the trailer', () => {
  const raw = Buffer.concat([Buffer.from([1]), Buffer.from('v24.22.1\n'), Buffer.from([2]), Buffer.from('a warning\n'), Buffer.from([1]), Buffer.from('done'), Buffer.from([3, 0])]).toString('latin1');
  assert.deepEqual(decodeFrames(raw), { code: 0, stdout: 'v24.22.1\ndone', stderr: 'a warning\n' });
  const failed = Buffer.concat([Buffer.from([2]), Buffer.from('boom'), Buffer.from([3, 7])]).toString('latin1');
  assert.equal(decodeFrames(failed).code, 7);
  assert.equal(decodeFrames(failed).stderr, 'boom');
  assert.equal(decodeFrames('no trailer').code, -1, 'a cut-off stream has no exit code');
});

test('exec frames: UTF-8 survives the byte-level split', () => {
  const raw = Buffer.concat([Buffer.from([1]), Buffer.from('Absolved. A full refund of €412,60 ✓', 'utf8'), Buffer.from([3, 0])]).toString('latin1');
  assert.equal(decodeFrames(raw).stdout, 'Absolved. A full refund of €412,60 ✓');
});

test('the gateway list: connections found wherever they sit, named by display_name, deduplicated', () => {
  const body = { connections: [
    { id: 'conn_a', provider: 'agentmail', display_name: 'agentmail', gateway_base_url: 'https://api.sprites.dev/v1/gateway/agentmail/conn_a/' },
    { id: 'conn_p', provider: 'custom', name: 'pinecone-index', gateway_base_url: 'https://api.sprites.dev/v1/gateway/custom/conn_p' },
    { nested: { gateway_base_url: 'https://api.sprites.dev/v1/gateway/ollama/conn_o' } },
    { id: 'conn_a', provider: 'agentmail', gateway_base_url: 'https://api.sprites.dev/v1/gateway/agentmail/conn_a' },
    { id: 'not-a-gateway', base_url: 'https://example.com/x' },
  ] };
  const list = parseList(body);
  assert.equal(list.length, 3);
  assert.deepEqual(list.find(c => c.id === 'conn_a'), { provider: 'agentmail', id: 'conn_a', base: 'https://api.sprites.dev/v1/gateway/agentmail/conn_a', name: 'agentmail' });
  assert.equal(list.find(c => c.id === 'conn_p')?.name, 'pinecone-index');
  assert.equal(list.find(c => c.base.endsWith('conn_o'))?.provider, 'ollama', 'provider read from the URL when absent');
});

test('Jev\'s answers: the top choice and its probability, for each answer type', () => {
  assert.deepEqual(top({ type: 'choice', choice: 'push_back', probabilities: { push_back: 0.9, resolved: 0.1 } } as never), { label: 'push_back', p: 0.9 });
  assert.deepEqual(top({ type: 'noul', noul: 0.96 } as never), { label: 'yes', p: 0.96 });
  assert.deepEqual(top({ type: 'noul', noul: 0.04 } as never), { label: 'no', p: 0.04 });
  assert.equal(top({ type: 'score', score: 1.8, confidence: 0.6 } as never).p, 0.6);
  assert.deepEqual(top(undefined), { label: 'unknown', p: 0 });
});

test('preferences: the owner\'s latest word first, then the most relevant; the same words once; at most three', () => {
  const found = [
    { id: 'a', text: 'Shorter, please.', at: '2026-11-20T10:00:00Z', score: 0.9 },
    { id: 'b', text: 'Mention my booking number.', at: '2026-11-26T10:00:00Z', score: 0.5 },
    { id: 'c', text: 'shorter, please.', at: '2026-11-21T10:00:00Z', score: 0.8 },
    { id: 'd', text: 'Never threaten them.', at: '2026-11-22T10:00:00Z', score: 0.7 },
    { id: 'e', text: 'Sign it Ada.', at: '2026-11-23T10:00:00Z', score: 0.6 },
  ];
  assert.deepEqual(pickPreferences(found).map(p => p.id), ['b', 'a', 'd']);
  assert.deepEqual(pickPreferences([]), []);
});

// Fly.io's Ollama connector refuses /v1/systemone (measured from a sealed sin on 2026-11-28), and the stand-in now
// refuses it the same way. This test used to expect Ollama's decision model to answer, which can't happen on Fly.
test('when TypeSafe is down, Fly\'s Ollama connector refuses its decision models, and the open models\' averaged vote decides, saying why', async () => {
  mockFailProvider('typesafe', 2); // the call and its one retry
  const d = await ask('Thank you for contacting Overbook Air. Your fare class is non-refundable. As a goodwill gesture we can offer a $150 travel voucher instead of a refund.', replyQuestions);
  assert.equal(d.decidedBy, 'fallback-llm');
  assert.ok(d.skipped?.some(s => /^typesafe: HTTP 503/.test(s)), `skipped: ${JSON.stringify(d.skipped)}`);
  assert.ok(d.skipped?.some(s => /^ollama clef: HTTP 403/.test(s)), `skipped: ${JSON.stringify(d.skipped)}`);
  assert.equal(d.model.split(' + ').length, 3, 'all three writer models voted');
  const status = top(d.answers.status);
  assert.equal(status.label, 'push_back');
  assert.ok(status.p >= 0.8, `a voucher instead of a refund is a confident push-back (${status.p})`);
});

test('when TypeSafe and every Ollama decision model are down, an open model answers, labelled as the fallback', async () => {
  mockFailProvider('typesafe', 2);
  mockFailProvider('ollama', 50);
  try {
    const d = await ask('Your refund of $412.60 has been approved.', replyQuestions);
    assert.equal(d.decidedBy, 'fallback-llm');
    assert.ok((d.skipped ?? []).length >= 2);
  } catch (e) {
    // The fallback writer also runs on Ollama: with every Ollama call down it can fail too, and must say so.
    assert.match(String(e), /503|unavailable|failed/i);
  } finally { mockFailProvider('ollama', 0); }
});

// Changed with the vote (2026-11-28): one model's bare label used to become 0.5, so on live every reading sat
// below the act-alone thresholds and every step went to the owner. Now models' probabilities are averaged, a
// bare label is one vote, and a lone model is capped below every threshold that lets code act.
test('the open-model vote: probabilities normalised and averaged, a bare label is one vote, a lone model never acts alone', async () => {
  const { voteChoice, distribution, LONE_CAP } = await import('../src/shared/llm.ts');
  const L = ['resolved', 'push_back', 'other'];
  assert.deepEqual(distribution({ resolved: 2, push_back: 6 }, L), { resolved: 0.25, push_back: 0.75, other: 0 });
  assert.deepEqual(distribution('push_back', L), { resolved: 0, push_back: 1, other: 0 });
  assert.equal(distribution('nonsense', L), null);
  const agree = voteChoice([{ resolved: 0.9, push_back: 0.05, other: 0.05 }, 'resolved', { resolved: 0.8, other: 0.2 }], L) as { choice: string; confidence: number };
  assert.equal(agree.choice, 'resolved');
  assert.ok(Math.abs(agree.confidence - (0.9 + 1 + 0.8) / 3) < 1e-9, `${agree.confidence}`);
  const split = voteChoice(['resolved', 'push_back', 'resolved'], L) as { choice: string; confidence: number };
  assert.equal(split.choice, 'resolved');
  assert.ok(split.confidence < 0.8, 'two of three agreeing is not enough to act alone');
  const lone = voteChoice([{ resolved: 1 }, 'nonsense', null], L) as { choice: string; confidence: number };
  assert.equal(lone.choice, 'resolved');
  assert.equal(lone.confidence, LONE_CAP);
  assert.ok(LONE_CAP < 0.8, 'below act-alone');
});
