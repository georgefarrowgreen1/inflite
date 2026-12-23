// What a look comes to: two bad ones in a row and something's wrong, two good ones and it's over. And how that's said, in words that
// say what it means for whoever's reading, and never why, or who it's happened to.
import type { StatusPart } from '@inflite/contract';
import { MIN } from './env.ts';
import { partOf, shown } from './list.ts';
import { covered, type Incident, type Look, type Seen, type Work } from './save.ts';
import type { Note } from './tell.ts';

/** What fails within this long of something that's just begun is the same thing. */
const TOGETHER = 15 * MIN;
/** seen: each part as it now is, those that weren't looked at too. wrong: parts there's nothing open about yet. to: what they join, or null for one of its own. over: what's ended. */
export interface Outcome { seen: Seen[]; looked: (Seen & { spared: boolean })[]; wrong: StatusPart[]; to: Incident | null; over: Incident[] }
/** `open`: all that isn't over. Those the owner began are theirs to end, and what planned work covers begins nothing. */
export function reckon(was: readonly Seen[], looks: readonly Look[], open: readonly Incident[], planned: readonly Work[], now: number): Outcome {
  const had = new Map(was.map((s) => [s.part, s])), auto = open.filter((x) => x.kind === 'auto'), held = new Set(auto.flatMap((x) => x.parts));
  // (what it couldn't tell is neither good nor bad, and breaks neither row. spared: not fine during planned work, which counts for nothing)
  const looked = looks.map((l) => { const { bad, good } = had.get(l.part) ?? { bad: 0, good: 0 }, down = l.state === 'down', blind = l.state === 'unknown', spared = (down || l.state === 'slow') && covered(planned, l.part, now); return { ...l, at: now, bad: blind ? bad : down && !spared ? bad + 1 : 0, good: blind ? good : down ? 0 : good + 1, spared }; });
  for (const { spared: _, ...s } of looked) had.set(s.part, s);
  const wrong = looked.filter((s) => s.state === 'down' && s.bad >= 2 && !held.has(s.part)).map((s) => s.part), to = wrong.length ? auto.filter((x) => x.real && now - x.started < TOGETHER).sort((a, b) => b.started - a.started)[0] ?? null : null;
  // (one that's no longer looked at isn't waited for)
  const over = auto.filter((x) => x !== to && x.parts.every((p) => !shown.some((s) => s.id === p) || (had.get(p)?.good ?? 0) >= 2));
  return { seen: [...had.values()], looked, wrong, to, over };
}

/* ---- in words ---- */
export const listed = (all: readonly string[]) => all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}`;
/** "14 minutes", "1 hour 5 minutes", "2 days 3 hours" */
export function lasted(ms: number): string {
  const n = (x: number, what: string) => `${x} ${what}${x === 1 ? '' : 's'}`, and = (a: string, x: number, what: string) => x ? `${a} ${n(x, what)}` : a, m = Math.max(1, Math.round(ms / MIN)), h = Math.floor(m / 60);
  return m < 60 ? n(m, 'minute') : h < 24 ? and(n(h, 'hour'), m % 60, 'minute') : and(n(Math.floor(h / 24), 'day'), h % 24, 'hour');
}
/** In the order they're shown, each once. */
export const inOrder = (parts: Iterable<StatusPart>): StatusPart[] => { const all = new Set(parts); return shown.flatMap((p) => all.has(p.id) ? [p.id] : []); };
const OWN = shown.flatMap((p) => p.group === 'own' ? [p.id] : []), outside = (p: StatusPart) => p.startsWith('x-');
/** list: what it's called among others, where its own name isn't one thing's; no, yes: how it's said when it's alone; many: whether it's more than one. */
const SAID: Partial<Record<StatusPart, { many?: true; list?: string; no?: string; yes?: string }>> = {
  'open': { no: 'InFlite won’t open', yes: 'InFlite is opening again' }, 'signin': { list: 'signing in' }, 'day': { many: true, list: 'your day' }, 'live': { many: true, list: 'notifications' }, 'routes': { list: 'planning routes' }, 'jobs': { list: 'overnight work', no: 'Overnight work isn’t being done', yes: 'Overnight work is being done again' },
  'x-weather': { many: true, list: 'weather forecasts', no: 'Weather forecasts aren’t coming in', yes: 'Weather forecasts are coming in again' }, 'x-prices': { many: true, list: 'share prices', no: 'Share prices aren’t coming in', yes: 'Share prices are coming in again' }, 'x-push': { many: true, list: 'phone notifications', no: 'Phone notifications aren’t getting through', yes: 'Phone notifications are getting through again' },
};
const names = (parts: StatusPart[]) => { const all = parts.length > 1 ? listed(parts.map((p) => SAID[p]?.list ?? partOf(p).name)) : partOf(parts[0]!).name; return all[0]!.toUpperCase() + all.slice(1); }, many = (parts: StatusPart[]) => parts.length > 1 || !!SAID[parts[0]!]?.many;
/** InFlite's own, all of them or too many to name. */
const whole = (parts: StatusPart[]) => OWN.every((p) => parts.includes(p)), several = (parts: StatusPart[]) => parts.length > 3;
/** "Chat isn’t working", "Chat and Mail aren’t working", "Strava isn’t answering". (Once it won’t open, that’s what there is to say) */
export function titleOf(all: Iterable<StatusPart>): string {
  const parts = inOrder(all), [one] = parts; if (!one) return 'Something isn’t working'; if (whole(parts)) return 'InFlite isn’t working'; const alone = parts.length === 1 || one === 'open' ? SAID[one]?.no : undefined; if (alone) return alone;
  const out = parts.every(outside); if (several(parts)) return out ? 'Several services InFlite relies on aren’t answering' : 'Several parts of InFlite aren’t working'; return `${names(parts)} ${many(parts) ? 'aren’t' : 'isn’t'} ${out ? 'answering' : 'working'}`;
}
/** And once it's over: "Chat is working again" */
export function againOf(all: Iterable<StatusPart>): string {
  const parts = inOrder(all), [one] = parts; if (!one) return 'It’s over'; if (whole(parts)) return 'InFlite is working again'; const alone = parts.length === 1 || one === 'open' ? SAID[one]?.yes : undefined; if (alone) return alone;
  const out = parts.every(outside); if (several(parts)) return out ? 'What InFlite relies on is answering again' : 'Everything that wasn’t working is again'; return `${names(parts)} ${many(parts) ? 'are' : 'is'} ${out ? 'answering' : 'working'} again`;
}
const HERE = 'What’s on your devices still opens, and what you change there will be sent when it’s back.', FEED = 'What’s already here from it is fine. What’s new will come when it’s back.', RIDES = 'Rides already here are fine; new ones will come when it’s back.';
const MEANS: Record<StatusPart, string> = {
  'open': HERE, 'signin': 'If you’re already signed in, you still are.', 'day': HERE, 'chat': 'Messages you’ve already had are still on your devices. New ones will come, and yours will go, when it’s back.', 'mail': 'New mail may come late, and what you send will wait.',
  'live': 'Reminders and other notifications may come late, and so may news from the services you’ve connected.', 'routes': 'New routes can’t be planned until it’s back.', 'jobs': 'What InFlite does by itself overnight will be late. Nothing you do is held up.',
  'x-weather': 'Forecasts stay as they last were until they’re back.', 'x-prices': 'Prices stay as they last were until they’re back.', 'x-google': FEED, 'x-microsoft': FEED, 'x-icloud': FEED, 'x-strava': RIDES, 'x-garmin': RIDES, 'x-wahoo': RIDES, 'x-push': 'Open InFlite to see what’s new.',
};
/** What it means for whoever's reading: the first thing said of it. */
export function meansOf(all: Iterable<StatusPart>): string {
  const parts = inOrder(all), means = [...new Set(parts.map((p) => MEANS[p]))]; if (parts.includes('open') || several(parts) && !parts.every(outside)) return HERE;
  if (means.length === 1 && parts.length > 1 && means[0] === FEED) return 'What’s already here from them is fine. What’s new will come when they’re back.'; if (means.length === 1 && parts.length > 1 && means[0] === RIDES) return RIDES.replace('it’s', 'they’re'); return means.length > 3 ? 'What’s already here is fine. What’s new will come when they’re back.' : means.join(' ');
}
/** What's said of it on its page once it's over. */
export const overOf = (parts: Iterable<StatusPart>, ms: number) => inOrder(parts).length ? `${againOf(parts)}. It lasted ${lasted(ms)}.` : 'What this was about isn’t looked at any more.';

/* ---- as it's told ---- */
type Told = Pick<Incident, 'id' | 'title' | 'parts'>;
const noteOf = (x: Told): Pick<Note, 'at' | 'tag' | 'parts'> => ({ at: `/i/${x.id}`, tag: x.id, parts: x.parts });
export const opening = (x: Told, words: string): Note => ({ title: x.title, body: words, ...noteOf(x), begun: true });
/** Something more that's stopped working, for whoever chose that and none of what they'd have heard of already. */
export const joining = (x: Told, more: StatusPart[], words: string): Note => ({ ...opening(x, words), parts: more, but: x.parts.filter((p) => !more.includes(p)) });
export const closing = (x: Told & Pick<Incident, 'started'>, ended: number): Note => ({ title: againOf(x.parts), body: `It lasted ${lasted(ended - x.started)}.`, ...noteOf(x), over: true });
