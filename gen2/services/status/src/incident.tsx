// One thing that went wrong: when, what it touched, and everything that's been said of it. It's where a notification and the feed open.
import { Banner, Label, Line, Row, Rows, StandTitle, StateMark, Text, Updates, WithScript } from '@inflite/ui';
import { partOf, shown } from './list.ts';
import { Tend, when, whole, type Given, type Seen } from './page.tsx';
import type { Incident } from './save.ts';
import { updateSaid } from './words.ts';

export function incident(x: Incident, now: number, seen: Seen, given: Given): string {
  // (a part that's no longer looked at has a name, and no page)
  const parts = x.parts.map((p) => partOf(p)), here = parts.filter((p) => shown.includes(p));
  return whole({ ...seen, title: `${x.ended === null ? '' : 'Over: '}${x.title}: InFlite status`, now, given }, <>
    {/* (its title says what was wrong, as if it still were, so whether it's over comes next. What the owner says is wrong needn't be that it doesn't work) */}
    <StandTitle title={x.title}><Line gap={3}>{(x.real || x.ended !== null) && <StateMark state={x.ended !== null ? 'over' : x.kind === 'auto' ? 'down' : 'on'} />}<Text tone="mut" as="span">{when(x, now)}</Text></Line></StandTitle>
    {!x.real && <Banner>This wasn’t a real problem, so it isn’t counted.</Banner>}
    {seen.owner && <WithScript><Line><Tend of={x} /></Line></WithScript>}
    <div><Label>What it touched</Label>{here.length ? <Rows>{here.map((p) => <Row wrap key={p.id} title={p.name} href={`/${p.id}`} />)}</Rows> : <Text>{parts.length ? parts.map((p) => p.name).join(', ') : 'All of InFlite, or a part that has no name here.'}</Text>}</div>
    <div><Label>What’s been said</Label><Updates all={x.updates.map((u) => updateSaid(u, now))} /></div></>);
}
