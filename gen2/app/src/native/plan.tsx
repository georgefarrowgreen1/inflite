// A plan, something to do, or a session that's planned, for the app to draw. It asks for what the web's own page does (../screens/item.tsx) and does the same things with it. Anything
// else that opens there (a bill, a place, a file, something done, something sealed) is that page's own to say, and is read off it.
import { useEffect, useMemo } from 'preact/hooks';
import type { Brief } from '@inflite/contract';
import { letterOf } from '@inflite/contract/whence.ts';
import { keepable } from '@inflite/fit/route/line.ts';
import { did, items, me, online, useItem, useRoute } from '../data.ts';
import { act, putBack } from '../parts/acts.tsx';
import { AddSheet } from '../parts/add.tsx';
import { ChangeSheet, changesHere } from '../parts/change.tsx';
import { drawnOf, levelsFor, sizeOf, usedOf } from '../parts/fit/workout.ts';
import { shapeSaid } from '../parts/day-pictures.ts';
import { useRouteLine, useSessionOf } from '../parts/day-pictures.tsx';
import { mondayOf } from '../parts/days.ts';
import { useEventOut } from '../parts/event-out.tsx';
import { faceOf } from '../parts/faces.ts';
import { actionsFor, dayOf, factsOf, figuresOf, footOf, leadOf, leafOf, placeWay, votesOf, weatherSaid, webOf } from '../parts/facts.ts';
import { useSendChat } from '../parts/item.tsx';
import { hrefOf, type Entry } from '../parts/kinds.ts';
import { LinkSheet } from '../parts/link.tsx';
import { useLooked } from '../parts/looked.ts';
import { useMayMail } from '../parts/may-mail.tsx';
import { useNames } from '../parts/names.ts';
import { useNow } from '../parts/now.ts';
import { removedSaid } from '../parts/removed.ts';
import { ofTheirs, writable } from '../parts/rights.ts';
import { changedSaid, stillNews } from '../parts/said.ts';
import { wayTo } from '../parts/today.ts';
import { MoveSheet, useSpaces, useWhyNot } from '../parts/where.tsx';
import { addDays, dayName, isDay } from '../parts/words.ts';
import { closePane, go } from '../router.ts';
import { RemoveSheet } from '../screens/item.tsx';
import { older } from './bits.ts';
import { whole } from './here.ts';
import { areaOf, isShut } from './locks.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { hoursOf } from './page-bits.ts';
import type { Act, Face } from './paper.ts';
import { actId, menuId, planPaper, reminds, type MenuOne, type Plan } from './plan-paper.ts';
import { openOut } from './out.ts';
import { Not, picOf, sheet, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => {
  const { on, ...rest } = p.query, ok = whole() && !!p.id && !Object.keys(rest).length && (on === undefined || isDay(on)), { item } = useItem(ok ? p.id! : null), of = useRoute('items.get', ok ? { params: { id: p.id! } } : null), clock = useNow();
  const its = item && !item.sealed && (item.type === 'event' || item.type === 'task' || item.type === 'activity' && item.data.planned && !item.data.done) ? item : null;
  // (a bill that's locked on this iPhone: Money's own page has the way in)
  const isBill = !!p.id && !its && areaOf(p.id) === 'money' && isShut('money') && p.shows; useEffect(() => { if (isBill) go('/money', { replace: true }); }, [isBill]);
  if (!me.value || !ok || item === null || item && !its || !item && of.error && !of.waiting) return <Not say={p.say} wait={false} />; if (!its) return <Not say={p.say} wait />;
  return <One key={p.id} {...p} item={its} on={on} linked={of.data?.linked ?? []} weather={of.data?.weather ?? null} history={of.data?.history ?? []} notes={older(of, online.value, clock, 'plan:again')} again={() => of.refresh()} />;
};
type Got = NonNullable<ReturnType<typeof useRoute<'items.get'>>['data']>;
function One({ at, say, item, on, linked, weather, history, notes, again }: MakerProps & { item: Plan; on?: string; linked: Brief[]; weather: Got['weather']; history: Entry[]; notes: ReturnType<typeof older>; again: () => Promise<void> }) {
  const clock = useNow(), { now, zone, today } = clock, a = { now, zone }, own = me.value?.account ?? '', { spaces, ready } = useSpaces(), fixed = useWhyNot(item), names = useNames(), shell = useShellSaid(at), out = useEventOut(item, on), chat = useSendChat(item, { on }), mails = useMayMail();
  // (the line of the day for it, which knows what can be done about it, and that day's weather)
  const day = dayOf(item, a, on), from = day && mondayOf(day), week = useRoute('day.get', from ? { query: { from, to: addDays(from, 7) } } : null), its = week.data?.days.find((d) => d.date === day), line = its?.moments.find((m) => m.item === item.id && !m.id.includes('#'));
  const event = item.type === 'event' ? item : null, plan = item.type === 'activity' ? item : null, asks = useRoute('mail.asked', event?.data.asked ? { query: { item: event.source === 'mail' && event.ref || event.id } } : null).data?.asks ?? [], ref = fixed && item.readonly && mails ? letterOf(item) : undefined, letter = useRoute('mail.letter', ref ? { query: { ref } } : null, { fresh: 60e3 }).data?.thread;
  const session = useSessionOf(plan && !fixed && plan.data.sport !== 'strength' ? plan.id : null, day), looked = useLooked(!!session, 36e5), way = useRouteLine(plan?.data.route), steps = useMemo(() => session ? drawnOf(session.workout, usedOf(looked.data?.numbers)) : [], [session, looked.data]);
  const told = plan && line?.detail && /^(Dry|Rain|Wet|Wind|Snow)/.test(line.detail) ? line.detail : undefined, facts = factsOf(item, a, { on, linked, drawn: true }), who = facts.flatMap((f) => f.people ?? []), people = useRoute('people.list', who.length ? {} : null, { fresh: 60e3 }).data?.people ?? [];
  const faces = who.flatMap((id): { id: string; face: Face }[] => { const p = people.find((x) => x.id === id), pic = p && picOf(faceOf(p.account)); return p ? [{ id, face: { id, name: p.name, ...(pic ? { pic } : {}) } }] : []; });
  const all = fixed ? [] : actionsFor(item, line, now), said = new Set(facts.flatMap((f) => [...f.people ?? [], ...(f.ways ?? []).map((w) => w.href)])), others = linked.filter((x) => !said.has(x.id) && !said.has(hrefOf(x))), poll = event?.data.poll, open = !!poll && !poll.settled, there = plan ? webOf(plan.data.outside) : undefined, first = all.slice(0, there || reminds(item) ? 1 : 2);
  const moves = writable(spaces).length > 0, again_ = !!event?.data.repeat, remove = () => { did(removedSaid(`“${item.title}”`), items.remove(item.id)); closePane(); }, change = () => sheet((shut) => changesHere(item) ? <ChangeSheet item={item} onClose={shut} /> : <AddSheet item={item} on={on} onClose={shut} onDone={shut} />);
  const its4 = [...(out.menu.map((m) => ({ ...m }))), ...chat.entry], menu: (MenuOne & { does?: () => unknown })[] = [...(there ? [{ label: 'Open it where it was recorded', glyph: 'link', does: () => { openOut(there); } }] : []), ...all.slice(first.length).map((x) => ({ label: x.label, ...(x.href && !x.route && x.href.startsWith('/') ? { href: x.href } : { does: () => x.href && !x.route ? openOut(x.href) : act(x, item.title) }) })),
    ...(!fixed && moves ? [{ label: 'Who can see it', glyph: 'people', does: () => sheet((shut) => <MoveSheet item={item} onClose={shut} />) }] : []), ...(!fixed ? [{ label: 'Link something', glyph: 'link', does: () => sheet((shut) => <LinkSheet item={item} onClose={shut} />) }] : []), ...its4.map((m) => ({ label: m.label, ...(m.glyph ? { glyph: m.glyph } : {}), ...(m.href ? { href: m.href } : {}), does: m.onPick })),
    ...(!fixed ? [{ label: 'Remove', glyph: 'bin', danger: true, does: () => event && again_ ? sheet((shut) => <RemoveSheet item={event} on={on} onAll={() => { shut(); remove(); }} onClose={shut} />) : remove() }] : [])];
  const because = stillNews(item.because, now) ? item.because : undefined, whose = item.owner && item.owner !== own ? names.of(item.owner) : undefined, whyNot = useWhyNot(because?.by === 'rule' ? { space: item.space } : item), back = async (journal: string) => { if (await putBack(journal)) void again(); };
  const elsewhere: Act | undefined = !fixed || !item.readonly || !ofTheirs(item) ? undefined : item.source.startsWith('calendar-link') ? { id: 'elsewhere', label: 'See the calendar', href: `/settings/connections/${encodeURIComponent(item.source)}` } : item.source === 'mail' && mails ? { id: 'elsewhere', label: letter ? 'Open the letter' : 'Open Mail', href: letter ? `/mail/${encodeURIComponent(letter)}` : '/mail' } : undefined;
  const votes = event && open ? votesOf(event, a, own) : [], near = !day ? undefined : day === today ? 'Today' : dayName(day, today).split(' ')[0]!, outside = plan && !plan.data.indoor && ['ride', 'run', 'walk', 'row'].includes(plan.data.sport) && day && day >= today;
  const does: Does = {
    'plan:again': again, change, 'because:undo': () => because?.journal ? back(because.journal) : undefined, ...Object.fromEntries(first.map((x, i) => [actId(i), () => x.href && !x.route ? openOut(x.href) : act(x, item.title)])), ...Object.fromEntries(menu.flatMap((m, i) => m.does ? [[menuId(i), m.does]] : [])), ...Object.fromEntries(history.map((e) => [`undo:${e.id}`, () => back(e.id)])),
    ...Object.fromEntries(facts.flatMap((f) => (f.ways ?? []).flatMap((w, i) => w.out ? [[`way:${f.name}:${i}`, () => { openOut(f.name === 'Where' && event?.data.location && !webOf(event.data.location) ? wayTo(event.data.location) : f.name === 'Where' && event?.data.location ? placeWay(event.data.location).href : w.href); }]] : []))),
    ...Object.fromEntries(votes.map((o) => [`vote:${o.id}`, () => act({ kind: 'vote', label: o.mine ? 'I can’t' : 'I can', route: 'items.vote', params: { id: item.id }, body: { option: o.id, yes: !o.mine } }, o.when)])), ...Object.fromEntries(votes.map((o) => [`settle:${o.id}`, () => act({ kind: 'approve', label: 'Settle', route: 'items.settle', params: { id: item.id }, body: { option: o.id, version: item.version } }, item.title)])),
  };
  usePaper(say, planPaper({
    item, clock: a, leaf: leafOf(item, a, on), lead: item.type === 'task' && !item.data.due && !item.data.done ? '' : leadOf(item, a, { on, linked, told, drawn: true }), facts, people: faces, first, changes: !fixed, menu, figures: figuresOf(item, way?.item.data), ...(way ? { line: keepable(way.line, 400) } : {}),
    ...(session && steps.length ? { shape: { says: shapeSaid(session.workout.name, sizeOf(session.is, session.sport), steps, levelsFor(session.sport)), steps: steps.map((s) => ({ ...s, label: `${Math.round(s.minutes)} min` })) } } : {}), hours: outside && its?.weather ? hoursOf(its.weather.hours.filter((h) => Date.parse(h.at) + 36e5 > now), its.zone, day!).filter((h) => h.at >= 0 && h.at < 24) : [],
    ...(weather && !told ? { weather: weatherSaid(weather) } : {}), ...(open ? { votes: { all: votes, name: names.of, me: own, may: !fixed, off: !online.value } } : {}), asks, others, history, ...(because ? { because: { text: changedSaid(because, zone, now, whose), undo: !!because.undo && !!because.journal && !whyNot } } : {}),
    ...(fixed && (ready || item.readonly) ? { fixed: { says: fixed, ...(elsewhere ? { act: elsewhere } : {}) } } : {}), foot: footOf(item, spaces, own), up: !day || day === today ? { href: '/', label: 'Today' } : { href: `/day/${day}`, label: near! }, over: [...shell, ...notes],
  }), does);
  return <>{out.sheet}{chat.sheet}</>;
}
export default Page;
