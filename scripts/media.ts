// Encodes the site's photography and loops into web/assets/media: AVIF and WebP stills at the sizes the pages
// ask for, and H.264 MP4 plus VP9 WebM loops with no audio, fast-start, BT.709. Needs ffmpeg on PATH.
//   node scripts/media.ts                 every job whose output is missing
//   node scripts/media.ts --force         every job
//   MEDIA_SRC=<dir> node scripts/media.ts  where the sources live (default design/art/v2)
// The fence cut-out is keyed from fence.jpg: ffmpeg -i fence.jpg -vf "scale=2400:-2,format=yuva444p,chromakey=0x2838D2:0.13:0.05,format=rgba" fence-cut.png
// The blank-tag stills are the originals with the printed ID painted out (design/tools/blank-tag.py, Pillow).
// The stills were generated with GPT Image 2.6 on fal.ai and the loops with Kling 4.0 (design/assets.json).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SRC = process.env.MEDIA_SRC ?? 'design/art/v2';
const OUT = 'web/assets/media';
const force = process.argv.includes('--force');
mkdirSync(OUT, { recursive: true });

const ff = (args: string[]) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' });
const kb = (p: string) => `${Math.round(statSync(p).size / 1024)} KB`;

/** [source, output name, width] for each still. */
const STILLS: [string, string, number][] = [
  ['hero.jpg', 'hero-2560', 2560], ['hero.jpg', 'hero-1600', 1600],
  ['portrait.jpg', 'portrait-1080', 1080], ['portrait.jpg', 'portrait-720', 720],
  ['fence.jpg', 'fence-2400', 2400], ['fence.jpg', 'fence-1200', 1200],
  ['herd.jpg', 'herd-2400', 2400], ['herd.jpg', 'herd-1200', 1200],
  ['hills.jpg', 'hills-2400', 2400], ['hills.jpg', 'hills-1200', 1200],
  ['asleep.jpg', 'asleep-1600', 1600], ['asleep.jpg', 'asleep-900', 900],
  ['eye.jpg', 'eye-1600', 1600], ['eye.jpg', 'eye-900', 900],
  ['page404.jpg', 'page404-1600', 1600], ['page404.jpg', 'page404-900', 900],
  // the ledger's bands: the same photographs with the ear tag blank, so no page shows another goat's ID
  ['hero-blank.jpg', 'hero-blank-2560', 2560], ['hero-blank.jpg', 'hero-blank-1600', 1600],
  ['fence-blank.jpg', 'fence-blank-2400', 2400], ['fence-blank.jpg', 'fence-blank-1200', 1200],
  ['asleep-blank.jpg', 'asleep-blank-1600', 1600], ['asleep-blank.jpg', 'asleep-blank-900', 900],
];

// The fence's foreground (goat, gate, sign, letter) keyed off the cobalt backdrop, for type set behind the gate.
for (const w of [2400, 1200]) {
  const input = join(SRC, 'fence-cut.png'), out = join(OUT, `fence-cut-${w}.webp`);
  if (existsSync(input) && (force || !existsSync(out))) ff(['-i', input, '-vf', `scale=${w}:-2:flags=lanczos`, '-c:v', 'libwebp', '-quality', '82', '-pix_fmt', 'yuva420p', out]);
  if (existsSync(out)) console.log(`fence-cut-${w}: webp ${kb(out)}`);
}
for (const [src, name, w] of STILLS) {
  const input = join(SRC, src);
  if (!existsSync(input)) { console.log(`skip ${name}: no ${input}`); continue; }
  const scale = `scale=${w}:-2:flags=lanczos`;
  const avif = join(OUT, `${name}.avif`), webp = join(OUT, `${name}.webp`);
  if (force || !existsSync(avif)) ff(['-i', input, '-vf', `${scale},format=yuv420p`, '-frames:v', '1', '-c:v', 'libaom-av1', '-still-picture', '1', '-crf', '32', '-b:v', '0', '-cpu-used', '6', avif]);
  if (force || !existsSync(webp)) ff(['-i', input, '-vf', scale, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '80', webp]);
  console.log(`${name}: avif ${kb(avif)}, webp ${kb(webp)}`);
}

/** [source, output name, width, crf] for each loop. */
const LOOPS: [string, string, number, number][] = [
  ['hero-loop.mp4', 'hero-loop', 1920, 26], ['portrait-loop.mp4', 'portrait-loop', 720, 27],
  ['fence-loop.mp4', 'fence-loop', 1600, 27], ['herd-loop.mp4', 'herd-loop', 1600, 27],
  ['asleep-loop.mp4', 'asleep-loop', 1280, 27], ['hills-loop.mp4', 'hills-loop', 1600, 27],
];
for (const [src, name, w, crf] of LOOPS) {
  const input = join(SRC, src);
  if (!existsSync(input)) { console.log(`skip ${name}: no ${input}`); continue; }
  const mp4 = join(OUT, `${name}.mp4`), webm = join(OUT, `${name}.webm`);
  const vf = `scale=${w}:-2:flags=lanczos,format=yuv420p`;
  const color = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
  if (force || !existsSync(mp4)) ff(['-i', input, '-an', '-vf', vf, '-c:v', 'libx264', '-preset', 'slow', '-profile:v', 'high', '-crf', String(crf), '-g', '48', ...color, '-movflags', '+faststart', mp4]);
  if (force || !existsSync(webm)) ff(['-i', input, '-an', '-vf', vf, '-c:v', 'libvpx-vp9', '-crf', String(crf + 8), '-b:v', '0', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2', ...color, webm]);
  console.log(`${name}: mp4 ${kb(mp4)}, webm ${kb(webm)}`);
}
