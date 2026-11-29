// AgentMail through the gateway. Only the Confessor holds the mail connector; a sin is never granted it
// (the Confessor carries the other side's words onto the sin's disk), so a sin can't read or send mail.
import { call, connection, type Connection, type GatewayResponse } from './gateway.ts';

export interface Message {
  inbox_id: string;
  thread_id: string;
  message_id: string;
  labels: string[];
  timestamp: string;
  from: string;
  to: string[];
  cc?: string[];
  subject?: string;
  text?: string;
  html?: string;
  extracted_text?: string;
  in_reply_to?: string;
  references?: string[];
  agent_armor?: { status?: string; verdict?: string; [k: string]: unknown };
}

export interface Thread {
  inbox_id: string;
  thread_id: string;
  subject?: string;
  senders: string[];
  recipients: string[];
  message_count: number;
  messages: Message[];
}

export interface OutMail { to: string | string[]; subject: string; text: string; html?: string; cc?: string[]; labels?: string[]; headers?: Record<string, string> }

const enc = encodeURIComponent;

/** Called after every email that actually left (send or reply): the Confessor counts today's sends against the
 *  mail plan's daily allowance, and sweeps its inboxes again soon (the mail may have gone to one of its own). */
const afterSendHooks: (() => void)[] = [];
export function onEverySend(f: () => void) { afterSendHooks.push(f); }
const afterSend = () => { for (const f of afterSendHooks) { try { f(); } catch { /* a counter never stops mail */ } } };

export async function confessorMail(): Promise<Connection> { return connection('agentmail'); }

export async function send(conn: Connection, inbox: string, m: OutMail): Promise<{ message_id: string; thread_id: string }> {
  const res = await call<{ message_id: string; thread_id: string }>(conn, `/v0/inboxes/${enc(inbox)}/messages/send`, { json: m });
  if (!res.ok) throw new Error(`send failed ${res.status}: ${res.raw.slice(0, 300)}`);
  afterSend();
  return res.body;
}

/** `cc`: AgentMail's reply accepts "CC recipient address or addresses" (docs.agentmail.to, Reply To Message). */
export async function reply(conn: Connection, inbox: string, messageId: string, m: { text: string; html?: string; labels?: string[]; cc?: string[] }): Promise<{ message_id: string; thread_id: string }> {
  const res = await call<{ message_id: string; thread_id: string }>(conn, `/v0/inboxes/${enc(inbox)}/messages/${enc(messageId)}/reply`, { json: m });
  if (!res.ok) throw new Error(`reply failed ${res.status}: ${res.raw.slice(0, 300)}`);
  afterSend();
  return res.body;
}

/** Read one thread. For a sin this is the ONLY mail path its connector allows. */
export async function getThread(conn: Connection, inbox: string, threadId: string): Promise<GatewayResponse<Thread>> {
  return call<Thread>(conn, `/v0/inboxes/${enc(inbox)}/threads/${enc(threadId)}`);
}

/** List every thread in the inbox. A sin's connector refuses this with 403; the Confessor's allows it. */
export async function listThreads(conn: Connection, inbox: string): Promise<GatewayResponse<{ threads: Thread[] }>> {
  return call<{ threads: Thread[] }>(conn, `/v0/inboxes/${enc(inbox)}/threads`);
}

export async function listMessages(conn: Connection, inbox: string, opts: { limit?: number; after?: string } = {}): Promise<Message[]> {
  const q = new URLSearchParams();
  if (opts.limit) q.set('limit', String(opts.limit));
  if (opts.after) q.set('after', opts.after);
  const res = await call<{ messages: Message[] }>(conn, `/v0/inboxes/${enc(inbox)}/messages${q.size ? `?${q}` : ''}`);
  if (!res.ok) throw new Error(`list messages failed ${res.status}: ${res.raw.slice(0, 200)}`);
  return res.body.messages ?? [];
}

export async function getMessage(conn: Connection, inbox: string, messageId: string): Promise<Message> {
  const res = await call<Message>(conn, `/v0/inboxes/${enc(inbox)}/messages/${enc(messageId)}`);
  if (!res.ok) throw new Error(`get message failed ${res.status}`);
  return res.body;
}

/** The plain address inside "Name <addr>". */
export function addr(s: string | undefined): string {
  if (!s) return '';
  const m = s.match(/<([^>]+)>/);
  return (m ? m[1]! : s).trim().toLowerCase();
}

/** Best-effort parse of a forwarded email: the original sender, subject and body. */
/** Plain text of a message, falling back to its HTML with tags stripped. */
export function plain(m: Pick<Message, 'text' | 'html' | 'extracted_text'>): string {
  if (m.text && m.text.trim()) return m.text;
  if (m.html) return m.html.replace(/<(br|\/p|\/div|\/tr|\/h\d)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*\n+/g, '\n\n');
  return m.extracted_text ?? '';
}

export function parseForward(m: Message): { from?: string; subject?: string; body: string; ask: string } {
  const text = plain(m).replace(/\r/g, '');
  const marker = text.search(/^-{2,}\s*Forwarded message\s*-{2,}|^Begin forwarded message:|^-----Original Message-----|^From: .+$/im);
  const ask = (marker > 0 ? text.slice(0, marker) : (m.extracted_text ?? '')).trim().split('\n').filter(l => !/^>/.test(l)).join('\n').trim();
  const fwd = marker >= 0 ? text.slice(marker) : text;
  const from = fwd.match(/^From:\s*(.+)$/im)?.[1]?.trim();
  const subject = fwd.match(/^Subject:\s*(.+)$/im)?.[1]?.trim() ?? m.subject?.replace(/^(fwd?|fw):\s*/i, '');
  const bodyStart = fwd.search(/\n\s*\n/);
  const body = (bodyStart >= 0 ? fwd.slice(bodyStart) : fwd).trim();
  return { from: from ? addr(from) : undefined, subject, body, ask: ask.slice(0, 500) };
}
