// Keeps the iPhone app's own pages going: runs the maker of whatever page this one is at, and of Today, which is kept ready; hands the app
// what they say; and does what's pressed there. Only fetched in the app (native.ts), and only while its own pages are used.
import { Component, render, type ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { load, state } from '../data.ts';
import { ask, hello } from '../native.ts';
import { at, back } from '../router.ts';
import type { Does, Maker, SendPic } from './made.ts';
import { PAGES } from './pages.ts';
import { MOST, NATIVE, isNative, type Act, type Paper } from './paper.ts';

const does = new Map<string, Does>(), sent = new Map<string, string>(), pics = new Set<string>();
const quietly = (p: Promise<unknown>) => { p.catch(() => {}); };
const none = (path: string) => { does.delete(path); if (sent.get(path) === '') return; sent.set(path, ''); quietly(ask('native.none', { path })); };
function said(path: string, paper: Omit<Paper, 'at'> | null, what: Does = {}) {
  if (!paper) return none(path); does.set(path, what); const all = { at: path, ...paper }, json = JSON.stringify(all); if (sent.get(path) === json) return;
  if (json.length * 2 > MOST && new TextEncoder().encode(json).length > MOST - 200) return none(path); sent.set(path, json); quietly(ask('native.paper', { paper: all }).catch(() => none(path)));
}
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
export const covered = (): boolean => { const p = plain(at.value.path); return !!sent.get(p); };

/** Something pressed on one of the app's pages, or typed on it. */
export function pressed(path: string, id: string, value?: string): void { if (id === 'said:undo') { void undo?.(); undo = undefined; return; } void does.get(path)?.[id]?.(value); }
export const wentBack = (): void => { back(); };

const plain = (url: string) => url.split(/[?#]/)[0]!;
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
  useEffect(() => { quietly(ask('native.at', { path })); if (on && !isNative(path)) none(path); }, [path, on]);
  useEffect(() => { if (on) return; sent.clear(); does.clear(); }, [on]);
  return on ? <>{path !== '/' && <One key="/" url="/" shows={false} />}<One key={path} url={url} shows /></> : null;
}
let root: HTMLElement | undefined;
export function begin(): void { if (root) return; root = document.createElement('div'); render(<All />, root); }
