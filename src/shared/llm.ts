// Open models on Ollama Cloud, reached only through the Ollama connector. They write; they never decide.
import { call, connection } from './gateway.ts';
import { config } from './config.ts';
import type { Answer, Question } from './jev.ts';

export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }

export async function chat(messages: ChatMessage[], opts: { temperature?: number; maxTokens?: number; json?: boolean } = {}): Promise<{ text: string; model: string }> {
  const conn = await connection('ollama');
  let lastErr = '';
  for (const model of config.writerModels) {
    const res = await call<{ choices?: { message?: { content?: string } }[] }>(conn, '/v1/chat/completions', {
      json: {
        model, messages, temperature: opts.temperature ?? 0.3, max_tokens: opts.maxTokens ?? 900, stream: false, reasoning_effort: config.writerReasoning,
        ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
      },
      timeoutMs: 90_000,
    });
    const text = res.body?.choices?.[0]?.message?.content;
    if (res.ok && typeof text === 'string' && text.trim()) return { text: text.trim(), model };
    lastErr = `${model}: ${res.status} ${res.raw.slice(0, 200)}`;
  }
  throw new Error(`no writer model answered (${lastErr})`);
}

/** Only used when neither Jev nor Ollama's decision models answered. Labelled 'fallback-llm' upstream. */
export async function fallbackDecide<K extends string>(state: string | object, questions: Record<K, Question>): Promise<Record<K, Answer>> {
  const spec = Object.entries(questions as Record<string, Question>).map(([id, q]) => {
    if (q.type === 'noul') return `"${id}": probability 0..1 that: ${q.instructions}`;
    if (q.type === 'choice') return `"${id}": an object giving each of ${Object.keys(q.criteria).map(k => JSON.stringify(k)).join(', ')} a probability (they sum to 1) for: ${q.instructions}`;
    return `"${id}": a number 0..${q.criteria.length - 1} for: ${q.instructions}`;
  }).join('\n');
  const { text } = await chat([
    { role: 'system', content: 'You answer typed questions about a text. Reply with one JSON object and nothing else.' },
    { role: 'user', content: `TEXT:\n${typeof state === 'string' ? state : JSON.stringify(state)}\n\nQUESTIONS:\n${spec}\n\nJSON:` },
  ], { temperature: 0, json: true, maxTokens: 600 });
  const parsed = JSON.parse(text.replace(/^```json|```$/g, '')) as Record<string, unknown>;
  const out = {} as Record<K, Answer>;
  for (const [id, q] of Object.entries(questions as Record<string, Question>)) {
    const v = parsed[id];
    if (q.type === 'noul') out[id as K] = { type: 'noul', noul: clamp(Number(v)) };
    else if (q.type === 'choice') out[id as K] = choiceAnswer(v, Object.keys(q.criteria));
    else out[id as K] = { type: 'score', score: Number(v), confidence: 0.5 };
  }
  return out;
}

const clamp = (x: number) => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0.5);

/** A choice from the open model: its own probabilities when it gives them (normalised, the top one taken),
 *  a bare label at 0.5 when it doesn't. Labelled fallback-llm by the caller either way. */
export function choiceAnswer(v: unknown, labels: string[]): Answer {
  if (v && typeof v === 'object') {
    const probs: Record<string, number> = {};
    for (const l of labels) { const p = Number((v as Record<string, unknown>)[l]); if (Number.isFinite(p) && p >= 0) probs[l] = p; }
    const sum = Object.values(probs).reduce((a, b) => a + b, 0);
    if (sum > 0) {
      for (const l of Object.keys(probs)) probs[l] = probs[l]! / sum;
      const [choice, p] = Object.entries(probs).sort((a, b) => b[1] - a[1])[0]!;
      return { type: 'choice', choice, probabilities: probs, confidence: p } as Answer;
    }
  }
  return { type: 'choice', choice: String(v), confidence: 0.5 };
}
