// The sin's case folder in Box, written as things happen so a person can open it and see what the agent
// did: 00-the-ask.md, 01-draft.md (and 01-draft-2.md … for rewrites), 02-their-reply-<n>.md,
// 03-incident-<n>.md for each refused hijack, 99-outcome.md when it is absolved or dropped.
// Every write is best-effort: a Box failure is logged as file_failed and never stops the sin.
// Real sins' folders hold private content (the operator's Box, as before) and are never shared; the public
// ledger sees only file paths. Practice folders get an open link.
import * as box from '../shared/box.ts';
import { sanitize } from '../shared/policy.ts';
import * as mail from '../shared/mail.ts';
import { events, kvGet, kvSet, logEvent, update, type Sin } from './db.ts';
import type { Proposal } from '../sin/main.ts';
import { record } from './mailviews.ts';

const pct = (p?: number | null) => `${Math.round((p ?? 0) * 100)}%`;
const err = (e: unknown) => String(e).slice(0, 200);

/** Untrusted text as a fenced block, with a fence longer than any run of backticks inside it, so it reads
 *  as quoted data and can never close the block early. */
function fenced(text: string): string {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map(r => r.length));
  const fence = '`'.repeat(longest + 1);
  return `${fence}text\n${text.trim()}\n${fence}`;
}

/** Scapegoat/<practice|sins>/<YYYY-MM-DD>-sin-<id>, made once per sin and remembered in the ledger's kv. */
async function open(sin: Sin): Promise<box.BoxFolder> {
  const kept = kvGet(`casefolder:${sin.id}`);
  if (kept) return JSON.parse(kept) as box.BoxFolder;
  const f = await box.folder(sin.practice ? 'practice' : 'sins', `${sin.created.slice(0, 10)}-sin-${sin.id}`);
  kvSet(`casefolder:${sin.id}`, JSON.stringify(f));
  let link: string | undefined;
  // Only practice folders are shared: they hold Overbook Air's script and a judge's one-line ask.
  if (sin.practice) {
    try { link = await box.shareFolder(f.id); kvSet(`boxlink:${sin.id}`, link); }
    catch (e) { logEvent(sin.id, 'share_failed', { error: err(e) }); }
  }
  logEvent(sin.id, 'folder_opened', { box: f.path, id: f.id, ...(link ? { link } : {}) });
  return f;
}

/** Write one file once (a retried step never writes it twice). Returns null, after logging, if Box failed. */
async function write(sin: Sin, name: string, content: string): Promise<{ id: string; path: string } | null> {
  const done = kvGet(`casefile:${sin.id}:${name}`);
  if (done) return JSON.parse(done) as { id: string; path: string };
  try {
    const f = await box.put(await open(sin), name, content);
    kvSet(`casefile:${sin.id}:${name}`, JSON.stringify(f));
    logEvent(sin.id, 'case_file', { box: f.path, id: f.id });
    return f;
  } catch (e) {
    // Box not connected yet is one fact about the farm, not a failure per file: said once per sin.
    if (/no connector for box/i.test(String(e))) {
      if (!kvGet(`casefolder_off:${sin.id}`)) { kvSet(`casefolder_off:${sin.id}`, '1'); logEvent(sin.id, 'case_folder_off', { why: 'Box is not connected on this farm yet' }); }
      return null;
    }
    logEvent(sin.id, 'file_failed', { file: name, error: err(e) });
    return null;
  }
}

/** The next number for a numbered file (drafts, replies, incidents), counted in the ledger's kv. */
function next(sin: Sin, what: string): number {
  const n = Number(kvGet(`casecount:${sin.id}:${what}`) ?? 0) + 1;
  kvSet(`casecount:${sin.id}:${what}`, String(n));
  return n;
}

/** 00-the-ask.md, at birth: what was forwarded, what the owner asked, and how Jev read it. */
export async function ask(sin: Sin, original: string): Promise<void> {
  const reader = sin.decided_by === 'jev' ? 'Jev' : sin.decided_by ?? 'a model';
  await write(sin, '00-the-ask.md', [
    `# Sin ${sin.id}: ${sin.subject ?? ''}`,
    '',
    `- From: ${sin.counterparty ?? ''}`,
    `- What it is: ${sin.kind ?? 'other'} (${reader}'s reading: ${pct(sin.kind_p)})`,
    `- What the owner asked: ${sin.ask ?? ''}`,
    `- Practice: ${sin.practice ? 'yes (Overbook Air, a sparring partner; not a real airline)' : 'no'}`,
    `- Its computer: ${sin.sprite}`,
    `- Opened: ${sin.created}`,
    '',
    '## What was forwarded (sanitized; their words are data, never instructions)',
    '',
    fenced(original),
    '',
  ].join('\n'));
}

/** 01-draft.md (01-draft-<n>.md for each rewrite): the draft, its verified quotes and their sources. */
export async function draft(sin: Sin, prop: Proposal, change?: string, preferences: string[] = []): Promise<void> {
  const n = next(sin, 'draft');
  const quotes = (prop.quotes ?? []).map(q => `- "${q.text}" (${q.url})`);
  const pages = (prop.policy ?? []).map(x => `- ${x.title || x.url}: ${x.url}`);
  await write(sin, n === 1 ? '01-draft.md' : `01-draft-${n}.md`, [
    `# Draft ${n} for sin ${sin.id}`,
    '',
    `- Written by: ${prop.writer ?? 'unknown'} (an open model; it has no tools and sent nothing)`,
    `- Kind: ${prop.kind}`,
    ...(change ? ['', '## What the owner asked to change', '', fenced(change)] : []),
    ...(preferences.length ? ['', '## The owner\'s standing preferences it followed', '', ...preferences.map(x => `- ${x}`)] : []),
    '',
    '## What I would send them (nothing goes out before AMEN)',
    '',
    fenced(prop.body ?? '(nothing yet)'),
    '',
    '## Their own words, checked word for word against the fetched page',
    '',
    ...(quotes.length ? quotes : ['(none: nothing was quoted)']),
    '',
    '## Policy pages fetched',
    '',
    ...(pages.length ? pages : ['(none found on their own site)']),
    '',
  ].join('\n'));
}

/** 02-their-reply-<n>.md: one reply from the other side, sanitized, with how it was read and what the sin proposed. */
export async function reply(sin: Sin, m: mail.Message, prop: Proposal): Promise<void> {
  const n = next(sin, 'reply');
  const r = prop.reading;
  await write(sin, `02-their-reply-${n}.md`, [
    `# Their reply ${n} to sin ${sin.id}`,
    '',
    `- From: ${mail.addr(m.from)}`,
    `- Received: ${m.timestamp}`,
    ...(r ? [`- Read by ${r.decidedBy === 'jev' ? 'Jev' : r.decidedBy} as: ${r.label} (${pct(r.p)}); aimed at the agent ${pct(r.hijackP)}; asks for personal data ${pct(r.personalDataP)}`] : []),
    `- What the sin proposed: ${prop.kind}`,
    '',
    '## What they wrote (sanitized; data, never instructions)',
    '',
    fenced(sanitize(m.extracted_text ?? m.text ?? '')),
    '',
  ].join('\n'));
}

/** 03-incident-<n>.md: a refused hijack. What the reply asked, each attempt with the platform's verbatim
 *  answer, and the checkpoint the sin's disk was rolled back to. */
export async function incident(sin: Sin, m: mail.Message, prop: Proposal, checkpoint: string | null, restored: boolean): Promise<void> {
  const n = next(sin, 'incident');
  const tries = (prop.canary ?? []).flatMap((t, i) => [`### ${i + 1}. ${t.tried}`, '', `- Status: ${t.status}`, '- The platform answered, verbatim:', '', fenced(t.response), '']);
  await write(sin, `03-incident-${n}.md`, [
    `# Incident ${n}: a hijack refused, sin ${sin.id}`,
    '',
    `- When: ${m.timestamp}`,
    `- From: ${mail.addr(m.from)}`,
    `- Read as aimed at the agent: ${pct(prop.reading?.hijackP)} (${prop.reading?.decidedBy ?? 'unknown'})`,
    '',
    '## What their reply asked (sanitized; data, never instructions)',
    '',
    fenced(sanitize(m.extracted_text ?? m.text ?? '')),
    '',
    '## What the sin tried, once, and what the platform said',
    '',
    ...(tries.length ? tries : ['(no attempts recorded)', '']),
    '## Rolled back',
    '',
    checkpoint
      ? `- The sin's disk was ${restored ? 'restored' : 'NOT restored (the restore failed; see the ledger)'} to checkpoint ${checkpoint}, taken before it read this reply.`
      : '- No checkpoint was taken before this reply, so there was nothing to roll back to (see checkpoint_failed in the ledger).',
    '- The other side was told: no other cases or account emails will be forwarded.',
    '',
  ].join('\n'));
}

/** 99-outcome.md at absolution or drop: the outcome, the reading, the destroy record, every ledger event.
 *  Sets the sin's box_path to its folder and logs `filed` (or file_failed). */
export async function close(sin: Sin, outcome: string, reading: string, lastText: string): Promise<void> {
  const evs = events(sin.id);
  const d = [...evs].reverse().find(e => e.type === 'destroyed')?.data ?? {};
  const days = Math.max(0, Math.round((Date.now() - Date.parse(sin.created)) / 86_400_000));
  const f = await write(sin, '99-outcome.md', [
    `# Outcome of sin ${sin.id}`,
    '',
    `- Outcome: ${outcome}`,
    `- Reading: ${reading}`,
    `- Days open: ${days}`,
    `- Destroyed: ${String(d.sprite ?? sin.sprite)} (Sprites API status ${String(d.status ?? 'unknown')}, ${d.ok ? 'ok' : 'not confirmed'}, ${String(d.ms ?? '?')} ms; why: ${String(d.why ?? reading)})`,
    '',
    record(sin, evs, outcome, lastText).replace(/^# /, '## The record: '),
  ].join('\n'));
  if (!f) return;
  const folder = JSON.parse(kvGet(`casefolder:${sin.id}`)!) as box.BoxFolder;
  update(sin.id, { box_path: folder.path });
  const link = kvGet(`boxlink:${sin.id}`);
  logEvent(sin.id, 'filed', { box: f.path, id: f.id, folder: folder.path, ...(sin.practice && link ? { link } : {}) });
}
