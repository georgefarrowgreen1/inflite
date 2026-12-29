// Keeps the iPhone app's own pages going: runs the maker of whatever page this one is at, and of Today, which is kept ready; hands the app
// what they say; and does what's pressed there. Only fetched in the app (native.ts), and only while its own pages are used.
import { base64, small } from './small.ts';
import { Component, render, type ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { unsay } from '@inflite/ui';
import { goes } from '@inflite/ui/goes.ts';
import { load, state } from '../data.ts';
import { ask, hello, tv } from '../native.ts';
import { at, back } from '../router.ts';
import { coverOf } from './cover.ts';
import { daily, glassy } from './here.ts';
import type { Does, Maker, SendPic } from './made.ts';
import { PAGES } from './pages.ts';
import { NATIVE, isNative, type Act, type Paper } from './paper.ts';
import { STUDIO } from './engine.ts';
import { SHEET, reading, studioOpen } from './reads.ts';
import { worn } from './skin.ts';
import { tell } from './tiles.ts';
import { WAY_IN, wayIn } from './way-in.ts';

const does = new Map<string, Does>(), pics = new Set<string>();
const quietly = (p: Promise<unknown>) => { p.catch(() => {}); }, plain = (url: string) => url.split(/[?#]/)[0]!;
/** What's open over the page, as the app has it. */
let overSaid = '';
function over(paper: Omit<Paper, 'at'> | null, what: Does): void { const json = paper ? JSON.stringify(paper) : ''; if (paper) does.set(SHEET, what); else does.delete(SHEET); if (json === overSaid) return; overSaid = json; quietly(paper ? ask('native.paper', { paper: { at: SHEET, ...paper } }) : ask('native.none', { path: SHEET })); }
/** Reading this page (reads.ts), where the app draws whatever's read. */
let reads: ReturnType<typeof reading> | undefined, blind = false;
const cover = coverOf({ paper: (paper) => ask('native.paper', { paper }), none: (path) => ask('native.none', { path }), said: (text, act) => tellApp(text, act) }, () => plain(at.peek().path), (text) => [...document.querySelectorAll('.i-toast span')].some((x) => x.textContent === text), unsay);
/** Where one of Astra's own screens is read just now, over whatever that address would say of itself. */
let held: string | undefined;
/** The pages this one's got to as well: until then, the app shows the page as it kept it. Something pressed on it by then waits for this one, and five seconds at most. */
const ready = new Set<string>(); let early: { path: string; id: string; value?: string; wait: ReturnType<typeof setTimeout> } | undefined;
const forget = () => { if (early) clearTimeout(early.wait); early = undefined; }, late = () => { const e = early; forget(); if (e) void does.get(e.path)?.[e.id]?.(e.value); };
const none = (path: string) => { if (early?.path === path) forget(); does.delete(path); cover.put(path, null); };
function said(path: string, paper: Omit<Paper, 'at'> | null, what: Does = {}) { if (!paper) return none(path); does.set(path, what); cover.put(path, paper); ready.add(path); if (early?.path === path) late(); }
/** Small, and as a JPEG: the app only ever shows them small. */
export const sendPic: SendPic = (key, src) => {
  if (pics.has(key)) return; pics.add(key);
  void (async () => {
    await ask('native.pic', { key, jpeg: await small(src) });
  })().catch(() => { pics.delete(key); });
};
/** One that's made already, as big as it's to be. */
const sendMade = (key: string, jpeg: Blob): void => { if (pics.has(key)) return; pics.add(key); void jpeg.arrayBuffer().then((b) => ask('native.pic', { key, jpeg: base64(new Uint8Array(b)) })).catch(() => { pics.delete(key); }); };
/** Something said in passing, with a way to undo it: over the app's own page, where this one's can't be seen. */
let undo: (() => unknown) | undefined;
export function tellApp(text: string, act?: { label: string; does: () => unknown }): void { undo = act?.does; const a: Act | undefined = act && { id: 'said:undo', label: act.label }; quietly(ask('native.said', { text: text.slice(0, 500), ...(a ? { act: a } : {}) })); }
/** The app's own page covers this one just now. */
export const covered = cover.on;
/** A sheet or a question that's open here, or a passkey that's being asked for: the web page shows for as long as it is. The phone asks for a passkey itself,
 *  over whatever's there, but only of a page that shows, so it waits a moment for the app to have heard. */
let watched = (): void => {};
function watch(): void {
  let asking = 0, was = false; const look = () => { const is = !tv.peek().on && (asking > 0 || (reads ? blind : !!document.querySelector('dialog[open]'))); if (is === was) return; was = is; if (is && asking) over(null, {}); void cover.open(is); if (!is) reads?.soon(); }; watched = look;
  new MutationObserver(look).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] }); /* (on the TV, the phone's only the ride's controls, and Astra's ride is a dialog) */ tv.subscribe(look); look();
  const c = navigator.credentials as unknown as Record<'get' | 'create', (o?: object) => Promise<Credential | null>> | undefined; if (!c) return;
  for (const k of ['get', 'create'] as const) { const go = c[k].bind(c); c[k] = async (o) => { asking++; look(); try { await Promise.race([cover.open(true), new Promise((ok) => setTimeout(ok, 300))]); return await go(o); } finally { asking--; look(); } }; }
}

/** Something pressed on one of the app's pages, or typed on it. */
export function pressed(path: string, id: string, value?: string): void { if (id === 'said:undo') { void undo?.(); undo = undefined; return; } if (path === WAY_IN) return void wayIn.peek()?.does[id]?.(value);
  // (what's read is read again first, unless it's typing: it's what's there now that's pressed)
  if (reads && (path === SHEET || path === held || !isNative(path))) { if (!/^(type|slide):/.test(id)) reads.now(); void does.get(path)?.[id]?.(value); /* (the app has put it away already, so if it's still open here it's to be shown again) */ if (path === SHEET && id === 'close') { overSaid = 'shut'; reads.soon(); } return; } if (path === plain(at.peek().path) && !ready.has(path)) { forget(); early = { path, id, ...(value === undefined ? {} : { value }), wait: setTimeout(late, 5000) }; return; } void does.get(path)?.[id]?.(value); }
// (Astra's own screens are left as they're left there, so that what's changed is kept)
export const wentBack = (): void => { const x = held && document.querySelector<HTMLElement>(`${STUDIO}[open] .rr-close`); if (x) x.click(); else back(); };

/** Which of NATIVE it is, and its `:id`. */
export function fits(path: string): { way: (typeof NATIVE)[number]; id?: string } | null {
  if (!isNative(path)) return null; const p = path.split('/');
  for (const way of NATIVE) { const w = way.split('/'); if (w.length === p.length && w.every((x, i) => x === p[i] || x === ':id')) return w.includes(':id') ? { way, id: p[w.indexOf(':id')]! } : { way }; } return null;
}
class Safe extends Component<{ path: string; children?: ComponentChildren }> { override state = { gone: false }; static override getDerivedStateFromError() { return { gone: true }; } override componentDidCatch() { none(this.props.path); } override render() { return this.state.gone ? null : this.props.children; } }
function One({ url, shows }: { url: string; shows: boolean }) {
  const path = plain(url), f = useMemo(() => fits(path), [path]), [M, set] = useState<{ is: Maker } | null>(null), query = useMemo(() => Object.fromEntries(new URL(url, location.origin).searchParams), [url]), open = f && (daily() || f.way !== '/day/:id' && f.way !== '/week/:id') && PAGES[f.way], live = useRef(true);
  useEffect(() => { live.current = true; ready.delete(path); if (!open) { none(path); return; } void load.quietly(open).then((x) => { if (live.current) set({ is: x.default }); }, () => none(path)); return () => { live.current = false; ready.delete(path); if (early?.path === path) forget(); }; }, [path, open]);
  if (!M) return null; const Is = M.is; return <Safe key={path} path={path}><Is at={path} {...(f?.id ? { id: f.id } : {})} query={query} shows={shows} say={(p, d) => { if (live.current && (p || path !== held)) said(path, p, d); }} /></Safe>;
}
/** The way in, over whatever address it's at, for as long as it's here. An app that has no page for it only ever sees this one. */
let inSaid: string | undefined;
const sayIn = (paper: Paper | null) => { const json = paper ? JSON.stringify(paper) : ''; if (json === inSaid) return; inSaid = json; quietly(paper ? ask('native.paper', { paper }) : ask('native.none', { path: WAY_IN })); };
function All() {
  const url = at.value.path, path = plain(url), on = state.value === 'in' && hello.value?.native === 'on', clear = worn.value;
  const way = glassy() && hello.value?.native === 'on' ? wayIn.value?.paper ?? null : null; useEffect(() => { if (glassy()) sayIn(way); }, [way]);
  // (in the glass look this page is see-through, and the lake behind it is the app's)
  useEffect(() => { if (clear) tell(); }, [clear]); useEffect(() => { quietly(ask('native.at', { path, ...(clear && { clear }) })); }, [path, on, clear]);
  const reader = on && daily();
  useEffect(() => { if (on && !isNative(path) && !daily()) none(path); cover.moved(); reads?.soon(); }, [path, on]);
  useEffect(() => {
    if (!reader) return; const here = () => plain(at.peek().path);
    reads = reading({ wanted: () => { const yes = !tv.peek().on && (!isNative(here()) || studioOpen()); if (!yes && held) { if (!tv.peek().on) none(held); held = undefined; } return yes; }, page: (p, d) => { const path = here(); held = p && studioOpen() ? path : undefined; if (p) said(path, p, d); else none(path); }, over: (p, d) => { const no = p === false; if (no !== blind) { blind = no; watched(); } over(tv.peek().on ? null : p || null, d); }, pic: sendPic, drawn: sendMade });
    return () => { reads?.stop(); reads = undefined; blind = false; held = undefined; over(null, {}); watched(); };
  }, [reader]);
  useEffect(() => { if (on) return; cover.clear(); does.clear(); }, [on]);
  return on ? <>{path !== '/' && <One key="/" url="/" shows={false} />}<One key={path} url={url} shows /></> : null;
}
let root: HTMLElement | undefined;
export function begin(): void { if (root) return; root = document.createElement('div'); goes.say = cover.say; watch(); render(<All />, root); }
