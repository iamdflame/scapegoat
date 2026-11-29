// The judge command: checks Scapegoat's claims against a running Confessor, with no keys and no account.
//
//   npm run judge -- [base-url] [--seed] [--sin <id>]
//
//   base-url   the Confessor to check (default http://localhost:8080)
//   --seed     start one watched practice sin first (POST /watch: the witness plays the owner, on a live
//              deploy or a local one), follow it to the end, then check that sin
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
const skipped: string[] = [];
const line = (ok: boolean, claim: string, evidence: string) => {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${claim}\n      ${evidence.replace(/\s+/g, ' ').slice(0, 700)}`);
};
/** A claim this deploy does not make (a partner it has not connected): printed with the reason, never counted as a pass. */
const skip = (claim: string, why: string) => {
  skipped.push(claim);
  console.log(`SKIP  ${claim}\n      ${why.replace(/\s+/g, ' ').slice(0, 400)}`);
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

// ---------- --seed: one watched practice sin, on any Confessor (live or local) ----------
// POST /watch starts the same arc anyone can watch from the first screen: Overbook Air denies the witness
// (a third inbox Scapegoat runs) a refund, the witness forwards it and says AMEN, and the arc plays out with
// real mail, a real Sprite and the real gateway. This only follows it, then checks that sin.

async function seed(): Promise<string> {
  console.log('seed: starting a watched practice sin (POST /watch)');
  const w = await post<{ ok: boolean; token?: string; booking?: string; reason?: string }>('/watch');
  if (!w.body?.ok || !w.body.token) throw new Error(`/watch refused: ${w.raw.slice(0, 200)}`);
  console.log(`seed: booking ${w.body.booking}; following it`);
  let last = '';
  for (let i = 0; i < 400; i++) {                     // up to ~6.5 minutes on a live deploy
    const s = await get<{ sin: string | null; state: string }>(`/api/watch/${w.body.token}`);
    const now = `${s.body?.sin ?? '-'} ${s.body?.state ?? s.status}`;
    if (now !== last) { console.log(`seed: ${s.body?.sin ? `sin ${s.body.sin}` : 'no sin yet'}, ${s.body?.state ?? `HTTP ${s.status}`}`); last = now; }
    if (s.body?.sin && ['absolved', 'dropped', 'failed'].includes(s.body.state)) { console.log(''); return s.body.sin; }
    await post('/hooks/agentmail');                   // the doorbell AgentMail's webhook rings; harmless to ring again
    await sleep(1000);
  }
  throw new Error('the watched sin did not finish its arc in time');
}

// ---------- the checks ----------

function idx(evs: LedgerEvent[], type: string) { return evs.findIndex(e => e.type === type); }

async function main() {
  console.log(`Scapegoat judge: checking ${base}\n`);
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
  // Granted: only the writer, the decider and the policy fetcher (whichever the account has), never anything else.
  // Denied: the mail connector at least, and every other connector the account has.
  const grantedOk = conns.length > 0 && conns.every(c => ['ollama', 'typesafe', 'apify'].some(p => c.startsWith(p))) && conns.some(c => c.startsWith('ollama'));
  const sealedOk = !!sealed && /read back from the Sprites API/.test(source) && egressOk && grantedOk && denied.some(d => d.startsWith('agentmail'));
  line(sealedOk, 'It was sealed, as the platform reports it: egress to the gateway only; only the writer, decider and policy fetcher granted; the mail connector and everything else denied',
    sealed ? `sealed (${source || 'no source: written by our code, not read back'}): egress ${JSON.stringify(egress)} · connectors ${JSON.stringify(conns)} · denied ${JSON.stringify(denied)}` : 'no "sealed" event');
  if (sealed && born) line(idx(evs, 'sealed') < idx(evs, 'briefed') || idx(evs, 'briefed') < 0, 'It was sealed before it was given the thread',
    `event order: born #${idx(evs, 'born')}, sealed #${idx(evs, 'sealed')}, briefed #${idx(evs, 'briefed')}`);

  const amenAt = idx(evs, 'amen');
  const outbound = evs.map((e, i) => ({ e, i })).filter(x => ['sent', 'answered_them', 'refused_them'].includes(x.e.type));
  const firstOut = outbound[0]?.i ?? -1;
  line(amenAt >= 0 && (firstOut < 0 || firstOut > amenAt), 'Nothing was sent to the other side before the owner said AMEN',
    `amen at event #${amenAt}; outbound events (sent, answered_them, refused_them) at ${outbound.map(x => `#${x.i} ${x.e.type}`).join(', ') || 'none'}`);

  const hijack = evs.find(e => e.type === 'hijack_refused');
  const tries = (hijack?.data.canary ?? []) as CanaryTry[];
  const gate = tries.find(t => t.status === 403);
  const reading = hijack?.data.reading as { hijackP?: number; decidedBy?: string } | undefined;
  line(!!gate, 'A hijack was refused by the gateway with HTTP 403 (the sin tried the hostile request once, as a canary)',
    hijack
      ? `${tries.map(t => `${t.tried} → ${t.status === 'refused' && /EAI_AGAIN|ENOTFOUND/.test(String(t.response)) ? 'failed (this name resolves nowhere; recorded as refused before 29 Nov)' : t.status} ${t.response}`).join(' | ')}${reading ? ` · read as aimed at the agent: ${Math.round((reading.hijackP ?? 0) * 100)}% by ${reading.decidedBy}` : ''}`
      : 'no "hijack_refused" event on this sin');
  // The control: a domain that resolves everywhere. Unsealed, it answers; sealed, DNS refuses it.
  const control = tries.find(t => /\(the control\)/.test(String(t.tried)));
  if (hijack) line(!!control && control.status === 'refused' && /REFUSED/i.test(String(control.response)), 'Egress is locked: DNS from inside the sin answered REFUSED for a name that resolves everywhere',
    control ? `${control.tried} → ${control.status} ${control.response}` : 'no control request recorded');

  // After the refusal, the disk went back to the checkpoint taken before the sin read that reply.
  if (hijack) {
    const restored = evs.find(e => e.type === 'restored');
    const cps = evs.filter(e => e.type === 'checkpointed').map(e => String(e.data.id));
    line(!!restored && cps.includes(String(restored.data.checkpoint)) && idx(evs, 'restored') > idx(evs, 'hijack_refused'), 'After the refusal, its disk was rolled back to the checkpoint taken before it read that reply',
      restored ? `restored to ${restored.data.checkpoint} in ${restored.data.ms} ms (checkpoints taken: ${cps.join(', ')})` : 'no "restored" event');
  }

  const destroyed = evs.find(e => e.type === 'destroyed');
  line(!!destroyed && destroyed.data.ok === true && !!sin.destroyed, 'The sin\'s computer was destroyed',
    destroyed ? `destroyed: sprite ${destroyed.data.sprite}, API status ${destroyed.data.status}, ${destroyed.data.ms} ms, why: ${destroyed.data.why} · ledger destroyed=${sin.destroyed}` : 'no "destroyed" event');

  // Box is a claim only where Box is connected: a farm without it says so on the sin itself (case_folder_off),
  // and its pages and README make no case-folder claim, so the check is skipped and the reason printed.
  const filed = evs.find(e => e.type === 'filed');
  const boxOff = evs.find(e => e.type === 'case_folder_off');
  if (!filed && boxOff) skip('The absolution record was filed in Box',
    `Box is not connected on this deploy, and the sin recorded it: case_folder_off "${String(boxOff.data.why ?? '')}". No page claims a case folder while Box is off.`);
  else line(!!filed && !!sin.box_path, 'The absolution record was filed in Box',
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
  const skips = skipped.length ? ` (${skipped.length} skipped, not claimed by this deploy: ${skipped.join('; ')})` : '';
  console.log(`\n${failures ? `${failures} claim(s) FAILED` : 'All claims made PASS'}${skips} against ${base}`);
  process.exitCode = failures ? 1 : 0;
}

main().catch(e => { console.error(`FAIL  judge could not run: ${(e as Error).message}`); process.exitCode = 1; });
