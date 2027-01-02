// What one space's people have done (./friends-space.tsx): the month so far, a row for each who's said yes to it and in the order InFlite has them, what's coming up, and what they've shared. Nobody's told they're ahead or behind. Pure.
import type { AnswerOf } from '@inflite/contract';
import { over, type View } from '../parts/days.ts';
import type { Asking } from '../screens/ask-link.tsx';
import { glyphOf, hrefOf, type Space } from '../parts/kinds.ts';
import { cap, count, dayName, distance, height, lengthName, monthName, timeAt } from '../parts/words.ts';
import { list, quietly } from './bits.ts';
import { acts, type Page } from './page-bits.ts';
import type { Act, Face, Part, Row } from './paper.ts';
import type { Share } from './parts-kit.ts';

type Lines = AnswerOf<'share.board'>['rows'];
export interface SpaceFit { space: Space; says: string; today: string; now: number; zone: string; me: string; face: (account: string, name: string) => Face; /** undefined until it's known */ rows?: Lines; /** whether they're in it, and share each new one */ set?: { on: boolean; every: boolean }; trouble?: string; days?: View[]; shares?: Share[]; wrong?: string; more: boolean; busy: boolean; own: boolean; off: boolean; notes: Part[] }
const SOON = 4;
/** All of it together: a month that's everybody's. */
export const together = (rows: Lines): string => { const far = rows.reduce((n, r) => n + r.distance, 0), n = rows.reduce((t, r) => t + r.count, 0); return !n ? 'Nobody’s been anywhere yet this month.' : far ? `${distance(far)} between you, in ${count(n, 'outing')}.` : `${count(n, 'outing')} between you.`; };
export function friendsSpacePaper(o: SpaceFit): Page {
  const { space: s, today, zone } = o, month = cap(monthName(today)), off = o.off ? { off: true as const } : {}, rows = (o.rows ?? []).map((r): Row => ({ id: `who:${r.account}`, title: r.account === o.me ? 'You' : r.name, detail: r.count ? [distance(r.distance), lengthName(r.minutes), `${height(r.climb)} up`].join(', ') : 'Nothing yet', face: o.face(r.account, r.name) }));
  const soon = (o.days ?? []).filter((d) => d.date >= today).flatMap((d) => d.moments.filter((m) => m.type === 'event' && !over(m, o.now)).map((m) => ({ m, day: d.date }))).slice(0, SOON).map(({ m, day }): Row => ({ id: `soon:${day}:${m.id}`, title: m.title, detail: [dayName(day, today), m.slot === 'timed' && m.at ? timeAt(zone, m.at) : ''].filter(Boolean).join(', '), glyph: glyphOf(m), href: hrefOf(m) })), may = s.role !== 'view', share = { id: 'share', label: 'Share one of yours', glyph: 'share', ...off };
  const shared: Part[] = !o.shares ? o.wrong ? [{ id: 'wrong', k: 'note', text: o.wrong, acts: [{ id: 'again', label: 'Try again' }] }] : quietly('waiting', 'What’s been shared is on its way.') : o.shares.length ? [{ id: 'shares', k: 'shares', title: 'Shared here', items: o.shares, ...(o.more ? { end: { id: 'more', label: o.busy ? 'Getting more' : 'Show more', ...(o.busy ? { off: true } : {}) } } : {}) }]
    : [{ id: 'nobody', k: 'none', glyph: 'share', title: 'Nobody has shared an outing yet', text: `What you share is only seen by the people in ${s.name}. They see how far, how long and how high, and never where you set off from.` }, ...acts('first', [o.own && { ...share, kind: 'go' as const }])];
  return { title: s.name, says: o.says, look: 'plain', up: { href: '/fitness/friends', label: 'Friends' }, acts: [{ id: 'space', label: `Open ${s.name}`, glyph: 'people', href: `/space/${encodeURIComponent(s.id)}` }, ...(o.own && o.shares?.length ? [share] : [])], parts: [...o.notes,
    ...(o.rows ? rows.length ? [...quietly('month', `${month}. ${together(o.rows)}`), ...list('board', rows)] : quietly('month', `Nobody’s in ${month}’s table yet.`) : []), ...list('soon', soon, { title: 'Coming up', end: { id: 'calendar', label: 'Open the calendar', href: `/space/${encodeURIComponent(s.id)}?show=calendar` } }), ...(o.days && !soon.length ? quietly('soon', `Nothing in the next two weeks.${may ? ' Put a ride in its calendar, and everyone here will see it.' : ''}`) : []), ...shared,
    ...(o.set ? [...list('yours', [{ id: 'on', title: 'Put me in this month’s table', detail: `Everyone in ${s.name} sees how far you’ve been, for how long, and how high.`, turn: { id: 'on', on: o.set.on, ...off } }, { id: 'every', title: 'Share each new one here', detail: 'They see the distance, time and climb. Never where you started, or your heart rate.', turn: { id: 'every', on: o.set.every, ...off } }]), ...(o.trouble ? [{ id: 'trouble', k: 'note', text: o.trouble, bad: true } satisfies Part] : [])] : [])] };
}
/** A link somebody sent so that they can chat (./ask-link.tsx): who it's from, and a yes. */
export function askLinkPaper(x: Asking, notes: Part[]): Page {
  const face: Face | undefined = x.who && { id: x.who.id, name: x.who.name };
  // (their photo's for those who chat with them, so until then it's their letter)
  return { title: x.title.replace(/\.$/, ''), ...(x.text ? { says: x.text } : {}), look: 'plain', up: { href: '/people', label: 'People' }, parts: [...notes, ...(face ? [{ id: 'crowd', k: 'crowd', faces: [face] } satisfies Part] : []), ...(x.wrong ? [{ id: 'wrong', k: 'note', text: x.wrong, bad: true } satisfies Part] : []), ...acts('acts', x.acts.map((a): Act => ({ id: a.id, label: a.label, ...(a.go ? { kind: 'go' as const } : {}), ...(a.off ? { off: true } : {}) })))] };
}
