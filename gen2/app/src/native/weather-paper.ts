// The weather, for the app to draw: any warning first, then now, the hours, and the rest of the web's page in the order they've put it in (../screens/weather/whole.tsx).
// Every sentence is one the web's page says. Pure.
import { chartOf, glyphFor, lower, near, radarSays, soonChart, soonSays, spanOf, spotHref, sureSays, warmth, LEVELS, type ChartOf, type Fcast, type Seen, type Spot, type Units, type What } from '../parts/sky.ts';
import { arranged, type Page as Order, type PartId } from '../parts/weather/page.ts';
import { tipsOf, type Commute } from '../parts/weather/tips.ts';
import { cap, dayAt, dayShort, timeAt } from '../parts/words.ts';
import { detailOf } from '../screens/weather/detail.ts';
import { HOW, changedOf, goodOf, noneSays, covers, normalOf, recordSays, usualSays, whenOf, type Good, type More } from '../screens/weather/outings.ts';
import { bestSays, daysLeft, eachSays, firstDay, roofsOf, sunChart, sunSays } from '../screens/weather/panels.ts';
import { agedSaid, creditSaid, uncheckedSaid, type Chosen } from '../screens/weather/telling.ts';
import { list, quietly } from './bits.ts';
import { warnedHref } from './near-sky.ts';
import { AGAIN, acts, hoursOf, over, type Page } from './page-bits.ts';
import type { Act, Part, Row, Scene } from './paper.ts';
import { dialsOf, lakeOf, rangeOf, skyPart, type Picked } from './sky-paper.ts';

/** One of their places, and how it is there. */
export interface Place { id: string; label: string; home?: boolean; href: string; now?: { temp: number; label: string; high: number; low: number; sky?: Fcast['now']['sky'] } | null; lat?: number; lon?: number; /** theirs to take off */ mine?: boolean }
export interface Asked { /** (14) a warning is a page of its own, for wherever this is */ deep?: true; spot?: Spot | null; /** what can be done with where this is: kept as one of their places, taken off them, or made home */ its?: { saved?: string; save: boolean; home: boolean };
  /** it draws every page (`whole()`): what was the web's own page is a sheet over this one */ opens?: boolean;
  /** as it is by now (sky.ts, asOf) */ f: Fcast; now: number; u: Units; seen: Seen | null; what: What; /** the days past the tenth show */ far: boolean; /** and every good time there is */ every: boolean; page: Order | null; commute: Commute | null;
  /** all that's beside the forecast, when it's come */ more: { data?: More; at: number; error: boolean }; chosen?: Chosen; /** there's nothing they want good times for */ none: boolean; record: Parameters<typeof recordSays>[0] | null | undefined;
  place: string; /** the clock at home, which one that's there differs from */ zone: string; online: boolean; places: Place[]; /** they haven't said where home is */ lost: boolean; notes: Part[]; scene?: Scene; stale: boolean; /** the app has the glass look (./here.ts): its week is one card, and what's changed now and then is under one button in the corner */ glass?: boolean;
  /** it draws a day at a time (./sky-paper.ts): which, and what's come of its hours. And whether this is somewhere that isn't home */ sky?: Pick<Picked, 'day' | 'its' | 'waiting' | 'none'>; away?: boolean;
}
export type Press = { warn: Fcast['warnings'][number] } | { keep: Good } | { forget: string } | { what: true } | { day: true } | 'more' | 'far' | 'every' | 'places' | 'look' | 'panels' | 'notices' | 'commute' | 'page' | 'units' | 'about' | 'save' | 'home' | 'off';
/** How many good times show, and how many days, before the rest are asked for. */
const FEW = 3, DAYS = 10, WEEK = 7;
/** Whether a forecast is for where's being looked at. While the next place's is on its way the last one's still shown, and it's never that one that's kept or made home. */
export function forSpot(f: { lat: number; lon: number }, spot: Spot | null | undefined, all: readonly { id?: string; home?: boolean; lat: number; lon: number }[]): boolean {
  const at = spot?.lat !== undefined && spot.lon !== undefined ? { lat: spot.lat, lon: spot.lon } : all.find((p) => spot?.place ? p.id === spot.place : p.home); return !at || near(at, f);
}
/** Where it's looked at from: a shore that's dry has its bank to stand on, and one that's very wet has the reeds under water. */
export const viewOf = (ground: number | undefined): 'shore' | 'bank' | 'reeds' => ground === undefined ? 'shore' : ground <= -.5 ? 'bank' : ground >= .5 ? 'reeds' : 'shore';

export function weatherPaper(a: Asked): { paper: Page; does: Record<string, Press> } {
  const { f, now, u } = a, zone = f.zone, today = dayAt(zone, now), does: Record<string, Press> = {}, press = (id: string, label: string, p: Press, o: Partial<Act> = {}): Act => { does[id] = p; return { id, label, ...o }; }, up = a.away ? { href: '/weather', label: 'Home' } : { href: '/', label: 'Today' };
  const at = timeAt(zone, now) === timeAt(a.zone, now) ? '' : `, where it’s ${timeAt(zone, now)}`, row = (id: string, title: string, o: Partial<Row> = {}): Row => ({ id, title, ...o }), one = (id: string, r: Row, o?: Parameters<typeof list>[2]) => list(id, [r], o);
  const sets = [press('places', 'Places', 'places', { glyph: 'search' }), press('notices', 'Tell me about rain and warnings', 'notices', { glyph: 'bell' }), a.none && press('look', 'Good times to be outside', 'look', { glyph: 'fitness' }), press('panels', 'Solar panels', 'panels', { glyph: 'sun' }), press('commute', 'Your commute', 'commute', { glyph: 'clock' }), press('page', 'Arrange this page', 'page', { glyph: 'edit' }), press('units', 'Units', 'units', { glyph: 'gauge' }), press('about', 'Where the weather comes from', 'about')].filter((x) => !!x), sheets = a.glass ? [] : acts('choose', sets), own = a.its ? [a.its.save && press('save', 'Save this place', 'save', { glyph: 'pin' }), a.its.saved && press('off', 'Take it off your places', 'off', { glyph: 'close' }), a.its.home && press('home', 'Make this home', 'home', { glyph: 'home' })].filter((x) => !!x) : [], corner: Act[] = [{ id: 'places', label: 'Places', glyph: 'search' }, ...(a.glass ? [{ id: 'choose', label: a.its ? 'More' : 'Change this page', glyph: a.its ? 'more' : 'gear', acts: [...own, ...sets.slice(1), ...(a.its ? [{ id: 'bin', label: 'Places in the Bin', glyph: 'bin', href: '/bin?kind=place' }] : [])] }] : [])];
  const theirs = list('places', a.places.map((p) => row(`place:${p.id}`, p.label, { detail: `${p.home ? 'Home. ' : ''}${p.now ? `${p.now.label}, ${warmth(p.now.low, u)} to ${warmth(p.now.high, u)}.` : ''}`.trim() || undefined, glyph: p.home ? 'home' : 'pin', ...(p.now ? { end: warmth(p.now.temp, u) } : {}), href: p.href, ...(p.mine ? { left: press(`forget:${p.id}`, 'Take it off', { forget: p.id }, { glyph: 'close' }) } : {}) })), { title: 'Your places' });
  /** One warning, and all it says: a page of its own from 14, before that a sheet over this page, and before that the web's page with it open. */
  const opened = (id: string, w: Fcast['warnings'][number], as: { press?: string }) => { if (a.deep) return { href: warnedHref(a.spot ?? null, w) }; if (!a.opens) return { href: w.id ? `/weather?warning=${encodeURIComponent(w.id)}` : '/weather?whole=1' }; does[id] = { warn: w }; return as; };
  const d = f.days[0]; if (!f.hours.length || !d) return { does, paper: { title: 'This forecast has run out', says: a.online ? 'Nothing newer came. Try again in a minute.' : 'It was kept a while ago, and all of it has passed. Connect to get a new one.', ...over(undefined), up, parts: [...a.notes, ...acts('try', [{ id: AGAIN, label: 'Try again' }]), ...theirs, ...sheets], ...(a.glass ? { acts: corner } : {}) } };

  const radar = radarSays(f, a.seen, now), soon = soonSays(f.soon, now), m = a.more.data, day = (date: string) => cap(dayShort(date, today)), aged = a.online && !a.stale ? agedSaid(f, now) : '';
  const chart = (id: string, title: string, c: Pick<ChartOf, 'points' | 'summary'>, value?: string): Part[] => c.points.length ? [{ id, k: 'line', title, ...(value ? { value } : {}), detail: c.summary, points: c.points.map((p) => p.value), says: c.summary, ends: [c.points[0]!.at, c.points[c.points.length - 1]!.at] }] : [];
  const order = arranged(a.page), wants = (x: PartId) => order.main.includes(x) || order.side.includes(x);
  const many = a.glass ? WEEK : DAYS, days = a.far ? f.days : f.days.slice(0, many), least = Math.min(...days.map((x) => x.low)), most = Math.max(...days.map((x) => x.high)), share = (t: number) => most > least ? Math.round((t - least) / (most - least) * 1000) / 1000 : 0;
  const made: Record<PartId, () => Part[]> = {
    tips: () => list('tips', tipsOf(f, now, u, a.commute).map((t) => row(`tip:${t.id}`, t.title, { detail: t.text, glyph: a.sky && t.id === 'frost' ? 'frost' : t.glyph })), { title: 'Worth knowing' }),
    changed: () => { const c = m && changedOf(m, a.more.at, zone, now); return c ? list('changed', c.days.map((x) => row(`changed:${x.date}`, day(x.date), { detail: x.say })), { fold: c.say }) : []; },
    map: () => one('map', row('map', 'Rain map', { detail: 'Where it’s raining, now and soon', glyph: 'rain', href: spotHref({}, 'map') })),
    // (the next day at a glance is the hours at the top)
    strip: () => [],
    panels: () => {
      const days = daysLeft(m?.solar?.days, zone, now), away = !!m?.missing.includes('solar') || !m && roofsOf(a.chosen).length > 0 && a.more.error; if (!m?.solar && !away) return []; const x = days[firstDay(days, now)], change = { end: press('panels', 'Change', 'panels') };
      if (!x) return one('panels', row('panels', a.online ? 'The sun on your panels couldn’t be worked out just now.' : 'The sun on your panels hasn’t been worked out on this device yet. It will be once you’re connected.', { glyph: 'sun', ...(a.online ? { acts: [press('more', 'Try again', 'more')] } : {}) }), { title: 'Solar panels', ...change });
      const best = bestSays(days, zone, now), each = eachSays(x, zone); return [...one('panels', row('panels', sunSays(days, zone, now), { glyph: 'sun', ...(best ? { detail: best } : {}) }), { title: 'Solar panels', ...change }), ...chart('panels:day', day(x.date), sunChart(x, zone, today)), ...(each.length ? [{ id: 'panels:each', k: 'figures', items: each.map(([label, value]) => ({ label, value })) } satisfies Part] : [])];
    },
    good: () => {
      if (a.none) return []; const whole = covers(a.more.at, now), good = m ? goodOf(m, now, u) : [], has = whole || good.length ? m : undefined, rest = has && whole ? noneSays(has.none) : '', choose = { title: 'Good times to be outside', end: press('look', 'Choose', 'look') };
      const none = !has ? a.more.error ? 'away' : '' : rest || good.length ? '' : has.missing.includes('best') ? 'away' : has.best.length || has.also.length ? 'The good times there were have passed.' : 'Nothing good in the next two days.';
      if (none === 'away') return one('good', row('good', a.online ? 'Good times couldn’t be worked out just now.' : 'Working these out needs a connection.', { glyph: 'fitness', ...(a.online ? { acts: [press('more', 'Try again', 'more')] } : {}) }), choose);
      return [...list('good', [...(a.every ? good : good.slice(0, FEW)).map((g) => row(`good:${g.key}`, g.name, { detail: `${whenOf(g, zone, now)}. ${g.say}`, glyph: g.glyph, ...(g.how ? { end: HOW[g.how] } : {}), acts: [press(`keep:${g.key}`, 'Put it in my day', { keep: g }, { glyph: 'plus' })] })), ...(!good.length && (none || rest) ? [row('good', none || rest)] : [])], choose), ...(good.length > FEW ? acts('good:all', [press('every', a.every ? 'Show fewer' : `${good.length - FEW} more`, 'every')]) : []), ...(good.length ? quietly('good:rest', rest) : [])];
    },
    hours: () => { does.what = { what: true }; return [{ id: 'what', k: 'choose', label: 'What to show', items: [{ id: 'temp', label: 'Temp' }, { id: 'rain', label: 'Rain' }, { id: 'wind', label: 'Wind' }], on: a.what }, ...chart('next', 'The next two days', chartOf(a.what, f.hours, u, today, zone))]; },
    days: () => [{ id: 'days', k: 'days', items: days.map((x) => ({ day: x.date, short: day(x.date).slice(0, 1), name: day(x.date), says: `${x.say}${x.sure?.level === 'low' ? ' Not sure yet.' : ''}`, count: 0, href: spotHref({}, x.date), glyph: glyphFor(x.sky), high: warmth(x.high, u), low: warmth(x.low, u), ...(a.glass ? { from: share(x.low), to: most > least ? share(x.high) : 1 } : {}) })) }, ...(f.days.length > many ? acts('days:all', [press('far', a.far ? 'Show fewer days' : `Show ${f.days.length - many} more days`, 'far')]) : [])],
    usual: () => { const n = m && normalOf(m, a.more.at, zone, now); return n ? one('usual', row('usual', n.say, { detail: usualSays(n, u) }), { title: 'This time of year' }) : m?.missing.includes('normal') ? quietly('usual', 'What’s usual here couldn’t be checked today.') : []; },
    detail: () => { const { all, unread } = detailOf(f, today, u); return [...list('detail', all.map((x) => row(`detail:${x.title}`, x.title, { detail: x.detail, glyph: x.glyph })), { title: 'Today in detail' }), ...quietly('detail:not', unread)]; },
    sure: () => { const s = sureSays(f.days, today, u); return s ? one('sure', row('sure', s.say, { detail: s.why }), { title: 'How sure this is' }) : []; },
    record: () => { if (!a.record) return []; const { title, text } = recordSays(a.record, u); return one('record', row('record', title, { detail: `${text}${f.corrected ? ' This forecast is put right by what it usually gets wrong here.' : ''}` }), { title: 'How close it’s been' }); },
  };
  const warned = f.warnings.map((w, i): [string, typeof w] => [w.id ?? String(i), w]), hours: Part[] = wants('strip') || wants('hours') ? [{ id: 'hours', k: 'hours', items: hoursOf(f.hours.slice(0, 24), zone, today) }] : [];
  // (with the glass look nothing's said twice: how it feels is a word under how warm it is, and the week is straight after the hours, so neither has a place of its own)
  const feels = warmth(f.now.feels, u), told = [a.glass && feels !== warmth(f.now.temp, u) && `Feels like ${feels}.`, radar?.say ?? f.say, soon && !soon.falls && soon.say, f.why].filter(Boolean).join(' '), week = a.glass && wants('days') ? made.days() : [];
  if (a.sky) return byDay(a.sky);
  /** A day at a time. The day's own come first, and what's only about today isn't under another. */
  function byDay(k: NonNullable<Asked['sky']>): { paper: Page; does: Record<string, Press> } {
    does.day = { day: true }; const isToday = k.day === today, feel = warmth(f.now.feels, u), wet = !!soon?.falls, line = [feel !== warmth(f.now.temp, u) && `Feels like ${feel}.`, radar?.say ?? (wet ? soon.say : f.say)].filter(Boolean).join(' '), p: Picked = { f, now, u, ...k, word: radar?.label ?? f.now.label, line, ...(a.away ? { where: a.place } : {}) };
    const dials = (id: string, items: Extract<Part, { k: 'dials' }>['items']): Part[] => items.length ? [{ id, k: 'dials', items }] : [], all = dialsOf(p), sky = skyPart(p), wear = all.filter((x) => x.d === 'wear');
    // (what to wear is a picture here, so it isn't a line as well; and how sure it is and the hours have places of their own)
    const mine: Partial<Record<PartId, () => Part[]>> = {
      tips: () => [...dials('wear', wear), ...made.tips().flatMap((x) => { if (x.k !== 'list' || !wear.length) return [x]; const rest = x.rows.filter((q) => q.id !== 'tip:wear'); return rest.length ? [{ ...x, rows: rest }] : []; })], strip: () => [], hours: () => [], days: () => [],
      detail: () => { const { unread } = detailOf(f, today, u); return [...dials('detail', all.filter((x) => x.d !== 'wear')), ...quietly('detail:not', unread)]; },
      usual: () => { const n = m && normalOf(m, a.more.at, zone, now); return n ? dials('usual', [rangeOf(n, u)]) : made.usual(); },
      map: () => dials('map', [{ id: 'map', d: 'map', title: 'Rain map', detail: 'Where it’s raining, now and soon', says: 'Rain map. Where it’s raining, now and soon.', spot: [Math.round(f.lat * 100) / 100, Math.round(f.lon * 100) / 100], href: spotHref(a.away ? { lat: f.lat, lon: f.lon, label: a.place } : {}, 'map') }]),
    }, days = wants('days'), theirsToo = a.places.filter((x) => a.away || !x.home);
    const order2 = [...order.main, ...order.side], under = isToday ? order2.flatMap((x) => (mine[x] ?? made[x])()) : [...(wants('tips') ? dials('wear', wear) : []), ...(wants('detail') ? dials('detail', all.filter((x) => x.d !== 'wear')) : [])];
    const lakes: Part[] = theirsToo.length ? [{ id: 'places', k: 'lakes', title: 'Your places', items: theirsToo.map((x) => ({ id: `place:${x.id}`, name: x.label, href: x.href, ...(x.now ? { temp: warmth(x.now.temp, u), word: x.now.label, ...(x.now.sky && x.lat !== undefined && x.lon !== undefined ? { scene: lakeOf({ lat: x.lat, lon: x.lon, now: { ...x.now, sky: x.now.sky } }, now) } : {}) } : {}), ...(x.mine ? { left: press(`forget:${x.id}`, 'Take it off', { forget: x.id }, { glyph: 'close' }) } : {}) })) }] : [];
    const alarm = warned.map(([id, w]): Act => ({ id: `warning:${id}`, label: `${w.title.replace(/[.\s]+$/, '')}, ${w.level}`, glyph: 'alert', kind: w.level === 'red' ? 'danger' : 'plain', ...opened(`warning:${id}`, w, {}) }));
    return { does, paper: {
      title: sky.big, says: sky.word, ...over(a.scene), up, acts: corner, parts: [
        ...acts('warned', alarm), ...a.notes.filter((x) => x.k === 'say'), { ...sky, ...(days ? {} : { days: [] }), ...(wants('hours') || wants('strip') ? {} : { hours: undefined, waiting: undefined, none: undefined }) },
        ...(isToday && wet ? chart('soon', radar ? `The forecast: ${lower(soon.say)}` : soon.say, soonChart(f.soon, u)) : []),
        ...(!f.covered ? quietly('unwarned', 'InFlite doesn’t read official warnings for this place. Its own weather service will have them.') : !f.checked ? one('unchecked', row('unchecked', uncheckedSaid(f.unread, !!f.warnings.length), { tone: 'late', glyph: 'cloud', acts: [{ id: AGAIN, label: 'Try again' }] })) : []),
        ...a.notes.filter((x) => x.k !== 'say'), ...(aged ? one('aged', row('aged', aged, { tone: 'late', glyph: 'cloud', acts: [{ id: AGAIN, label: 'Try again' }] })) : []),
        ...(a.lost ? one('where', row('where', 'You haven’t said where home is, so this is roughly where you’re connected from.', { glyph: 'pin', acts: [press('places', 'Choose a place', 'places')] })) : []),
        ...under, ...lakes, ...quietly('whose', `For ${a.place}${at}. ${isToday && f.why ? `${f.why} ` : ''}${creditSaid(f, now)}`)],
    } };
  }
  return { does, paper: {
    title: warmth(f.now.temp, u), says: radar?.label ?? f.now.label, ...over(a.scene), up,
    parts: [
      // a warning is the first thing on the page, whatever else there is, and all of it is a press away
      ...warned.map(([id, w]): Part => ({ id: `warning:${id}`, k: 'say', text: `${LEVELS[w.level].name}: ${w.title}. ${spanOf(w, zone, now)}.` })), ...a.notes.filter((x) => x.k === 'say'), ...hours,
      ...(told || !a.glass ? [{ id: 'now', k: 'say', text: told || `${radar?.label ?? f.now.label}.` } satisfies Part] : []), ...week,
      ...(soon?.falls ? chart('soon', radar ? `The forecast: ${lower(soon.say)}` : soon.say, soonChart(f.soon, u)) : []), ...(a.glass ? [] : [{ id: 'today', k: 'figures', items: [{ label: 'Feels like', value: feels }, { label: 'High', value: warmth(d.high, u) }, { label: 'Low', value: warmth(d.low, u) }] } satisfies Part]),
      ...list('warnings', warned.map(([id, w]) => row(`warned:${id}`, w.title, { detail: `${LEVELS[w.level].name}. ${spanOf(w, zone, now)}. ${LEVELS[w.level].means}`, glyph: 'alert', tone: 'late', ...opened(`warned:${id}`, w, { press: `warned:${id}` }) })), { title: 'Official warnings' }),
      ...(!f.covered ? quietly('unwarned', 'InFlite doesn’t read official warnings for this place. Its own weather service will have them.') : !f.checked ? one('unchecked', row('unchecked', uncheckedSaid(f.unread, !!f.warnings.length), { tone: 'late', glyph: 'cloud', acts: [{ id: AGAIN, label: 'Try again' }] })) : []),
      ...a.notes.filter((x) => x.k !== 'say'), ...(aged ? one('aged', row('aged', aged, { tone: 'late', glyph: 'cloud', acts: [{ id: AGAIN, label: 'Try again' }] })) : []),
      ...(a.lost ? one('where', row('where', 'You haven’t said where home is, so this is roughly where you’re connected from.', { glyph: 'pin', acts: [press('places', 'Choose a place', 'places')] })) : []),
      ...[...order.main, ...order.side].flatMap((x) => a.glass && x === 'days' ? [] : made[x]()), ...theirs, ...sheets, ...quietly('whose', `For ${a.place}${at}. ${creditSaid(f, now)}`)],
    acts: corner,
  } };
}
