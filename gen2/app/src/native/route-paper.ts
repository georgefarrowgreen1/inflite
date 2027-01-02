// One route, for the app to draw on the ground itself: where it goes and how high, when to leave, and what can be done with it (../screens/fitness/routes/route.tsx). Pure.
import type { Item } from '@inflite/contract';
import { heightAt, minutesOf, type Pace } from '@inflite/fit/route/climb.ts';
import { keepable } from '@inflite/fit/route/line.ts';
import { stopSaid } from '@inflite/fit/route/notes.ts';
import type { RouteWay } from '@inflite/fit/route/route.ts';
import { hrefOf } from '../parts/kinds.ts';
import { cap, count, dayAt, dayName, dayShort, distance, height, lengthName, timeAt, type Units } from '../parts/words.ts';
import { climbName, climbSaid, groundSaid, landOf, lineSaid, madeSaid, roadsSaid, routeSaid, throughSaid, whereSaid } from '../screens/fitness/route.ts';
import type { RouteItem, usedFor } from '../screens/fitness/routes/keeping.ts';
import { backSaid, bestSaid, clashOf, lightSaid, windSaid, type Look, type Riding } from '../screens/fitness/routes/start.ts';
import { list, quietly } from './bits.ts';
import { acts, type Page } from './page-bits.ts';
import type { Act, Part, Row, Scene } from './paper.ts';

export interface Asked {
  item: RouteItem; way: RouteWay | null; pace?: Pace; used: ReturnType<typeof usedFor>; /** their Fitness is here, so it can be recorded here */ ride: boolean; /** why they can't change it */ fixed: string | null; /** the space it's in, when it isn't theirs alone */ space?: string; /** there's somebody to share it with */ share: boolean; pinned: { label: string; glyph?: string }; u: Units; now: number; zone: string; notes: Part[];
  /** the day the weather was looked at for: the best times to leave, or why there are none */ when: { day: string; riding: Riding; best: Look[]; /** the ride that's planned with it, and could be moved */ mine: Item | null; credit: string } | string | null;
  /** the app has the glass look (./here.ts): its climbs are drawn over the lake, with all that's said of them */ glass?: boolean; scene?: Scene; /** it's the new app: its map's what the page begins with, and its climbs are slid along */ whole?: boolean; /** and it has every time there is to leave as a sheet of its own (./way-weather.tsx) */ along?: boolean;
}
export type Press = { leave: string } | { move: string } | 'send' | 'plan' | 'change' | 'other' | 'copy' | 'share' | 'map' | 'pin' | 'rename' | 'remove' | 'along';
/** As much of a line as is sent, in letters, and how many heights: the paper has a size it may be, and a phone's no wider. */
const LINE = 120_000, HEIGHTS = 200;
export function routePaper(a: Asked): { paper: Page; does: Record<string, Press> } {
  const { item, way, zone, now } = a, here = dayAt(zone, now), does: Record<string, Press> = {}, press = (p: Extract<Press, string>, label: string, glyph?: string, o: Partial<Act> = {}): Act => { does[p] = p; return { id: p, label, ...(glyph ? { glyph } : {}), ...o }; };
  const row = (x: Item): Row => ({ id: `used:${x.id}`, title: x.title || 'Ride', detail: x.starts ? `${dayName(dayAt(zone, x.starts), here)}, ${timeAt(zone, x.starts)}` : x.allDay ? dayName(x.allDay, here) : undefined, glyph: 'bike', href: hrefOf(x), ...(a.used.done.some((d) => d.id === x.id) ? { tone: 'past' as const } : {}) }), used = list('used', [...a.used.next, ...a.used.done].slice(0, 4).map(row), { title: 'Used for' });
  const line = !!way, all = [a.glass && line && a.ride && press('send', 'Send to a bike computer', 'share'), line && (a.ride || a.glass) && press('plan', 'Plan a ride with it', 'day'), line && !a.fixed && press('change', 'Change it', 'edit'), line && !a.fixed && press('other', 'Ride it the other way', 'repeat'), press('copy', 'Copy it', 'plus'), !a.fixed && a.share && press('share', 'Share', 'people'), line && press('map', 'Keep the map on this device', 'pin'), press('pin', a.pinned.label, a.pinned.glyph), ...(a.fixed ? [] : [press('rename', 'Rename', 'edit'), press('remove', 'Remove', 'bin', { kind: 'danger' })])].filter((x) => !!x), more = a.glass ? [] : acts('more', all), corner = a.glass ? { acts: [{ id: 'more', label: 'More', glyph: 'more', acts: all }] } : {};
  const head = { title: item.title || 'Route', up: { href: '/fitness/routes', label: 'Routes' }, ...corner }, said = routeSaid(way ?? item.data), shared = quietly('shared', a.space && `Shared in ${a.space}.`), fixed = quietly('fixed', a.fixed);
  if (!way) return { does, paper: { ...head, ...(said ? { says: said } : {}), look: 'plain', parts: [...a.notes, { id: 'noline', k: 'say', text: 'Only how long it is was kept, not where it goes, so there’s no line to draw.' }, ...(item.data.distance && item.data.distance >= 1000 && item.data.distance <= 300_000 ? acts('as-long', [{ id: 'as-long', label: 'Plan one as long', kind: 'go', glyph: 'route', href: `/fitness/routes/new?km=${Math.round(item.data.distance / 1000)}` }]) : []), ...used, ...more, ...shared, ...fixed] } };

  const land = landOf(way), n = way.heights ? Math.min(HEIGHTS, way.heights.length) : 0, w = a.when, ground = [groundSaid(way), roadsSaid(way), madeSaid(way.made)].filter(Boolean).join(' '), through = throughSaid(way);
  const any: Part[] = a.along ? list('weather', [{ id: 'weather', title: 'The weather along it', detail: 'The wind, the rain and every time to leave', glyph: 'wind', press: press('along', '').id }]) : [], when: Part[] = [...(!w ? [] : typeof w === 'string' ? quietly('when', w) : ((): Part[] => {
    const { riding: r, best, mine } = w, day = w.day === here ? '' : `${dayShort(w.day, here)} at `; return [...list('when', best.map((b, i): Row => {
      const c = clashOf(r, b), light = lightSaid(r, b), starts = new Date(b.start).toISOString(), its = mine && Date.parse(mine.starts!) === b.start, id = `leave:${b.time}`; if (!its) does[id] = mine ? { move: starts } : { leave: starts };
      return { id: `best:${b.time}`, title: cap(bestSaid(r, b, a.u)), detail: [c ? `You have ${c.title} at ${timeAt(r.along.zone, c.at)}.` : `${cap(backSaid(r, b))}.`, i ? '' : windSaid(b.parts, a.u), light].filter(Boolean).join(' '), glyph: b.wet ? 'rain' : 'sun', ...(its ? { chosen: true } : { acts: [{ id, label: mine ? `Move the ride to ${day}${b.time}` : `Plan a ride for ${day}${b.time}` }] }) };
    }), { title: `${best.length > 1 ? 'Best times to leave' : 'The best time to leave'}${w.day === here ? '' : ` ${/^t/.test(dayShort(w.day, here)) ? '' : 'on '}${dayShort(w.day, here)}`}` }), ...quietly('credit', w.credit)];
  })()), ...any];
  const stops = (title: string) => list('stops', (way.stops ?? []).map((s, i) => ({ id: `stop:${i}`, title: stopSaid(s), detail: whereSaid(s), glyph: s.kind === 'water' ? 'drop' : s.kind === 'bike' ? 'bike' : 'pin' })), { title }), climbs = land ? list('climbs', land.climbs.map((c, i) => ({ id: `climb:${i}`, title: `Climb ${i + 1}, ${climbName(c)}`, detail: climbSaid(c), glyph: 'up' })), { fold: count(land.climbs.length, 'climb') }) : [], long = distance(way.distance), up = way.climb === null ? 'Not known' : height(way.climb), lasts = lengthName(minutesOf(way.distance, way.climb, way.by, a.pace)), own = a.pace?.road || a.pace?.offroad;
  if (a.whole) {
    // (how steep it is there, over a place either side, as one reading's not enough to say)
    const all = land?.points ?? [], heights = all.map((p) => Math.round(p.value ?? 0)), steep = (i: number): string => { const from = Math.max(0, i - 1), to = Math.min(all.length - 1, i + 1), pc = Math.round(((all[to]!.value ?? 0) - (all[from]!.value ?? 0)) / Math.max(1, land!.metresAt(to) - land!.metresAt(from)) * 100); return !pc ? 'Flat' : `${pc > 0 ? 'Up' : 'Down'} ${Math.abs(pc)}%`; }, at = all.map((p, i) => ({ label: p.at, value: steep(i), detail: p.said }) as { label: string; value: string; detail?: string }); if (land) for (const s of way.stops ?? []) { const x = at[land.indexAt(s.at)]; if (x && !x.detail?.includes('. ')) x.detail = `${stopSaid(s)}. ${x.detail}`; }
    const under = [land ? `${land.summary}.` : 'How high it goes isn’t known, so there’s no picture of its hills.', ground].filter(Boolean).join(' ');
    return { does, paper: { ...head, ...(through ? { says: through } : {}), look: 'plain', parts: [
      { id: 'ground:map', k: 'map', line: keepable(way.line, LINE), says: `${lineSaid(way.line, way.distance, way.climb)}.`, ...(land ? { heights } : {}) }, ...a.notes, { id: 'figures', k: 'figures', items: [{ label: 'Distance', value: long }, { label: 'Climbing', value: up }, { label: own ? 'At your pace' : 'Roughly', value: lasts }] },
      ...acts('go', [a.ride ? { id: 'ride', label: 'Ride it', kind: 'go', glyph: 'bike', href: `/fitness/record?route=${encodeURIComponent(item.id)}` } : press('send', 'Send to a bike computer', 'share', { kind: 'go' })]),
      ...(land ? [{ id: 'along', k: 'figures', items: at } satisfies Part] : []), ...climbs, ...when, ...stops('On the way'), ...quietly('ground', under), ...used, ...shared, ...fixed] } };
  }
  if (a.glass) {
    // (a height for each of the places there's something said of, so that the app never has to say one of its own)
    const at = (land?.points ?? []).map((p): { label: string; value: string; detail?: string } => ({ label: p.at, value: p.said })); if (land) for (const s of way.stops ?? []) { const x = at[land.indexAt(s.at)]; if (x) x.detail ??= stopSaid(s); }
    const says = through || (land ? land.summary : ''), under = [through && land ? `${land.summary}.` : '', !land && 'How high it goes isn’t known, so there’s no picture of its hills.', ground].filter(Boolean).join(' ');
    return { does, paper: {
      ...head, ...(says ? { says } : {}), look: 'full', ...(a.scene ? { scene: a.scene } : {}),
      parts: [...a.notes, { id: 'figures', k: 'figures', items: [{ label: own ? 'At your pace' : 'Roughly', value: lasts }, { label: 'Distance', value: long }, { label: 'Climbing', value: up }] }, ...(land ? [{ id: 'along', k: 'figures', items: at } satisfies Part] : []),
        ...acts('go', [a.ride ? { id: 'ride', label: 'Start ride', kind: 'go', glyph: 'bike', href: `/fitness/record?route=${encodeURIComponent(item.id)}` } : press('send', 'Send to a bike computer', 'share', { kind: 'go' })]), ...when, ...stops('On the way'), ...climbs,
        { id: 'ground:map', k: 'map', line: keepable(way.line, LINE), says: `${lineSaid(way.line, way.distance, way.climb)}.`, fly: true, ...(land ? { heights: at.map((_, i) => Math.round(land.points[i]!.value ?? 0)) } : {}) }, ...quietly('ground', under), ...used, ...shared, ...fixed],
    } };
  }
  return { does, paper: {
    ...head, says: said, look: 'full',
    parts: [{ id: 'ground:map', k: 'map', line: keepable(way.line, LINE), says: [lineSaid(way.line, way.distance, way.climb), through && `${through}.`].filter(Boolean).join(' '), fly: true, ...(n > 1 ? { heights: Array.from({ length: n }, (_, i) => Math.round(heightAt(way.heights!, n - 1, i))) } : {}) }, ...a.notes,
      ...acts('go', [a.ride && { id: 'ride', label: 'Ride it', kind: 'go', glyph: 'record', href: `/fitness/record?route=${encodeURIComponent(item.id)}` }, press('send', 'Send to a bike computer', 'share', a.ride ? {} : { kind: 'go' }), !a.ride && press('plan', 'Plan a ride with it', 'day')]), ...when,
      { id: 'figures', k: 'figures', items: [{ label: 'Distance', value: long }, { label: 'Climbing', value: up }, { label: own ? 'At your usual pace' : 'Roughly', value: lasts }] },
      ...quietly('ground', [through && `${through}.`, land ? `${land.summary}.` : 'How high it goes isn’t known, so there’s no picture of its hills.', ground].filter(Boolean).join(' ')), ...climbs,
      ...stops('Places to stop'), ...used, ...more, ...shared, ...fixed],
  } };
}
