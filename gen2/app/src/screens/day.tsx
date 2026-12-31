// Today, as a page of its own (../parts/today-page.tsx), or the day in the address, as a timeline that goes on from it.
import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Button, Empty, Line, Stack, Title, Waiting, say, useNarrow } from '@inflite/ui';
import { failed, load } from '../data.ts';
import LeftNeedsYou from '../left/needs.tsx';
import { Me } from '../parts/me.tsx';
import { AddButton, AddSheet } from '../parts/add.tsx';
import { addKinds, type AddKind } from '../parts/draft.ts';
import { Timeline, useDays, useShown } from '../parts/days.tsx';
import { ahead, nextOf } from '../parts/days.ts';
import { TodayPage } from '../parts/today-page.tsx';
import { hrefOf as itemHref } from '../parts/kinds.ts';
import { useNow } from '../parts/now.ts';
import { Reaching } from '../parts/reaching.tsx';
import { Setup } from '../parts/setup.tsx';
import type { Shown } from '../parts/shows.ts';
import { useLastWay, viewsOf } from '../parts/views.ts';
import { dateName, dayName, isDay, weekdayName } from '../parts/words.ts';
import { again, at, go, opensBeside, useBeside, useTitle, type ScreenProps } from '../router.ts';

/** What /new/… may say, besides the sheet's own names. */
const ALSO: Record<string, AddKind> = { task: 'todo', reminder: 'todo', 'to-do': 'todo', money: 'bill', birthday: 'person', document: 'note' };
const kindOf = (t: string | undefined): AddKind | undefined => (addKinds as readonly string[]).includes(t ?? '') ? t as AddKind : ALSO[t ?? ''];
const hrefOf = (day: string) => `/day/${day}`;

/** What's asked for is Day, and what's shown may be Week or Month, if that's how they look at it. */
export default function Day(p: ScreenProps) { return useLastWay() ? <Stack><Title title="Today" /><Waiting lines={4} /></Stack> : <Whole {...p} />; }
function Whole({ params, query }: ScreenProps) {
  const { today, now: clock } = useNow(), asked = params.date ?? query.day ?? '', focus = isDay(asked) ? asked : today, now = focus === today, [reading, setReading] = useState<string | null>(null), [adding, add] = useState(false);
  const title = now ? weekdayName(today) : `${weekdayName(focus)} ${dateName(focus, today)}`, start = `${focus} ${again.value}`, narrow = useNarrow(); useTitle(now ? 'Today' : title);
  // (today by its date is Today, wherever the link came from: one page, with one address)
  useEffect(() => { if (now && params.date && !at.peek().pane) go('/', { replace: true }); }, [now, params.date]); useEffect(() => setReading(null), [start]);
  // (what's on next is shown beside any other day. Today has a use of its own for the room. These are the days the timeline asks for itself)
  const [week, after] = ahead(focus, 0), a = useDays(week!), b = useDays(after!), show = useShown(), days = show([...a.data?.days ?? [], ...b.data?.days ?? []]), next = nextOf(days, focus, today, clock, (m) => opensBeside(itemHref(m)));
  // (it follows the clock until someone's looking through it, and then it stays while it's on any of those days, over or not, until an hour after they stop)
  useBeside(now ? null : a.waiting || (!next && b.waiting) ? undefined : next ? itemHref(next) : null, (was) => days.some((d) => d.moments.some((m) => itemHref(m) === was)), 'clock');
  // (what's left to set up waits until after today when there's something on it. Until that's known neither's drawn, so that it doesn't move)
  const busy = days.some((d) => d.date === today && d.moments.length > 0), known = !!a.data || !a.waiting, [Choose, choosing] = useState<{ is: ComponentType<{ onClose: () => void }> } | null>(null), choose = () => { void load(() => import('../parts/shows.tsx')).then((m) => choosing({ is: m.default }), (e) => say(failed(e).message)); };
  // (what's said first keeps clear of what's under it, and takes no room when there's nothing to say: hence the empty line after it)
  // (/new is Day with its sheet open; shutting it leaves Day, and Back doesn't open it again)
  const shut = () => { if (at.peek().list.params.new) go(now ? '/' : hrefOf(focus), { replace: true }); };
  const head = <><Title title={narrow ? weekdayName(focus) : title} detail={now || narrow ? dateName(focus, today) : undefined} slim={reading && reading !== focus ? dayName(reading, today) : undefined} sections={[...viewsOf('day', focus, today), { label: 'What Today shows', glyph: 'gear', onPick: choose }]} end={<><AddButton onOpen={() => add(true)} /><Me /></>} />{now && <Stack gap={3}><LeftNeedsYou /><Reaching>{known && <Setup on="day" busy={busy} />}</Reaching><div /></Stack>}</>;
  return <>{now ? <TodayPage key={start} head={head} onReading={setReading} onAdd={() => add(true)} onChoose={choose} foot={busy && <Reaching key="foot" only><Setup on="foot" /></Reaching>} />
    : <Timeline key={start} focus={focus} onReading={setReading} none={(week) => <Nothing day={focus} week={week} />} head={head} calm />}{adding && <AddSheet over={{ day: focus }} onClose={() => add(false)} />}{Choose && <Choose.is onClose={() => choosing(null)} />}
    {params.new && <AddSheet key={params.type} kind={kindOf(params.type)} over={{ day: focus, ...(query.title ? { title: query.title } : {}) }} onClose={shut} />}</>;
}
/** Any other day, with nothing on it. */
function Nothing({ day, week }: { day: string; week: Shown[] }) {
  const { today } = useNow(), hid = !!week.find((d) => d.date === day)?.hid, [open, set] = useState(false);
  return <Empty title={hid ? 'Nothing else' : day < today ? 'Nothing was planned' : 'Nothing planned'} action={<Line><Button onClick={() => set(true)}>Add something</Button>{open && <AddSheet over={{ day }} onClose={() => set(false)} />}</Line>}>{hid ? 'There’s more that you’ve chosen to hide.' : day < today ? undefined : 'The day’s free.'}</Empty>;
}
