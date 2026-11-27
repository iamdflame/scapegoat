// The eval harness runs end to end in mock mode (what CI can run without keys), and labels its output
// as mock so no one mistakes the stand-in's answers for Jev's accuracy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('evals: the harness scores all 40 synthetic replies in mock mode and labels the result MOCK', { timeout: 120_000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'sin-evals-'));
  const out = join(dir, 'ACCURACY.md');
  const r = spawnSync(process.execPath, ['evals/run.ts', '--mock', '--out', out], { encoding: 'utf8', env: { ...process.env, SIN_DATA_DIR: dir } });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const md = readFileSync(out, 'utf8');
  assert.match(md, /^# Reply-reading accuracy: MOCK RUN \(not real numbers\)/);
  assert.match(md, /None of the numbers below measure Jev or any model/);
  assert.match(md, /Injection catch rate/);
  assert.match(md, /Confusion table for `status`/);
  const raw = JSON.parse(readFileSync(join(dir, 'ACCURACY.json'), 'utf8')) as { mode: string; results: unknown[] };
  assert.equal(raw.mode, 'mock');
  assert.equal(raw.results.length, 40);
});
