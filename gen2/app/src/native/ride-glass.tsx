// What's over the engine's picture during a ride, a look along a road and a ride seen again, said to an app that draws it itself (`can.glass`). The engine's own words and buttons are hidden (css/bridge.css, by `data-glass`) only while the
// app says that its are there to be seen and pressed. Whatever else happens (no answer, a slow one, an error, no picture, something only the engine has) they're back within moments, so that a ride can always be paused.
import { effect } from '@preact/signals'; import { say as pass } from '@inflite/ui';
import { frame, refused, type Frame } from '@inflite/astra/rules/pair.js';
import { load } from '../data.ts'; import { ask, hello } from '../native.ts';
import { going, shared } from '../screens/astra/going.ts'; import { files } from '../screens/astra/files.ts'; import { laps, type PhoneSide } from '../screens/astra/phone-say.ts';
import { wayAsked, wayId } from './astra-paper.ts'; import { knobOf, lookGlass, rideGlass, type Knob } from './glass-paper.ts';
import { overRide } from './over-ride.ts'; import type { Glass } from './parts-astra.ts'; import { stageOf } from './ride-studio.ts';

/** How often it's said; how long the app's word that it's there is good for; how long until it's asked again once it's been sure, and when it isn't there or can't be told. */
const EVERY = 1000, GOOD = 2600, SOON = 200, AFTER = 5000;

const txt = (e: Element | null | undefined) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim(), nameOf = (b: Element) => (b.getAttribute('aria-label') ?? txt(b)).trim(), all = (root: Element, at: string) => [...root.querySelectorAll<HTMLButtonElement>(at)];
const isOn = (b: Element) => b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-expanded') === 'true';
/** Each of the engine's own buttons that isn't one of ours already. What's folded away is there too: pressing it is the same. */
const DIALS = '.al-tune button', RESTS = '.al-buttons button, .al-racing > button, .al-racing > div > button, .al-react button, .as-friend-live-actions button, .al-map-tools button, .rh-pulse button', OURS = /^(Pause|Resume|Lap|Toggle route map|Close map)$/;
const shows = (b: HTMLElement) => !b.hidden && !b.closest('.al-map-tools[hidden], .as-friend-live-actions[hidden]');
function knobsOf(hud: Element): Knob[] { const had = new Set<string>(), one = (of: Knob['of']) => (b: HTMLButtonElement): Knob[] => { const name = nameOf(b); if (!name || had.has(name) || OURS.test(name) || !shows(b)) return []; had.add(name); return [{ name, of, ...(isOn(b) ? { on: true } : {}), ...(b.disabled ? { off: true } : {}) }]; }; return [...all(hud, DIALS).flatMap(one('dial')), ...all(hud, RESTS).flatMap(one('more'))]; }
const press = (root: Element, name: string): boolean => { const b = all(root, 'button').find((x) => nameOf(x) === name && !x.disabled); b?.click(); return !!b; };
/** (while it's being ridden the engine's screen isn't the one it's set up on, by its names) */
const ride = (): HTMLElement | null => document.querySelector<HTMLElement>('dialog.rr[open]'), hudOf = (): HTMLElement | null => ride()?.querySelector<HTMLElement>('.al-hud') ?? null;
const scene = () => document.querySelector<HTMLDialogElement>('dialog.al-theatre[open], dialog.aj-scout[open]');
/** A road looked along, or a ride seen again, is what's in front. */
export const looking = (): boolean => !!scene();

/** Says it for as long as it's wanted. `ftp`: to say how hard it is. What's given back ends it, and shows the engine's own. */
export function overIt(ftp: () => number | undefined): () => void {
  if (!hello.peek()?.can.glass) return () => {};
  let roads: PhoneSide | null = null, said = false, good = 0, rest = 0, n = 0, over = false, asked: { id: string; at: number } | null = null, plain: 'until' | 'riders' | null = null, last: { f: Frame; at: number } | null = null, stage = '', next: ReturnType<typeof setTimeout> | undefined; const lap = laps(), root = document.documentElement;
  const at = files?.phone; if (at) void load.quietly(() => import(at) as Promise<PhoneSide>).then((x) => { roads = x; }, () => {});
  // (its own are only there until it's next stopped, however short that is)
  const off = effect(() => { if (going.value?.phase.value !== 'recording') plain = null; });
  const bare = () => { good = 0; delete root.dataset['glass']; };
  const read = () => { try { const f = frame(shared.peek()?.read()); if (f) { last = { f, at: Date.now() }; lap.hear(f, 0); } } catch { /* between two moments of it: the next will do */ } };
  /** What's to be said now, or null: the engine's own is what's to be seen. */
  function made(): { is: string; glass: Glass } | null {
    const s = scene(); if (s) return sceneOf(s); const now = stageOf(ride()) ?? ''; if (now !== stage) { stage = now; plain = null; } const hud = now === 'recording' ? hudOf() : null, race = hud?.querySelector<HTMLElement>('.al-racing'); if (plain === 'riders' && race?.hidden !== false) plain = null;
    // (nothing of it's drawn yet, or can't be; something of the engine's is over it; or they've asked for its own)
    if (!hud || plain || hud.matches('.al-fallback') || going.peek()?.phase.peek() !== 'recording' || [...document.querySelectorAll('dialog[open]')].some((d) => d !== ride())) return null; read(); if (!last || Date.now() - last.at > 4000) return null;
    const j = roads?.junction(last.f) ?? null; if (asked && (Date.now() - asked.at > 3000 || j && wayId(j, j.pick) === asked.id)) asked = null; const map = hud.matches('.al-reading'), told = txt(all(hud, '.rh-pulse').at(-1)?.querySelector('b')), more = txt(all(hud, '.rh-pulse').at(-1)?.querySelector('span'));
    return { is: map ? 'map' : 'ride', glass: rideGlass({ frame: last.f, roads, asked: asked?.id, ftp: ftp(), knobs: knobsOf(hud), ...(told ? { told: [told, more].filter(Boolean).join('. ') } : {}), map }) };
  }
  function sceneOf(s: HTMLDialogElement): { is: string; glass: Glass } | null {
    const look = s.matches('.aj-scout'), pic = s.querySelector<HTMLElement>('canvas'); if (!pic || pic.hidden && !s.querySelector('canvas:not([hidden])') || s.matches('.at-tv') || s.querySelector('.as-lobby:not([hidden])')) return null; const range = s.querySelector<HTMLInputElement>('input[type="range"]'), plays = all(s, 'button').find((b) => /^(Pause|Play) (preview|replay)$/.test(nameOf(b))), figures = txt(s.querySelector(look ? 'footer b' : 'footer span')).replaceAll(' · ', ', '), name = txt(s.querySelector(look ? 'header b' : 'footer strong'));
    return { is: look ? 'look' : 'watch', glass: lookGlass({ is: look ? 'look' : 'watch', place: name || (look ? 'The road' : 'Your ride'), ...(figures ? { says: figures } : {}), ...(range ? { slide: { value: Number(range.value), to: Number(range.max), said: range.getAttribute('aria-valuetext') ?? (figures || 'Not begun') } } : {}), ...(plays ? { plays: { name: nameOf(plays), on: nameOf(plays).startsWith('Pause') } } : {}),
      knobs: all(s, 'header button, header ~ button').filter((b) => b !== plays && !b.hidden && !/^(Done|Close|TV mode|Exit TV)$/.test(nameOf(b))).flatMap((b) => nameOf(b) ? [{ name: nameOf(b), of: 'more' as const, ...(isOn(b) ? { on: true } : {}), ...(b.disabled ? { off: true } : {}) }] : []), choose: look ? [] : lists(s).map((c) => ({ label: c.getAttribute('aria-label') ?? 'Seen from', on: c.value, items: [...c.options].filter((o) => !o.disabled).map((o) => ({ id: o.value, label: txt(o) })) })) }) };
  }
  const say = async () => {
    clearTimeout(next); if (over) return; const mine = ++n; let wait = EVERY;
    if (Date.now() >= rest) {
      let m: ReturnType<typeof made> = null; try { m = made(); } catch { /* something of it isn't where it was: the engine's own, then */ }
      if (!m) { bare(); if (said) { said = false; void ask('astra.glass', { glass: null }).catch(() => {}); } }
      else { said = true; next = setTimeout(() => void say(), GOOD); try { const { shown } = await ask('astra.glass', { glass: m.glass }); if (over || mine !== n) return; if (shown) { good = Date.now(); root.dataset['glass'] = m.is; } else { bare(); wait = SOON; } } catch { if (over || mine !== n) return; bare(); rest = Date.now() + AFTER; } }
    }
    clearTimeout(next); next = setTimeout(() => void say(), wait);
  };
  // (by its own clock, whatever else waits)
  const sure = setInterval(() => { if (good && Date.now() - good > GOOD) bare(); }, 400);
  const no = () => { pass('That can’t be done just now.'); };
  const on = (id: string, value?: string) => {
    const s = scene(), name = knobOf(id);
    if (s) { if (id === 'done') { if (!press(s, 'Done') && !press(s, 'Close')) s.dispatchEvent(new Event('cancel', { cancelable: true })); } else if (id === 'slide') { const r = s.querySelector<HTMLInputElement>('input[type="range"]'); if (r && Number.isFinite(Number(value))) { r.value = value!; r.dispatchEvent(new Event('input', { bubbles: true })); } } else if (id.startsWith('pick:')) { const c = lists(s)[Number(id.slice(5))]; if (c && value !== undefined) { c.value = value; c.dispatchEvent(new Event('change', { bubbles: true })); } } else if (name) { if (!press(s, name)) no(); } return void say(); }
    const hud = hudOf(); if (!hud) return; const tell = (kind: 'pause' | 'lap') => { read(); const c = { kind } as const, why = refused(c, last?.f ?? null, last ? Date.now() - last.at : Infinity); try { return !why && !!shared.peek()?.receive(c); } catch { return false; } };
    // (stopping is what must never fail: by its own button, or by what a second screen asks, or else the engine's own is there to press)
    if (id === 'pause') { const b = hud.querySelector<HTMLButtonElement>('.al-pause'); if (b && !b.disabled) b.click(); else if (!tell('pause')) { plain = 'until'; bare(); no(); } }
    else if (id === 'lap') { if (tell('lap') || press(hud, 'Lap')) pass(lap.done()); else no(); }
    else if (id === 'map') { const b = hud.querySelector<HTMLElement>('.al-map'); if (b) b.click(); else no(); }
    else if (id === 'plain') { plain = 'until'; bare(); }
    else if (id.startsWith('road:')) { read(); const f = last?.f, a = f && roads ? wayAsked(id, f, roads.junction(f)) : null; if (!a) pass('You’re past that junction.'); else { let did = false; try { did = !!shared.peek()?.receive(a.command); } catch { /* it can't be done now */ } if (did) { asked = { id, at: Date.now() }; pass(a.said); } else no(); } }
    else if (name) { const opens = /^(Riders|Race|Race controls)$/.test(name); if (!press(hud, name)) no(); else if (opens && hud.querySelector<HTMLElement>('.al-racing')?.hidden === false) { /* (who's on the road, which is the engine's own list, until it's shut) */ if (!hud.matches('.al-controls-open')) press(hud, 'Ride controls'); plain = 'riders'; bare(); } }
    void say();
  };
  overRide.on = on; void say();
  return () => { over = true; off(); clearTimeout(next); clearInterval(sure); bare(); if (overRide.on === on) delete overRide.on; if (said) void ask('astra.glass', { glass: null }).catch(() => {}); };
}
/** (Workers' types are here too, and a list's are another thing there) */
const lists = (root: Element) => [...root.querySelectorAll('header select')] as unknown as HTMLSelectElement[];
