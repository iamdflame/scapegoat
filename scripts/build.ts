// Build the two programs that run on Fly.io Sprites as single dependency-free files:
//   dist/sin.mjs        the sin (runs on any Node with fetch; no keys, no deps)
//   dist/confessor.mjs  the Confessor (Node 22.5+ for node:sqlite)
import { build } from 'esbuild';
import { mkdirSync, statSync } from 'node:fs';

mkdirSync('dist', { recursive: true });
const common = { bundle: true, platform: 'node' as const, format: 'esm' as const, sourcemap: false, legalComments: 'none' as const,
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } };

await build({ ...common, entryPoints: ['src/sin/main.ts'], outfile: 'dist/sin.mjs', target: 'node20' });
await build({ ...common, entryPoints: ['src/confessor/server.ts'], outfile: 'dist/confessor.mjs', target: 'node22', external: ['node:sqlite'] });

for (const f of ['dist/sin.mjs', 'dist/confessor.mjs']) console.log(`${f} ${(statSync(f).size / 1024).toFixed(1)} KB`);
