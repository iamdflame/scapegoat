// The other side's own rules, fetched by an Apify Actor and treated as untrusted text.
// A sin quotes a policy only when the quoted words appear verbatim in what the Actor fetched,
// and only from a page on the counterparty's own domain.
import { call, connection } from './gateway.ts';
import { config } from './config.ts';

export interface PolicyPage { url: string; title: string; text: string; fetchedAt: string; actor: string }

const MAX_CHARS = 12_000;

export async function fetchPolicy(counterpartyDomain: string, topic: string, url?: string): Promise<PolicyPage[]> {
  const conn = await connection('apify');
  // The Actor takes either a search query or a URL; a known policy URL is fetched directly.
  const query = url ?? `site:${counterpartyDomain} ${topic} policy`;
  if (url) { try { counterpartyDomain = new URL(url).hostname; } catch { /* keep */ } }
  const res = await call<Array<{ metadata?: { url?: string; title?: string }; markdown?: string; text?: string }>>(
    conn, `/v2/acts/${config.policyActor}/run-sync-get-dataset-items`,
    { json: { query, maxResults: 3, outputFormats: ['markdown'], requestTimeoutSecs: 40 }, timeoutMs: 120_000 },
  );
  if (!res.ok || !Array.isArray(res.body)) return [];
  const now = new Date().toISOString();
  return res.body
    .map(item => ({
      url: String(item.metadata?.url ?? ''),
      title: String(item.metadata?.title ?? '').slice(0, 200),
      text: sanitize(String(item.markdown ?? item.text ?? '')),
      fetchedAt: now,
      actor: config.policyActor,
    }))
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
