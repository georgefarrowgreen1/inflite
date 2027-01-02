// The engine's own screen for setting up a ride (packages/astra/engine: ride-recorder.js, alpine.js), as figures and words for the app to lay out itself, and what each thing on it does by the engine's own
// button or list. Nothing of the engine's is changed: what it can't be asked any other way is looked for by its names, and what isn't found is left out. Only for an app that draws it (`can.native` 14).
import { signal } from '@preact/signals';
import { STUDIO } from './engine.ts';
import { asInner } from './deep-astra.ts';
import type { Page } from './page-bits.ts';

/** (Workers' types are here too, and have a `remove` of their own that a list's isn't) */
const list = (root: Element | null | undefined, at: string): HTMLSelectElement | null => root?.querySelector(at) as unknown as HTMLSelectElement | null ?? null;
const txt = (e: Element | null | undefined): string => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
/** The app has its own page for what's on it just now (ride-page.tsx), so it isn't read. */
export const taken = signal(false);
/** One of the engine's other pages, opened from there: what of it is read, and what it's called. Back from it is to setting up. */
export interface Inner { id: string; title: string; of: string }
export const inner = signal<Inner | null>(null);

export const studio = (): HTMLElement | null => document.querySelector<HTMLElement>(`${STUDIO}[open]`);
export type Stage = 'setup' | 'paused' | 'review' | 'discard' | 'recording';
export const stageOf = (d: Element | null = studio()): Stage | null => (d?.querySelector<HTMLElement>('.rr-body')?.dataset['phase'] as Stage | undefined) ?? null;
const AREAS = ['Garage', 'Devices', 'Display'] as const;
const areaOf = (d: Element): string => d.querySelector<HTMLElement>('.al-options')?.dataset['area'] ?? 'Ride';

/** Where each of the others is: one of its three other sides, or something that folds out on the first. */
const INNER: Record<string, Inner & { area?: string; fold?: string }> = {
  garage: { id: 'garage', title: 'Garage', of: '#as-Garage', area: 'Garage' }, devices: { id: 'devices', title: 'Trainer and sensors', of: '#as-Devices', area: 'Devices' }, display: { id: 'display', title: 'Weather, sound and display', of: '#as-Display', area: 'Display' },
  route: { id: 'route', title: 'How the route’s ridden', of: '#as-route-options-panel', fold: '.as-route-options' }, tours: { id: 'tours', title: 'Challenges and tours', of: '#as-challenges-panel', fold: '.as-challenges' }, own: { id: 'own', title: 'Your own roads', of: '#as-explore-earth-panel', fold: '.as-explore-earth' }, with: { id: 'with', title: 'Who you ride with', of: '#as-Ride .al-config' },
  /* (the rest of what's known of one that's done) */ all: { id: 'all', title: 'Everything about it', of: '.as-review-grid' },
};
/** Five seconds before they're put beside a friend, and all there is to say of it: `left` is nothing once their place is being found. */
export const joining = (): { over: Element; left: string; who: string } | null => { const over = document.querySelector('dialog.as-friend-countdown[open]'); return over && { over, left: /^\d+$/.exec(txt(over.querySelector('.as-join-number')))?.[0] ?? '', who: txt(over.querySelector('h3')).replace(/^Join /, 'Joining ').replace(/^Rejoin /, 'Rejoining ') || 'Joining your friend' }; };
/** Waiting for somebody to ride, so that they can be watched. */
export const lobby = (): { over: Element; title: string; text: string; again: boolean } | null => { const over = document.querySelector('dialog.al-theatre[open]'), l = over?.querySelector('.as-lobby:not([hidden])'); if (!over || !l) return null; const b = [...l.querySelectorAll<HTMLElement>('button')].find((x) => txt(x) === 'Try again'); return { over, title: txt(l.querySelector('h2')).replace(/…$/, ''), text: txt(l.querySelector('p')), again: !!b && !b.hidden }; };
/** What's to be read: one of those, or all of it. Gone from under them (a road chosen there draws it all afresh without it), they're back at setting up. */
export function rootOf(d: Element): Element { const i = inner.peek(); return i && i.id !== 'garage' && d.querySelector(i.of) || d; }
/** Whether what's on it now is the app's own page's to say. */
export function isOurs(d: Element | null = studio()): boolean {
  if (!d) return true; const at = stageOf(d); if (at === 'review') { const i = inner.peek(); return !i || !d.querySelector(i.of); } if (at !== 'setup') return at !== 'paused' || !inner.peek(); if (d.querySelector('[data-guide]')) return false; const i = inner.peek(); return i ? !d.querySelector(i.of) : !AREAS.includes(areaOf(d) as 'Garage');
}
const click = (e: Element | null | undefined): boolean => { const b = e as HTMLButtonElement | null | undefined; if (!b || b.disabled) return false; b.click(); return true; };
const nav = (d: Element, area: string): boolean => click([...d.querySelectorAll('.as-nav button')].find((b) => txt(b) === area));
export function openInner(id: string): boolean {
  const d = studio(), is = INNER[id]; if (!d || !is) return false; if (is.area) { if (!nav(d, is.area)) return false; } else if (is.fold) { const b = d.querySelector(`.as-disclose${is.fold}`); if (!b) return false; if (b.getAttribute('aria-expanded') !== 'true') click(b); }
  if (!d.querySelector(is.of)) return false; inner.value = { id: is.id, title: is.title, of: is.of }; return true;
}
/** One that was opened some other way, as `?area=Devices` does, is a page of its own all the same. */
export function adopt(): void { const d = studio(); if (!d || inner.peek() || stageOf(d) !== 'setup') return; const is = Object.values(INNER).find((x) => x.area === areaOf(d)); if (is && d.querySelector(is.of)) inner.value = { id: is.id, title: is.title, of: is.of }; }
/** Back to setting up from one of those, or out of it all by the engine's own way out, which keeps what's been changed and a ride that's been begun. False: there's nothing of it open. */
export function goBack(): boolean {
  const d = studio(); if (!d) { inner.value = null; return false; } const i = inner.peek(); if (i) { const b = Object.values(INNER).find((x) => x.id === i.id); inner.value = null; if (b?.area) nav(d, 'Ride'); else if (b?.fold) { const f = d.querySelector(`.as-disclose${b.fold}`); if (f?.getAttribute('aria-expanded') === 'true') click(f); } return true; }
  if (stageOf(d) === 'discard') return click([...d.querySelectorAll('.rr-foot button')].find((b) => !b.matches('.rr-danger'))); return click(d.querySelector('.rr-close, .as-keep'));
}
/** What's read of one of those, as a page of its own. */
export const innerPage = (p: Page, garage: boolean): Page => asInner(p, inner.peek()?.title, garage);

/* ---- what's on it ---- */
export interface Choice { id: string; label: string; on: boolean }
export interface Sensor { role: string; name: string; its?: string; on: boolean; pairing?: boolean; now?: string }
export interface Studio {
  stage: Stage; road: { /** null for one of their own */ id: string | null; name: string; dir: 1 | -1; says?: string }; liked?: boolean; kit: Sensor[] | null; bike?: { name: string; ink?: string }; /** how the trainer's used, and how much of the hills */ mode?: string; strength?: string; modes: Choice[]; strengths: Choice[];
  sessions: Choice[]; with?: string; holds: boolean; note?: string; has: string[]; /** a ride that's stopped or done */ place: string; facts: { label: string; value: string }[]; name: string; came: string[]; map: HTMLCanvasElement | null; replays: { id: string; label: string }[]; file: boolean; /** and a picture of it */ card: boolean; /** there's more of it than the app's own page says */ more: boolean; ends: boolean;
}
const picks = (s: HTMLSelectElement | null | undefined): Choice[] => s ? [...s.options].map((o) => ({ id: o.value, label: txt(o), on: o.selected })) : [];
const field = (root: Element | null, name: RegExp): HTMLSelectElement | null => { const l = [...root?.querySelectorAll('label') ?? []].find((l) => name.test([...l.childNodes].filter((n) => n.nodeName !== 'SELECT').map((n) => n.textContent).join('').trim())); return list(l, 'select'); };
const ROUTE = '.as-route-name select', MODE = /^Trainer control/, STRENGTH = /^Gradient strength/;
/** Three numbers of a colour as the page has it, as #rrggbb. */
export const hexOf = (css: string): string | undefined => { const n = /^rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/.exec(css)?.slice(1, 4).map(Number); return n ? `#${n.map((x) => x.toString(16).padStart(2, '0')).join('')}` : undefined; };
export function readStudio(): Studio | null {
  const d = studio(), stage = stageOf(d); if (!d || !stage) return null; const q = <T extends Element = HTMLElement>(s: string) => d.querySelector<T>(s), route = list(d, ROUTE), way = field(q('#as-route-options-panel'), /^Direction/), bike = field(q('#as-Garage'), /^Bike$/), frame = field(q('#as-Garage'), /^Frame colour/), dot = (frame as unknown as Element | null)?.closest('label')?.querySelector('.as-swatch'), like = q('.as-favorite'), place = txt(q('.as-place h3'));
  const rows = [...d.querySelectorAll<HTMLElement>('[data-sensor]')], live = /(\d+) ?bpm/.exec(txt(q('#as-device-status small')))?.[1], watts = /(\d+) ?W\b/.exec(txt(q('#as-device-status small')))?.[1], can = rows.length > 0;
  const facts = [...d.querySelectorAll('.as-stats dt')].map((t) => ({ label: txt(t), value: txt(t.nextElementSibling).replace(/(\d)([a-zA-Z])/, '$1 $2') })).filter((f) => f.value), made = route ? [...route.options].find((o) => o.selected) : null, main = q<HTMLButtonElement>('.rr-foot .rr-main'), note = txt(q('.rr-note')), buttons = [...d.querySelectorAll<HTMLButtonElement>('.al-review button, .ax-finish button')].filter((b) => /replay|reel|fastest/i.test(txt(b)));
  return {
    stage, road: { id: route && made && !made.disabled ? route.value || null : null, name: place || 'Ride', dir: way?.value === '-1' ? -1 : 1, ...(txt(q('.as-place > span')) ? { says: txt(q('.as-place > span')) } : {}) }, ...(like ? { liked: like.getAttribute('aria-pressed') === 'true' } : {}),
    kit: can ? rows.map((r) => { const small = txt(r.querySelector('small:not([hidden])')), on = !r.matches('button'), role = r.dataset['sensor']!, now = role === 'heart' ? live && `${live} bpm` : role === 'trainer' ? watts && `${watts} W` : undefined; return { role, name: txt(r.querySelector('span')).replace(small, '').trim(), ...(on && small ? { its: small.split(' · ')[0]! } : {}), on, ...(/Pairing/.test(txt(r.querySelector('b'))) ? { pairing: true } : {}), ...(on && now ? { now } : {}) }; }) : null,
    ...(bike ? { bike: { name: txt(bike.selectedOptions[0]), ...((i) => i ? { ink: i } : {})(dot ? hexOf(getComputedStyle(dot).backgroundColor) : undefined) } } : {}), ...((m, s) => ({ ...(m ? { mode: m.value } : {}), ...(s ? { strength: s.value } : {}), modes: picks(m), strengths: picks(s) }))(field(q('.rr-control'), MODE), field(q('.rr-control'), STRENGTH)),
    sessions: picks(list(d, '.as-workout select')), ...((w) => w ? { with: txt(w.selectedOptions[0]) } : {})(field(q('.al-config'), /^Ride with/)), holds: !main || main.disabled, ...(note ? { note } : {}), has: [...Object.values(INNER).filter((i) => i.id === 'all' ? false : i.area ? i.id !== 'garage' : !!q(i.fold ? `.as-disclose${i.fold}` : i.of)).map((i) => i.id), ...(q('.aj-scout-open') ? ['preview'] : []), ...(q('.al-watch') ? ['watch'] : [])],
    place, facts, name: q<HTMLInputElement>('.as-save input')?.value ?? '', came: [...d.querySelectorAll('.as-best, .al-review > strong')].map((e) => txt(e).replace('Course PB · ', 'Your best time on this road, ').replace('Climb PB · ', 'Your best time up a climb, ').replaceAll(' · ', ', ')).filter(Boolean), map: q<HTMLCanvasElement>('.as-ridden canvas'), replays: buttons.map((b, i) => ({ id: `replay:${i}`, label: txt(b) })), file: !!q('.rr-release'), card: !!cardOf(d), more: !!q('.as-review-grid > *'), ends: !![...d.querySelectorAll<HTMLButtonElement>('.as-pause-card button')].find((b) => txt(b) === 'Finish' && !b.disabled),
  };
}
const cardOf = (d: Element | null) => [...d?.querySelectorAll<HTMLButtonElement>('.as-export button') ?? []].find((b) => /ride card/i.test(txt(b)));
const set = (s: HTMLSelectElement | null, v: string): boolean => { if (!s || ![...s.options].some((o) => o.value === v)) return false; if (s.value === v) return true; s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); return true; };
/** Each by the engine's own button, looked for as it's pressed: it draws them all again as anything changes. False: it isn't there, or not just now. */
export const does = {
  ride: () => click(studio()?.querySelector('.rr-foot .rr-main')), finish: () => click([...studio()?.querySelectorAll('.as-pause-card button') ?? []].find((b) => txt(b) === 'Finish')), like: () => click(studio()?.querySelector('.as-favorite')), routes: () => click(studio()?.querySelector('.as-route-change')), preview: () => click(studio()?.querySelector('.aj-scout-open')), file: () => click(studio()?.querySelector('.rr-release')), card: () => click(cardOf(studio())),
  mode: (v: string) => set(field(studio()?.querySelector('.rr-control') ?? null, MODE), v), strength: (v: string) => set(field(studio()?.querySelector('.rr-control') ?? null, STRENGTH), v), session: (v: string) => set(list(studio(), '.as-workout select'), v),
  watch: () => click(studio()?.querySelector('.al-watch')), /** sees whether anybody rides yet; or gives up waiting for them */ look: () => click([...lobby()?.over.querySelectorAll('.as-lobby button') ?? []].find((b) => txt(b) === 'Try again')), leave: () => click(lobby()?.over.querySelector('.as-exit')),
  /** joins one that isn't, or lets go of one that is */ sensor: (role: string) => { const r = studio()?.querySelector(`[data-sensor="${CSS.escape(role)}"]`); return click(r?.matches('button') ? r : r?.querySelector('.as-disconnect')); },
  name: (v: string) => { const i = studio()?.querySelector<HTMLInputElement>('.as-save input'); if (!i) return false; i.value = v.slice(0, 80); for (const e of ['input', 'change']) i.dispatchEvent(new Event(e, { bubbles: true })); return true; },
  again: (n: number) => click([...studio()?.querySelectorAll('.al-review button, .ax-finish button') ?? []].filter((b) => /replay|reel|fastest/i.test(txt(b)))[n]), back: () => click([...studio()?.querySelectorAll('.rr-foot button') ?? []].find((b) => txt(b) === 'Back')),
  /** Thrown away. They've been asked already, by the app, so the engine's own question is answered as it comes. */ throwAway: () => { const d = studio(); if (!d) return false; if (stageOf(d) !== 'discard' && !click([...d.querySelectorAll('.rr-body .rr-danger')].at(-1))) return false; return click(studio()?.querySelector('.rr-foot .rr-danger')); },
};
