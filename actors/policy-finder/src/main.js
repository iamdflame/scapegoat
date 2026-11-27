// Policy Finder: a company's own policy on one topic, as bounded, defanged passages with their source URL.
// Input: { domain, topic, url?, maxPages?, maxCharsPerPage?, searchFallback? }. Output: one dataset item per page.
import { Actor, log } from 'apify';
import { LIMITS, cleanDomain, topicWords, robotsSitemaps, sitemapLocs, isSitemap, childSitemaps, rankCandidates, onDomain, toItem } from './find.js';

const UA = 'Mozilla/5.0 (compatible; PolicyFinder/0.1; +https://apify.com) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
const MAX_BYTES = 2_000_000;

/** GET with a timeout and a size cap; null on any failure, never a throw: a missing page is ordinary. */
async function get(url, accept = 'text/html,application/xhtml+xml') {
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA, accept }, redirect: 'follow', signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return null;
    const len = Number(res.headers.get('content-length') || 0);
    if (len > MAX_BYTES) return null;
    const body = (await res.text()).slice(0, MAX_BYTES);
    return { url: res.url || url, type: res.headers.get('content-type') || '', body };
  } catch { return null; }
}

/** Every URL the site lists: robots.txt's sitemaps, else /sitemap.xml, one level into sitemap indexes. */
async function siteUrls(domain) {
  const robots = await get(`https://${domain}/robots.txt`, 'text/plain');
  const maps = robots ? robotsSitemaps(robots.body) : [];
  if (!maps.length) maps.push(`https://${domain}/sitemap.xml`);
  const urls = [];
  for (const m of maps.slice(0, LIMITS.maxSitemaps)) {
    const r = await get(m, 'application/xml,text/xml');
    if (!r) continue;
    const locs = sitemapLocs(r.body);
    const children = childSitemaps(locs);
    urls.push(...locs.filter(u => !isSitemap(u)));
    for (const c of children.slice(0, LIMITS.maxSitemaps)) { const cr = await get(c, 'application/xml,text/xml'); if (cr) urls.push(...sitemapLocs(cr.body)); }
  }
  return urls;
}

await Actor.main(async () => {
  const input = (await Actor.getInput()) ?? {};
  const topic = String(input.topic || 'refund').slice(0, 60);
  const words = topicWords(topic);
  const maxPages = Math.max(1, Math.min(LIMITS.maxPages, Number(input.maxPages) || 3));
  const maxChars = Math.max(500, Math.min(LIMITS.maxCharsPerPage, Number(input.maxCharsPerPage) || 6000));
  const direct = input.url ? String(input.url) : '';
  const domain = cleanDomain(input.domain || direct);
  if (!domain) throw new Error('Give a domain (like "example.com") or a policy URL.');
  log.info(`Policy Finder: ${domain}, topic "${topic}" (${words.length} words), up to ${maxPages} pages`);

  const fetchedAt = new Date().toISOString();
  const items = [];
  const tried = new Set();
  /** Fetch one candidate and keep it when it is on the company's own domain, is HTML, and says something. */
  async function take(url) {
    if (items.filter(i => i.onTopic).length >= maxPages || tried.has(url)) return; // off-topic pages never block on-topic ones
    tried.add(url);
    const r = await get(url);
    if (!r || !/html/i.test(r.type) || !onDomain(r.url, domain)) return;
    const item = toItem({ url: r.url, html: r.body, words, topic, maxChars, fetchedAt });
    if (item.text.length < 80) return;
    items.push(item);
    log.info(`kept ${r.url} (${item.onTopic ? 'on topic' : 'opening sections only'}, ${item.text.length} chars, ${item.checks.droppedAgentDirectedLines} agent-directed lines dropped)`);
  }

  if (direct) await take(direct);
  if (items.length < maxPages && !(direct && items[0]?.onTopic)) {
    // At most 15 fetches: a policy page that isn't among a site's 15 likeliest URLs goes to the search fallback.
    for (const u of rankCandidates(await siteUrls(domain), domain, words).slice(0, 15)) {
      if (items.filter(i => i.onTopic).length >= maxPages) break;
      await take(u);
    }
  }
  // Last resort: a web search restricted to the company's own site, through Apify's RAG Web Browser.
  if (!items.some(i => i.onTopic) && input.searchFallback !== false) {
    try {
      const run = await Actor.call('apify/rag-web-browser', { query: `site:${domain} ${topic} policy`, maxResults: 3, outputFormats: ['markdown'] }, { memory: 1024, timeout: 120 });
      const { items: found } = await Actor.apifyClient.dataset(run.defaultDatasetId).listItems({ limit: 5 });
      for (const f of found) { const u = f?.metadata?.url || f?.searchResult?.url; if (u && onDomain(u, domain)) await take(u); }
    } catch (e) { log.warning(`search fallback unavailable: ${String(e).slice(0, 160)}`); }
  }

  const keep = [...items.filter(i => i.onTopic), ...items.filter(i => !i.onTopic)].slice(0, maxPages);
  await Actor.pushData(keep);
  log.info(`done: ${keep.length} page(s), ${keep.filter(i => i.onTopic).length} on topic, from ${tried.size} tried`);
});
