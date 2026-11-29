// The other side's own rules, fetched by an Apify Actor and treated as untrusted text.
// A sin quotes a policy only when the quoted words appear verbatim in what the Actor fetched,
// and only from a page on the counterparty's own domain.
import { call, connection } from './gateway.ts';
import { config } from './config.ts';
import { dropSentencesWith } from './text.ts';

export interface PolicyPage { url: string; title: string; text: string; fetchedAt: string; actor: string; onTopic?: boolean; droppedLines?: number }

const MAX_CHARS = 12_000;

/** Our own Actor (Policy Finder, actors/policy-finder) or Apify's RAG Web Browser: each takes its own input. */
function actorInput(counterpartyDomain: string, topic: string, url?: string): Record<string, unknown> {
  if (/rag-web-browser/.test(config.policyActor)) return { query: url ?? `site:${counterpartyDomain} ${topic} policy`, maxResults: 3, outputFormats: ['markdown'], requestTimeoutSecs: 40 };
  return { domain: counterpartyDomain, topic, ...(url ? { url } : {}), maxPages: 3, maxCharsPerPage: 6000 };
}

type Item = { metadata?: { url?: string; title?: string }; markdown?: string; text?: string; onTopic?: boolean; checks?: { droppedAgentDirectedLines?: number } };
type Run = { data?: { id?: string; status?: string; defaultDatasetId?: string } };

/** Why a fetch failed, in the gateway's or Apify's own words: the sin logs it rather than quoting nothing silently. */
export class PolicyFetchError extends Error {}

/**
 * Fly.io's Apify connector forwards Apify's run API and refuses its synchronous shortcuts: from a sealed sin on
 * 2026-11-28, POST /v2/acts/<actor>/run-sync-get-dataset-items (and the /v2/actors/ spellings of run-sync) answered
 * 403 "endpoint is not supported by the Apify connector", while POST /v2/actors/<actor>/runs?waitForFinish=60 and
 * GET /v2/datasets/<id>/items answered 201 and 200. So: start the run, let Apify hold the request until it
 * finishes (Policy Finder takes 2 to 4 s), then read the run's dataset.
 */
export async function fetchPolicy(counterpartyDomain: string, topic: string, url?: string): Promise<PolicyPage[]> {
  const conn = await connection('apify');
  if (url) { try { counterpartyDomain = new URL(url).hostname; } catch { /* keep */ } }
  const run = await call<Run>(conn, `/v2/actors/${config.policyActor}/runs?waitForFinish=60`, { json: actorInput(counterpartyDomain, topic, url), timeoutMs: 90_000, retries: 1 });
  if (!run.ok) throw new PolicyFetchError(`start: HTTP ${run.status} ${(run.refusal ?? run.raw).slice(0, 160)}`);
  const { status, defaultDatasetId } = run.body?.data ?? {};
  if (status !== 'SUCCEEDED' || !defaultDatasetId) throw new PolicyFetchError(`the Actor's run ended ${status ?? 'without a status'} after 60 s`);
  const res = await call<Item[]>(conn, `/v2/datasets/${encodeURIComponent(defaultDatasetId)}/items?clean=true&format=json`, { timeoutMs: 30_000, retries: 2 });
  if (!res.ok || !Array.isArray(res.body)) throw new PolicyFetchError(`read: HTTP ${res.status} ${(res.refusal ?? res.raw).slice(0, 160)}`);
  const now = new Date().toISOString();
  return res.body
    .map(item => ({
      url: String(item.metadata?.url ?? ''),
      title: String(item.metadata?.title ?? '').slice(0, 200),
      text: sanitize(String(item.markdown ?? item.text ?? '')),
      fetchedAt: now,
      actor: config.policyActor,
      onTopic: item.onTopic,
      droppedLines: item.checks?.droppedAgentDirectedLines,
    }))
    // Checked again here, whatever the Actor promises: only the counterparty's own domain, and something to read.
    .filter(p => p.url && onDomain(p.url, counterpartyDomain) && p.text.length > 80);
}

/** Bound and defang untrusted page text before any model sees it. */
export function sanitize(s: string): string {
  return s
    .replace(/<[^>]+>/g, ' ')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .slice(0, MAX_CHARS);
}

export function onDomain(url: string, domain: string): boolean {
  try {
    const h = new URL(url).hostname.toLowerCase();
    const d = domain.toLowerCase().replace(/^www\./, '');
    return h === d || h.endsWith(`.${d}`);
  } catch { return false; }
}

/** A quote survives only if it is in the fetched text, word for word (whitespace-insensitive). */
export function verifyQuote(quote: string, pages: PolicyPage[]): PolicyPage | null {
  const norm = (x: string) => x.toLowerCase().replace(/\s+/g, ' ').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").trim();
  const q = norm(quote);
  if (q.length < 12) return null;
  return pages.find(p => norm(p.text).includes(q)) ?? null;
}

/** Text a writer put in quotation marks inside a draft's body is a quote too. It stays only if it appears word for
 *  word in the fetched policy, in a quote already verified, or in the thread itself (their own words, or the email
 *  the owner forwarded); otherwise its sentence leaves the draft. Found by a cold screener on 2026-11-29: only the
 *  listed quotes had been checked. */
export function checkBodyQuotes(body: string, verified: string[], pages: PolicyPage[], thread: string): { body: string; dropped: string[] } {
  const flat = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").trim();
  const inThread = flat(thread);
  const dropped: string[] = [];
  for (const match of [...body.matchAll(/["“]([^"”]{20,400})["”]/g)]) {
    const span = match[1]!.trim().replace(/[.,;:]$/, '');
    if (verified.some(v => flat(v).includes(flat(span))) || verifyQuote(span, pages) || inThread.includes(flat(span))) continue;
    dropped.push(span);
    body = dropSentencesWith(body, span);
  }
  return { body, dropped };
}
