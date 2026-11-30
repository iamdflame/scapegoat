// The Confessor's front door: its Sprite URL (a request wakes it), the AgentMail doorbell, the bell,
// the first screen, every sin's ledger, and the practice company's policy page.
import { Hono, type Context } from 'hono';
import { serve } from '@hono/node-server';
import { existsSync, readFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { config } from '../shared/config.ts';
import { processInbox, sweepSoon, bell, slotFree } from './confessor.ts';
import * as awake from './awake.ts';
import { db, getSin, events, recentEvents, recentSins, sinBySubject, stats, kvGet, logEvent, serves, latestWin, lifeOf, lastRefusal, countSend, sendsToday } from './db.ts';
import { sendPracticeSin, startWatch, watchBooking, watchIsCustom, cleanHijack, clientAddress, POLICY_HTML_TEXT, MAIL_KEPT } from './practice.ts';
import * as mail from '../shared/mail.ts';
import * as sprites from '../shared/sprites.ts';
import * as pages from './web.ts';

const app = new Hono();
const started = Date.now();
mail.onEverySend(countSend); // today's sends, against the mail plan's daily allowance
// Live only: the mail may have gone to one of our own inboxes, and AgentMail's doorbell can come late or during a
// sweep, so read them again shortly. The stand-in delivers synchronously (a sweep already sees it) and its tests
// drive every sweep themselves.
if (!config.mock) mail.onEverySend(() => sweepSoon());

// The page names a partner only while its connector exists in the org (read from the Sprites API, every 5 minutes).
async function refreshLive() {
  try {
    const r = await sprites.connectorPolicies();
    if (r.connections) pages.setLive({ jev: r.connections.some(c => /typesafe/i.test(c.provider)), box: r.connections.some(c => /^box$/i.test(c.provider)) });
  } catch { /* keep the last reading */ }
}
void refreshLive();
setInterval(() => void refreshLive(), 5 * 60_000).unref();

// Every page is revalidated on each visit, so a browser never shows a copy from before the last deploy.
app.use('*', async (c, next) => {
  await next();
  if ((c.res.headers.get('content-type') ?? '').startsWith('text/html')) c.res.headers.set('cache-control', 'no-cache');
});

/** What the pages quote from real ledgers: the latest win's life for the fence diagram, the latest refusal verbatim. */
const proof = (win = latestWin()): pages.Proof => ({ life: win ? lifeOf(win.id) : undefined, refusal: lastRefusal(), mailSpent: sendsToday() >= config.practiceSendCeiling, finished: win?.id });
app.get('/', c => { const win = latestWin(); return c.html(pages.home(stats(), recentSins(8), win, proof(win))); });
app.get('/how', c => c.html(pages.how(proof())));
app.get('/film', c => c.html(pages.film()));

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
  const live = c.req.query('live') === '1';
  if (live && sin.practice && !['absolved', 'dropped', 'failed'].includes(sin.state)) {
    // A watched practice goat keeps its farm sweeping: the page polls every 2.5 s, and a poll rings the doorbell
    // once the last sweep is ten seconds old (AgentMail's own doorbell can arrive late, or during a sweep).
    const last = kvGet('last_inbox_sweep');
    if (!last || Date.now() - Date.parse(last) > 10_000) void processInbox().catch(e => logEvent(null, 'sweep_error', { error: String(e).slice(0, 200) }));
  }
  return c.html(pages.ledger(sin, evs, open, live, serves(sin.id)));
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
// The doorbell is public (anyone can ring it), so it starts at most one sweep every 2 s; a ring inside that window
// queues one trailing sweep, so the last ring is never lost.
let lastRing = 0;
let trailing: ReturnType<typeof setTimeout> | null = null;
app.post('/hooks/agentmail', async c => {
  const ring = () => { lastRing = Date.now(); void processInbox().catch(e => logEvent(null, 'sweep_error', { error: String(e).slice(0, 200) })); };
  const wait = 2000 - (Date.now() - lastRing);
  if (wait <= 0) ring();
  else if (!trailing) { trailing = setTimeout(() => { trailing = null; ring(); }, wait); trailing.unref?.(); }
  return c.json({ ok: true });
});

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
  if (!r.ok) return refuse(r.reason === MAIL_KEPT && lastFinished() ? `${MAIL_KEPT} Or follow one that finished: ${lastFinished()}` : r.reason ?? 'Not now.', 429);
  void processInbox(); // the witness's mail is already waiting
  driveWatches();
  return wantsHtml ? c.redirect(`/watch/${r.token}`, 303) : c.json(r, 200);
});

/** A watched run is our own scripted arc (the witness and Overbook Air answer within seconds), so the farm drives it
 *  the way the judge script's doorbell does: a sweep every 3 s while a recent practice goat is open, tab open or
 *  not. Measured live on 2026-11-29: about 4 minutes from forward to Absolved. on webhooks alone, 90 s with a
 *  sweep every second. One loop for the farm; it ends when no practice goat is open, or after ten minutes. */
let driving: ReturnType<typeof setInterval> | null = null;
function driveWatches() {
  if (driving || config.mock) return;
  const t0 = Date.now();
  const openPractice = () => (db.prepare("SELECT COUNT(*) AS n FROM sins WHERE practice = 1 AND state IN ('born','drafted','waiting','asked_owner') AND destroyed IS NULL AND created > ?")
    .get(new Date(Date.now() - 15 * 60_000).toISOString()) as { n: number }).n;
  // The Sprite is held running for as long as the loop drives (a watcher's tab may close or stop polling).
  const release = awake.hold('a watched goat');
  driving = setInterval(() => {
    // the first 90 s cover the moments before the witness's forward has become a goat
    if (Date.now() - t0 > 10 * 60_000 || (Date.now() - t0 > 90_000 && !openPractice())) { clearInterval(driving!); driving = null; release(); return; }
    void processInbox().catch(e => logEvent(null, 'sweep_error', { error: String(e).slice(0, 200) }));
  }, 3000);
}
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

/** Health asserts outcomes: the inbox can be read and is read, and the ledger answers. The farm is woken by
 *  AgentMail's doorbell, so with no mail arriving nothing reads the inbox; a health check reads it itself when it
 *  hasn't been read for two minutes (bounded, and serialized with every other sweep), then reports. */
app.get('/health', async c => {
  const age = () => { const sweep = kvGet('last_inbox_sweep'); return sweep ? (Date.now() - Date.parse(sweep)) / 60_000 : Infinity; };
  if (age() > 2) await Promise.race([processInbox().catch(() => undefined), new Promise(r => setTimeout(r, 8000))]);
  const ageMin = age();
  const s = stats();
  // Unhealthy when the last sweep could not read every inbox (README: "reports unhealthy if that read fails"), or
  // when no full sweep has happened for thirty minutes (a fresh start gets two minutes' grace).
  const problem = kvGet('last_sweep_problem') || '';
  const healthy = !problem && (ageMin < 30 || Date.now() - started < 120_000);
  return c.json({ healthy, lastInboxSweepMinutesAgo: Number.isFinite(ageMin) ? Math.round(ageMin) : null, ...(problem ? { problem } : {}), sendsToday: sendsToday(), stats: s, uptimeS: Math.round((Date.now() - started) / 1000) }, healthy ? 200 : 503);
});

// Static assets (brand, fonts, images, video). Byte ranges are served, because Safari plays a <video>
// only from a server that answers them. A versioned link (?v=, which changes on every deploy) is immutable.
const TYPES: Record<string, string> = {
  '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.vtt': 'text/vtt',
};
app.get('/assets/*', c => {
  const rel = c.req.path.replace(/^\/assets\//, '').replace(/\.\./g, '');
  const file = join(process.cwd(), 'web', 'assets', rel);
  if (!existsSync(file)) return c.notFound();
  const body = readFileSync(file);
  const size = body.length;
  const headers: Record<string, string> = {
    'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    // Photographs, loops, fonts and email images get a new file name when they change, so they keep a week.
    'cache-control': c.req.query('v') ? 'public, max-age=31536000, immutable' : /^(media|fonts|email|vendor)\//.test(rel) ? 'public, max-age=604800' : 'public, max-age=3600',
    'accept-ranges': 'bytes',
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec((c.req.header('range') ?? '').trim());
  if (range && (range[1] || range[2])) {
    // bytes=a-b, bytes=a- (to the end) or bytes=-n (the last n bytes).
    let start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    let end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    return new Response(body.subarray(start, end + 1), { status: 206, headers: { ...headers, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': String(end - start + 1) } });
  }
  return new Response(body, { headers: { ...headers, 'content-length': String(size) } });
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
  const show = new Set(['eaten', 'born', 'sealed', 'sent', 'their_reply', 'ran', 'answered_them', 'refused_them', 'hijack_refused', 'destroyed', 'absolved', 'filed']);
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
