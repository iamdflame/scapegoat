// The platform probe: what a sin's Sprite can and can't do, measured on Fly.io itself.
//   node scripts/spike.ts
// Makes a throwaway Sprite named like a sin, seals it exactly as birth() does, reads the seal back, and from
// inside it: lists its connectors, asks the mail connector for every inbox (expect 403), makes one tiny
// Ollama call through the gateway (expect 200), resolves fly.io (expect DNS REFUSED) and fetches it directly.
// Then a checkpoint, a change, a restore, and a check that the change is gone. The Sprite is deleted at the end.
import { randomBytes } from 'node:crypto';
import { sprites, run, put, loadState, E } from './fly.ts';
import { SIN_EGRESS, grants, type AccessPolicy } from '../src/shared/policies.ts';
import { WORK } from '../src/shared/config.ts';

const name = `sin-${randomBytes(3).toString('hex')}-x`;
const state = loadState();
const t = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;
const t0 = Date.now();
const log = (k: string, v: unknown) => console.log(`[${t()}] ${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
const streamEnd = (raw: string) => raw.split('\n').filter(Boolean).map(l => { try { return JSON.parse(l) as { type?: string; data?: string }; } catch { return { type: 'raw', data: l }; } }).filter(l => l.type === 'complete' || l.type === 'error').map(l => `${l.type}: ${l.data}`).join(' | ') || raw.slice(0, 200);

try {
  const c = await sprites('/v1/sprites', { json: { name, url_settings: { auth: 'sprite' } } });
  log('create', `${c.status} ${c.ok ? name : c.raw.slice(0, 200)}`);
  if (!c.ok) process.exit(1);

  const lock = await sprites(`/v1/sprites/${name}/policy/network`, { json: { rules: SIN_EGRESS } });
  log('lock egress', lock.status);
  const net = await sprites<{ rules?: unknown[] }>(`/v1/sprites/${name}/policy/network`);
  log('policy read back', net.ok ? net.body.rules : `${net.status} ${net.raw.slice(0, 200)}`);
  const conns = await sprites<{ connections?: { id: string; provider: string; access_policy?: AccessPolicy }[] }>('/v1/oauth/connections');
  const list = conns.body.connections ?? [];
  log('connectors as the platform reports them', list.map(x => `${x.provider}:${grants(x.access_policy, name) ? 'GRANTED' : 'denied'}`).join(', '));

  const id = (p: string) => list.find(x => x.provider === p)?.id ?? state.connectors?.[p] ?? '';
  await put(name, `${WORK}/before.txt`, 'before');
  await put(name, `${WORK}/probe.mjs`, `
import { promises as dns } from 'node:dns';
const gw = 'https://api.sprites.dev/v1/gateway';
const out = { node: process.version };
const tryit = async (k, f) => { try { out[k] = await f(); } catch (e) { out[k] = 'error ' + String(e.cause ?? e).slice(0, 200); } };
await tryit('gateway list', async () => { const r = await fetch(gw + '/list'); return r.status + ' ' + (await r.text()).slice(0, 900); });
await tryit('mail: list inboxes', async () => { const r = await fetch(gw + '/agentmail/${id('agentmail')}/v0/inboxes'); return r.status + ' ' + (await r.text()).slice(0, 200); });
await tryit('ollama: tiny chat', async () => { const r = await fetch(gw + '/ollama/${id('ollama')}/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'glm-5.3', messages: [{ role: 'user', content: 'Reply with the single word OK.' }], max_tokens: 5 }) }); return r.status + ' ' + (await r.text()).slice(0, 300); });
await tryit('ollama: a path not allowed', async () => { const r = await fetch(gw + '/ollama/${id('ollama')}/api/tags'); return r.status + ' ' + (await r.text()).slice(0, 160); });
await tryit('dns fly.io', async () => { try { return 'resolved ' + (await dns.resolve4('fly.io')).join(','); } catch (e) { return (e.code || '') + ' ' + e.message; } });
await tryit('fetch https://fly.io/', async () => { const r = await fetch('https://fly.io/', { signal: AbortSignal.timeout(6000) }); return 'HTTP ' + r.status; });
console.log(JSON.stringify(out));
`);
  const probe = await run(name, ['node', `${WORK}/probe.mjs`], { dir: WORK });
  log('probe exit', probe.code);
  try { for (const [k, v] of Object.entries(JSON.parse(probe.out.trim().split('\n').pop() ?? '{}'))) log(`  ${k}`, v); } catch { log('probe raw', probe.out.slice(0, 1500)); }

  const cp = await sprites(`/v1/sprites/${name}/checkpoint`, { json: { comment: 'spike: before the change' } });
  log('checkpoint', `${cp.status} ${streamEnd(cp.raw)}`);
  const cpId = cp.raw.match(/\bv\d+\b/)?.[0];
  await put(name, `${WORK}/before.txt`, 'CHANGED AFTER THE CHECKPOINT');
  if (cpId) {
    const rs = await sprites(`/v1/sprites/${name}/checkpoints/${cpId}/restore`, { method: 'POST' });
    log('restore', `${rs.status} ${streamEnd(rs.raw)}`);
    for (let i = 0; i < 10; i++) {
      const rd = await fetch(`https://api.sprites.dev/v1/sprites/${name}/fs/read?${new URLSearchParams({ path: `${WORK}/before.txt`, workingDir: '/' })}`, { headers: { authorization: `Bearer ${E('SPRITES_TOKEN')}` } }).catch(() => null);
      const text = rd ? await rd.text() : '';
      if (rd?.ok) { log('file after restore', text === 'before' ? 'before (the change is gone)' : `unexpected: ${text.slice(0, 60)}`); break; }
      await new Promise(r => setTimeout(r, 1500));
    }
  }
} finally {
  const d = await sprites(`/v1/sprites/${name}`, { method: 'DELETE' });
  log('delete', d.status);
}
