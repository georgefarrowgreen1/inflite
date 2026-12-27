// Addresses, and what each one shows. A screen is a list or a page in the middle; an open item is a pane beside it on a
// wide screen and over it on a phone, where Back always goes to the list it was opened from.
//
//   go('/item/itm_1')            also what any <a href> to a place in the app does by itself
//   go('/library', { replace: true });  back()
//   at.value                     { path, list, pane?, … }: what's on the screen now
//   useTitle('Lisbon')           names the browser's tab, once the screen knows better than the table below
//   useBeside('/item/itm_1')     for a list: what's worth showing beside it on a wide screen while nothing's open
import { createContext, type ComponentChildren } from 'preact';
import { signal } from '@preact/signals';
import { useContext, useEffect, useLayoutEffect } from 'preact/hooks';
import type { Place } from '@inflite/ui';
import { ALONE, NAME, elsewhere } from './alone.ts';
import { load } from './load.ts';

export type ScreenName = 'welcome' | 'day' | 'week' | 'month' | 'item' | 'people' | 'person' | 'chat' | 'chat-gen1' | 'ask-link' | 'library' | 'bin' | 'note' | 'trip' | 'space' | 'ask' | 'weather' | 'fitness' | 'record' | 'astra' | 'money' | 'mail' | 'settings' | 'connections' | 'access' | 'assistant' | 'sees' | 'likes' | 'more' | 'jobs' | 'checked' | 'allow' | 'about' | 'contact' | 'stayed' | 'leaving' | 'not-found';
/** What every screen is given. `params` are from the address below, `query` is what follows ?, `pane` is whether it's the open item. */
export interface ScreenProps { params: Record<string, string>; query: Record<string, string>; pane: boolean }
export interface Shown { screen: ScreenName; params: Record<string, string>; query: Record<string, string>; title: string }
export interface Where {
  path: string; list: Shown; pane?: Shown; /** the address of what's in the middle: `path` itself, or the list a pane was opened from */ under: string; /** what the pane is one of */ up?: string;
  place?: Place; /** a deep app: both columns */ wide: boolean; /** no places beside it: joining, and letting something in */ bare: boolean; /** the screen has all of it: no places, dock or title round it, for what's used while riding */ whole: boolean; /** can be seen without signing in */ open: boolean;
  /** what an open item is a page about, which is where back goes from it */ inside?: string;
}

interface Way {
  at: string; screen: ScreenName; title: string; params?: Record<string, string>; place?: Place;
  /** an open item: the list it belongs beside when it's the first thing opened */ beside?: string;
  /** always beside its own list, wherever it was opened from */ own?: boolean; /** a page about the item whose address this is without its last part */ inside?: boolean; /** what it's one of, where that's beside the same list: a phone's arrow goes there */ up?: string;
  wide?: boolean; bare?: boolean; whole?: boolean; open?: boolean;
}
/** One of Fitness's own: beside its list when it has one, or both columns. */
const ofFitness = (at: string, is: string, title: string, list?: string): Way => ({ at: `/fitness${at}`, screen: 'fitness', title, params: { is }, ...(list ? { beside: `/fitness/${list}`, own: true } : { wide: true }) });
/** A page whose title is its address. */
const named = (x: string) => x[0]!.toUpperCase() + x.slice(1);
/** `:name` is one part, `*name` is the rest. The first that fits. */
export const ways: Way[] = [
  // (today is a page as wide as there's room for; any other day is a list, with what's opened beside it)
  ...['/', '/day'].map((at): Way => ({ at, screen: 'day', title: 'Today', place: 'day', wide: true })), { at: '/day/:date', screen: 'day', title: 'Today', place: 'day' }, ...['/new', '/new/:type'].map((at): Way => ({ at, screen: 'day', title: 'Today', place: 'day', wide: true, params: { new: 'yes' } })),
  ...(['week', 'month'] as const).flatMap((x): Way[] => ['', '/:date'].map((on) => ({ at: `/${x}${on}`, screen: x, title: named(x), place: 'day', wide: true }))),
  { at: '/item/:id', screen: 'item', title: 'Item', beside: '/' },
  { at: '/people', screen: 'people', title: 'People', place: 'people' }, { at: '/people/mail/:thread', screen: 'mail', title: 'Mail', beside: '/people' },
  // (a chat, and what's about it. The code in a link to chat is after #, where no server's ever sent it: its screen reads it from there)
  ...(['chat', 'group'] as const).flatMap((kind): Way[] => [{ at: `/people/${kind}/:id`, screen: 'chat', title: 'Chat', beside: '/people', params: { kind } }, { at: `/people/${kind}/:id/about`, screen: 'chat', title: 'About this chat', beside: '/people', inside: true, params: { kind, about: 'yes' } }]),
  { at: '/people/ask', screen: 'ask-link', title: 'A link to chat', beside: '/people' }, { at: '/people/:id', screen: 'person', title: 'Person', beside: '/people' },
  { at: '/library', screen: 'library', title: 'Library', place: 'library' }, { at: '/library/folder/:folder', screen: 'library', title: 'Library', place: 'library' }, { at: '/search', screen: 'library', title: 'Search', place: 'library', params: { search: 'yes' } }, { at: '/bin', screen: 'bin', title: 'Bin', place: 'library' },
  { at: '/note/:id', screen: 'note', title: 'Note', beside: '/library' }, { at: '/list/:id', screen: 'note', title: 'List', beside: '/library' }, { at: '/file/:id', screen: 'item', title: 'File', beside: '/library' }, { at: '/trip/:id', screen: 'trip', title: 'Trip', beside: '/library' },
  { at: '/space/:id', screen: 'space', title: 'Space', place: 'library' },
  // (a job to be read before it's anybody's, and what one left: pages by themselves, as they're come to from the assistant or a notice)
  { at: '/ask/job/:job', screen: 'jobs', title: 'Job', bare: true }, { at: '/ask/left/:run', screen: 'jobs', title: 'Left for you', bare: true },
  // (a line an assistant suggested remembering: a page by itself, as it's come to from the assistant)
  { at: '/ask/like/:like', screen: 'likes', title: 'Remember this?', bare: true },
  { at: '/ask', screen: 'ask', title: 'Ask', place: 'ask' }, { at: '/ask/plan/:plan', screen: 'ask', title: 'Ask', place: 'ask' }, { at: '/ask/checked/:id', screen: 'checked', title: 'What was checked', beside: '/ask' }, { at: '/ask/:id', screen: 'ask', title: 'Ask', place: 'ask' },
  { at: '/weather', screen: 'weather', title: 'Weather', wide: true, open: true }, { at: '/weather/day/:day', screen: 'weather', title: 'Day', beside: '/weather', own: true, open: true }, { at: '/weather/map', screen: 'weather', title: 'Rain map', beside: '/weather', own: true, open: true, params: { map: 'yes' } }, { at: '/weather/*rest', screen: 'weather', title: 'Weather', wide: true, open: true },
  { at: '/fitness', screen: 'fitness', title: 'Fitness', wide: true }, { at: '/fitness/record', screen: 'record', title: 'Record', whole: true },
  // (`is`: which of Fitness's own screens, by the name screens/fitness.tsx has for it. An address never says where anyone is: it stays in the browser's history)
  ...([['season', 'Your season'], ['plan', 'Your plan'], ['activities', 'Activities'], ['workouts', 'Workouts'], ['progress', 'Progress'], ['races', 'Races'], ['gear', 'Bikes and shoes'], ['friends', 'Friends'], ['numbers', 'Your numbers'], ['sources', 'Where it comes from'], ['routes', 'Routes'], ['ride', 'Ride'], ['you', 'You']] as const).map(([is, title]) => ofFitness(`/${is}`, is, title)),
  ofFitness('/season/what-if', 'what-if', 'What if?'), ofFitness('/plan/new', 'make-plan', 'Make a plan'), ofFitness('/session/:id', 'session', 'Session', 'plan'), ofFitness('/workouts/new', 'write-workout', 'Write a workout', 'workouts'), ofFitness('/workouts/:id', 'workout', 'Workout', 'workouts'),
  ofFitness('/activities/:id', 'activity', 'Activity', 'activities'), ofFitness('/activities/:id/review', 'review', 'Each effort', 'activities'), ofFitness('/progress/year/:year', 'year', 'The year', 'progress'), ofFitness('/progress/:part', 'part', 'Progress', 'progress'),
  ofFitness('/races/:id', 'race', 'Race', 'races'), ofFitness('/gear/:id', 'one-gear', 'Bikes and shoes', 'gear'), ofFitness('/friends/:space', 'space', 'Friends'), ofFitness('/routes/new', 'route-new', 'Plan a route'), ofFitness('/routes/:id', 'route', 'Route'),
  { at: '/fitness/*rest', screen: 'fitness', title: 'Fitness', wide: true },
  { at: '/astra', screen: 'astra', title: 'Astra', wide: true }, ...([['ride', 'Ride'], ['garage', 'Garage'], ['phone', 'Second screen']] as const).map(([is, title]): Way => ({ at: `/astra/${is}`, screen: 'astra', title, whole: true, params: { is } })),
  ...([['events', 'Events'], ['times', 'Times'], ['mac', 'Astra for Mac']] as const).map(([is, title]): Way => ({ at: `/astra/${is}`, screen: 'astra', title, wide: true, params: { is } })), { at: '/astra/event/:id', screen: 'astra', title: 'Event', beside: '/astra/events', own: true, params: { is: 'event' } },
  { at: '/money', screen: 'money', title: 'Money', wide: true }, { at: '/money/held/:id', screen: 'money', title: 'Investment', beside: '/money/held', own: true }, { at: '/money/company', screen: 'money', title: 'Investment', beside: '/money/held', own: true }, { at: '/money/*rest', screen: 'money', title: 'Money', wide: true },
  { at: '/mail', screen: 'mail', title: 'Mail' }, { at: '/mail/box/:box', screen: 'mail', title: 'Mail' }, { at: '/mail/new', screen: 'mail', title: 'New message', beside: '/mail', own: true, params: { new: 'yes' } }, { at: '/mail/:thread', screen: 'mail', title: 'Mail', beside: '/mail', own: true },
  { at: '/settings/jobs', screen: 'jobs', title: 'Jobs', beside: '/settings', own: true }, { at: '/settings/jobs/:id', screen: 'jobs', title: 'Job', beside: '/settings', own: true, up: '/settings/jobs' },
  { at: '/settings/likes', screen: 'likes', title: 'How I like things', beside: '/settings', own: true },
  { at: '/settings', screen: 'settings', title: 'Settings' }, { at: '/settings/access', screen: 'access', title: 'What can get in', beside: '/settings', own: true }, { at: '/settings/access/:id', screen: 'assistant', title: 'Assistant', beside: '/settings', own: true, up: '/settings/access' }, { at: '/settings/access/:id/sees', screen: 'sees', title: 'What it sees', beside: '/settings', own: true, inside: true }, { at: '/settings/connections', screen: 'connections', title: 'Connections', beside: '/settings', own: true }, { at: '/settings/connections/:id', screen: 'connections', title: 'Connections', beside: '/settings', own: true, up: '/settings/connections' }, { at: '/settings/:section', screen: 'settings', title: 'Settings', beside: '/settings', own: true }, ...['addresses', 'senders', 'who'].map((x): Way => ({ at: `/settings/mail/${x}`, screen: 'settings', title: 'Settings', beside: '/settings', own: true, up: '/settings/mail', params: { section: `mail/${x}` } })), { at: '/settings/people/first', screen: 'settings', title: 'Settings', beside: '/settings', own: true, params: { section: 'people/first' } }, { at: '/settings/assistants/everyone', screen: 'settings', title: 'Settings', beside: '/settings', own: true, params: { section: 'assistants/everyone' } },
  { at: '/ask/more/:id', screen: 'more', title: 'Let it see more', bare: true }, { at: '/apps/allow', screen: 'allow', title: 'Let an app in', bare: true }, { at: '/qr/:qr', screen: 'allow', title: 'Sign in another device', bare: true },
  { at: '/welcome', screen: 'welcome', title: 'Welcome', bare: true, open: true }, { at: '/join', screen: 'welcome', title: 'Join', bare: true, open: true, params: { step: 'join' } }, { at: '/signin', screen: 'welcome', title: 'Sign in', bare: true, open: true, params: { step: 'signin' } }, { at: '/recover', screen: 'welcome', title: 'Get back in', bare: true, open: true, params: { step: 'recover' } }, { at: '/undo', screen: 'welcome', title: 'Undo', bare: true, open: true, params: { step: 'undo' } },
  { at: '/welcome/back', screen: 'welcome', title: 'Come back in', bare: true, open: true, params: { step: 'come-back' } }, { at: '/welcome/stop', screen: 'welcome', title: 'Stop it', bare: true, open: true, params: { step: 'stop' } },
  { at: '/contact', screen: 'contact', title: 'Get in touch', bare: true, open: true }, { at: '/stayed/:what', screen: 'stayed', title: 'Not here now', open: true },
  ...['about', 'privacy', 'terms', 'status'].map((x): Way => ({ at: `/${x}`, screen: 'about', title: named(x), bare: true, open: true, params: { page: x } })),
];
/** Addresses that are written down elsewhere, or that people guess. */
export const MOVED: Record<string, string> = { '/trips': '/library?kind=trip', '/notes': '/library?kind=note', '/lists': '/library?kind=list', '/files': '/library?kind=file', '/library/bin': '/bin', '/trash': '/bin', '/mail/box/bin': '/bin?kind=mail', '/storage': '/settings/storage', '/spaces': '/settings/spaces', '/connections': '/settings/connections', '/changes': '/settings/changes', '/chat': '/people', '/chats': '/people', '/markets': '/money', '/fitness/astra': '/astra', '/alerts': '/', '/add': '/new', '/items': '/library', '/settings/account': '/settings', '/mail/standalone': '/mail', ...(ALONE ? { '/': `/${ALONE}` } : {}) };
/** The first generation named its screens after the #. (Mail had a page of two parts, and so had Chat's way in.) Of ours with one part, only two have anything there; and two things it may carry are read by what they open. (Its Weather called a place's name something else, and by itself had its places at the front of its address.) */
const NAMED = /^\/(?!join|undo)(\w*|chats\/in|mail\/standalone)\/?(\?[^#]*)?#(?!places=|notify=)|^\/weather\/?\?.*\bname=/;
/** Whether an address may be one of the first generation's: named like one, or nothing of ours. Where each of those is now is a table (old.ts), fetched only then. */
export const isOld = (url: string) => NAMED.test(url) || ALONE && url.startsWith('/?') || !MOVED[plain(url.split(/[?#]/)[0]!)] && look(url).list.screen === 'not-found';
/** What it is now. When that can't be found out, it's the place it was in. */
const nowAt = (url: string, wanted?: () => boolean) => load.quietly(() => import('./old.ts')).then((m) => m.nowAt(url, wanted)).catch(() => /^\/\w*/.exec(url)![0]);
// (two slashes at the front would be another site)
const one = (path: string) => path.replace(/^\/+/, '/'); export const plain = (path: string) => one(path).replace(/(.)\/+$/, '$1');
// (auth and account are the first generation's pages, at the address the two share)
const ELSEWHERE = /^\/((v2|api|gen1|mcp|oauth|frame|\.well-known|assets|auth|account)(\/|$)|hive\/.)/;
/** Whether this app shows what's there: files and the API aren't screens. */
export const isPlace = (path: string) => !ELSEWHERE.test(path) && !/\.\w{1,12}$/.test(path);

const partsOf = (p: string) => p.split('/').filter(Boolean);
function fits(way: string, path: string[]): Record<string, string> | null {
  const w = partsOf(way), out: Record<string, string> = {};
  for (let i = 0; i < w.length; i++) { const x = w[i]!, p = path[i]; if (x[0] === '*') { if (p === undefined) return null; out[x.slice(1)] = path.slice(i).join('/'); return out; } if (p === undefined) return null; if (x[0] === ':') out[x.slice(1)] = p; else if (x !== p) return null; }
  return w.length === path.length ? out : null;
}
const split = (url: string) => { const u = new URL(url, 'https://in.app'); return { path: plain(u.pathname), query: Object.fromEntries(u.searchParams), search: u.search }; };
function find(url: string): { way: Way; shown: Shown } {
  const { path, query } = split(url); let parts: string[]; try { parts = partsOf(path).map(decodeURIComponent); } catch { parts = ['', '']; }
  for (const way of ways) { const p = fits(way.at, parts); if (p) return { way, shown: { screen: way.screen, params: { ...p, ...way.params }, query, title: way.title } }; }
  return { way: { at: '', screen: 'not-found', title: 'Nothing here' }, shown: { screen: 'not-found', params: { path }, query, title: 'Nothing here' } };
}
/** What an address shows. `under`: the list that was in the middle when it was opened. */
export function look(url: string, under?: string): Where {
  const { way, shown } = find(url), here = { path: url, open: !!way.open, bare: !!way.bare, whole: !!way.whole }; if (!way.beside) return { ...here, list: shown, under: url, place: way.place, wide: !!way.wide };
  const was = under ? find(under).way : null, own = find(way.beside).way.screen;
  const stays = was && !was.beside && !was.bare && !was.whole && was.at && (way.own ? was.screen === own : was.screen !== 'settings'), base = stays ? under! : way.beside, list = find(base);
  return { ...here, list: list.shown, pane: shown, ...(way.up ? { up: way.up } : {}), under: base, place: list.way.place, wide: !!list.way.wide, ...(way.inside ? { inside: split(url).path.replace(/\/[^/]*$/, '') } : {}) };
}

/* ---- in the browser ---- */
/** `n`: how far along this visit's history; `under`, `list`: the list beneath a pane, and how far along that is, when it's there to go back to; `over`: what this is a page about is one step back; `from`: the address before it. */
interface Trail { n: number; under?: string; list?: number; over?: boolean; from?: string }
export const at = signal<Where>(look('/'));
const trail = (): Trail => { const s = history.state as Partial<Trail> | null; return s && typeof s.n === 'number' ? s as Trail : { n: 0 }; };
const here = () => one(location.pathname) + location.search;
interface Scroll { page: number; list: number; pane: number }
const TOP: Scroll = { page: 0, list: 0, pane: 0 }, scrolls = new Map<number, Scroll>(), boxes = () => ({ list: document.querySelector<HTMLElement>('#main')?.parentElement, pane: document.querySelector<HTMLElement>('#pane') });
const mark = () => { const b = boxes(); scrolls.set(trail().n, { page: scrollY, list: b.list?.scrollTop ?? 0, pane: b.pane?.scrollTop ?? 0 }); };
const soon = (go: () => void) => { requestAnimationFrame(() => requestAnimationFrame(go)); };
/** Puts a screen back where it was. What's in it may still be arriving, so it's tried for a second. */
function scrollBack(to: Scroll, n: number, tries = 60) {
  const b = boxes(); if (Math.abs(scrollY - to.page) > 1) scrollTo(0, to.page); if (b.list && b.list.scrollTop !== to.list) b.list.scrollTop = to.list; if (b.pane && b.pane.scrollTop !== to.pane) b.pane.scrollTop = to.pane;
  const there = Math.abs(scrollY - to.page) <= 1 && (!b.list || Math.abs(b.list.scrollTop - to.list) <= 1); if (!there && tries && trail().n === n) requestAnimationFrame(() => scrollBack(to, n, tries - 1));
}
/** What moves one screen into the next, once it's here (motion.ts), and whether it has seen to `set` and `after` by itself. `after(true)` only puts things where they go. `by`: the browser went there. */
export const way: { move?: (was: Where, next: Where, set: () => void, after: (first?: boolean) => void, by?: PopStateEvent) => boolean } = {};
/** Shows an address, and puts focus and scrolling where someone would expect them. `still`: the cursor is left in the list. */
function show(next: Where, back?: Scroll, still?: boolean, by?: PopStateEvent) {
  const was = at.peek(), set = () => { at.value = next; name(); }, n = trail().n;
  const list = was.under !== next.under, pane = was.pane && was.path !== next.path && !next.pane ? 'shut' : next.pane && (was.path !== next.path) ? 'new' : '';
  // (before the new item is drawn: a chat then puts itself at its newest, and is left there)
  const old = boxes().pane; if (pane === 'new' && !back && old) old.scrollTop = 0;
  const after = (first?: boolean) => {
    if (trail().n !== n) return; const b = boxes();
    if (back) scrollBack(back, n, first ? 0 : 60); else { if (list) { scrollTo(0, 0); if (b.list) b.list.scrollTop = 0; } } if (first) return;
    // (a screen that has put the cursor somewhere itself knows best)
    const on = document.activeElement; if (still || on && on !== document.body && on.matches('input, textarea, select, [contenteditable], dialog *')) return;
    if (pane === 'new') b.pane?.focus({ preventScroll: true });
    else if (pane === 'shut') (document.querySelector<HTMLElement>(`#main a[href="${CSS.escape(was.path)}"]`) ?? document.querySelector<HTMLElement>('#main'))?.focus({ preventScroll: true });
    else if (list) document.querySelector<HTMLElement>('#main')?.focus({ preventScroll: true });
  }; if (!way.move?.(was, next, set, after, by)) { set(); soon(() => after()); }
}
/** Goes up each time someone asks for the place they're already in: Day goes back to today. */
export const again = signal(0);
const titled = (t: string) => ALONE && t === NAME ? t : `${t} · ${NAME}`;
/** What the list and what's open each say they're called, while they're on the screen. The tab has the open one's, and the list's again once that's shut. */
const said: { list?: string; pane?: string } = {};
const name = () => { const w = at.peek(), is = w.pane ? 'pane' : 'list'; document.title = titled(said[is] ?? w[is]!.title); };
/** Names the browser's tab after what's on the screen, once it's known. (As it's drawn, and not a moment after: until then the tab would have another page's name.) */
export function useTitle(title: string | null | undefined) {
  const still = useContext(OnlyShown), is = still === false ? 'pane' : 'list';
  useLayoutEffect(() => { if (!title || still) return; said[is] = title; name(); return () => { if (said[is] === title) { delete said[is]; name(); } }; }, [title, still]);
}

/* ---- beside a list, while nothing's open ---- */
/** On a wide screen a list with nothing open shows what it thinks is worth seeing. It isn't an open item: the address, the
 *  focus and what's been read stay as they were, until someone uses it. Then it's the open item, as if they'd pressed its line.
 *  True for that, false in an open item, and undefined in a list or a page. */
export const OnlyShown = createContext<boolean | undefined>(undefined);
/** A sheet that belongs to no page, from a file that's only fetched when there's something to ask (parts/shared.tsx). The shell draws it. */
export const asks = signal<ComponentChildren>(null);
/** Whether there's room for a third column: the shell says. */
export const roomy = signal(false);
interface Aside { of: string; href?: string | null; held?: boolean; used?: number }
/** `of`: the list's own address. `href`: undefined while it isn't known, null when there's nothing worth it. `held`: it stays
 *  while it's still in the list, whatever comes after it. `used`: when someone last looked through it. */
export const beside = signal<Aside>({ of: '' });
/** How long a list that follows the clock is held for someone who's stopped looking. */
const LEFT = 60 * 60e3;
/** What's beside the list now, when that's something nobody has opened. */
export const besideNow = (): string | null => { const w = at.value, b = beside.value; return roomy.value && !w.pane && !w.wide && b.of === w.under ? b.href ?? null : null; };
/** Whether an address is something that opens beside a list, rather than a place of its own. */
export const opensBeside = (href: string) => !!look(href).pane;
/** Whether what's beside a list goes on being it, when `href` is what the list would choose now. */
export const staysBeside = (b: Aside, of: string, href: string | null | undefined, still: ((was: string) => boolean) | undefined, clock: boolean, now = Date.now()): boolean =>
  b.of === of && !!b.href && (href === undefined || !!b.held && !!still?.(b.href) && !(clock && b.used !== undefined && now - b.used > LEFT));
/** For a list. `still`: whether what was chosen before is still in it, so that something newer doesn't take the place of what's
 *  being looked at. `stale`: the list is from last time, so what it chooses is only held once it has been checked, or used. `clock`: it's what's
 *  on now or next, so it's only held once it's used, and for an hour after that. */
export function useBeside(href: string | null | undefined, still?: (was: string) => boolean, stale: boolean | 'clock' = false): void {
  const of = at.value.under, b = beside.peek(), stays = staysBeside(b, of, href, still, stale === 'clock'); useEffect(() => { if (!stays) beside.value = { of, href, held: !stale }; }, [of, href, stays, stale]);
}
/** Someone's looking through what's beside the list, so it stays. (Nothing's drawn again for each turn of the wheel.) */
export const holdBeside = (): void => { const b = beside.peek(); if (!b.href) return; if (b.held) b.used = Date.now(); else beside.value = { ...b, held: true, used: Date.now() }; };
/** What was beside it has been used, so it's opened: nothing moves, and Back is the way to the list by itself. */
export function openBeside(): void {
  const href = besideNow(), next = href && look(href, at.peek().under); if (!next || !next.pane || next.under !== at.peek().under) return; mark(); const n = trail().n;
  for (const k of scrolls.keys()) if (k > n) scrolls.delete(k); history.pushState({ n: n + 1, under: next.under, list: n } satisfies Trail, '', href); at.value = next; name();
  // (whatever they pressed may have made way for the thing itself)
  soon(() => { if (document.activeElement === document.body) boxes().pane?.focus({ preventScroll: true }); });
}

// (finding out where an old one is takes a moment, and whatever's opened meanwhile is what they want)
let latest = 0;
/** `still`: what's open beside a list follows the cursor through it, which stays where it is. */
export function go(to: string, o: { replace?: boolean; still?: boolean } = {}): void {
  const u = new URL(to, location.href), all = one(u.pathname) + u.search + u.hash, mine = ++latest, wanted = () => mine === latest; if (u.origin === location.origin && isPlace(u.pathname) && isOld(all)) void nowAt(all, wanted).then((x) => { if (wanted()) open(x, o); }); else open(to, o);
}
function open(to: string, o: { replace?: boolean; still?: boolean }): void {
  const u = new URL(to, location.href); if (u.origin !== location.origin || !isPlace(u.pathname)) { location.assign(u.href); return; }
  if (ALONE) { const out = elsewhere(u.pathname); if (out) { location.assign(out + u.pathname + u.search + u.hash); return; } }
  const moved = MOVED[plain(u.pathname)]; if (moved) return open(moved, o);
  const url = plain(u.pathname) + u.search, now = trail(), was = at.peek(), next = look(url, was.under); mark();
  // (the same place again is a way back to the top of it. Days are drawn again there, which would stop a slow scroll short)
  if (url === here() && u.hash === location.hash && !o.replace) { again.value++; const calm = ['day', 'space'].includes(next.list.screen) || matchMedia('(prefers-reduced-motion: reduce)').matches; for (const x of [window, next.pane ? boxes().pane : boxes().list]) x?.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); return; }
  const beneath = !next.pane || next.under !== was.under ? undefined : was.pane ? now.list : now.n, over = !!next.inside && (o.replace ? !!now.over && was.inside === next.inside : was.path.split('?')[0] === next.inside), state: Trail = { n: o.replace ? now.n : now.n + 1, under: next.pane ? next.under : undefined, list: beneath, from: o.replace ? now.from : was.path, ...(over ? { over } : {}) };
  if (o.replace) history.replaceState(state, '', url + u.hash); else { for (const k of scrolls.keys()) if (k > now.n) scrolls.delete(k); history.pushState(state, '', url + u.hash); }
  show(next, undefined, o.still);
}
export const back = (): void => { if (trail().n > 0) history.back(); else go('/', { replace: true }); };
/** Closes the open item: back to its list, the way it was, or to the list it belongs beside when this was the first thing opened. From a page about
 *  an item it's back to the item. */
export function closePane(): void { const s = trail(), w = at.peek(); if (!w.pane) return; if (w.inside) { if (s.over) history.back(); else go(w.inside, { replace: true }); return; } if (s.list !== undefined && s.list < s.n) history.go(s.list - s.n); else go(w.under, { replace: true }); }

/** The arrow over an open item on a phone: to what it's one of, or else to its list. */
export function upPane(): void { const w = at.peek(); if (!w.pane || !w.up) closePane(); else if (trail().from === w.up) history.back(); else go(w.up, { replace: true }); }

/** Which <a> is a way to somewhere in the app: a plain click on this site's own link. */
export function linkOf(e: MouseEvent): string | null {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const a = (e.target as Element | null)?.closest?.('a'); if (!a || !a.href || a.hasAttribute('download') || (a.target && a.target !== '_self')) return null;
  const u = new URL(a.href, location.href); return u.origin === location.origin && isPlace(u.pathname) && !(a.getAttribute('href') ?? '').startsWith('#') ? u.pathname + u.search + u.hash : null;
}
/** For a page whose steps can't all be gone back to (parts/steps.ts): asked first when the browser goes back or forward. True: it has seen to it. */
export const heed: { pop?: () => boolean } = {};
/** Starts from the address the page was opened at. Once, and before anything's drawn: an old address is never seen as something it isn't. */
export async function start(): Promise<void> {
  history.scrollRestoration = 'manual'; const { pathname, hash } = location, was = here() + hash, old = isOld(was), to = old ? await nowAt(was) : plain(pathname) + location.search + hash, path = plain(to.split(/[?#]/)[0]!), s = trail();
  // (one that's still a page of the first generation's: this one is on its way out, so nothing's drawn. When it's where this already is, there's nobody else to ask)
  if (ALONE) { const out = elsewhere(path); if (out) { location.replace(out + to); await new Promise(() => {}); } }
  if (old && !isPlace(path) && path !== plain(pathname)) { location.replace(to); await new Promise(() => {}); } const moved = MOVED[path] ?? to;
  if (moved !== was || history.state === null) history.replaceState({ n: s.n, under: s.under } satisfies Trail, '', moved);
  at.value = look(here(), trail().under); name();
  document.addEventListener('click', (e) => { const to = linkOf(e); if (to !== null) { e.preventDefault(); go(to); } });
  // (someone who opens one from a bookmark while InFlite is open only changes what's after the #)
  addEventListener('popstate', (e) => { if (heed.pop?.()) return; const t = trail(), now = here() + location.hash; if (isOld(now)) go(now, { replace: true }); else { latest++; show(look(here(), t.under), scrolls.get(t.n) ?? TOP, false, e); } });
  addEventListener('scroll', mark, { capture: true, passive: true });
  // (reloaded, or put away by a phone and opened again)
  addEventListener('pagehide', () => { mark(); try { sessionStorage.setItem('scroll', JSON.stringify([here(), scrolls.get(trail().n)])); } catch { /* storage is off */ } });
  try { const [path, to] = JSON.parse(sessionStorage.getItem('scroll') ?? '[]') as [string?, Scroll?]; if (path === here() && to) scrollBack(to, trail().n, 240); } catch { /* storage is off */ }
}
