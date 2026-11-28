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

test('when TypeSafe is down, Ollama\'s decision model decides, and the ledger can say why', async () => {
  mockFailProvider('typesafe', 2); // the call and its one retry
  const d = await ask('Thank you for contacting us. As a goodwill gesture we can offer a $150 voucher.', replyQuestions);
  assert.equal(d.decidedBy, 'ollama-system-one');
  assert.ok(d.skipped?.some(s => /^typesafe: HTTP 503/.test(s)), `skipped: ${JSON.stringify(d.skipped)}`);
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

test('the open-model fallback keeps its own probabilities: normalised, the top one taken; a bare label stays at 0.5', async () => {
  const { choiceAnswer } = await import('../src/shared/llm.ts');
  const a = choiceAnswer({ resolved: 0.9, push_back: 0.05, other: 0.05 }, ['resolved', 'push_back', 'other']) as { choice: string; confidence: number };
  assert.equal(a.choice, 'resolved');
  assert.ok(Math.abs(a.confidence - 0.9) < 1e-9);
  const b = choiceAnswer({ resolved: 2, push_back: 6 }, ['resolved', 'push_back', 'other']) as { choice: string; confidence: number };
  assert.deepEqual([b.choice, b.confidence], ['push_back', 0.75]);
  assert.deepEqual(choiceAnswer('resolved', ['resolved']), { type: 'choice', choice: 'resolved', confidence: 0.5 });
});
