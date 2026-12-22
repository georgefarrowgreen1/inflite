// The rain map is the first generation's, served by this site from there (/gen1/weather/…) and fetched only when it's opened.
import { degrees, dayName, dayAt, timeAt } from './words.ts';
import { inSpeed, inTemp, speed, type Fcast, type Units } from './sky.ts';

interface Radar { destroy(): void; mark(m: { temp: string; icon: string; name: string; colour?: string | null }): void }
interface Options { lat: number; lon: number; full: boolean; explore: boolean; light: boolean; time(at: number): string; day(at: number): string; miles(): boolean; temp(c: number): string; tempUnit(): string; windNum(kmh: number): number; windUnit(): string }
const FROM = '/gen1/weather/', styled = new Map<string, Promise<void>>();
const styles = (href: string) => { let had = styled.get(href); if (!had) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; had = new Promise<void>((ok, no) => { l.onload = () => ok(); l.onerror = () => { l.remove(); styled.delete(href); no(new Error('The map’s styles didn’t come.')); }; }); styled.set(href, had); document.head.appendChild(l); } return had; };
/** Starts it in its card, and gives what puts it away. */
export async function rainMap(card: HTMLElement, f: Fcast, u: Units, light: boolean): Promise<() => void> {
  // (named here so that building this app doesn't look for it)
  const from = `${FROM}radar.js`, [{ radar }] = await Promise.all([import(from) as Promise<{ radar(card: HTMLElement, o: Options): Radar }>, styles(`${FROM}roof/radar.css`)]);
  const r = radar(card, { lat: f.lat, lon: f.lon, full: false, explore: true, light, time: (at) => timeAt(f.zone, at), day: (at) => dayName(dayAt(f.zone, at), dayAt(f.zone, Date.now())), miles: () => u.speed === 'mph', temp: (c) => degrees(inTemp(c, u)), tempUnit: () => u.temp === 'f' ? '°F' : '°C', windNum: (k) => Math.round(inSpeed(k, u)), windUnit: () => speed(0, u).slice(2) });
  r.mark({ temp: degrees(inTemp(f.now.temp, u)), icon: '', name: f.place }); return () => r.destroy();
}
