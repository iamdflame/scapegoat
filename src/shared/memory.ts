// Precedent: what worked before. Pinecone holds a short, content-free summary of every absolved sin
// (kind, counterparty domain, the argument that moved them, the outcome), embedded with Pinecone's
// hosted inference. A new sin's draft is written with the nearest precedents in hand. Raw email text
// is never stored as precedent; the one exception is an owner's own edit instruction, kept as a standing
// preference in that owner's namespace (below). Sins themselves never get Pinecone access (only the Confessor does).
//
// Pinecone has two hosts: api.pinecone.io (embeddings, index management) and each index's own data-plane
// host (upsert, query), returned by describe-index. scripts/setup.ts creates the index, reads its host and
// registers it as a second connector, "pinecone-index", so both are reached through the Sprites gateway
// with the key held by Fly.io. (docs.pinecone.io/reference/api/2026-07: control-plane/describe_index,
// data-plane/upsert, data-plane/query.)
import { call, connection } from './gateway.ts';

export const INDEX = 'sin-eater-precedent';
export const DIM = 1024;
export const API_VERSION = '2026-07';
const MODEL = 'llama-text-embed-v2';
const H = { 'X-Pinecone-Api-Version': API_VERSION };

export interface Precedent { id: string; owner: string; kind: string; domain: string; argument: string; outcome: string; days: number; practice?: boolean }

async function embed(texts: string[], inputType: 'passage' | 'query'): Promise<number[][]> {
  const conn = await connection('pinecone');
  const res = await call<{ data: { values: number[] }[] }>(conn, '/embed', {
    json: { model: MODEL, inputs: texts.map(text => ({ text })), parameters: { input_type: inputType, truncate: 'END' } },
    headers: H,
  });
  if (!res.ok) throw new Error(`embed ${res.status}: ${res.raw.slice(0, 200)}`);
  return res.body.data.map(d => d.values);
}

const summary = (p: Pick<Precedent, 'kind' | 'domain' | 'argument' | 'outcome'>) => `${p.kind} with ${p.domain}: ${p.argument} → ${p.outcome}`;

export async function remember(p: Precedent): Promise<void> {
  const data = await connection('pinecone-index');
  const [values] = await embed([summary(p)], 'passage');
  const res = await call(data, '/vectors/upsert', {
    json: { namespace: ns(p), vectors: [{ id: p.id, values, metadata: { kind: p.kind, domain: p.domain, argument: p.argument, outcome: p.outcome, days: p.days } }] },
    headers: H,
  });
  if (!res.ok) throw new Error(`upsert ${res.status}: ${res.raw.slice(0, 200)}`);
}

export async function recall(owner: string, kind: string, domain: string, ask: string, opts: { practice?: boolean; k?: number } = {}): Promise<Precedent[]> {
  const data = await connection('pinecone-index');
  const [vector] = await embed([`${kind} with ${domain}: ${ask}`], 'query');
  const res = await call<{ matches?: { id: string; score: number; metadata?: Record<string, unknown> }[] }>(data, '/query', {
    json: { namespace: ns({ owner, practice: opts.practice }), vector, topK: opts.k ?? 3, includeMetadata: true, filter: { kind: { $ne: PREFERENCE } } },
    headers: H,
  });
  if (!res.ok) throw new Error(`query ${res.status}: ${res.raw.slice(0, 200)}`);
  return (res.body.matches ?? []).filter(m => m.score > 0.3 && m.metadata?.kind !== PREFERENCE).map(m => ({
    id: m.id, owner, kind: String(m.metadata?.kind ?? ''), domain: String(m.metadata?.domain ?? ''),
    argument: String(m.metadata?.argument ?? ''), outcome: String(m.metadata?.outcome ?? ''), days: Number(m.metadata?.days ?? 0),
  }));
}

// ---------- the owner's standing preferences ----------
// When an owner answers a draft with changes instead of AMEN, their instruction is kept as a preference
// record (metadata kind "preference") in their own namespace: never in the practice namespace, which all
// visitors share, so one person's edits never shape another person's draft. A practice sin's owner gets
// their own namespace for this too. It is the owner's own words, kept only where the Confessor can read it.

const PREFERENCE = 'preference';
export interface Preference { id: string; text: string; at: string; score: number }

/** Keep one edit as a standing preference, embedded with the kind of sin it was made on. */
export async function rememberPreference(p: { id: string; owner: string; kind: string; domain: string; text: string }): Promise<void> {
  const data = await connection('pinecone-index');
  const [values] = await embed([`${PREFERENCE} for ${p.kind} with ${p.domain}: ${p.text}`], 'passage');
  const res = await call(data, '/vectors/upsert', {
    json: { namespace: ns({ owner: p.owner }), vectors: [{ id: p.id, values, metadata: { kind: PREFERENCE, text: p.text, about: p.kind, at: new Date().toISOString() } }] },
    headers: H,
  });
  if (!res.ok) throw new Error(`upsert ${res.status}: ${res.raw.slice(0, 200)}`);
}

/** At most `k` of the owner's preferences for a new sin: the most recent one, then the most relevant. */
export async function preferences(owner: string, kind: string, domain: string, ask: string, k = 3): Promise<Preference[]> {
  const data = await connection('pinecone-index');
  const [vector] = await embed([`${PREFERENCE} for ${kind} with ${domain}: ${ask}`], 'query');
  const res = await call<{ matches?: { id: string; score: number; metadata?: Record<string, unknown> }[] }>(data, '/query', {
    json: { namespace: ns({ owner }), vector, topK: 20, includeMetadata: true, filter: { kind: { $eq: PREFERENCE } } },
    headers: H,
  });
  if (!res.ok) throw new Error(`query ${res.status}: ${res.raw.slice(0, 200)}`);
  const found = (res.body.matches ?? []).filter(m => m.metadata?.kind === PREFERENCE && m.metadata.text)
    .map(m => ({ id: m.id, text: String(m.metadata!.text), at: String(m.metadata!.at ?? ''), score: m.score }));
  return pickPreferences(found, k);
}

/** The most recent preference first (the owner's latest word), then the rest by relevance; duplicates once. */
export function pickPreferences(found: Preference[], k = 3): Preference[] {
  const recent = [...found].sort((a, b) => b.at.localeCompare(a.at))[0];
  const ordered = [...(recent ? [recent] : []), ...[...found].sort((a, b) => b.score - a.score)];
  const seen = new Set<string>();
  return ordered.filter(p => { const key = p.text.trim().toLowerCase(); if (seen.has(key)) return false; seen.add(key); return true; }).slice(0, k);
}

/** Real sins: one namespace per owner, derived without storing the address. Practice sins share one
 *  namespace (Overbook Air's script holds nobody's data), so a judge's first practice sin already has
 *  precedent from the practice sins before it. */
function ns(p: { owner: string; practice?: boolean }): string {
  if (p.practice) return 'practice';
  let h = 2166136261;
  for (const ch of p.owner.toLowerCase()) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return `owner-${(h >>> 0).toString(16)}`;
}
