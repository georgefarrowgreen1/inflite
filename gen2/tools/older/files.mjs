// Files and photos in the stand-in, as 1.0 has them (its functions/_files.js, _fileversions.js, _profile.js): folders, files and
// their earlier versions, one list a hundred at a time that's refused if anything changes between two pages, and a photo.
// A person's things are kept by who they are: `node/maya/<id>`, each with its own earlier versions, newest first; `rev/maya`; `photo/maya`.
// What a file holds is words, or { n, size }: that many bytes, the same each time, made when they're asked for.
import { json, signedOut } from './index.mjs';

const API = '/api/account/', FILES = `${API}today/files/`, PAGE = 100, MOST = 25 * 1024 ** 2, KEPT = 20, DAY = 864e5, MINE = ['maya', 'tom', 'ada'];
const no = (status, error) => json({ error }, status), GONE = () => no(404, 'That file is no longer available.');
/** An id like 1.0's, thirty-two letters, that says whose it is and what. */
export const idOf = (who, word) => `${who}-${word}`.replace(/[^\w-]/g, '-').padEnd(32, '_').slice(0, 32);
/** The bytes of something: words, or as many as it says. */
export function bytesOf(has) {
  if (typeof has === 'string') return new TextEncoder().encode(has); if (has.byteLength >= 0) return has;
  const all = new Uint32Array(Math.ceil(has.size / 4)); let x = has.n * 2654435761 >>> 0 || 1; for (let i = 0; i < all.length; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; all[i] = x; } return new Uint8Array(all.buffer, 0, has.size);
}
const sizeOf = (has) => has.size ?? bytesOf(has).length;
/** Small whole pictures, one colour running into another, to tell one photo from the next. */
const START = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCABAAEADASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAAAA';
const PHOTOS = {
  plum: 'ME/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/EABYBAQEBAAAAAAAAAAAAAAAAAAACBP/EABURAQEAAAAAAAAAAAAAAAAAAAAR/9oADAMBAAIRAxEAPwDEKC61pigUTFAomKBRUUECYoAmKAJigCooJExQBMUATFAFRUQJCoCQqAkKgP/Z',
  sea: 'ME/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/EABcBAQEBAQAAAAAAAAAAAAAAAAACAQT/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwDAKjocKQqAkKgJCoCwqJUkKgJCoCQqAqLCWoiwCIsAiLAKiolqQqAkKgJCoD//2Q==',
  moss: 'ME/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/EABcBAQEBAQAAAAAAAAAAAAAAAAABAgT/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwDKKjlYSFQEhUBIVAVFhFRFgERYBEWAUFhGkRYBEWARFgFBYRpEWARFgERYB//Z',
  dusk: 'MF/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/EABcBAQEBAQAAAAAAAAAAAAAAAAADAgT/xAAVEQEBAAAAAAAAAAAAAAAAAAAAEf/aAAwDAQACEQMRAD8AyRYdVZiIsFIiLBSIiwUioqI1WJCoUiQqFIkKhSLCojVYkKhSJCoUiQqFIqLCFViIsFIiLBSIiwUj/9k=',
};
/** One of them, as bytes: 'plum', 'sea', 'moss' or 'dusk'. */
export const photoOf = (colour) => Uint8Array.from(atob(START + PHOTOS[colour]), (c) => c.charCodeAt(0));

/* ---- what somebody does there ---- */
/** Everything one of them can do there, each as 1.0 would leave it. */
export function hands(state, who) {
  const at = (id) => `node/${who}/${id}`, get = (id) => state.get(at(id)), moved = () => state.put(`rev/${who}`, (state.get(`rev/${who}`) ?? 0) + 1), put = (n) => { state.put(at(n.id), n); moved(); return n; };
  const edit = (id, o) => { const n = get(id); return put({ ...n, ...o, version: n.version + 1 }); }, now = () => state.now();
  return {
    get, all: () => state.list(`node/${who}/`).map(([, n]) => n),
    folder: (word, name, o = {}) => put({ id: idOf(who, word), parentId: null, kind: 'folder', name, mime: 'inode/directory', size: 0, createdAt: now(), modifiedAt: now(), version: 1, ...o }),
    file: (word, name, mime, has, o = {}) => put({ id: idOf(who, word), parentId: null, kind: 'file', name, mime, size: sizeOf(has), has, createdAt: now(), modifiedAt: now(), version: 1, history: [], ...o }),
    /** other bytes: the ones it had are an earlier version, from when they were put there, with the number it had */
    replace: (id, has, o = {}) => { const n = get(id); return edit(id, { has, size: sizeOf(has), modifiedAt: now(), history: [{ id: `${id.slice(0, 20)}-v${n.version}`.padEnd(32, '_'), size: n.size, mime: n.mime, createdAt: n.modifiedAt, version: n.version, has: n.has }, ...n.history].slice(0, KEPT), ...o }); },
    rename: (id, name) => edit(id, { name, modifiedAt: now() }), move: (id, parentId) => edit(id, { parentId, modifiedAt: now() }), favourite: (id, on = true) => edit(id, { favourite: on }),
    /** with everything in it */
    trash: (id) => { for (const n of [get(id), ...state.list(`node/${who}/`).map(([, x]) => x).filter((x) => inside(state, who, x, id))]) state.put(at(n.id), { ...n, trashed: now() }); moved(); }, restore: (id) => edit(id, { trashed: undefined }),
    photo: (colour, when = now()) => { if (colour) state.put(`photo/${who}`, { at: when, has: typeof colour === 'string' ? photoOf(colour) : colour }); else state.delete(`photo/${who}`); },
  };
}
const inside = (state, who, n, id) => { for (let up = n.parentId; up; up = state.get(`node/${who}/${up}`)?.parentId) if (up === id) return true; return false; };

/* ---- what it answers ---- */
const shown = (n, parent) => ({ id: n.id, parentId: n.parentId, kind: n.kind, name: n.name, ...parent ? { folderName: parent.name } : {}, mime: n.mime, size: n.size, createdAt: n.createdAt, modifiedAt: n.modifiedAt, version: n.version, status: 'ready', ...n.favourite ? { favourite: true } : {} });
const listed = (state, who) => state.list(`node/${who}/`).map(([, n]) => n).filter((n) => !n.trashed && !n.pending);
function list(state, who, q) {
  if (q.get('view') !== 'search' || q.get('q')) { state.note(`Only everything at once can be listed here, not view=${q.get('view')}`); return no(400, 'That view is invalid.'); }
  const rev = state.get(`rev/${who}`) ?? 0, cursor = q.get('cursor'), m = /^(\d{1,12}):(\d{1,4})$/.exec(cursor ?? ''); if (cursor && !m) return no(400, 'That page is invalid.'); if (m && +m[1] !== rev) return no(409, 'This folder changed. Refresh to see the latest files.');
  const key = (n) => `${n.kind === 'folder' ? 0 : 1}${n.name.toLocaleLowerCase('en-US')}\0${n.id}`, all = listed(state, who).sort((a, b) => key(a) < key(b) ? -1 : 1), by = new Map(all.map((n) => [n.id, n])), from = m ? +m[2] : 0, more = all.length > from + PAGE;
  return json({ folder: null, ancestors: [], items: all.slice(from, from + PAGE).map((n) => shown(n, by.get(n.parentId))), cursor: more ? `${rev}:${from + PAGE}` : null, revision: rev, usage: { used: all.reduce((t, n) => t + n.size + (n.history ?? []).reduce((h, v) => h + v.size, 0), 0), reserved: 0, limit: 1024 ** 3, nodes: all.length, nodeLimit: 5000, fileLimit: MOST } });
}
function content(state, who, n, q) {
  const v = q.has('versionId') ? n.history.find((x) => x.id === q.get('versionId')) : n; if (!v) return GONE();
  // (its own ways to go wrong: each is asked once for every time bytes are given, so `after` chooses the first reading of a file or the second)
  let b = bytesOf(v.has); if (state.wrong('spoil') && b.length) { b = b.slice(); b[b.length >> 1] ^= 1; } if (state.wrong('short')) b = b.slice(0, -1);
  if (state.wrong('change')) hands(state, who).replace(n.id, `${n.name}, changed while it was being read`);
  return new Response(b, { headers: { 'content-type': 'application/octet-stream', 'content-length': String(v.size), 'accept-ranges': 'bytes', 'cache-control': 'private, no-store' } });
}
const me = (state, p) => ({ signedIn: true, id: p.id, name: p.name, handle: p.handle, photoAt: state.get(`photo/${p.who}`)?.at ?? null, ...state.get(`closing/${p.who}`) ? { deleting: true, deleteAt: state.now() + 14 * DAY } : { email: p.email, emailOk: true, since: state.now() - 900 * DAY } });
async function photo(request, state, p) {
  const at = `photo/${p.who}`; if (request.method === 'GET') { const has = state.get(at)?.has; if (!has) return no(404, 'No photo.'); const b = has.slice(); if (state.wrong('spoil')) b[b.length >> 1] ^= 1; return new Response(state.wrong('short') ? b.slice(0, -9) : b, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, no-store' } }); }
  // (only from the account's own page: InFlite's is refused)
  if (request.headers.get('origin') !== 'https://account.inflite.ai') return no(403, 'That request didn’t come from this app.');
  if (request.method === 'DELETE') state.delete(at); else {
    const day = (state.get(`puts/${p.who}`) ?? []).filter((t) => t > state.now() - DAY); if (day.length >= 20) return no(429, 'Too many tries. Try again tomorrow.'); state.put(`puts/${p.who}`, [...day, state.now()]);
    const b = new Uint8Array(await request.arrayBuffer()); if (b.length > 400 * 1024) return no(413, 'That picture is too large. Try another one.'); if (b.length < 100 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return no(400, 'Profile pictures must be JPEG images.');
    state.put(at, { at: state.now(), has: b });
  }
  return json(me(state, p));
}
/** @type {import('./index.mjs').Area['answers']} */
export function answers(request, state) {
  const { pathname: path, searchParams: q } = new URL(request.url), { method } = request;
  if (path === `${API}me` && method === 'GET') { const p = state.who(request); return json(p ? me(state, p) : { signedIn: false }); }
  if (path === `${API}me/photo` && ['GET', 'PUT', 'DELETE'].includes(method)) { const p = state.who(request); return p ? state.get(`closing/${p.who}`) ? signedOut() : photo(request, state, p) : signedOut(); }
  if (!path.startsWith(FILES) || method !== 'GET') return null;
  const what = path.slice(FILES.length), p = state.who(request); if (!['list', 'history', 'content'].includes(what)) return null;
  // (these want to be told whose they're meant to be, and to be asked from InFlite's own page)
  if (!p || request.headers.get('x-inflite-files-owner') !== p.id || state.get(`closing/${p.who}`)) return signedOut(); if (request.headers.get('origin') !== 'https://inflite.ai') return no(403, 'That came from somewhere else.');
  if (what === 'list') return list(state, p.who, q); const n = state.get(`node/${p.who}/${q.get('id')}`); if (!n || n.trashed || n.pending || n.kind !== 'file') return GONE();
  return what === 'content' ? content(state, p.who, n, q) : json({ item: shown(n), versions: n.history.map(({ has: _, ...v }) => v) });
}

/* ---- the invented things ---- */
const T = Date.UTC(2026, 2, 14, 9, 30), on = (days, o = {}) => ({ createdAt: T + days * DAY, modifiedAt: T + days * DAY, ...o });
const LEASE = 'Lease for 4 Mill Lane.\nTwelve months from the first of April.\n';
export function seed(state) {
  const maya = hands(state, 'maya'), tom = hands(state, 'tom'), ada = hands(state, 'ada'), id = idOf;
  // Maya's: a folder in a folder, one of everything, and one name with an accent, an emoji and a mark that hides which way it reads
  maya.folder('house', 'House', on(0)); maya.folder('plans', 'Plans', on(1, { parentId: id('maya', 'house') })); maya.folder('empty', 'Nothing yet', on(1));
  maya.file('sizes', 'Measurements.txt', 'text/plain', 'North wall 3.42 m\nEast wall 2.88 m\nAlcove 0.91 m\n', on(2, { parentId: id('maya', 'plans') })); maya.file('lease', 'Lease.pdf', 'application/pdf', LEASE, on(3, { parentId: id('maya', 'house') }));
  state.put(`node/maya/${id('maya', 'lease')}`, { ...maya.replace(id('maya', 'lease'), `${LEASE}Signed.\n`), modifiedAt: T + 9 * DAY });
  maya.file('budget', 'Budget.csv', 'text/csv', 'item,cost\nTiles,640\nWorktop,1850\n', on(4, { favourite: true, version: 2 })); maya.file('none', 'Empty.txt', 'text/plain', '', on(5)); maya.file('cafe', 'Café menu 🍰\u200f.txt', 'text/plain', 'Lemon tart. Flat white.\n', on(6));
  maya.file('beach', 'Beach.jpg', 'image/jpeg', photoOf('sea'), on(7)); maya.file('old', 'Old quote.txt', 'text/plain', 'Too much.\n', on(8, { trashed: T + 20 * DAY })); maya.file('half', 'Never finished.mov', 'video/quicktime', { n: 5, size: 4e6 }, on(8, { pending: true })); maya.photo('plum', T);
  // Tom's: the biggest there can be. Ada's: more than two pages of them
  tom.file('film', 'The whole film.mp4', 'video/mp4', { n: 7, size: MOST }, on(0)); tom.file('song', 'Song.mp3', 'audio/mpeg', { n: 8, size: 3_000_001 }, on(1)); tom.photo('sea', T + DAY);
  for (let f = 1; f <= 4; f++) { ada.folder(`f${f}`, `Walks ${f}`, on(f)); for (let i = 1; i <= 60; i++) ada.file(`w${f}-${i}`, `Walk ${f}.${i}.txt`, 'text/plain', `Walk ${i} of ${f}.\n`, on(f + i, { parentId: id('ada', `f${f}`) })); } ada.photo('moss', T + 2 * DAY);
  return 'files in folders for Maya, one of 25 MB for Tom, two hundred and forty for Ada, and a photo each';
}
/** A phone that was asleep, in an older app: a new file and folder, one replaced, one renamed and moved, one put in the Trash, and another photo. */
export function later(state) {
  const maya = hands(state, 'maya'), id = (w) => idOf('maya', w); maya.folder('garden', 'Garden'); maya.file('seeds', 'Seeds.txt', 'text/plain', 'Beans, peas, sweet william.\n', { parentId: id('garden') }); maya.replace(id('sizes'), 'North wall 3.45 m\nEast wall 2.88 m\nAlcove 0.91 m\n');
  maya.rename(id('beach'), 'Beach in March.jpg'); maya.move(id('beach'), id('house')); maya.trash(id('none')); maya.photo('dusk'); return 'Maya adds a folder and a file, replaces one, renames and moves one, removes one, and changes her photo';
}
export const holds = (state) => Object.fromEntries(MINE.flatMap((w) => { const all = listed(state, w), of = `${w[0].toUpperCase()}${w.slice(1)}’s`, n = (k) => all.filter((x) => x.kind === k).length; return [[`${of} files`, n('file')], [`${of} folders`, n('folder')], [`${of} earlier versions`, all.reduce((t, x) => t + (x.history?.length ?? 0), 0)], [`${of} photo`, state.get(`photo/${w}`) ? 'there' : 'none']]; }));
export const ways = { spoil: 'spoils a byte of a file as it gives it', short: 'stops a byte short of the end of a file', change: 'has a file replaced just after it’s been read' };

/* ---- the same, in the real 1.0 ---- */
/** For tools/gen1.mjs, which runs 1.0's own code: puts the awkward ones there through its own routes. `ask(path, options)` asks as whoever they're for and gives back `{ s, j }`; `good(what, answer)` stops on a refusal; `account` is where its account page is, which is all that may change a photo. */
export async function seedFiles({ ask, good, op, account = 'https://account.inflite.ai' }) {
  const post = async (what, path, body) => good(what, await ask(`${FILES}${path}`, { method: 'POST', body: { ...body, ...path === 'favourite' || path === 'trash' ? {} : { operationId: op() } } }));
  const folder = async (name, parentId = null) => (await post(name, 'folders', { parentId, name })).item, begin = async (name, mime, has, parentId = null) => (await post(name, 'uploads', { parentId, name, size: sizeOf(has), mime })).item;
  const file = async (name, mime, has, parentId) => { const n = await begin(name, mime, has, parentId); return good(name, await ask(`${FILES}content?id=${n.id}`, { method: 'PUT', raw: Buffer.from(bytesOf(has)), headers: { 'Content-Type': mime } })).item; };
  const papers = await folder('Papers'), rent = await folder('Rent', papers.id); await file('Empty.txt', 'text/plain', '', rent.id); await file('The whole film.mp4', 'video/mp4', { n: 7, size: MOST }, papers.id);
  // (it refuses a name with a mark that hides which way it reads, so there can't be one of those in the real one)
  await file('Café menu 🍰.txt', 'text/plain', 'Lemon tart. Flat white.\n'); const lease = await file('Lease.pdf', 'application/pdf', LEASE, rent.id), { uploadId } = await post('replacement', 'replacements', { id: lease.id, version: lease.version, size: sizeOf(`${LEASE}Signed.\n`), mime: 'application/pdf' });
  good('replaced', await ask(`${FILES}replacement-content?uploadId=${uploadId}`, { method: 'PUT', raw: Buffer.from(`${LEASE}Signed.\n`) })); const list = await file('Guest list.csv', 'text/csv', 'name\nMaya\nTom\n'); await post('favourite', 'favourite', { id: list.id, version: list.version, favourite: true });
  const old = await file('Old quote.txt', 'text/plain', 'Too much.\n'); await post('trash', 'trash', { id: old.id, version: old.version }); await begin('Never finished.mov', 'video/quicktime', { n: 5, size: 4e6 });
  good('photo', await ask(`${API}me/photo`, { method: 'PUT', raw: Buffer.from(photoOf('plum')), headers: { 'Content-Type': 'image/jpeg', Origin: account } }));
}
