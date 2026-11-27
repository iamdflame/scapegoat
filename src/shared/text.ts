// Small text helpers shared by the sin and the tests.

/** Remove every sentence that contains this quote (matched on its first 40 characters), and a lead-in
 *  sentence ending in ":" right before it. Paragraphs are kept; ones left empty are dropped. */
export function dropSentencesWith(body: string, quote: string): string {
  const key = quote.trim().slice(0, 40);
  if (!key) return body;
  return body.split(/\n{2,}/).map(par => {
    const s = par.split(/(?<=[.!?:]["”’']?)\s+/);
    const out: string[] = [];
    for (const sentence of s) {
      if (sentence.includes(key)) { if (out.length && /:\s*$/.test(out[out.length - 1]!)) out.pop(); continue; }
      out.push(sentence);
    }
    return out.join(' ').trim();
  }).filter(Boolean).join('\n\n');
}
