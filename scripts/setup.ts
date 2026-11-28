// One-time setup, run from the operator's machine: connectors with their access policies,
// the two AgentMail inboxes, and the AgentMail doorbell (webhook) to the Confessor's URL.
// Keys are read from .env here and handed to Fly.io's control plane; none is written to a Sprite.
//
//   node scripts/setup.ts            create or update everything
//   node scripts/setup.ts --check    print what exists
//   node scripts/setup.ts --rekey agentmail[,ollama,...]   replace those connectors' keys with the ones in .env now
//
// A connector's key can't be changed in place (the API updates only its access policy), so a re-keyed
// connector is deleted and created again. Setup remembers a short hash of each key it used (never the key),
// so a key changed in .env is noticed on the next run without --rekey.
import { E, sprites, agentmail, loadState, saveState } from './fly.ts';
import { CONNECTOR_POLICIES } from '../src/shared/policies.ts';
import { INDEX, DIM, API_VERSION } from '../src/shared/memory.ts';
import { createHash } from 'node:crypto';

const check = process.argv.includes('--check');
const rekeyArg = process.argv[process.argv.indexOf('--rekey') + 1] ?? '';
const rekey = new Set(process.argv.includes('--rekey') ? rekeyArg.split(',').map(s => s.trim()).filter(Boolean) : []);
const keyHash = (k: string) => createHash('sha256').update(k).digest('hex').slice(0, 12);
const state = loadState();

type Conn = { id: string; provider: string; connection_type?: string; access_policy?: Record<string, unknown>; name?: string };

async function listConnectors(): Promise<Conn[]> {
  const r = await sprites<{ connections?: Conn[] } | Conn[]>('/v1/oauth/connections');
  if (!r.ok) throw new Error(`list connectors ${r.status}: ${r.raw.slice(0, 300)}`);
  return Array.isArray(r.body) ? r.body : (r.body.connections ?? []);
}

/** Who may use what. Sins (sin-<hex>-x) get three endpoints; the Confessor gets mail, files, memory, Sprites. */
// The one table of access rules (src/shared/policies.ts): what this script sets is what the stand-in enforces.
const POLICIES = CONNECTOR_POLICIES;
const KEYS: Record<string, string> = { agentmail: 'AGENTMAIL_API_KEY', ollama: 'OLLAMA_API_KEY', typesafe: 'TYPESAFE_API_KEY', pinecone: 'PINECONE_API_KEY', apify: 'APIFY_TOKEN' };
const PROVIDER_ALIASES: Record<string, string[]> = { typesafe: ['typesafe', 'typesafeai', 'typesafe_ai'], ollama: ['ollama', 'ollama_cloud'], agentmail: ['agentmail'], pinecone: ['pinecone'], apify: ['apify'] };

async function ensureApiKeyConnector(name: string, existing: Conn[]) {
  let have = existing.find(c => PROVIDER_ALIASES[name]!.includes(c.provider));
  const policy = POLICIES[name]!;
  const current = E(KEYS[name]!, false);
  const known = (state.keyHashes ?? {})[name] as string | undefined;
  if (have && current && !check && (rekey.has(name) || (known && known !== keyHash(current)))) {
    const d = await sprites(`/v1/oauth/connections/${have.id}`, { method: 'DELETE' });
    console.log(`${d.ok ? '↻' : '✗'} ${name} connector ${have.id}: ${d.ok ? 'removed, to be created again with the key now in .env' : `could not remove (${d.status} ${d.raw.slice(0, 160)})`}`);
    if (d.ok) have = undefined;
  }
  if (have) {
    if (check) return console.log(`✓ ${name} connector ${have.id} policy ${JSON.stringify(have.access_policy)}`);
    const u = await sprites(`/v1/oauth/connections/${have.id}`, { method: 'PUT', json: { access_policy: policy } });
    console.log(`${u.ok ? '✓' : '✗'} ${name} connector ${have.id}: policy set ${u.ok ? '' : u.raw.slice(0, 200)}`);
    state.connectors = { ...(state.connectors ?? {}), [name]: have.id };
    // First sighting: assume it holds the key now in .env, so a later change to .env is noticed.
    if (current && !known) state.keyHashes = { ...(state.keyHashes ?? {}), [name]: keyHash(current) };
    return;
  }
  const key = E(KEYS[name]!, name !== 'typesafe');
  if (!key) { console.log(`- ${name}: no key in .env, skipped (Jev will fall back to Ollama's decision models)`); return; }
  if (check) return console.log(`✗ ${name}: missing`);
  for (const provider of PROVIDER_ALIASES[name]!) {
    const r = await sprites<{ connection?: Conn }>('/v1/oauth/connections/api_key', { json: { provider, api_key: key, access_policy: policy } });
    if (r.ok) { const id = r.body.connection?.id ?? ''; console.log(`✓ ${name} connector created ${id}`); state.connectors = { ...(state.connectors ?? {}), [name]: id }; state.keyHashes = { ...(state.keyHashes ?? {}), [name]: keyHash(key) }; return; }
    console.log(`  ${name} as "${provider}": ${r.status} ${r.raw.slice(0, 200)}`);
  }
  console.log(`✗ ${name}: could not create; add it in the Fly dashboard (Sprites → Connectors) and re-run`);
}

async function ensureSpritesApiConnector(existing: Conn[]) {
  const have = existing.find(c => c.name === 'sprites-api' || (c.connection_type === 'api_key' && c.provider === 'custom_api' && JSON.stringify(c).includes('sprites-api')));
  const body = {
    name: 'sprites-api', base_api_url: 'https://api.sprites.dev', access_token: E('SPRITES_TOKEN'), auth_method: 'header', auth_header_prefix: 'Bearer',
    test_url: 'https://api.sprites.dev/v1/sprites', description: 'Scapegoat: lets the Confessor make and destroy sins without holding the token',
    access_policy: CONNECTOR_POLICIES['sprites-api'],
  };
  if (check) return console.log(have ? `✓ sprites-api connector ${have.id} policy ${JSON.stringify(have.access_policy)}` : '✗ sprites-api connector missing');
  if (have) { // keep it, and make its access policy the one in src/shared/policies.ts
    const u = await sprites(`/v1/oauth/connections/${have.id}`, { method: 'PUT', json: { access_policy: body.access_policy } });
    console.log(`${u.ok ? '✓' : '✗'} sprites-api connector ${have.id}: policy set ${u.ok ? '' : u.raw.slice(0, 200)}`);
    state.connectors = { ...(state.connectors ?? {}), 'sprites-api': have.id };
    return;
  }
  const r = await sprites<{ connection?: Conn }>('/v1/oauth/connections/custom_api', { json: body });
  console.log(`${r.ok ? '✓' : '✗'} sprites-api connector ${r.body?.connection?.id ?? ''} ${r.ok ? '' : r.raw.slice(0, 300)}`);
  if (r.ok) state.connectors = { ...(state.connectors ?? {}), 'sprites-api': r.body.connection?.id };
}

/** The precedent index, and its data-plane host registered as a second connector, "pinecone-index".
 *  Pinecone serves embeddings and index management from api.pinecone.io, but upsert and query from each
 *  index's own host (docs.pinecone.io/reference/api/2026-07: describe_index → host; data-plane/upsert, query). */
async function ensurePineconeIndex(existing: Conn[]) {
  const key = E('PINECONE_API_KEY', false);
  if (!key) return console.log('- pinecone-index: no PINECONE_API_KEY in .env, skipped (no precedent)');
  const H = { 'Api-Key': key, 'X-Pinecone-Api-Version': API_VERSION, 'content-type': 'application/json' };
  const describe = async () => { const r = await fetch(`https://api.pinecone.io/indexes/${INDEX}`, { headers: H }); return { status: r.status, body: (await r.json().catch(() => ({}))) as { host?: string; status?: { ready?: boolean } } }; };
  let d = await describe();
  if (d.status === 404) {
    if (check) return console.log(`✗ pinecone index ${INDEX} missing`);
    // API 2026-07 (docs.pinecone.io/reference/api/2026-07/control-plane/create_index): deployment + schema; the classic
    // /vectors/upsert and /query data plane needs the dense field to be named _values. Starter runs on aws us-east-1.
    const c = await fetch('https://api.pinecone.io/indexes', { method: 'POST', headers: H, body: JSON.stringify({ name: INDEX, deployment: { deployment_type: 'managed', cloud: 'aws', region: 'us-east-1' }, schema: { fields: { _values: { type: 'dense_vector', dimension: DIM, metric: 'cosine' } } } }) });
    console.log(`${c.ok ? '✓' : '✗'} pinecone index ${INDEX} created ${c.ok ? '' : (await c.text()).slice(0, 200)}`);
    for (let i = 0; i < 45 && !d.body.status?.ready; i++) { await new Promise(r => setTimeout(r, 2000)); d = await describe(); }
  }
  const host = d.body.host;
  if (!host) return console.log(`✗ pinecone index ${INDEX}: no data-plane host (HTTP ${d.status})`);
  const have = existing.find(c => JSON.stringify(c).includes('pinecone-index'));
  if (check) return console.log(have ? `✓ pinecone-index connector ${have.id} → ${host}` : `✗ pinecone-index connector missing (host ${host})`);
  if (have) {
    const u = await sprites(`/v1/oauth/connections/${have.id}`, { method: 'PUT', json: { access_policy: CONNECTOR_POLICIES['pinecone-index'] } });
    console.log(`${u.ok ? '✓' : '✗'} pinecone-index connector ${have.id}: policy set ${u.ok ? '' : u.raw.slice(0, 200)}`);
    state.connectors = { ...(state.connectors ?? {}), 'pinecone-index': have.id };
    return;
  }
  const r = await sprites<{ connection?: Conn }>('/v1/oauth/connections/custom_api', { json: {
    name: 'pinecone-index', base_api_url: `https://${host}`, access_token: key, auth_method: 'custom_header', auth_custom_header_name: 'Api-Key',
    description: 'Scapegoat: the precedent index (Pinecone data plane)', access_policy: CONNECTOR_POLICIES['pinecone-index'],
  } });
  console.log(`${r.ok ? '✓' : '✗'} pinecone-index connector ${r.body?.connection?.id ?? ''} → ${host} ${r.ok ? '' : r.raw.slice(0, 300)}`);
  if (r.ok) state.connectors = { ...(state.connectors ?? {}), 'pinecone-index': r.body.connection?.id };
}

async function ensureInbox(usernames: string[], display: string, key: string) {
  if (state[key]) { console.log(`✓ inbox ${state[key]}`); return; }
  if (check) return console.log(`✗ inbox ${key} missing`);
  for (const username of usernames) {
    const r = await agentmail<{ inbox_id: string }>('/v0/inboxes', { json: { username, display_name: display } });
    if (r.ok) { state[key] = r.body.inbox_id; console.log(`✓ inbox ${r.body.inbox_id}`); return; }
    console.log(`  inbox ${username}: ${r.status} ${r.raw.slice(0, 160)}`);
  }
  throw new Error(`no inbox for ${key}`);
}

async function ensureWebhook() {
  if (!state.publicUrl) { console.log('- webhook: deploy the Confessor first (npm run deploy), then re-run setup'); return; }
  const url = `${state.publicUrl}/hooks/agentmail`;
  const list = await agentmail<{ webhooks?: { webhook_id: string; url: string }[] }>('/v0/webhooks');
  if (list.body?.webhooks?.some(w => w.url === url)) return console.log(`✓ webhook → ${url}`);
  if (check) return console.log('✗ webhook missing');
  const r = await agentmail('/v0/webhooks', { json: { url, event_types: ['message.received'], inbox_ids: [state.inbox, state.practiceInbox, state.witnessInbox].filter(Boolean) } });
  console.log(`${r.ok ? '✓' : '✗'} webhook → ${url} ${r.ok ? '' : r.raw.slice(0, 200)}`);
}

const existing = await listConnectors();
console.log(`Connectors in the org: ${existing.map(c => `${c.provider}:${c.id}`).join(', ') || 'none'}`);
const step0 = async (what: string, f: () => Promise<unknown>) => { try { await f(); } catch (e) { console.log(`✗ ${what}: ${String((e as Error).message ?? e).slice(0, 300)}`); } };
for (const name of ['agentmail', 'ollama', 'typesafe', 'pinecone', 'apify']) await step0(`${name} connector`, () => ensureApiKeyConnector(name, existing));
const box = existing.find(c => c.provider === 'box');
if (box) { if (!check) { const u = await sprites(`/v1/oauth/connections/${box.id}`, { method: 'PUT', json: { access_policy: POLICIES.box } }); console.log(`${u.ok ? '✓' : '✗'} box connector ${box.id}: policy set`); } else console.log(`✓ box ${box.id}`); }
else console.log('- box: connect it in the Fly dashboard (Sprites → Connectors → Add → Box), then re-run');
const step = async (what: string, f: () => Promise<unknown>) => { try { await f(); } catch (e) { console.log(`✗ ${what}: ${String((e as Error).message ?? e).slice(0, 300)}`); } };
await step('sprites-api connector', () => ensureSpritesApiConnector(existing));
await step('pinecone index', () => ensurePineconeIndex(existing));
await step('Scapegoat inbox', () => ensureInbox(['scapegoat', 'feedthegoat', 'feed-the-goat', 'the-scapegoat', 'scapegoat-mail'], 'Scapegoat', 'inbox'));
await step('Overbook Air inbox', () => ensureInbox(['overbook-air', 'overbook-air-practice', 'overbookair'], 'Overbook Air', 'practiceInbox'));
await step('witness inbox', () => ensureInbox(['scapegoat-witness', 'goat-witness', 'the-goat-witness'], 'Scapegoat witness', 'witnessInbox'));
await step('webhook', () => ensureWebhook());
saveState(state);
console.log(JSON.stringify(state, null, 2));
