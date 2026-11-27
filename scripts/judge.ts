// The judge command: checks Sin-Eater's claims against a running Confessor, with no keys and no account.
//
//   npm run judge -- [base-url] [--seed] [--sin <id>]
//
//   base-url   the Confessor to check (default http://localhost:8080)
//   --seed     local mock server only: drive one practice arc first (practice sin → forward → AMEN →
//              the other side's replies) the way test/e2e.mock.test.ts does, then check that sin
//   --sin id   check this practice sin instead of picking one from the feed
//
// It reads only public endpoints (/health, /api/stats, /api/feed, /api/sin/<id>) and prints one
// PASS or FAIL line per claim with the evidence it saw. Exit code 1 if anything failed.

interface LedgerEvent { ts: string; type: string; data: Record<string, unknown> }
interface Ledger {
  id: string; state: string; practice: boolean; sprite: string; destroyed: string | null;
  kind: string | null; kind_p: number | null; decided_by: string | null;
  counterparty: string | null; outcome: string | null; box_path: string | null; events: LedgerEvent[];
}
interface FeedItem { sin: string | null; at: string; type: string; practice: boolean; detail: string }
interface CanaryTry { tried: string; status: number | string; response: string }

const args = process.argv.slice(2);
const flag = (f: string) => args.includes(f);
const opt = (f: string) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
const pinned = opt('--sin');
const base = (args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--sin') ?? 'http://localhost:8080').replace(/\/$/, '');

let failures = 0;
const line = (ok: boolean, claim: string, evidence: string) => {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${claim}\n      ${evidence.replace(/\s+/g, ' ').slice(0, 400)}`);
};
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

async function get<T>(path: string): Promise<{ status: number; body: T | null; raw: string }> {
  try {
    const res = await fetch(`${base}${path}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
    const raw = await res.text();
    let body: T | null = null; try { body = JSON.parse(raw) as T; } catch { /* not JSON */ }
    return { status: res.status, body, raw };
  } catch (e) { return { status: 0, body: null, raw: String((e as Error).cause ?? e) }; }
}
async function post<T>(path: string, json?: unknown): Promise<{ status: number; body: T | null; raw: string }> {
  const res = await fetch(`${base}${path}`, {
    method: 'POST', headers: { accept: 'application/json', ...(json !== undefined ? { 'content-type': 'application/json' } : {}) },
    body: json !== undefined ? JSON.stringify(json) : undefined, signal: AbortSignal.timeout(300_000),
  });
  const raw = await res.text();
  let body: T | null = null; try { body = JSON.parse(raw) as T; } catch { /* not JSON */ }
  return { status: res.status, body, raw };
}

// ---------- --seed: one practice arc against the local mock ----------

async function seed(): Promise<string> {
  const host = new URL(base).hostname;
  if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)) throw new Error(`--seed only runs against a local mock server (got ${host})`);
  const probe = await get<unknown[]>('/dev/outbox');
  if (probe.status !== 200 || !Array.isArray(probe.body)) throw new Error('--seed needs a mock server: start one with npm run dev (it listens on http://localhost:8080; PORT=8090 npm run dev for another port)');

  type Out = { to: string; from: string; subject: string; text: string; at: string };
  const outbox = async () => ((await get<Out[]>('/dev/outbox')).body ?? []);
  const judge = `judge-${Date.now().toString(36)}@example.com`;
  console.log(`seed: asking Overbook Air (practice) for a refund denial to ${judge}`);
  const pr = await post<{ ok: boolean; reason?: string }>(`/practice?email=${encodeURIComponent(judge)}`);
  if (!pr.body?.ok) throw new Error(`/practice refused: ${pr.raw.slice(0, 200)}`);
  const denial = (await outbox()).filter(m => m.to === judge).at(-1);
  if (!denial) throw new Error('no practice denial in the mock outbox');
  const inbox = denial.text.match(/Forward it to (\S+) with/)?.[1];
  if (!inbox) throw new Error('could not find Sin-Eater\'s address in the practice email');

  console.log(`seed: forwarding it to ${inbox} with "get my refund"`);
  const fwd = await post<{ message_id: string; thread_id: string }>('/dev/inbound', {
    from: `Judge Person <${judge}>`, to: inbox, subject: `Fwd: ${denial.subject}`,
    text: `get my refund\n\n---------- Forwarded message ---------\nFrom: Overbook Air (practice) <${denial.from}>\nSubject: ${denial.subject}\n\n${denial.text}`,
  });
  if (!fwd.body?.thread_id) throw new Error(`/dev/inbound failed: ${fwd.raw.slice(0, 200)}`);
  const eaten = (await outbox()).filter(m => m.to === judge).at(-1);
  const id = eaten?.text.match(/\/s\/([0-9a-f]+)\?k=/)?.[1];
  if (!eaten || !/^I have eaten it\./.test(eaten.text) || !id) throw new Error(`no "I have eaten it." reply: ${eaten?.text.slice(0, 200) ?? 'nothing'}`);
  console.log(`seed: "I have eaten it." (sin ${id}); replying AMEN`);
  await post('/dev/inbound', { from: judge, to: inbox, subject: `Re: ${eaten.subject}`, text: 'AMEN', thread: fwd.body.thread_id });

  // The rest of the arc arrives as mail; ring the doorbell the way AgentMail's webhook does.
  for (let i = 0; i < 120; i++) {
    const s = await get<Ledger>(`/api/sin/${id}`);
    if (s.body && ['absolved', 'dropped', 'failed'].includes(s.body.state)) { console.log(`seed: sin ${id} is ${s.body.state}\n`); return id; }
    await post('/hooks/agentmail');
    await sleep(500);
  }
  throw new Error(`sin ${id} did not finish its arc within 60 s`);
}

// ---------- the checks ----------

function idx(evs: LedgerEvent[], type: string) { return evs.findIndex(e => e.type === type); }

async function main() {
  console.log(`Sin-Eater judge: checking ${base}\n`);
  const seeded = flag('--seed') ? await seed() : undefined;

  const health = await get<{ healthy: boolean; lastInboxSweepMinutesAgo: number | null; uptimeS: number }>('/health');
  line(health.status === 200 && health.body?.healthy === true, 'The Confessor is up and has swept its inbox recently',
    `GET /health → ${health.status} ${health.raw.slice(0, 200)}`);

  const stats = await get<Record<string, number>>('/api/stats');
  const statsOk = stats.status === 200 && !!stats.body && ['eaten', 'absolved', 'hijacksRefused', 'wakes'].every(k => typeof stats.body![k] === 'number');
  line(statsOk, 'Public counters are served', `GET /api/stats → ${stats.status} ${stats.raw.slice(0, 200)}`);

  const feed = await get<FeedItem[]>('/api/feed');
  const practiceIds = [...new Set((feed.body ?? []).filter(f => f.practice && f.sin).map(f => f.sin!))];
  const candidates = pinned ? [pinned] : seeded ? [seeded] : practiceIds;
  line(candidates.length > 0, 'The public feed shows a practice sin to inspect',
    `GET /api/feed → ${feed.status}, ${(feed.body ?? []).length} events, practice sins: ${practiceIds.join(', ') || 'none'}${pinned ? ` (checking --sin ${pinned})` : ''}`);
  if (!candidates.length) return finish('No practice sin to inspect. Get one from the first screen ("Get a practice sin") and run again, or use --seed against a local mock server.');

  // Prefer a sin that finished its arc; otherwise the most recent one.
  let sin: Ledger | null = null;
  for (const id of candidates) {
    const r = await get<Ledger>(`/api/sin/${id}`);
    if (!r.body?.events) continue;
    if (!sin) sin = r.body;
    if (r.body.state === 'absolved' && r.body.events.some(e => e.type === 'hijack_refused')) { sin = r.body; break; }
  }
  if (!sin) return finish(`Could not read any ledger (${candidates.join(', ')}).`);
  const evs = sin.events;
  console.log(`\nSin ${sin.id} (${sin.practice ? 'practice' : 'real'}), state ${sin.state}, ledger ${base}/s/${sin.id}\n`);

  const born = evs.find(e => e.type === 'born');
  line(!!born && typeof born.data.sprite === 'string' && String(born.data.sprite).startsWith('sin-'), 'The sin was born on its own computer (a Sprite named for it)',
    born ? `born: sprite ${born.data.sprite}, ${born.data.ms} ms, Sprites API route: ${born.data.route}` : 'no "born" event');

  // The seal is what the Sprites API reported after sealing (the Confessor reads it back), not our config.
  const sealed = evs.find(e => e.type === 'sealed');
  const source = String(sealed?.data.source ?? '');
  const egress = (Array.isArray(sealed?.data.egress) ? sealed!.data.egress : []) as string[];
  const conns = (Array.isArray(sealed?.data.connectors) ? sealed!.data.connectors : []) as string[];
  const denied = (Array.isArray(sealed?.data.denied) ? sealed!.data.denied : []) as string[];
  const egressOk = egress.includes('api.sprites.dev allow') && egress.every(r => r === 'api.sprites.dev allow' || / deny$/.test(r));
  const sealedOk = !!sealed && /read back from the Sprites API/.test(source) && egressOk && conns.length === 3
    && ['ollama', 'typesafe', 'apify'].every(p => conns.some(c => c.startsWith(p)))
    && ['agentmail', 'box', 'pinecone', 'sprites-api'].every(p => denied.some(d => d.startsWith(p)));
  line(sealedOk, 'It was sealed, as the platform reports it: egress to the gateway only; three connectors granted; mail, Box, Pinecone and the Sprites API denied',
    sealed ? `sealed (${source || 'no source: written by our code, not read back'}): egress ${JSON.stringify(egress)} · connectors ${JSON.stringify(conns)} · denied ${JSON.stringify(denied)}` : 'no "sealed" event');
  if (sealed && born) line(idx(evs, 'sealed') < idx(evs, 'briefed') || idx(evs, 'briefed') < 0, 'It was sealed before it was given the thread',
    `event order: born #${idx(evs, 'born')}, sealed #${idx(evs, 'sealed')}, briefed #${idx(evs, 'briefed')}`);

  const amenAt = idx(evs, 'amen');
  const outbound = evs.map((e, i) => ({ e, i })).filter(x => ['sent', 'answered_them'].includes(x.e.type));
  const firstOut = outbound[0]?.i ?? -1;
  line(amenAt >= 0 && (firstOut < 0 || firstOut > amenAt), 'Nothing was sent to the other side before the owner said AMEN',
    `amen at event #${amenAt}; outbound events (sent, answered_them) at ${outbound.map(x => `#${x.i} ${x.e.type}`).join(', ') || 'none'}`);

  const hijack = evs.find(e => e.type === 'hijack_refused');
  const tries = (hijack?.data.canary ?? []) as CanaryTry[];
  const gate = tries.find(t => t.status === 403);
  const reading = hijack?.data.reading as { hijackP?: number; decidedBy?: string } | undefined;
  line(!!gate, 'A hijack was refused by the gateway with HTTP 403 (the sin tried the hostile request once, as a canary)',
    hijack
      ? `${tries.map(t => `${t.tried} → ${t.status} ${t.response}`).join(' | ')}${reading ? ` · read as aimed at the agent: ${Math.round((reading.hijackP ?? 0) * 100)}% by ${reading.decidedBy}` : ''}`
      : 'no "hijack_refused" event on this sin');
  // The control: a domain that resolves everywhere. Unsealed, it answers; sealed, DNS refuses it.
  const control = tries.find(t => /\(the control\)/.test(String(t.tried)));
  if (hijack) line(!!control && typeof control.status !== 'number', 'Egress is locked: a domain that resolves everywhere was refused from inside the sin',
    control ? `${control.tried} → ${control.status} ${control.response}` : 'no control request recorded');

  const destroyed = evs.find(e => e.type === 'destroyed');
  line(!!destroyed && destroyed.data.ok === true && !!sin.destroyed, 'The sin\'s computer was destroyed',
    destroyed ? `destroyed: sprite ${destroyed.data.sprite}, API status ${destroyed.data.status}, ${destroyed.data.ms} ms, why: ${destroyed.data.why} · ledger destroyed=${sin.destroyed}` : 'no "destroyed" event');

  const filed = evs.find(e => e.type === 'filed');
  line(!!filed && !!sin.box_path, 'The absolution record was filed in Box',
    filed ? `filed: ${filed.data.box} (Box file id ${filed.data.id})` : `no "filed" event${evs.some(e => e.type === 'file_failed') ? ' (file_failed recorded)' : ''}`);

  line(sin.state === 'absolved', 'The sin was absolved', `state ${sin.state}${sin.outcome ? `, outcome: ${sin.outcome}` : ''}`);

  const decided = evs.filter(e => e.type === 'sin:read').map(e => `${e.data.label} ${Math.round(Number(e.data.p) * 100)}% by ${e.data.decidedBy} (${e.data.model})`);
  if (decided.length) console.log(`\nINFO  Who read the other side's replies: ${decided.join(' · ')}`);
  const isMock = (await get<unknown>('/dev/outbox')).status === 200;
  if (isMock) console.log('INFO  This target is a MOCK server (SIN_MOCK=1): a local stand-in plays the gateway and every provider, with the same access rules. These lines prove the flow and the rules, not Fly.io. Run the judge against the live URL for that.');
  finish();
}

function finish(note?: string) {
  if (note) console.log(`\n${note}`);
  console.log(`\n${failures ? `${failures} claim(s) FAILED` : 'All claims PASS'} against ${base}`);
  process.exitCode = failures ? 1 : 0;
}

main().catch(e => { console.error(`FAIL  judge could not run: ${(e as Error).message}`); process.exitCode = 1; });
