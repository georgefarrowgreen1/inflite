// How a letter looks to whoever gets it: as it was written, and nothing of InFlite's added. The words, something to do
// together if there is one, the signature, then what's being answered. It says nothing about its background, so it's at
// home in a mail app that's light or dark. No pictures, and nothing that tells its sender it was opened.
import { bodyInner, htmlToText } from '../reader/quote.js';
import { laidOut } from './clean.ts';

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif", MUTED = '#6f7672';
const esc = (s: string) => s.replace(/[&<>"\0]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? '');
export interface Quoted { header: string; /** the same for the page, shorter */ say?: string; html: string; text: string; forward: boolean }

/* ---- something to do together ---- */
export interface When { starts?: number | null; ends?: number | null; allDay?: string | null; allDayUntil?: string | null; zone: string }
const part = (at: number, zone: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, ...o }).format(at), noon = (day: string) => Date.parse(`${day}T12:00:00Z`);
export const dayOf = (at: number, zone: string) => part(at, zone, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', ''), clock = (at: number, zone: string) => part(at, zone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** The day it's on, or the days. */
export const daysOf = (w: When) => w.allDay ? `${dayOf(noon(w.allDay), 'UTC')}${w.allDayUntil && w.allDayUntil !== w.allDay ? ` to ${dayOf(noon(w.allDayUntil), 'UTC')}` : ''}` : w.starts ? dayOf(w.starts, w.zone) : '';
/** Short enough for a notification: Saturday, or the date when that's more than a week away. */
export const nearly = (w: When, now: number) => { const at = w.starts ?? (w.allDay ? noon(w.allDay) : null); return at === null ? '' : at - now < 6 * 864e5 && at > now ? part(at, w.allDay ? 'UTC' : w.zone, { weekday: 'long' }) : part(at, w.allDay ? 'UTC' : w.zone, { day: 'numeric', month: 'long' }); };
export const called = (title: string, w: When) => w.starts ? `${title} at ${clock(w.starts, w.zone)}` : title;
export const list = (l: string[]) => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`;
export interface Card extends When { title: string; place?: string | null; /** who else was asked */ others?: string[]; /** to pick from, and then there's no `starts` */ times?: { starts: number; ends?: number | null }[]; off?: boolean; /** the person's own link. Without one there's nothing to press */ link?: string }
const LINE = 'font-size:15px;line-height:1.45;color:#c6cbe4', button = (href: string, say: string, go: boolean) => `<td bgcolor="${go ? '#b0e52f' : '#2b3154'}" style="background:${go ? '#b0e52f' : '#2b3154'};border-radius:22px"><a href="${esc(href)}" target="_blank" style="display:inline-block;padding:11px 20px;font-family:${FONT};font-size:16px;line-height:22px;font-weight:600;color:${go ? '#10150d' : '#ffffff'};text-decoration:none">${esc(say)}</a></td>`;
const suits = (t: { starts: number }, zone: string) => `${dayOf(t.starts, zone)} at ${clock(t.starts, zone)}`;
export function card(c: Card): { text: string; html: string } {
  const days = daysOf(c), title = c.times ? c.title : called(c.title, c), others = c.others?.length ? `${list(c.others)} ${c.others.length > 1 ? 'are' : 'is'} asked too` : '', lines = [c.place, others].filter(Boolean) as string[], pick = c.times && !c.off;
  const press = !c.link || c.off ? '' : pick ? c.times!.map((t, i) => `<tr>${button(`${c.link}.${i}`, suits(t, c.zone), i === 0)}</tr><tr><td height="8" style="height:8px;font-size:0;line-height:0">&nbsp;</td></tr>`).join('') + `<tr>${button(`${c.link}.no`, 'None of these', false)}</tr>` : `<tr>${button(`${c.link}.yes`, 'I’m coming', true)}<td width="8" style="width:8px;font-size:0">&nbsp;</td>${button(`${c.link}.no`, 'I can’t', false)}</tr>`;
  const html = `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:440px;margin:22px 0;border-collapse:separate"><tr><td bgcolor="#141938" style="background:#141938;border-radius:22px;padding:20px 22px 22px;font-family:${FONT};color:#ffffff">`
    + `<div style="${LINE}">${esc(c.off ? 'Called off' : pick ? 'When suits you?' : days)}</div><div style="margin:3px 0 4px;font-size:25px;line-height:1.2;font-weight:700;letter-spacing:-.025em;color:#ffffff${c.off ? ';text-decoration:line-through' : ''}">${esc(title)}</div>${c.off && days ? `<div style="${LINE}">${esc(days)}</div>` : ''}${lines.map((l) => `<div style="${LINE}">${esc(l)}</div>`).join('')}`
    + `${!c.link && pick ? c.times!.map((t) => `<div style="${LINE}">${esc(suits(t, c.zone))}</div>`).join('') : ''}${press ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px;border-collapse:separate">${press}</table>` : ''}</td></tr></table>`;
  const say = [c.off ? `Called off: ${title}` : title, ...(pick ? [] : [days]), ...lines].filter(Boolean), ways = pick ? c.times!.map((t, i) => c.link && !c.off ? `${suits(t, c.zone)}: ${c.link}.${i}` : suits(t, c.zone)) : [];
  if (c.link && !c.off) ways.push(...(pick ? [`None of these: ${c.link}.no`] : [`I’m coming: ${c.link}.yes`, `I can’t: ${c.link}.no`])); return { text: [...say, ...(ways.length ? ['', ...ways] : [])].join('\n'), html };
}

/* ---- the letter ---- */
type Range = [number, number];
/** `card`: where in each the card is, so that each person's own can go in its place. */
export interface Laid { text: string; html: string; card?: { text: Range; html: Range } }
const paragraphs = (words: string) => words.trim() ? words.trim().split(/\n(?:[ \t]*\n)+/).map((p, i) => `<p style="margin:${i ? '1em 0 0' : '0'}">${laidOut(p)}</p>`).join('') : '';
/** The name bold, and whatever's under it smaller. */
function under(signature: string): string { const [name, ...rest] = signature.split('\n'), more = rest.join('\n').trim(); return `<div style="margin:22px 0 0;font-weight:600">${laidOut(name!)}</div>${more ? `<div class="m" style="font-size:15px;color:${MUTED}">${laidOut(more)}</div>` : ''}`; }
export function letter(o: { text: string; /** made safe already */ rich?: string; signature?: string; quote?: Quoted | null; card?: { text: string; html: string } | null }): Laid {
  const signature = (o.signature ?? '').trim(), whole = o.text.replace(/\r\n?/g, '\n').trimEnd(), had = !!signature && (whole === signature || whole.endsWith(`\n${signature}`));
  // (typed there already, it's taken from the words and laid out as one. In words with a look of their own it's left where it is)
  const words = had && !o.rich ? whole.slice(0, -signature.length).trimEnd() : whole, sign = had && o.rich ? '' : signature, q = o.quote;
  let text = words, html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>:root{color-scheme:light dark}@media (prefers-color-scheme:dark){.m{color:#a9afc6!important}}</style></head><body style="margin:0;padding:0"><div style="max-width:640px;padding:8px 4px;font-family:${FONT};font-size:17px;line-height:1.52;overflow-wrap:anywhere">${o.rich || paragraphs(words)}`, at: Laid['card'];
  if (o.card) { text += text ? '\n\n' : ''; at = { text: [text.length, text.length + o.card.text.length], html: [html.length, html.length + o.card.html.length] }; text += o.card.text; html += o.card.html; }
  if (sign) { text += `${text ? '\n\n' : ''}${sign}`; html += under(sign); }
  if (q) {
    const said = q.text.trim() ? q.text : htmlToText(q.html); text += `\n\n${q.header}\n\n${q.forward ? said : said.split('\n').map((l) => `> ${l}`).join('\n')}`;
    // (most mail apps fold away what's called this)
    html += `<div class="gmail_quote m" style="margin:28px 0 0;font-size:15px;line-height:1.5;color:${MUTED}"><div style="margin:0 0 8px">${laidOut(q.say ?? q.header)}</div><blockquote class="gmail_quote" type="cite" style="margin:0;padding:0">${q.html.trim() ? bodyInner(q.html) : laidOut(q.text)}</blockquote></div>`;
  }
  return { text, html: `${html}</div></body></html>`, ...(at && { card: at }) };
}
/** One person's own: theirs in place of the one that's kept. */
export function theirs(l: Laid, own: { text: string; html: string }): { text: string; html: string } {
  const into = (s: string, r: Range | undefined, x: string) => r ? s.slice(0, r[0]) + x + s.slice(r[1]) : s; return { text: into(l.text, l.card?.text, own.text), html: into(l.html, l.card?.html, own.html) };
}

/* ---- for a calendar ---- */
export interface Invite extends When { uid: string; title: string; place?: string | null; seq: number; now: number; method: 'REQUEST' | 'CANCEL' | 'PUBLISH'; from: { name: string; address: string }; to?: { name: string; address: string } }
const bare = (s: string) => s.replace(/[\x00-\x1f\x7f]+/g, ' ').trim(), ical = (s: string) => bare(s).replace(/[\\;,]/g, '\\$&'), param = (s: string) => `"${bare(s).replace(/"/g, '')}"`, utc = (at: number) => `${new Date(at).toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`, enc = new TextEncoder();
/** No line longer than 75 bytes, and no letter cut in two. */
const folded = (line: string) => { let out = '', n = 0; for (const c of line) { const w = enc.encode(c).length; if (n + w > 74) { out += '\r\n '; n = 1; } out += c; n += w; } return out; };
const dayAfter = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 864e5).toISOString().slice(0, 10).replaceAll('-', '');
export function invite(i: Invite): string {
  const who = (p: { name: string; address: string }) => `${p.name ? `;CN=${param(p.name)}` : ''}`;
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//InFlite//Mail//EN', 'CALSCALE:GREGORIAN', `METHOD:${i.method}`, 'BEGIN:VEVENT', `UID:${i.uid}`, `DTSTAMP:${utc(i.now)}`, `SEQUENCE:${i.seq}`,
    ...(i.allDay ? [`DTSTART;VALUE=DATE:${i.allDay.replaceAll('-', '')}`, `DTEND;VALUE=DATE:${dayAfter(i.allDayUntil ?? i.allDay)}`] : [`DTSTART:${utc(i.starts!)}`, ...(i.ends ? [`DTEND:${utc(i.ends)}`] : [])]), `SUMMARY:${ical(i.title)}`, ...(i.place ? [`LOCATION:${ical(i.place)}`] : []),
    ...(i.method === 'PUBLISH' ? [] : [`ORGANIZER${who(i.from)}:mailto:${bare(i.from.address)}`, ...(i.to ? [`ATTENDEE${who(i.to)};ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${bare(i.to.address)}`] : [])]), `STATUS:${i.method === 'CANCEL' ? 'CANCELLED' : 'CONFIRMED'}`, 'END:VEVENT', 'END:VCALENDAR'].map(folded).join('\r\n') + '\r\n';
}
