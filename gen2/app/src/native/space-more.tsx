// A space's calendar, all that's kept there, and who's in it, for an app with the rebuilt pages to draw (../screens/space.tsx has the web's own, by the same `show`). What's done with any of it is done by the web's own sheets. What's on each is in ./deep-space.ts.
import { useEffect } from 'preact/hooks';
import { me, online, useRoute } from '../data.ts';
import { mondayOf, tickOf } from '../parts/days.ts';
import { Glance, useDays, useTicks } from '../parts/days.tsx';
import { faceOf } from '../parts/faces.ts';
import type { Space } from '../parts/kinds.ts';
import { MemberSheet, ROLE, type Opens } from '../parts/members.tsx';
import { useNames } from '../parts/names.ts';
import { useNow } from '../parts/now.ts';
import { addDays, isDay } from '../parts/words.ts';
import { go } from '../router.ts';
import { NONE, SECTIONS } from '../screens/library.tsx';
import { Telling } from '../screens/space.tsx';
import { addDoes } from './add-menu.tsx';
import { AddSheet } from '../parts/add.tsx';
import { older } from './bits.ts';
import { spaceCalendar, spacePeople } from './deep-space.ts';
import { KeptList, useWith } from './library-list.tsx';
import type { Does, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import type { Part } from './paper.ts';
import { tickId } from './space-paper.ts';
import { picOf, sheet, usePages, usePaper, useShellSaid } from './wires.tsx';

type Of = MakerProps & { space: Space; spaces: Space[]; notes: Part[] };
/** As far ahead as is ever looked, four weeks at a time. */
const FAR = 372;
export const SHOWN = ['calendar', 'library', 'people'];
export const SpaceMore = (p: Of) => p.query.show === 'library' ? <Kept {...p} /> : p.query.show === 'people' ? <Who {...p} /> : <Calendar key={p.query.day} {...p} />;

function Kept({ at, say, query, space: s, notes }: Of) {
  const [kind, name] = SECTIONS.find(([k]) => k === query.kind) ?? SECTIONS[0]!, whose = useWith(s.id), may = s.role !== 'view', to = (k: string) => go(`${at}?show=library${k === 'all' ? '' : `&kind=${k}`}`, { replace: true });
  return <KeptList at={at} say={say} query={{ kind, space: s.id }} title={`In ${s.name}`} up={{ href: at, label: s.name }} whose={{ faces: whose.faces, with: `shared in ${s.name}` }} what="Its library" bin={kind === 'all' ? '/bin' : `/bin?kind=${kind}`} notes={notes} into={may ? s.id : false}
    kinds={{ on: kind, items: SECTIONS.map(([id, label]) => ({ id, label: id === 'all' ? 'All' : label })) }} none={kind === 'all' ? { title: 'Nothing’s kept here yet', ...(may ? { text: 'A note, a list, a trip or a file you put here is shared with everyone in it.' } : {}) } : { title: NONE[kind][0], text: 'Nothing of this kind is kept here.', acts: [{ id: 'every', label: `Show all of ${name === 'Everything' ? 'it' : 'what’s here'}` }] }} does={{ kind: (v) => { if (v && v !== kind) to(v); }, every: () => to('all') }} />;
}
function Calendar({ at, say, query, space: s, notes }: Of) {
  const clock = useNow(), { now, zone, today } = clock, shell = useShellSaid(at), day = isDay(query.day ?? '') ? query.day! : today, from = mondayOf(day), then = addDays(from, 14), first = useDays({ from, to: then }, s.id), { isOn, does: ticks } = useTicks(), may = s.role !== 'view', hrefTo = (d: string) => `${at}?show=calendar${d === today ? '' : `&day=${d}`}`;
  const rest = usePages(first.data && then, (d: NonNullable<typeof first.data> & { to?: string }) => { const last = d.days.at(-1)?.date; return last && last < addDays(from, FAR) ? addDays(last, 1) : null; }, (c) => useDays({ from: c, to: addDays(c, 28) }, s.id), `${s.id} ${from}`), days = [...first.data?.days ?? [], ...rest.pages.flatMap((p) => p.days)], until = days.at(-1)?.date ?? then;
  const add = () => sheet((shut) => <AddSheet over={{ space: s.id, day }} onClose={shut} />), glance = (by: 'week' | 'month') => () => sheet((shut) => <Glance by={by} day={day} space={s.id} hrefOf={hrefTo} onClose={shut} />), does: Does = { ...addDoes({ space: s.id, over: { day } }), add, more: rest.on, week: glance('week'), month: glance('month'), before: () => go(hrefTo(addDays(from, -7)), { replace: true }), today: () => go(hrefTo(today), { replace: true }), [AGAIN]: () => first.refresh() };
  for (const d of days) for (const m of d.moments) { const t = tickOf(m); if (t && may) does[tickId(m)] = () => ticks(m, t); }
  // (a page that came with nothing in it is no reason to press again: the next is asked for until there's something, or it's far enough)
  const empty = !!first.data && rest.more && !rest.busy && !rest.error && rest.pages.length > 0 && !rest.pages.at(-1)!.days.some((d) => d.moments.length) && days.some((d) => d.date >= day && d.moments.length); useEffect(() => { if (empty) rest.on(); }, [empty, rest.pages.length]);
  const away = [...first.data?.missing ?? [], ...rest.pages.flatMap((p) => p.missing ?? [])].filter((m, i, all) => all.findIndex((x) => x.source === m.source) === i);
  usePaper(say, first.data ? spaceCalendar({ space: s, day, today, now, zone, days, until, away, isOn, next: rest.more, stuck: rest.error, notes: [...shell, ...notes, ...older(first, online.value, clock)] }) : first.error && !first.waiting ? lost('Its calendar', first.error, online.value, { up: { href: at, label: s.name } }) : undefined, does);
  return <>{rest.draws}</>;
}
function Who({ at, say, space: s, spaces, notes }: Of) {
  const shell = useShellSaid(at), names = useNames(), own = me.value?.account, people = useRoute('people.list', {}, { fresh: 60e3 }).data?.people ?? [], runs = s.role === 'owner', open = (what: Opens) => () => sheet((shut) => <MemberSheet of={s} all={spaces} open={what} onLeft={() => go('/library', { replace: true })} onClose={shut} />), does: Does = { ask: open('ask'), name: open('name'), leave: open('leave'), close: open('close'), tell: () => sheet((shut) => <Telling of={s} onClose={shut} />) };
  const who = s.members.map((m) => { const mine = m.account === own, known = people.find((p) => p.account === m.account), pic = picOf(faceOf(m.account)), name = mine ? `${m.name} (you)` : names.full(m.account); if (runs && !mine) does[`who:${m.account}`] = open(m); return { face: { id: m.account, name: mine ? m.name : name, ...(pic ? { pic } : {}) }, name, says: ROLE[m.role], ...(mine ? {} : runs ? { open: true } : known ? { href: `/people/${known.id}` } : {}) }; });
  usePaper(say, spacePeople({ space: s, who, online: online.value, guest: me.value?.role === 'guest', notes: [...shell, ...notes] }), does); return null;
}
