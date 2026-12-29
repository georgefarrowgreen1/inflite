// Keeps the iPhone app's own pages going: runs the maker of whatever page this one is at, and of Today, which is kept ready; hands the app
// what they say; and does what's pressed there. Only fetched in the app (native.ts), and only while its own pages are used.
import { Component, render, type ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { unsay } from '@inflite/ui';
import { goes } from '@inflite/ui/goes.ts';
import { load, state } from '../data.ts';
import { ask, hello } from '../native.ts';
import { at, back } from '../router.ts';
import { coverOf } from './cover.ts';
import type { Does, Maker, SendPic } from './made.ts';
import { PAGES } from './pages.ts';
import { NATIVE, isNative, type Act, type Paper } from './paper.ts';

const does = new Map<string, Does>(), pics = new Set<string>();
const quietly = (p: Promise<unknown>) => { p.catch(() => {}); }, plain = (url: string) => url.split(/[?#]/)[0]!;
const cover = coverOf({ paper: (paper) => ask('native.paper', { paper }), none: (path) => ask('native.none', { path }), said: (text, act) => tellApp(text, act) }, () => plain(at.peek().path), (text) => [...document.querySelectorAll('.i-toast span')].some((x) => x.textContent === text), unsay);
const none = (path: string) => { does.delete(path); cover.put(path, null); };
function said(path: string, paper: Omit<Paper, 'at'> | null, what: Does = {}) { if (!paper) return none(path); does.set(path, what); cover.put(path, paper); }
/** Small, and as a JPEG: the app only ever shows them small. */
export const sendPic: SendPic = (key, src) => {
  if (pics.has(key)) return; pics.add(key);
  void (async () => {
    const img = new Image(); img.src = src; await img.decode(); const c = document.createElement('canvas'), k = Math.min(1, 480 / Math.max(img.naturalWidth, img.naturalHeight)); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); await ask('native.pic', { key, jpeg: c.toDataURL('image/jpeg', .8).split(',')[1]! });
  })().catch(() => { pics.delete(key); });
};
/** Something said in passing, with a way to undo it: over the app's own page, where this one's can't be seen. */
let undo: (() => unknown) | undefined;
export function tellApp(text: string, act?: { label: string; does: () => unknown }): void { undo = act?.does; const a: Act | undefined = act && { id: 'said:undo', label: act.label }; quietly(ask('native.said', { text: text.slice(0, 500), ...(a ? { act: a } : {}) })); }
/** The app's own page covers this one just now. */
export const covered = cover.on;
/** A sheet or a question that's open here, or a passkey that's being asked for: the web page shows for as long as it is. The phone asks for a passkey itself,
 *  over whatever's there, but only of a page that shows, so it waits a moment for the app to have heard. */
function watch(): void {
  let asking = 0, was = false; const look = () => { const is = asking > 0 || !!document.querySelector('dialog[open]'); if (is === was) return; was = is; void cover.open(is); };
  new MutationObserver(look).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] }); look();
  const c = navigator.credentials as unknown as Record<'get' | 'create', (o?: object) => Promise<Credential | null>> | undefined; if (!c) return;
  for (const k of ['get', 'create'] as const) { const go = c[k].bind(c); c[k] = async (o) => { asking++; look(); try { await Promise.race([cover.open(true), new Promise((ok) => setTimeout(ok, 300))]); return await go(o); } finally { asking--; look(); } }; }
}

/** Something pressed on one of the app's pages, or typed on it. */
export function pressed(path: string, id: string, value?: string): void { if (id === 'said:undo') { void undo?.(); undo = undefined; return; } void does.get(path)?.[id]?.(value); }
export const wentBack = (): void => { back(); };

/** Which of NATIVE it is, and its `:id`. */
export function fits(path: string): { way: (typeof NATIVE)[number]; id?: string } | null {
  if (!isNative(path)) return null; const p = path.split('/');
  for (const way of NATIVE) { const w = way.split('/'); if (w.length === p.length && w.every((x, i) => x === p[i] || x === ':id')) return w.includes(':id') ? { way, id: p[w.indexOf(':id')]! } : { way }; } return null;
}
class Safe extends Component<{ path: string; children?: ComponentChildren }> { override state = { gone: false }; static override getDerivedStateFromError() { return { gone: true }; } override componentDidCatch() { none(this.props.path); } override render() { return this.state.gone ? null : this.props.children; } }
function One({ url, shows }: { url: string; shows: boolean }) {
  const path = plain(url), f = useMemo(() => fits(path), [path]), [M, set] = useState<{ is: Maker } | null>(null), query = useMemo(() => Object.fromEntries(new URL(url, location.origin).searchParams), [url]), open = f && PAGES[f.way], live = useRef(true);
  useEffect(() => { live.current = true; if (!open) { none(path); return; } void load.quietly(open).then((x) => { if (live.current) set({ is: x.default }); }, () => none(path)); return () => { live.current = false; }; }, [path, open]);
  if (!M) return null; const Is = M.is; return <Safe key={path} path={path}><Is at={path} {...(f?.id ? { id: f.id } : {})} query={query} shows={shows} say={(p, d) => { if (live.current) said(path, p, d); }} /></Safe>;
}
function All() {
  const url = at.value.path, path = plain(url), on = state.value === 'in' && hello.value?.native === 'on';
  useEffect(() => { quietly(ask('native.at', { path })); if (on && !isNative(path)) none(path); cover.moved(); }, [path, on]);
  useEffect(() => { if (on) return; cover.clear(); does.clear(); }, [on]);
  return on ? <>{path !== '/' && <One key="/" url="/" shows={false} />}<One key={path} url={url} shows /></> : null;
}
let root: HTMLElement | undefined;
export function begin(): void { if (root) return; root = document.createElement('div'); goes.say = cover.say; watch(); render(<All />, root); }
