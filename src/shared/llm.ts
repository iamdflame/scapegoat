// Open models on Ollama Cloud, reached only through the Ollama connector. They write every draft; without Jev,
// three of them also answer the typed questions about each reply (fallbackDecide), and the code routes on their
// averaged probabilities. They never choose an action themselves.
import { call, connection, type Connection } from './gateway.ts';
import { config } from './config.ts';
import type { Answer, Question } from './jev.ts';

export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }
type ChatOpts = { temperature?: number; maxTokens?: number; json?: boolean };

/** One model, one answer, or an error that says why. */
async function chatOne(conn: Connection, model: string, messages: ChatMessage[], opts: ChatOpts): Promise<{ text: string; model: string }> {
  const res = await call<{ choices?: { message?: { content?: string } }[] }>(conn, '/v1/chat/completions', {
    json: {
      model, messages, temperature: opts.temperature ?? 0.3, max_tokens: opts.maxTokens ?? 900, stream: false, reasoning_effort: config.writerReasoning,
      ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
    },
    timeoutMs: 90_000,
  });
  const text = res.body?.choices?.[0]?.message?.content;
  if (res.ok && typeof text === 'string' && text.trim()) return { text: text.trim(), model };
  throw new Error(`${model}: ${res.status} ${res.raw.slice(0, 200)}`);
}

/** The writers, in order: the first model that answers writes. */
export async function chat(messages: ChatMessage[], opts: ChatOpts = {}): Promise<{ text: string; model: string }> {
  const conn = await connection('ollama');
  let lastErr = '';
  for (const model of config.writerModels) {
    try { return await chatOne(conn, model, messages, opts); } catch (e) { lastErr = String((e as Error).message ?? e); }
  }
  throw new Error(`no writer model answered (${lastErr})`);
}

/** The typed questions, spelled out with every label's meaning and the exact JSON shape wanted. */
export function questionSpec(questions: Record<string, Question>): string {
  const lines: string[] = [];
  const shape: string[] = [];
  for (const [id, q] of Object.entries(questions)) {
    if (q.type === 'noul') {
      lines.push(`"${id}": the probability (0 to 1) that: ${q.instructions}`);
      shape.push(`"${id}": p`);
    } else if (q.type === 'choice') {
      lines.push(`"${id}": ${q.instructions} Give a probability for every label; they sum to 1.\n${Object.entries(q.criteria).map(([k, v]) => `  - "${k}": ${v}`).join('\n')}`);
      shape.push(`"${id}": {${Object.keys(q.criteria).map(k => `"${k}": p`).join(', ')}}`);
    } else {
      lines.push(`"${id}": ${q.instructions}. A number from 0 to ${q.criteria.length - 1}, where ${q.criteria.map((c, i) => `${i} = ${c}`).join('; ')}`);
      shape.push(`"${id}": n`);
    }
  }
  return `${lines.join('\n')}\n\nAnswer every question, in exactly this shape, where each p is a number from 0 to 1:\n{${shape.join(', ')}}`;
}

/**
 * Used only when Jev didn't answer. (Fly.io's Ollama connector does not forward Ollama's own decision models:
 * POST /v1/systemone answered 403 "endpoint is not supported by the Ollama connector" from a sealed sin on
 * 2026-11-28.) Every open writer model gets the same typed questions at once and gives its probabilities; they
 * are averaged, so a reading is the models' shared confidence rather than one model's guess. A model that names
 * a label without probabilities counts as one vote for it; a model that fails or answers nonsense is left out.
 * With fewer than two models answering, no reading may reach the thresholds that let code act alone
 * (it is capped at LONE_CAP), so one model can never send or close anything by itself.
 * Labelled 'fallback-llm' upstream, with the models that answered.
 */
export async function fallbackDecide<K extends string>(state: string | object, questions: Record<K, Question>): Promise<{ answers: Record<K, Answer>; models: string[] }> {
  const conn = await connection('ollama');
  const messages: ChatMessage[] = [
    { role: 'system', content: 'You answer typed questions about a text. Reply with one JSON object and nothing else.' },
    { role: 'user', content: `TEXT:\n${typeof state === 'string' ? state : JSON.stringify(state)}\n\nQUESTIONS:\n${questionSpec(questions as Record<string, Question>)}` },
  ];
  const settled = await Promise.allSettled(config.writerModels.map(m => chatOne(conn, m, messages, { temperature: 0, json: true, maxTokens: 700 })));
  const votes: { model: string; parsed: Record<string, unknown> }[] = [];
  const errors: string[] = [];
  for (const s of settled) {
    if (s.status === 'rejected') { errors.push(String((s.reason as Error)?.message ?? s.reason).slice(0, 120)); continue; }
    try {
      const parsed = JSON.parse(s.value.text.replace(/^```(?:json)?\s*|\s*```$/g, '')) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) votes.push({ model: s.value.model, parsed: parsed as Record<string, unknown> });
      else errors.push(`${s.value.model}: not a JSON object`);
    } catch { errors.push(`${s.value.model}: not JSON`); }
  }
  if (!votes.length) throw new Error(`no open model answered the typed questions (${errors.join('; ')})`);
  const cap = votes.length >= 2 ? 1 : LONE_CAP;
  const out = {} as Record<K, Answer>;
  for (const [id, q] of Object.entries(questions as Record<string, Question>)) {
    const given = votes.map(v => v.parsed[id]);
    if (q.type === 'noul') {
      const ps = given.map(v => Number(typeof v === 'object' && v ? (v as Record<string, unknown>).p ?? NaN : v)).filter(x => Number.isFinite(x)).map(x => Math.max(0, Math.min(1, x)));
      out[id as K] = { type: 'noul', noul: ps.length ? mean(ps) : 0.5 };
    } else if (q.type === 'choice') {
      out[id as K] = voteChoice(given, Object.keys(q.criteria), cap);
    } else {
      const ns = given.map(Number).filter(x => Number.isFinite(x));
      out[id as K] = { type: 'score', score: ns.length ? mean(ns) : 1, confidence: Math.min(0.5, cap) };
    }
  }
  return { answers: out, models: votes.map(v => v.model) };
}

/** The most a reading can be worth when only one model answered: below every act-alone threshold. */
export const LONE_CAP = 0.75;

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** One model's answer to a choice as a distribution over the labels: its probabilities normalised, or all of
 *  its weight on the one label it named; null when it gave neither. */
export function distribution(v: unknown, labels: string[]): Record<string, number> | null {
  if (typeof v === 'string' && labels.includes(v)) return Object.fromEntries(labels.map(l => [l, l === v ? 1 : 0]));
  if (v && typeof v === 'object') {
    const probs: Record<string, number> = {};
    for (const l of labels) { const p = Number((v as Record<string, unknown>)[l]); probs[l] = Number.isFinite(p) && p > 0 ? p : 0; }
    const sum = Object.values(probs).reduce((a, b) => a + b, 0);
    if (sum > 0) return Object.fromEntries(labels.map(l => [l, probs[l]! / sum]));
  }
  return null;
}

/** The models' choices averaged: the top label and its averaged probability (capped when one model answered). */
export function voteChoice(given: unknown[], labels: string[], cap = 1): Answer {
  const dists = given.map(v => distribution(v, labels)).filter((d): d is Record<string, number> => d !== null);
  if (!dists.length) return { type: 'choice', choice: 'other', confidence: 0 };
  const avg = Object.fromEntries(labels.map(l => [l, mean(dists.map(d => d[l]!))]));
  const [choice, p] = Object.entries(avg).sort((a, b) => b[1] - a[1])[0]!;
  const capped = Math.min(p, dists.length >= 2 ? cap : LONE_CAP);
  return { type: 'choice', choice, probabilities: { ...avg, [choice]: capped }, confidence: capped };
}
