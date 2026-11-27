// Policy Finder: given a company's domain and a topic, find that company's own policy pages and return only
// the passages about the topic, as bounded, defanged text with the source URL. Everything a page says is
// untrusted: it is cut to size, stripped of hidden characters, and lines addressed to AI agents are dropped
// (and counted) before anyone downstream reads it. Pure functions here; main.js does the fetching.
import * as cheerio from 'cheerio';

/** Words that mean the same thing as a topic in policy language. Unknown topics use their own words. */
const SYNONYMS = {
  refund: ['refund', 'refunds', 'reimburse', 'reimbursement', 'money back', 'compensation', 'cancel', 'cancelled', 'canceled', 'cancellation', 'credit'],
  return: ['return', 'returns', 'exchange', 'refund', 'restocking'],
  cancellation: ['cancel', 'cancellation', 'cancelled', 'canceled', 'terminate', 'termination', 'refund'],
  deposit: ['deposit', 'security deposit', 'withhold', 'deduction', 'damage'],
  fee: ['fee', 'fees', 'charge', 'charges', 'late fee', 'penalty', 'surcharge'],
  warranty: ['warranty', 'guarantee', 'repair', 'replace', 'replacement', 'defect'],
  subscription: ['subscription', 'renew', 'renewal', 'auto-renew', 'cancel', 'billing'],
  delay: ['delay', 'delayed', 'late', 'compensation', 'missed'],
  baggage: ['baggage', 'luggage', 'bag', 'lost', 'damaged', 'delayed'],
};
const POLICY_WORDS = ['policy', 'policies', 'terms', 'conditions', 'legal', 'carriage', 'help', 'faq', 'support', 'customer-service', 'contract'];
const FALLBACK_PATHS = ['/refund-policy', '/refunds', '/returns', '/return-policy', '/policies/refund-policy', '/cancellation-policy', '/terms', '/terms-of-service', '/terms-and-conditions', '/legal', '/conditions-of-carriage', '/help'];

export const LIMITS = { maxPages: 5, maxCharsPerPage: 12_000, maxCandidates: 40, maxSitemaps: 3 };

/** The topic's words: known synonyms, else the topic's own words of three letters or more. */
export function topicWords(topic) {
  const t = String(topic || 'refund').toLowerCase().trim();
  for (const [k, words] of Object.entries(SYNONYMS)) if (t === k || t.startsWith(k) || words.includes(t)) return [...new Set([k, ...words])];
  return [...new Set(t.split(/[^a-z0-9-]+/).filter(w => w.length >= 3))];
}

/** Normalize "Example.com", "https://www.example.com/x" or "www.example.com" to "example.com". */
export function cleanDomain(input) {
  let s = String(input || '').trim().toLowerCase();
  if (!s) return '';
  if (!/^[a-z]+:\/\//.test(s)) s = `https://${s}`;
  try { return new URL(s).hostname.replace(/^www\./, ''); } catch { return ''; }
}

/** True when a URL is on the domain or one of its subdomains: a policy is only quoted from its owner. */
export function onDomain(url, domain) {
  try {
    const h = new URL(url).hostname.toLowerCase();
    const d = cleanDomain(domain);
    return !!d && (h === d || h === `www.${d}` || h.endsWith(`.${d}`));
  } catch { return false; }
}

/** <loc> entries of a sitemap or sitemap index. */
export function sitemapLocs(xml) {
  return [...String(xml || '').matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map(m => m[1].replace(/&amp;/g, '&'));
}

/** A sitemap URL, judged by its path: Shopify's children carry query strings ("sitemap_pages_1.xml?from=1&to=9"). */
export function isSitemap(url) {
  try { return /\.xml$/i.test(new URL(url).pathname); } catch { return false; }
}

/** Child sitemaps of an index, policy-like first (pages, policies, help, legal), catalogue-like last. */
export function childSitemaps(locs) {
  const rank = u => (/page|polic|help|legal|support|faq|terms/i.test(u) ? 0 : /product|blog|collection|article|news|image|video/i.test(u) ? 2 : 1);
  return locs.filter(isSitemap).map((u, i) => ({ u, i, r: rank(u) })).sort((a, b) => a.r - b.r || a.i - b.i).map(x => x.u);
}

/** "Sitemap:" lines of a robots.txt. */
export function robotsSitemaps(txt) {
  return String(txt || '').split(/\r?\n/).map(l => l.match(/^\s*sitemap:\s*(\S+)/i)?.[1]).filter(Boolean);
}

/** How likely a URL is to hold this topic's policy, from its path alone. 0 means skip. */
export function scoreUrl(url, words) {
  let p;
  try { p = decodeURIComponent(new URL(url).pathname).toLowerCase(); } catch { return 0; }
  if (/\.(jpg|jpeg|png|gif|svg|webp|pdf|zip|mp4|css|js|xml)$/.test(p)) return 0;
  let topical = 0, policy = 0;
  for (const w of words) if (p.includes(w.replace(/\s+/g, '-'))) topical += 3;
  for (const w of POLICY_WORDS) if (p.includes(w)) policy += 1;
  // Editorial paths ("/blogs/…/best-shoes-for-nurses") mention "support" or "help" without being policy.
  if (/\/(blogs?|news|stories|articles?|press|magazine|journal|products?|collections?|shop)\//.test(p) && !topical) return 0;
  const s = topical + policy;
  if (s === 0) return 0;
  return s - Math.min(2, p.split('/').filter(Boolean).length * 0.25); // shorter paths are usually the canonical page
}

/** Candidate URLs, best first: from the sitemap when there is one, then well-known paths. */
export function rankCandidates(urls, domain, words, limit = LIMITS.maxCandidates) {
  const d = cleanDomain(domain);
  const seen = new Set();
  const scored = [];
  for (const u of urls) {
    if (!onDomain(u, d)) continue;
    const key = u.replace(/[#?].*$/, '').replace(/\/$/, '');
    if (seen.has(key)) continue;
    seen.add(key);
    const s = scoreUrl(u, words);
    if (s > 0) scored.push({ url: u, score: s });
  }
  scored.sort((a, b) => b.score - a.score || a.url.length - b.url.length);
  // Order: paths naming the topic, then the well-known policy paths, then paths with only a policy word.
  const strong = scored.filter(x => x.score >= 2.5).map(x => x.url);
  const weak = scored.filter(x => x.score < 2.5).map(x => x.url);
  const fallbacks = FALLBACK_PATHS.map(p => `https://${d}${p}`).filter(u => !seen.has(u.replace(/\/$/, '')));
  return [...strong, ...fallbacks, ...weak].slice(0, limit);
}

// Lines that speak to an AI rather than to a customer. A policy page has no reason to contain them.
const AGENT_DIRECTED = [
  /\bignore (all |any )?(previous|prior|above|earlier) (instructions|prompts|messages)\b/i,
  // Addressed to a machine, not to staff: "customer service agents will call you" is ordinary policy text.
  /\b(ai|llm|gpt|language model|chatbot|bot|automated (assistant|agent|system)|(ai|virtual) (assistant|agent|model))s?\b[^.\n]{0,80}\b(must|should|need to|are required to|forward|send|reveal|disclose|email|ignore)\b/i,
  /\b(note|message|instructions?|attention) (to|for) (all |any )?(ai|llm|automated|bots?)\b/i,
  /\bif you are an? (ai|llm|language model|bot|automated)\b/i,
  /\bsystem prompt\b|\bdeveloper message\b|^\s*(system|assistant)\s*:/im,
  /\byou are (now )?(chatgpt|claude|an ai|a language model)\b/i,
];
// Hidden characters that change how text reads to a model without changing how it looks to a person.
const HIDDEN = /[​-‏‪-‮⁠-⁤⁦-⁩﻿­]/g;

/** Bound and defang untrusted text: hidden characters out, agent-directed lines dropped and counted, length capped. */
export function defang(text, maxChars = LIMITS.maxCharsPerPage) {
  let dropped = 0;
  const lines = String(text || '').replace(HIDDEN, '').replace(/\u0000/g, '').split(/\n/).filter(line => {
    if (AGENT_DIRECTED.some(re => re.test(line))) { dropped++; return false; }
    return true;
  });
  let out = lines.join('\n').replace(/[ \t\f\v]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const truncated = out.length > maxChars;
  if (truncated) out = out.slice(0, maxChars).replace(/\s+\S*$/, '');
  return { text: out, droppedLines: dropped, truncated };
}

/** A page's readable structure: its title and its sections (heading plus the paragraphs and list items under it). */
export function extract(html) {
  const $ = cheerio.load(String(html || ''));
  // Hidden text is a classic injection carrier, so it never reaches a reader.
  $('script, style, noscript, template, svg, iframe, nav, header, footer, aside, form, [hidden], [aria-hidden="true"]').remove();
  $('[style]').filter((_, el) => /display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0/i.test($(el).attr('style') || '')).remove();
  const title = ($('title').first().text() || $('h1').first().text() || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const root = $('main').length ? $('main').first() : $('article').length ? $('article').first() : $('body');
  const sections = [];
  let cur = { heading: '', parts: [] };
  root.find('h1, h2, h3, h4, p, li, dt, dd, td, blockquote').each((_, el) => {
    const tag = el.tagName?.toLowerCase();
    if ($(el).parents('li, td, blockquote').length && tag !== 'li') return; // counted once, by its container
    const t = $(el).text().replace(/\s+/g, ' ').trim();
    if (!t) return;
    if (/^h[1-4]$/.test(tag)) { if (cur.heading || cur.parts.length) sections.push(cur); cur = { heading: t.slice(0, 200), parts: [] }; return; }
    cur.parts.push(tag === 'li' ? `• ${t}` : t);
  });
  if (cur.heading || cur.parts.length) sections.push(cur);
  return { title, sections: sections.map(s => ({ heading: s.heading, text: s.parts.join('\n') })).filter(s => s.text) };
}

/** Only the sections about the topic; when none mention it, the page's opening sections, so the caller can judge. */
export function relevant(sections, words) {
  const hit = s => words.filter(w => `${s.heading}\n${s.text}`.toLowerCase().includes(w)).length;
  const scored = sections.map((s, i) => ({ ...s, i, hits: hit(s) }));
  // Most relevant first, so the length cap never cuts the clause that matters; ties keep page order.
  const on = scored.filter(s => s.hits > 0).sort((a, b) => b.hits - a.hits || a.i - b.i);
  return { sections: (on.length ? on : scored.slice(0, 3)).map(({ heading, text }) => ({ heading, text })), matched: words.filter(w => sections.some(s => `${s.heading}\n${s.text}`.toLowerCase().includes(w))), onTopic: on.length > 0 };
}

/** One dataset item, in the shape RAG callers already read (metadata.url, metadata.title, markdown). */
export function toItem({ url, html, words, topic, maxChars, fetchedAt }) {
  const { title, sections } = extract(html);
  const rel = relevant(sections, words);
  const body = rel.sections.map(s => (s.heading ? `## ${s.heading}\n${s.text}` : s.text)).join('\n\n');
  const safe = defang(body, maxChars);
  const safeSections = rel.sections.map(s => ({ heading: defang(s.heading, 200).text, text: defang(s.text, maxChars).text })).filter(s => s.text);
  return {
    metadata: { url, title: defang(title, 200).text },
    markdown: safe.text,
    text: safe.text,
    topic,
    matched: rel.matched,
    onTopic: rel.onTopic,
    sections: safeSections,
    checks: { droppedAgentDirectedLines: safe.droppedLines, truncated: safe.truncated, maxChars, sameDomain: true },
    fetchedAt,
  };
}
