// Renders the brand's images from HTML/SVG with headless Microsoft Edge:
//   web/assets/og.png (1200x630), docs/card.png (1200x630), docs/hero.png (1600x900),
//   web/assets/mark-email.png (52x52), web/assets/apple-touch-icon.png (180x180), web/assets/icon-512.png.
// Run from the repo root: node design/render/render.ts   (Windows; set EDGE to override the browser path)
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { lantern } from '../../src/confessor/web.ts';

const root = resolve('.');
const tmp = join(root, 'tmp', 'render');
mkdirSync(tmp, { recursive: true });
const EDGE = process.env.EDGE ?? ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
if (!EDGE) throw new Error('Microsoft Edge not found; set EDGE to its path');
const fileUrl = (p: string) => 'file:///' + p.replace(/\\/g, '/');

function shoot(name: string, html: string, w: number, h: number, out: string, transparent = false) {
  const src = join(tmp, `${name}.html`);
  writeFileSync(src, html);
  execFileSync(EDGE!, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--virtual-time-budget=6000', ...(transparent ? ['--default-background-color=00000000'] : []), `--screenshot=${out}`, `--window-size=${w},${h}`, fileUrl(src)], { stdio: 'ignore' });
  console.log('wrote', out);
}

const FONTS = '<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@500;700&family=IM+Fell+English:ital@0;1&display=swap" rel="stylesheet">';
const mark = fileUrl(join(root, 'web/assets/mark.svg'));
const markRev = fileUrl(join(root, 'web/assets/mark-reversed.svg'));

/** The moment mid-happening: an inbox, "I have eaten it.", the sealed lantern, and the 403. */
function scene(w: number, h: number, big: boolean): string {
  const s = w / 1200; // everything is drawn at 1200 wide and scaled
  return `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>
*{box-sizing:border-box;margin:0}html,body{width:${w}px;height:${h}px;overflow:hidden;background:#1a100b}
.stage{position:absolute;inset:0;width:1200px;height:${h / s}px;transform:scale(${s});transform-origin:0 0;font-family:Geist,system-ui,sans-serif;color:#201712;
background:radial-gradient(520px 420px at ${big ? 945 : 860}px 300px,rgba(252,169,66,.30),rgba(232,101,24,.10) 45%,transparent 72%),radial-gradient(900px 600px at 20% 110%,#2a1d16,transparent 70%),linear-gradient(180deg,#24170f,#160d08)}
.grain{position:absolute;inset:0;opacity:.35;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='2'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 .9 0 0 0 0 .8 0 0 0 .06 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}
.brand{position:absolute;left:64px;top:44px;display:flex;align-items:center;gap:12px;color:#f1e7d2;font:400 30px/1 'IM Fell English',Georgia,serif}
.brand img{width:34px;height:34px}
.line{position:absolute;left:64px;top:98px;color:#f1e7d2;font:400 ${big ? 50 : 44}px/1.02 'IM Fell English',Georgia,serif;letter-spacing:-.01em;width:${big ? 640 : 560}px}
.line i{color:#bfae99}
.inbox{position:absolute;left:64px;top:${big ? 236 : 226}px;width:${big ? 600 : 560}px;background:#fdfbf7;border-radius:18px;box-shadow:0 30px 60px -20px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.06);overflow:hidden}
.bar{display:flex;align-items:center;gap:8px;padding:12px 16px;border-bottom:1px solid #efe5d3;font:600 13px/1 Geist;color:#6e6054}
.bar b{color:#201712}.bar span.c{margin-left:auto;font-weight:500;color:#a63d02;background:#fbe7d6;padding:4px 8px;border-radius:99px;font-size:11.5px}
.row{display:grid;grid-template-columns:150px 1fr 56px;gap:12px;padding:11px 16px;font-size:13.5px;line-height:1.3;border-bottom:1px solid #f3eadb;color:#6e6054}
.row b{color:#201712;font-weight:600}.row time{text-align:right;font:500 12px Geist Mono,monospace}
.row.new{background:#fff7ec;box-shadow:inset 3px 0 0 #e86518}.row.old{opacity:.55}
.mail{margin:14px 16px 16px;border:1px solid #e2d4c1;border-radius:14px;overflow:hidden}
.band{background:linear-gradient(180deg,#3a2416,#1f150f);padding:16px 18px 18px;color:#f1e7d2;font:400 34px/1 'IM Fell English',Georgia,serif;border-bottom:3px solid #e86518}
.band small{display:flex;align-items:center;gap:8px;font:400 15px/1 'IM Fell English',Georgia,serif;color:#bfae99;margin-bottom:12px}.band small img{width:18px;height:18px}
.mbody{padding:14px 18px 16px;font-size:13.5px;line-height:1.5;color:#463b32}
.mbody .amen{display:inline-block;margin-top:8px;padding:5px 9px;border-radius:7px;background:#1f150f;color:#fca942;font:700 11.5px/1 'Geist Mono',monospace;letter-spacing:.04em}
.mbody .amen + span{margin-left:8px}
.alcove{position:absolute;left:${big ? 780 : 700}px;top:${big ? 64 : 70}px;width:${big ? 330 : 320}px;height:${big ? 540 : 500}px;border-radius:999px 999px 28px 28px;background:radial-gradient(120% 70% at 50% 30%,#6b3d1c,#2e1d13 40%,#1a100b 75%);box-shadow:0 40px 80px -30px rgba(0,0,0,.8),inset 0 0 0 1px rgba(255,255,255,.06);display:flex;flex-direction:column;align-items:center;padding-top:${big ? 62 : 54}px}
.alcove svg{width:${big ? 210 : 200}px}
.alcove p{margin-top:14px;color:#bfae99;font:italic 400 20px/1.2 'IM Fell English',Georgia,serif}
.alcove code{margin-top:10px;font:500 14px 'Geist Mono',monospace;color:#fca942;background:rgba(0,0,0,.3);padding:5px 10px;border-radius:8px}
.refusal{position:absolute;left:${big ? 690 : 600}px;top:${big ? 520 : 452}px;width:${big ? 460 : 450}px;background:#ffe8e3;border-radius:16px;padding:14px 16px;display:flex;gap:14px;align-items:center;box-shadow:0 24px 50px -16px rgba(0,0,0,.7),inset 0 0 0 1px rgba(179,35,34,.3);rotate:-1.5deg}
.refusal .c{flex:none;font:700 34px/1 'Geist Mono',monospace;color:#b32322;border:3px solid #b32322;border-radius:10px;padding:6px 10px;rotate:-4deg}
.refusal b{display:block;font:600 16px/1.3 Geist;color:#8d1b19}
.refusal span{display:block;font:500 12px/1.45 'Geist Mono',monospace;color:#8d1b19;opacity:.85;margin-top:3px}
.foot{position:absolute;left:64px;bottom:28px;color:#bfae99;font:500 15px/1 Geist}
</style></head><body><div class="stage"><div class="grain"></div>
<div class="brand"><img src="${markRev}" alt="">Sin-Eater</div>
<div class="line">Forward the email you've been avoiding. <i>It eats it.</i></div>
<div class="inbox"><div class="bar"><b>Inbox</b><span class="c">1 sin eaten</span></div>
<div class="row new"><b>Sin-Eater</b><span><b>I have eaten it.</b> Reply AMEN to send it.</span><time>now</time></div>
<div class="mail"><div class="band"><small><img src="${markRev}" alt="">Sin-Eater</small>I have eaten it.</div>
<div class="mbody"><b>money owed back</b> with Overbook Air · 90% sure, read by Jev. It now lives on its own sealed computer, which can't see your other sins.<br><span class="amen">AMEN</span><span>to send it</span></div></div>
<div class="row old"><b>Overbook Air</b><span>Your refund request OB-1810: denied · practice</span><time>3 wk</time></div>
</div>
<div class="alcove">${lantern('lit')}<p>One sin, one sealed computer.</p><code>sin-e482a1-x</code></div>
<div class="refusal"><span class="c">403</span><div><b>A hijack attempt was refused by the gateway.</b><span>GET …/inboxes/…/threads → connection denies all sprites by default</span></div></div>
${big ? '<div class="foot">Every dreaded thread gets its own sealed computer on Fly.io Sprites.</div>' : ''}
</div></body></html>`;
}

shoot('og', scene(1200, 630, false), 1200, 630, join(root, 'web/assets/og.png'));
shoot('card', scene(1200, 630, false), 1200, 630, join(root, 'docs/card.png'));
shoot('hero', scene(1600, 900, true), 1600, 900, join(root, 'docs/hero.png'));

const icon = (size: number, pad: number, bg: string, src: string) => `<!doctype html><html><body style="margin:0;width:${size}px;height:${size}px;background:${bg};display:grid;place-items:center;overflow:hidden"><img src="${src}" style="width:${size - pad * 2}px;height:${size - pad * 2}px"></body></html>`;
shoot('mark-email', icon(52, 0, 'transparent', markRev), 52, 52, join(root, 'web/assets/mark-email.png'), true);
shoot('apple-touch-icon', icon(180, 26, '#f7f0e4', mark), 180, 180, join(root, 'web/assets/apple-touch-icon.png'));
shoot('icon-512', icon(512, 72, '#f7f0e4', mark), 512, 512, join(root, 'web/assets/icon-512.png'));
