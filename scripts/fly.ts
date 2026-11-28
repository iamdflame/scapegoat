// Direct Sprites API calls from the operator's machine (setup and deploy only). The token comes
// from .env on this machine and never goes onto a Sprite: the Confessor reaches the Sprites API
// through the "sprites-api" connector, which holds the token in Fly.io's control plane.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const env: Record<string, string> = {};
if (existsSync('.env')) for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m) env[m[1]!] = (m[2] ?? '').replace(/^["']|["']$/g, '');
}
export const E = (k: string, required = true): string => {
  const v = process.env[k] ?? env[k] ?? '';
  if (!v && required) { console.error(`Missing ${k} in .env`); process.exit(1); }
  return v;
};

export const API = 'https://api.sprites.dev';
export async function sprites<T = any>(path: string, init: { method?: string; json?: unknown; body?: BodyInit; headers?: Record<string, string> } = {}): Promise<{ status: number; ok: boolean; body: T; raw: string }> {
  const headers: Record<string, string> = { authorization: `Bearer ${E('SPRITES_TOKEN')}`, ...(init.headers ?? {}) };
  let body = init.body;
  if (init.json !== undefined) { headers['content-type'] = 'application/json'; body = JSON.stringify(init.json); }
  const res = await fetch(`${API}${path}`, { method: init.method ?? (body ? 'POST' : 'GET'), headers, body, signal: AbortSignal.timeout(180_000) });
  const raw = await res.text();
  let parsed: unknown = raw; try { parsed = raw ? JSON.parse(raw) : null; } catch { /* text */ }
  return { status: res.status, ok: res.ok, body: parsed as T, raw };
}

export async function agentmail<T = any>(path: string, init: { method?: string; json?: unknown } = {}): Promise<{ status: number; ok: boolean; body: T; raw: string }> {
  const headers: Record<string, string> = { authorization: `Bearer ${E('AGENTMAIL_API_KEY')}` };
  let body: string | undefined;
  if (init.json !== undefined) { headers['content-type'] = 'application/json'; body = JSON.stringify(init.json); }
  const res = await fetch(`https://api.agentmail.to${path}`, { method: init.method ?? (body ? 'POST' : 'GET'), headers, body });
  const raw = await res.text();
  let parsed: unknown = raw; try { parsed = raw ? JSON.parse(raw) : null; } catch { /* text */ }
  return { status: res.status, ok: res.ok, body: parsed as T, raw };
}

/** HTTP exec on a Sprite from this machine (decodes the frame stream; small outputs). */
export async function run(name: string, cmd: string[], opts: { env?: Record<string, string>; dir?: string } = {}): Promise<{ code: number; out: string }> {
  const q = new URLSearchParams();
  for (const c of cmd) q.append('cmd', c);
  q.set('path', cmd[0]!);
  if (opts.dir) q.set('dir', opts.dir);
  for (const [k, v] of Object.entries(opts.env ?? {})) q.append('env', `${k}=${v}`);
  const res = await fetch(`${API}/v1/sprites/${encodeURIComponent(name)}/exec?${q}`, { method: 'POST', headers: { authorization: `Bearer ${E('SPRITES_TOKEN')}`, 'content-type': 'application/octet-stream' }, signal: AbortSignal.timeout(600_000) });
  const buf = Buffer.from(await res.arrayBuffer());
  if (!res.ok) return { code: -1, out: buf.toString('utf8') };
  let code = -1, end = buf.length;
  if (end >= 2 && buf[end - 2] === 3) { code = buf[end - 1]!; end -= 2; }
  const out = buf.subarray(0, end).toString('utf8').replace(/[\u0001\u0002]/g, '');
  return { code, out };
}

/** Write one file onto a Sprite. A 5xx or a dropped connection is retried (a 6.6 MB video once got a 502 mid-deploy). */
export async function put(name: string, path: string, content: Buffer | string): Promise<void> {
  const q = new URLSearchParams({ path, workingDir: '/', mode: '0644', mkdir: 'true' }); // parent directories don't exist on a fresh Sprite
  const body: BodyInit = typeof content === 'string' ? content : new Uint8Array(content);
  let last = '';
  for (let attempt = 0; attempt < 6; attempt++) {
    if (attempt) await new Promise(r => setTimeout(r, 2000 * attempt));
    try {
      const res = await fetch(`${API}/v1/sprites/${encodeURIComponent(name)}/fs/write?${q}`, { method: 'PUT', headers: { authorization: `Bearer ${E('SPRITES_TOKEN')}`, 'content-type': 'application/octet-stream' }, body, signal: AbortSignal.timeout(180_000) });
      if (res.ok) return;
      last = `${res.status} ${await res.text()}`;
      if (res.status < 500) break;
    } catch (e) { last = `${String(e)} ${String((e as { cause?: unknown }).cause ?? "")}`; }
  }
  throw new Error(`write ${name}:${path} ${last}`);
}

const STATE = join('deploy', 'state.json');
export function loadState(): Record<string, any> { return existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {}; }
export function saveState(s: Record<string, any>) { mkdirSync('deploy', { recursive: true }); writeFileSync(STATE, JSON.stringify(s, null, 2)); }
