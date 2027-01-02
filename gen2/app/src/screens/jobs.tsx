// Jobs: what an assistant does for someone while they're away. The list, one job, the page where every word of one is read before it's
// theirs, and what one left for them to keep or not. The assistant keeps the clock and starts it: InFlite only holds the words and what came of them.
import { useRef, useState } from 'preact/hooks';
import { Asker, AppMark, Banner, Button, Card, CopyLine, Detail, Field, Glyph, Heed, Label, Line, ReachTick, Row, Rows, Select, Sheet, Stack, Text, Thing, say } from '@inflite/ui';
import { call, failed, online, refresh, useRoute } from '../data.ts';
import { go, useTitle, type ScreenProps } from '../router.ts';
import { approving, undoPlan } from '../parts/acts.tsx';
import { Trouble, useDoing } from '../parts/doing.tsx';
import type { Way } from '../parts/getting-in.ts';
import { DAYS, STARTS, byLine, calledSaid, cameSaid, clockSaid, everySaid, halves, kept, leftOff, lineFor, mayHave, missedSaid, ranSaid, standsSaid, whenSaid, type Job } from '../parts/jobs-said.ts';
import { LiveOnly } from '../parts/not-kept.tsx';
import { useNow } from '../parts/now.ts';
import { Page } from '../parts/page.tsx';
import { useShared } from '../parts/reach.tsx';
import { said } from '../parts/reach-said.ts';
import { Gone, NeedsConnection } from '../parts/state.tsx';
import { count } from '../parts/words.ts';
import { UNSURE, clashSaid } from '../parts/checked-said.ts';
import { useClashes } from './ask/clashes.ts';
import { approveAll, inSight, type Came } from './ask/together.ts';
import { isVote } from './ask/votes.ts';
import { glyphFor, linesOf } from './jobs-left.ts';

const LIST = '/settings/jobs', LONG = 1000, NAME = 60, at = (id: string) => `${LIST}/${id}`, Next = () => <Glyph name="next" />;
const again = () => refresh((n) => n === 'jobs.list'), useJobs = () => useRoute('jobs.list', {}, { keep: false });
/** Those that could be given one. */
export function useThose() { const { now } = useNow(), r = useRoute('access.list', {}); return { of: r, all: r.data?.access ?? [], able: (r.data?.access ?? []).filter((w) => mayHave(w, now)) }; }
export default function Jobs({ params, query }: ScreenProps) {
  return params.run ? <Left key={params.run} run={params.run} /> : params.job ? <Reading key={params.job + (query.to ?? '')} id={params.job} start={query.start} to={query.to} /> : params.id ? <One key={params.id} id={params.id} /> : <Mine />;
}
/** One of them being done to something, and a word once it is. */
function useDo() { const doing = useDoing(); return { doing, off: !!doing.busy || !online.value, run: (f: () => Promise<unknown>, then?: () => void, name?: string) => void doing.run(async () => { await f(); await again(); then?.(); }, name) }; }
const Foot = ({ of }: { of: ReturnType<typeof useDoing> }) => <><Trouble of={of.error} /><NeedsConnection>Changing this needs a connection.</NeedsConnection></>;

/* ---- all of them ---- */
function Mine() {
  useTitle('Jobs'); const all = useJobs(), clock = useNow();
  return <Detail title="Jobs" lead="What assistants do while you’re away"><LiveOnly of={all} what="Your jobs" lines={4}>{({ jobs }) => {
    const waits = jobs.filter((j) => j.state === 'waiting'), mine = jobs.filter((j) => j.state !== 'waiting'), again = mine.filter((j) => j.back && j.app), back = [...new Set(again.map((j) => j.app!.id))].map((id) => again.filter((j) => j.app!.id === id));
    return <Stack gap={5}>
      {back.map((of) => <Back key={of[0]!.app!.id} of={of} />)}
      {waits.length > 0 && <div><Label>Suggested</Label><Rows>{waits.map((j) => <Row key={j.id} wrap lead={<AppMark name={j.by?.name ?? '?'} known={j.by?.known} />} title={j.name} detail={`${whenSaid(j)}. ${calledSaid(j.by ?? { name: 'An assistant', known: true })} suggested it. Read it first`} end={<Next />} href={`/ask/job/${j.id}`} />)}</Rows></div>}
      {mine.length > 0 && <div><Label>Yours</Label><Rows>{mine.map((j) => <Row key={j.id} wrap lead={<AppMark name={j.app?.name ?? '?'} known={j.app?.known} />} title={j.name} detail={`${whenSaid(j)}. ${standsSaid(j, clock)}`} end={<Next />} href={at(j.id)} />)}</Rows></div>}
      <div><Label>{mine.length ? 'More you could add' : 'Some to start from'}</Label><Rows>
        {STARTS.filter((s) => !mine.some((j) => j.name === s.name)).map((s) => <Thing key={s.id} wrap glyph={s.glyph} title={s.name} detail={s.detail} end={<Button href={`/ask/job/new?start=${s.id}`} label={`Add ${s.name}`}>Add</Button>} />)}
        <Thing glyph="edit" title="Write your own" end={<Next />} href="/ask/job/new" /></Rows></div>
      <Text size={2} tone="mut">They run in your assistant, on its plan. Claude needs a paid one for this. InFlite never does them itself, and costs nothing.</Text></Stack>;
  }}</LiveOnly></Detail>;
}
/** The same assistant is connected again. Nothing of its starts until they say so here. */
function Back({ of }: { of: Job[] }) {
  const app = of[0]!.app!, [on, tick] = useState(() => of.map((j) => j.id)), [later, leave] = useState(false), { doing, off, run } = useDo(), n = on.length, one = of.length === 1; if (later) return null;
  // (each is given to it by itself. One that couldn't be is still there, and still stopped)
  const yes = () => run(async () => { try { for (const id of on) await call('jobs.give', { params: { id }, body: { access: app.id } }); } finally { void again(); } }, () => say(`${app.name} can carry on`));
  return <Stack gap={3}><Card title={`Let it carry on with ${count(of.length, 'job')}?`}>{`${calledSaid(app)} is back. Its ${one ? 'job' : 'jobs'} stopped while it couldn’t get in.`}</Card>
    <Rows>{of.map((j) => <ReachTick key={j.id} label={j.name} detail={whenSaid(j)} on={on.includes(j.id)} onChange={(x) => tick(x ? [...on, j.id] : on.filter((i) => i !== j.id))} />)}</Rows>
    <Button kind="go" wide disabled={off || !n} onClick={yes}>{`Carry on with ${n || 'none'}`}</Button><Button wide disabled={!!doing.busy} onClick={() => leave(true)}>Not now</Button><Foot of={doing} />
    <Text size={2} tone="mut">{`${one ? 'It’s' : 'They’re'} kept in Jobs either way, and you can give ${one ? 'it' : 'them'} to another assistant.`}</Text></Stack>;
}

/* ---- when it's for ---- */
type Words = Pick<Job, 'name' | 'say' | 'days' | 'at'>;
export function When({ of, clock, onClose, onDone, doing }: { of: Words; clock: string | null; onClose: () => void; onDone: (to: Pick<Words, 'days' | 'at'>) => void; doing?: ReturnType<typeof useDoing> }) {
  const [days, pick] = useState(of.days), [time, set] = useState(of.at), ready = days.length > 0 && !!time;
  return <Sheet of="" title="When" onClose={onClose} footer={<Button kind="go" disabled={!ready || !!doing?.busy} onClick={() => onDone({ days: [...days].sort((a, b) => a - b), at: time })}>Done</Button>}><Stack><Line gap={2}>{DAYS.map((name, i) => <Button key={name} pressed={days.includes(i + 1)} onClick={() => pick(days.includes(i + 1) ? days.filter((d) => d !== i + 1) : [...days, i + 1])}>{name}</Button>)}</Line>
    <Field label="At" type="time" value={time} onInput={set} hint={clock ? `This job goes by ${clock}.` : undefined} />{ready && <Text size={2} tone="mut" live>{`${everySaid(days)}, ${time}`}</Text>}{doing && <Foot of={doing} />}</Stack></Sheet>;
}
const Nothing = ({ own }: { own?: Way }) => <Card title="It changes nothing by itself"><>What it finds is left for you, to keep or not. While it’s doing a job, that’s so even if it may do your own things at once.
  {own && <><br /><br />{`InFlite only knows it’s a job if ${own.name} says so as it starts. To be certain, leave ${own.name} on “Asks you first” in `}<a href={`/settings/access/${encodeURIComponent(own.id)}`}>What can get in</a>.</>}</></Card>;

/* ---- reading one, before it's theirs or somebody else's to do ---- */
/** Three ways here: one an assistant suggested, one of theirs being given to an assistant (`to`), and a new one. Each shows every word, and nothing begins without a yes. */
function Reading({ id, start, to }: { id: string; start?: string; to?: string }) {
  const all = useJobs(), here = all.data?.jobs.find((j) => j.id === id), [had, keep] = useState<Job | null>(null), j = here ?? had, fresh = id === 'new'; if (here && !had) keep(here);
  if (fresh) { const s = STARTS.find((x) => x.id === start); return <Asked key={start ?? ''} from={s ? { ...s, days: [...s.days] } : { name: '', say: '', days: [7], at: '18:00' }} to={to} title={s?.name ?? 'Write your own'} />; }
  // (what's been shown stays while it's being answered, which takes it off the list)
  if (had && (had.state === 'waiting' || to)) return <Asked job={had} from={had} to={to} title={had.name} />;
  if (j) return j.state === 'waiting' || to ? null : <Page title="You’ve said yes to this" lead={`“${j.name}” is one of your jobs. You can change it or stop it there.`} actions={<Button kind="go" wide href={at(j.id)}>See this job</Button>} />;
  if (all.data) return <Page title="This job isn’t here" lead="You may have answered it, its seven days may be up, or it was for somebody else." actions={<Button kind="go" wide href={LIST}>See your jobs</Button>} />;
  return <Page title="A job"><LiveOnly of={all} what="This job" lines={3}>{() => null}</LiveOnly></Page>;
}
/** What's on the page where every word of one is read, and what yes and no to it do. */
export interface AskedJob { job?: Job; from: Words; to?: string; title: string }
export function useAskedJob({ job: j, from, to }: AskedJob) {
  const { now, zone } = useNow(), those = useThose(), spaces = useShared(), waiting = j?.state === 'waiting', { doing, off, run } = useDo(), [w, set] = useState<Words>({ name: from.name, say: from.say, days: from.days, at: from.at }), [when, open] = useState(false), [picked, pick] = useState(to ?? '');
  // (the one that suggested it is the one it's for, until they give it to another)
  const wants = waiting ? j.app?.id ?? '' : picked, able = those.able, it = waiting ? those.all.find((x) => x.id === wants) : able.find((x) => x.id === wants) ?? able[0], on = it && mayHave(it, now), name = it ? calledSaid({ name: it.name, known: !!it.known }) : j?.app && waiting ? calledSaid(j.app) : null, by = j?.by, called = name ?? 'An assistant';
  const written = by && calledSaid(by), r = it?.reach && said(it.reach, spaces.spaces, { now, zone }), clock = j ? clockSaid(j.zone, zone) : null, body = { name: w.name.trim(), say: w.say.trim(), days: w.days, at: w.at }, whole = !!body.name && !!body.say, [mine] = useState(() => j?.id ?? `job_${crypto.randomUUID()}`);
  // (whatever's changed is kept first, so that what begins is what's on this page. One of their own begins only once it's been given to an assistant)
  const yes = () => run(async () => {
    if (!waiting) { await call('jobs.set', { params: { id: mine }, body }); await call('jobs.give', { params: { id: mine }, body: { access: it!.id } }); return; }
    if (w.days.join() !== from.days.join() || w.at !== from.at) await call('jobs.set', { params: { id: mine }, body }); await call('jobs.answer', { params: { id: mine }, body: { yes: true, say: body.say } });
  }, () => { go(at(mine), { replace: true }); }, 'yes');
  const no = () => { if (!waiting) { go(j ? at(j.id) : LIST, { replace: true }); return; } run(() => call('jobs.answer', { params: { id: mine }, body: { yes: false } }), () => { go(LIST, { replace: true }); say('It won’t be done'); }, 'no'); };
  return { those, doing, off, w, set, when, open, pick, waiting, able, it, on, name, by, called, written, r, clock, whole, yes, no };
}
function Asked(its: AskedJob) {
  const { job: j, from, title } = its, { those, doing, off, w, set, when, open, pick, waiting, able, it, on, name, by, called, written, r, clock, whole, yes, no } = useAskedJob(its);
  return <Page title={title} hello={name && it ? <Asker name={it.name} known={!!it.known} title={title} /> : undefined} lead={name ? `A job for ${name}` : 'A job for an assistant'}><Stack>
    {by?.mailed && <Heed>{`${by.known ? by.name : 'What wrote this'} has been able to read Mail, so this could have come from an email.`}</Heed>}
    {it && !it.known && <Heed>{`InFlite can’t check who made this assistant. ${name} is only what it calls itself.`}</Heed>}
    {!j && !named(from) && <Field label="What it’s called" maxLength={NAME} value={w.name} onInput={(name) => set({ ...w, name })} />}
    <Field label={written ? `What to do. ${written} wrote this. Change anything you like.` : 'What to do. Change anything you like.'} rows={Math.min(16, Math.max(4, from.say.split('\n').length + Math.ceil(from.say.length / 38)))} maxLength={LONG} value={w.say} onInput={(x) => set({ ...w, say: x })} />
    {!waiting && able.length > 1 && <Select label="Which assistant does it" value={it?.id ?? ''} onChange={pick} options={able.map((x) => ({ value: x.id, label: calledSaid({ name: x.name, known: !!x.known }) }))} />}
    <Rows><Thing wrap glyph="clock" title="When" detail={`${everySaid(w.days)}, ${w.at}${clock ? ` ${clock}` : ''}`} end={<Next />} onOpen={() => open(true)} />
      {it && r && <Thing wrap glyph="eye" title="It can see" detail={`What ${it.name} can see now, and no more: ${r.see.charAt(0).toLowerCase()}${r.see.slice(1)}. ${r.whose}`} end={<Next />} href={`/settings/access/${encodeURIComponent(it.id)}`} />}</Rows>
    <Nothing own={it?.reach?.acts === 'own' ? it : undefined} />
    {those.of.data && !waiting && !able.length && <Heed>None of your assistants can do this yet. <a href="/settings/assistants">Connect one</a>, and let it put changes forward.</Heed>}
    {those.of.data && waiting && !on && <Heed>{`${called} isn’t connected now. If you add this, it’s stopped until you give it to one that is.`}</Heed>}
    <Stack gap={2}><Button kind="go" wide disabled={off || !whole || !waiting && !on} onClick={yes}>{doing.busy === 'yes' ? 'Adding it' : j && !waiting ? `Give it to ${called}` : 'Add it'}</Button><Button wide disabled={!!doing.busy || waiting && off} onClick={no}>Don’t</Button></Stack><Foot of={doing} /></Stack>
    {when && <When of={w} clock={clock} onClose={() => open(false)} onDone={(x) => { set({ ...w, ...x }); open(false); }} />}</Page>;
}
/** One of the three has its name already. */
export const named = (w: Words) => STARTS.some((s) => s.name === w.name);

/* ---- one of theirs ---- */
function One({ id }: { id: string }) {
  const all = useJobs(), j = all.data?.jobs.find((x) => x.id === id && x.state !== 'waiting'); useTitle(j?.name ?? null);
  return <LiveOnly of={all} what="This job" lines={4}>{() => j ? <Its of={j} /> : <Gone what="That job" href={LIST} back="See your jobs" why="You may have stopped it." />}</LiveOnly>;
}
function Its({ of: j }: { of: Job }) {
  const { now, zone } = useNow(), those = useThose(), [open, set] = useState<'when' | 'words' | 'who' | 'stop' | null>(null), [tell, retell] = useState(false), shut = () => set(null), { doing, off, run } = useDo(), name = j.app ? calledSaid(j.app) : 'your assistant', on = j.state === 'on', missed = on ? missedSaid(j, now) : null, first = on && !j.runs.length && !missed, clock = clockSaid(j.zone, zone), it = those.all.find((x) => x.id === j.app?.id);
  const put = (to: Partial<Words>) => run(() => call('jobs.set', { params: { id: j.id }, body: { name: j.name, say: j.say, days: j.days, at: j.at, ...to } }), () => { shut(); if (to.days) retell(on); say('Changed'); }), line = lineFor(j, zone), others = those.able.filter((x) => !on || x.id !== j.app?.id);
  return <Detail title={j.name} lead={first ? `One more step, in ${name}` : !on ? j.app ? `Stopped. It was a job for ${name}` : 'No assistant is doing it yet' : `A job for ${name}`}><Stack>
    {!on && <><Heed>{j.back ? `${name} is connected again. Nothing starts until you say so.` : j.app ? `${name} was disconnected or paused, so this stopped. It’s kept as it was.` : 'Give it to one of your assistants, and it can begin.'}</Heed>{j.back && <Button kind="go" wide disabled={off} onClick={() => run(() => call('jobs.give', { params: { id: j.id }, body: { access: j.app!.id } }), () => say(`${j.app!.name} can carry on`))}>{`Let ${name} carry on`}</Button>}</>}
    {missed && <><Heed>{missed}</Heed><Card>{`${name} starts this, so InFlite can’t. It may have been turned off there, or be waiting for you to answer something.`}</Card><CopyLine key={line} words={line} label={`Copy it for ${name} again`} /></>}
    {(first || tell && !missed) && <><Card>{first ? `${name} keeps the clock, so it has to know too. Say this to it, or paste it into a new scheduled task:` : `${name} keeps the clock, so tell it about the new time, and turn off the old one there:`}<CopyLine key={line} words={line} /></Card>
      {first && <Text size={2} tone="mut">{`InFlite shows it as ready once ${name} has run it for the first time.`}</Text>}{first && <Card title="Let it use InFlite without asking">{`If ${name} is set to ask before each use of InFlite, the job can stop and wait for you. You choose that in ${name}.`}</Card>}</>}
    <Rows><Thing wrap glyph="clock" title="When" detail={`${everySaid(j.days)}, ${j.at}${clock ? ` ${clock}` : ''}`} end={<Next />} onOpen={() => set('when')} /><Thing wrap glyph="edit" title="What to do" detail={j.say} end={<Next />} onOpen={() => set('words')} />
      {on && it && <Thing wrap glyph="eye" title="It can see" detail={`What ${it.name} can see now, and no more`} end={<Next />} href={`/settings/access/${encodeURIComponent(it.id)}`} />}<Thing wrap glyph="people" title="Who does it" detail={on ? name : 'Choose an assistant'} end={<Next />} onOpen={() => set('who')} /></Rows>
    {j.runs.length > 0 && <div><Label>{missed ? 'Before that' : 'What came of it'}</Label><Rows>{j.runs.map((r) => <Thing key={r.id} wrap glyph={r.ended ? 'check' : 'clock'} title={ranSaid(r, zone)} detail={cameSaid(r)} {...(r.ended && (r.put || r.note) ? { href: `/ask/left/${r.id}`, end: <Next /> } : {})} />)}</Rows></div>}
    {it?.reach?.acts === 'own' && <Nothing own={it} />}<Button kind="bad" wide onClick={() => set('stop')}>Stop this job</Button>{!open && <Foot of={doing} />}</Stack>
    {open === 'when' ? <When of={j} clock={clock} onClose={shut} onDone={put} doing={doing} /> : open === 'words' ? <Say of={j} onClose={shut} onDone={(x) => put({ say: x })} doing={doing} off={off} />
      : open === 'who' ? <Who of={j} others={others} onClose={shut} />
        : open === 'stop' && <Sheet of="" title={`Stop “${j.name}”?`} onClose={shut} footer={<><Button onClick={shut}>Keep it</Button><Button kind="bad" disabled={off} onClick={() => run(() => call('jobs.end', { params: { id: j.id } }), () => { go(LIST, { replace: true }); say('Stopped'); })}>Stop it</Button></>}><Stack><Text>{`It’s taken off your list, and ${name} can’t start it again. ${on ? `Turn it off in ${name} too, or it’ll go on trying.` : ''}`}</Text><Foot of={doing} /></Stack></Sheet>}</Detail>;
}
/** Who else could do it. Pressing one leads to the page where all of it's read again, and nothing's given until they say so there. */
export function Who({ of: j, others, onClose }: { of: Job; others: Way[]; onClose: () => void }) {
  return <Sheet of="" title="Who does it" onClose={onClose} footer={<Button onClick={onClose}>Close</Button>}><Stack>{others.length ? <><Text>You’ll read the job again first, with what that one can see.</Text><Rows>{others.map((x) => <Row key={x.id} wrap lead={<AppMark name={x.name} known={!!x.known} />} title={calledSaid({ name: x.name, known: !!x.known })} detail={x.id === j.app?.id ? 'It had this before' : undefined} end={<Next />} href={`/ask/job/${j.id}?to=${encodeURIComponent(x.id)}`} />)}</Rows></> : <Text>{j.state === 'on' ? 'It’s the only assistant you have that can.' : 'None of your assistants can do this yet.'}</Text>}<Button href="/settings/assistants" wide>Connect another</Button></Stack></Sheet>;
}
export function Say({ of, onClose, onDone, doing, off }: { of: Job; onClose: () => void; onDone: (say: string) => void; doing: ReturnType<typeof useDoing>; off: boolean }) {
  const [words, set] = useState(of.say); return <Sheet of="" title="What to do" onClose={onClose} footer={<Button kind="go" disabled={off || !words.trim()} onClick={() => onDone(words.trim())}>Save</Button>}><Stack>{of.by && <Text size={2} tone="mut">{`${calledSaid(of.by)} wrote this first.${of.by.mailed ? ' It has been able to read Mail, so it could have come from an email.' : ''}`}</Text>}<Field label="What to do" rows={8} maxLength={LONG} value={words} onInput={set} /><Foot of={doing} /></Stack></Sheet>;
}

/* ---- what one left ---- */
/** What one left, which of it is ticked, and what keeping it does. `came`: what's been kept on this page. */
export function useLeft(id: string) {
  const jobs = useJobs(), plans = useRoute('plans.list', {}, { hold: true }), clock = useNow(), j = jobs.data?.jobs.find((x) => x.runs.some((r) => r.id === id)), r = j?.runs.find((x) => x.id === id), its = plans.data?.plans.filter((p) => p.run === id), left = its?.filter((p) => p.state === 'proposed') ?? [], /** who one of these is put to is chosen on its own page */ votes = left.filter(isVote), open = left.filter((p) => !isVote(p)), hidden = useClashes(open.filter((p) => p.from)), [unticked, leave] = useState<string[]>([]), shown = useRef<string[] | null>(null), [gave, had] = useState<Came[] | null>(null), seen = gave && inSight(gave), /** (where all of it's been locked since, it isn't that nothing was kept: the page goes by what the job says) */ came = gave?.length && !seen!.length ? null : seen, { doing, off: cut, run } = useDo();
  const app = j?.app && r ? calledSaid(j.app) : its?.find((p) => p.from)?.from?.name, whose = app ?? 'The assistant', title = 'Left for you', lines = linesOf(open, clock), off = leftOff(lines, shown.current, unticked), on = lines.filter((l) => !l.over && !off.includes(l.id)), lead = byLine({ name: j?.name, app }, r ?? (its?.[0] && { started: its[0].created }), clock), last = { href: j ? at(j.id) : LIST, said: j ? 'See this job' : 'See your jobs' };
  if (!shown.current && jobs.data && plans.data && (lines.length || !plans.stale)) shown.current = lines.map((l) => l.id);
  const renew = () => refresh((_, s) => s === 'core');
  // (each is done as any plan is, one after another. One with nothing kept in it is turned down whole, and what couldn't be done says why)
  const keep = () => run(async () => { const now = await approveAll(open, (p, s) => on.some((l) => l.id === `${p.id}/${s}`), approving, (e) => failed(e).message); for (const p of open) if (!on.some((l) => l.id.startsWith(`${p.id}/`))) await call('plans.dismiss', { params: { id: p.id } }); had(now); await renew(); }, undefined, 'keep');
  const none = () => run(async () => { for (const p of open) await call('plans.dismiss', { params: { id: p.id } }); had([]); await renew(); }, undefined, 'none');
  // (one that couldn't be put back has said why, and is still there to be)
  const back = () => { const not: Came[] = []; run(async () => { for (const c of came ?? []) if (c.plan && !await undoPlan(c.id, { quiet: true })) not.push(c); had((was) => (was ?? []).filter((c) => not.includes(c) || !came?.includes(c))); await renew(); }, () => { if (!not.length) say('Put back'); }, 'back'); };
  // (what one of these runs into that the assistant can't see, said while it's ticked)
  const heeds = open.flatMap((p) => (hidden.of[p.id] ?? []).flatMap((x) => on.some((l) => l.id === `${p.id}/${x.step}`) ? [{ id: `${p.id}/${x.step}/${x.start}`, text: clashSaid(x, p.steps, p.from!.name, clock) }] : []));
  const tick = (l: string, x: boolean) => { shown.current = lines.map((o) => o.id); leave(kept(lines.filter((o) => !o.over), off, l, x)); };
  return { jobs, plans, r, its, votes, open, hidden, came, doing, cut, whose, title, lines, on, lead, last, keep, none, back, heeds, tick };
}
function Left({ run: id }: { run: string }) {
  const { jobs, plans, r, its, votes, open, hidden, came, doing, cut, whose, title, lines, on, lead, last, keep, none, back, heeds, tick } = useLeft(id);
  const asks = votes.length > 0 && <div><Label>{votes.length === 1 ? 'A vote to look at' : 'Votes to look at'}</Label><Rows>{votes.map((p) => <Thing key={p.id} wrap glyph="people" title={`“${p.steps[0]!.item?.title ?? p.title}”`} detail={p.steps[0]!.say} end={<Next />} href={`/ask/plan/${p.id}`} />)}</Rows></div>;
  const into = heeds.map((x) => <Heed key={x.id}>{x.text}</Heed>);
  const note = r?.note && <Card title={`${whose}’s note`}>{`“${r.note}”`}</Card>;
  if (came) { const did = came.reduce((n, c) => n + (c.plan?.results.filter((x) => x.ok).length ?? 0), 0), not = came.flatMap((c) => c.wrong); return <Page title={did ? `Kept ${did}` : 'Nothing was kept'} lead={did ? 'They’re done, and in InFlite now.' : 'Nothing has changed.'} actions={<><Button kind="go" wide href="/">Open Today</Button>{did > 0 && <Button wide disabled={cut} onClick={back}>{doing.busy === 'back' ? 'Putting it back' : 'Undo'}</Button>}<Button wide href={last.href}>{last.said}</Button></>}><Stack>{not.length > 0 && <Banner tone="bad">{not.map((x) => <span key={x}>{x}<br /></span>)}</Banner>}{asks}<Foot of={doing} /></Stack></Page>; }
  if (!jobs.data || !plans.data) return <Page title={title}>{jobs.data ? <LiveOnly of={plans} what="What was left" lines={3}>{() => null}</LiveOnly> : <LiveOnly of={jobs} what="What was left" lines={3}>{() => null}</LiveOnly>}</Page>;
  if (!r && !its?.length) return <Page title="Nothing’s here" lead="What a job leaves is kept for 30 days, and this may have been for somebody else." actions={<Button kind="go" wide href={LIST}>See your jobs</Button>} />;
  if (!open.length && asks) return <Page title={title} lead={lead}><Stack>{asks}{note}</Stack></Page>;
  if (!open.length) return <Page title={title} lead={lead} actions={<Button kind="go" wide href={last.href}>{last.said}</Button>}><Stack><Text>{!r?.put ? 'It left nothing for you to answer.' : `You’ve answered ${r.put === 1 ? 'this' : 'these'}. You kept ${r.kept || 'none'}${r.kept ? ` of ${r.put}` : ''}.`}</Text>{note}</Stack></Page>;
  return <Page title={title} lead={lead}><Stack>{into}{hidden.unsure && <Heed>{UNSURE}</Heed>}
    <Rows>{lines.map((l) => { const { title: label, detail } = halves(l.step.say); return <ReachTick key={l.id} tile glyph={glyphFor(l.step)} label={label} detail={l.over ? `${detail ? `${detail}. ` : ''}The time for this has gone` : detail} on={on.includes(l)} disabled={l.over || !!doing.busy} onChange={(x) => tick(l.id, x)} />; })}</Rows>{asks}{note}
    <Stack gap={2}><Button kind="go" wide disabled={cut || !on.length} onClick={keep}>{doing.busy === 'keep' ? 'Keeping them' : `Keep ${on.length}`}</Button><Button wide disabled={cut} onClick={none}>Keep none</Button></Stack><Foot of={doing} />
    <Text size={2} tone="mut">{`InFlite wrote these lines itself, from what each would do. ${r?.note ? `The note is ${whose}’s own words.` : ''}`}</Text></Stack></Page>;
}
