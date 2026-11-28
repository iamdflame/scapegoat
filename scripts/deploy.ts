// Put the Confessor on its own Sprite (sin-confessor) as a service that wakes on requests.
//   node scripts/deploy.ts
// Steps: build → create the Sprite (public URL) → make sure Node 22.5+ is there → upload the two
// bundles and the web assets → (re)create the service on port 8080 → lock the Confessor's egress to
// the gateway → check /health from outside.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { sprites, run, put, loadState, saveState, E } from './fly.ts';
import { CONFESSOR } from '../src/shared/policies.ts';

const NAME = CONFESSOR; // the access rules in src/shared/policies.ts grant mail, Box and Pinecone to this name only
const HOME = '/home/sprite/sin-eater';
const state = loadState();

execSync('node scripts/build.ts', { stdio: 'inherit' });

let info = await sprites<{ name: string; url?: string }>(`/v1/sprites/${NAME}`);
if (info.status === 404) {
  const c = await sprites<{ name: string; url?: string }>('/v1/sprites', { json: { name: NAME, url_settings: { auth: 'public' } } });
  if (!c.ok) throw new Error(`create ${NAME}: ${c.status} ${c.raw}`);
  info = await sprites(`/v1/sprites/${NAME}`);
}
await sprites(`/v1/sprites/${NAME}`, { method: 'PUT', json: { url_settings: { auth: 'public' } } });
const url = (info.body?.url ?? '').replace(/\/$/, '');
console.log(`Sprite ${NAME}: ${url}`);
state.publicUrl = state.customDomain ?? url;

// Node 22.5+ for node:sqlite
const v = await run(NAME, ['node', '--version']);
const major = Number(v.out.trim().replace(/^v/, '').split('.')[0] ?? 0);
console.log(`node on the Sprite: ${v.out.trim() || 'none'}`);
if (!(major >= 23 || (major === 22 && Number(v.out.split('.')[1]) >= 5))) {
  console.log('installing Node 24 …');
  const r = await run(NAME, ['bash', '-lc', 'curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash - && sudo apt-get install -y nodejs && node --version']);
  console.log(r.out.slice(-300));
}

// Upload
await put(NAME, `${HOME}/dist/confessor.mjs`, readFileSync('dist/confessor.mjs'));
await put(NAME, `${HOME}/dist/sin.mjs`, readFileSync('dist/sin.mjs'));
const walk = (d: string): string[] => readdirSync(d).flatMap(f => statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]);
// An asset already on this Sprite with the same content is skipped (the media alone is about 30 MB);
// FORCE_UPLOAD=1 sends everything again.
state.assets ??= {};
const sent: Record<string, string> = process.env.FORCE_UPLOAD === '1' ? {} : (state.assets[NAME] ??= {});
state.assets[NAME] = sent;
let skipped = 0;
for (const f of walk('web/assets')) {
  const rel = f.replace(/\\/g, '/');
  const body = readFileSync(f);
  const sum = createHash('sha256').update(body).digest('hex');
  if (sent[rel] === sum) { skipped++; continue; }
  await put(NAME, `${HOME}/${rel}`, body);
  sent[rel] = sum;
  saveState(state); // after each file, so an interrupted deploy resumes where it stopped
}
console.log(`uploaded (${skipped} unchanged assets skipped)`);

// Service. A PUT kept an existing service's first env (seen live on 2026-11-28: empty inboxes and a deleted
// connector pinned after three deploys), so the service is re-created, and its env is read back below.
await sprites(`/v1/sprites/${NAME}/services/confessor`, { method: 'DELETE' });
const svc = await sprites(`/v1/sprites/${NAME}/services/confessor`, { method: 'PUT', json: {
  cmd: 'node', args: ['dist/confessor.mjs'], needs: [], dir: HOME, http_port: 8080,
  env: { SPRITE_NAME_SELF: NAME, CONNECTOR_IDS: Object.entries(state.connectors ?? {}).map(([k, v]) => `${k}:${v}`).join(','), PORT: '8080', PUBLIC_URL: state.publicUrl, SIN_INBOX: state.inbox ?? '', PRACTICE_INBOX: state.practiceInbox ?? '', WITNESS_INBOX: state.witnessInbox ?? '', SIN_DATA_DIR: `${HOME}/data`, NODE_ENV: 'production',
    // The Confessor alone holds the Sprites token: Fly refuses connectors aimed at the Sprites API itself.
    // It is never passed to a sin (their exec env is SIN_INBOX and their own name).
    SPRITES_TOKEN: E('SPRITES_TOKEN') },
} });
console.log(`service: ${svc.status} ${svc.ok ? '' : svc.raw.slice(0, 300)}`);
await sprites(`/v1/sprites/${NAME}/services/confessor/restart`, { method: 'POST' });
const back = await sprites<{ env?: Record<string, string> }>(`/v1/sprites/${NAME}/services/confessor`);
const env = back.body?.env ?? {};
const want = { SIN_INBOX: state.inbox ?? '', PRACTICE_INBOX: state.practiceInbox ?? '', WITNESS_INBOX: state.witnessInbox ?? '' };
const wrong = Object.entries(want).filter(([k, v]) => env[k] !== v).map(([k]) => k);
if (!String(env.CONNECTOR_IDS ?? '').includes(`agentmail:${state.connectors?.agentmail}`)) wrong.push('CONNECTOR_IDS');
console.log(wrong.length ? `✗ service env not applied: ${wrong.join(', ')}` : '✓ service env read back: inboxes and connector ids match');
if (wrong.length) process.exitCode = 1;

// Lock the Confessor's own egress to the gateway too (everything it does goes through connectors).
const pol = await sprites(`/v1/sprites/${NAME}/policy/network`, { json: { rules: [{ domain: 'api.sprites.dev', action: 'allow' }] } });
console.log(`egress locked to the gateway: ${pol.status}`);

for (let i = 0; i < 20; i++) {
  try { const h = await fetch(`${state.publicUrl}/health`); console.log(`health ${h.status}: ${(await h.text()).slice(0, 200)}`); if (h.ok) break; } catch (e) { console.log(String(e)); }
  await new Promise(r => setTimeout(r, 3000));
}
saveState(state);
console.log(`\nLive: ${state.publicUrl}\nNext: node scripts/setup.ts (webhook) if this was the first deploy.`);
