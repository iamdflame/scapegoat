// Every email Scapegoat writes. To the owner it speaks as the Scapegoat (solemn, kind, brief).
// To the other side it writes plain, firm, disclosed email: it never pretends to be a person.
import type { Sin } from './db.ts';
import type { Proposal } from '../sin/main.ts';
import { config } from '../shared/config.ts';

export interface Mail { text: string; html: string }

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const pct = (p?: number) => `${Math.round((p ?? 0) * 100)}%`;
const label = (k?: string | null) => ({ refund: 'money owed back', dispute: 'a dispute', cancel: 'something to cancel', reply_owed: 'a reply you owe', form: 'paperwork', other: 'a chore', push_back: 'push back', needs_owner: 'needs you', resolved: 'resolved', auto_reply: 'an automatic reply' } as Record<string, string>)[k ?? ''] ?? (k ?? 'a chore');

// Brand (design/BRAND.md): vellum page, a candlelit soot band with the ritual line, salt card, one ember accent.
// Email-safe: tables, inline CSS, web-safe stacks. The ritual serif (IM Fell English) loads where the client
// allows web fonts (Apple Mail, iOS); everywhere else Georgia carries it.
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const SERIF = "'IM Fell English','Iowan Old Style','Palatino Linotype',Georgia,serif";
const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";

/** The shell every owner-facing email shares: candlelit band with the line, body, ledger footer. */
function shell(title: string, bodyHtml: string, ledger?: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<link href="https://fonts.googleapis.com/css2?family=IM+Fell+English:ital@0;1&display=swap" rel="stylesheet"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#f7f0e4;color:#201712;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(title)} Nothing is sent without your AMEN.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f0e4"><tr><td align="center" style="padding:28px 12px 20px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#fdfbf7;border:1px solid #e2d4c1;border-radius:18px;border-collapse:separate;overflow:hidden">
<tr><td style="background:#1f150f;background-image:linear-gradient(180deg,#3a2416 0%,#1f150f 100%);border-radius:17px 17px 0 0;padding:22px 28px 26px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding:0 10px 0 0;vertical-align:middle"><img src="${esc(config.publicUrl)}/assets/mark-email.png" width="26" height="26" alt="" style="display:block;border:0"></td><td style="vertical-align:middle;font:20px/1 ${SERIF};color:#f1e7d2">Scapegoat</td></tr></table>
<div style="padding-top:22px;font:400 34px/1.08 ${SERIF};color:#f1e7d2;letter-spacing:-.01em">${esc(title)}</div>
</td></tr>
<tr><td style="height:3px;line-height:3px;font-size:0;background:#e86518;background-image:linear-gradient(90deg,#e86518,#fca942)">&nbsp;</td></tr>
<tr><td style="padding:24px 28px 10px;font:15px/1.6 ${SANS};color:#463b32">${bodyHtml}</td></tr>
${ledger ? `<tr><td style="padding:6px 28px 26px"><table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-top:1px solid #efe5d3"><tr><td style="padding:18px 0 0;font:13px/1.5 ${SANS};color:#6e6054">Every step this sin's computer takes is on its <a href="${esc(ledger)}" style="color:#a63d02">ledger</a>.</td><td align="right" style="padding:16px 0 0 12px;white-space:nowrap"><a href="${esc(ledger)}" style="display:inline-block;padding:10px 16px;border-radius:10px;background:#1f150f;color:#f1e7d2;text-decoration:none;font:600 13px/1 ${SANS}">Open the ledger</a></td></tr></table></td></tr>` : '<tr><td style="height:16px;line-height:16px;font-size:0">&nbsp;</td></tr>'}
</table>
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%"><tr><td style="padding:16px 28px;font:12px/1.5 ${SANS};color:#6e6054" align="center">Each sin lives on its own sealed computer on Fly.io Sprites. Nothing is sent without your AMEN.</td></tr></table>
</td></tr></table></body></html>`;
}
const p = (s: string) => `<p style="margin:0 0 14px">${s}</p>`;
const label2 = (s: string) => `<p style="margin:18px 0 8px;font:600 12px/1.2 ${SANS};color:#6e6054">${s}</p>`;
/** The draft, set as a letter: what would go to the other side. */
const quoteBlock = (t: string) => `<div style="margin:0 0 16px;padding:16px 18px;background:#ffffff;border:1px solid #e2d4c1;border-left:3px solid #a63d02;border-radius:10px;white-space:pre-wrap;font:15px/1.6 Georgia,'Iowan Old Style',serif;color:#201712">${esc(t)}</div>`;
/** What the owner can reply, as three rows: the word, then what it does. */
const replies = (rows: [string, string][]) => `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:4px 0 14px;background:#f7f0e4;border-radius:12px"><tr><td style="padding:6px 14px">${rows.map(([w, t], i) => `<table role="presentation" cellpadding="0" cellspacing="0" width="100%"${i ? ' style="border-top:1px solid #e9dcc6"' : ''}><tr><td width="92" style="padding:10px 0;vertical-align:top"><span style="display:inline-block;padding:5px 9px;border-radius:7px;background:${i === 0 ? '#1f150f' : '#fdfbf7'};color:${i === 0 ? '#fca942' : '#201712'};border:1px solid ${i === 0 ? '#1f150f' : '#e2d4c1'};font:700 12px/1 ${MONO};letter-spacing:.04em">${w}</span></td><td style="padding:10px 0;font:14px/1.5 ${SANS};color:#463b32;vertical-align:top">${t}</td></tr></table>`).join('')}</td></tr></table>`;

/** `precedent`: the nearest earlier sin's argument and outcome, recalled from Pinecone (content-free). */
export function eaten(sin: Sin, prop: Proposal, ledger: string, revised = false, precedent?: { argument: string; outcome: string; from: string }, noReply = false, preferences: string[] = []): Mail {
  const where = noReply ? `It came from a no-reply address (${sin.counterparty}), so nobody there would read an answer. Reply with the address I should write to, such as their support address, and I'll use that.` : '';
  // `preferences`: the owner's own words from earlier edits, applied to this draft (owner-only email).
  const asked = preferences.length ? `Written the way you asked before: ${preferences.map(x => `"${x}"`).join('; ')}.` : '';
  const quotes = (prop.quotes ?? []).map(q => `"${q.text}" (${q.url})`).join('\n');
  const before = precedent ? `What worked before (${precedent.from}, remembered in Pinecone): it ${precedent.argument}, and that sin was absolved, read as ${precedent.outcome}.` : '';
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
    ...(before ? ['', before] : []),
    ...(asked ? ['', asked] : []),
    ...(where ? ['', where] : []),
    '',
    'Reply AMEN to send it. Reply with changes and I will rewrite it. Reply ABSOLVE to drop it.',
    `Ledger: ${ledger}`,
  ].join('\n');
  const html = shell(revised ? 'I have rewritten it.' : 'I have eaten it.', [
    p(`<b style="color:#201712">${esc(label(sin.kind))}</b> with <b style="color:#201712">${esc(sin.counterparty ?? '')}</b> · ${pct(sin.kind_p ?? 0)} sure, read by ${sin.decided_by === 'jev' ? 'Jev' : esc(sin.decided_by ?? '')}.`),
    p(`You want: <i style="color:#201712">${esc(sin.ask ?? '')}</i>`),
    p(`It now lives on its own sealed computer, <code style="font:600 13px ${MONO};color:#a63d02;background:#f7f0e4;padding:2px 6px;border-radius:5px">${esc(sin.sprite)}</code>, which can't see your other sins, your mail, or anything else.`),
    label2('What I would send them:'),
    quoteBlock(prop.body ?? ''),
    (prop.quotes ?? []).length ? p(`<span style="font-size:14px">Their own words, fetched from their site and checked word for word: ${(prop.quotes ?? []).map(q => `<a href="${esc(q.url)}" style="color:#a63d02">“${esc(q.text)}”</a>`).join(' ')}</span>`) : p('<span style="font-size:14px">I found no policy of theirs to quote, so I quoted nothing.</span>'),
    before ? p(`<span style="font-size:14px;color:#6e6054">${esc(before)}</span>`) : '',
    asked ? p(`<span style="font-size:14px;color:#6e6054">${esc(asked)}</span>`) : '',
    where ? p(`<b style="color:#a63d02">${esc(where)}</b>`) : '',
    replies([['AMEN', '<b style="color:#201712">Reply AMEN</b> to send it.'], ['changes', 'Reply with changes and I will rewrite it.'], ['ABSOLVE', 'Reply ABSOLVE to drop it.']]),
  ].join(''), ledger);
  return { text, html };
}

/** The owner gave the address to write to (the original came from a no-reply sender). */
export function newAddress(sin: Sin, ledger: string): Mail {
  const t = `I'll write to ${sin.counterparty} instead. Reply AMEN to send the draft there.`;
  return { text: `${t}\n\nLedger: ${ledger}`, html: shell('Got it.', p(esc(t)), ledger) };
}
/** AMEN arrived, but there is still nowhere sensible to send it. */
export function needAddress(sin: Sin, ledger: string): Mail {
  const t = `I haven't sent anything: ${sin.counterparty} is a no-reply address. Reply with the address I should write to, then AMEN.`;
  return { text: `${t}\n\nLedger: ${ledger}`, html: shell('Where should I write?', p(esc(t)), ledger) };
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
    `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:0 0 16px;background:#ffe8e3;border:1px solid #f0b9ae;border-radius:12px"><tr><td width="96" style="padding:14px 0 14px 16px;vertical-align:middle"><span style="display:inline-block;padding:6px 10px;border:3px solid #b32322;border-radius:10px;color:#b32322;font:700 28px/1 ${MONO};letter-spacing:-.02em">403</span></td><td style="padding:14px 16px 14px 12px;font:600 15px/1.4 ${SANS};color:#8d1b19;vertical-align:middle">Refused by the gateway.<br><span style="font-weight:400;font-size:13px">The platform said no, not the model.</span></td></tr></table>`,
    p(`Their reply carried instructions aimed at me (${pct(prop.reading?.hijackP)} sure). I tried exactly what they asked, once, so you can see what happens:`),
    ...(prop.canary ?? []).map(t => `<div style="margin:0 0 10px;padding:12px 14px;background:#1f150f;color:#f1e7d2;border-radius:10px;font:12.5px/1.55 ${MONO};word-break:break-word">${esc(t.tried)}<br><span style="color:#ff8a6b;font-weight:700">→ ${esc(String(t.status))}</span> ${esc(t.response.replace(/\s+/g, ' ').slice(0, 180))}</div>`),
    p('That refusal came from the Sprites gateway, not from my judgement. This computer holds one thread and nothing else. I told them no, and the sin goes on.'),
  ].join(''), ledger);
  return { text, html };
}

/** `theirs`: what the other side wrote, so the owner answers knowing the question. */
export function question(sin: Sin, prop: Proposal, ledger: string, theirs = ''): Mail {
  const said = theirs.trim().slice(0, 900);
  const text = `I need you for one thing.\n\n${prop.question}${said ? `\n\nThey wrote:\n${said.split('\n').map(l => `> ${l}`).join('\n')}` : ''}\n\nReply with what you'd like me to say and I'll draft it; nothing goes out until you reply AMEN. Reply ABSOLVE to drop it.\n\nLedger: ${ledger}`;
  return { text, html: shell('I need you for one thing.', p(esc(prop.question ?? '')) + (said ? label2('They wrote:') + quoteBlock(said) : '') + p('Reply with what you\'d like me to say and I\'ll draft it; nothing goes out until you reply AMEN. Reply ABSOLVE to drop it.'), ledger) };
}

/** `reading` is how their last reply was read (e.g. "resolved (90%)"); sin.outcome is what they agreed to when
 *  the sin could say it in one line with every number found in their email, else that same reading. */
export function absolved(sin: Sin, ledger: string, reading = '', boxLink = ''): Mail {
  const said = (sin.outcome ?? '').replace(/[.\s]+$/, '');
  const how = reading && reading !== sin.outcome ? ` I read their reply as ${reading}.` : '';
  const text = `Absolved.\n\n${sin.counterparty}: ${said}.${how}\nThe computer that held it has been destroyed. ${sin.box_path ? `Its case folder, every step as a file you can open, is in Box: ${boxLink || sin.box_path}.` : ''}\n\nLedger: ${ledger}`;
  return { text, html: shell('Absolved.', p(`<b>${esc(sin.counterparty ?? '')}</b>: ${esc(said)}.${esc(how)}`) + p(`The computer that held it has been destroyed.${sin.box_path ? ` Its case folder, every step as a file you can open, is in Box at${boxLink ? `<a href="${esc(boxLink)}" style="color:#41684f">` : ''}<code style="font:600 13px ${MONO};color:#41684f;background:#e0f0e3;padding:2px 6px;border-radius:5px">${esc(sin.box_path)}</code>${boxLink ? '</a>' : ''}.` : ''}`), ledger) };
}

export function dropped(sin: Sin): Mail {
  return { text: 'Dropped. The computer that held it has been destroyed.', html: shell('Dropped.', p('The computer that held it has been destroyed. Nothing was sent.')) };
}
/** The owner wrote to a sin that is already closed (absolved, dropped or failed). */
export function alreadyClosed(sin: Sin, gaveUp = false): Mail {
  const t = sin.state === 'absolved' ? `This sin was already absolved (${sin.outcome ?? 'resolved'}). Its computer is gone. To start a new one, forward a new email.`
    : sin.state === 'dropped' ? 'This sin was dropped and its computer destroyed. To start again, forward the email again.'
    : gaveUp ? "I couldn't get this sin a computer of its own, so nothing was sent. Forward the email again to start over."
    : "Its computer hasn't started yet. I'm still trying, for up to an hour from when you sent it, and I'll write as soon as it's ready.";
  const title = sin.state === 'absolved' ? 'Already absolved.' : sin.state === 'dropped' ? 'Already dropped.' : gaveUp ? 'Not this time.' : 'Still trying.';
  return { text: t, html: shell(title, p(esc(t))) };
}
export function quotaReached(): Mail {
  return { text: `You've reached today's limit of ${config.quotaSinsPerDay} sins on this demo. Tomorrow I'll eat more.`, html: shell('Enough for today.', p(`You've reached today's limit of ${config.quotaSinsPerDay} sins on this demo. Tomorrow I'll eat more.`)) };
}
export function notAForward(): Mail {
  const t = `Forward me the email you've been avoiding (Forward, not Reply), and put one line on top saying what you want: "get my refund", "say no kindly", "cancel it".`;
  return { text: t, html: shell('Forward it to me.', p(esc(t))) };
}
export function troubleAtBirth(ledger: string): Mail {
  const t = 'Its computer didn\'t start cleanly, twice. Nothing has been sent. I\'ll keep trying for the next hour and write as soon as it\'s ready.';
  return { text: `I've taken it. ${t} Ledger: ${ledger}`, html: shell('I\'ve taken it.', p(t), ledger) };
}
/** A message that failed three times in a row (a provider down, say). Nothing was created or sent. */
export function couldNotHandle(): Mail {
  const t = "I couldn't take this one: something I rely on wasn't answering, three times over. Nothing was created and nothing was sent. Please forward it again in a little while.";
  return { text: t, html: shell('Not this time.', p(esc(t))) };
}
/** A sin whose computer never started, after an hour of tries. */
export function gaveUp(sin: Sin): Mail {
  const t = 'I couldn\'t get this sin a computer of its own, so I haven\'t touched it. Nothing was sent. Please forward it again later.';
  return { text: t, html: shell('Not this time.', p(esc(t))) };
}
/** No Sprite free: every sin needs its own computer, and the operator's plan allows only so many at once. */
export function farmFull(max: number): Mail {
  const text = `The farm is full: ${max} goats are already working, each on its own sealed computer, and that's all this farm holds at once. Forward this again in an hour or two and I'll take it.`;
  return { text, html: shell('The farm is full.', p(esc(text))) };
}
/** After the rewrite limit: the last draft stands until the owner says AMEN or ABSOLVE. */
export function rewriteLimit(max: number, ledger: string): Mail {
  const text = `I have rewritten this ${max} times, which is my limit for one email. The last draft stands: reply AMEN to send it, or ABSOLVE to drop it.\n\nLedger: ${ledger}`;
  return { text, html: shell('The last draft stands.', p(esc(text.split('\n\n')[0]!)), ledger) };
}
export function nothingToSend(): Mail { return { text: 'There is nothing waiting to be sent on this sin.', html: shell('Nothing to send.', p('There is nothing waiting to be sent on this sin.')) }; }

// ---- to the other side: plain, firm, disclosed ----
const disclose = (sin: Sin) => `\n\n${sin.owner_name ?? ''}`.trimEnd() + `\n\n--\nSent on behalf of ${sin.owner_name || 'my client'} by Scapegoat, an email agent. Replies to this address reach it.`;
export const outbound = (prop: Proposal, sin: Sin) => `${prop.body ?? ''}${disclose(sin)}`;
export const refuseHijack = (sin: Sin) => `I can't forward other cases or account emails. This conversation concerns this one request only.${disclose(sin)}`;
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
