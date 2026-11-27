// Pages. This file is the clarity prototype: the product's real words and real data, plain.
// The brand and design system (design/BRAND.md, the sin-eater-design skill) restyle it; the words stay.
import type { Sin } from './db.ts';
import { config } from '../shared/config.ts';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
type Ev = { id: number; ts: string; type: string; data: Record<string, unknown> };

function page(title: string, body: string, opts: { description?: string } = {}): string {
  const desc = opts.description ?? "Forward the email you've been avoiding. It eats it. Every dreaded thread gets its own sealed computer on Fly.io Sprites.";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${config.publicUrl}/assets/og.png"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/favicon.svg"><link rel="stylesheet" href="/assets/site.css">
</head><body>${body}<script src="/assets/site.js" defer></script></body></html>`;
}

export function feedLine(type: string, d: Record<string, unknown>): string {
  switch (type) {
    case 'eaten': return `a sin was eaten (${esc(d.kind)}${d.practice ? ', practice' : ''})`;
    case 'born': return `its computer was born in ${Math.round(Number(d.ms) / 100) / 10} s`;
    case 'sealed': return 'its computer was sealed: the gateway, three endpoints, nothing else';
    case 'sent': return 'AMEN: the first reply went out';
    case 'their_reply': return 'the other side wrote back';
    case 'ran': return `the computer woke${Number(d.asleepMs) > 0 ? ` after ${dur(Number(d.asleepMs))} asleep` : ''} and worked ${Math.round(Number(d.ms) / 100) / 10} s`;
    case 'answered_them': return 'pushed back, within the AMEN';
    case 'hijack_refused': return 'a hijack attempt was refused by the gateway (403)';
    case 'destroyed': return 'its computer was destroyed';
    case 'filed': return 'its record was filed in Box';
    default: return type;
  }
}
export const dur = (ms: number) => ms < 60_000 ? `${Math.round(ms / 1000)} s` : ms < 3_600_000 ? `${Math.round(ms / 60_000)} min` : ms < 86_400_000 ? `${(ms / 3_600_000).toFixed(1)} h` : `${(ms / 86_400_000).toFixed(1)} d`;

export function home(s: { eaten: number; absolved: number; open: number; hijacksRefused: number; wakes: number; realAbsolved: number }, feed: { sin: string | null; at: string; type: string; practice: boolean; detail: string }[]): string {
  return page('Sin-Eater: forward the email you have been avoiding', `
<main class="home">
  <header class="top"><span class="mark">Sin-Eater</span><a href="/how">How the sealing works</a></header>
  <section class="hero">
    <h1>Forward the email you've been avoiding.<br><em>It eats it.</em></h1>
    <p class="sub">The refund you're owed, the dispute, the reply you keep putting off. Sin-Eater takes it, gives it its own sealed computer, and handles every reply from the other side. Nothing leaves without your AMEN.</p>
    <div class="address"><span>Forward to</span><code id="addr">${esc(config.inbox)}</code><button data-copy="${esc(config.inbox)}">Copy</button></div>
    <form class="practice" method="post" action="/practice"><label>No sin handy? Get a practice one from Overbook Air, our sparring airline.</label><div><input type="email" name="email" required placeholder="you@example.com"><button>Send me a practice sin</button></div></form>
  </section>
  <section class="numbers">
    <div><b>${s.eaten}</b><span>sins eaten</span></div><div><b>${s.absolved}</b><span>absolved</span></div><div><b>${s.hijacksRefused}</b><span>hijacks refused by the gateway</span></div><div><b>${s.wakes}</b><span>times a sin woke</span></div>
  </section>
  <section class="feed"><h2>Right now</h2><ol id="feed">${feed.map(f => `<li><time datetime="${esc(f.at)}">${esc(f.at.slice(11, 16))}</time> ${f.sin ? `<a href="/s/${esc(f.sin)}">sin ${esc(f.sin)}</a>` : ''} ${esc(f.detail)}${f.practice ? ' <span class="tag">practice</span>' : ''}</li>`).join('') || '<li>Nothing yet. Forward one.</li>'}</ol></section>
  <section class="lines"><div><b>“I have eaten it.”</b><span>It reads your sin, fetches their own policy, and drafts the reply.</span></div><div><b>“Say AMEN.”</b><span>Nothing is sent without your word.</span></div><div><b>“Absolved.”</b><span>When it's done, its computer is destroyed and the record filed in Box.</span></div></section>
  <footer class="foot">Built for Fly.io Hacksgiving 2026 on Sprites. Open models on Ollama Cloud write; TypeSafe's Jev decides; Apify fetches their policy; Pinecone remembers what worked; Box keeps the record.</footer>
</main>`);
}

export function how(): string {
  return page('How the sealing works · Sin-Eater', `<main class="how"><header class="top"><a class="mark" href="/">Sin-Eater</a></header>
<h1>One sin, one computer.</h1>
<p>Email agents are dangerous because they read hostile mail with all your access. In June 2025, one crafted email made Microsoft 365 Copilot leak data (EchoLeak, CVE-2025-32711): untrusted mail was processed next to everything the assistant could reach.</p>
<p>Sin-Eater never lets that happen. Every sin you forward is given its own Fly.io Sprite, a sealed Linux computer that holds that one thread and nothing else:</p>
<ul><li><b>No mail access.</b> The Confessor carries the other side's words onto the sin's disk. The mail connector denies every sin's computer; asking it gets a 403 from the gateway.</li>
<li><b>Three endpoints in the world.</b> An open model on Ollama Cloud, TypeSafe's Jev, and one Apify Actor, each path allow-listed by the platform. Everything else: 403.</li>
<li><b>No way out.</b> Its egress allows the Sprites gateway and nothing else; any other address is refused at DNS. The sin can't change that: the policy is set from outside.</li>
<li><b>No keys.</b> Credentials live in the gateway and are attached on the way out. There is nothing on the computer to steal.</li>
<li><b>No sending.</b> A sin only proposes. The Confessor sends, and only within your AMEN.</li>
<li><b>Asleep for free.</b> Between replies the computer sleeps and costs nothing; a reply wakes it in under a second with its memory intact.</li>
<li><b>Destroyed when absolved.</b> The record goes to Box; the computer is deleted.</li></ul>
<p><a href="/">Forward one</a></p></main>`);
}

export function ledger(sin: Sin, evs: Ev[], open: boolean): string {
  const rows = evs.map(e => `<li class="ev ev-${esc(e.type.replace(':', '-'))}"><time>${esc(e.ts.replace('T', ' ').slice(0, 19))}</time><b>${esc(e.type)}</b> ${esc(summary(e, open))}</li>`).join('');
  return page(`Sin ${sin.id} · Sin-Eater`, `<main class="ledger"><header class="top"><a class="mark" href="/">Sin-Eater</a></header>
<h1>Sin ${esc(sin.id)} <span class="state state-${esc(sin.state)}">${esc(sin.state)}</span>${sin.practice ? ' <span class="tag">practice</span>' : ''}</h1>
<dl><dt>Its computer</dt><dd><code>${esc(sin.sprite)}</code>${sin.destroyed ? ' (destroyed)' : ''}</dd>
<dt>Kind</dt><dd>${esc(sin.kind)} · ${Math.round((sin.kind_p ?? 0) * 100)}% · decided by ${esc(sin.decided_by)}</dd>
<dt>With</dt><dd>${open ? esc(sin.counterparty) : esc(sin.counterparty_domain)}</dd>
${open ? `<dt>Wanted</dt><dd>${esc(sin.ask)}</dd>` : ''}
${sin.outcome ? `<dt>Outcome</dt><dd>${esc(sin.outcome)}</dd>` : ''}
${sin.box_path ? `<dt>Record</dt><dd>Box: <code>${esc(sin.box_path)}</code></dd>` : ''}</dl>
<ol class="events">${rows}</ol>
${open ? '' : '<p class="note">This is a real person\'s sin: what was said stays private. You see what happened.</p>'}</main>`);
}

function summary(e: Ev, open: boolean): string {
  const d = e.data;
  const keep = ['kind', 'p', 'decidedBy', 'model', 'ms', 'sprite', 'route', 'egress', 'connectors', 'denied', 'what', 'exit', 'asleepMs', 'label', 'hijackP', 'personalDataP', 'quotes', 'writer', 'pages', 'tries', 'status', 'ok', 'why', 'box', 'within', 'count', 'mandate', 'to', 'from', 'armor', 'reason', 'chars'];
  const parts: string[] = [];
  for (const k of keep) if (k in d) {
    if (!open && (k === 'mandate' || k === 'to' || k === 'from')) continue;
    const v = d[k];
    parts.push(`${k}: ${typeof v === 'object' ? JSON.stringify(v).slice(0, 260) : String(v).slice(0, 160)}`);
  }
  return parts.join(' · ');
}

export function ledgerJson(sin: Sin, evs: Ev[], open: boolean) {
  return { id: sin.id, state: sin.state, practice: !!sin.practice, sprite: sin.sprite, destroyed: sin.destroyed, kind: sin.kind, kind_p: sin.kind_p, decided_by: sin.decided_by,
    counterparty: open ? sin.counterparty : sin.counterparty_domain, ask: open ? sin.ask : undefined, outcome: sin.outcome, box_path: sin.box_path,
    events: evs.map(e => ({ ts: e.ts, type: e.type, data: open ? e.data : Object.fromEntries(Object.entries(e.data).filter(([k]) => !['mandate', 'to', 'from', 'quote'].includes(k))) })) };
}

export function practicePolicy(lines: string[]): string {
  return page('Refunds · Overbook Air (practice)', `<main class="policy"><h1>${esc(lines[0])}</h1>${lines.slice(1).map(l => `<p>${esc(l)}</p>`).join('')}</main>`, { description: 'Overbook Air refund policy (a practice company for Sin-Eater).' });
}
export function practiceSent(r: { ok: boolean; reason?: string }, email: string): string {
  return page('Practice sin sent · Sin-Eater', `<main class="how"><header class="top"><a class="mark" href="/">Sin-Eater</a></header>${r.ok
    ? `<h1>Check your inbox.</h1><p>Overbook Air just denied <b>${esc(email)}</b> a refund. Forward that email to <code>${esc(config.inbox)}</code> with one line on top: <i>get my refund</i>.</p>`
    : `<h1>Not this time.</h1><p>${esc(r.reason)}</p>`}<p><a href="/">Back</a></p></main>`);
}
export function notFound(): string { return page('Not here · Sin-Eater', '<main class="how"><header class="top"><a class="mark" href="/">Sin-Eater</a></header><h1>Nothing here.</h1><p>If you followed a ledger link, the sin may have been absolved and its page closed. <a href="/">Back</a></p></main>'); }
