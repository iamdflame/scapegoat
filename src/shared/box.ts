// Box is where an absolved sin's record lives as plain, readable files a person can open:
// the thread summary, the quoted policy with its source, every decision with its probability,
// the outcome, and the destroy record of the computer that handled it.
import { call, connection } from './gateway.ts';

const ROOT_NAME = 'Sin-Eater';

async function findOrCreateFolder(name: string, parentId: string): Promise<string> {
  const conn = await connection('box');
  const items = await call<{ entries?: { type: string; id: string; name: string }[] }>(conn, `/2.0/folders/${parentId}/items?fields=name,type&limit=1000`);
  const hit = items.body?.entries?.find(e => e.type === 'folder' && e.name === name);
  if (hit) return hit.id;
  const res = await call<{ id: string }>(conn, '/2.0/folders', { json: { name, parent: { id: parentId } } });
  if (!res.ok) throw new Error(`box mkdir ${res.status}: ${res.raw.slice(0, 200)}`);
  return res.body.id;
}

/** An open shared link to one file (Box: PUT /2.0/files/{id} with shared_link.access=open). Used only for
 *  practice records, which hold nobody's data; a real sin's record is never shared. */
export async function shareLink(fileId: string): Promise<string> {
  const conn = await connection('box');
  const res = await call<{ shared_link?: { url?: string } }>(conn, `/2.0/files/${encodeURIComponent(fileId)}?fields=shared_link`, { method: 'PUT', json: { shared_link: { access: 'open' } } });
  if (!res.ok || !res.body?.shared_link?.url) throw new Error(`box share ${res.status}: ${res.raw.slice(0, 200)}`);
  return res.body.shared_link.url;
}

/** Upload one text file into Sin-Eater/<subfolder>/. Returns the Box file id and path. */
export async function file(subfolder: string, filename: string, content: string): Promise<{ id: string; path: string }> {
  const conn = await connection('box');
  const root = await findOrCreateFolder(ROOT_NAME, '0');
  const dir = await findOrCreateFolder(subfolder, root);
  const form = new FormData();
  form.append('attributes', JSON.stringify({ name: filename, parent: { id: dir } }));
  form.append('file', new Blob([content], { type: 'text/markdown' }), filename);
  // Through the Sprites gateway, Box uploads go to upload/files/content (not 2.0/files/content).
  const res = await call<{ entries?: { id: string }[] }>(conn, '/upload/files/content', { method: 'POST', body: form });
  if (!res.ok) throw new Error(`box upload ${res.status}: ${res.raw.slice(0, 200)}`);
  return { id: res.body.entries?.[0]?.id ?? '', path: `${ROOT_NAME}/${subfolder}/${filename}` };
}
