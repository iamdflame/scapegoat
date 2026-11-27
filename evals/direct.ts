// Direct mode for the eval runner only: on a laptop there is no Sprites gateway (gateway calls must
// come from inside a Sprite), so the runner calls TypeSafe and Ollama Cloud directly with keys from
// .env. Nothing in src/ changes: src/shared/gateway.ts already honours GW_<PROVIDER> as a base-URL
// override, and this file adds the Authorization header on the way out, the way the gateway would.
// Never used by the product; never runs on a Sprite.

export interface DirectInfo { typesafe: string | null; ollama: string | null }

export function enableDirect(): DirectInfo {
  const tsKey = process.env.TYPESAFE_API_KEY ?? '';
  const olKey = process.env.OLLAMA_API_KEY ?? '';
  const tsBase = (process.env.TYPESAFE_BASE ?? 'https://api.typesafe.ai').replace(/\/$/, '');
  const olBase = (process.env.OLLAMA_BASE ?? 'https://ollama.com').replace(/\/$/, '');
  process.env.GW_TYPESAFE = tsBase;
  process.env.GW_OLLAMA = olBase;

  const original = globalThis.fetch;
  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const key = url.startsWith(tsBase) ? tsKey : url.startsWith(olBase) ? olKey : null;
    if (key === null) return original(input, init);
    // No key for this provider: answer locally as the gateway would for a missing connector, so
    // src/shared/jev.ts falls through to its next decider without a network call.
    if (!key) return new Response(JSON.stringify({ error: 'no key for this provider in .env (eval direct mode)' }), { status: 401, headers: { 'content-type': 'application/json' } });
    const headers = new Headers(init?.headers);
    headers.set('authorization', `Bearer ${key}`);
    return original(input, { ...init, headers });
  };
  return { typesafe: tsKey ? tsBase : null, ollama: olKey ? olBase : null };
}
