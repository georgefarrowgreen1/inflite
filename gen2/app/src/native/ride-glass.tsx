// What's over the engine's picture during a ride, a look along a road and a ride seen again, said to an app that draws it itself (`can.glass`). The engine's own words and buttons are hidden (css/bridge.css, by `data-glass`) only while the
// app says that its are there to be seen and pressed. Whatever else happens (no answer, a slow one, an error, no picture, something only the engine has) they're back within moments, so that a ride can always be paused.
import { effect } from '@preact/signals';
import { frame, refused, type Frame } from '@inflite/astra/rules/pair.js';
import { load } from '../data.ts'; import { ask, hello } from '../native.ts';
import { going, shared } from '../screens/astra/going.ts'; import { files } from '../screens/astra/files.ts'; import { laps, type PhoneSide } from '../screens/astra/phone-say.ts';
import { wayAsked, wayId } from './astra-paper.ts'; import { knobOf, lookGlass, plainly, rideGlass, whoCalled, type Knob } from './glass-paper.ts';
import { overRide } from './over-ride.ts'; import type { Glass, GlassPick, GlassWho } from './parts-astra.ts'; import { hexOf, joining, stageOf } from './ride-studio.ts';

/** How often it's said; how long the app's word that it's there is good for; how long until it's asked again once it's been sure, and when it isn't there or can't be told. */
const EVERY = 1000, GOOD = 2600, SOON = 200, AFTER = 5000;
/** How long what's said in passing stays. It's said over the picture, as nothing this page says can be seen over the engine's. */
const PASS = 3500;

const txt = (e: Element | null | undefined) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim(), nameOf = (b: Element) => (b.getAttribute('aria-label') ?? txt(b)).trim(), all = (root: Element, at: string) => [...root.querySelectorAll<HTMLButtonElement>(at)];
const isOn = (b: Element) => b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-expanded') === 'true';
/** Each of the engine's own buttons that isn't one of ours already. What's folded away is there too: pressing it is the same. Which way they steer, and what they say by hand, are on the side with who's on the road, and all the rest of that is a page of its own (`whoOf`). */
const DIALS = '.al-tune button', RESTS = '.al-buttons button, .al-racing > div:not([class]) > button, .al-react button, .as-friend-live-actions button, .al-map-tools button, .rh-pulse button', OURS = /^(Pause|Resume|Lap|Toggle route map|Close map|Riders|Race|Race controls)$/;
/** Nothing that it's in is put away, but for that side, which opens as it's wanted. */
const TEAM = /^(Take wheel|Pull|Peel off|Lead out)$/, shows = (e: Element, top?: Element): boolean => { for (let x: Element | null = e; x && x !== top; x = x.parentElement) if ((x as HTMLElement).hidden && !x.matches('.al-racing')) return false; return true; };
/** The button that opens that side. */
const raceOf = (hud: Element): HTMLElement | null => hud.querySelector<HTMLElement>('.al-buttons [aria-expanded]');
/** Who's on the road as the engine has it, while that side's open: those near, what's said of them, and what can be done with them. */
function whoOf(hud: Element): GlassWho | undefined {
  const side = hud.querySelector<HTMLElement>('.al-racing'), race = raceOf(hud); if (!side || side.hidden || !race) return undefined; const tabs = all(side, '.ar-views[aria-label="Virtual riders"] button').filter((b) => shows(b, side));
  const said = [...side.querySelectorAll('b, small, span, p')].filter((e) => !e.closest('button, label, select, .ar-key, .al-react, .ar-riders > b') && !e.querySelector('b, small, span, p') && shows(e, side)).map((e) => plainly(txt(e))).filter(Boolean), crowd = hud.querySelector('.al-crowd:not([hidden]) > section');
  const picks: GlassPick[] = [...(tabs.length ? [{ id: 'who:side', label: 'Who to see', on: nameOf(tabs.find(isOn) ?? tabs[0]!), items: tabs.map((b) => ({ id: nameOf(b), label: nameOf(b) })) }] : []), ...lists(side, 'select').flatMap((c, i) => c.disabled || !shows(c as unknown as Element, side) ? [] : [{ id: `who:list:${i}`, ...pickOf(c) }])];
  return {
    title: whoCalled(nameOf(race)), lines: [...new Set([txt(crowd?.querySelector(':scope > div:not([data-key])')), ...said].filter(Boolean))].slice(0, 12),
    riders: [...crowd?.querySelectorAll<HTMLElement>('div[data-key]') ?? []].slice(0, 20).map((r) => { const gap = r.querySelector('b'), dot = r.querySelector('i'), you = r.matches('.al-self'), ink = hexOf(dot ? getComputedStyle(dot).backgroundColor : ''), far = plainly(gap?.getAttribute('aria-label') ?? ''); return { id: r.dataset['key']!, label: txt(r.querySelector('span')), says: you ? '' : far, end: txt(r.querySelector('small')), ...(you ? { you: true as const } : {}), ...(ink ? { ink } : {}) }; }),
    ...(picks.length ? { choose: picks } : {}), acts: all(side, 'button').filter((b) => !tabs.includes(b) && !b.closest('.al-react') && !(b.parentElement?.matches('.al-racing > div:not([class])') && !TEAM.test(nameOf(b))) && shows(b, side) && nameOf(b)).slice(0, 12).map((b) => ({ id: `do:${nameOf(b)}`, label: nameOf(b), ...(isOn(b) ? { on: true } : {}), ...(b.disabled ? { off: true } : {}) })),
  };
}
function knobsOf(hud: Element): Knob[] { const had = new Set<string>(), one = (of: Knob['of']) => (b: HTMLButtonElement): Knob[] => { const name = nameOf(b); if (!name || had.has(name) || OURS.test(name) || TEAM.test(name) || !shows(b, hud)) return []; had.add(name); return [{ name, of, ...(isOn(b) ? { on: true } : {}), ...(b.disabled ? { off: true } : {}) }]; }; return [...all(hud, DIALS).flatMap(one('dial')), ...all(hud, RESTS).flatMap(one('more'))]; }
/** Pressed, found by its name: a button, one of those that are on or off, or something that's been made to be kept. */
const press = (root: Element, name: string): boolean => { const b = all(root, 'button').find((x) => nameOf(x) === name && !x.disabled) ?? [...root.querySelectorAll<HTMLElement>('label')].find((x) => txt(x) === name)?.querySelector<HTMLElement>('input[type="checkbox"]') ?? [...root.querySelectorAll<HTMLElement>('a[download]')].find((x) => txt(x) === name); b?.click(); return !!b; };
/** (while it's being ridden the engine's screen isn't the one it's set up on, by its names) */
const ride = (): HTMLElement | null => document.querySelector<HTMLElement>('dialog.rr[open]'), hudOf = (): HTMLElement | null => ride()?.querySelector<HTMLElement>('.al-hud') ?? null;
const scene = () => document.querySelector<HTMLDialogElement>('dialog.al-theatre[open], dialog.aj-scout[open]');
/** A road looked along, or a ride seen again or as it goes, is what's in front: a picture, and not the wait for somebody to ride. */
export const looking = (): boolean => { const s = scene(); return !!s && !s.querySelector('.as-lobby:not([hidden])'); };

/** Says it for as long as it's wanted. `ftp`: to say how hard it is. What's given back ends it, and shows the engine's own. */
export function overIt(ftp: () => number | undefined): () => void {
  if (!hello.peek()?.can.glass) return () => {};
  let roads: PhoneSide | null = null, said = false, good = 0, rest = 0, n = 0, over = false, asked: { id: string; at: number } | null = null, plain = false, whos = false, told: { text: string; till: number } | null = null, last: { f: Frame; at: number } | null = null, stage = '', next: ReturnType<typeof setTimeout> | undefined; const lap = laps(), root = document.documentElement;
  const at = files?.phone; if (at) void load.quietly(() => import(at) as Promise<PhoneSide>).then((x) => { roads = x; }, () => {});
  // (its own are only there until it's next stopped, however short that is)
  const off = effect(() => { if (going.value?.phase.value !== 'recording') plain = whos = false; else setTimeout(() => void say()); });
  const pass = (text: string) => { told = { text, till: Date.now() + PASS }; }, passing = () => { if (told && Date.now() > told.till) told = null; return told?.text; };
  const bare = () => { good = 0; delete root.dataset['glass']; };
  const read = () => { try { const f = frame(shared.peek()?.read()); if (f) { last = { f, at: Date.now() }; lap.hear(f, 0); } } catch { /* between two moments of it: the next will do */ } };
  /** What's to be said now, or null: the engine's own is what's to be seen. */
  function made(): { is: string; glass: Glass } | null {
    const s = scene(); if (s) return sceneOf(s); const now = stageOf(ride()) ?? ''; if (now !== stage) { stage = now; plain = whos = false; } const hud = now === 'recording' ? hudOf() : null, joins = joining();
    // (nothing of it's drawn yet, or can't be; something of the engine's is over it; or they've asked for its own)
    if (!hud || plain || going.peek()?.phase.peek() !== 'recording' || [...document.querySelectorAll('dialog[open]')].some((d) => d !== ride() && d !== joins?.over)) return null; read(); if (!last || Date.now() - last.at > 4000) return null;
    /* (the ways on can't be told yet, and there are some to choose between: those are the engine's) */ if (!roads && hud.querySelector('.al-turn:not([hidden])')) return null;
    const j = roads?.junction(last.f) ?? null; if (asked && (Date.now() - asked.at > 3000 || j && wayId(j, j.pick) === asked.id)) asked = null; const no3d = hud.matches('.al-fallback'), map = no3d ? 'all' as const : hud.matches('.al-reading'), pulse = all(hud, '.rh-pulse').at(-1), its = passing() ?? [txt(pulse?.querySelector('b')), txt(pulse?.querySelector('span'))].filter(Boolean).join('. '), race = raceOf(hud), who = whos ? whoOf(hud) : undefined; /* (it shuts it itself, as somebody's shown on the map) */ if (whos && !who) whos = false;
    return { is: map ? 'map' : 'ride', glass: rideGlass({ frame: last.f, roads, asked: asked?.id, ftp: ftp(), knobs: knobsOf(hud), ...(its ? { told: plainly(its) } : {}), map: map === false ? undefined : map, watts: hud.querySelector<HTMLInputElement>('.al-sim-watts')?.value || undefined, riders: race && shows(race) ? nameOf(race) : undefined, who, joins: joins ?? undefined, volume: ((v) => v ? Number(v.value) : undefined)(hud.querySelector<HTMLInputElement>('.al-volume input')) }) };
  }
  function sceneOf(s: HTMLDialogElement): { is: string; glass: Glass } | null {
    const look = s.matches('.aj-scout'), pic = s.querySelector<HTMLElement>('canvas'); if (!pic || pic.hidden && !s.querySelector('canvas:not([hidden])') || s.matches('.at-tv') || s.querySelector('.as-lobby:not([hidden])')) return null; const range = s.querySelector<HTMLInputElement>('input[type="range"]'), plays = all(s, 'button').find((b) => /^(Pause|Play) (preview|replay)$/.test(nameOf(b))), figures = plainly(txt(s.querySelector(look ? 'footer b' : 'footer span'))), name = plainly(txt(s.querySelector(look ? 'header b' : 'footer strong')));
    const who = all(s, '.al-standings button'), its = passing() ?? plainly(txt(s.querySelector(look ? '[role="status"]:not([hidden])' : '.ax-stage'))), loose = [...s.querySelectorAll<HTMLElement>('header label')].flatMap((l): Knob[] => { const c = l.querySelector<HTMLInputElement>('input[type="checkbox"]'); return c ? [{ name: txt(l), of: 'more', ...(c.checked ? { on: true } : {}) }] : []; }), kept = [...s.querySelectorAll<HTMLElement>('a[download]')].filter((a) => shows(a, s)).map((a): Knob => ({ name: txt(a), of: 'more' }));
    return { is: look ? 'look' : 'watch', glass: lookGlass({ is: look ? 'look' : 'watch', place: name || (look ? 'The road' : 'Your ride'), ...(figures ? { says: figures } : {}), ...(its ? { told: its } : {}), ...(range ? { slide: { value: Number(range.value), to: Number(range.max), said: range.getAttribute('aria-valuetext') ?? (figures || 'Not begun') } } : {}), ...(plays ? { plays: { name: nameOf(plays), on: nameOf(plays).startsWith('Pause') } } : {}),
      // (a moment to see again that isn't there yet is the button it is, turned off: it isn't said)
      knobs: [...all(s, 'header button, header ~ button, footer button').filter((b) => b !== plays && shows(b, s) && !/^(Done|Close|TV mode|Exit TV)$/.test(nameOf(b)) && !(b.disabled && b.closest('footer'))).flatMap((b): Knob[] => nameOf(b) ? [{ name: nameOf(b), of: 'more', ...(isOn(b) ? { on: true } : {}), ...(b.disabled ? { off: true } : {}) }] : []), ...loose, ...kept],
      choose: look ? [] : [...lists(s).map(pickOf), ...(who.length > 1 ? [{ id: 'who', label: 'Who to follow', on: who.find(isOn)?.dataset['key'] ?? '', items: who.map((b) => ({ id: b.dataset['key'] ?? '', label: txt(b.querySelector('span')) })) }] : [])] }) };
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
  const no = () => { pass('That can’t be done just now.'); }, picked = (c: HTMLSelectElement | undefined, v: string | undefined) => { if (c && v !== undefined && !c.disabled) { c.value = v; c.dispatchEvent(new Event('change', { bubbles: true })); } };
  const on = (id: string, value?: string) => {
    const s = scene(), name = knobOf(id);
    if (s) { if (id === 'done') { if (!press(s, 'Done') && !press(s, 'Close')) s.dispatchEvent(new Event('cancel', { cancelable: true })); } else if (id === 'slide') { const r = s.querySelector<HTMLInputElement>('input[type="range"]'); if (r && Number.isFinite(Number(value))) slid(r, value!); } else if (id.startsWith('pick:')) picked(lists(s)[Number(id.slice(5))], value); else if (id === 'who') all(s, '.al-standings button').find((b) => b.dataset['key'] === value)?.click(); else if (name) { if (!press(s, name)) no(); } return void say(); }
    const hud = hudOf(); if (!hud) return; const tell = (kind: 'pause' | 'lap') => { read(); const c = { kind } as const, why = refused(c, last?.f ?? null, last ? Date.now() - last.at : Infinity); try { return !why && !!shared.peek()?.receive(c); } catch { return false; } };
    // (stopping is what must never fail: by its own button, or by what a second screen asks, or else the engine's own is there to press)
    if (id === 'pause') { const b = hud.querySelector<HTMLButtonElement>('.al-pause'); if (b && !b.disabled) b.click(); else if (!tell('pause')) { plain = true; bare(); no(); } }
    else if (id === 'stop') { if (!click(joining()?.over)) no(); }
    else if (id === 'lap') { if (tell('lap') || press(hud, 'Lap')) pass(lap.done()); else no(); }
    else if (id === 'map') { const b = hud.querySelector<HTMLElement>('.al-map'); if (b) b.click(); else no(); }
    else if (id === 'plain') { plain = true; bare(); }
    // (that side of the engine's is open for as long as the app's page of it is)
    else if (id === 'volume') { const v = hud.querySelector<HTMLInputElement>('.al-volume input'); if (v && value !== undefined) slid(v, value); }
    else if (id === 'who') { const b = raceOf(hud), is = hud.querySelector<HTMLElement>('.al-racing')?.hidden === false; whos = value !== 'no'; if (b && is !== whos) b.click(); }
    else if (id === 'who:side') { const side = hud.querySelector('.al-racing'); if (side && value) press(side, value); }
    else if (id.startsWith('who:list:')) { const side = hud.querySelector('.al-racing'); if (side) picked(lists(side, 'select')[Number(id.slice(9))], value); }
    else if (id.startsWith('road:')) { read(); const f = last?.f, a = f && roads ? wayAsked(id, f, roads.junction(f)) : null; if (!a) pass('You’re past that junction.'); else { let did = false; try { did = !!shared.peek()?.receive(a.command); } catch { /* it can't be done now */ } if (did) { asked = { id, at: Date.now() }; pass(a.said); } else no(); } }
    else if (name) { if (!press(hud, name)) no(); }
    void say();
  };
  overRide.on = on; void say();
  return () => { over = true; off(); clearTimeout(next); clearInterval(sure); bare(); if (overRide.on === on) delete overRide.on; if (said) void ask('astra.glass', { glass: null }).catch(() => {}); };
}
/** (Workers' types are here too, and a list's are another thing there) */
const lists = (root: Element, at = 'header select, footer select') => [...root.querySelectorAll(at)] as unknown as HTMLSelectElement[];
const pickOf = (c: HTMLSelectElement): Omit<GlassPick, 'id'> => ({ label: c.getAttribute('aria-label') ?? 'Seen from', on: c.value, items: [...c.options].filter((o) => !o.disabled || o.selected).slice(0, 40).map((o) => ({ id: o.value, label: plainly(txt(o)) })) });
const slid = (r: HTMLInputElement, v: string) => { r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); };
const click = (over: Element | undefined): boolean => { const b = over?.querySelector<HTMLButtonElement>('button'); b?.click(); return !!b; };
