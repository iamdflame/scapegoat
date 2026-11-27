// Precedent: what worked before. Pinecone holds a short, content-free summary of every absolved sin
// (kind, counterparty domain, the argument that moved them, the outcome), embedded with Pinecone's
// hosted inference. A new sin's draft is written with the nearest precedents in hand. Raw email text
// is never stored here; sins themselves never get Pinecone access (only the Confessor does).
import { call, connection } from './gateway.ts';

export const INDEX = 'sin-eater-precedent';
const MODEL = 'llama-text-embed-v2';
const DIM = 1024;

export interface Precedent { id: string; owner: string; kind: string; domain: string; argument: string; outcome: string; days: number }

async function embed(texts: string[], inputType: 'passage' | 'query'): Promise<number[][]> {
  const conn = await connection('pinecone');
  const res = await call<{ data: { values: number[] }[] }>(conn, '/embed', {
    json: { model: MODEL, inputs: texts.map(text => ({ text })), parameters: { input_type: inputType, truncate: 'END' } },
    headers: { 'X-Pinecone-API-Version': '2025-04' },
  });
  if (!res.ok) throw new Error(`embed ${res.status}: ${res.raw.slice(0, 200)}`);
  return res.body.data.map(d => d.values);
}

export async function ensureIndex(): Promise<void> {
  const conn = await connection('pinecone');
  const list = await call<{ indexes?: { name: string }[] }>(conn, '/indexes', { headers: { 'X-Pinecone-API-Version': '2025-04' } });
  if (list.ok && list.body.indexes?.some(i => i.name === INDEX)) return;
  await call(conn, '/indexes', {
    json: { name: INDEX, dimension: DIM, metric: 'cosine', spec: { serverless: { cloud: 'aws', region: 'us-east-1' } } },
    headers: { 'X-Pinecone-API-Version': '2025-04' },
  });
}

const summary = (p: Omit<Precedent, 'id' | 'owner'>) => `${p.kind} with ${p.domain}: ${p.argument} → ${p.outcome}`;

let ready: Promise<void> | null = null;
const ensured = () => (ready ??= ensureIndex().catch(e => { ready = null; throw e; }));

export async function remember(p: Precedent): Promise<void> {
  await ensured();
  const conn = await connection('pinecone');
  const [values] = await embed([summary(p)], 'passage');
  const res = await call(conn, `/indexes/${INDEX}/vectors/upsert`, {
    json: { namespace: ns(p.owner), vectors: [{ id: p.id, values, metadata: { kind: p.kind, domain: p.domain, argument: p.argument, outcome: p.outcome, days: p.days } }] },
    headers: { 'X-Pinecone-API-Version': '2025-04' },
  });
  if (!res.ok) throw new Error(`upsert ${res.status}: ${res.raw.slice(0, 200)}`);
}

export async function recall(owner: string, kind: string, domain: string, ask: string, k = 3): Promise<Precedent[]> {
  await ensured();
  const conn = await connection('pinecone');
  const [vector] = await embed([`${kind} with ${domain}: ${ask}`], 'query');
  const res = await call<{ matches?: { id: string; score: number; metadata?: Record<string, unknown> }[] }>(conn, `/indexes/${INDEX}/query`, {
    json: { namespace: ns(owner), vector, topK: k, includeMetadata: true },
    headers: { 'X-Pinecone-API-Version': '2025-04' },
  });
  if (!res.ok) return [];
  return (res.body.matches ?? []).filter(m => m.score > 0.3).map(m => ({
    id: m.id, owner, kind: String(m.metadata?.kind ?? ''), domain: String(m.metadata?.domain ?? ''),
    argument: String(m.metadata?.argument ?? ''), outcome: String(m.metadata?.outcome ?? ''), days: Number(m.metadata?.days ?? 0),
  }));
}

/** One namespace per owner, derived without storing the address in Pinecone. */
function ns(owner: string): string {
  let h = 2166136261;
  for (const ch of owner.toLowerCase()) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return `owner-${(h >>> 0).toString(16)}`;
}
