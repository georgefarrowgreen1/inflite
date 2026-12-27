// A calendar or an address book saved from somewhere else and brought in by hand. It isn't followed, as a connection is:
// it's read once, all of it, and what's in it is the person's own from then on.
import { Refused, type Found } from '@inflite/contract';
import { series, type Ev } from './lib/events.ts';
import { readIcs } from './lib/ics.ts';
import { escapeText, parseBlocks } from './lib/lines.ts';
import { clip, hash, withExtras } from './lib/text.ts';
import { DAY } from './lib/time.ts';
import { person, readCard } from './lib/vcard.ts';

export interface InFile { type: 'event' | 'person'; /** what the calendar calls itself */ name?: string; items: Found[]; /** those that couldn't be read */ missed: number }
/** More than anyone's kept by hand, and as many as go in while they wait. */
const MOST = 10_000, YEARS = 5 * 366 * DAY;
const cut = () => new Refused('cannot', 'Only part of that file is there. Save it again where it came from, and choose the new one.');
/** Known by its own id and by what it says it is: so a newer copy of the same calendar adds only what's new in it, and two calendars that both number their events 1, 2, 3 aren't mistaken for each other. */
const refOf = async (id: string, ...what: unknown[]) => `${await hash(JSON.stringify(what), 8)}:${id}`;

export async function readFile(text: string, zone: string, now: Date): Promise<InFile> {
  const s = text.replace(/^[\ufeff\s]+/, ''), what = /^BEGIN:(VCALENDAR|VCARD)\s/i.exec(s)?.[1]?.toUpperCase();
  if (!what) throw new Refused('cannot', s.startsWith('PK') ? 'That’s a zip file. Open it first, then choose the calendar or contacts inside it.' : 'That isn’t a calendar or contacts. Choose a file that ends in .ics or .vcf.');
  if (!new RegExp(`(?:^|\\n)END:${what}\\s*$`, 'i').test(s.slice(-2000))) throw cut();
  const f = what === 'VCARD' ? await people(s) : await events(s, zone, now); if (f.items.length > MOST) throw new Refused('too_big', `There are more than ${MOST.toLocaleString('en-GB')} ${f.type === 'person' ? 'people' : 'events'} in that file. Bring in part of it at a time.`);
  if (!f.items.length) throw new Refused('cannot', f.missed ? 'Nothing in that file could be read.' : f.type === 'person' ? 'There’s nobody in that file.' : 'There are no events in that calendar.'); return f;
}

/** Some calendars written by hand or by a small program give their events no id, which reading them needs. */
const NO_ID = /^~\d+$/;
const named = (s: string) => { let n = 0; return s.split(/^(?=BEGIN:VEVENT\s)/im).map((e) => /^BEGIN:VEVENT/i.test(e) && !/^UID[;:][ \t]*\S/im.test(e) ? e.replace(/^BEGIN:VEVENT\s*/i, (b) => `${b}UID:~${++n}\n`) : e).join(''); };
async function events(s: string, zone: string, now: Date): Promise<InFile> {
  const { events: all, name, missed } = readIcs(named(s), zone), odd = (e: Ev) => !!(e.rule || e.also?.length || e.of), at = Date.UTC(1000, 0, 1);
  // (what happens once is taken whenever it is. What can only be kept as each time it happens goes on for a few years, since nobody will read this again)
  const items = [...series(all.filter((e) => !odd(e)), { from: at, to: Date.UTC(9000, 0, 1) }).items, ...series(all.filter(odd), { from: at, to: +now + YEARS }).items];
  const refs = new Map(await Promise.all(items.map(async (i) => [i.ref, await refOf(i.ref.split('#')[0]!.replace(NO_ID, '') + (i.ref.includes('#') ? i.ref.slice(i.ref.indexOf('#')) : ''), i.title, i.starts ?? i.allDay)] as const)));
  return { type: 'event', ...(name ? { name } : {}), items: once(items.map((i) => ({ ...i, ref: refs.get(i.ref)!, ...(i.links ? { links: i.links.flatMap((l) => refs.get(l) ?? []) } : {}) }))), missed };
}

/** The way older phones write what isn't plain English: "Zo=C3=AB", running on over the next line after an "=" at the end of one. */
const plain = (s: string) => {
  if (!/QUOTED-PRINTABLE/i.test(s)) return s; const out: string[] = []; let head = '', value: string[] | null = null;
  for (const l of s.split(/\r?\n/)) {
    if (!value) { const i = l.slice(0, 300).indexOf(':'); if (i < 0 || !/;(?:ENCODING=)?QUOTED-PRINTABLE/i.test(l.slice(0, i))) { out.push(l); continue; } head = l.slice(0, i); value = [l.slice(i + 1)]; } else value.push(l);
    if (!l.endsWith('=')) { out.push(unquoted(head, value.map((v, n) => n < value!.length - 1 ? v.slice(0, -1) : v).join(''))); value = null; }
  }
  if (value) out.push(unquoted(head, value.join(''))); return out.join('\n');
};
function unquoted(head: string, value: string): string {
  let dec = new TextDecoder(); try { dec = new TextDecoder(/;CHARSET=([\w-]+)/i.exec(head)?.[1]); } catch { /* one nobody knows: as most are */ }
  return `${head.replace(/;(?:(?:ENCODING=)?QUOTED-PRINTABLE|CHARSET=[\w-]+)/gi, '')}:${value.replace(/(?:=[0-9A-F]{2})+/gi, (b) => escapeText(dec.decode(Uint8Array.from(b.slice(1).split('='), (x) => parseInt(x, 16)))))}`;
}
async function people(s: string): Promise<InFile> {
  const cards = parseBlocks(plain(s)).filter((b) => b.name === 'VCARD').map(readCard).filter((c) => !c.group), who = cards.filter((c) => c.name !== 'No name');
  const items = await Promise.all(who.map(async (c) => person({ ...c, notes: c.organisation && !c.business ? clip(withExtras(c.notes, [['Organisation', c.organisation]]), 5000) : c.notes }, await refOf(c.uid.slice(0, 300), c.name, ...(c.uid ? [] : [c.emails, c.phones])))));
  return { type: 'person', items: once(items), missed: cards.length - who.length };
}
const once = (all: Found[]) => [...new Map(all.map((f) => [f.ref, f])).values()];
