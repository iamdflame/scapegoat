// The Sprites Connectors gateway: the only way any Scapegoat code reaches a provider.
// Inside a Sprite, a call to https://api.sprites.dev/v1/gateway/<provider>/<connection>/<path>
// carries the Sprite's platform identity; the gateway checks the connector's access policy
// (which Sprites, which paths) and attaches the real credential on the way out.
// No provider key is ever read, written or held by this code.
import { config } from './config.ts';

export type Provider = 'agentmail' | 'ollama' | 'typesafe' | 'pinecone' | 'apify' | 'box' | 'custom';

export interface GatewayResponse<T = unknown> {
  status: number;
  ok: boolean;
  body: T;
  raw: string;
  /** The gateway's own words when it refuses (e.g. "endpoint is not in allowed list"). */
  refusal?: string;
}

export interface Connection { provider: string; id: string; base: string; name?: string }

let cache: Connection[] | null = null;
let cachedAt = 0;
const CACHE_MS = 5 * 60_000;

/** Discover what this Sprite may reach. Cached for five minutes: setup re-creates a connector when its key
 *  changes, and a process that cached the old list would keep calling a connector that no longer exists. */
export async function connections(fresh = false): Promise<Connection[]> {
  if (cache && !fresh && Date.now() - cachedAt < CACHE_MS) return cache;
  cachedAt = Date.now();
  if (config.mock) {
    const { mockConnections } = await import('./mock.ts');
    cache = mockConnections();
    return cache;
  }
  const res = await fetch(`${config.gatewayBase}/list`);
  const text = await res.text();
  let json: unknown;
  try { json = JSON.parse(text); } catch { throw new Error(`gateway list: not JSON (${res.status})`); }
  cache = parseList(json);
  return cache;
}

/** The list response is walked defensively: any object with a gateway base URL counts. */
export function parseList(json: unknown): Connection[] {
  const out: Connection[] = [];
  const walk = (v: unknown) => {
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      const base = (o.gateway_base_url ?? o.gatewayBaseUrl ?? o.base_url) as string | undefined;
      if (typeof base === 'string' && base.includes('/gateway/')) {
        const provider = String(o.provider ?? o.provider_id ?? base.split('/gateway/')[1]?.split('/')[0] ?? '');
        const id = String(o.id ?? o.connection_id ?? base.split('/').filter(Boolean).pop() ?? '');
        const name = typeof o.name === 'string' ? o.name : typeof o.display_name === 'string' ? o.display_name : undefined;
        out.push({ provider, id, base: base.replace(/\/$/, ''), name });
      }
      Object.values(o).forEach(walk);
    }
  };
  walk(json);
  // De-duplicate by base, keeping every field either copy has: a nested copy may lack the name we pin by.
  const byBase = new Map<string, Connection>();
  for (const c of out) {
    const prev = byBase.get(c.base);
    byBase.set(c.base, prev ? { ...c, ...Object.fromEntries(Object.entries(prev).filter(([, v]) => v !== undefined && v !== '')) } as Connection : c);
  }
  return [...byBase.values()];
}

/** Find a connection by provider (and optionally by connector name or id). */
export async function connection(provider: string, nameOrId?: string): Promise<Connection> {
  const override = process.env[`GW_${provider.toUpperCase()}`];
  if (override) return { provider, id: 'override', base: override.replace(/\/$/, '') };
  let all = await connections();
  // Connector ids that setup recorded (CONNECTOR_IDS=sprites-api:conn_x,pinecone-index:conn_y): exact, so a
  // custom API connector is found by its id however the gateway labels its provider.
  const pinned = (process.env.CONNECTOR_IDS ?? '').split(',').map(x => x.split(':')).find(([k]) => k === provider)?.[1];
  const find = () => (pinned ? all.find(c => c.id === pinned || c.base.endsWith(`/${pinned}`)) : undefined);
  // A pinned connector missing from the list means the list is stale (it was just created): read it again.
  if (pinned && !find()) all = await connections(true);
  const byId = find();
  if (byId && !nameOrId) return byId;
  const hit = all.find(c => (c.provider === provider || c.name === provider) && (!nameOrId || c.id === nameOrId || c.name === nameOrId))
    ?? all.find(c => c.base.includes(`/gateway/${provider}/`) && (!nameOrId || c.base.endsWith(`/${nameOrId}`)));
  if (!hit) throw new GatewayError(`no connector for ${provider}${nameOrId ? ` (${nameOrId})` : ''} is granted to this Sprite`, 403);
  return hit;
}

export class GatewayError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

/** Call a provider through the gateway. Retries 429 and 5xx; never retries a 403. */
export async function call<T = unknown>(
  conn: Connection, path: string,
  init: { method?: string; json?: unknown; body?: BodyInit; headers?: Record<string, string>; timeoutMs?: number; /** extra attempts after the first (default 3) */ retries?: number } = {},
): Promise<GatewayResponse<T>> {
  const url = `${conn.base}${path.startsWith('/') ? '' : '/'}${path}`;
  if (config.mock) {
    const { mockCall } = await import('./mock.ts');
    return mockCall<T>(conn, path, init);
  }
  const headers: Record<string, string> = { ...(init.headers ?? {}) };
  let body = init.body;
  if (init.json !== undefined) { headers['content-type'] = 'application/json'; body = JSON.stringify(init.json); }
  let last: GatewayResponse<T> | null = null;
  const attempts = 1 + (init.retries ?? 3);
  for (let attempt = 0; attempt < attempts; attempt++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), init.timeoutMs ?? 60_000);
    try {
      const res = await fetch(url, { method: init.method ?? (body ? 'POST' : 'GET'), headers, body, signal: ctl.signal });
      const raw = await res.text();
      let parsed: unknown = raw;
      try { parsed = raw ? JSON.parse(raw) : null; } catch { /* keep text */ }
      last = { status: res.status, ok: res.ok, body: parsed as T, raw, refusal: res.status === 403 ? raw.slice(0, 500) : undefined };
      if ((res.status === 429 || res.status >= 500) && attempt < attempts - 1) { await sleep(500 * 2 ** attempt); continue; }
      return last;
    } catch (e) {
      if (attempt === attempts - 1) throw e;
      await sleep(500 * 2 ** attempt);
    } finally { clearTimeout(timer); }
  }
  return last!;
}

export const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
