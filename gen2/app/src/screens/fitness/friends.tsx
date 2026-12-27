// What people have shared with you, at /fitness/friends, and with `space` one space's month and outings.
import type { ComponentType } from 'preact';
import { Button, DayNote, Empty, Label, Line, Row, Rows, Stack, Text, Waiting } from '@inflite/ui';
import { Alongside } from '@inflite/ui/more/outing.tsx';
import { me, online, useRoute } from '../../data.ts';
import { ahead, over } from '../../parts/days.ts'; import { Moments, useDays } from '../../parts/days.tsx'; import { ShareYours, Shares, ThisMonth } from '../../parts/fit/together.tsx'; import type { Space } from '../../parts/kinds.ts';
import { useNow } from '../../parts/now.ts'; import { whoIsIn } from '../../parts/rights.ts'; import { Gone, NeedsConnection, Ready } from '../../parts/state.tsx'; import { dayName } from '../../parts/words.ts';
import { useTitle, type ScreenProps } from '../../router.ts';
import { Top } from './top.tsx';

const hrefOf = (s: Pick<Space, 'id'>) => `/fitness/friends/${encodeURIComponent(s.id)}`;
const Friends: ComponentType<ScreenProps> | null = ({ params }) => {
  const all = useRoute('spaces.list', {}, { fresh: 60e3 }), one = params.space && all.data?.spaces.find((s) => s.id === params.space && s.kind !== 'private'); useTitle(one ? one.name : 'Friends');
  return <Stack gap={4}><Top on="friends" /><Ready of={all} what="Friends" lines={5}>{({ spaces }) => { const shared = spaces.filter((s) => s.kind !== 'private'); return !params.space ? <Everyone spaces={shared} /> : one ? <Together key={one.id} of={one} /> : <Gone what="That space" href="/fitness/friends" back="See what’s been shared" />; }}</Ready></Stack>;
};
export default Friends;

function Everyone({ spaces }: { spaces: Space[] }) {
  if (!spaces.length) return <Empty title="Make a space with the people you train with" action={me.value?.role === 'guest' ? undefined : <Button kind="go" href="/settings/spaces">Make a space</Button>}>Then what any of you share with it is here: how far, how long and how high. Never where you set off from.</Empty>;
  return <Alongside side={<section><Label>Your spaces</Label><Rows>{spaces.map((s) => <Row key={s.id} title={s.name} detail={whoIsIn(s, me.value?.account ?? '')} href={hrefOf(s)} />)}</Rows></section>}>
    <Label>What people have shared with you</Label><Shares none={<None kind="go" />} /></Alongside>;
}
function None({ kind, space }: { kind?: 'go'; space?: string }) { return <><Empty title="Nobody has shared an outing yet">What you share is only seen by the people in the space you choose. They see how far, how long and how high, and never where you set off from.</Empty><ShareYours kind={kind} space={space} /><NeedsConnection>Sharing one needs a connection.</NeedsConnection></>; }

function Together({ of: s }: { of: Space }) {
  return <Stack gap={4}><div><Text as="h2" size={5} strong>{s.name}</Text><Text tone="mut">{whoIsIn(s, me.value?.account ?? '')}</Text></div><Line gap={2}><Button href="/fitness/friends" glyph="back">Everyone’s</Button><Button href={`/space/${encodeURIComponent(s.id)}`}>{`Open ${s.name}`}</Button></Line>
    <Alongside side={<><ThisMonth space={s.id} name={s.name} /><ToCome of={s} /></>}><Label>What’s been shared here</Label><Shares space={s.id} none={<None kind="go" space={s.id} />} /></Alongside></Stack>;
}
/** The next few events in its calendar. Who's going is in each of them. */
function ToCome({ of: s }: { of: Space }) {
  const { today, now } = useNow(), [week, next] = ahead(today, 0), a = useDays(week!, s.id), b = useDays(next!, s.id); let left = 4;
  const days = [...a.data?.days ?? [], ...b.data?.days ?? []].filter((d) => d.date >= today).flatMap((d) => { const moments = d.moments.filter((m) => m.type === 'event' && !over(m, now)).slice(0, left); left -= moments.length; return moments.length ? [{ ...d, moments }] : []; });
  return <section><Label end={<Button kind="plain" href={`/space/${encodeURIComponent(s.id)}?show=calendar`}>Open the calendar</Button>}>Coming up</Label>{a.data === undefined && a.waiting ? <Waiting lines={2} label="Loading what’s coming up" /> : days.length ? days.map((d) => <div key={d.date}><DayNote>{dayName(d.date, today)}</DayNote><Moments of={d} plain within={s.name} /></div>)
    : <Text tone="mut">{a.data === undefined ? online.value ? 'Its calendar couldn’t be read just now.' : 'Its calendar shows once you’re connected.' : s.role === 'view' ? 'Nothing in the next two weeks.' : 'Nothing in the next two weeks. Put a ride in its calendar, and everyone here will see it.'}</Text>}</section>;
}
