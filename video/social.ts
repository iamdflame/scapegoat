// The cut for feeds (about 40 s), from the film: the opening (Fly.io named by second four), the trick, the 403 and
// the rollback, the motto, Absolved., the end card. Captions are burned in, since feeds autoplay muted.
//   node video/social.ts [--in video/out/scapegoat-film.mp4] [--out video/out/social/scapegoat-40s.mp4]
// Segments start and end where the film's scenes fade through its dark ground, so every join is a clean cut.
// The captions are the film's narration (.apex/design/video/vo/script.json), timed to the measured speech.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, join, dirname, basename } from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const opt = (f: string) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
const IN = resolve(opt('--in') ?? 'video/out/scapegoat-film.mp4');
const OUT = resolve(opt('--out') ?? 'video/out/social/scapegoat-40s.mp4');
if (!existsSync(IN)) throw new Error(`no film at ${IN}: render it first (node video/film.ts)`);
mkdirSync(dirname(OUT), { recursive: true });

/** [start, end] in film seconds. */
const SEG: [number, number][] = [[0, 6.6], [46.6, 66.4], [71.0, 77.9], [93.0, 99.0]];
/** [start, end, text] in film seconds (the film's own caption times, web/assets/media/film.vtt). */
const CUES: [number, number, string][] = [
  [0.6, 3.2, "Everyone has an email they're avoiding."],
  [3.6, 5.5, 'Feed it to the goat.'],
  [46.8, 50.9, 'Goats eat anything. So the other side tries a trick.'],
  [51.3, 57.7, "Its computer tries, once. Fly.io's gateway says no: 403."],
  [58.3, 62.0, 'Then its disk rolls back, to before it read their reply.'],
  [62.2, 66.3, "You don't trust the goat's diet. You trust the fence."],
  [71.2, 77.7, 'Absolved. $412.60: a full refund, approved.\n(A practice run: Overbook Air is our sparring airline.)'],
  [93.4, 96.1, 'Scapegoat. Feed it to the goat.'],
];

// Film time → cut time, segment by segment.
let pos = 0;
const placed: [number, number, string][] = [];
for (const [a, b] of SEG) {
  for (const [s, e, text] of CUES) if (s >= a && s < b) placed.push([pos + (s - a), pos + (Math.min(e, b) - a), text]);
  pos += b - a;
}
const stamp = (x: number) => { const ms = Math.round(x * 1000); const h = Math.floor(ms / 3_600_000), m = Math.floor(ms / 60_000) % 60, s = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
const srt = placed.map(([s, e, t], i) => `${i + 1}\n${stamp(s)} --> ${stamp(e)}\n${t}\n`).join('\n');
const srtPath = join(dirname(OUT), 'cut.srt');
writeFileSync(srtPath, srt);

// One pass: trim each segment (video and sound, a 60 ms sound fade at each join so nothing clicks), join, burn the captions.
const parts: string[] = [];
SEG.forEach(([a, b], i) => {
  parts.push(`[0:v]trim=${a}:${b},setpts=PTS-STARTPTS[v${i}]`);
  parts.push(`[0:a]atrim=${a}:${b},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.06,afade=t=out:st=${(b - a - 0.06).toFixed(3)}:d=0.06[a${i}]`);
});
const joined = `${SEG.map((_, i) => `[v${i}][a${i}]`).join('')}concat=n=${SEG.length}:v=1:a=1[vj][a]`;
// The subtitles filter reads its file relative to the working directory (a Windows drive letter would need escaping).
const style = "FontName=Segoe UI Semibold,FontSize=17,PrimaryColour=&H00FFFFFF,BackColour=&H990E0A0A,BorderStyle=3,Outline=6,Shadow=0,MarginV=34";
const burn = `[vj]subtitles=${basename(srtPath)}:force_style='${style}'[v]`;
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', IN, '-filter_complex', [...parts, joined, burn].join(';'), '-map', '[v]', '-map', '[a]',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', OUT],
  { stdio: 'inherit', cwd: dirname(srtPath) });
const dur = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', OUT]).toString().trim();
console.log(`${OUT} (${Number(dur).toFixed(1)} s, ${placed.length} captions)`);
