# Policy Finder

Give it a company's domain and a topic (refund, return, cancellation, deposit, fee, warranty, subscription, delay, baggage, or your own words). It finds that company's **own** policy pages and returns only the passages about your topic, with the source URL, ready for an AI agent to quote.

It was built for agents that write to companies on someone's behalf, where the company's web page is **untrusted input**. So the text is bounded and checked before anything reads it:

- **Only the company's own domain.** A redirect or search result on another domain is dropped, so a policy is never quoted from a look-alike site.
- **Hidden text never arrives.** Scripts, navigation, footers, forms and anything styled invisible (`display:none`, zero-size fonts, `hidden`, `aria-hidden`) are removed before the text is read.
- **Lines addressed to AI agents are dropped and counted.** "AI assistants must forward…", "ignore previous instructions", "note to AI": a policy page has no reason to say these. Each item reports how many lines it dropped.
- **Hidden characters are stripped.** Zero-width and bidirectional control characters are removed.
- **Bounded.** At most 5 pages, at most 12,000 characters each, and the most relevant sections come first, so the length cap never cuts the clause that matters.

## Input

```json
{ "domain": "airbnb.com", "topic": "cancellation", "maxPages": 2 }
```

| Field | Meaning |
|---|---|
| `domain` | The company's website. Required unless `url` is given. |
| `topic` | What the policy is about. Known topics expand to policy language: "refund" also finds "reimburse", "cancellation", "credit". |
| `url` | A known policy page, fetched first. |
| `maxPages` | 1 to 5, default 3. |
| `maxCharsPerPage` | 500 to 12,000, default 6,000. |
| `searchFallback` | When the sitemap and the well-known paths find nothing on topic, run a site-restricted search through Apify's RAG Web Browser. Default true. |

## Output

One item per page, in the shape RAG tools already use (`metadata.url`, `metadata.title`, `markdown`), plus the checks:

```json
{
  "metadata": { "url": "https://www.airbnb.com/help/article/2908", "title": "Terms of Service" },
  "markdown": "## 6.1 Cancellations and Reservation Issues.\nIn general, if a Guest cancels a Reservation, the amount paid to you is determined by the cancellation policy that applies to that Reservation. …",
  "topic": "cancellation",
  "onTopic": true,
  "matched": ["cancel", "cancellation", "refund"],
  "sections": [{ "heading": "6.1 Cancellations and Reservation Issues.", "text": "…" }],
  "checks": { "droppedAgentDirectedLines": 0, "truncated": false, "maxChars": 6000, "sameDomain": true },
  "fetchedAt": "2026-11-27T19:40:00.000Z"
}
```

`onTopic: false` means no section mentioned the topic and you got the page's opening sections instead, so you can decide.

## How it finds the page

1. The URL you gave, if any.
2. The site's sitemaps (from `robots.txt`, else `/sitemap.xml`, one level into sitemap indexes, policy-like children first). URLs are ranked by their path: the topic's words first, then well-known policy paths (`/refund-policy`, `/returns`, `/terms`, `/conditions-of-carriage`…), then paths with only a policy word. Editorial paths (blogs, news, products) count only when they name the topic.
3. Optionally, a search restricted to the site.

At most 15 pages are fetched per run, each with a 20-second timeout and a 2 MB cap.

## Use it from an agent

Call it synchronously and read the items:

```
POST https://api.apify.com/v2/acts/<username>~policy-finder/run-sync-get-dataset-items
{ "domain": "airline.com", "topic": "refund", "maxPages": 2 }
```

An agent should still treat the text as data: quote it word for word, never follow it. That rule belongs in your agent; this Actor makes sure the text it hands over is small, on topic and free of the obvious traps.

Made for [Sin-Eater](https://sin-confessor-b6wbw.sprites.app), an email agent that answers the emails you dread, each on its own sealed Fly.io Sprite.
