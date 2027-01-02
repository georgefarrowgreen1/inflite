// A space: what's coming up in it, what's kept in it, and who's there. Someone who can only look sees all of it, and no
// button that would be refused.
import type { ComponentType } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Banner, Button, DayNote, Empty, FileButton, Label, Line, Person, Rows, Select, Sheet, Stack, Text, Title, type MenuItem } from '@inflite/ui';
import { me, online, useRoute } from '../data.ts';
import { Me } from '../parts/me.tsx';
import { AddButton, AddSheet } from '../parts/add.tsx';
import { Glance, Timeline, Moments, useDays, type Glancing } from '../parts/days.tsx';
import { ahead, isToDo, nextOf, over } from '../parts/days.ts';
import { faceOf } from '../parts/faces.ts';
import { ItemRows } from '../parts/item.tsx';
import { hrefOf, type Space as Shared } from '../parts/kinds.ts';
import { Members, ROLE } from '../parts/members.tsx';
import { useNow } from '../parts/now.ts';
import { Uploads, useUploads } from '../parts/pick.tsx';
import { whoIsIn } from '../parts/rights.ts';
import Report from '../parts/report.tsx';
import { Gone, More, NeedsConnection, Ready } from '../parts/state.tsx';
import { dayName, isDay } from '../parts/words.ts';
import { load } from '../load.ts';
import { again, go, opensBeside, useBeside, useTitle, type ScreenProps } from '../router.ts';

type Show = 'all' | 'calendar' | 'library' | 'people'; type Kind = 'all' | 'note' | 'list' | 'file' | 'trip' | 'route';
const SHOW: Record<Show, string> = { all: 'Everything', calendar: 'Calendar', library: 'Library', people: 'People' }, KINDS: { value: Kind; label: string }[] = [{ value: 'all', label: 'Everything' }, { value: 'note', label: 'Notes' }, { value: 'list', label: 'Lists' }, { value: 'file', label: 'Files' }, { value: 'trip', label: 'Trips' }, { value: 'route', label: 'Routes' }];

export default function OneSpace({ params, query }: ScreenProps) {
  const id = params.id!, all = useRoute('spaces.list', {}), s = all.data?.spaces.find((x) => x.id === id); useTitle(s?.name);
  return <>{!s && <Title title="Space" end=<Me /> />}<Ready of={all} what="This space">{({ spaces }) => !s || s.kind === 'private' ? <Gone what="This space" href="/library" back="Go to Library" /> : <One key={s.id} of={s} all={spaces} query={query} />}</Ready></>;
}
function One({ of: s, all, query }: { of: Shared; all: Shared[]; query: Record<string, string> }) {
  const who = me.value!, { today } = useNow(), show = (Object.keys(SHOW) as Show[]).find((x) => x === query.show) ?? 'all', may = s.role !== 'view', day = isDay(query.day ?? '') ? query.day! : today, [reading, setReading] = useState<string | null>(null), [glance, look] = useState<Glancing | null>(null), [adding, add] = useState(false), to = (x: Show) => `/space/${s.id}${x === 'all' ? '' : `?show=${x}`}`, dayHref = (d: string) => `${to('calendar')}${d === today ? '' : `&day=${d}`}`;
  const next = useNext(s.id, day); useBeside(next.href, next.still, 'clock');
  const sections: MenuItem[] = (Object.keys(SHOW) as Show[]).map((x) => ({ label: SHOW[x], href: to(x), on: x === show })), title = (detail: string) => <Title title={s.name} detail={detail} sections={sections} slim={show === 'calendar' && reading ? dayName(reading, today) : undefined} end={<>{may && <AddButton onOpen={() => add(true)} />}<Me /></>} />;
  const looks = !may && <Banner>{`You can look at what’s in ${s.name}, but not change it.`}</Banner>;
  const sheet = adding && <AddSheet over={{ space: s.id, day }} onClose={() => add(false)} />;
  if (show === 'calendar') return <><Timeline key={`${day} ${again.value}`} focus={day} space={s.id} within={s.name} onReading={setReading} head={<>{title(`Calendar from ${/^[TY]o|^Ye/.test(dayName(day, today)) ? dayName(day, today).toLowerCase() : dayName(day, today)}`)}<Stack gap={3}><Line><Button onClick={() => look('week')}>Week</Button><Button onClick={() => look('month')}>Month</Button>{day !== today && <Button href={dayHref(today)}>Today</Button>}</Line>{looks}</Stack></>}
    none={() => <Empty title={day === today ? 'Nothing here today' : 'Nothing here that day'}>{may ? 'What anyone adds to this space shows here, and in everyone’s day.' : 'What’s added to this space shows here, and in your day.'}</Empty>} />{glance && <Glance by={glance} day={day} space={s.id} hrefOf={dayHref} onClose={() => look(null)} />}{sheet}</>;
  return <>{title(show === 'all' ? whoIsIn(s, who.account) : SHOW[show])}<Stack>{show !== 'people' && looks}
    {show === 'all' && <Soon of={s} href={to('calendar')} may={may} />}{(show === 'all' || show === 'library') && <Kept key={show} of={s} may={may} href={show === 'all' ? to('library') : undefined} />}{(show === 'all' || show === 'people') && <Members of={s} all={all} onLeft={() => go('/library', { replace: true })} />}{show === 'all' && <Outings of={s} />}{show === 'people' && <Tell of={s} />}</Stack>{sheet}</>;
}
/** What people here have shared of their rides and runs. Most households never have one, so it's its own part and says nothing until it's needed, or if Fitness can't be asked. */
function Outings({ of: s }: { of: Shared }) {
  const r = useRoute('share.list', { query: { space: s.id, limit: 3 } }), some = !!r.data?.outings.length, wanted = some || !!r.data && s.kind === 'group', [Part, got] = useState<ComponentType<{ space: string; name: string; some: boolean }> | null>(null);
  useEffect(() => { let on = true; if (wanted) void load.later(() => import('../parts/fit/together.tsx')).then((m) => { if (on) got(() => m.InSpace); }, () => {}); return () => { on = false; }; }, [wanted]);
  return Part && wanted ? <Part space={s.id} name={s.name} some={some} /> : null;
}
/** A quiet way to say that someone here isn't behaving. Its own button, so that nobody's name has it beside it. */
function Tell({ of: s }: { of: Shared }) {
  const others = s.members.filter((m) => m.account !== me.value?.account), [open, set] = useState(false), only = others.length === 1 ? others[0]! : null; if (!others.length) return null;
  return <><Line><Button kind="plain" onClick={() => set(true)}>{only ? `Report ${only.name}` : 'Report someone here'}</Button></Line>{open && <Telling of={s} onClose={() => set(false)} />}</>;
}
/** Who it's about, where there's more than one, and then what's wrong. */
export function Telling({ of: s, onClose: shut }: { of: Shared; onClose: () => void }) {
  const others = s.members.filter((m) => m.account !== me.value?.account), [one, pick] = useState<Shared['members'][number] | null>(null), who = one ?? (others.length === 1 ? others[0]! : null);
  return (who ? <Report of={{ kind: 'person', account: who.account, name: who.name, space: s.id }} onClose={shut} /> : <Sheet title="Who is it about?" onClose={shut}><Rows>{others.map((m) => <Person key={m.account} id={m.account} name={m.name} src={faceOf(m.account)} detail={ROLE[m.role]} onOpen={() => pick(m)} />)}</Rows></Sheet>);
}
/** What's on in it now or next, shown beside it on a wide screen. With nothing coming up, it's what was kept in it last. */
function useNext(space: string, day: string): { href: string | null | undefined; /** whether something's still among what it was chosen from */ still: (href: string) => boolean } {
  const { today, now } = useNow(), [week, after] = ahead(day, 0), a = useDays(week!, space), b = useDays(after!, space), days = [...a.data?.days ?? [], ...b.data?.days ?? []], next = nextOf(days, day, today, now, (m) => opensBeside(hrefOf(m))), none = !next && !a.waiting && !b.waiting;
  // (once it's been asked for it's followed: what was chosen from it may be being read when something's added to the calendar)
  const asked = useRef(false); asked.current ||= none; const kept = useRoute('library.get', asked.current ? { query: { space, kind: 'all' } } : null), last = kept.data?.items.find((x) => opensBeside(hrefOf(x))); return { href: next ? hrefOf(next) : !none || kept.waiting ? undefined : last ? hrefOf(last) : null, still: (was) => days.some((d) => d.moments.some((m) => hrefOf(m) === was)) || !!kept.data?.items.some((x) => hrefOf(x) === was) };
}
/** The next few things in its calendar: this week's and next week's. */
function Soon({ of: s, href, may }: { of: Shared; href: string; may: boolean }) {
  const { today, now } = useNow(), [week, next] = ahead(today, 0), a = useDays(week!, s.id), b = useDays(next!, s.id);
  return <div><Label end={<Button kind="plain" href={href}>Open the calendar</Button>}>Coming up</Label><Ready of={a} what="Its calendar">{(d) => {
    let left = 5; const days = [...d.days, ...b.data?.days ?? []].filter((x) => x.date >= today).flatMap((x) => { const moments = x.moments.filter((m) => !over(m, now)).slice(0, left); left -= moments.length; return moments.length ? [{ ...x, moments }] : []; }), soon = nextOf(days, today, today, now, (m) => !isToDo(m))?.id;
    return days.length ? <>{days.map((x) => <div key={x.date}><DayNote>{dayName(x.date, today)}</DayNote><Moments of={x} plain within={s.name} next={soon} /></div>)}</> : <Text tone="mut">{may ? 'Nothing in the next two weeks. Add something with the button at the top, and everyone here will see it.' : 'Nothing in the next two weeks.'}</Text>; }}</Ready></div>;
}
/** Its notes, lists, trips and files. A few to begin with; all of them, by kind, in its own section. */
function Kept({ of: s, may, href }: { of: Shared; may: boolean; href?: string }) {
  const [kind, set] = useState<Kind>('all'), [pages, more] = useState<string[]>([]), up = useUploads({ space: s.id });
  return <div>{href && <Label end={<Button kind="plain" href={href}>See all of it</Button>}>Library</Label>}<Stack gap={3}>{!href && <Select label="Show" hideLabel value={kind} onChange={(k) => { set(k); more([]); }} options={KINDS} />}
    {may && !href && me.value?.role !== 'guest' && <><Line><FileButton multiple disabled={!online.value} onPick={up.put}>Add a file</FileButton></Line><Uploads all={up.all} /><NeedsConnection>Adding a file needs a connection.</NeedsConnection></>}
    {[undefined, ...pages].map((cursor, i, all) => <Page key={`${kind} ${cursor}`} space={s.id} kind={kind} cursor={cursor} few={href ? 5 : undefined} may={may} onMore={i === all.length - 1 && !href ? (c) => more([...pages, c]) : undefined} />)}</Stack></div>;
}
function Page({ space, kind, cursor, few, may, onMore }: { space: string; kind: Kind; cursor?: string; few?: number; may: boolean; onMore?: (cursor: string) => void }) {
  const r = useRoute('library.get', { query: { space, kind, ...(cursor ? { cursor } : {}) } });
  return <Ready of={r} what="Its library" empty={(d) => !cursor && !d.items.length} none={<Text tone="mut">{kind !== 'all' ? 'There are none of those here yet.' : may ? 'Nothing’s kept here yet. A note, a list, a trip or a file you put here is shared with everyone in it.' : 'Nothing’s kept here yet.'}</Text>}>{(d) => <><ItemRows all={few ? d.items.slice(0, few) : d.items} />{onMore && <More next={d.next} onMore={() => onMore(d.next!)} />}</>}</Ready>;
}
