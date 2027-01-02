// A trip, for the app to draw. It asks for what the web's own page does (../screens/trip.tsx) and does the same things with it; what's added, changed or shared is in that page's
// own sheets. The map of it, and one that's only here to be looked at from somewhere else, are left to that page.
import { useState } from 'preact/hooks';
import type { Item } from '@inflite/contract';
import { did, failed, items, load, me, online, useItem, useRoute } from '../data.ts';
import { act, putBack } from '../parts/acts.tsx';
import { faceOf } from '../parts/faces.ts';
import { footOf, leadOf, plainOf } from '../parts/facts.ts';
import { useSendChat } from '../parts/item.tsx';
import { detailOf, type Entry } from '../parts/kinds.ts';
import { useNames } from '../parts/names.ts';
import { useNow } from '../parts/now.ts';
import { removedSaid } from '../parts/removed.ts';
import { writable } from '../parts/rights.ts';
import { changedSaid, stillNews } from '../parts/said.ts';
import { costOf, tripDays, type Trip } from '../parts/trip.ts';
import { useSpaces, useWhyNot } from '../parts/where.tsx';
import { addDays } from '../parts/words.ts';
import { closePane } from '../router.ts';
import { Over, goesWith, startPacking, useStretches, type Open } from '../screens/trip.tsx';
import { say as pass } from '@inflite/ui';
import { older } from './bits.ts';
import { asksMore, deep14, whole } from './here.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import type { Face } from './paper.ts';
import type { MenuOne } from './plan-paper.ts';
import { bookedId, momentAct, tripPaper } from './trip-paper.ts';
import { openOut } from './out.ts';
import { Till } from './till.tsx';
import { Not, picOf, sheet, tried, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => {
  const ok = whole() && !!p.id && (deep14() || !asksMore(p.query, ['on'])), { item } = useItem(ok ? p.id! : null), of = useRoute('items.get', ok ? { params: { id: p.id! } } : null), clock = useNow();
  if (!me.value || !ok || item === null || item && (item.type !== 'trip' || item.sealed || item.readonly) || !item && of.error && !of.waiting) return <Not say={p.say} wait={false} />; if (!item || item.type !== 'trip') return <Not say={p.say} wait />;
  return <One key={p.id} {...p} trip={item} history={of.data?.history ?? []} notes={older(of, online.value, clock, 'trip:again')} again={() => of.refresh()} />;
};
/** One of the web's own sheets for it, and whatever that one opens after it. */
function Sheets({ trip, first, linked, shut }: { trip: Trip; first: Open; linked: Item[]; shut: () => void }) { const [open, set] = useState<Open>(first); return <Over trip={trip} linked={linked} open={open} set={(o) => { set(o); if (!o) shut(); }} />; }
function One({ at, say, trip, history, notes, again }: MakerProps & { trip: Trip; history: Entry[]; notes: ReturnType<typeof older>; again: () => Promise<void> }) {
  const { now, zone, today } = useNow(), a = { now, zone }, own = me.value?.account ?? '', { spaces, ready } = useSpaces(), fixed = useWhyNot(trip), names = useNames(), shell = useShellSaid(at), chat = useSendChat(trip), days = tripDays(trip, zone);
  const all = useRoute('items.list', { query: { link: trip.id, limit: 100 } }).data?.items ?? [], linked = all.filter((x) => x.id !== trip.data.packing), goes = new Set([...linked.map((x) => x.id), ...trip.links]), plans = useRoute('day.get', days.length ? { query: { from: days[0]!, to: addDays(days.at(-1)!, 1) } } : null).data, { groups, costs, placed } = goesWith(linked);
  const runs = useStretches({ trip, days, views: plans?.days, goes, place: placed.find((p) => p.type === 'place')?.id }), who = linked.filter((x) => x.type === 'person'), people = useRoute('people.list', who.length ? {} : null, { fresh: 60e3 }).data?.people, face = (i: Item): Face => { const pic = picOf(faceOf(people?.find((x) => x.id === i.id)?.account)); return { id: i.id, name: i.title, ...(pic ? { pic } : {}) }; };
  const id = trip.data.packing ?? null, { item: pack } = useItem(id), locked = !!useWhyNot(pack), because = stillNews(trip.because, now) ? trip.because : undefined, whyNot = useWhyNot(because?.by === 'rule' ? { space: trip.space } : trip), back = async (journal: string) => { if (await putBack(journal)) void again(); };
  const open = (first: Open) => sheet((shut) => <Sheets trip={trip} first={first} linked={all} shut={shut} />), checks = pack?.type === 'document' ? pack.data.checks ?? [] : [], routes = linked.filter((x) => x.type === 'document' && !x.sealed && x.data.kind === 'route' && x.data.line).length;
  const menu: (MenuOne & { does?: () => unknown })[] = [...(fixed ? [] : [{ label: 'Change', glyph: 'edit', does: () => open('change') }, ...(writable(spaces).length ? [{ label: 'Who can see it', glyph: 'people', does: () => open('share') }] : [])]), ...chat.entry.map((m) => ({ label: m.label, ...(m.glyph ? { glyph: m.glyph } : {}), does: m.onPick })), ...(fixed ? [] : [{ label: 'Remove', glyph: 'bin', danger: true, does: () => { did(removedSaid(`“${trip.title}”`), items.remove(trip.id)); closePane(); } }])];
  const does: Does = { 'trip:again': again, map: () => tried(() => load(() => import('./trip-map.tsx'))).then((x) => { if (x.ok) { const Of = x.got.default; sheet((shut) => <Till shut={shut}><Of trip={trip} linked={linked} onClose={shut} /></Till>); } }), add: () => open('add'), pack: () => startPacking(trip), 'because:undo': () => because?.journal ? back(because.journal) : undefined, ...Object.fromEntries(menu.flatMap((m, i) => m.does ? [[`menu:${i}`, m.does]] : [])), ...Object.fromEntries(history.map((e) => [`undo:${e.id}`, () => back(e.id)])) };
  for (const s of runs.flatMap((r) => r.stops)) { if (s.part) { const { part } = s; does[bookedId(s)] = () => open({ part }); } const m = s.moment; m?.actions.forEach((x, i) => { does[momentAct(m, i)] = () => x.href && !x.route ? openOut(x.href) : act(x, m.title); }); }
  for (const c of checks) does[`pack:${c.id}`] = (v) => { try { items.change(id!, { data: { checks: checks.map((x) => x.id === c.id ? { ...x, done: v !== 'off' } : x) } }); } catch (e) { pass(failed(e).message); } };
  usePaper(say, tripPaper({
    at, opens: true, trip, clock: a, today, lead: [leadOf(trip, a), trip.data.place && !trip.title.includes(trip.data.place) && trip.data.place].filter(Boolean).join(', '), people: who.map(face), detail: (i) => detailOf(i, zone, now), face, days: runs, notes: plainOf(trip.data.notes), missing: plans?.missing, groups, costs, cost: costOf(costs), map: { places: placed.filter((x) => x.type === 'place' && !x.sealed).length, routes },
    packing: !id || pack === null ? 'none' : pack?.type === 'document' ? { id: pack.id, sealed: !!pack.sealed, title: pack.title || 'Sealed list', checks, locked } : null, changes: !fixed, ...(fixed && ready ? { fixed } : {}), ...(because ? { because: { text: changedSaid(because, zone, now, trip.owner && trip.owner !== own ? names.of(trip.owner) : undefined), undo: !!because.undo && !!because.journal && !whyNot } } : {}), menu, history, foot: footOf(trip, spaces, own), over: [...shell, ...notes],
  }), does);
  return <>{chat.sheet}</>;
}
export default Page;
