// Following, joined to the recorder. It's here and not in a component, because the screen that shows it goes: saving power, or with another one
// open. Where they are on the route, the sound as they leave it and the way back that was found all go on without it.
import { computed, effect, signal, type Signal } from '@preact/signals';
import { begin, step, type Fix, type State } from '@inflite/fit/route/follow.ts';
import type { RouteWay } from '@inflite/fit/route/route.ts';
import { call, failed, kept, me } from '../../../data.ts';
import { habits, speak } from '../../../parts/ride/habits.ts'; import { recorder } from '../../../parts/ride/here.ts';
import { follower, joinsAt, newsSaid, pathBack, wayFrom, type News, type SoFar } from './follow-say.ts';

/* ---- how someone follows on this device ---- */
/** `knows`: they've read who's in charge. `north`: the map's kept north up. */
export interface How { knows: boolean; sound: boolean; north: boolean }
const KEY = 'route.following', whose = () => me.peek()?.account ?? '', mine = signal<How & { who: string } | null>(null);
/** Null until it's been read, so that nobody's told twice. */
export const how = computed<How | null>(() => mine.value?.who === (me.value?.account ?? '') ? mine.value : null);
export async function readHow(): Promise<void> { const who = whose(); if (mine.peek()?.who === who) return; const x = await kept.get<Partial<How>>(KEY).catch(() => undefined); if (whose() === who && mine.peek()?.who !== who) mine.value = { who, knows: x?.knows === true, sound: x?.sound === true, north: x?.north === true }; }
export function setHow(to: Partial<How>): void { const was = mine.peek(); if (!was || was.who !== whose()) return; const { who, ...now } = { ...was, ...to }; mine.value = { who, ...now }; void kept.set(KEY, now).catch(() => { /* only this time, then */ }); }

/* ---- its sound ---- */
let voice: AudioContext | null = null;
/** A phone lets a page make a sound only once something's been pressed (and let go of: a finger that's only down isn't enough), so whatever's pressed while it's wanted will do. */
export function wakeSound(): void { try { voice ??= new AudioContext(); if (voice.state !== 'running') void voice.resume().catch(() => {}); } catch { /* it can't: it still buzzes */ } }
/** Two notes, falling. */
export function chime(): void {
  wakeSound(); try { navigator.vibrate?.([600]); } catch { /* it isn't let */ } const v = voice; if (!v) return;
  try { for (const [i, pitch] of [880, 587].entries()) { const o = v.createOscillator(), g = v.createGain(), from = v.currentTime + .05 + i * .24; o.frequency.value = pitch; g.gain.setValueAtTime(0, from); g.gain.linearRampToValueAtTime(.5, from + .02); g.gain.exponentialRampToValueAtTime(.001, from + .22); o.connect(g).connect(v.destination); o.start(from); o.stop(from + .24); } } catch { /* no sound to be had */ }
}
/** Whoever has it all said aloud hears it in words, and the iPhone app says those by itself, with the phone locked too. */
function heard(news: News, words: string): void {
  if (news !== 'off' && news !== 'on') return; if (habits.peek().aloud) { if (recorder.now.peek()?.where === 'phone') return; try { navigator.vibrate?.(news === 'off' ? [600] : [120, 80, 120]); } catch { /* it isn't let */ } speak(words); } else if (news === 'off' && how.peek()?.sound) chime();
}

/* ---- where they are on it ---- */
export interface Followed { route: string; way: RouteWay; state: State; so: SoFar; here: Fix | null }
export const followed = signal<Followed | null>(null);
/** What's just happened, for whoever's having the screen read to them. */
export const told = signal('');
let on: { ride: string; route: string; way: RouteWay; stop(): void } | null = null;
/** Goes on for as long as the ride does, whatever's on the screen. Asked again for the same one, it's only going on. */
export function follow(ride: string, route: string, way: RouteWay, fixes: Signal<Fix[]>): void {
  if (on && on.ride === ride && on.route === route && on.way === way) return; on?.stop(); const f = follower(way), id = computed(() => recorder.now.value?.id); let count = -1, last = 0;
  const press = () => { if (how.peek()?.sound) wakeSound(); }; addEventListener('click', press, true); let end = () => {};
  const me_ = { ride, route, way, stop() { end(); removeEventListener('click', press, true); if (on !== me_) return; on = null; followed.value = null; told.value = ''; leaveBack(); if (voice) { void voice.close().catch(() => {}); voice = null; } } }; on = me_;
  end = effect(() => {
    const all = fixes.value; if (id.value !== ride) return void queueMicrotask(() => { if (id.peek() !== ride) me_.stop(); }); const z = all.at(-1) ?? null; if (all.length === count && (z?.at ?? 0) === last) return; count = all.length; last = z?.at ?? 0;
    const news = f.take(all, Date.now()), { state, so } = f; followed.value = { route, way, state, so, here: z }; if (state.on !== 'off') leaveBack(); else if (z) along(z); if (news) { const words = newsSaid(news, state); told.value = words; heard(news, words); }
  });
}

/* ---- a way back to it ---- */
export type Return = { is: 'busy'; waking: boolean } | { is: 'no'; said: string } | { is: 'way'; way: RouteWay; state: State; /** metres along it that the route is */ joins: number; credit: string };
export const back = signal<Return | null>(null);
let asking: AbortController | null = null; const pause = (ms: number, s: AbortSignal) => new Promise<void>((ok) => { const t = setTimeout(ok, ms); s.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });
/** Not looked for any more, or not wanted: they're on the route again. */
export function leaveBack(): void { asking?.abort(); asking = null; if (back.peek()) back.value = null; }
const along = (z: Fix) => { const b = back.peek(); if (b?.is !== 'way') return; const state = step(b.state, z); if (state.on === 'off') { back.value = null; told.value = 'You’ve left the way back as well.'; } else if (state !== b.state) back.value = { ...b, state }; };
/** Asked for by hand, never done alone: it's their road, and it needs a connection. */
export async function findBack(): Promise<void> {
  const f = followed.peek(), z = f?.here; if (!f || !z || f.state.on !== 'off') return; leaveBack(); const c = asking = new AbortController(), by = f.way.by ?? (recorder.now.peek()?.sport === 'ride' ? 'road' : 'quiet'); back.value = { is: 'busy', waking: false }; told.value = 'Finding a way back';
  for (let go = 0; ; go++) try {
    const r = await call('routes.find', { body: { points: pathBack(f.state, [z.lat, z.lon]).map(([lat, lon]) => ({ lat, lon })), by, rough: f.way.ground?.some(([, x]) => x !== 'paved' && x !== 'unknown') ?? false, again: 0 }, signal: c.signal }); if (c.signal.aborted) return; const way = wayFrom(r.ways[0]!, by); if (!way) throw new Error('empty');
    // (they've gone on meanwhile, so it's joined from where they are by now)
    const now = followed.peek()?.here; back.value = { is: 'way', way, state: now ? step(begin(way), now) : begin(way), joins: joinsAt(way, f.way.line), credit: r.credit }; told.value = 'There’s a way back. It’s the dotted line.'; break;
  } catch (e) {
    if (c.signal.aborted) return; const x = failed(e); /* (its router may be asleep, and says how soon it'll be up) */ if (x.code === 'source_down' && (x.retry ?? 99) <= 10 && go < 2) { back.value = { is: 'busy', waking: true }; await pause((x.retry ?? 5) * 1000, c.signal); if (c.signal.aborted) return; continue; }
    back.value = { is: 'no', said: x.message }; told.value = x.message; break;
  } if (asking === c) asking = null;
}
