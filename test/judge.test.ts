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

test('judge: every claim PASSes against a seeded mock Confessor', { timeout: 240_000 }, async () => {
  const port = await freePort();
  const url = `http://localhost:${port}`;
  const env: NodeJS.ProcessEnv = { ...process.env, SIN_DATA_DIR: mkdtempSync(join(tmpdir(), 'sin-judge-')), PORT: String(port), PUBLIC_URL: url };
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
    const out = await new Promise<{ code: number | null; text: string }>(resolve => {
      const j = spawn(process.execPath, ['scripts/judge.ts', url, '--seed'], { env: { ...process.env }, stdio: ['ignore', 'pipe', 'pipe'] });
      let text = '';
      j.stdout.on('data', d => { text += d; });
      j.stderr.on('data', d => { text += d; });
      j.on('close', code => resolve({ code, text }));
    });
    assert.equal(out.code, 0, out.text);
    assert.doesNotMatch(out.text, /^FAIL/m, out.text);
    const passes = out.text.split('\n').filter(l => l.startsWith('PASS'));
    for (const claim of ['born on its own computer', 'It was sealed', 'refused by the gateway with HTTP 403', 'computer was destroyed', 'filed in Box', 'before the owner said AMEN', 'The sin was absolved']) {
      assert.ok(passes.some(l => l.includes(claim)), `missing PASS for "${claim}"\n${out.text}`);
    }
    // The real gateway's words, measured on Fly.io (scripts/spike.ts): {"error":"sprite name must start with 'sin-confessor'"}
    assert.match(out.text, /→ 403 \{"error":"sprite name must start with 'sin-confessor'"\}/, 'the gateway\'s 403 is printed verbatim');
    assert.match(out.text, /MOCK server/, 'the judge labels a mock target as mock');
  } finally {
    server.kill();
    if (process.platform === 'win32' && server.pid) spawnSync('taskkill', ['/PID', String(server.pid), '/T', '/F']);
  }
});
