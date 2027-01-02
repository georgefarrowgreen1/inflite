// The weather, for the app to draw. It asks for what the web's own page does (../screens/weather/whole.tsx). The newest app has any of their places and any day of it here (./sky-paper.ts); an older one
// has home's, and the rest is the web's. The rain map always is.
import { useRef, useState } from 'preact/hooks';
import { me, online, useRoute } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { seen } from '../parts/rain-map.ts';
import { glyphOf, hrefOf } from '../parts/kinds.ts';
import { asOf, near, really, reaches, spotFrom, toKm, whileOn, type What } from '../parts/sky.ts';
import { here } from '../parts/weather/device.ts';
import { dayAt } from '../parts/words.ts';
import { ArrangeSheet } from '../screens/weather/arrange.tsx';
import { WhoseSheet } from '../screens/weather/credits.tsx';
import { NoticesSheet } from '../screens/weather/notices.tsx';
import { NameIt, PlacesSheet, asking, forget, isUnnamed, keeping, toKept, useKept, useSpot } from '../screens/weather/places.tsx';
import { PanelsSheet } from '../screens/weather/solar.tsx';
import { LookFor, putIn, useChosen, useMore, wantsNone } from '../screens/weather/times.tsx';
import { CommuteSheet } from '../screens/weather/tips.tsx';
import { UnitsSheet, units } from '../screens/weather/units.tsx';
import { older } from './bits.ts';
import { deep14, glassy, skied, whole } from './here.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { ofForecast, onwards, sceneOf } from './scene.ts';
import { dayOf } from './sky-paper.ts';
import { forSpot, viewOf, weatherPaper, type Press } from './weather-paper.ts';
import { Warned } from './warned.tsx';
import { OneWarning } from '../screens/weather/warnings.tsx';
import { Till } from './till.tsx';
import { sheet, useOnItsWay, usePaper, useShellSaid } from './wires.tsx';

const Weather: Maker = (p) => p.query.warning !== undefined && deep14() ? <Warned {...p} /> : <Here {...p} />;
export default Weather;
function Here({ at, query, say }: MakerProps) {
  const days = skied(), deep = deep14(), mine = !!me.value && (whole() || Object.keys(query).every((q) => days && ['place', 'lat', 'lon', 'label', 'day'].includes(q))), u = units.value, clock = useNow(), { now, zone } = clock, kept = useKept(), what4 = useSpot(deep && query.item ? { item: query.item } : {}, kept.all), for4 = deep && query.item ? what4 : null, away = for4 ? for4.spot : days ? spotFrom(query) : null, r = useRoute('weather.get', mine ? asking(away, u) : null, { every: 10 * 60e3, hold: true }), more = useMore(r.data), chosen = useChosen(), shell = useShellSaid(at), onWay = useOnItsWay('weather'), [what, look] = useState<What>('temp'), [far, showFar] = useState(false), [every, showAll] = useState(false), [picked, pick] = useState<string | null>(query.day ?? null);
  // (somewhere else is looked at from today again)
  const spot = `${query.place ?? ''},${query.lat ?? ''},${query.lon ?? ''},${query.day ?? ''}`, was = useRef(spot); if (was.current !== spot) { was.current = spot; pick(query.day ?? null); }
  const f = r.data && asOf(r.data, now), mineIs = chosen.data?.choices, page = mineIs?.page ?? here.value.page, commute = mineIs?.commute ?? here.value.commute, record = useRoute('weather.record', f ? { query: toKm({ lat: f.lat, lon: f.lon }) } : null, { fresh: 36e5 }).data?.record, home = f && kept.all.find((p) => near(p, f) && (!!away || !!p.home)), saved = f && kept.all.find((p) => p.id && near(p, f)), homeIs = f && kept.all.some((p) => p.home && near(p, f)), ours = !!f && forSpot(f, away, kept.all), place = home?.label ?? f?.place ?? '', idOf = (p: (typeof kept.all)[number]) => p.id ?? `${p.lat},${p.lon}`;
  // (a day that's pressed, or an hour of tomorrow's, is what the lake shows)
  const still = f && sceneOf(ofForecast(f, now), viewOf(f.ground), now), day = f && days ? dayOf(f, picked, now) : null, theirs = useRoute('weather.get', mine && day ? asking(away, u, day) : null, { every: 30 * 60e3 }), its = theirs.data?.hours[0] && f && dayAt(f.zone, theirs.data.hours[0].at) === day ? theirs.data.hours : undefined;
  const scene = still && whole() ? { ...still, hours: onwards(f, now, its) } : still;
  const got = f && weatherPaper({
    opens: whole(), f, now, u, seen: seen.value, what, far, every, page, commute, more: { data: more.data, at: more.at, error: !!more.error && !more.waiting }, chosen: chosen.data, none: wantsNone(chosen.data, more.data), record, place, zone: me.value?.zone ?? zone, online: online.value, stale: !!r.stale || !!r.error, glass: glassy(), ...(day ? { sky: { day, waiting: !its && !reaches(f, day) && theirs.waiting, ...(its ? { its } : {}), ...(theirs.error ? { none: online.value ? 'The hours of this day couldn’t be read just now.' : 'The hours of this day aren’t on this phone yet.' } : {}) } } : {}), ...(away && !home?.home ? { away: true } : {}),
    places: kept.all.filter((p) => !days || !away || !near(p, f)).map((p) => ({ id: idOf(p), label: p.label, lat: p.lat, lon: p.lon, home: p.home, href: p.home ? '/weather' : toKept(p), now: p.now, mine: !!p.id && !!p.mine })), lost: kept.known && !kept.all.some((p) => p.home), notes: [...shell, ...older(r, online.value, clock), ...(for4?.item && f ? [{ id: 'for', k: 'list' as const, rows: [{ id: 'for', title: for4.item.title, glyph: glyphOf(for4.item), detail: whileOn(for4.item, f, u, dayAt(f.zone, now)) || for4.note, href: hrefOf(for4.item) }] }] : []), ...(for4?.note && f ? [{ id: 'nowhere', k: 'say' as const, text: for4.note, quiet: true as const }] : [])], ...(deep ? { deep: true as const, spot: away ?? null, its: { ...(ours && saved?.mine ? { saved: saved.label } : {}), save: ours && !saved && !homeIs, home: ours && !homeIs && online.value } } : {}), ...(scene ? { scene } : {}),
  });
  const pressed = useRef({ what: '', at: 0 });
  const named = (home: boolean) => { const { keep, settle } = keeping(f || undefined), does = (name: string, home: boolean) => { if (home) void settle(name); else if (!kept.all.some((p) => p.id && near(p, f!))) keep(name); }; if (!isUnnamed(query.label)) return does(f!.place, home); return sheet((shut) => <NameIt home={home} first={online.value && kept.known && !kept.all.some((p) => p.home)} onClose={shut} onSave={(name, home) => { shut(); does(name, home); }} />); };
  // (an address for one warning, as a notice has, is a page of its own from 14, ./warned.tsx. Before that it's opened over this by the web's page, which is under it: it looks again before it says that one's over, ../screens/weather/warnings.tsx)
  const run = (p: Press) => (value?: string) => {
    // (two presses at once are one: what the corner offers only changes once it's drawn again)
    if (p === 'save' || p === 'home' || p === 'off') { const was = pressed.current, twice = was.what === p && Date.now() - was.at < 800; pressed.current = { what: p, at: Date.now() }; return twice || !f || !ours ? undefined : p === 'off' ? saved && forget(saved) : named(p === 'home'); }
    if (p === 'more') return more.refresh(); if (p === 'far') return showFar(!far); if (p === 'every') return showAll(!every); if (typeof p === 'object') { if ('warn' in p) { const { warn } = p; return sheet((shut) => <Till shut={shut}><OneWarning w={warn} f={f!} spot={away ?? null} now={now} onClose={shut} /></Till>); } if ('keep' in p) return putIn(p.keep, f!, place, now); if ('forget' in p) { const x = kept.all.find((k) => idOf(k) === p.forget); return x && forget(x); } if ('day' in p) return pick(value ?? null); return look(value === 'rain' || value === 'wind' ? value : 'temp'); }
    return sheet((shut) => p === 'places' ? <PlacesSheet all={kept.all} here={f ?? undefined} onClose={shut} /> : p === 'look' ? <LookFor of={chosen} onClose={shut} /> : p === 'panels' ? <PanelsSheet of={chosen} here={f ? { ...really(f), label: place } : undefined} places={kept.all} onClose={shut} /> : p === 'notices' ? <NoticesSheet onClose={shut} /> : p === 'commute' ? <CommuteSheet of={commute} read={chosen} onClose={shut} /> : p === 'page' ? <ArrangeSheet page={page} read={chosen} onClose={shut} /> : p === 'units' ? <UnitsSheet onClose={shut} /> : <WhoseSheet f={f!} now={now} onClose={shut} />);
  };
  // (with nowhere to have the weather for, somewhere is found first)
  const none = !f && r.error && !r.waiting ? r.error.code === 'cannot' ? { title: onWay?.title ?? 'Where do you want the weather for?', says: onWay?.says ?? 'Find somewhere, or use where you are.', look: 'plain' as const, up: { href: '/', label: 'Today' }, parts: [{ id: 'find', k: 'acts' as const, acts: [{ id: 'places', label: 'Find a place', kind: 'go' as const }] }] } : lost('The weather', r.error, online.value, { up: { href: '/', label: 'Today' } }) : undefined;
  const does: Does = { places: run('places'), ...Object.fromEntries(Object.entries(got?.does ?? {}).map(([id, p]) => [id, run(p)])), [AGAIN]: () => r.refresh() }; usePaper(say, !mine ? null : for4?.gone ? { title: 'What this was for isn’t here', says: 'It may have been removed, or it isn’t shared with you any more.', look: 'plain', up: { href: '/weather', label: 'Weather' }, parts: [{ id: 'home', k: 'acts', acts: [{ id: 'athome', label: 'See the weather at home', kind: 'go', href: '/weather' }] }] } : got?.paper ?? none, does); return null;
}
