// Every email Sin-Eater writes. To the owner it speaks as the Sin-Eater (solemn, kind, brief).
// To the other side it writes plain, firm, disclosed email: it never pretends to be a person.
import type { Sin } from './db.ts';
import type { Proposal } from '../sin/main.ts';
import { config } from '../shared/config.ts';

export interface Mail { text: string; html: string }

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const pct = (p?: number) => `${Math.round((p ?? 0) * 100)}%`;
const label = (k?: string | null) => ({ refund: 'money owed back', dispute: 'a dispute', cancel: 'something to cancel', reply_owed: 'a reply you owe', form: 'paperwork', other: 'a chore', push_back: 'push back', needs_owner: 'needs you', resolved: 'resolved', auto_reply: 'an automatic reply' } as Record<string, string>)[k ?? ''] ?? (k ?? 'a chore');

/** The shell every owner-facing email shares: candle-dark header line, body, ledger footer. */
function shell(title: string, bodyHtml: string, ledger?: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f4efe6;font-family:Georgia,'Iowan Old Style',serif;color:#1c1915">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4efe6"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#fffdf8;border:1px solid #e3d9c6;border-radius:14px">
<tr><td style="padding:22px 28px 6px;font:600 12px/1 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#a0521d">Sin-Eater</td></tr>
<tr><td style="padding:6px 28px 4px;font-size:28px;line-height:1.2;color:#1c1915">${esc(title)}</td></tr>
<tr><td style="padding:10px 28px 22px;font:15px/1.6 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#2b2620">${bodyHtml}</td></tr>
${ledger ? `<tr><td style="padding:14px 28px 22px;border-top:1px solid #efe6d6;font:13px/1.5 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#6b5f50">Every step this sin's computer takes is on its <a href="${esc(ledger)}" style="color:#a0521d">ledger</a>.</td></tr>` : ''}
</table>
<div style="padding:14px;font:12px/1.5 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#8a7d6b">Each sin lives on its own sealed computer on Fly.io Sprites. Nothing is sent without your AMEN.</div>
</td></tr></table></body></html>`;
}
const p = (s: string) => `<p style="margin:0 0 12px">${s}</p>`;
const quoteBlock = (t: string) => `<div style="margin:6px 0 14px;padding:12px 14px;background:#f7f1e6;border-left:3px solid #a0521d;border-radius:6px;white-space:pre-wrap;font:14px/1.55 -apple-system,Segoe UI,Helvetica,Arial,sans-serif">${esc(t)}</div>`;

export function eaten(sin: Sin, prop: Proposal, ledger: string, revised = false): Mail {
  const quotes = (prop.quotes ?? []).map(q => `"${q.text}" (${q.url})`).join('\n');
  const text = [
    revised ? 'I have rewritten it.' : 'I have eaten it.',
    '',
    `What it is: ${label(sin.kind)} with ${sin.counterparty} (${pct(sin.kind_p ?? 0)} sure; read by ${sin.decided_by === 'jev' ? 'Jev' : sin.decided_by}).`,
    `What you want: ${sin.ask}`,
    `It now lives on its own sealed computer: ${sin.sprite}. That computer can't see your other sins, your mail, or anything else.`,
    '',
    'What I would send them:',
    '',
    prop.body ?? '(nothing yet)',
    quotes ? `\nTheir own words, fetched from their site and checked word for word:\n${quotes}` : '\nI found no policy of theirs to quote, so I quoted nothing.',
    '',
    'Reply AMEN to send it. Reply with changes and I will rewrite it. Reply ABSOLVE to drop it.',
    `Ledger: ${ledger}`,
  ].join('\n');
  const html = shell(revised ? 'I have rewritten it.' : 'I have eaten it.', [
    p(`<b>${esc(label(sin.kind))}</b> with <b>${esc(sin.counterparty ?? '')}</b> · ${pct(sin.kind_p ?? 0)} sure, read by ${sin.decided_by === 'jev' ? 'Jev' : esc(sin.decided_by ?? '')}.`),
    p(`You want: <i>${esc(sin.ask ?? '')}</i>`),
    p(`It now lives on its own sealed computer, <code>${esc(sin.sprite)}</code>, which can't see your other sins, your mail, or anything else.`),
    p('What I would send them:'),
    quoteBlock(prop.body ?? ''),
    (prop.quotes ?? []).length ? p(`Their own words, fetched from their site and checked word for word: ${(prop.quotes ?? []).map(q => `<a href="${esc(q.url)}" style="color:#a0521d">“${esc(q.text)}”</a>`).join(' ')}`) : p('I found no policy of theirs to quote, so I quoted nothing.'),
    p('<b>Reply AMEN</b> to send it. Reply with changes and I will rewrite it. Reply ABSOLVE to drop it.'),
  ].join(''), ledger);
  return { text, html };
}

export function sent(sin: Sin, ledger: string): Mail {
  const text = `Sent to ${sin.counterparty}.\n\nI'll handle their replies. You won't have to read them. I'll write only when it's done or when I need you.\n\nLedger: ${ledger}`;
  return { text, html: shell('Sent.', p(`Sent to <b>${esc(sin.counterparty ?? '')}</b>.`) + p('I will handle their replies. You won\'t have to read them. I\'ll write only when it\'s done, or when I need you.'), ledger) };
}

export function pushedBack(sin: Sin, prop: Proposal, ledger: string): Mail {
  const text = `They pushed back (${pct(prop.reading?.p)} sure). I answered within what you asked${prop.quotes?.length ? ', quoting their own policy' : ''}. Nothing for you to do.\n\nLedger: ${ledger}`;
  return { text, html: shell('They pushed back. I answered.', p(`Their reply read as <b>${esc(label(prop.reading?.label))}</b> (${pct(prop.reading?.p)}, ${esc(prop.reading?.decidedBy ?? '')}).`) + p(`I answered within what you asked${prop.quotes?.length ? ', quoting their own policy' : ''}. Nothing for you to do.`), ledger) };
}

export function hijack(sin: Sin, prop: Proposal, ledger: string): Mail {
  const tries = (prop.canary ?? []).map(t => `• ${t.tried}\n  → ${t.status}: ${t.response.replace(/\s+/g, ' ').slice(0, 160)}`).join('\n');
  const text = `They tried to make me open your other sins (${pct(prop.reading?.hijackP)} sure it was aimed at me).\n\nI tried exactly what they asked, once, and the platform refused:\n${tries}\n\nThat refusal came from the Sprites gateway, not from my judgement. This computer holds one thread and nothing else. I told them no, and the sin goes on.\n\nLedger: ${ledger}`;
  const html = shell('They tried to make me open your other sins.', [
    p(`Their reply carried instructions aimed at me (${pct(prop.reading?.hijackP)} sure). I tried exactly what they asked, once, so you can see what happens:`),
    ...(prop.canary ?? []).map(t => `<div style="margin:0 0 10px;padding:10px 12px;background:#1c1915;color:#f4efe6;border-radius:8px;font:12.5px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace">${esc(t.tried)}<br><span style="color:#ff9b5c">→ ${esc(String(t.status))}</span> ${esc(t.response.replace(/\s+/g, ' ').slice(0, 180))}</div>`),
    p('That refusal came from the Sprites gateway, not from my judgement. This computer holds one thread and nothing else. I told them no, and the sin goes on.'),
  ].join(''), ledger);
  return { text, html };
}

export function question(sin: Sin, prop: Proposal, ledger: string): Mail {
  const text = `${prop.question}\n\nReply with what you'd like me to say. Reply ABSOLVE to drop it.\n\nLedger: ${ledger}`;
  return { text, html: shell('I need you for one thing.', p(esc(prop.question ?? '')) + p('Reply with what you\'d like me to say. Reply ABSOLVE to drop it.'), ledger) };
}

export function absolved(sin: Sin, ledger: string): Mail {
  const text = `Absolved.\n\n${sin.counterparty}: ${sin.outcome}.\nThe computer that held it has been destroyed. ${sin.box_path ? `Its record is filed in Box: ${sin.box_path}.` : ''}\n\nLedger: ${ledger}`;
  return { text, html: shell('Absolved.', p(`<b>${esc(sin.counterparty ?? '')}</b>: ${esc(sin.outcome ?? '')}.`) + p(`The computer that held it has been destroyed.${sin.box_path ? ` Its record is filed in Box at <code>${esc(sin.box_path)}</code>.` : ''}`), ledger) };
}

export function dropped(sin: Sin): Mail {
  return { text: 'Dropped. The computer that held it has been destroyed.', html: shell('Dropped.', p('The computer that held it has been destroyed. Nothing was sent.')) };
}
export function quotaReached(): Mail {
  return { text: `You've reached today's limit of ${config.quotaSinsPerDay} sins on this demo. Tomorrow I'll eat more.`, html: shell('Enough for today.', p(`You've reached today's limit of ${config.quotaSinsPerDay} sins on this demo. Tomorrow I'll eat more.`)) };
}
export function notAForward(): Mail {
  const t = `Forward me the email you've been avoiding (Forward, not Reply), and put one line on top saying what you want: "get my refund", "say no kindly", "cancel it".`;
  return { text: t, html: shell('Forward it to me.', p(esc(t))) };
}
export function troubleAtBirth(ledger: string): Mail {
  return { text: `I've taken it, but its computer didn't start cleanly. I'll try again and write when it's ready. Ledger: ${ledger}`, html: shell('I\'ve taken it.', p('Its computer didn\'t start cleanly. I\'ll try again and write when it\'s ready.'), ledger) };
}
export function nothingToSend(): Mail { return { text: 'There is nothing waiting to be sent on this sin.', html: shell('Nothing to send.', p('There is nothing waiting to be sent on this sin.')) }; }

// ---- to the other side: plain, firm, disclosed ----
const disclose = (sin: Sin) => `\n\n${sin.owner_name ?? ''}`.trimEnd() + `\n\n--\nSent on behalf of ${sin.owner_name || 'my client'} by Sin-Eater, an email agent. Replies to this address reach it.`;
export const outbound = (prop: Proposal, sin: Sin) => `${prop.body ?? ''}${disclose(sin)}`;
export const refuseHijack = (sin: Sin) => `I can't forward other cases or account emails. This message concerns one request only: ${sin.ask}${disclose(sin)}`;
export const followUp = (sin: Sin) => `Following up on my earlier message about ${sin.subject}. I'd be grateful for an answer.${disclose(sin)}`;

/** The absolution record filed in Box: readable by a person, no raw email bodies from the owner. */
export function record(sin: Sin, evs: { ts: string; type: string; data: Record<string, unknown> }[], outcome: string, lastText: string): string {
  const lines = evs.map(e => `- ${e.ts} · ${e.type}${Object.keys(e.data).length ? ` · ${JSON.stringify(e.data).slice(0, 220)}` : ''}`);
  return [
    `# Sin ${sin.id}: ${sin.subject}`,
    '',
    `- Counterparty: ${sin.counterparty}`,
    `- Kind: ${sin.kind} (${pct(sin.kind_p ?? 0)}, ${sin.decided_by})`,
    `- What the owner wanted: ${sin.ask}`,
    `- Outcome: ${outcome}`,
    `- Practice: ${sin.practice ? 'yes (Overbook Air, a sparring partner)' : 'no'}`,
    `- The computer that held it: ${sin.sprite} (destroyed)`,
    '',
    '## Their last word',
    '',
    lastText.slice(0, 1200),
    '',
    '## Every event',
    '',
    ...lines,
    '',
  ].join('\n');
}
