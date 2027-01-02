// Keeps the iPhone app's own pages going: runs the maker of whatever page this one is at, and of Today, which is kept ready; hands the app
// what they say; and does what's pressed there. Only fetched in the app (native.ts), and only while its own pages are used.
import { base64, small } from './small.ts';
import { Component, render, type ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { unsay } from '@inflite/ui';
import { goes } from '@inflite/ui/goes.ts';
import { underApp } from '../parts/under-app.ts'; import { veiled } from '../parts/veiled.ts';
import { under } from '@inflite/ui/orb-live.ts';
import { Quiet, load, me, onGone, shut, state } from '../data.ts';
import { ask, hello, tv } from '../native.ts';
import { older } from '../older.ts';
import { mustTouch } from '../parts/must-touch.ts';
import { nowHere } from '../parts/now.ts';
import { addDays, instantOn } from '../parts/words.ts';
import { at, back, go, heed } from '../router.ts';
import { behindOf } from './behind.ts';
import { coverOf, sheetOf } from './cover.ts';
import { daily, deep14, glassy, locksHere, mind11, rides, fits7, rest8, shelf13, whole } from './here.ts';
import { insteadOf } from './instead.ts';
import { KEEPS, keeping } from './keep.ts';
import { isShutAt, shutting, turned } from './locks.ts';
import type { Does, Maker, SendPic } from './made.ts';
import { PAGES } from './pages.ts';
import { LOCKS, NATIVE, SINCE14, SINCE4, SINCE6, SINCE7, SINCE8, isNative, type Act, type Paper } from './paper.ts';
import { STUDIO } from './engine.ts';
import { GLASS, overRide } from './over-ride.ts';
import { goBack, inner, taken as ours } from './ride-studio.ts';
import { SHEET, reading, studioOpen } from './reads.ts';
import { worn } from './skin.ts';
import { earlyOf } from './early.ts';
import { tell } from './tiles.ts';
import { WAY_IN, wayIn } from './way-in.ts';
import { forgetBig } from './whole-send.ts';
import { mustSee, readingWay, wayStep } from './way-read.ts';

const does = new Map<string, Does>(), pics = new Set<string>();
const quietly = (p: Promise<unknown>) => { p.catch(() => {}); }, plain = (url: string) => url.split(/[?#]/)[0]!;
/** What's open over the page, as the app has it. */
const sheet = sheetOf({ paper: async (paper) => isShutAt(at.peek().path) ? null : ask('native.paper', { paper }), none: async (path) => isShutAt(at.peek().path) ? null : ask('native.none', { path }) }, SHEET, () => watched());
function over(paper: Omit<Paper, 'at'> | null, what: Does): void { if (paper) does.set(SHEET, what); else does.delete(SHEET); sheet.put(paper); }
/** Reading this page (reads.ts), where the app draws whatever's read. */
let reads: ReturnType<typeof reading> | undefined, blind = false;
const cover = coverOf({ paper: (paper) => ask('native.paper', { paper }), none: (path) => ask('native.none', { path }), said: (text, act) => tellApp(text, act), changed: () => rests() }, () => plain(at.peek().path), (text) => [...document.querySelectorAll('.i-toast span')].some((x) => x.textContent === text), unsay);
/** Those the app opens on another time, before this one has started: only made ones, and each only as its maker says it may be kept. */
const keep = keeping({ can: () => hello.peek()?.can.keeps === true, who: () => me.peek()?.account, till: () => { const { zone, today } = nowHere(); return instantOn(zone, addDays(today, 1), '00:00'); }, keep: (paper, till) => ask('native.keep', { paper, till }) });
/** Where one of Astra's own screens is read just now, over whatever that address would say of itself. */
let held: string | undefined;
/** The pages this one's got to as well: until then, the app shows the page as it kept it. What's pressed on it by then waits for this one, in the order it was pressed, and five seconds at most: but for which of Fitness's or Library's pages is open, which the app says only once. */
const ready = new Set<string>(), early = earlyOf((path, id, value) => { replays = true; try { void does.get(path)?.[id]?.(value); } finally { replays = false; } }, 5000, (id) => id === 'page');
/** What's being done now was pressed a while ago, before this page had got to it. A browser asks for no files then: only as something's pressed. */
let replays = false; export const isLate = (): boolean => replays;
/** Whether this app came after that page did. */
const since = (way: string): boolean => (whole() || !SINCE4.includes(way)) && (rides() || !SINCE6.includes(way)) && (fits7() || !SINCE7.includes(way)) && (rest8() || !SINCE8.includes(way)) && (deep14() || !SINCE14.includes(way)) && (locksHere() || !LOCKS.includes(way));
/** Those of the newest pages whose maker has nothing to say of them as they are: they're read, as any other page is. */
const left = new Set<string>(), newest = (path: string): boolean => SINCE4.includes(fits(path)?.way ?? '');
/** Whether a maker says what's on it, and nothing's read there. */
const made = (path: string): boolean => isNative(path) && !left.has(path) && since(fits(path)?.way ?? '');
/** Those that are the web's own where their maker has nothing to say, as they can't be read: Ask as it was, Astra's picture of the road, and a chat. Any other is read, so the app always has a page of its own for it. */
const WEBS = ['/ask', '/astra', '/astra/ride', '/people/chat/:id', '/people/group/:id'], read = (way: string): boolean => SINCE4.includes(way) || whole() && !WEBS.includes(way);
/** How long the page they're at may say nothing before the app's told it's on its way, and before they are. An app that's out shows the web's own page over it after six seconds of nothing, as on a slow connection. */
const QUIET = 1500, LATE = 12_000;
/** What's said of a page that hasn't been got to: what it's called, where that's known without it. */
export const onItsWay = (title: string, late: boolean): Omit<Paper, 'at'> => ({ title, look: 'plain', waiting: true, parts: late ? [{ id: 'late', k: 'say', text: 'Still on its way. The connection’s slow.' }] : [] });
const none = (path: string) => { early.drop(path); does.delete(path); cover.put(path, null); keep.put(path, null); };
/** (a page that's locked is the app's own cover, and nothing's said of it, not even that there's none: Chat's pages are made of what it has itself, which nothing's taken out of) */
function said(path: string, paper: Omit<Paper, 'at'> | null, what: Does = {}, kept?: Omit<Paper, 'at'>) { if (isShutAt(path)) return; if (!paper) return none(path); does.set(path, what); cover.put(path, paper); keep.put(path, made(path) && kept || null); ready.add(path); /* (one that's still on its way may not have what was pressed on it yet) */ early.here(path, (id) => !!what[id]); }
/** Small, and as a JPEG: the app only ever shows them small. */
export const sendPic: SendPic = (key, src) => {
  if (pics.has(key)) return; pics.add(key);
  void (async () => {
    await ask('native.pic', { key, jpeg: await small(src) });
  })().catch(() => { pics.delete(key); });
};
/** One that's made already, as big as it's to be. */
const sendMade = (key: string, make: () => Promise<Blob>): void => { if (pics.has(key)) return; pics.add(key); void make().then((jpeg) => jpeg.arrayBuffer()).then((b) => ask('native.pic', { key, jpeg: base64(new Uint8Array(b)) })).catch(() => { pics.delete(key); }); };
/** Something said in passing, with a way to undo it: over the app's own page, where this one's can't be seen. */
let undo: (() => unknown) | undefined;
export function tellApp(text: string, act?: { label: string; does: () => unknown }): void { undo = act?.does; const a: Act | undefined = act && { id: 'said:undo', label: act.label }; quietly(ask('native.said', { text: text.slice(0, 500), ...(a ? { act: a } : {}) })); }
/** Something's been locked: what the app has, or has been told to keep, was said with it in. So all of it's said again, as each page is drawn without it (usePaper), and nothing that was going to be is. The pages themselves stay as they are, with whatever's half written or half planned on them. */
function afresh(): void { cover.clear(); keep.anew(); ready.clear(); forgetBig(); undo = undefined; unsay(); }
/** Once the app knows that (it let go of all that was said before then), and as something opens: every page that's here is said again, the same or not, and so is a sheet that changed under the cover. */
const again = (): void => { cover.clear(); keep.anew(); sheet.again(); reads?.soon(); };
/** The app's own page covers this one just now. */
export const covered = cover.on; under.is = cover.on;
/** Nothing goes on moving under there, where it can't be seen, and it all goes on from where it was as this page shows (packages/ui/src/glass.css). On a TV it's this page that's looked at. */
const rests = (): void => { const to = document.documentElement.dataset; underApp.value = cover.on() && !tv.peek().on; if (underApp.peek()) to.under = ''; else delete to.under; };
/** A sheet or a question that's open here, or a passkey that's being asked for: the web page shows for as long as it is. The phone asks for a passkey itself,
 *  over whatever's there, and only in the moment something's pressed, so nothing's waited for first: this page is there under the app's own all the while. */
let watched = (): void => {};
/** The one more press a passkey wants (../older.ts) has to be on this page itself, in an app that doesn't see to it. */
const touches = (): boolean => older.peek()?.why === 'press' && mustTouch();
/** How soon iOS refuses what it takes for nobody's press (../session.ts), and how many times running it has. After two, the one more press they were asked for didn't count as one either: on a step of signing in, this page itself is then what they press, as it was before the app drew those. */
const AT_ONCE = 600; let quick = 0; const seen = (n: number): void => { quick = n; mustSee.value = n > 1; };
function watch(): void {
  let asking = 0, was = false; const look = () => { const is = !tv.peek().on && (asking > 0 || touches() || (reads ? blind || sheet.refused() : !!document.querySelector('dialog[open]'))); if (is === was) return; was = is; if (is && (asking || touches())) over(null, {}); void cover.open(is); if (!is) reads?.soon(); }; watched = look;
  new MutationObserver(look).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] }); /* (on the TV, the phone's only the ride's controls, and Astra's ride is a dialog) */ tv.subscribe(() => { look(); rests(); }); older.subscribe(look); look();
  const c = navigator.credentials as unknown as Record<'get' | 'create', (o?: object) => Promise<Credential | null>> | undefined; if (!c) return;
  for (const k of ['get', 'create'] as const) { const go = c[k].bind(c); c[k] = async (o) => { asking++; const from = performance.now(), asked = go(o); look(); try { const its = await asked; seen(0); return its; } catch (e) { seen((e as Error).name === 'NotAllowedError' && performance.now() - from < AT_ONCE ? quick + 1 : 0); throw e; } finally { asking--; look(); } }; }
}

/** Something pressed on one of the app's pages, or typed on it. */
export function pressed(path: string, id: string, value?: string): void { if (id === 'said:undo') { void undo?.(); undo = undefined; return; } if (path === GLASS) return void overRide.on?.(id, value); if (path === WAY_IN) { /* (what's there is read again first, unless it's typing. Pressed twice in a hurry, the second was meant for the step that's gone, and the next may well have a button that's called the same) */ if (!id.startsWith('type:')) { const was = wayStep.peek()?.paper.title; ways?.now(); const is = wayStep.peek()?.paper.title; if (was !== undefined && is !== undefined && is !== was) return; } return void (wayStep.peek() ?? wayIn.peek())?.does[id]?.(value); }
  // (what's read is read again first, unless it's typing: it's what's there now that's pressed)
  if (reads && (path === SHEET || path === held || !made(path))) { /* (one they've come back to is read afresh: what it had before was of what's gone) */ if (path !== SHEET && path !== held && !ready.has(path)) return early.wait(path, id, value); if (!/^(type|slide):/.test(id)) reads.now(); void does.get(path)?.[id]?.(value); /* (the app has put it away already, so if it's still open here it's to be shown again) */ if (path === SHEET && id === 'close') { sheet.again(); reads.soon(); } return; } if (path === plain(at.peek().path) && !ready.has(path)) return early.wait(path, id, value); void does.get(path)?.[id]?.(value); }
const behind = behindOf(), entry = () => history.state as { n?: number; from?: string } | null;
/** `to`: the page the app shows for it already, where it knows. */
// (Astra's own screens are left as they're left there, so that what's changed is kept; and a page of steps sees to its own)
export const wentBack = (to?: string): void => { const x = held && document.querySelector<HTMLElement>(`${STUDIO}[open] .rr-close`); if ((ours.peek() || inner.peek()) && goBack()) return; if (x) x.click(); else if (!heed.pop && behind.instead(to, entry())) go(to!, { replace: true }); else back(); };

/** Which of NATIVE it is, and its `:id`. */
export function fits(path: string): { way: (typeof NATIVE)[number]; id?: string } | null {
  if (!isNative(path)) return null; const p = path.split('/'), own = NATIVE.find((n) => n === path); if (own) return { way: own }; /* (one that's said in full is that one: /mail/new isn't a letter called "new") */
  for (const way of NATIVE) { const w = way.split('/'); if (w.length === p.length && w.every((x, i) => x === p[i] || x === ':id')) return w.includes(':id') ? { way, id: p[w.indexOf(':id')]! } : { way }; } return null;
}
class Safe extends Component<{ path: string; children?: ComponentChildren }> { override state = { gone: false }; static override getDerivedStateFromError() { return { gone: true }; } override componentDidCatch() { none(this.props.path); } override render() { return this.state.gone ? null : this.props.children; } }
function One({ url, shows }: { url: string; shows: boolean }) {
  const path = plain(url), f = useMemo(() => fits(path), [path]), [M, set] = useState<{ is: Maker } | null>(null), query = useMemo(() => Object.fromEntries(new URL(url, location.origin).searchParams), [url]), open = f && (daily() || f.way !== '/day/:id' && f.way !== '/week/:id') && since(f.way) && PAGES[f.way], live = useRef(true), leave = () => { if (f && read(f.way)) left.add(path); /* (one that's to be read is on its way: to say there's none would show this page for a moment first) */ if (made(path) || !daily()) return none(path); reads?.soon(); };
  useEffect(() => { live.current = true; ready.delete(path); left.delete(path); if (!open) leave(); else void load.quietly(open).then((x) => { if (live.current) set({ is: x.default }); }, () => { if (live.current) leave(); }); return () => { live.current = false; ready.delete(path); early.drop(path); }; }, [path, open]);
  // (never over one that the app may have kept, or has had from here already, and not where nobody is)
  useEffect(() => {
    if (!open || !shows || !whole() || path === '/' || KEEPS.includes(path)) return; const w = at.peek(), title = !f.id ? (w.pane ?? w.list).title : '';
    const say = (late: boolean) => { if (live.current && !ready.has(path) && made(path) && !isShutAt(path) && path !== held && path === plain(at.peek().path) && (late || !cover.on())) cover.put(path, onItsWay(title, late)); }, a = setTimeout(() => say(false), QUIET), b = setTimeout(() => say(true), LATE); return () => { clearTimeout(a); clearTimeout(b); };
  }, [path, open, shows]);
  if (!M) return null; const Is = M.is; return <Safe key={path} path={path}><Is at={path} {...(f?.id ? { id: f.id } : {})} query={query} shows={shows} say={(p, d, kept, only) => { if (only) { if (live.current && ready.has(path) && path !== held) does.set(path, d ?? {}); return; } if (!live.current || !p && path === held) return; if (!p && read(f!.way)) return leave(); left.delete(path); said(path, p, d, kept); }} /></Safe>;
}
/** The places the menu goes to, and the week and the month round today, are made ready one at a time once the page has settled: each opens as it is at once, and is put right as it's got to. They're drawn from what's here (Quiet), so they ask for nothing that is.
 *  `anew`: something's been taken back, and what the app keeps is to be drawn again without it. What each is made from may have it on it still, so then each asks for what isn't good any more. */
const SOON = ['/week', '/people', '/fitness', '/library', '/month'];
function Warm({ at, anew }: { at: string; anew: boolean }) {
  const [n, set] = useState(-1), url = SOON[n]; useEffect(() => { if (n >= SOON.length) return; const t = setTimeout(() => { set(n + 1); /* (and then what Ask will need, for one that's asked from the orb) */ if (n + 1 === SOON.length && mind11()) void load.quietly(() => import('../screens/ask/mind/mind.ts')).then((m) => m.readyMind()).catch(() => {}); }, n < 0 ? anew ? 0 : 2500 : anew ? 4000 : 1000); return () => clearTimeout(t); }, [n]);
  return url && url !== at ? <Quiet.Provider value={!anew}><One key={url} url={url} shows={false} /></Quiet.Provider> : null;
}
/** The way in, over whatever address it's at, for as long as it's here. An app that has no page for it only ever sees this one. */
let inSaid: string | undefined, ways: ReturnType<typeof readingWay> | undefined;
/** The web page itself is to be seen, and touched: said where nothing else is ever at. */
const TOUCH = '/~touch';
const sayIn = (paper: Paper | null) => { const json = paper ? JSON.stringify(paper) : ''; if (json === inSaid) return; inSaid = json; quietly(paper ? ask('native.paper', { paper }) : ask('native.none', { path: WAY_IN })); };
/** Back only changes what's asked of the page that's here, as from one person in Settings to all of them. (The router keeps where they were: `Trail`.) */
const backStays = (path: string): boolean => { const s = entry(); return !!s?.n && plain(s.from ?? '') === path; };
function All() {
  const url = at.value.path, path = plain(url), used = hello.value?.native === 'on', on = state.value === 'in' && !veiled.value && used, clear = worn.value && used, stays = backStays(path) || inner.value !== null;
  // (another page by another name is gone to at once. What's to be added is asked for over it)
  useLayoutEffect(() => { const to = on && deep14() ? insteadOf(path) : null; if (!to) return; const title = new URL(url, location.origin).searchParams.get('title'); go(to.href, { replace: true }); if (to.add !== undefined) void load.quietly(() => import('./add-menu.tsx')).then((m) => m.addOne(to.add!, title), () => { /* Today's own + has it */ }); }, [path, on]);
  const steps = used && deep14(), step = steps ? wayStep.value?.paper : undefined, seen = steps && mustSee.value, way = glassy() && used ? step ?? wayIn.value?.paper ?? null : null; useEffect(() => { if (glassy() && !seen) sayIn(way); if (way && !step) wayIn.peek()?.does.told?.(); }, [way]);
  useEffect(() => { if (!steps) return; const its = ways = readingWay(); return () => { its.stop(); ways = undefined; }; }, [steps]); /* (and it's the app's again from the next thing that's said) */ useEffect(() => { if (seen) quietly(ask('native.none', { path: TOUCH })); else if (steps) { inSaid = undefined; sayIn(way); } }, [seen]);
  // (in the glass look this page is see-through, and the lake behind it is the app's)
  useEffect(() => { if (clear) tell(); }, [clear]); useEffect(() => { quietly(ask('native.at', { path, ...(clear && { clear }), ...(stays && { stays }) })); }, [path, on, clear, stays]);
  // (as it's drawn, not after: somebody can have gone on between the two, and this page would be put down at the next one's place, as if it had made way for it)
  useLayoutEffect(() => { behind.at(path, entry()?.n ?? 0); }, [path]); const reader = on && daily();
  useEffect(() => { if (on && !made(path) && !daily()) none(path); cover.moved(); reads?.soon(); }, [path, on]);
  useEffect(() => {
    if (!reader) return; const here = () => plain(at.peek().path);
    reads = reading({ wanted: () => { const yes = !wayStep.peek() /* (a step they have to get past first is over whatever page this is, and what's typed on it is said nowhere else) */ && here() !== WAY_IN /* (it's there a moment after they're in, and read, it'd be taken for the way in's own page, over all of it) */ && !tv.peek().on && !ours.peek() && (!made(here()) || studioOpen()); if (!yes && held) { if (!tv.peek().on && !ours.peek()) none(held); held = undefined; } return yes; }, page: (p, d) => { const path = here(); held = p && studioOpen() ? path : undefined; if (p) said(path, p, d); else none(path); }, over: (p, d) => { const no = p === false; if (no !== blind) { blind = no; watched(); } over(tv.peek().on || touches() || wayStep.peek() ? null : p || null, d); }, pic: sendPic, drawn: sendMade });
    const off = ours.subscribe(() => reads?.soon());
    return () => { off(); reads?.stop(); reads = undefined; blind = false; held = undefined; over(null, {}); watched(); };
  }, [reader]);
  const [taken, take] = useState(0), anew = () => { keep.again(); take((n) => n + 1); }; useEffect(() => onGone(anew), []);
  // (a name with an amount in it is on what's kept of Library's seven only while Money isn't hidden, ./shelf-kept.ts. That's changed on Settings, or on another device, and Library may not be drawn again today: so the old one goes at once, as with what's been taken back, and it's made again. An older app's has the same names either way)
  const hidden = on && shelf13() && me.value ? !!me.value.day?.off?.includes('money') : undefined, hid = useRef<boolean | undefined>(undefined); useEffect(() => { if (hidden === undefined) return; const was = hid.current; hid.current = hidden; if (was !== undefined && was !== hidden) anew(); }, [hidden]);
  useEffect(() => { if (on) return; cover.clear(!!shut()); keep.drop(); does.clear(); left.clear(); /* (nor does the app keep anything of whoever's gone: its pictures are to be sent again) */ ready.clear(); pics.clear(); forgetBig(); early.drop(); undo = undefined; }, [on]);
  return on ? <>{path !== '/' && <One key="/" url="/" shows={false} />}<One key={path} url={url} shows />{whole() && <Warm key={taken} at={path} anew={taken > 0} />}</> : null;
}
/** The file that makes the page that's open now, asked for before it's to be drawn (native.ts). Which app it is isn't known yet, so nothing's said of it. */
export const fetchPage = (): void => { const f = fits(plain(at.peek().path)), open = f && PAGES[f.way]; if (open) quietly(open()); };
let root: HTMLElement | undefined;
/** What the pages are made in. It's in this page, and takes no room there: a sheet that one of them opens itself (a file's earlier versions, a chat to send something in, what opens sealed notes) can't be shown from outside it, and the page that opened it was given up. */
export function begin(): void { if (root) return; root = document.createElement('div'); root.dataset.part = 'makers'; document.body.appendChild(root); goes.say = cover.say; watch(); shutting.add((shut) => { if (shut.length) afresh(); }); turned.subscribe(again); render(<All />, root); }
