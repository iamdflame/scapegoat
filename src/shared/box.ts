// Box is each sin's case folder: Scapegoat/<practice|sins>/<YYYY-MM-DD>-sin-<id>/, opened when the sin is
// born and filled as things happen, in small Markdown files a person can open and read: what was asked,
// each draft with its verified quotes, each reply from the other side, each refused hijack with the
// platform's own words, and the outcome with the destroy record of the computer that held it.
//
// Box API (developer.box.com/reference): GET /2.0/folders/{id}/items, POST /2.0/folders,
// PUT /2.0/folders/{id} (shared_link), and the upload POST https://upload.box.com/api/2.0/files/content,
// which the Sprites gateway exposes as /upload/files/content.
import { call, connection } from './gateway.ts';

const ROOT_NAME = 'Scapegoat';

export interface BoxFolder { id: string; path: string }

/** One level of the tree: find a child folder by name, or make it (Box: POST /2.0/folders). */
async function findOrCreateFolder(name: string, parentId: string): Promise<string> {
  const conn = await connection('box');
  const items = await call<{ entries?: { type: string; id: string; name: string }[] }>(conn, `/2.0/folders/${parentId}/items?fields=name,type&limit=1000`);
  const hit = items.body?.entries?.find(e => e.type === 'folder' && e.name === name);
  if (hit) return hit.id;
  const res = await call<{ id: string }>(conn, '/2.0/folders', { json: { name, parent: { id: parentId } } });
  if (!res.ok) throw new Error(`box mkdir ${res.status}: ${res.raw.slice(0, 200)}`);
  return res.body.id;
}

/** Scapegoat/<subfolder>/<name>/, made if missing. Safe to call again: it finds what is already there. */
export async function folder(subfolder: string, name: string): Promise<BoxFolder> {
  const root = await findOrCreateFolder(ROOT_NAME, '0');
  const sub = await findOrCreateFolder(subfolder, root);
  return { id: await findOrCreateFolder(name, sub), path: `${ROOT_NAME}/${subfolder}/${name}` };
}

/** An open shared link to a folder (Box: PUT /2.0/folders/{id} with shared_link.access = open). Used only
 *  for practice case folders, which hold nobody's data; a real sin's folder is never shared. */
export async function shareFolder(folderId: string): Promise<string> {
  const conn = await connection('box');
  const res = await call<{ shared_link?: { url?: string } }>(conn, `/2.0/folders/${encodeURIComponent(folderId)}?fields=shared_link`, { method: 'PUT', json: { shared_link: { access: 'open' } } });
  if (!res.ok || !res.body?.shared_link?.url) throw new Error(`box share ${res.status}: ${res.raw.slice(0, 200)}`);
  return res.body.shared_link.url;
}

/** Upload one text file into a folder. Returns the Box file id and its path. */
export async function put(dir: BoxFolder, filename: string, content: string): Promise<{ id: string; path: string }> {
  const conn = await connection('box');
  const form = new FormData();
  // Box requires the attributes part before the file part.
  form.append('attributes', JSON.stringify({ name: filename, parent: { id: dir.id } }));
  form.append('file', new Blob([content], { type: 'text/markdown' }), filename);
  // Through the Sprites gateway, Box uploads go to upload/files/content (not 2.0/files/content).
  const res = await call<{ entries?: { id: string }[] }>(conn, '/upload/files/content', { method: 'POST', body: form });
  if (!res.ok) throw new Error(`box upload ${res.status}: ${res.raw.slice(0, 200)}`);
  return { id: res.body.entries?.[0]?.id ?? '', path: `${dir.path}/${filename}` };
}
