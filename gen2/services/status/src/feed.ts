// The feed: what's gone wrong and what's planned, for anyone who'd rather not be notified. It says the same as the page.
import { DAY, type Env } from './env.ts';
import { dayOf, spanOf } from './days.ts';
import type { Incident, Work } from './save.ts';
import { between, dateName, lasted, STAGES, timeAt, wholeDay } from './words.ts';

const xml = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), iso = (t: number) => new Date(t).toISOString();
/** Where the first page's incidents reach back to is ninety days, and the feed's is a year, so that a reader who's been away has them too. */
export const SINCE = 365 * DAY, MOST = 30;
export function feed(env: Pick<Env, 'OWN' | 'RP_ID'>, incidents: readonly Incident[], works: readonly Work[], now: number): string {
  // (when work was planned isn't kept, so until it starts it's this morning's: the same all day, or a reader would call it new each time)
  // (a reader may show it days later, so every time has its date: there's no 'yesterday' or 'tonight')
  const today = dayOf(now), on = (t: number) => `${timeAt(t)} on ${dateName(dayOf(t), today)}`;
  // (named by InFlite's address and not by this page's, so that giving it another one doesn't make every entry new)
  const id = (what: string) => `tag:${env.RP_ID},2026:status/${what}`, entry = (o: { id: string; title: string; at: number; url: string; words: string }) => `<entry><id>${xml(id(o.id))}</id><title>${xml(o.title)}</title><updated>${iso(o.at)}</updated><link href="${xml(env.OWN + o.url)}"/><content type="text">${xml(o.words)}</content></entry>`;
  const all = [
    ...incidents.filter((x) => x.real).slice(0, MOST).map((x) => ({ id: `i/${x.id}`, at: x.updates[0]?.at ?? x.started, title: x.ended === null ? x.title : `Over: ${x.title}`, url: `/i/${encodeURIComponent(x.id)}`, words: [...x.updates.map((u) => `${on(u.at)}. ${STAGES[u.kind]}: ${u.words}`), ...(x.ended === null ? [] : [`It lasted ${lasted(x.ended - x.started)}.`])].join('\n\n') })),
    ...works.map((w) => ({ id: `works/${w.id}`, at: Math.min(w.starts, spanOf(today).from), title: `Planned: ${w.title}`, url: '/', words: [`${wholeDay(dayOf(w.starts), today)}, ${between(w.starts, w.ends, now)}.`, w.words].filter(Boolean).join('\n\n') })),
  ].sort((a, b) => b.at - a.at);
  return `<?xml version="1.0" encoding="utf-8"?><feed xmlns="http://www.w3.org/2005/Atom" xml:lang="en-GB"><id>${xml(id('feed'))}</id><title>InFlite status</title><subtitle>When something stops working, and when it’s back</subtitle><link href="${xml(env.OWN)}/"/><link rel="self" type="application/atom+xml" href="${xml(env.OWN)}/feed.xml"/><author><name>InFlite</name></author><updated>${iso(all[0]?.at ?? 0)}</updated>${all.map(entry).join('')}</feed>`;
}
