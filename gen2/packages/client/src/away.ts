// How long it's been since InFlite last said who's here. After 30 days nothing that's kept on this device is shown until it has (store.ts), so that one that's
// lost, and kept from connecting, stops telling. What hasn't been sent isn't touched. A device only has its own clock to go by, which may be wrong, or be put
// back on purpose. So how much has gone by never gets less but by InFlite's word, and at each look it's the least that fits what's been seen of the clock: the
// time since the last look, or since the furthest on it's ever been (it was wrong for a while, and is right again), or since when InFlite said it really was.
import type { Db } from './db.ts';
/** As long as it may be. */
export const LONG = 30 * 864e5;
/** Less than this and it's only been put right by a little, as a phone does by itself. */
const SLIP = 60e3;
/** Written down at each look. `of`: which word of InFlite's it's from, by what this device's clock said as that came; `ms`: how much had gone by; `last`: what the clock said. */
export interface Gone { of: number; ms: number; last: number; /** when that word really came, as InFlite has it */ real?: number; /** while the clock's behind where it's been: the furthest that was, and how much had gone by then */ high?: [at: number, ms: number]; /** how often it's been put back */ backs?: number }
/** `sure`: when InFlite last said. A device that's never written that down counts from now. */
export const goneBy = (sure: number | undefined, was: Gone | undefined, now: number): Gone => {
  const from = was && was.of === sure ? was : { of: sure ?? now, ms: 0, last: sure ?? now }, { high: [top, by] = [from.last, from.ms], backs: had = 0, ...rest } = from, backs = had + Number(now < from.last - SLIP);
  const fits = [from.ms + now - from.last, by + now - top, ...from.real ? [now - from.real] : []].filter((ms) => ms >= from.ms);
  // (put back before each look, it would never go on. So thirty-one times is thirty days, which nobody whose clock only slips comes to sooner than the days themselves)
  const ms = Math.max(fits.length ? Math.min(...fits) : from.ms, (backs - 1) * 864e5); return { ...rest, ms, last: now, ...now < top ? { high: [top, by] } : {}, ...backs ? { backs } : {} };
};
/** Looks, and writes down what it found. True: it's been too long. `heard`: what this page has heard for itself, which there may have been no room to write down. */
export async function tooLong(db: Db, who: string, now: number, heard: { gone?: Gone }): Promise<boolean> {
  const [sure, was] = await Promise.all([db.get<number>('meta', 'sure'), db.get<Gone>('meta', 'gone')]).catch((): [] => []); let gone = goneBy(sure, was, now);
  if (heard.gone) { heard.gone = goneBy(heard.gone.of, heard.gone, now); if (heard.gone.ms < gone.ms) gone = heard.gone; }
  // (before anything's said, so that a clock put back finds it)
  await db.write([...sure === gone.of ? [] : [{ in: 'meta', key: 'sure', put: gone.of } as const], { in: 'meta', key: 'gone', put: gone }], [], who).catch(() => {}); return gone.ms >= LONG;
}
