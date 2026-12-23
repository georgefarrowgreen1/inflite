// Day: one timeline of what has happened, what's on now and what's next. It opens at today, or at the day in the address.
import { useEffect, useState } from 'preact/hooks';
import { Button, Empty, Line, Title, useNarrow, type MenuItem } from '@inflite/ui';
import LeftNeedsYou from '../left/needs.tsx';
import { Me } from '../parts/me.tsx';
import { AddButton, AddSheet } from '../parts/add.tsx';
import { addKinds, type AddKind } from '../parts/draft.ts';
import { Glance, Timeline, useDays, type Glancing } from '../parts/days.tsx';
import { ahead, nextOf, type View } from '../parts/days.ts';
import { hrefOf as itemHref } from '../parts/kinds.ts';
import { useNow } from '../parts/now.ts';
import { dateName, dayName, isDay, weekdayName } from '../parts/words.ts';
import { again, at, go, opensBeside, useBeside, useTitle, type ScreenProps } from '../router.ts';

/** What /new/… may say, besides the sheet's own names. */
const ALSO: Record<string, AddKind> = { task: 'todo', reminder: 'todo', 'to-do': 'todo', money: 'bill', birthday: 'person', document: 'note' };
const kindOf = (t: string | undefined): AddKind | undefined => (addKinds as readonly string[]).includes(t ?? '') ? t as AddKind : ALSO[t ?? ''];
const hrefOf = (day: string) => `/day/${day}`;

export default function Day({ params, query }: ScreenProps) {
  const { today, now: clock } = useNow(), asked = params.date ?? query.day ?? '', focus = isDay(asked) ? asked : today, now = focus === today, [reading, setReading] = useState<string | null>(null), [glance, look] = useState<Glancing | null>(null);
  const title = now ? weekdayName(today) : `${weekdayName(focus)} ${dateName(focus, today)}`, start = `${focus} ${again.value}`, narrow = useNarrow(); useTitle(now ? 'Day' : title); useEffect(() => setReading(null), [start]);
  const sections: MenuItem[] = [...(now ? [] : [{ label: 'Today', glyph: 'day' as const, href: '/' }]), { label: 'Week', glyph: 'list', onPick: () => look('week') }, { label: 'Month', glyph: 'library', onPick: () => look('month') }];
  // (what's on now or next is shown beside it. These are the days the timeline asks for itself)
  const [week, after] = ahead(focus, 0), a = useDays(week!), b = useDays(after!), days = [...a.data?.days ?? [], ...b.data?.days ?? []], next = nextOf(days, focus, today, clock, (m) => opensBeside(itemHref(m)));
  // (it follows the clock until someone's looking through it, and then it stays while it's on any of those days, over or not, until an hour after they stop)
  useBeside(a.waiting || (!next && b.waiting) ? undefined : next ? itemHref(next) : null, (was) => days.some((d) => d.moments.some((m) => itemHref(m) === was)), 'clock');
  // (/new is Day with its sheet open; shutting it leaves Day, and Back doesn't open it again)
  const shut = () => { if (at.peek().list.params.new) go(now ? '/' : hrefOf(focus), { replace: true }); };
  return <><Timeline key={start} focus={focus} onReading={setReading} none={(week) => <Nothing day={focus} week={week} />}
    head={<><Title title={narrow ? weekdayName(focus) : title} detail={now || narrow ? dateName(focus, today) : undefined} slim={reading && reading !== focus ? dayName(reading, today) : undefined} sections={sections} end={<><AddButton over={{ day: focus }} /><Me /></>} />{now && <LeftNeedsYou />}</>} />
    {params.new && <AddSheet key={params.type} kind={kindOf(params.type)} over={{ day: focus, ...(query.title ? { title: query.title } : {}) }} onClose={shut} />}{glance && <Glance by={glance} day={focus} hrefOf={hrefOf} onClose={() => look(null)} />}</>;
}
/** A day with nothing on it. Someone who has nothing at all is told where to begin. */
function Nothing({ day, week }: { day: string; week: View[] }) {
  const { today } = useNow(), new_ = day === today && !week.some((d) => d.moments.length), [open, set] = useState(false);
  return <Empty title={new_ ? 'Your day starts here' : day < today ? 'Nothing was planned' : 'Nothing planned'} action={<Line><Button onClick={() => set(true)}>Add something</Button>{new_ && <Button href="/settings/connections">Connect a calendar</Button>}{open && <AddSheet over={{ day }} onClose={() => set(false)} />}</Line>}>
    {new_ ? 'Add an event or a to-do, or connect a calendar you already use and it’ll be here too.' : day < today ? undefined : 'The day’s free.'}</Empty>;
}
