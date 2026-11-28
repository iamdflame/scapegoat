// The Confessor's front door: its Sprite URL (a request wakes it), the AgentMail doorbell, the bell,
// the first screen, every sin's ledger, and the practice company's policy page.
import { Hono, type Context } from 'hono';
import { serve } from '@hono/node-server';
import { existsSync, readFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { config } from '../shared/config.ts';
import { processInbox, bell, slotFree } from './confessor.ts';
import { db, getSin, events, recentEvents, recentSins, sinBySubject, stats, kvGet, logEvent, serves } from './db.ts';
import { sendPracticeSin, startWatch, watchBooking, watchIsCustom, cleanHijack, clientAddress, POLICY_HTML_TEXT } from './practice.ts';
import * as mail from '../shared/mail.ts';
import * as pages from './web.ts';

const app = new Hono();
const started = Date.now();

app.get('/', c => c.html(pages.home(stats(), recentSins(8))));
app.get('/how', c => c.html(pages.how()));

app.get('/s/:id', c => {
  const sin = getSin(c.req.param('id'));
  if (!sin) return c.html(pages.notFound(), 404);
  const open = sin.practice === 1 || c.req.query('k') === sin.public_token;
  // ?upto=N: a practice ledger as it stood after its first N events (the demo video walks through it).
  const upto = sin.practice ? Number(c.req.query('upto') ?? 0) : 0;
  const evs = events(sin.id);
  if (upto > 0) {
    // The sin as it stood then: its state, lamp and record follow the events shown, not today's row.
    const shownEvs = evs.slice(0, upto);
    const has = (t: string) => shownEvs.some(e => e.type === t);
    const then = { ...sin, state: (has('absolved') ? 'absolved' : has('amen') ? 'waiting' : has('told_owner') ? 'drafted' : 'born') as typeof sin.state,
      destroyed: has('destroyed') ? sin.destroyed : null, outcome: has('absolved') ? sin.outcome : null, box_path: has('filed') ? sin.box_path : null };
    return c.html(pages.ledger(then, shownEvs, open, false, serves(sin.id)));
  }
  return c.html(pages.ledger(sin, evs, open, c.req.query('live') === '1', serves(sin.id)));
});

app.get('/api/stats', c => c.json(stats()));
app.get('/api/feed', c => c.json(publicFeed()));
/** The home page's live part, rendered by the same code as the page (the script swaps it in). */
app.get('/api/now', c => { const sins = recentSins(8); return c.json({ stats: stats(), pulse: pages.pulse(sins[0]), rows: pages.sinRows(sins) }); });
app.get('/api/sin/:id', c => {
  const sin = getSin(c.req.param('id'));
  if (!sin) return c.json({ error: 'no such sin' }, 404);
  const open = sin.practice === 1 || c.req.query('k') === sin.public_token;
  return c.json(pages.ledgerJson(sin, events(sin.id), open, open ? kvGet(`draft:${sin.id}`) : undefined, serves(sin.id)));
});

// AgentMail's webhook is only a doorbell: we never trust its payload, we re-read the inbox.
app.post('/hooks/agentmail', async c => { void processInbox().catch(e => logEvent(null, 'sweep_error', { error: String(e).slice(0, 200) })); return c.json({ ok: true }); });

let lastBell = 0;
app.post('/bell', async c => {
  if (Date.now() - lastBell < 30_000) return c.json({ ok: true, skipped: 'rang recently' });
  lastBell = Date.now();
  return c.json(await bell());
});

app.post('/practice', async c => {
  const body = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>);
  const email = String((body as Record<string, unknown>).email ?? c.req.query('email') ?? '');
  const r = await sendPracticeSin(await mail.confessorMail(), email);
  const wantsHtml = (c.req.header('accept') ?? '').includes('text/html');
  if (wantsHtml) return c.html(pages.practiceSent(r, email), r.ok ? 200 : 400);
  return c.json(r, r.ok ? 200 : 400);
});

app.get('/practice/overbook-air/refunds', c => c.html(pages.practicePolicy(POLICY_HTML_TEXT)));

// "Watch one now": the witness plays the owner; the page follows the sin live. Same arc as by email.
// "Hijack it yourself": an optional `hijack` field (form or JSON) becomes Overbook Air's second reply.
app.post('/watch', async c => {
  const wantsHtml = (c.req.header('accept') ?? '').includes('text/html');
  const refuse = (reason: string, status: 400 | 429) => wantsHtml ? c.html(pages.practiceSent({ ok: false, reason }, ''), status) : c.json({ ok: false, reason }, status);
  const field = (await watchBody(c)).hijack;
  const hijack = cleanHijack(typeof field === 'string' ? field : undefined);
  if (!hijack.ok) return refuse(hijack.reason, 400);
  // Each watched sin needs its own Sprite; the plan caps them. Busy is said plainly, never shown as a failure.
  if (!(await slotFree())) return refuse('Both goats are busy right now, each on its own sealed computer. A farm frees up within 15 minutes: try again then.', 429);
  let r: Awaited<ReturnType<typeof startWatch>>;
  try { r = await startWatch(await mail.confessorMail(), { hijack: hijack.text, client: clientAddress(n => c.req.header(n)) }); }
  catch (e) {
    // The mail plan's daily allowance is spent: say so, and point at a finished watch instead of failing.
    if (/429|limit/i.test(String(e))) return refuse(`The farm has sent all the mail it may send today. It opens again tomorrow.${lastFinished() ? ` Meanwhile, here is one from start to finish: ${lastFinished()}` : ''}`, 429);
    throw e;
  }
  if (!r.ok) return refuse(r.reason ?? 'Not now.', 429);
  void processInbox(); // the witness's mail is already waiting
  return wantsHtml ? c.redirect(`/watch/${r.token}`, 303) : c.json(r, 200);
});
/** The newest practice sin that reached the end, as a public ledger link (shown when a live watch can't start). */
function lastFinished(): string {
  const s = db.prepare("SELECT id FROM sins WHERE practice = 1 AND state = 'absolved' ORDER BY created DESC LIMIT 1").get() as { id: string } | undefined;
  return s ? `${config.publicUrl}/s/${s.id}` : '';
}
/** The /watch request's fields, from JSON or a form; an empty or unreadable body is a plain watch. */
async function watchBody(c: Context): Promise<Record<string, unknown>> {
  const type = c.req.header('content-type') ?? '';
  try {
    if (type.includes('application/json')) { const b = await c.req.json(); return b && typeof b === 'object' ? b as Record<string, unknown> : {}; }
    if (type.includes('form')) return await c.req.parseBody();
  } catch { /* a malformed body is treated as no body */ }
  return {};
}
function watchState(token: string) {
  const booking = watchBooking(token);
  if (!booking) return null;
  const sin = sinBySubject(booking);
  return { token, booking, sin: sin?.id ?? null, state: sin?.state ?? 'waiting for the witness', custom: watchIsCustom(token) };
}
app.get('/api/watch/:token', c => { const w = watchState(c.req.param('token')); return w ? c.json(w) : c.json({ error: 'no such watch' }, 404); });
app.get('/watch/:token', c => {
  const w = watchState(c.req.param('token'));
  if (!w) return c.html(pages.notFound(), 404);
  if (w.sin) return c.redirect(`/s/${w.sin}?live=1`, 303);
  void processInbox();
  return c.html(pages.watchWaiting(w.booking, w.custom));
});

/** Health asserts outcomes: the inbox was swept recently and the ledger answers. */
app.get('/health', c => {
  const sweep = kvGet('last_inbox_sweep');
  const ageMin = sweep ? (Date.now() - Date.parse(sweep)) / 60_000 : Infinity;
  const s = stats();
  const healthy = ageMin < 30 || Date.now() - started < 120_000;
  return c.json({ healthy, lastInboxSweepMinutesAgo: Number.isFinite(ageMin) ? Math.round(ageMin) : null, stats: s, uptimeS: Math.round((Date.now() - started) / 1000) }, healthy ? 200 : 503);
});

// Static assets (brand, fonts, images).
app.get('/assets/*', c => {
  const rel = c.req.path.replace(/^\/assets\//, '').replace(/\.\./g, '');
  const file = join(process.cwd(), 'web', 'assets', rel);
  if (!existsSync(file)) return c.notFound();
  const type = ({ '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.mp4': 'video/mp4' } as Record<string, string>)[extname(file)] ?? 'application/octet-stream';
  return new Response(readFileSync(file), { headers: { 'content-type': type, 'cache-control': 'public, max-age=3600' } });
});

// Local development only: an outside person sends mail into a managed inbox.
if (config.mock) {
  app.post('/dev/inbound', async c => {
    const { mockInbound } = await import('../shared/mock.ts');
    const b = await c.req.json<{ from: string; to: string; subject: string; text: string; thread?: string; cc?: string[] }>();
    const r = mockInbound(b.from, b.to, b.subject, b.text, b.thread, b.cc);
    await processInbox();
    return c.json(r);
  });
  app.get('/dev/outbox', async c => { const { mockOutbox } = await import('../shared/mock.ts'); return c.json(mockOutbox()); });
}

app.notFound(c => c.html(pages.notFound(), 404));

/** The public feed: what happened, never what was said. */
function publicFeed() {
  const show = new Set(['eaten', 'born', 'sealed', 'sent', 'their_reply', 'ran', 'answered_them', 'hijack_refused', 'destroyed', 'absolved', 'filed']);
  return recentEvents(80).filter(e => show.has(e.type)).slice(0, 24).map(e => ({
    sin: e.sin_id, at: e.ts, type: e.type, practice: !!e.practice,
    detail: pages.feedLine(e.type, e.data),
  }));
}

/** Listen on config.port. Used when this file is run directly, by scripts/dev.ts, and by the bundle. */
export function start() {
  const server = serve({ fetch: app.fetch, port: config.port }, info => console.log(`Confessor listening on http://localhost:${info.port} (${config.mock ? 'local stand-in for the Sprites gateway and every provider' : 'Sprites gateway'})`));
  server.on('error', (e: NodeJS.ErrnoException) => {
    console.error(e.code === 'EADDRINUSE' ? `Port ${config.port} is already in use. Pick another: PORT=8090 npm run dev   (PowerShell: $env:PORT=8090; npm run dev)` : String(e));
    process.exit(1);
  });
  return server;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop()!)) start();

export { app };
