// The rain map is the first generation's, served by this site from there (/gen1/weather/…) and fetched only when it's opened.
import { degrees, dayName, dayAt, timeAt } from './words.ts';
import { signal } from '@preact/signals';
import { inSpeed, inTemp, speed, type Fcast, type Seen, type Units } from './sky.ts';

interface Radar { destroy(): void; /** what's newer, when what it has is five minutes old, and Now moved on with the clock */ refresh(): void; mark(m: { temp: string; icon: string; name: string; colour?: string | null }): void }
interface Options { lat: number; lon: number; full: boolean; explore: boolean; light: boolean; time(at: number): string; day(at: number): string; miles(): boolean; temp(c: number): string; tempUnit(): string; windNum(kmh: number): number; windUnit(): string }
const FROM = '/gen1/weather/', styled = new Map<string, Promise<void>>();
const styles = (href: string) => { let had = styled.get(href); if (!had) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; had = new Promise<void>((ok, no) => { l.onload = () => ok(); l.onerror = () => { l.remove(); styled.delete(href); no(new Error('The map’s styles didn’t come.')); }; }); styled.set(href, had); document.head.appendChild(l); } return had; };
/** What the radar last said of a place, for the page beside the map. */
export const seen = signal<Seen | null>(null);
/** The latest anyone has said of how warm it is, and what puts it on the map that's open. */
let told: [Fcast, Units] | null = null, put: ((f: Fcast, u: Units) => void) | null = null;
/** Puts how warm it is now on the map that's open, or on the one that's being opened as soon as it is. */
export const mark = (f: Fcast, u: Units): void => { told = [f, u]; put?.(f, u); };
/** How long a time someone has moved the map to is left as it is, before the map's brought up to date and back to now. */
const LEFT = 5 * 6e4;
/** Starts it in its card, and gives what puts it away. */
export async function rainMap(card: HTMLElement, f: Fcast, u: Units, light: boolean): Promise<() => void> {
  // (named here so that building this app doesn't look for it)
  const from = `${FROM}radar.js`, [{ radar }] = await Promise.all([import(from) as Promise<{ radar(card: HTMLElement, o: Options): Radar }>, styles(`${FROM}roof/radar.css`)]);
  const r = radar(card, { lat: f.lat, lon: f.lon, full: false, explore: true, light, time: (at) => timeAt(f.zone, at), day: (at) => dayName(dayAt(f.zone, at), dayAt(f.zone, Date.now())), miles: () => u.speed === 'mph', temp: (c) => degrees(inTemp(c, u)), tempUnit: () => u.temp === 'f' ? '°F' : '°C', windNum: (k) => Math.round(inSpeed(k, u)), windUnit: () => speed(0, u).slice(2) });
  const warm = (f: Fcast, u: Units) => r.mark({ temp: degrees(inTemp(f.now.temp, u)), icon: '', name: f.place }); const [f1, u1] = told && told[0].lat === f.lat && told[0].lon === f.lon ? told : [f, u]; warm(f1, u1); put = warm;
  // (the map says it in words for a screen reader, once the radar's in, and again as it changes)
  const words = card.querySelector('#radar-said'), look = () => { const says = words?.textContent?.trim(); if (says) seen.value = { lat: f.lat, lon: f.lon, at: Date.now(), says }; }, o = new MutationObserver(look); if (words) o.observe(words, { childList: true, characterData: true, subtree: true }); look();
  // (left open, it's brought up to date each minute, and as soon as it's looked at again; but not while someone's looking at another time on it)
  const bar = card.querySelector('.radar-bar'), used = ['input', 'keydown', 'click'] as const; let last = 0; const touched = () => { last = Date.now(); }; for (const on of used) bar?.addEventListener(on, touched);
  const fresh = () => { if (!document.hidden && Date.now() - last >= LEFT) r.refresh(); }, each = setInterval(fresh, 6e4); document.addEventListener('visibilitychange', fresh);
  return () => { clearInterval(each); document.removeEventListener('visibilitychange', fresh); o.disconnect(); for (const on of used) bar?.removeEventListener(on, touched); if (put === warm) put = null; r.destroy(); };
}
