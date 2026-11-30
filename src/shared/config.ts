// Runtime configuration. Everything a judge could misread is named here once.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Load .env for local runs only. Never on a Sprite (every Sprite has /.sprite; the Confessor and each sin
// also carry SPRITE_NAME_SELF): keys live in the Connectors gateway, not on any disk.
export const onSprite = !!process.env.SPRITE_NAME_SELF || existsSync('/.sprite');
const envFile = join(process.cwd(), '.env');
if (existsSync(envFile) && !onSprite) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && m[1] && process.env[m[1]] === undefined) process.env[m[1]] = (m[2] ?? '').replace(/^["']|["']$/g, '');
  }
}

const bool = (v: string | undefined) => v === '1' || v === 'true';

export const config = {
  /** Local stand-in for the Sprites gateway and every provider. Never on in production. */
  mock: bool(process.env.SIN_MOCK),
  /** Where the Confessor keeps its ledger (on the Sprite's persistent disk in production). */
  dataDir: process.env.SIN_DATA_DIR ?? join(process.cwd(), 'data'),
  port: Number(process.env.PORT ?? 8080),
  /** The public base URL of the Confessor (its Sprite URL or the custom domain). */
  publicUrl: (process.env.PUBLIC_URL ?? 'http://localhost:8080').replace(/\/$/, ''),
  /** The Sprites gateway. Calls from inside a Sprite carry its identity; no key travels. */
  gatewayBase: process.env.SPRITES_GATEWAY ?? 'https://api.sprites.dev/v1/gateway',
  /** Inboxes (AgentMail inbox ids, which are also the addresses). */
  inbox: process.env.SIN_INBOX ?? 'eat@agentmail.to',
  practiceInbox: process.env.PRACTICE_INBOX ?? 'overbook-air@agentmail.to',
  /** The witness: a third inbox we run that plays the owner, so anyone can watch a practice sin live. */
  witnessInbox: process.env.WITNESS_INBOX ?? 'witness@agentmail.to',
  /** Sprites API (used by the Confessor only, to make and unmake sins). */
  spritesApi: process.env.SPRITES_API ?? 'https://api.sprites.dev',
  spritesToken: process.env.SPRITES_TOKEN ?? '',
  /** Prefix that every sin's Sprite name starts with; connectors grant by it. */
  sinPrefix: 'sin-',
  /** Models. Open models on Ollama Cloud write; Jev decides. */
  writerModels: (process.env.WRITER_MODELS ?? 'kimi-k3,glm-5.3,deepseek-v4.1-flash').split(','),
  /** reasoning_effort for the writers (none|low|medium|high). Measured on Ollama Cloud: with none, all three
   *  answer fully in about half the tokens; without it glm-5.3 spent a 600-token budget on reasoning. */
  writerReasoning: process.env.WRITER_REASONING ?? 'none',
  jevModel: process.env.JEV_MODEL ?? 'jev-latest',
  /** Ollama's own System One decision models, used if TypeSafe is unavailable. */
  jevFallbackModels: (process.env.JEV_FALLBACK ?? 'clef').split(','),
  /** Apify Actor that fetches a counterparty's policy page as text. */
  // Our own Actor, Policy Finder (actors/policy-finder): the counterparty's own policy, bounded and defanged.
  policyActor: process.env.POLICY_ACTOR ?? 'maturer_quantity~policy-finder',
  /** Judges' lane. */
  quotaSinsPerDay: Number(process.env.QUOTA_SINS_PER_DAY ?? 5),
  quotaPracticePerDay: Number(process.env.QUOTA_PRACTICE_PER_DAY ?? 3),
  /** All sins, everyone together, per UTC day: the spend cap in sin form. */
  globalSinsPerDay: Number(process.env.GLOBAL_SINS_PER_DAY ?? 80),
  /** Practice sins for everyone together, per UTC day. */
  globalPracticePerDay: Number(process.env.GLOBAL_PRACTICE_PER_DAY ?? 60),
  /** Watched practice sins (the witness plays the owner) for everyone together, per UTC day. */
  globalWatchPerDay: Number(process.env.GLOBAL_WATCH_PER_DAY ?? (process.env.SIN_MOCK === '1' ? 40 : 8)), // live: a watched arc sends ~10 emails and the mail plan allows 100 a day
  /** Sins holding a Sprite at once: Fly's Free plan allows 3 Sprites, one of them the Confessor's. */
  maxOpenSins: Number(process.env.MAX_OPEN_SINS ?? (process.env.SIN_MOCK === '1' ? 50 : 2)), // the stand-in has no plan cap
  /** Once this many emails have left today, no new practice sin or watch starts: the rest of the mail plan's
   *  100 a day is kept for real forwards (a watched arc sends about ten; a real sin two or three). */
  practiceSendCeiling: Number(process.env.PRACTICE_SEND_CEILING ?? (process.env.SIN_MOCK === '1' ? 10_000 : 60)),
  /** A practice sin gives its Sprite back after this long. */
  practiceTtlMs: Number(process.env.PRACTICE_TTL_MS ?? 15 * 60_000),
  /** Overbook Air waits this long before its concession, so the goat's computer is idle long enough to sleep
   *  (Fly.io pauses a Sprite after "about 30 seconds" idle, docs.fly.io/sprites/concepts/lifecycle) and the ledger
   *  can show it, read from the Sprites API. The stand-in delivers at once and needs no pause. */
  practicePauseMs: Number(process.env.PRACTICE_PAUSE_MS ?? (process.env.SIN_MOCK === '1' ? 0 : 55_000)),
  /** A message whose routing failed is tried again this long after the failure (times the attempt), by a sweep the
   *  Confessor schedules itself: no doorbell rings for a message we have already been told about. 0 schedules
   *  nothing (the stand-in's tests drive every sweep themselves). */
  routeRetryMs: Number(process.env.ROUTE_RETRY_MS ?? (process.env.SIN_MOCK === '1' ? 0 : 5_000)),
  /** "Hijack it yourself": watches with a visitor's own text, per client address per UTC day, and its length. */
  hijacksPerClientPerDay: Number(process.env.HIJACKS_PER_CLIENT_PER_DAY ?? 3),
  hijackMaxChars: 600,
  /** People in CC who join a sin's household (so a forward can't turn Scapegoat into a mailing list). */
  maxCoOwners: Number(process.env.MAX_CO_OWNERS ?? 5),
  /** Thresholds the code routes on (Jev answers with probabilities; these decide). */
  thresholds: {
    hijack: 0.5,        // probability that a reply is an instruction aimed at the agent
    autoHijackMax: 0.2, // above this, even a confident push-back goes to the owner before anything is sent
    actAlone: 0.8,      // confidence needed to answer the other side without asking the owner
    resolved: 0.85,     // probability needed to call a sin absolved
    isSin: 0.4,         // below this, intake asks "eat it anyway?"
    personalDataAlone: 0.3, // at or above this chance that they ask for personal data, nothing goes out without the owner
    personalDataAsk: 0.7,   // at or above this, the sin asks the owner what to tell them
  },
};

/** Where a sin keeps its brief, its inbox, its events and its proposal, on its own disk. The home directory,
 *  which Fly's docs give to you ("put your stuff here"), so the sin's own process can always write there. */
export const WORK = '/home/sprite/work';

export type Config = typeof config;
