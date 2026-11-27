// One-time setup, run from the operator's machine: connectors with their access policies,
// the two AgentMail inboxes, and the AgentMail doorbell (webhook) to the Confessor's URL.
// Keys are read from .env here and handed to Fly.io's control plane; none is written to a Sprite.
//
//   node scripts/setup.ts            create or update everything
//   node scripts/setup.ts --check    print what exists
import { E, sprites, agentmail, loadState, saveState } from './fly.ts';
import { CONNECTOR_POLICIES } from '../src/shared/policies.ts';

const check = process.argv.includes('--check');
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
  const have = existing.find(c => PROVIDER_ALIASES[name]!.includes(c.provider));
  const policy = POLICIES[name]!;
  if (have) {
    if (check) return console.log(`✓ ${name} connector ${have.id} policy ${JSON.stringify(have.access_policy)}`);
    const u = await sprites(`/v1/oauth/connections/${have.id}`, { method: 'PUT', json: { access_policy: policy } });
    console.log(`${u.ok ? '✓' : '✗'} ${name} connector ${have.id}: policy set ${u.ok ? '' : u.raw.slice(0, 200)}`);
    state.connectors = { ...(state.connectors ?? {}), [name]: have.id };
    return;
  }
  const key = E(KEYS[name]!, name !== 'typesafe');
  if (!key) { console.log(`- ${name}: no key in .env, skipped (Jev will fall back to Ollama's decision models)`); return; }
  if (check) return console.log(`✗ ${name}: missing`);
  for (const provider of PROVIDER_ALIASES[name]!) {
    const r = await sprites<{ connection?: Conn }>('/v1/oauth/connections/api_key', { json: { provider, api_key: key, access_policy: policy } });
    if (r.ok) { const id = r.body.connection?.id ?? ''; console.log(`✓ ${name} connector created ${id}`); state.connectors = { ...(state.connectors ?? {}), [name]: id }; return; }
    console.log(`  ${name} as "${provider}": ${r.status} ${r.raw.slice(0, 200)}`);
  }
  console.log(`✗ ${name}: could not create; add it in the Fly dashboard (Sprites → Connectors) and re-run`);
}

async function ensureSpritesApiConnector(existing: Conn[]) {
  const have = existing.find(c => c.name === 'sprites-api' || (c.connection_type === 'api_key' && c.provider === 'custom_api' && JSON.stringify(c).includes('sprites-api')));
  const body = {
    name: 'sprites-api', base_api_url: 'https://api.sprites.dev', access_token: E('SPRITES_TOKEN'), auth_method: 'header', auth_header_prefix: 'Bearer',
    test_url: 'https://api.sprites.dev/v1/sprites', description: 'Sin-Eater: lets the Confessor make and destroy sins without holding the token',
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
  const r = await agentmail('/v0/webhooks', { json: { url, event_types: ['message.received'], inbox_ids: [state.inbox, state.practiceInbox] } });
  console.log(`${r.ok ? '✓' : '✗'} webhook → ${url} ${r.ok ? '' : r.raw.slice(0, 200)}`);
}

const existing = await listConnectors();
console.log(`Connectors in the org: ${existing.map(c => `${c.provider}:${c.id}`).join(', ') || 'none'}`);
for (const name of ['agentmail', 'ollama', 'typesafe', 'pinecone', 'apify']) await ensureApiKeyConnector(name, existing);
const box = existing.find(c => c.provider === 'box');
if (box) { if (!check) { const u = await sprites(`/v1/oauth/connections/${box.id}`, { method: 'PUT', json: { access_policy: POLICIES.box } }); console.log(`${u.ok ? '✓' : '✗'} box connector ${box.id}: policy set`); } else console.log(`✓ box ${box.id}`); }
else console.log('- box: connect it in the Fly dashboard (Sprites → Connectors → Add → Box), then re-run');
await ensureSpritesApiConnector(existing);
await ensureInbox(['sineater', 'sin-eater', 'eat-my-sins', 'the-sin-eater'], 'Sin-Eater', 'inbox');
await ensureInbox(['overbook-air', 'overbook-air-practice', 'overbookair'], 'Overbook Air (practice)', 'practiceInbox');
await ensureWebhook();
saveState(state);
console.log(JSON.stringify(state, null, 2));
