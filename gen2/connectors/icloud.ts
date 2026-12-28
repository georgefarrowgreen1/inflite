// iCloud's calendars and contacts, both ways, over CalDAV and CardDAV; and any other server that speaks them, such as
// Fastmail or Nextcloud. Each event or person is a file there, known by its path.
import { connector, fields, Refused, TryLater, type Api, type Change, type Found, type Pull } from '@inflite/contract';
import { Restart, dav, type Collection, type State } from './lib/dav.ts';
import { needEvent, placed, series, windowAt, type Window } from './lib/events.ts';
import { readIcs, writeIcs } from './lib/ics.ts';
import { parseBlocks, prop } from './lib/lines.ts';
import { cursorOf, hash } from './lib/text.ts';
import { DAY } from './lib/time.ts';
import { person, readCards, writeCard } from './lib/vcard.ts';

type Kind = Collection['kind'];
interface Cursor { from?: number; at?: number; /** where each kind is kept; null where there's none */ homes?: Record<Kind, string | null>; /** and at which server: signed in to another, nothing of the first is asked, least of all with the new password */ server?: string; list?: string; states?: Record<string, State>; kids?: Record<string, string[]>; todo?: string[] }
const open = (api: Api) => dav(api, api.fields.email ?? '', api.fields.password ?? ''), KINDS: Kind[] = ['events', 'people'];
const server = (api: Api, kind: Kind) => api.fields.server || (kind === 'events' ? 'https://caldav.icloud.com/' : 'https://contacts.icloud.com/');
async function homes(api: Api): Promise<Record<Kind, string | null>> {
  const d = open(api), out = { events: await d.home(server(api, 'events'), 'events'), people: await d.home(server(api, 'people'), 'people') };
  if (!out.events && !out.people) throw new Refused('cannot', 'InFlite couldn’t find a calendar or an address book there. Check the server’s address.', { field: 'server' }); return out;
}
const collections = async (api: Api, h: Record<Kind, string | null>) => (await Promise.all(KINDS.map(async (k) => h[k] ? open(api).collections(h[k], k) : []))).flat();
const listed = (all: Collection[]) => all.map((c) => `${c.url} ${c.name} ${c.writable}`).sort().join('\n');
/** What one file holds, as items known by its path. */
function read(c: Collection, f: { path: string; tag: string; text: string }, zone: string, w: Window): { items: Found[]; kids: string[] } {
  if (c.kind === 'people') return { items: readCards(f.text).slice(0, 1).filter((x) => !x.group).map((x) => ({ ...person(x, f.path, f.tag), ...(c.writable ? {} : { readonly: true }) })), kids: [] };
  const { events } = readIcs(f.text, zone), uid = events[0]?.of ?? events[0]?.id; if (!uid) return { items: [], kids: [] };
  const mine = events.filter((e) => (e.of ?? e.id) === uid).map((e) => ({ ...e, id: f.path + e.id.slice(uid.length), ...(e.of ? { of: f.path } : {}), from: c.name, updated: f.tag, ...(c.writable ? {} : { readonly: true }) })), s = series(mine, w);
  return { items: s.items, kids: s.items.map((i) => i.ref).filter((r) => r !== f.path) };
}
/** Everything that changed in one collection, read. */
async function news(api: Api, c: Collection, state: State | undefined, w: Window, kids: Record<string, string[]>): Promise<{ items: Found[]; gone: string[]; state: State }> {
  const d = open(api), r = await d.changes(c, state, w), items: Found[] = [], gone: string[] = [], here = new Set<string>();
  for await (const f of d.read(c, r.changed)) {
    here.add(f.path);
    // (one that can't be read is left as it was: it's no reason for the rest to stop coming)
    let x: ReturnType<typeof read>; try { x = read(c, f, api.zone, w); } catch { continue; }
    const refs = new Set(x.items.map((i) => i.ref)); items.push(...x.items); for (const k of [f.path, ...kids[f.path] ?? []]) if (state && !refs.has(k)) gone.push(k);
    if (x.kids.length) kids[f.path] = x.kids; else delete kids[f.path];
  }
  for (const p of [...r.gone, ...(state ? r.changed.filter((x) => !here.has(x)) : [])]) { gone.push(p, ...kids[p] ?? []); delete kids[p]; }
  return { items, gone, state: r.state };
}
async function first(api: Api, c: Cursor, all: Collection[]): Promise<Pull> {
  const w = windowAt(api.now, c.from), [next, ...rest] = c.todo ?? all.map((x) => x.url), one = all.find((x) => x.url === next), kids = { ...c.kids }, out: Cursor = { ...c, from: w.from, at: c.at ?? +api.now, list: listed(all), kids, states: { ...c.states }, todo: rest }; let items: Found[] = [];
  if (one) { const r = await news(api, one, undefined, w, kids); items = r.items; out.states![one.url] = r.state; }
  if (!rest.length) delete out.todo; return { items, cursor: JSON.stringify(out), whole: true, ...(rest.length ? { more: true } : {}) };
}

/* ---- changes ---- */
const TYPE = { events: 'text/calendar', people: 'text/vcard' } as const, uidIn = (text: string, kind: Kind) => { const top = parseBlocks(text)[0], b = kind === 'events' ? top?.blocks.find((x) => x.name === 'VEVENT') : top; return b ? prop(b, 'UID')?.value.trim() : undefined; };
async function make(api: Api, c: Change, kind: Kind, home: string): Promise<{ ref: string; updated: string }> {
  const d = open(api), to = (await d.collections(home, kind)).find((x) => x.writable); if (!to) throw new Refused('cannot', kind === 'events' ? 'There’s no calendar there that takes new events.' : 'There’s no address book there that takes new people.');
  for (let n = 0; n < 4; n++) {
    // (named after the item, so that one already made is found and written over, not made again)
    const uid = `inflite-${await hash(c.item.id)}`, url = new URL(`${uid}.${kind === 'events' ? 'ics' : 'vcf'}`, to.url.replace(/\/?$/, '/')).href, now = n ? await d.get(url) : null, whole: Change = { ...c, did: 'made' };
    const text = kind === 'events' ? writeIcs(now?.text ?? null, uid, whole, api.zone, api.now)! : writeCard(now?.text ?? null, uid, whole, api.now), tag = await d.put(url, text, now?.tag ?? null, TYPE[kind]); if (tag !== false) return { ref: new URL(url).pathname, updated: tag };
  }
  throw new TryLater(60, 'it keeps changing');
}
async function push(api: Api, c: Change, kind: Kind): Promise<{ ref: string; updated?: string }> {
  const home = await open(api).home(server(api, kind), kind); if (!home) throw new Refused('cannot', kind === 'events' ? 'There’s no calendar there.' : 'There’s no address book there.');
  const ref = c.item.ref; if (!ref) return c.did === 'removed' ? { ref: '' } : make(api, c, kind, home);
  const d = open(api), [path, was] = [ref.replace(/#[^#/]*$/, ''), /#[^#/]*$/.exec(ref)?.[0] ?? ''], url = new URL(path, home).href;
  for (let go = 0; go < 4; go++) {
    const now = await d.get(url);
    // (gone from there while it was changed here: an edit is worth more than a deletion)
    if (!now) { if (c.did === 'removed' || was) return { ref }; return make(api, c, kind, home); }
    const uid = `${uidIn(now.text, kind) ?? path}${was}`, text = kind === 'people' ? c.did === 'removed' ? null : writeCard(now.text, uid, c, api.now) : writeIcs(now.text, uid, c, api.zone, api.now);
    if (text === null) { if (await d.remove(url, now.tag)) return { ref }; continue; }
    const tag = await d.put(url, text, now.tag, TYPE[kind]); if (tag !== false) return { ref, updated: tag };
  }
  throw new TryLater(60, 'it keeps changing');
}

export default connector({
  id: 'icloud', name: 'iCloud', kind: 'calendar', gives: 'iCloud’s calendars and contacts, or any CalDAV server’s', label: 'iCloud',
  signIn: fields(
    { id: 'email', label: 'Email address or user name', type: 'text' },
    { id: 'password', label: 'App-specific password', type: 'password', hint: 'Not your Apple password. Make one at account.apple.com, under Sign-In and Security.' },
    { id: 'server', label: 'Server', type: 'url', hint: 'Leave this empty for iCloud.', optional: true }),
  reads: ['event', 'person'], writes: ['event', 'person'], hosts: ['*'], every: 15,
  async who({ api }) { await homes(api); return api.fields.email ?? ''; },
  async pull({ since, api }) {
    const c = cursorOf<Cursor>(since), server = api.fields.server ?? '', same = c.server === server, h = same && c.homes || await homes(api), all = await collections(api, h), base: Cursor = { from: windowAt(api.now, c.from).from, homes: h, server };
    if (same && c.todo && c.list === listed(all)) return first(api, c, all);
    // (a first reading only goes so far ahead, so once a month it's read again)
    if (!same || !c.states || c.todo || c.list !== listed(all) || +api.now - (c.at ?? 0) > 30 * DAY) return first(api, base, all);
    const w = windowAt(api.now, c.from), kids = { ...c.kids }, states: Record<string, State> = {}, items: Found[] = [], gone: string[] = [];
    try { for (const one of all) { const r = await news(api, one, c.states[one.url], w, kids); items.push(...r.items); gone.push(...r.gone); states[one.url] = r.state; } } catch (e) { if (e instanceof Restart) return first(api, base, all); throw e; }
    const here = new Set(items.map((i) => i.ref)); return { items, gone: [...new Set(gone)].filter((g) => !here.has(g)), cursor: JSON.stringify({ ...c, states, kids }) };
  },
  async push({ change: c, api }) {
    if (c.item.type === 'person') return push(api, c, 'people'); if (c.item.type !== 'event') return;
    if (c.did === 'made' && !placed(c.item)) return; if (c.did !== 'removed') needEvent(c.item); return push(api, c, 'events');
  },
});
