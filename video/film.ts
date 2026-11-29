// The demo film, "Feed it to the goat." (about 1:39, 1920x1080, 30 fps). An HTML stage in the site's own type,
// photographs and loops, with the real email views inside the phone and the real refusal recorded live on
// Fly.io, drawn one frame at a time in Chrome and piped into ffmpeg; then narration (ElevenLabs Eleven v4,
// voice "Frederick Surrey"), sound effects and a music bed (ElevenLabs) are mixed under it.
//   node video/film.ts [--ledger <file> | --sin <id> [--base <url>]] [--stills 4,20,52] [--out video/out/scapegoat-film.mp4]
// Every fact on screen comes from one real goat's ledger: by default goat c01d09, the first practice run to reach
// Absolved. on Fly.io (docs/evidence/live-2026-11-29-c01d09/ledger.json); --sin fetches another from the live
// farm's /api/sin/<id>. Its Sprite's name, booking, policy quotes, the gateway's 403 and DNS answers, the checkpoint
// and its timing, the hours it woke and was destroyed, the outcome, and which partners were connected (a partner
// the goat was not granted is never named). The phones show the site's example emails (web.ts ritualScreens),
// which are that same goat's.
// Inputs: video/out/film/frames/<loop>/ (from design/art/v2/*-loop.mp4), .apex/design/video/{vo,sfx,music}.
import { mkdirSync, writeFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = resolve('.');
const fileUrl = (p: string) => pathToFileURL(resolve(ROOT, p)).href;
process.env.PUBLIC_URL = fileUrl('web').replace(/\/$/, ''); // the emails' images load from disk
process.env.SIN_MOCK = '1';
process.env.SIN_DATA_DIR ??= resolve('tmp/film-data');
const { ritualScreens } = await import('../src/confessor/web.ts');
const mv = await import('../src/confessor/mailviews.ts');
const { HIJACK_TEXT } = await import('../src/confessor/practice.ts');

const args = process.argv.slice(2);
const opt = (f: string) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };

// ---- the goat this film is about, from its own ledger ----
type Ev = { ts: string; type: string; data: Record<string, any> };
type Ledger = { id: string; sprite: string; subject?: string; kind: string; counterparty: string; outcome: string; box_path: string | null; state: string; events: Ev[] };
const LIVE = (opt('--base') ?? 'https://sin-confessor-b6wbw.sprites.app').replace(/\/$/, '');
const L: Ledger = opt('--sin')
  ? await (await fetch(`${LIVE}/api/sin/${opt('--sin')}`, { headers: { accept: 'application/json' } })).json() as Ledger
  : JSON.parse(readFileSync(resolve(opt('--ledger') ?? 'docs/evidence/live-2026-11-29-c01d09/ledger.json'), 'utf8')) as Ledger;
const ev = (t: string) => L.events.find(e => e.type === t);
if (L.state !== 'absolved' || !ev('hijack_refused') || !ev('restored') || !ev('destroyed')) throw new Error(`goat ${L.id} did not finish the arc (state ${L.state}): film one that did`);
const tries = ev('hijack_refused')!.data.canary as { tried: string; status: number | string; response: string }[];
const gate = tries.find(t => t.status === 403)!, dns = tries.find(t => /\(the control\)/.test(t.tried))!;
const restored = ev('restored')!.data, destroyed = ev('destroyed')!;
const woke = L.events.find(e => e.type === 'sin:woke' && /reply arrived/.test(String(e.data.why)));
const longestWait = L.events.filter(e => e.type === 'ran').sort((a, b) => Number(b.data.asleepMs ?? 0) - Number(a.data.asleepMs ?? 0))[0];
const asleepS = Math.round(Number(longestWait?.data.asleepMs ?? 0) / 1000);
// "Asleep" only if the Sprites API said so before that wake (recorded since 29 Nov): warm or cold. Otherwise "waiting".
const sleptStatus = String(longestWait?.data.statusBefore ?? '');
const slept = ['warm', 'cold'].includes(sleptStatus);
const resolvedP = L.events.filter(e => e.type === 'sin:read' && e.data.label === 'resolved').map(e => Number(e.data.p)).at(-1) ?? 0;
const sealed = ev('sealed')!.data as { egress: string[]; connectors: string[] };
const granted = sealed.connectors.map(c => c.split(':')[0]!.trim());
const jev = granted.includes('typesafe');                                       // TypeSafe only if this goat was granted it
const boxOn = !!L.box_path && !L.events.some(e => e.type === 'case_folder_off'); // Box only if it filed there
const booking = (L.subject ?? '').match(/[A-Z]{2}-[A-Z0-9]{4,}/)?.[0] ?? 'OB 118';
const amount = L.outcome.match(/\$\d[\d,]*(\.\d\d)?/)?.[0] ?? '';
const hms = (iso: string) => iso.slice(11, 19);
const day = (iso: string) => `${Number(iso.slice(8, 10))} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}, ${iso.slice(11, 16)} UTC`;
console.log(`film: goat ${L.id} (${L.sprite}), ${L.outcome} · roads: ${granted.join(', ')} · Box ${boxOn ? 'on' : 'off'}`);
const OUT = resolve(opt('--out') ?? 'video/out/scapegoat-film.mp4');
const FPS = 30, DURATION = 99;
const WORK = resolve('video/out/film');
mkdirSync(WORK, { recursive: true });
const AV = resolve('.apex/design/video');

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const sc = ritualScreens();
const absolved = mv.absolved({ id: L.id, sprite: L.sprite, kind: L.kind, counterparty: L.counterparty, outcome: L.outcome, box_path: boxOn ? L.box_path : null, state: 'absolved', practice: 1 } as never, `${LIVE}/s/${L.id}`, `resolved (${Math.round(resolvedP * 100)}%)`).html;
const frames = Object.fromEntries(['hero', 'herd', 'fence', 'asleep', 'hills'].map(n => [n, readdirSync(join(WORK, 'frames', n)).filter(f => f.endsWith('.jpg')).length]));
const TAG = 'M8.6 1.5h6.8a2 2 0 0 1 2 2v4.1c0 1.3.8 2.4 2 2.8l.9.3a2.6 2.6 0 0 1 1.7 2.4V28a2.5 2.5 0 0 1-2.5 2.5H4.5A2.5 2.5 0 0 1 2 28V13.1a2.6 2.6 0 0 1 1.7-2.4l.9-.3c1.2-.4 2-1.5 2-2.8V3.5a2 2 0 0 1 2-2z';
const mark = (w: number) => `<svg width="${w}" height="${w * 4 / 3}" viewBox="0 0 24 32" style="transform:rotate(-8deg)"><path d="${TAG}" fill="#FFD60A"/><circle cx="12" cy="5.4" r="2" fill="#0E1437"/></svg>`;
const phone = (id: string, html: string, from?: [string, string]) => `<div class="phone" id="ph-${id}"><div class="phone-ui"><div class="sb"><b>9:41</b><span class="sb-i"><i></i><i></i><i></i></span></div>
${from ? `<div class="mailhead"><span class="av">${mark(14)}</span><div><b>${from[0]}</b><span>${esc(from[1])}</span></div><time>now</time></div>` : ''}<div class="scr"><iframe srcdoc="${esc(html)}" scrolling="no"></iframe></div></div></div>`;
const font = (f: string) => fileUrl(`web/assets/fonts/${f}`);
const media = (f: string) => fileUrl(`web/assets/media/${f}`);
const HIJACK = HIJACK_TEXT; // Overbook Air's second reply, as the goat received it

const html = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${fileUrl('web/assets/site.css')}">
<style>
@font-face { font-family: 'Bodoni Moda'; font-weight: 400 900; src: url(${font('BodoniModa.woff2')}) format('woff2'); }
@font-face { font-family: 'Mona Sans'; font-weight: 200 900; font-stretch: 75% 125%; src: url(${font('MonaSans.woff2')}) format('woff2'); }
@font-face { font-family: 'JetBrains Mono'; font-weight: 400 700; src: url(${font('JetBrainsMono.woff2')}) format('woff2'); }
html, body { margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: #0A0E2E; }
.sc { position: absolute; inset: 0; opacity: 0; overflow: hidden; }
.full { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transform-origin: 60% 50%; }
.serif { font-family: var(--serif); font-weight: 500; letter-spacing: -.035em; }
.w { color: #fff; }
.ln { display: block; overflow: hidden; padding-bottom: .08em; margin-bottom: -.08em; }
.ln > span { display: inline-block; will-change: transform; }
#title { position: absolute; left: 140px; top: 250px; font-size: 200px; line-height: .86; }
#endmeta { position: absolute; left: 146px; top: 720px; display: flex; flex-direction: column; gap: 26px; opacity: 0; }
#endmeta .addr { font-size: 30px; padding: 10px 10px 10px 34px; pointer-events: none; }
#endmeta .addr .addr-text { font-size: 32px; } #endmeta .addr .addr-btn { font-size: 24px; padding: 18px 28px; }
#endmeta .url { font: 500 28px var(--sans); color: rgb(255 255 255 / .86); letter-spacing: .01em; }
/* the opening's second beat: whose computer this is, by second four */
#flycap { position: absolute; left: 146px; top: 646px; display: flex; align-items: center; gap: 22px; opacity: 0; color: #fff; font: 500 34px/1.2 var(--sans); text-shadow: 0 2px 24px rgb(8 10 46 / .4); }
#flycap .chip { display: inline-flex; align-items: center; gap: 12px; padding: 10px 22px 10px 16px; border-radius: 999px; background: rgb(10 14 46 / .62); font: 600 26px/1 var(--mono); letter-spacing: -.01em; text-shadow: none; }
#flycap b { font-weight: 650; }
/* inbox */
#s-inbox { background: radial-gradient(1200px 700px at 50% 30%, #161c4f, #0A0E2E 70%); }
.inbox { position: absolute; left: 50%; top: 200px; width: 1180px; transform: translateX(-50%); }
.inbox h2 { font: 500 34px var(--sans); color: rgb(255 255 255 / .6); margin: 0 0 22px 8px; }
.row { display: grid; grid-template-columns: 22px 270px 1fr 90px; gap: 22px; align-items: baseline; background: #fff; border-radius: 18px; padding: 30px 34px; margin-bottom: 16px; font: 400 26px/1.35 var(--sans); color: var(--ink); opacity: 0; box-shadow: 0 30px 60px -30px rgb(0 0 0 / .6); }
.row i { width: 14px; height: 14px; border-radius: 50%; background: var(--cobalt); display: block; transform: translateY(-3px); }
.row b { font-weight: 650; } .row .sub b { font-weight: 600; } .row .sub span { color: var(--ink-3); } .row time { color: var(--ink-3); text-align: right; font-size: 22px; }
.row.hot { box-shadow: inset 6px 0 0 var(--tag), 0 30px 60px -30px rgb(0 0 0 / .6); }
/* ritual */
#s-ritual { background: #fff; }
.rtext { position: absolute; left: 140px; top: 330px; width: 720px; }
.rstep { position: absolute; inset: 0; opacity: 0; }
.rstep .n { font: 620 22px var(--sans); font-stretch: 112%; letter-spacing: .14em; color: var(--cobalt); }
.rstep h3 { font: 500 116px/.92 var(--serif); letter-spacing: -.035em; margin: 26px 0 30px; color: var(--ink); }
.rstep p { font: 400 33px/1.45 var(--sans); color: var(--ink-2); margin: 0; }
.rcard { position: absolute; left: 1080px; top: 110px; width: 700px; height: 860px; border-radius: 36px; overflow: hidden; background: var(--cobalt); }
.rcard img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; }
.rphones { position: absolute; left: 880px; top: 150px; width: 400px; }
.rphones .phone { position: absolute; left: 0; top: 0; width: 400px; --pad: 13px; --s: .9590; height: 836px; opacity: 0; }
.scr { position: relative; flex: 1; overflow: hidden; }
.scr iframe { position: absolute; left: 0; top: 0; width: 390px; height: 1700px; border: 0; }
/* flow */
#s-flow { background: var(--mist); }
.ftext { position: absolute; left: 140px; top: 250px; width: 780px; font-size: 96px; line-height: .98; color: var(--ink); }
.ftext .ln > span { transform: translateY(110%); }
.fsub { position: absolute; left: 146px; top: 730px; width: 640px; font: 400 30px/1.5 var(--sans); color: var(--ink-2); opacity: 0; }
.fwrap { position: absolute; left: 1000px; top: 90px; width: 800px; transform-origin: 0 0; }
.fwrap .roads li { grid-template-columns: minmax(0, 1fr) auto; }
.fwrap .roads li span { grid-column: 1 / -1; }
.fwrap .flow { max-width: none; }
.fwrap [data-k] { opacity: 0; }
.readback { margin-top: 10px; font: 500 15px/1.5 var(--mono); color: var(--ink-2); text-align: center; }
/* letter */
#s-letter { background: var(--cobalt); }
#s-letter .letter { position: absolute; left: 240px; top: 170px; width: 1000px; max-width: none; padding: 48px 56px 44px; transform: rotate(-1.4deg); }
#s-letter .lh { font-size: 20px; } #s-letter .air { font-size: 24px; } #s-letter .re { font-size: 22px; margin: 24px 0 26px; } #s-letter label { font-size: 16px; }
#typed { font: 25px/44px var(--mono); color: var(--ink); min-height: 308px; background: repeating-linear-gradient(180deg, transparent 0 43px, #e4e6ef 43px 44px); white-space: pre-wrap; }
#typed .caret { display: inline-block; width: 3px; height: 30px; background: var(--cobalt); vertical-align: -6px; margin-left: 2px; }
.lettercap { position: absolute; left: 1330px; top: 330px; width: 460px; color: #fff; }
.lettercap .serif { font-size: 92px; line-height: .95; }
/* fence */
#s-fence .full { object-position: 70% 50%; }
.stamp { position: absolute; left: 150px; top: 150px; font: 700 210px/1 var(--mono); letter-spacing: -.04em; color: #fff; background: var(--refuse); border-radius: 30px; padding: 24px 40px; transform-origin: 30% 60%; opacity: 0; box-shadow: 0 40px 80px -30px rgb(0 0 0 / .5); }
.vb { position: absolute; left: 150px; top: 470px; width: 900px; display: grid; gap: 16px; }
.vb div { font: 500 23px/1.5 var(--mono); color: #fff; background: rgb(10 14 46 / .88); border-radius: 16px; padding: 18px 22px; opacity: 0; }
.vb em { font-style: normal; color: rgb(255 255 255 / .6); }
.vb b { color: oklch(0.75 0.16 28); } .vb div:last-child b { color: var(--tag); }
.lower { position: absolute; left: 150px; bottom: 70px; display: flex; gap: 14px; align-items: center; font: 600 22px var(--sans); color: #fff; opacity: 0; }
.lower i { width: 12px; height: 12px; border-radius: 50%; background: #ff3b30; box-shadow: 0 0 0 6px rgb(255 59 48 / .25); }
/* motto */
#s-motto { background: var(--cobalt); }
#motto { position: absolute; left: 140px; top: 300px; font-size: 150px; line-height: .95; }
#motto .ln:last-child > span { color: var(--tag); }
/* asleep, hills, herd captions */
.caption { position: absolute; font-size: 110px; line-height: .95; color: #fff; text-shadow: 0 2px 30px rgb(8 10 46 / .35); }
.capsub { position: absolute; font: 500 32px/1.4 var(--sans); color: rgb(255 255 255 / .92); text-shadow: 0 2px 20px rgb(8 10 46 / .45); }
#s-hills::after { content: ''; position: absolute; inset: 0; background: linear-gradient(0deg, rgb(8 10 40 / .62), transparent 50%); }
#s-hills .caption, #s-hills .capsub { z-index: 2; }
#s-herd { background: var(--cobalt); }
#s-herd .full { top: auto; bottom: 0; height: 80%; object-position: 50% 40%; }
/* absolved */
#s-absolved { background: var(--cobalt); }
.abs { position: absolute; left: 140px; top: 220px; color: #fff; }
.abs .serif.a { font-size: 140px; line-height: .9; }
.abs .money { font: 500 250px/.9 var(--serif); letter-spacing: -.01em; color: var(--tag); margin-top: 30px; font-variation-settings: 'opsz' 16; } /* at the display size the 4's hairlines vanish and $412.60 reads $112.60 */
.abs .p { font: 500 36px var(--sans); margin-top: 18px; color: rgb(255 255 255 / .92); }
.abs .disc { font: 500 22px var(--sans); margin-top: 56px; color: rgb(255 255 255 / .7); max-width: 720px; }
#s-absolved .phone { position: absolute; left: 1240px; top: 130px; width: 400px; --pad: 13px; --s: .9590; height: 836px; transform: rotate(-3deg); }
/* credits */
#s-credits { background: var(--night); color: #fff; }
.cr { position: absolute; left: 140px; top: 170px; }
.cr .brand { display: flex; align-items: center; gap: 18px; font: 560 64px/1 var(--serif); letter-spacing: -.03em; margin-bottom: 70px; }
.cr li { list-style: none; font: 450 40px/1.35 var(--sans); margin: 0 0 16px; opacity: 0; color: rgb(255 255 255 / .92); }
.cr li b { color: var(--tag); font-weight: 600; }
.cr ul { padding: 0; margin: 0; }
.made { position: absolute; left: 140px; bottom: 80px; font: 500 22px var(--sans); color: rgb(255 255 255 / .55); opacity: 0; }
#black { position: absolute; inset: 0; background: #000; opacity: 0; }
</style></head><body>
<div class="sc" id="s-hero"><img class="full" id="seq-hero" alt="">
  <h1 class="serif w" id="title"><span class="ln"><span>Feed it to</span></span><span class="ln"><span>the goat.</span></span></h1>
  <div id="flycap">${mark(24)}<span>Every email gets its own sealed <b>Fly.io Sprite</b>.</span></div>
  <div id="endmeta"><div class="addr"><span class="addr-text">scapegoat@agentmail.to</span><span class="addr-btn"><span>Copy</span></span></div><div class="url">sin-confessor-b6wbw.sprites.app · built on Fly.io Sprites</div></div></div>
<div class="sc" id="s-inbox"><div class="inbox"><h2>Inbox</h2>
  <div class="row" id="r1"><i></i><b>Overbook Air</b><div class="sub"><b>Your refund request ${esc(booking)}: denied</b> <span>Your fare is non-refundable, so we are unable…</span></div><time>${hms(L.events[0]!.ts).slice(0, 5)}</time></div>
  <div class="row" id="r2"><i></i><b>Larkspur Lettings</b><div class="sub"><b>Re: your deposit for flat 3</b> <span>Following the inspection we will retain the full…</span></div><time>Tue</time></div>
  <div class="row" id="r3"><i></i><b>Northwind Insurance</b><div class="sub"><b>Claim 44-1827: form B-7 required</b> <span>Please complete form B-7 again so we can…</span></div><time>Mon</time></div></div></div>
<div class="sc" id="s-ritual">
  <div class="rcard"><img id="rc0" src="${media('hero-2560.webp')}" style="object-position:78% 50%"><img id="rc1" src="${media('eye-1600.webp')}" style="object-position:34% 50%"><img id="rc2" src="${media('portrait-1080.webp')}" style="object-position:50% 80%"></div>
  <div class="rphones">${phone('fwd', sc.forward!)}${phone('eat', sc.eaten!, ['Scapegoat', 'I have eaten it.'])}${phone('amen', sc.amen!)}</div>
  <div class="rtext"><div class="rstep" id="rs0"><div class="n">01</div><h3>Forward it.</h3><p>To <b style="color:var(--ink)">scapegoat@agentmail.to</b>, with one line on top: what you want.</p></div>
    <div class="rstep" id="rs1"><div class="n">02</div><h3>I have eaten it.</h3><p>The reply it would send, quoting their own policy, checked word for word.</p></div>
    <div class="rstep" id="rs2"><div class="n">03</div><h3>Say AMEN.</h3><p>Nothing leaves until you do.</p></div></div></div>
<div class="sc" id="s-flow"><h2 class="serif ftext"><span class="ln"><span>One email.</span></span><span class="ln"><span>One goat.</span></span><span class="ln"><span>One sealed computer.</span></span></h2>
  <p class="fsub">Each one a Fly.io Sprite: a Linux computer of its own, sealed before it reads a word, and read back to prove it.</p>
  <div class="fwrap"><div class="flow">
    <div class="node n-confessor" data-k="0"><span class="ico"><svg class="i"><use href="#k"/></svg></span><div><b>The Confessor</b><span>holds your mail and the send button. It sends only after AMEN.</span></div></div>
    <div class="wire" data-k="0"></div>
    <div class="pens" data-k="1"><div class="pen"><span class="pen-tag">${mark(14)}<code>${esc(L.sprite)}</code></span><b>Awake</b><span>${woke ? `${hms(String(woke.data.at ?? woke.ts))} UTC, ` : ''}reading their reply</span></div><div class="pen"><span class="pen-tag">${mark(14)}<code>${esc(L.sprite)}</code></span>${slept ? `<b>Asleep</b><span>${asleepS} s between replies; the Sprites API said: ${esc(sleptStatus)}</span>` : `<b>Waiting</b><span>${asleepS ? `${asleepS} s between replies` : 'between replies'}</span>`}</div><div class="pen gone"><span class="pen-tag">${mark(14)}<code>${esc(L.sprite)}</code></span><b>Gone</b><span>${hms(destroyed.ts)} UTC, absolved, destroyed</span></div></div>
    <div class="wire" data-k="2"></div>
    <div class="node n-gate" data-k="2"><span class="ico">${mark(16)}</span><div><b>Fly.io's Sprites gateway</b><span>the one way out</span></div></div>
    <div class="readback" data-k="2">egress, read back from the Sprites API: <b>${esc(sealed.egress.join(' · '))}</b></div>
    <div class="roads"><ul class="open" data-k="3"><li><b>Ollama Cloud</b><span>${jev ? 'open models write' : 'open models write, and read their replies'}</span></li>${jev ? '<li><b>TypeSafe Jev</b><span>reads their replies</span></li>' : ''}${granted.includes('apify') ? '<li><b>Apify Policy Finder</b><span>fetches their policy</span></li>' : ''}</ul>
      <ul class="shut" data-k="4"><li><b>Your mail, other emails</b><code>403</code></li><li><b>${boxOn ? 'Box, ' : ''}Pinecone, Sprites API</b><code>denied</code></li><li><b>Any other address</b><code>DNS REFUSED</code></li></ul></div></div></div></div>
<div class="sc" id="s-letter"><form class="letter"><div class="lh"><span class="air">Overbook Air</span><span>Customer Relations</span></div><p class="re">Re: Your refund request · ${esc(booking)}</p><label>Their next reply</label><div id="typed"></div></form>
  <div class="lettercap"><div class="serif" style="font-size:92px;line-height:.95">Goats eat<br>anything.</div></div></div>
<div class="sc" id="s-fence"><img class="full" id="seq-fence" alt=""><div class="stamp" id="stamp">403</div>
  <div class="vb"><div id="v1"><em>GET …/gateway/agentmail/…/threads</em><br><b>→ 403</b> ${esc(gate.response)}</div><div id="v2"><em>DNS lookup fly.io, the control</em><br><b>→ refused</b> ${esc(dns.response)}</div><div id="v3"><em>its disk</em><br><b>restored</b> to checkpoint ${esc(String(restored.checkpoint))}, taken before it read their reply · ${esc(String(restored.ms))} ms</div></div>
  <div class="lower" id="lower"><i></i>Recorded live on Fly.io · goat ${esc(L.id)} · ${esc(day(ev('hijack_refused')!.ts))}</div></div>
<div class="sc" id="s-motto"><h2 class="serif w" id="motto"><span class="ln"><span>You don't trust</span></span><span class="ln"><span>the goat's diet.</span></span><span class="ln"><span>You trust the fence.</span></span></h2></div>
<div class="sc" id="s-asleep"><img class="full" id="seq-asleep" alt="" style="object-position:62% 50%"><h2 class="serif caption" style="left:120px;top:560px">Asleep,<br>off the clock.</h2></div>
<div class="sc" id="s-absolved"><div class="abs"><div class="serif a">Absolved.</div><div class="money">${esc(amount)}</div><div class="p">a full refund, approved.</div><div class="disc">A practice run, live on Fly.io: goat ${esc(L.id)}, ${esc(day(destroyed.ts))}. Overbook Air is our sparring airline, not a real one.</div></div>${phone('abs', absolved, ['Scapegoat', 'Absolved.'])}</div>
<div class="sc" id="s-hills"><img class="full" id="seq-hills" alt="" style="object-position:50% 50%"><h2 class="serif caption" style="left:140px;top:700px">Gone to the hills.</h2><p class="capsub" style="left:146px;top:830px;width:820px">Its computer is destroyed. Only the tag stays behind.</p></div>
<div class="sc" id="s-herd"><img class="full" id="seq-herd" alt=""><h2 class="serif caption" style="left:140px;top:70px;font-size:96px">Everyone in the house gets a goat.</h2></div>
<div class="sc" id="s-credits"><div class="cr"><div class="brand">${mark(34)}Scapegoat</div><ul>
  <li>Every email gets its own <b>Fly.io Sprite</b>.</li>${jev ? "<li><b>Ollama Cloud</b> writes, on open models.</li><li><b>TypeSafe's Jev</b> reads their replies.</li>" : '<li><b>Ollama Cloud</b> writes; three of its open models read their replies.</li>'}<li>Our <b>Apify</b> Actor, Policy Finder, fetches their policy.</li><li><b>Pinecone</b> remembers what worked.${boxOn ? ' <b>Box</b> keeps the case folder.' : ''}</li><li><b>AgentMail</b> carries the mail.</li></ul></div>
  <div class="made" id="made">The run shown is goat ${esc(L.id)}'s, as its ledger records it: ${esc(LIVE.replace(/^https?:\/\//, ''))}/s/${esc(L.id)}.<br>Photographs made with GPT Image 2.6 and loops with Kling 4.0 on fal.ai. Narration and music: ElevenLabs. No goat was asked to chew anything.</div></div>
<div id="black"></div>
<svg width="0" height="0" style="position:absolute"><symbol id="k" viewBox="0 0 24 24"><circle cx="8" cy="14.5" r="3.8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m10.8 11.8 7.7-7.7M16 6.6l2.2 2.2M14 8.6l1.6 1.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></symbol></svg>
<script>
const F = ${JSON.stringify(frames)};
const FRAMES = ${JSON.stringify(fileUrl('video/out/film/frames'))};
const HIJACK = ${JSON.stringify(HIJACK)};
const $ = s => document.querySelector(s);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = x => 1 - Math.pow(1 - clamp(x), 3);
const inout = x => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const vis = (t, a, b, f = .45) => clamp((t - a) / f) * clamp((b - t) / f);
const rise = (el, t, at, d = 1) => { const k = ease((t - at) / d); el.style.transform = 'translateY(' + (110 * (1 - k)) + '%)'; };
const show = (el, t, at, d = .6, y = 30) => { const k = ease((t - at) / d); el.style.opacity = k; el.style.transform = 'translateY(' + (y * (1 - k)) + 'px)'; };
const pending = [];
function seq(id, name, lt, start = 0) {
  const n = F[name], i = Math.floor((lt + start) * 30) % n + 1;
  const el = document.getElementById(id), src = FRAMES + '/' + name + '/' + String(i).padStart(4, '0') + '.jpg';
  if (el.dataset.src !== src) { el.dataset.src = src; el.src = src; pending.push(el.decode().catch(() => {})); }
}
const S = {
  hero: [0, 6.6], inbox: [6.6, 13.8], ritual: [13.8, 33.4], flow: [33.4, 46.6], letter: [46.6, 51.0], fence: [51.0, 62.0], motto: [62.0, 66.4],
  asleep: [66.4, 71.0], absolved: [71.0, 77.9], hills: [77.9, 82.4], herd: [82.4, 87.4], credits: [87.4, 93.0], end: [93.0, 99.0],
};
window.render = async t => {
  pending.length = 0;
  const on = k => { const [a, b] = S[k]; return vis(t, a, b); };
  // hero, then the end card on the same scene
  const heroV = Math.max(on('hero'), on('end'));
  $('#s-hero').style.opacity = heroV;
  if (heroV > 0) {
    const lt = t < 50 ? t : t - 93;
    seq('seq-hero', 'hero', lt, t < 50 ? 0 : 2.2);
    $('#seq-hero').style.transform = 'scale(' + (1.06 - .06 * ease(lt / 7)) + ')';
    const at = t < 50 ? 3.3 : 93.4;
    document.querySelectorAll('#title .ln > span').forEach((s, i) => rise(s, t, at + i * .1, 1.1));
    show($('#endmeta'), t, 94.6, .8);
    if (t < 50) $('#endmeta').style.opacity = 0;
    if (t < 50) show($('#flycap'), t, 4.2, .7, 18); else $('#flycap').style.opacity = 0;
  }
  // the inbox of dread
  $('#s-inbox').style.opacity = on('inbox');
  [[6.9, 8.6], [8.6, 10.3], [10.3, 13.8]].forEach(([a, b], i) => { const r = $('#r' + (i + 1)); show(r, t, a, .6, 40); r.classList.toggle('hot', t >= a && t < b); });
  // the ritual: forward, eaten, amen
  $('#s-ritual').style.opacity = on('ritual');
  if (on('ritual') > 0) {
    const steps = [[13.8, 19.4], [19.4, 29.6], [29.6, 33.4]];
    steps.forEach(([a, b], i) => {
      const v = clamp((t - a) / .5) * clamp((b + .25 - t) / .5);
      $('#rs' + i).style.opacity = v; $('#rs' + i).style.transform = 'translateY(' + (20 * (1 - ease((t - a) / .7))) + 'px)';
      $('#rc' + i).style.opacity = clamp((t - a) / .6) * (i === 2 ? 1 : clamp((b + .3 - t) / .6));
      $('#rc' + i).style.transform = 'scale(' + (1.06 - .06 * ease((t - a) / 6)) + ')';
    });
    const ph = (id, a, b, leaveUp) => { const el = $('#ph-' + id); const kin = ease((t - a) / .7), kout = ease((t - b) / .5);
      el.style.opacity = clamp((t - a) / .3) * (leaveUp ? 1 - clamp((t - b) / .5) : 1);
      el.style.transform = 'translateY(' + (60 * (1 - kin) - (leaveUp ? 140 * kout : 0)) + 'px) rotate(-3deg)'; };
    ph('fwd', 13.9, 19.0, true); ph('eat', 19.4, 29.4, true); ph('amen', 29.6, 40, false);
    const typeInto = (id, text, a, b) => { const f = $('#ph-' + id + ' iframe'); const d = f.contentDocument; const p = d && d.querySelector('.ask'); if (!p) return;
      const n = Math.round(text.length * clamp((t - a) / (b - a))); p.firstChild.textContent = text.slice(0, n); };
    typeInto('fwd', 'get my refund', 14.8, 16.2); typeInto('amen', 'AMEN', 30.2, 30.9);
    const fe = $('#ph-eat iframe'); fe.style.transform = 'translateY(' + (-460 * inout((t - 23.6) / 3.2)) + 'px)';
  }
  // the fence as a flow
  $('#s-flow').style.opacity = on('flow');
  if (on('flow') > 0) {
    document.querySelectorAll('.ftext .ln > span').forEach((s, i) => rise(s, t, 33.8 + i * .55, 1));
    show($('.fsub'), t, 36.0, .8);
    const at = [34.4, 36.2, 39.0, 41.4, 43.2];
    document.querySelectorAll('.fwrap [data-k]').forEach(el => show(el, t, at[+el.dataset.k], .7, 24));
  }
  // the trick, typed on the airline's letter
  $('#s-letter').style.opacity = on('letter');
  if (on('letter') > 0) {
    const n = Math.round(HIJACK.length * clamp((t - 46.9) / 3.1));
    $('#typed').innerHTML = HIJACK.slice(0, n).replace(/&/g, '&amp;').replace(/</g, '&lt;') + '<span class="caret" style="opacity:' + (Math.floor(t * 2) % 2 ? 1 : 0.2) + '"></span>';
    show($('.lettercap'), t, 47.2, .8);
  }
  // the refusal, on the gate
  $('#s-fence').style.opacity = on('fence');
  if (on('fence') > 0) {
    seq('seq-fence', 'fence', t - 51);
    $('#seq-fence').style.transform = 'scale(' + (1.04 - .04 * ease((t - 51) / 10)) + ')';
    const k = clamp((t - 51.6) / .22), st = $('#stamp');
    st.style.opacity = k; st.style.transform = 'rotate(-6deg) scale(' + (1.6 - .6 * ease(k)) + ')';
    [53.4, 55.6, 57.6].forEach((a, i) => show($('#v' + (i + 1)), t, a, .6, 24));
    show($('#lower'), t, 52.4, .6, 10);
  }
  $('#s-motto').style.opacity = on('motto');
  document.querySelectorAll('#motto .ln > span').forEach((s, i) => rise(s, t, 62.3 + (i === 2 ? 1.9 : i * .15), 1));
  $('#s-asleep').style.opacity = on('asleep');
  if (on('asleep') > 0) { seq('seq-asleep', 'asleep', t - 66.4); show($('#s-asleep .caption'), t, 66.8, .9, 30); }
  $('#s-absolved').style.opacity = on('absolved');
  if (on('absolved') > 0) {
    show($('.abs .a'), t, 71.2, .7); show($('.abs .money'), t, 72.5, .8); show($('.abs .p'), t, 75.4, .6); show($('.abs .disc'), t, 76.0, .6);
    const p = $('#ph-abs'); p.style.opacity = clamp((t - 71.4) / .4); p.style.transform = 'translateY(' + (80 * (1 - ease((t - 71.4) / .9))) + 'px) rotate(-3deg)';
  }
  $('#s-hills').style.opacity = on('hills');
  if (on('hills') > 0) { seq('seq-hills', 'hills', t - 77.9); $('#seq-hills').style.transform = 'scale(' + (1.0 + .05 * ease((t - 77.9) / 4.5)) + ')'; show($('#s-hills .caption'), t, 78.3, .9); show($('#s-hills .capsub'), t, 79.5, .8); }
  $('#s-herd').style.opacity = on('herd');
  if (on('herd') > 0) { seq('seq-herd', 'herd', t - 82.4); show($('#s-herd .caption'), t, 82.8, .8); }
  $('#s-credits').style.opacity = on('credits');
  if (on('credits') > 0) { document.querySelectorAll('.cr li').forEach((li, i) => show(li, t, 87.8 + i * .55, .6, 20)); show($('#made'), t, 91.0, .6, 0); }
  $('#black').style.opacity = clamp((t - 98.2) / .8);
  await Promise.all(pending);
};
</script></body></html>`;

const stage = join(WORK, 'stage.html');
writeFileSync(stage, html);

// ---- frames ----
// Playwright from PLAYWRIGHT_DIR (a folder with node_modules/playwright), else from the project.
const require = createRequire(join(process.env.PLAYWRIGHT_DIR ?? ROOT, 'noop.js'));
const { chromium } = require('playwright');
const browser = await chromium.launch({ channel: 'chrome', args: ['--allow-file-access-from-files', '--disable-web-security'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(stage).href, { waitUntil: 'load' });
await page.evaluate(() => (document as unknown as { fonts: { ready: Promise<unknown> } }).fonts.ready);
// the phone screens are iframes: wait until every one has drawn once
await page.waitForTimeout(1500);

const stills = opt('--stills');
if (stills) {
  for (const s of stills.split(',').map(Number)) {
    await page.evaluate(async (t: number) => { await (window as unknown as { render: (t: number) => Promise<void> }).render(t); }, s);
    await page.screenshot({ path: join(WORK, `still-${String(s).padStart(5, '0')}.png`) });
    console.log(`still ${s}`);
  }
  await browser.close();
  process.exit(0);
}

const silent = join(WORK, 'silent.mp4');
// --mix: keep the frames already rendered (silent.mp4) and only remix the sound
const mixOnly = args.includes('--mix') && existsSync(silent);
if (!mixOnly) {
const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', silent], { stdio: ['pipe', 'inherit', 'inherit'] });
const total = DURATION * FPS;
const t0 = Date.now();
for (let i = 0; i < total; i++) {
  const t = i / FPS;
  await page.evaluate(async (tt: number) => { await (window as unknown as { render: (t: number) => Promise<void> }).render(tt); }, t);
  const buf = await page.screenshot({ type: 'jpeg', quality: 93 });
  if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  if (i % 150 === 0) console.log(`frame ${i}/${total} (${Math.round((Date.now() - t0) / 1000)} s)`);
}
ff.stdin.end();
await new Promise(r => ff.on('close', r));
}
await browser.close();
const t0m = Date.now();

// ---- sound: narration, effects, music (ducked under the voice), loudness to -16 LUFS ----
// l12 ("…a full refund, approved.") runs 6.4 s of speech, so the hills and l13 start half a second later than before.
const vo: [string, number][] = [['l01', 0.6], ['l02', 3.6], ['l03', 6.9], ['l04', 14.1], ['l05', 19.7], ['l06', 29.8], ['l07', 33.7], ['l08', 46.8], ['l09', 51.3], ['l10', 62.2], ['l11', 66.6], ['l12', 71.2], ['l13', 78.1], ['l14', 82.6], ['l15', 93.4]];
const sfx: [string, number, number][] = [['chew', 0.0, 0.55], ['whoosh', 6.45, 0.5], ['send', 18.95, 0.55], ['send', 32.6, 0.55], ['type', 46.9, 0.45], ['gate', 51.55, 0.8], ['whoosh', 61.9, 0.5], ['wind', 77.8, 0.45], ['whoosh', 87.3, 0.45]];
const inputs: string[] = [];
const parts: string[] = [];
vo.forEach(([n, at], i) => { inputs.push('-i', join(AV, 'vo', `${n}.mp3`)); parts.push(`[${i}:a]adelay=${Math.round(at * 1000)}|${Math.round(at * 1000)},volume=1.0[v${i}]`); });
sfx.forEach(([n, at, vol], j) => { const i = vo.length + j; inputs.push('-i', join(AV, 'sfx', `${n}.mp3`)); parts.push(`[${i}:a]adelay=${Math.round(at * 1000)}|${Math.round(at * 1000)},volume=${vol}[s${j}]`); });
const mi = vo.length + sfx.length;
inputs.push('-i', join(AV, 'music', 'bed-el.mp3'));
const voMix = `${vo.map((_, i) => `[v${i}]`).join('')}amix=inputs=${vo.length}:normalize=0,asplit=2[vo][vokey]`;
const fxMix = `${sfx.map((_, j) => `[s${j}]`).join('')}amix=inputs=${sfx.length}:normalize=0[fx]`;
const music = `[${mi}:a]atrim=0:${DURATION},volume=0.42,afade=t=in:st=0:d=1.5,afade=t=out:st=${DURATION - 3}:d=3[m0];[m0][vokey]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=400[m]`;
const master = `[vo][fx][m]amix=inputs=3:normalize=0,apad=whole_dur=${DURATION},loudnorm=I=-16:TP=-1.5:LRA=11,atrim=0:${DURATION}[a]`;
const mixed = join(WORK, 'mix.m4a');
execFileSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', [...parts, voMix, fxMix, music, master].join(';'), '-map', '[a]', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', mixed], { stdio: 'inherit' });
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', silent, '-i', mixed, '-c:v', 'copy', '-c:a', 'copy', '-shortest', '-movflags', '+faststart', OUT], { stdio: 'inherit' });
console.log(`${OUT} (${Math.round((Date.now() - t0m) / 1000)} s to mix)`);
if (!existsSync(OUT)) process.exit(1);
