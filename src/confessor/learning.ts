// It learns from your edits, under your approval. When an owner answers a draft with changes instead of
// AMEN, that instruction is kept (Pinecone, the owner's own namespace) as a standing preference; their next
// sins are drafted with it, and "I have eaten it." says so. Nothing is learned without the owner writing it,
// and nothing one owner wrote reaches another owner's draft. The public ledger sees counts, never the words.
import * as memory from '../shared/memory.ts';
import { kvGet, kvSet, logEvent, type Sin } from './db.ts';

const err = (e: unknown) => String(e).slice(0, 160);

/** At birth: the owner's standing preferences for this sin (at most 3). The ledger records only how many. */
export async function recallPreferences(sin: Sin): Promise<string[]> {
  try {
    const prefs = (await memory.preferences(sin.owner, sin.kind ?? 'other', sin.counterparty_domain ?? '', sin.ask ?? '')).map(p => p.text);
    if (prefs.length && !kvGet(`prefs:${sin.id}`)) logEvent(sin.id, 'learned', { count: prefs.length });
    if (prefs.length) kvSet(`prefs:${sin.id}`, JSON.stringify(prefs));
    return prefs;
  } catch (e) {
    logEvent(sin.id, 'preferences_unavailable', { error: err(e) });
    return [];
  }
}

/** The preferences this sin was born with, for the owner's email. */
export function preferencesFor(sin: Sin): string[] {
  return JSON.parse(kvGet(`prefs:${sin.id}`) ?? '[]') as string[];
}

/** The owner answered a draft with changes: keep their words as a standing preference for their next sins.
 *  An answer to a question the sin asked is about that one reply, so it is not kept. Never throws. */
export async function learnFromEdit(sin: Sin, said: string): Promise<void> {
  if (sin.state !== 'drafted') return;
  const text = said.replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!text) return;
  const n = Number(kvGet(`prefn:${sin.id}`) ?? 0) + 1;
  try {
    await memory.rememberPreference({ id: `${sin.id}-pref-${n}`, owner: sin.owner, kind: sin.kind ?? 'other', domain: sin.counterparty_domain ?? '', text });
    kvSet(`prefn:${sin.id}`, String(n));
    logEvent(sin.id, 'preference_kept', { count: 1 });
  } catch (e) { logEvent(sin.id, 'remember_failed', { as: 'preference', error: err(e) }); }
}
