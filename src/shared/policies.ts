// The access rules, written once. scripts/setup.ts puts exactly these on Fly.io's connectors and the
// sins' network policy; the local stand-in (mock.ts) enforces exactly these; and the Confessor reads the
// live ones back from the Sprites API after sealing each sin and interprets them with grants() below,
// so the ledger shows what the platform holds, not what this file says.
import { config } from './config.ts';

/** Fly.io's AccessPolicy for a connector (openapi: components.schemas.AccessPolicy). */
export interface AccessPolicy { allow_all?: boolean; name_prefix?: string; sprite_labels?: string[]; allowed_endpoints?: string[]; blocked_endpoints?: string[] }
export interface NetworkRule { domain?: string; action?: string; include?: string }

/** The Confessor's Sprite name. Sins are `sin-<6 hex>-x`, so they can never match this prefix. */
export const CONFESSOR = 'sin-confessor';

/** Who may use which connector, and which paths. Connectors deny every Sprite that no rule names. */
export const CONNECTOR_POLICIES: Record<string, AccessPolicy> = {
  agentmail: { name_prefix: CONFESSOR },
  pinecone: { name_prefix: CONFESSOR },
  'pinecone-index': { name_prefix: CONFESSOR }, // the precedent index's own data-plane host (setup.ts registers it)
  box: { name_prefix: CONFESSOR },
  'sprites-api': { name_prefix: CONFESSOR, allowed_endpoints: ['/v1/sprites*', '/v1/oauth/connections'] },
  ollama: { name_prefix: config.sinPrefix, allowed_endpoints: ['/v1/chat/completions', '/v1/systemone'] },
  typesafe: { name_prefix: config.sinPrefix, allowed_endpoints: ['/v1/systemone'] },
  // Start a run of our one Actor, and read a run's dataset (Fly's Apify connector refuses the run-sync shortcut).
  apify: { name_prefix: config.sinPrefix, allowed_endpoints: [`/v2/actors/${config.policyActor}/runs`, '/v2/datasets/*'] },
};

/** A sin's egress: the gateway and nothing else. Anything unlisted gets DNS REFUSED; the `*` deny says so explicitly. */
export const SIN_EGRESS: NetworkRule[] = [{ domain: 'api.sprites.dev', action: 'allow' }, { domain: '*', action: 'deny' }];

/** Does this policy let a Sprite with this name (and labels) use the connector at all? Default: no.
 *  Fly.io (docs/sprites/concepts/connectors): allow-all overrides; name prefix and labels can be combined,
 *  and then both must match; a policy that names neither refuses every Sprite. */
export function grants(p: AccessPolicy | undefined, sprite: string, labels: string[] = []): boolean {
  if (!p) return false;
  if (p.allow_all) return true;
  const byName = !!p.name_prefix, byLabel = !!p.sprite_labels?.length;
  if (!byName && !byLabel) return false;
  return (!byName || sprite.startsWith(p.name_prefix!)) && (!byLabel || p.sprite_labels!.some(l => labels.includes(l)));
}

/** Does this policy let a request to this path through? `*` at the end of a pattern matches any suffix. */
export function pathAllowed(p: AccessPolicy, path: string): boolean {
  const bare = path.split('?')[0]!;
  const hit = (e: string) => (e.endsWith('*') ? bare.startsWith(e.slice(0, -1)) : bare === e);
  if (p.blocked_endpoints?.some(hit)) return false;
  return !p.allowed_endpoints?.length || p.allowed_endpoints.some(hit);
}

/** Can a Sprite under these egress rules resolve this host? Exact beats `*.domain` beats `*`; no rules means open. */
export function egressAllows(rules: NetworkRule[] | undefined, host: string): boolean {
  const domainRules = (rules ?? []).filter(r => r.domain);
  if (!domainRules.length) return true;
  const exact = domainRules.find(r => r.domain === host);
  if (exact) return exact.action === 'allow';
  const wild = domainRules.filter(r => r.domain!.startsWith('*.') && host.endsWith(r.domain!.slice(1))).sort((a, b) => b.domain!.length - a.domain!.length)[0];
  if (wild) return wild.action === 'allow';
  const all = domainRules.find(r => r.domain === '*');
  return all ? all.action === 'allow' : false; // an allowlist: unlisted hosts are refused
}
