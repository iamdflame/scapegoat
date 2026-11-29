// The judge command, run the way a judge would, against a seeded local mock Confessor.
// Starts the server exactly as the README says (`npm run dev`, i.e. scripts/dev.ts) on a free port, runs `node scripts/judge.ts <url> --seed`,
// and expects every claim to PASS and the exit code to be 0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const freePort = () => new Promise<number>((resolve, reject) => {
  const s = createServer();
  s.once('error', reject);
  s.listen(0, '127.0.0.1', () => { const a = s.address(); const port = typeof a === 'object' && a ? a.port : 0; s.close(() => resolve(port)); });
});

/** Start the stand-in as the README says (`npm run dev`), run `node scripts/judge.ts <url> --seed` against it. */
async function judgeAgainstStandIn(extraEnv: NodeJS.ProcessEnv = {}): Promise<{ code: number | null; text: string }> {
  const port = await freePort();
  const url = `http://localhost:${port}`;
  const env: NodeJS.ProcessEnv = { ...process.env, ...extraEnv, SIN_DATA_DIR: mkdtempSync(join(tmpdir(), 'sin-judge-')), PORT: String(port), PUBLIC_URL: url };
  delete env.SIN_MOCK; // scripts/dev.ts must set it itself
  const server = spawn(process.execPath, ['scripts/dev.ts'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  server.stdout.on('data', d => { log += d; });
  server.stderr.on('data', d => { log += d; });
  try {
    let up = false;
    for (let i = 0; i < 100 && !up; i++) {
      try { up = (await fetch(`${url}/health`)).status < 600; } catch { await new Promise(r => setTimeout(r, 200)); }
    }
    assert.ok(up, `server came up: ${log}`);
    // Run the judge as a separate process, exactly as `npm run judge -- <url> --seed` does.
    return await new Promise<{ code: number | null; text: string }>(resolve => {
      const j = spawn(process.execPath, ['scripts/judge.ts', url, '--seed'], { env: { ...process.env }, stdio: ['ignore', 'pipe', 'pipe'] });
      let text = '';
      j.stdout.on('data', d => { text += d; });
      j.stderr.on('data', d => { text += d; });
      j.on('close', code => resolve({ code, text }));
    });
  } finally {
    server.kill();
    if (process.platform === 'win32' && server.pid) spawnSync('taskkill', ['/PID', String(server.pid), '/T', '/F']);
  }
}

const passes = (text: string) => text.split('\n').filter(l => l.startsWith('PASS'));

test('judge: every claim PASSes against a seeded mock Confessor', { timeout: 240_000 }, async () => {
  const out = await judgeAgainstStandIn();
  assert.equal(out.code, 0, out.text);
  assert.doesNotMatch(out.text, /^FAIL/m, out.text);
  assert.doesNotMatch(out.text, /^SKIP/m, 'with every connector present, nothing is skipped');
  for (const claim of ['born on its own computer', 'It was sealed', 'refused by the gateway with HTTP 403', 'computer was destroyed', 'filed in Box', 'before the owner said AMEN', 'The sin was absolved']) {
    assert.ok(passes(out.text).some(l => l.includes(claim)), `missing PASS for "${claim}"\n${out.text}`);
  }
  // The real gateway's words, measured on Fly.io (scripts/spike.ts): {"error":"sprite name must start with 'sin-confessor'"}
  assert.match(out.text, /→ 403 \{"error":"sprite name must start with 'sin-confessor'"\}/, 'the gateway\'s 403 is printed verbatim');
  assert.match(out.text, /MOCK server/, 'the judge labels a mock target as mock');
});

// The live deploy on 2026-11-29 has no Box and no TypeSafe connector. There, the sin records case_folder_off, the
// judge prints the Box line as SKIP with that reason (never as a PASS), the open models' vote reads every reply,
// and every claim the deploy makes still passes.
test('judge: on a farm without Box or TypeSafe, the Box line is skipped with its reason and every claim made passes', { timeout: 240_000 }, async () => {
  const out = await judgeAgainstStandIn({ MOCK_WITHOUT: 'box,typesafe' });
  assert.equal(out.code, 0, out.text);
  assert.doesNotMatch(out.text, /^FAIL/m, out.text);
  assert.match(out.text, /^SKIP {2}The absolution record was filed in Box\n {6}Box is not connected on this deploy, and the sin recorded it: case_folder_off/m, out.text);
  assert.ok(!passes(out.text).some(l => l.includes('filed in Box')), 'a skipped claim is never printed as a pass');
  for (const claim of ['born on its own computer', 'It was sealed', 'refused by the gateway with HTTP 403', 'computer was destroyed', 'before the owner said AMEN', 'The sin was absolved']) {
    assert.ok(passes(out.text).some(l => l.includes(claim)), `missing PASS for "${claim}"\n${out.text}`);
  }
  assert.match(out.text, /Who read the other side's replies: .*by fallback-llm/, 'without TypeSafe, the open models read the replies, and the judge says so');
  assert.match(out.text, /All claims made PASS \(1 skipped, not claimed by this deploy: The absolution record was filed in Box\)/, out.text);
});
