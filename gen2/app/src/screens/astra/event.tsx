// One ride or race in Astra: joining it before, how it stands while it's on, and its results after. Whoever arranged it can review a finish,
// choose captains for a championship, and call it off.
import type { ComponentType } from 'preact';
import { useState } from 'preact/hooks';
import { Button, Detail, Empty, Facts, Label, Line, Option, Options, Person, RouteLine, Row, Rows, Select, Sheet, Stack, Standings, Text, Title, placed, say, type MenuItem } from '@inflite/ui';
import type { AnswerOf, AstraEntry, AstraEvent } from '@inflite/contract';
import { plans } from '@inflite/astra/rules/race-rules.js';
import { call, failed, me, online, refresh, useRoute } from '../../data.ts';
import { go, useTitle, type ScreenProps } from '../../router.ts';
import { Trouble, useDoing, useLatest } from '../../parts/doing.tsx';
import { Me } from '../../parts/me.tsx';
import { useNow } from '../../parts/now.ts';
import { NeedsConnection, Ready } from '../../parts/state.tsx';
import { useSpaces } from '../../parts/where.tsx';
import { ago, dayAt } from '../../parts/words.ts';
import { courseOf } from './courses.ts';
import { KINDS, LEGS, REASONS, RIDERS, cancellingSaid, inTeams, leavingSaid, lengthSaid, mayJoin, ranked, relaySaid, ridersSaid, stageOf, stranger, tableOf, teamOf, teams, whenSaid, whenShort, winners, type Reason } from './event-words.ts';
import { eventHref } from './events.tsx';

type Got = AnswerOf<'astra.event'>; type Team = 1 | 2;
/** How often it's asked for while it's being ridden. (A note comes when someone joins or finishes, but not for every metre.) */
const EVERY = 10e3;
const LIST = '/astra/events', rideHref = (id: string, watch?: string) => `/astra/ride?event=${encodeURIComponent(id)}${watch ? `&watch=${encodeURIComponent(watch)}` : ''}`;
/** "Last seen at 09:40", "Last seen 5 min ago" */
const seenSaid = (s: string) => `Last seen ${/^\d\d:/.test(s) ? 'at ' : ''}${s.charAt(0).toLowerCase()}${s.slice(1)}. It may have changed.`;
const Gone = () => <Empty title="There’s no event here" action={<Button href={LIST}>See your events</Button>}>It may have been cancelled.</Empty>;

const Event: ComponentType<ScreenProps> = ({ params, pane }) => {
  const id = params.id!, { now } = useNow(), ask = { params: { id } }, of = useRoute('astra.event', ask), on = !!of.data && stageOf(of.data.event, now, of.data.rows) === 'on'; useRoute('astra.event', on ? ask : null, { every: EVERY }); useTitle(of.data?.event.title);
  return <Stack>{!pane && <Title title="Event" back={{ label: 'Back to Events', href: LIST }} end={<Me />} />}{of.error?.code === 'not_found' ? <Gone /> : <Ready of={of} what="This event">{(d) => <One key={d.event.id} of={d} at={of.at} />}</Ready>}</Stack>;
};
export default Event;

function One({ of: d, at }: { of: Got; at: number }) {
  const { event: e, rows } = d, { now, zone } = useNow(), { spaces } = useSpaces(), doing = useDoing(), [open, set] = useState<'' | 'cancel' | 'captains' | 'leave' | 'review'>(''), shut = () => set(''), away = !online.value;
  const stage = stageOf(e, now, rows), course = courseOf(e.course, e.kind), sided = inTeams(e), account = me.value?.account ?? '', mine = rows.find((r) => r.me), first = d.rounds?.[0] ?? e, last = d.rounds?.at(-1) ?? e;
  // (a championship's joined whole, so it's open until its last round is, and teams are settled once its first has started)
  const joinable = mayJoin(last, now), settled = Date.parse(first.starts) <= now, legs = e.kind === 'relay' ? LEGS : RIDERS, room = (t: Team) => rows.filter((r) => r.team === t && !r.me).length < legs, full = !mine && (rows.length >= RIDERS || sided && !room(1) && !room(2)), fewer: Team = rows.filter((r) => r.team === 2).length < rows.filter((r) => r.team === 1).length && room(2) || !room(1) ? 2 : 1;
  const again = () => refresh((n) => n.startsWith('astra.') || n.startsWith('day.'));
  const enter = async (team: Team, said: string) => { if ((await doing.run(() => call('astra.event.enter', { params: { id: e.id }, body: { team } }), `in${team}`)).ok) say(said); await again(); };
  const lost = mine ? leavingSaid(e, mine, settled) : '';
  // (Undo outlasts this screen, so it says for itself what came of it)
  const back = async (team: Team) => { try { await call('astra.event.enter', { params: { id: e.id }, body: { team } }); say(`You’re back in ${e.title}`); } catch (x) { say(failed(x).message); } await again(); };
  const leave = async () => { const team = e.entered; if ((await doing.run(() => call('astra.event.leave', { params: { id: e.id } }), 'out')).ok) { shut(); say(`You’ve left ${e.title}`, team && !lost ? () => { void back(team); } : undefined); } await again(); }, out = () => { if (lost) set('leave'); else void leave(); };
  const lead = rows.find((r) => !r.me && r.finish === null && r.metres > 0 && !stranger(r.account)), toRide = !!mine && mine.finish === null && d.slot !== 'full' && (stage === 'soon' || stage === 'on');
  const more: MenuItem[] = [{ label: 'See that day', glyph: 'day', href: `/day/${dayAt(zone, e.starts)}` },
    ...(mine && sided && !settled && room(mine.team === 1 ? 2 : 1) && !away ? [{ label: `Move to the ${teamOf(mine.team === 1 ? 2 : 1).name.toLowerCase()} team`, glyph: 'repeat' as const, onPick: () => { const to = mine.team === 1 ? 2 : 1; void enter(to, `You’re in the ${teamOf(to).name.toLowerCase()} team now${mine.captain ? ', and not its captain' : ''}`); } }] : []),
    ...(e.mine && !away && e.series && joinable ? [{ label: 'Choose captains', glyph: 'people' as const, onPick: () => set('captains') }] : []),
    ...(e.mine && !away && e.kind !== 'group' && rows.some((r) => r.finish !== null) ? [{ label: 'Review a finish', glyph: 'check' as const, onPick: () => set('review') }] : []),
    ...(mine && mine.finish === null && stage === 'on' && !away ? [{ label: 'Leave', onPick: out }] : []),
    ...(e.mine && !away && joinable && (stage !== 'over' || !!d.rounds) ? [{ label: 'Cancel event', glyph: 'bin' as const, onPick: () => set('cancel') }] : [])];
  const join = !mine && joinable && !full && (sided ? <>{([1, 2] as const).filter(room).map((t) => <Button key={t} kind={t === fewer ? 'go' : undefined} disabled={away || !!doing.busy} onClick={() => { void enter(t, `You’re in, on the ${teamOf(t).name.toLowerCase()} team. It’s in your calendar.`); }}>{doing.busy === `in${t}` ? 'Joining' : `Join ${teamOf(t).name.toLowerCase()}`}</Button>)}</> : <Button kind="go" disabled={away || !!doing.busy} onClick={() => { void enter(1, 'You’re in. It’s in your calendar.'); }}>{doing.busy ? 'Joining' : 'Join'}</Button>);
  const main = [join, toRide && <Button key="ride" kind="go" href={rideHref(e.id)}>{stage === 'on' ? 'Ride now' : 'Get ready'}</Button>, stage === 'on' && !toRide && lead && <Button key="watch" href={rideHref(e.id, lead.account)}>Watch</Button>, mine && joinable && (stage === 'before' || stage === 'soon') && <Button key="out" disabled={away || !!doing.busy} onClick={out}>{doing.busy === 'out' ? 'Leaving' : 'Leave'}</Button>].filter(Boolean);
  const space = e.space && spaces.find((s) => s.id === e.space)?.name, relay = e.kind === 'relay' ? relaySaid(d.slot, rows) : '', going = stage === 'on' || stage === 'over';
  return <><Detail title={e.title} lead={whenSaid(e, stage, now, zone)} more={more} main={main.length ? <>{main}</> : undefined} from={away && at ? seenSaid(ago(at, now, zone)) : undefined}><Stack>
    {full && joinable && <Text>This event is full.</Text>}{relay && stage !== 'over' && <Text strong>{relay}</Text>}
    {!mine && joinable && !full && <NeedsConnection>Joining waits until you’re connected.</NeedsConnection>}{mine && stage === 'before' && <NeedsConnection>Changing this waits until you’re connected.</NeedsConnection>}<Trouble of={doing.error} />
    {going && <Stand of={d} stage={stage} account={account} />}
    {e.series && d.rounds && <Championship of={d} rounds={d.rounds} account={account} />}
    {e.series && d.captain && mayJoin(e, now) && <Plan of={d} />}
    <Stack gap={3}>{course && <RouteLine {...course.line} label={`The shape of ${course.name}, ${lengthSaid(e.kind, course)}`} />}
      <Facts items={[['Course', course?.name ?? 'A road of someone’s own'], ...(course ? [['Length', lengthSaid(e.kind, course)] as [string, string]] : []), [e.series ? 'Round' : 'Ride', e.series ? `${(e.round ?? 0) + 1} of 4: ${KINDS[e.kind].name.toLowerCase()}` : KINDS[e.kind].name], ...(space ? [['With', space] as [string, string]] : []), ['Arranged by', e.mine ? 'You' : e.host.name], ...(d.plan && !d.captain ? [['Your team’s plan', plans[d.plan as keyof typeof plans] ?? d.plan, 'long'] as [string, string, 'long']] : [])]} /><Text size={2} tone="mut">{KINDS[e.kind].how}</Text></Stack>
    {!going && <In of={d} account={account} />}</Stack></Detail>
    {open === 'cancel' && <Cancel of={d} begun={settled} last={e.id === last.id} onClose={shut} />}{open === 'leave' && mine && <Sheet title={`Leave ${e.title}?`} onClose={shut} footer={<><Button onClick={shut}>Stay in it</Button><Button kind="bad" disabled={!!doing.busy || away} onClick={() => { void leave(); }}>Leave</Button></>}><Stack><Text>{lost}</Text><NeedsConnection>Leaving needs a connection.</NeedsConnection><Trouble of={doing.error} /></Stack></Sheet>}{open === 'captains' && <Captains of={d} onClose={shut} />}{open === 'review' && <Review of={d} onClose={shut} />}</>;
}

/** Before it: who's in, by team where there are two. After qualifying, in the order they'll start. */
function In({ of: { event: e, rows, table }, account }: { of: Got; account: string }) {
  const ordered = !!table?.some((t) => t.qualifying !== undefined) && e.kind !== 'qualifier', all = ordered ? rows.toSorted((a, b) => (a.grid ?? 0) - (b.grid ?? 0)) : rows;
  const one = (r: AstraEntry) => <Person key={r.account} id={r.account} you={r.me} name={r.name} detail={[r.account === account && 'You', r.captain && 'Captain'].filter(Boolean).join(', ') || undefined} end={ordered && r.grid ? `Starts ${placed(r.grid)}` : undefined} />;
  if (!rows.length) return <Text tone="mut">Nobody’s in it yet.</Text>; if (!inTeams(e)) return <div><Label>{ridersSaid(e)}</Label><Rows>{all.map(one)}</Rows></div>;
  return <>{([1, 2] as const).map((t) => { const own = all.filter((r) => r.team === t); return <div key={t}><Label>{`${teamOf(t).name} team`}</Label>{own.length ? <Rows>{own.map(one)}</Rows> : <Text size={2} tone="mut">Nobody yet.</Text>}</div>; })}</>;
}
/** While it's on, and how it ended. */
function Stand({ of: { event: e, rows }, stage, account }: { of: Got; stage: 'before' | 'soon' | 'on' | 'over'; account: string }) {
  if (!rows.length) return <Text tone="mut">{stage === 'over' ? 'Nobody rode it.' : 'Nobody’s in it yet.'}</Text>; const sides = e.kind === 'team' || e.kind === 'relay';
  return <>{sides && <div><Label>Teams</Label><Standings rows={teams(e.kind, rows)} /></div>}<div><Label>{sides ? 'Riders' : stage === 'on' ? 'How it stands' : e.kind === 'group' ? 'Who rode' : 'Results'}</Label><Standings rows={ranked(e, rows, stage)} you={account} /></div></>;
}
/** Its four rounds and its table. Who's best on a sprint and up a hill comes from the rounds that are one. */
function Championship({ of: { event: e, rows, table }, rounds, account }: { of: Got; rounds: AstraEvent[]; account: string }) {
  const { now, zone } = useNow(), begun = (kind: AstraEvent['kind']) => { const r = rounds.find((x) => x.kind === kind); return r && Date.parse(r.starts) <= now ? r : undefined; }, crit = begun('crit'), hill = begun('hill'), other = (r?: AstraEvent) => r && r.id !== e.id ? { params: { id: r.id } } : null;
  const sprint = useRoute('astra.event', other(crit), { fresh: 60e3 }), climb = useRoute('astra.event', other(hill), { fresh: 60e3 }), won = (r: AstraEvent | undefined, got?: Got) => r ? winners(r.id === e.id ? rows : got?.rows) : [], scored = table?.some((t) => t.points > 0);
  return <><div><Label>Rounds</Label><Rows>{rounds.map((r) => { const c = courseOf(r.course, r.kind); return <Row key={r.id} lead={c && <RouteLine {...c.line} size="mark" />} title={`${(r.round ?? 0) + 1}. ${KINDS[r.kind].name}`} detail={c?.name} end={r.id !== e.id && stageOf(r, now) === 'over' ? 'Done' : whenShort(r, now, zone)} href={eventHref(r.id)} on={r.id === e.id} />; })}</Rows></div>
    {table && table.length > 0 && <div><Label>The table</Label><Standings rows={tableOf(table, won(crit, sprint.data), won(hill, climb.data))} you={account} />{!scored && <Text size={2} tone="mut">Points come from the second round on. Qualifying only sets where each starts.</Text>}</div>}</>;
}
function Plan({ of: { event: e, plan } }: { of: Got }) {
  const put = useLatest(async (to: string) => { await call('astra.event.plan', { params: { id: e.id }, body: { plan: to || null } }); say(to ? 'Your team can see the plan' : 'No plan now'); await refresh((n) => n === 'astra.event'); });
  return <Stack gap={2}><Select label="Your team’s plan" value={put.shown ?? plan ?? ''} onChange={put.put} hint="You’re the captain, so you choose. Only your team sees it." options={[{ value: '', label: 'No plan' }, ...Object.entries(plans).map(([value, label]) => ({ value, label }))]} /><NeedsConnection>Choosing a plan needs a connection.</NeedsConnection><Trouble of={put.error} /></Stack>;
}

/* ---- for whoever arranged it ---- */
function Cancel({ of: { event: e, rows }, begun, last, onClose }: { of: Got; begun: boolean; last: boolean; onClose: () => void }) {
  const doing = useDoing(), stop = async () => { if ((await doing.run(() => call('astra.event.cancel', { params: { id: e.id } }))).ok) { say(`${e.title} is cancelled`); onClose(); go(LIST, { replace: true }); void refresh((n) => n.startsWith('astra.') || n.startsWith('day.')); } };
  return <Sheet title={`Cancel ${e.title}?`} onClose={onClose} footer={<><Button onClick={onClose}>Keep it</Button><Button kind="bad" disabled={!!doing.busy || !online.value} onClick={() => { void stop(); }}>Cancel event</Button></>}><Stack><Text>{cancellingSaid(e, rows, begun, last)}</Text><NeedsConnection>Cancelling needs a connection.</NeedsConnection><Trouble of={doing.error} /></Stack></Sheet>;
}
function Captains({ of: { event: e, rows }, onClose }: { of: Got; onClose: () => void }) {
  return <Sheet title="Choose captains" onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}><Stack><Text>A captain chooses their team’s plan for each round.</Text>
    {([1, 2] as const).map((t) => <Captain key={t} id={e.id} team={t} own={rows.filter((r) => r.team === t && !stranger(r.account))} />)}<NeedsConnection>Choosing a captain needs a connection.</NeedsConnection></Stack></Sheet>;
}
function Captain({ id, team, own }: { id: string; team: Team; own: AstraEntry[] }) {
  const side = teamOf(team).name, put = useLatest(async (account: string) => { await call('astra.event.captain', { params: { id, team }, body: { account: account || null } }); say(account ? `${own.find((r) => r.account === account)?.name ?? 'They'} is captain` : `The ${side.toLowerCase()} team has no captain now`); await refresh((n) => n === 'astra.event'); });
  return <>{own.length ? <Select label={`${side} team`} value={put.shown ?? own.find((r) => r.captain)?.account ?? ''} onChange={put.put} options={[{ value: '', label: 'Nobody' }, ...own.map((r) => ({ value: r.account, label: r.name }))]} /> : <Text tone="mut">{`Nobody’s in the ${side.toLowerCase()} team yet.`}</Text>}<Trouble of={put.error} /></>;
}
/** Everyone in it sees what's decided, and the reason. */
function Review({ of: { event: e, rows }, onClose }: { of: Got; onClose: () => void }) {
  const done = rows.filter((r) => r.finish !== null && !stranger(r.account)), [who, pick] = useState<string>(done.length === 1 ? done[0]!.account : ''), doing = useDoing(), r = done.find((x) => x.account === who), list = ranked(e, rows, 'over');
  const rule = async (reason: Reason | null) => { if ((await doing.run(() => call('astra.event.rule', { params: { id: e.id, account: who }, body: { reason } }))).ok) { say(`${r!.me ? 'Your' : `${r!.name}’s`} finish ${reason ? 'doesn’t count now' : 'counts'}`); onClose(); } await refresh((n) => n.startsWith('astra.')); };
  if (!r) return <Sheet title="Review a finish" onClose={onClose}><Stack><Text>Whose?</Text><Rows>{done.map((x) => { const l = list.find((y) => y.id === x.account); return <Person key={x.account} id={x.account} you={x.me} name={x.name} detail={l?.note} end={l?.place ? placed(l.place) : undefined} onOpen={() => pick(x.account)} />; })}</Rows></Stack></Sheet>;
  return <Sheet title={r.me ? 'Your finish' : `${r.name}’s finish`} onClose={onClose} footer={done.length > 1 ? <Line><Button onClick={() => pick('')}>Someone else</Button></Line> : undefined}><Stack><Text>{r.ruling ? 'It doesn’t count at the moment. You can change why, or let it count.' : 'If it shouldn’t count, say why. Everyone in it sees the reason.'}</Text>
    <Options>{r.ruling && <Option title="It counts" detail="Puts it back in the results" disabled={!!doing.busy || !online.value} onOpen={() => { void rule(null); }} />}{(Object.keys(REASONS) as Reason[]).map((k) => <Option key={k} title={REASONS[k].pick} done={r.ruling === k} disabled={!!doing.busy || !online.value} onOpen={() => { void rule(k); }} />)}</Options><NeedsConnection>This needs a connection.</NeedsConnection><Trouble of={doing.error} /></Stack></Sheet>;
}
