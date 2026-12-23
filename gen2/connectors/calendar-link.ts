// Any calendar with a link: a school's terms, a club's fixtures, a calendar someone shares. It's a file at an address,
// read again now and then; it can't be changed from here.
import { connector, fields, Refused, TryLater, type Api, type Pull } from '@inflite/contract';
import { series, windowAt } from './lib/events.ts';
import { readIcs } from './lib/ics.ts';
import { cursorOf, hash, textUpTo } from './lib/text.ts';

/** ten years of a busy calendar is about 4 MB */
const MOST = 8 * 1024 * 1024;
interface Cursor { from?: number; tag?: string; mark?: string }
const plain = (s: string) => s.trim().replace(/^webcals?:/i, 'https:'), url = (api: Api) => plain(api.fields.url ?? '');
/** What the connection to one is called: the same for the same address, however it was written, and saying nothing about it. */
export async function linkId(address: string): Promise<string> { let a = plain(address); try { a = new URL(/^[a-z][a-z0-9+.-]*:/i.test(a) ? a : `https://${a}`).href; } catch { throw new Refused('cannot', 'That isn’t a web address.'); } return `calendar-link~${await hash(a, 8)}`; }
async function fetched(api: Api, tag?: string): Promise<{ text: string; tag?: string } | null> {
  const r = await api.fetch(url(api), { headers: { accept: 'text/calendar, text/plain;q=0.5, */*;q=0.1', ...(tag ? { 'if-none-match': tag } : {}) } }); if (r.status === 304) return null;
  if ([401, 403].includes(r.status)) throw new Refused('cannot', 'That calendar is private. Use its secret or public address.'); if ([404, 410].includes(r.status)) throw new Refused('cannot', 'There’s no calendar at that address any more.');
  if (!r.ok) throw new TryLater(900, `it answered ${r.status}`); const text = await textUpTo(r, MOST); if (text === null) throw new Refused('cannot', 'That calendar is too big for InFlite, which can read one of up to 8 MB.');
  if (!/^\s*\ufeff?BEGIN:VCALENDAR/i.test(text)) throw new Refused('cannot', 'That address isn’t a calendar. Look for one that ends in .ics.');
  // (half a file would look as though the other half had been deleted)
  if (!/END:VCALENDAR\s*$/i.test(text)) throw new TryLater(600, 'only part of it came'); return { text, tag: r.headers.get('etag') ?? undefined };
}

export default connector({
  id: 'calendar-link', name: 'Calendar link', kind: 'calendar', gives: 'Any calendar with a link, to read', label: 'Calendar',
  signIn: fields({ id: 'url', label: 'Calendar’s address', type: 'url', hint: 'It usually ends in .ics, or starts with webcal.' }), reads: ['event'], hosts: ['*'], many: true, every: 60,
  async who({ api }) { const f = await fetched(api); return readIcs(f!.text, api.zone).name ?? new URL(url(api)).hostname; },
  async pull({ since, api }): Promise<Pull> {
    // (a day further on, there's a day more of anything that repeats)
    const c = cursorOf<Cursor>(since), day = api.now.toISOString().slice(0, 10), same = c.mark?.startsWith(day), f = await fetched(api, same ? c.tag : undefined); if (!f) return { items: [], cursor: since };
    // (some write the time they were asked into every event)
    const mark = `${day} ${await hash(f.text.replace(/^DTSTAMP.*$/gim, ''))}`; if (mark === c.mark) return { items: [], cursor: since };
    const { events, name, missed } = readIcs(f.text, api.zone), w = windowAt(api.now, c.from); if (missed) api.log(`${missed} couldn’t be read`);
    return { items: series(events.map((e) => ({ ...e, updated: undefined, alerts: undefined, readonly: true, from: name })), w).items, whole: true, cursor: JSON.stringify({ from: w.from, tag: f.tag, mark }) };
  },
});
