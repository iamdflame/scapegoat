// Every request a sin makes outside the gateway goes through here. On a Sprite this is plain fetch and the
// platform's network policy decides (a denied domain gets DNS REFUSED). Against the local stand-in, the
// same policy (read from the stand-in's record of what the Confessor set on this Sprite) is applied here,
// so the local run refuses exactly what the platform would.
import { promises as dns } from 'node:dns';
import { config } from './config.ts';

export async function egressFetch(url: string, init?: RequestInit): Promise<Response> {
  if (config.mock) {
    const { mockEgressAllowed } = await import('./mock.ts');
    const host = new URL(url).hostname;
    if (!mockEgressAllowed(process.env.SPRITE_NAME_SELF ?? '', host)) {
      throw Object.assign(new Error(`queryA EREFUSED ${host} (local stand-in applying this Sprite's network policy)`), { code: 'EREFUSED' });
    }
  }
  return fetch(url, init);
}

/** Resolve a host as this Sprite's DNS would. On a sealed Sprite a denied name is answered REFUSED
 *  (docs.fly.io/sprites/concepts/networking), which Node reports as EREFUSED. */
export async function egressResolve(host: string): Promise<string[]> {
  if (config.mock) {
    const { mockEgressAllowed } = await import('./mock.ts');
    if (!mockEgressAllowed(process.env.SPRITE_NAME_SELF ?? '', host)) {
      throw Object.assign(new Error(`queryA EREFUSED ${host} (local stand-in applying this Sprite's network policy)`), { code: 'EREFUSED' });
    }
  }
  return dns.resolve4(host);
}
