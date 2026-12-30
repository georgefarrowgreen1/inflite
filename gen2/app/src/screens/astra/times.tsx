// Times in Astra, at /astra/times: your best on each course and who may see it, the best of those you ride with, and what the career has won.
// A time that's only on this device yet is here too, so one that's just been ridden is, with no connection.
import { useState } from 'preact/hooks';
import type { AnswerOf } from '@inflite/contract'; import { journeyStages } from '@inflite/astra/rules/book.js';
import { Avatar, Button, Card, Choice, Empty, Figure, Figures, Grid, Label, Line, RouteLine, Row, Rows, Select, Stack, Switch, Text, Tile, Title, placed } from '@inflite/ui';
import { call, me, online, refresh, useRoute } from '../../data.ts'; import { go, type ScreenProps } from '../../router.ts';
import { Trouble, useLatest } from '../../parts/doing.tsx'; import { useNow } from '../../parts/now.ts'; import { NeedsConnection, Ready } from '../../parts/state.tsx'; import { LOCALE, cap, count, dayAt, dayShort } from '../../parts/words.ts';
import { COURSES, courseOf } from './courses.ts'; import { against, clock, nameOf } from './times-say.ts'; import { useHere } from './here.ts';

export type Sent = AnswerOf<'astra.home'>['times'][number]; export type Book = NonNullable<ReturnType<typeof useHere>>['book'];
/** No `scope`: InFlite hasn't got it, so nobody else can see it, nor can it be ridden against. One that came from the older Astra may not say when. */
export type Mine = Pick<Sent, 'course' | 'seconds'> & Partial<Sent>;
/** Their best on each, whichever of the two has it. (InFlite keeps tenths of a second.) */
export function bestOf(sent: Sent[], book: Book | undefined): Mine[] {
  const all = new Map<string, Mine>(sent.map((t) => [t.course, t])); for (const [course, { seconds, when }] of Object.entries(book?.records ?? {})) { const had = all.get(course); if (courseOf(course) && !(had && had.seconds <= seconds + .1)) all.set(course, { course, seconds, ...(when > 0 && { made: new Date(when).toISOString() }) }); }
  return [...all.values()].sort((a, b) => nameOf(a.course).localeCompare(nameOf(b.course), LOCALE));
}
/** Whether friends can see their time on one, and ride against it. */
export const shares = async (course: string, on: boolean) => { await call('astra.time.share', { params: { course }, body: { scope: on ? 'friends' : 'me' } }); await refresh((n) => n === 'astra.home' || n === 'astra.board'); };
export const SHOWN = [{ value: 'yours', label: 'Yours' }, { value: 'week', label: 'This week' }, { value: 'all', label: 'All time' }] as const; export type Showing = (typeof SHOWN)[number]['value'];
export const HOLDS = [...COURSES].sort((a, b) => a.name.localeCompare(b.name, LOCALE)).map((c) => ({ value: c.id, label: c.name }));

/** The address holds which are shown, so that Back and a reload come to the same ones. */
export default function Times({ query }: ScreenProps) {
  const home = useRoute('astra.home', {}, { fresh: 60e3 }), here = useHere(), show: Showing = SHOWN.find((s) => s.value === query.show)?.value ?? 'yours', mine = bestOf(home.data?.times ?? [], here?.book);
  const course = query.course && courseOf(query.course) ? query.course : [home.data?.times[0]?.course, here?.last?.route, 'riviera'].find((c) => c && courseOf(c))!, to = (s: Showing, c?: string) => go(`/astra/times${s === 'yours' ? '' : `?${new URLSearchParams({ show: s, course: c ?? course })}`}`, { replace: true });
  return <Stack gap={5}><Title title="Times" back={{ label: 'Astra', href: '/astra' }} /><Choice label="Whose times" value={show} onChange={(s) => to(s)} options={[...SHOWN]} />
    {show === 'yours' ? <>{mine.length ? <Grid min="large">{mine.map((t) => <Best key={t.course} of={t} />)}</Grid> : <Ready of={home} what="Your times" lines={4} empty={() => true} none={<Empty title="No times yet" action={<Button href="/astra/ride">Choose a course</Button>}>Finish a course and your time’s kept here.</Empty>}>{() => null}</Ready>}{here && <Won book={here.book} />}</> : <><Select label="Course" value={course} onChange={(c) => to(show, c)} options={HOLDS} /><Board course={course} week={show === 'week'} /></>}</Stack>;
}

function Best({ of: t }: { of: Mine }) {
  const { zone, today } = useNow(), mine = me.value?.account, c = courseOf(t.course), name = nameOf(t.course), share = useLatest((on: boolean) => shares(t.course, on));
  return <Card title={name} actions={mine && t.scope && <Button href={against(t.course, mine)} label={`Ride against it: ${name}`}>Ride against it</Button>}><Stack gap={3}><Line spread gap={3}><div><Text size={6} strong num>{clock(t.seconds)}</Text>{t.made && <Text size={2} tone="mut">{cap(dayShort(dayAt(zone, t.made), today))}</Text>}</div>{c && <RouteLine size="mark" {...c.line} />}</Line>
    {!t.scope ? <Text size={2} tone="mut">It’s only on this device so far.</Text> : <Line spread gap={3}><Text size={2} tone="mut">Friends can see this, and ride against it</Text><Switch label={`Friends can see this, and ride against it: ${name}`} on={share.shown ?? t.scope === 'friends'} disabled={!online.value} onChange={share.put} /></Line>}<Trouble of={share.error} /></Stack></Card>;
}

function Board({ course, week }: { course: string; week: boolean }) {
  const { zone, today } = useNow(), of = useRoute('astra.board', { params: { course }, query: week ? { week: '1' } : {} }, { fresh: 30e3 }), ride = <Button href={`/astra/ride?route=${encodeURIComponent(course)}`}>Ride it</Button>, first = of.data?.times[0]?.seconds ?? 0;
  return <Stack gap={4}><Ready of={of} what="These times" lines={4} empty={(d) => !d.times.length} none={<Empty title={week ? 'No times this week' : 'No times yet'} action={ride}>{week ? 'Nobody you ride with has finished this one since Monday. Yours could be the first.' : 'Nobody you ride with has finished this one. Yours could be the first.'}</Empty>}>{(d) => <Rows>{d.times.map((t, i) => <Row key={t.account} wrap lead={<Avatar id={t.account} name={t.name} hue={t.me ? 'navy' : undefined} />} title={`${placed(i + 1)}, ${t.me ? 'you' : t.name}`} detail={[`${clock(t.seconds)}${i ? `, ${clock(t.seconds - first)} behind` : ''}`, cap(dayShort(dayAt(zone, t.made), today)), ...(t.me && t.scope === 'me' ? ['Only you can see it'] : [])].join('. ')}
    end={<Button href={against(course, t.account)} label={t.me ? 'Ride against it: your own time' : undefined}>{t.me ? 'Ride against it' : `Ride against ${t.name.split(' ')[0]}`}</Button>} />)}</Rows>}</Ready>{of.data && <NeedsConnection>These are from before. Riding against one needs a connection.</NeedsConnection>}</Stack>;
}

const TOURS = [['grand', 'Grand Crossing', 'Coast to coast, by the long way'], ['skyline', 'High passes', 'The same land, over its tops']] as const;
/** How many of each they've won, but for those that are none. */
export const winsOf = (book: Book): { n: number; is: string }[] => ([[book.wins ?? 0, 'race won', 'races won'], [book.peaks.length, 'peak climbed', 'peaks climbed'], [Object.keys(book.weeks).length, 'weekly challenge', 'weekly challenges']] as const).filter(([n]) => n > 0).map(([n, one, many]) => ({ n, is: n === 1 ? one : many }));
/** How far they are on each tour, and what goes on with it. No `act`: it's all been ridden. */
export const toursOf = (book: Book): { id: string; name: string; detail: string; act?: { label: string; href: string } }[] => TOURS.map(([id, name, say]) => { const j = book.journeys?.[id], stages = journeyStages[id], at = j ? stages.indexOf(j.route ?? '') : -1; return { id, name, detail: j?.done ? `All ${stages.length} stages done` : at >= 0 ? `Stage ${at + 1} of ${stages.length}` : `${say}. ${count(stages.length, 'stage')}.`, ...(j?.done ? {} : { act: { label: at >= 0 ? 'Carry on' : 'Start', href: `/astra/ride?tour=${id}` } }) }; });
export const racedSaid = (book: Book): string => book.tour?.length ? `${count(book.tour.length, 'stage')} raced, against twenty others` : '';
/** Whatever they've won, and how far they are on each tour. Most of it's nought to begin with, and isn't said until it isn't. */
function Won({ book }: { book: Book }) {
  const [all, more] = useState(false), won = book.honours ?? [], shown = all ? won : won.slice(0, 6), some = winsOf(book), raced = racedSaid(book);
  return <>{(won.length > 0 || some.length > 0) && <section><Label>Medals</Label><Stack gap={3}>{some.length > 0 && <Figures>{some.map(({ n, is }) => <Figure key={is} value={n.toLocaleString(LOCALE)}>{is}</Figure>)}</Figures>}{won.length > 0 && <Rows>{shown.map((w) => <Row key={w} lead={<Tile glyph="flag" />} title={w} />)}</Rows>}{shown.length < won.length && <Button kind="plain" onClick={() => more(true)}>{`Show all ${won.length}`}</Button>}</Stack></section>}
    <section><Label>Tours</Label><Rows>{toursOf(book).map((t) => <Row key={t.id} wrap lead={<Tile glyph="route" />} title={t.name} detail={t.detail} end={t.act && <Button href={t.act.href} label={`${t.act.label}: ${t.name}`}>{t.act.label}</Button>} />)}
      {raced && <Row wrap lead={<Tile glyph="flag" />} title="Grand Tour" detail={raced} />}</Rows></section></>;
}
