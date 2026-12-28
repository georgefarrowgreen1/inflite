// CalDAV and CardDAV (RFC 4791, RFC 6352): finding someone's calendars and address books, reading only what changed
// (sync-collection, RFC 6578, or comparing etags where a server hasn't it), and writing only over the version that was read.
import { Refused, SignedOut, TryLater, type Api } from '@inflite/contract';
import { all, at, parseXml, words, type El } from './xml.ts';
import { basic, escapeHtml } from './text.ts';

export interface Collection { url: string; name: string; kind: 'events' | 'people'; token: string; writable: boolean }
export interface State { token?: string; /** only for a server with no sync tokens */ tags?: Record<string, string> }
export interface Changes { changed: string[]; gone: string[]; state: State }
export class Restart extends Error { constructor() { super('the server has forgotten this sync token'); this.name = 'Restart'; } }
const NS = 'xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:r="urn:ietf:params:xml:ns:carddav" xmlns:s="http://calendarserver.org/ns/"';
const xml = (root: string, body: string) => `<?xml version="1.0" encoding="utf-8"?><${root} ${NS}>${body}</${root.split(' ')[0]}>`;
const pathOf = (href: string, base: string) => { try { return new URL(href, base).pathname; } catch { return ''; } };
const okProp = (r: El) => at(r.kids.filter((k) => k.name === 'propstat').find((p) => /\s2\d\d(\s|$)/.test(words(at(p, 'status')))) ?? r.kids.find((k) => k.name === 'propstat' && !at(k, 'status')), 'prop');

export function dav(api: Api, user: string, password: string) {
  const authorization = basic(user, password);
  async function ask(method: string, url: string, body?: string, headers: Record<string, string> = {}): Promise<Response> {
    for (let hop = 0; hop < 5; hop++) {
      const r = await api.fetch(url, { method, body, redirect: 'manual', headers: { authorization, ...(body && !headers['content-type'] ? { 'content-type': 'application/xml; charset=utf-8' } : {}), ...headers } });
      if (r.status === 401) throw new SignedOut();
      if (r.status === 429 || r.status === 503) throw new TryLater(Number(r.headers.get('retry-after')) || 300);
      const next = r.status >= 301 && r.status <= 308 && r.status !== 304 ? r.headers.get('location') : null; if (!next) return r;
      // (a password follows only to the same place, or to one of iCloud's own)
      const to = new URL(next, url), from = new URL(url); await r.body?.cancel();
      if (to.protocol !== 'https:' || (to.hostname !== from.hostname && !(to.hostname.endsWith('.icloud.com') && from.hostname.endsWith('.icloud.com')))) throw new Refused('source_down', 'That calendar server sent InFlite somewhere else.');
      url = to.href;
    }
    throw new Refused('source_down');
  }
  async function report(method: 'PROPFIND' | 'REPORT', url: string, body: string, depth: '0' | '1'): Promise<{ status: number; url: string; answers: El[]; root: El }> {
    const r = await ask(method, url, body, { depth }), root = parseXml(await r.text()); return { status: r.status, url, answers: all(root, 'response'), root };
  }
  const need = (r: { status: number }) => { if (r.status >= 500) throw new TryLater(300, `the server said ${r.status}`); if (r.status !== 207) throw new Refused('source_down', 'That calendar server didn’t answer as one.'); };
  return {
    /** Where someone's calendars or contacts are kept. Null: this server has none. */
    async home(server: string, kind: Collection['kind']): Promise<string | null> {
      const well = kind === 'events' ? 'caldav' : 'carddav', want = kind === 'events' ? 'calendar-home-set' : 'addressbook-home-set', base = new URL(server), body = xml('d:propfind', `<d:prop><d:current-user-principal/><${kind === 'events' ? 'c' : 'r'}:${want}/></d:prop>`);
      for (const start of new Set([base.href, new URL(`/.well-known/${well}`, base).href, new URL('/', base).href])) {
        const r = await report('PROPFIND', start, body, '0'); if (r.status !== 207) continue;
        const homeIn = (x: typeof r) => { for (const a of x.answers) { const h = words(at(okProp(a), want, 'href')); if (h) return new URL(h, x.url).href; } return null; };
        const straight = homeIn(r); if (straight) return straight;
        const who = r.answers.map((a) => words(at(okProp(a), 'current-user-principal', 'href'))).find(Boolean); if (!who) continue;
        return homeIn(await report('PROPFIND', new URL(who, start).href, body, '0'));
      }
      return null;
    },
    async collections(home: string, kind: Collection['kind']): Promise<Collection[]> {
      const r = await report('PROPFIND', home, xml('d:propfind', '<d:prop><d:resourcetype/><d:displayname/><d:sync-token/><d:current-user-privilege-set/><c:supported-calendar-component-set/></d:prop>'), '1'); need(r);
      return r.answers.flatMap((a): Collection[] => {
        const p = okProp(a), types = at(p, 'resourcetype')?.kids.map((k) => k.name) ?? [], comps = at(p, 'supported-calendar-component-set'), rights = at(p, 'current-user-privilege-set'), href = words(at(a, 'href'));
        if (!href || !types.includes(kind === 'events' ? 'calendar' : 'addressbook') || (kind === 'events' && comps?.kids.length && !comps.kids.some((k) => /name\s*=\s*["']VEVENT["']/i.test(k.attrs)))) return [];
        const can = !rights || all(rights, 'privilege').some((x) => x.kids.some((k) => ['all', 'write', 'write-content', 'bind'].includes(k.name)));
        return [{ url: new URL(href, home).href, name: words(at(p, 'displayname')) || 'Calendar', kind, token: words(at(p, 'sync-token')), writable: can }];
      });
    },
    /** What changed in one. With no state, everything (calendars: everything in the window), and gone is empty. */
    async changes(c: Collection, state: State | undefined, window?: { from: number; to: number }): Promise<Changes> {
      const self = pathOf(c.url, c.url), tags = (answers: El[]) => Object.fromEntries(answers.flatMap((a) => { const p = pathOf(words(at(a, 'href')), c.url), t = words(at(okProp(a), 'getetag')); return p && p !== self && t ? [[p, t]] : []; }));
      if (state?.token) {
        const changed = new Set<string>(), gone = new Set<string>(); let token = state.token; if (token === c.token) return { changed: [], gone: [], state };
        for (let page = 0; page < 100; page++) {
          const r = await report('REPORT', c.url, xml('d:sync-collection', `<d:sync-token>${escapeHtml(token)}</d:sync-token><d:sync-level>1</d:sync-level><d:prop><d:getetag/></d:prop>`), '0');
          if (r.status >= 400 && r.status < 500) throw new Restart(); need(r); let more = false;
          for (const a of r.answers) { const p = pathOf(words(at(a, 'href')), c.url), status = words(at(a, 'status')); if (p === self || !p) { if (status.includes(' 507')) more = true; continue; } if (/ 4\d\d/.test(status)) { gone.add(p); changed.delete(p); } else { changed.add(p); gone.delete(p); } }
          const next = words(all(r.root, 'multistatus')[0]?.kids.find((k) => k.name === 'sync-token')); if (!next) throw new Restart(); const stuck = next === token; token = next; if (!more || stuck) break;
        }
        return { changed: [...changed], gone: [...gone], state: { token } };
      }
      const span = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d+/g, '');
      const r = c.kind === 'events' && window
        ? await report('REPORT', c.url, xml('c:calendar-query', `<d:prop><d:getetag/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="${span(window.from)}" end="${span(window.to)}"/></c:comp-filter></c:comp-filter></c:filter>`), '1')
        : await report('PROPFIND', c.url, xml('d:propfind', '<d:prop><d:getetag/></d:prop>'), '1');
      need(r); const now = tags(r.answers), had = state?.tags;
      return { changed: Object.keys(now).filter((p) => had?.[p] !== now[p]), gone: had ? Object.keys(had).filter((p) => !(p in now)) : [], state: c.token ? { token: c.token } : { tags: now } };
    },
    /** The files themselves. One that has gone meanwhile isn't in the answer. */
    /** Fifty at a time, so that no more of them than that are held at once. One that's far bigger than any real one is left where it is. */
    async *read(c: Collection, paths: string[]): AsyncGenerator<{ path: string; tag: string; text: string }> {
      const [root, what] = c.kind === 'events' ? ['c:calendar-multiget', 'calendar-data'] : ['r:addressbook-multiget', 'address-data'];
      for (let i = 0; i < paths.length; i += 50) {
        const r = await report('REPORT', c.url, xml(root!, `<d:prop><d:getetag/><${root![0]}:${what}/></d:prop>${paths.slice(i, i + 50).map((p) => `<d:href>${escapeHtml(p)}</d:href>`).join('')}`), '1'); need(r);
        for (const a of r.answers) { const p = okProp(a), text = at(p, what!)?.text; if (text && text.length < 2e6) yield { path: pathOf(words(at(a, 'href')), c.url), tag: words(at(p, 'getetag')), text }; }
      }
    },
    async get(url: string): Promise<{ tag: string; text: string } | null> { const r = await ask('GET', url); if (r.status === 404 || r.status === 410) { await r.body?.cancel(); return null; } if (!r.ok) throw new TryLater(300, `the server said ${r.status}`); return { tag: r.headers.get('etag') ?? '', text: await r.text() }; },
    /** Writes over exactly the version that was read (or makes a new one, with no tag). False: someone else changed it first. */
    async put(url: string, text: string, tag: string | null, type: string): Promise<string | false> {
      const r = await ask('PUT', url, text, { 'content-type': `${type}; charset=utf-8`, ...(tag === null ? { 'if-none-match': '*' } : tag ? { 'if-match': tag } : {}) }); await r.body?.cancel();
      if (r.status === 412 || r.status === 409) return false; if (r.status === 403 || r.status === 405) throw new Refused('cannot', 'You can’t change that calendar or address book.'); if (r.status >= 500) throw new TryLater(300, `the server said ${r.status}`); if (!r.ok) throw new Refused('cannot', 'The server it’s kept on wouldn’t take that change.');
      return r.headers.get('etag') ?? (await this.get(url))?.tag ?? '';
    },
    async remove(url: string, tag: string): Promise<boolean> { const r = await ask('DELETE', url, undefined, tag ? { 'if-match': tag } : {}); await r.body?.cancel(); if (r.status === 412) return false; if (r.ok || r.status === 404 || r.status === 410) return true; if (r.status >= 500) throw new TryLater(300); throw new Refused('cannot', 'You can’t change that calendar or address book.'); },
  };
}
