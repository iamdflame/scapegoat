// Runs one watched practice arc on the local stand-in and writes everything a designer needs to show it truthfully:
// every ledger event with its values, every email each party received, and the case folder's files.
//   node scripts/arcdata.ts [out.json] [--hijack "<visitor text>"]
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SIN_MOCK = '1';
process.env.SIN_DATA_DIR = mkdtempSync(join(tmpdir(), 'sin-eater-arc-'));
process.env.PUBLIC_URL ??= 'http://localhost:8080';

const out = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'arc.json';
const hi = process.argv.indexOf('--hijack');
const hijack = hi > 0 ? process.argv[hi + 1] : undefined;

const { processInbox } = await import('../src/confessor/confessor.ts');
const { events } = await import('../src/confessor/db.ts');
const { app } = await import('../src/confessor/server.ts');
const { mockOutbox, mockBox } = await import('../src/shared/mock.ts');

const res = await app.request('/watch', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(hijack ? { hijack } : {}) });
const { token } = await res.json() as { token: string };
for (let i = 0; i < 20; i++) await processInbox();
const watch = await (await app.request(`/api/watch/${token}`)).json() as { sin: string };
const id = watch.sin;
const api = await (await app.request(`/api/sin/${id}`)).json();
const data = {
  note: 'One watched practice arc on the local stand-in (same policy table and refusal wording as Fly.io). Real values; timestamps are from this run.',
  sin: api,
  events: events(id).map(e => ({ ts: e.ts, type: e.type, data: e.data })),
  // Every message in every inbox the stand-in holds (the Confessor's, the witness's, Overbook Air's), in time order.
  emails: Object.values((JSON.parse(readFileSync(join(process.env.SIN_DATA_DIR!, 'mock', 'state.json'), 'utf8')) as { inboxes: Record<string, { threads: Record<string, { messages: { inbox_id: string; from: string; to: string[]; cc?: string[]; subject: string; text: string; html?: string; timestamp: string }[] }> }> }).inboxes)
    .flatMap(b => Object.values(b.threads).flatMap(t => t.messages))
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
    .filter((m, i, all) => all.findIndex(x => x.timestamp === m.timestamp && x.subject === m.subject && x.from === m.from) === i)
    .map(m => ({ at: m.timestamp, from: m.from, to: m.to, cc: m.cc, subject: m.subject, text: m.text, html: m.html })),
  outside: mockOutbox(),
  caseFolder: mockBox().files.map(f => ({ path: f.path, content: f.content })),
};
writeFileSync(out, JSON.stringify(data, null, 1));
console.log(`${out}: sin ${id}, ${data.events.length} events, ${data.emails.length} emails, ${data.caseFolder.length} case files`);
process.exit(0);
