// The Confessor's hands on the platform: make a sin's computer, write its brief, run it, read what it
// proposes, lock its network, and destroy it when the sin is absolved.
// Preferred route: the Sprites API through a custom connector ("sprites-api"), so even the Sprite that
// makes Sprites holds no token. Fallback route: SPRITES_TOKEN on the Confessor (disclosed in the README).
import { call, connection, GatewayError, type Connection } from './gateway.ts';
import { config } from './config.ts';
import { SIN_EGRESS, type AccessPolicy, type NetworkRule } from './policies.ts';

export interface ExecResult { code: number; stdout: string; stderr: string; ms: number }
export interface SpriteInfo { name: string; status?: string; url?: string; created_at?: string; [k: string]: unknown }

let route: { kind: 'gateway'; conn: Connection } | { kind: 'token' } | null = null;

async function getRoute() {
  if (route) return route;
  // Fly's gateway refuses connectors aimed at the Sprites API itself (seen live 2026-11-28: "blocked: base URL
  // targets the Sprites API itself"), so the Confessor uses its own token when it has one. Sins never get it:
  // their exec env is SIN_INBOX and their own name only.
  if (config.spritesToken && !config.mock) { route = { kind: 'token' }; return route; }
  try { route = { kind: 'gateway', conn: await connection('sprites-api') }; }
  catch (e) {
    if (!(e instanceof GatewayError)) throw e;
    if (!config.spritesToken && !config.mock) throw new Error('no route to the Sprites API: add the sprites-api connector or SPRITES_TOKEN');
    route = { kind: 'token' };
  }
  return route;
}

/** Which route the Confessor is using; shown on the ledger so the claim "no keys" is checkable. */
export async function routeName(): Promise<string> { return (await getRoute()).kind === 'gateway' ? 'connector (no token on the Sprite)' : 'token on the Confessor'; }

async function api<T>(path: string, init: { method?: string; json?: unknown; body?: BodyInit; headers?: Record<string, string>; timeoutMs?: number } = {}) {
  const r = await getRoute();
  if (r.kind === 'gateway' || config.mock) {
    const conn = r.kind === 'gateway' ? r.conn : await connection('sprites-api');
    return call<T>(conn, path, init);
  }
  const headers: Record<string, string> = { authorization: `Bearer ${config.spritesToken}`, ...(init.headers ?? {}) };
  let body = init.body;
  if (init.json !== undefined) { headers['content-type'] = 'application/json'; body = JSON.stringify(init.json); }
  const res = await fetch(`${config.spritesApi}${path}`, { method: init.method ?? (body ? 'POST' : 'GET'), headers, body, signal: AbortSignal.timeout(init.timeoutMs ?? 120_000) });
  const raw = await res.text();
  let parsed: unknown = raw; try { parsed = raw ? JSON.parse(raw) : null; } catch { /* text */ }
  return { status: res.status, ok: res.ok, body: parsed as T, raw };
}

const enc = encodeURIComponent;

export async function create(name: string): Promise<{ info: SpriteInfo; ms: number }> {
  const t0 = Date.now();
  const res = await api<SpriteInfo>('/v1/sprites', { json: { name, url_settings: { auth: 'sprite' } }, timeoutMs: 180_000 });
  if (!res.ok && res.status !== 409) throw new Error(`create ${name}: ${res.status} ${res.raw.slice(0, 300)}`);
  return { info: (res.body ?? { name }) as SpriteInfo, ms: Date.now() - t0 };
}

export async function get(name: string): Promise<SpriteInfo | null> {
  const res = await api<SpriteInfo>(`/v1/sprites/${enc(name)}`);
  return res.ok ? res.body : null;
}

export async function destroy(name: string): Promise<{ ok: boolean; status: number; ms: number }> {
  const t0 = Date.now();
  const res = await api(`/v1/sprites/${enc(name)}`, { method: 'DELETE' });
  return { ok: res.ok || res.status === 404, status: res.status, ms: Date.now() - t0 };
}

export async function writeFile(name: string, path: string, content: string): Promise<void> {
  const q = new URLSearchParams({ path, workingDir: '/', mode: '0644', mkdir: 'true' }); // a fresh Sprite has no /work yet
  const res = await api(`/v1/sprites/${enc(name)}/fs/write?${q}`, {
    method: 'PUT', body: content, headers: { 'content-type': 'application/octet-stream' },
  });
  if (!res.ok) throw new Error(`write ${name}:${path} ${res.status} ${res.raw.slice(0, 200)}`);
}

export async function readFile(name: string, path: string): Promise<string | null> {
  const q = new URLSearchParams({ path, workingDir: '/' });
  const res = await api<string>(`/v1/sprites/${enc(name)}/fs/read?${q}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`read ${name}:${path} ${res.status}`);
  return res.raw;
}

/**
 * Run a command and wait, over the HTTP exec endpoint (non-TTY). The response is a stream of frames,
 * each a type byte (1 stdout, 2 stderr) followed by data, ending in [3, exitCode]. Frames carry no
 * length, so outputs here are kept tiny: a sin writes its results to files the Confessor reads back.
 */
export async function exec(name: string, cmd: string[], opts: { timeoutMs?: number; env?: Record<string, string>; dir?: string } = {}): Promise<ExecResult> {
  const t0 = Date.now();
  const q = new URLSearchParams();
  for (const c of cmd) q.append('cmd', c);
  q.set('path', cmd[0] ?? 'bash');
  if (opts.dir) q.set('dir', opts.dir);
  for (const [k, v] of Object.entries(opts.env ?? {})) q.append('env', `${k}=${v}`);
  const res = await api<string>(`/v1/sprites/${enc(name)}/exec?${q}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, timeoutMs: opts.timeoutMs ?? 240_000 });
  if (!res.ok) return { code: -1, stdout: '', stderr: `${res.status} ${res.raw.slice(0, 400)}`, ms: Date.now() - t0 };
  return { ...decodeFrames(res.raw), ms: Date.now() - t0 };
}

/** Best-effort decode of the HTTP exec frame stream (exit frame is always the last two bytes). */
export function decodeFrames(raw: string): { code: number; stdout: string; stderr: string } {
  const bytes = Buffer.from(raw, 'latin1');
  let code = -1, end = bytes.length;
  if (end >= 2 && bytes[end - 2] === 3) { code = bytes[end - 1]!; end -= 2; }
  // Split on frame markers (outputs are small text, so 0x01/0x02 inside data are not expected).
  let out = '', err = '', stream = 1, start = 0;
  const body = bytes.subarray(0, end);
  const flush = (to: number) => { const t = body.subarray(start, to).toString('utf8'); if (stream === 1) out += t; else err += t; };
  for (let i = 0; i < body.length; i++) {
    if (body[i] === 1 || body[i] === 2) { flush(i); stream = body[i]!; start = i + 1; }
  }
  flush(body.length);
  return { code, stdout: out, stderr: err };
}

/** The sin may reach the Sprites gateway and nothing else. Set from outside; read-only inside. */
export async function lockNetwork(name: string): Promise<void> {
  const res = await api(`/v1/sprites/${enc(name)}/policy/network`, { json: { rules: SIN_EGRESS } });
  if (!res.ok) throw new Error(`network policy ${name}: ${res.status} ${res.raw.slice(0, 200)}`);
}

/** The streamed NDJSON a checkpoint or restore answers with: its final "complete" line, or the error. */
function streamEnd(raw: string): { ok: boolean; data: string } {
  const lines = raw.split('\n').map(l => l.trim()).filter(Boolean).map(l => { try { return JSON.parse(l) as { type?: string; data?: string }; } catch { return { type: 'info', data: l }; } });
  const err = lines.find(l => l.type === 'error');
  if (err) return { ok: false, data: String(err.data ?? 'error') };
  const done = [...lines].reverse().find(l => l.type === 'complete');
  return done ? { ok: true, data: String(done.data ?? '') } : { ok: false, data: 'no completion line' };
}

/** A checkpoint of the Sprite's disk (copy-on-write, about a second): POST /v1/sprites/{name}/checkpoint. */
export async function checkpoint(name: string, comment: string): Promise<{ id: string; ms: number }> {
  const t0 = Date.now();
  const res = await api(`/v1/sprites/${enc(name)}/checkpoint`, { json: { comment } });
  const end = streamEnd(res.raw);
  if (!res.ok || !end.ok) throw new Error(`checkpoint ${name}: ${res.status} ${end.data.slice(0, 200)}`);
  const id = end.data.match(/\bv\d+\b/)?.[0];
  if (!id) throw new Error(`checkpoint ${name}: no id in "${end.data.slice(0, 120)}"`);
  return { id, ms: Date.now() - t0 };
}

/** Roll the Sprite's disk back to a checkpoint: POST /v1/sprites/{name}/checkpoints/{id}/restore. */
export async function restore(name: string, id: string): Promise<{ ms: number; said: string }> {
  const t0 = Date.now();
  const res = await api(`/v1/sprites/${enc(name)}/checkpoints/${enc(id)}/restore`, { method: 'POST' });
  const end = streamEnd(res.raw);
  if (!res.ok || !end.ok) throw new Error(`restore ${name} ${id}: ${res.status} ${end.data.slice(0, 200)}`);
  return { ms: Date.now() - t0, said: end.data.slice(0, 120) };
}

/** The network policy as the platform reports it (GET /v1/sprites/{name}/policy/network). */
export async function networkPolicy(name: string): Promise<{ status: number; rules: NetworkRule[] | null; raw: string }> {
  const res = await api<{ rules?: NetworkRule[] }>(`/v1/sprites/${enc(name)}/policy/network`, { method: 'GET' });
  return { status: res.status, rules: res.ok ? res.body?.rules ?? [] : null, raw: res.raw.slice(0, 600) };
}

/** Every connector in the org with its access policy, as the platform reports it (GET /v1/oauth/connections). */
export async function connectorPolicies(): Promise<{ status: number; connections: { id: string; provider: string; access_policy?: AccessPolicy }[] | null }> {
  const res = await api<{ connections?: { id: string; provider: string; access_policy?: AccessPolicy }[] }>('/v1/oauth/connections', { method: 'GET' });
  return { status: res.status, connections: res.ok ? res.body?.connections ?? [] : null };
}

export async function list(prefix: string): Promise<SpriteInfo[]> {
  const res = await api<{ sprites?: SpriteInfo[] }>(`/v1/sprites?prefix=${enc(prefix)}`);
  return res.ok ? (res.body.sprites ?? []) : [];
}
