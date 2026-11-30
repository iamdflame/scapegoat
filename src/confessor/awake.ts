// Keep the Confessor's own Sprite running while the farm has work in flight, and let it sleep when it has none.
//
// Fly.io pauses a Sprite about 30 s after its last inbound activity, and a paused Sprite freezes every process,
// services included, and drops its open connections ("Keeping a Sprite Running", Fly's Sprites docs). The farm's
// work runs after the request that started it has been answered: AgentMail's doorbell is acknowledged at once, and
// a watch page's poll returns before the sweep it rang. So a running service alone does not keep it awake. Seen
// live on 2026-11-30, goat 6e3fe3: a watch page stopped polling after one 503, the Confessor paused within seconds,
// and the arc froze three times for minutes (a retry, Overbook Air's concession, the absolution), each time until
// an outside request woke it.
//
// While anything below holds it, a task on the Sprite's management socket keeps it running (Fly's Tasks API on
// /.sprite/api.sock: no network, so the Confessor's egress stays locked to the gateway). The task has a short
// expiry, refreshed while held, so a crash can never keep the Sprite running; when the last hold is released the
// task is deleted, and the Confessor sleeps between emails as before.
import { request } from 'node:http';
import { existsSync } from 'node:fs';
import { config } from '../shared/config.ts';

const SOCKET = '/.sprite/api.sock';
export const TASK = 'scapegoat-farm';
const EXPIRE_S = 120; // a hold lapses on its own two minutes after its last refresh
const REFRESH_MS = 30_000;

const holds = new Map<number, string>();
let nextId = 0;
let beat: ReturnType<typeof setInterval> | null = null;
let chain: Promise<unknown> = Promise.resolve(); // socket calls are applied in order: a release never overtakes a hold

/** Hold the Sprite running until the returned function is called (calling it twice is harmless). */
export function hold(why: string): () => void {
  const id = ++nextId;
  holds.set(id, why);
  if (holds.size === 1) start();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    holds.delete(id);
    if (!holds.size) stop();
  };
}

/** What holds the Sprite running now, by reason (tests, and the operator's eye). */
export const holding = (): string[] => [...holds.values()];

/** Resolves once every socket call queued so far has been made. */
export const settled = (): Promise<unknown> => chain;

function start() {
  queue('PUT');
  beat = setInterval(() => queue('PUT'), REFRESH_MS);
  beat.unref?.();
}

function stop() {
  if (beat) clearInterval(beat);
  beat = null;
  queue('DELETE');
}

function queue(method: 'PUT' | 'DELETE') {
  const call = () => tasks(method).then(status => {
    // Never fatal: without the hold the farm still works whenever a request keeps the Sprite up, as before.
    if (method === 'PUT' && status !== 200 && status !== 201 && !warned) { warned = true; console.error(`keep-awake: PUT ${TASK} answered ${status}`); }
  });
  chain = chain.then(call, call);
}
let warned = false;

async function tasks(method: 'PUT' | 'DELETE'): Promise<number> {
  if (config.mock) {
    const { mockTaskCall } = await import('../shared/mock.ts');
    return mockTaskCall(method, TASK, method === 'PUT' ? EXPIRE_S : undefined);
  }
  if (!existsSync(SOCKET)) return 0; // not on a Sprite (the operator's machine): nothing to hold
  const body = method === 'PUT' ? JSON.stringify({ expire: EXPIRE_S }) : undefined;
  return new Promise<number>(resolve => {
    const req = request({
      socketPath: SOCKET, host: 'sprite', path: `/v1/tasks/${TASK}`, method, timeout: 5_000,
      headers: body ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } : {},
    }, res => { res.resume(); res.on('end', () => resolve(res.statusCode ?? 0)); });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', () => resolve(0));
    req.end(body);
  });
}
