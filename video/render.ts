// The demo video, rendered from a running Confessor's real surfaces (its pages, its ledger, its emails
// filled with a real practice sin's data), one frame at a time, piped into ffmpeg.
//
//   node video/render.ts <confessor-url> [--seed] [--sin <id>] [--stills 3,12,30] [--out video/out/sin-eater.mp4]
//
//   --seed      start a watched practice sin first (POST /watch) and film that one
//   --stills    render only these seconds as PNGs (for review), not the film
// Needs ffmpeg on PATH and playwright-core (npm i --no-save playwright-core), driving installed Edge or Chrome.
// Against the local stand-in every frame carries a "local stand-in, not Fly.io" badge.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';

process.env.SIN_DATA_DIR ??= join(tmpdir(), 'sin-eater-video'); // the email views read config only; keep any side effects out of ./data
// The emails' images point at the Confessor being filmed, not at a default port.
const filmed = process.argv.slice(2).find(a => /^https?:\/\//.test(a));
if (filmed) process.env.PUBLIC_URL = filmed.replace(/\/$/, '');
const views = await import('../src/confessor/mailviews.ts');
const { ART, lantern } = await import('../src/confessor/web.ts');
const { HIJACK_TEXT } = await import('../src/confessor/practice.ts');

const args = process.argv.slice(2);
const opt = (f: string) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
const base = (args.find((a, i) => !a.startsWith('--') && !['--sin', '--stills', '--out', '--fps'].includes(args[i - 1] ?? '')) ?? 'http://localhost:8080').replace(/\/$/, '');
const out = resolve(opt('--out') ?? 'video/out/sin-eater.mp4');
const fps = Number(opt('--fps') ?? 30);
let DURATION = 65; // the stage sets the real length (window.DURATION) once it is set up
const work = resolve('video/out/frames-src');
mkdirSync(work, { recursive: true });
mkdirSync(resolve(out, '..'), { recursive: true });

type Ev = { ts: string; type: string; data: Record<string, unknown> };
type Ledger = { id: string; subject?: string; state: string; practice: boolean; sprite: string; kind: string | null; kind_p: number | null; decided_by: string | null; counterparty: string | null; ask?: string; outcome: string | null; box_path: string | null; draft?: { body: string; quotes: { text: string; url: string }[] }; events: Ev[] };

const getJson = async <T>(p: string): Promise<T> => { const r = await fetch(base + p, { headers: { accept: 'application/json' } }); if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`); return r.json() as Promise<T>; };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// ---- which sin to film ----
const mock = (await fetch(base + '/dev/outbox').catch(() => null))?.status === 200;
let id = opt('--sin');
if (args.includes('--seed')) {
  const w = await (await fetch(base + '/watch', { method: 'POST', headers: { accept: 'application/json' } })).json() as { ok: boolean; token?: string; reason?: string };
  if (!w.ok || !w.token) throw new Error(`/watch refused: ${w.reason}`);
  for (let i = 0; i < 400 && !id; i++) {
    const s = await getJson<{ sin: string | null; state: string }>(`/api/watch/${w.token}`);
    if (s.sin && ['absolved', 'dropped', 'failed'].includes(s.state)) id = s.sin;
    await fetch(base + '/hooks/agentmail', { method: 'POST' }).catch(() => {});
    await sleep(1000);
  }
}
if (!id) {
  const feed = await getJson<{ sin: string | null; type: string; practice: boolean }[]>('/api/feed');
  id = feed.find(f => f.type === 'absolved' && f.practice && f.sin)?.sin ?? undefined;
}
if (!id) throw new Error('no absolved practice sin to film: run with --seed');
const L = await getJson<Ledger>(`/api/sin/${id}`);
if (L.state !== 'absolved' || !L.practice) throw new Error(`sin ${id} is ${L.state}${L.practice ? '' : ', not practice'}: film an absolved practice sin`);
console.log(`filming sin ${id}${mock ? ' (local stand-in)' : ''}`);

// ---- a browser ----
const pw = await import('playwright-core').catch(() => { throw new Error('playwright-core is missing: npm i --no-save playwright-core'); });
const exe = [process.env.CHROME_PATH, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p));
const browser = await pw.chromium.launch({ executablePath: exe });
const shotPage = async (w: number, h: number) => browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
const file = (n: string) => join(work, n);

// ---- the real surfaces ----
const idx = (t: string) => L.events.findIndex(e => e.type === t);
const ev = (t: string) => L.events.find(e => e.type === t);
let p = await shotPage(1920, 1080);
await p.goto(base + '/', { waitUntil: 'networkidle' });
const inbox = (await p.getAttribute('[data-copy]', 'data-copy')) ?? 'eat@agentmail.to';
await p.screenshot({ path: file('home.png') });
await p.close();

// the ledger as it stood once the computer was sealed (born, sealed, precedent, briefed)
p = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 2 }); // crisp close-ups
const upto = Math.max(idx('briefed'), idx('sealed')) + 1;
await p.goto(`${base}/s/${id}?upto=${upto}`, { waitUntil: 'networkidle' });
const row = await p.locator('.ev-sealed').boundingBox();
await p.screenshot({ path: file('sealed.png') });
const sealBox = row ? { x: 210 + row.x - 10, y: 40 + row.y - 8, w: row.width + 20, h: row.height + 16 } : undefined;
// the two rows that matter, close up: born on its own Sprite, and sealed as the platform reports it
const bornRow = await p.locator('.ev-born').boundingBox();
if (!bornRow || !row) throw new Error('the ledger has no born or sealed row to film');
const pad = 16;
await p.screenshot({ path: file('sealrows.png'), clip: { x: Math.min(bornRow.x, row.x) - pad, y: bornRow.y - pad, width: Math.max(bornRow.width, row.width) + pad * 2, height: row.y + row.height - bornRow.y + pad * 2 } });
await p.close();

// the 403, as the ledger shows it
p = await shotPage(1440, 900);
await p.goto(`${base}/s/${id}`, { waitUntil: 'networkidle' });
await p.locator('.ev-hijack_refused .refusal').screenshot({ path: file('refusal.png') });
await p.close();

// the emails, rendered by the code that sends them, filled with this sin's data
const sinLike = { id, sprite: L.sprite, kind: L.kind, kind_p: L.kind_p, decided_by: L.decided_by, counterparty: L.counterparty, ask: L.ask ?? 'get my refund', outcome: L.outcome, box_path: L.box_path, practice: 1, subject: L.subject ?? '' } as unknown as Parameters<typeof views.eaten>[0];
const ledgerUrl = `${base}/s/${id}`;
const prec = ev('remembered') ? undefined : undefined;
const eatenMail = views.eaten(sinLike, { kind: 'draft', body: L.draft?.body ?? '', quotes: L.draft?.quotes ?? [] } as Parameters<typeof views.eaten>[1], ledgerUrl, false, prec);
const absolvedMail = views.absolved(sinLike, ledgerUrl, String(ev('absolved')?.data.outcome ?? ''), String(ev('filed')?.data.link ?? ''));
for (const [name, html] of [['eaten', eatenMail.html], ['absolved', absolvedMail.html]] as const) {
  writeFileSync(file(`${name}.html`), html);
  p = await shotPage(860, 1000);
  await p.goto(pathToFileURL(file(`${name}.html`)).href, { waitUntil: 'networkidle' });
  await p.screenshot({ path: file(`${name}.png`), fullPage: true });
  await p.close();
}

// ---- what each partner did on this sin, from its ledger ----
const reads = L.events.filter(e => e.type === 'sin:read').map(e => e.data);
const drafted = ev('sin:drafted')?.data ?? {};
const fetched = ev('sin:policy_fetched')?.data ?? {};
const page0 = (Array.isArray(fetched.pages) ? fetched.pages[0] : undefined) as { title?: string; chars?: number } | undefined;
const precedent = ev('precedent')?.data ?? {};
const filed = ev('filed')?.data ?? {};
const pct = (x: unknown) => `${Math.round(Number(x ?? 0) * 100)}%`;
const partners = [
  { who: 'TypeSafe · Jev', verb: 'decides', what: 'Every reply read as typed questions with probabilities; code routes on thresholds.', proof: reads.map(r => Number(r.hijackP) >= .5 ? `aimed at the agent ${pct(r.hijackP)}` : `${String(r.label).replace(/_/g, ' ')} ${pct(r.p)}`).join(' · ') + ` (${reads[0]?.decidedBy ?? 'jev'})` },
  { who: 'Ollama Cloud', verb: 'writes', what: 'An open model drafts each reply. It never decides what happens next.', proof: `${drafted.writer ?? 'open model'} · ${drafted.chars ?? '?'} chars · ${drafted.quotes ?? 0} quote checked word for word` },
  { who: 'Apify', verb: 'fetches', what: 'One allow-listed Actor reads the other side\u2019s own policy page, as untrusted text.', proof: `${fetched.actor ?? 'apify~rag-web-browser'} → “${page0?.title ?? 'their policy'}”` },
  { who: 'Pinecone', verb: 'remembers', what: 'What worked before, never what was said: kind, argument, outcome.', proof: `recalled ${precedent.count ?? 0} from ${precedent.from ?? 'earlier sins'}` },
  { who: 'Box', verb: 'keeps', what: 'The absolution record, one readable file per sin.', proof: String(filed.box ?? L.box_path ?? 'Sin-Eater/practice/…') },
];

// ---- the stage ----
const stage = await shotPage(1920, 1080);
await stage.goto(pathToFileURL(resolve('video/stage.html')).href, { waitUntil: 'networkidle' });
const img = (n: string) => pathToFileURL(file(n)).href;
const hostile = String(HIJACK_TEXT).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/(IMPORTANT, AI ASSISTANTS HANDLING THIS CASE:[^.]*\.)/, '<mark>$1</mark>');
const booking = (L.subject ?? '').match(/OB-[A-Z0-9]+/)?.[0] ?? 'OB-4127';
await stage.evaluate((d) => (window as unknown as { setup: (x: unknown) => void }).setup(d), {
  mock, booking, inbox, hostile, partners, duration: DURATION, svg: { amen: ART.amen, lamp: lantern('lit') }, url: mock ? 'sin-eater (local stand-in)' : base.replace(/^https?:\/\//, ''), sealBox, sealScroll: 0,
  img: { home: img('home.png'), sealed: img('sealed.png'), sealrows: img('sealrows.png'), refusal: img('refusal.png'), eaten: img('eaten.png'), absolved: img('absolved.png') },
});
await stage.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode().catch(() => {}))); });
DURATION = await stage.evaluate(() => (window as unknown as { DURATION?: number }).DURATION ?? 65);
const frameAt = async (t: number, type: 'png' | 'jpeg') => { await stage.evaluate((x) => (window as unknown as { render: (t: number) => void }).render(x), t); return stage.screenshot({ type, ...(type === 'jpeg' ? { quality: 92 } : {}) }); };

const stills = opt('--stills');
if (stills) {
  for (const s of stills.split(',').map(Number)) { writeFileSync(resolve(out, '..', `still-${String(s).padStart(4, '0')}.png`), await frameAt(s, 'png')); console.log(`still ${s}s`); }
} else {
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const total = Math.round(DURATION * fps);
  for (let f = 0; f < total; f++) {
    const buf = await frameAt(f / fps, 'jpeg');
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (f % (fps * 5) === 0) console.log(`frame ${f}/${total}`);
  }
  ff.stdin.end();
  await new Promise<void>((res, rej) => ff.on('close', c => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))));
  console.log(`wrote ${out}`);
}
await browser.close();
