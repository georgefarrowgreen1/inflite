// How InFlite is running, for whoever runs it: what needs them, what was given up on, reports, and each part. Its words are in
// ../../parts/running.ts. It says what and when, and never whose: a name is only on a report, from someone who chose to send it.
import { useState } from 'preact/hooks';
import { Avatar, Banner, Button, Empty, Facts, Field, Fold, Grid, Label, Message, Row, Rows, Sheet, Stack, StateMark, Text, Thing, Tile, Verdict, Waiting, Written, say } from '@inflite/ui';
import { call, failed, me, online, refresh, useRoute, type Read } from '../../data.ts';
import type { Section, Told } from '../settings.tsx';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { faceOf } from '../../parts/faces.ts';
import { useNow } from '../../parts/now.ts';
import { briefly, checksOf, copied, fromChats, fromPeople, inTurn, jobsOf, latelyOf, needsOf, partsOf, reportSaid, runningSaid, verdictOf, type Need, type Report, type Standing } from '../../parts/running.ts';
import { whenSaid } from '../../parts/said.ts';
import { NeedsConnection, Older } from '../../parts/state.tsx';
import { cap } from '../../parts/words.ts';

/* ---- where reports come from ---- */
/** Somewhere people report things. Another is one more of these in SOURCES, and it's drawn with the rest. */
export interface Source { /** begins a sentence: "Reports of problems and people" */ name: string; read: Read<unknown>; /** those that are done, or those that aren't, as they were asked for */ all: Report[] | undefined; close(id: string, answer: string): Promise<unknown>; /** whoever sent it can be sent a few words back */ answers: boolean }
type From = (on: boolean, done: boolean) => Source;
const KEEP = { keep: false, fresh: 60e3 };
const inFlite: From = (on, done) => {
  const read = useRoute('report.list', on ? { query: { state: done ? 'closed' : 'open' } } : null, KEEP);
  return { name: 'Reports of problems and people', read, all: read.data?.reports.map(fromPeople), answers: true, close: async (id, answer) => { try { await call('report.close', { params: { id }, body: { answer: answer.trim() || undefined } }); } finally { await refresh((n) => n === 'report.list'); } } };
};
/** Someone reported from a chat. They come as one list, those that aren't done first and only so much at a time, so it's read again after each. */
const chats: From = (on, done) => {
  const read = useRoute('chat.reports', on ? {} : null, KEEP);
  return { name: 'Reports from chats', read, all: read.data?.reports.map(fromChats).filter((r) => r.done === done), answers: false, close: async (id) => { try { await call('chat.report.done', { params: { id } }); } finally { await refresh((n) => n === 'chat.reports'); } } };
};
/** (always all of them, in this order, as each asks for its own) */
const SOURCES: readonly From[] = [inFlite, chats];
export const useReports = (on: boolean, done = false) => SOURCES.map((from) => from(on, done));

/* ---- in Settings' list ---- */
export const useLook = (on: boolean, every?: number) => useRoute('owner.look', on ? {} : null, { ...KEEP, every });
/** For its row in Settings. What needs them, or that nothing does: 'Everything’s working'. */
export const useRunning = (on: boolean): Told => {
  const look = useLook(on), from = useReports(on), { zone } = useNow(); if (!on) return null; if (!look.data) return look.error && look.error.code !== 'offline' ? 'Couldn’t be looked at just now' : undefined;
  return runningSaid(needsOf(look.data, { now: look.at, zone }).length, from.reduce((n, s) => n + (s.all?.length ?? 0), 0));
};

/* ---- the page ---- */
const Stood = ({ of: { state, word } }: { of: Standing }) => state === 'needs' ? <Text as="span" size={2} tone="bad" strong>{word ?? 'Needs you'}</Text> : <StateMark state={state} detail={word} />;
const Standings = ({ all }: { all: Standing[] }) => <Rows>{all.map((s) => <Row key={s.name} wrap title={s.name} detail={s.detail} end={<Stood of={s} />} />)}</Rows>;
export const Running: Section | null = () => {
  const look = useLook(true, 60e3), clock = useNow(), [open, set] = useState<Need | null>(null), [lately, all] = useState(false), [numbers, fold] = useState(false), doing = useDoing(), l = look.data;
  if (!l) return <Stack>{look.waiting ? <Waiting label="Opening how it’s running" lines={6} /> : look.error?.code === 'offline' ? <Empty title="You’re offline">How InFlite is running can only be seen as it is now. Connect to see it.</Empty>
    : look.error && <Empty title="InFlite couldn’t look at itself" action={<Button onClick={() => { void look.refresh(); }}>Try again</Button>}>{`${look.error.message} The check from outside is in GitHub Actions.`}</Empty>}{!look.waiting && online.value && <Reports />}</Stack>;
  // (what's old enough to be wrong is worked out from when it was looked at: with no connection, that isn't now)
  const needs = needsOf(l, { now: look.at, zone: clock.zone }), was = latelyOf(l, clock), few = lately ? was : was.slice(0, 4), jobs = jobsOf(l, clock), checks = checksOf(l, clock);
  const retry = async (of: Need) => { const r = await doing.run(() => each(of, tryAgain), of.key); if (r.ok) say(r.got ? TRYING : DEALT); };
  // (a sheet follows what it's about, which may change while it's open. Once that's no longer here it's as it was, until it's shut)
  const now = open && (needs.find((n) => n.key === open.key) ?? open);
  return <Stack>{look.error?.code !== 'offline' && <Older of={look} />}<Verdict {...verdictOf(l, needs, look.at, clock)} />
    {needs.length > 0 && <div><Label>Needs you</Label><Rows>{needs.map((n) => <Thing key={n.key} wrap glyph={n.glyph} title={n.title} detail={n.detail} onOpen={() => set(n)} end={n.jobs && <Button disabled={!!doing.busy || !online.value} label={`Try again: ${n.title}`} onClick={() => { void retry(n); }}>{doing.busy === n.key ? 'Trying' : 'Try again'}</Button>} />)}</Rows></div>}
    <Trouble of={doing.error} /><NeedsConnection>This is how it was when InFlite last looked. Doing anything about it needs a connection.</NeedsConnection>
    <Reports />
    <Grid><div><Label>Each part</Label><Standings all={partsOf(l)} /><Button kind="plain" disabled={!!doing.busy || !online.value} label="Look again at each part" onClick={() => { void doing.run(look.refresh, 'look'); }}>{doing.busy === 'look' ? 'Looking' : 'Look again'}</Button></div>
      {jobs.length + checks.length > 0 && <Stack>{jobs.length > 0 && <div><Label>Jobs</Label><Standings all={jobs} /></div>}{checks.length > 0 && <div><Label>Checks</Label><Standings all={checks} /></div>}</Stack>}</Grid>
    {was.length > 0 && <div><Label>Lately</Label><Rows>{few.map((x, i) => <Row key={i} wrap title={x.title} detail={x.detail} />)}</Rows>{few.length < was.length && <Button kind="plain" onClick={() => all(true)}>{`Show all ${was.length}`}</Button>}</div>}
    {l.numbers.length > 0 && <Fold label="In numbers" open={numbers} onToggle={fold}><Rows>{l.numbers.map((n) => <Row key={n.label} wrap title={n.label} end={<Text as="span" size={3} num>{n.n.toLocaleString('en-GB')}</Text>} />)}</Rows></Fold>}
    {now && (now.older ? <Gone n={now.older} onClose={() => set(null)} /> : <One of={now} onClose={() => set(null)} />)}</Stack>;
};
export const again = () => refresh((n) => n === 'owner.look'), tryAgain = (id: string) => call('owner.retry', { params: { id } });
export const TRYING = 'It’s being tried again. If it can’t be done it’ll be back here', DEALT = 'That had been dealt with already';
/** Does it to everything that was given up on together. What's gone already, as when it was done on another device, is no trouble, and one that can't be done doesn't stop the rest. Gives how many it did. */
export async function each(of: Need, go: (id: string) => Promise<unknown>) {
  let cannot: unknown, n = 0; try { for (const id of of.jobs ?? []) await go(id).then(() => { n++; }, (e: unknown) => { const { code } = failed(e); if (code === 'cannot') cannot = e; else if (code !== 'not_found') throw e; }); } finally { await again(); } if (cannot) throw cannot; return n;
}
async function copy(text: string, without = '') { try { await navigator.clipboard.writeText(text); say(`Copied${without}`); } catch { say('This browser won’t copy it. Choose the words here, and copy them'); } }

/** One thing that needs them: all that's known of it, and what can be done. */
export function One({ of, onClose }: { of: Need; onClose: () => void }) {
  const doing = useDoing(), off = !!doing.busy || !online.value, go = (what: string, said: string, act: (id: string) => Promise<unknown>) => { void doing.run(() => each(of, act), what).then((r) => { if (r.ok) { onClose(); say(r.got ? said : DEALT); } }); };
  return <Sheet of="" title={of.title} onClose={onClose} footer={of.jobs ? <><Button disabled={off} onClick={() => go('drop', 'It’s been let go', (id) => call('owner.drop', { params: { id } }))}>{doing.busy === 'drop' ? 'Letting it go' : 'Let it go'}</Button><Button kind="go" disabled={off} onClick={() => go('retry', TRYING, tryAgain)}>{doing.busy === 'retry' ? 'Trying' : 'Try again'}</Button></>
    : <Button kind="go" onClick={() => { void copy([of.title, of.detail, ...of.facts.map(([k, v]) => `${k}: ${v}`)].join('\n')); }}>Copy</Button>}>
    <Text>{of.detail}</Text>{of.facts.length > 0 && <Facts items={of.facts} />}<Text size={2} tone="mut">{of.jobs ? `Try again once whatever it needed is back. If you let it go it’s never done, and whoever ${of.jobs.length === 1 ? 'it was' : 'they were'} for isn’t told.` : of.todo}</Text><Trouble of={doing.error} /><NeedsConnection /></Sheet>;
}
/** Older accounts that weren't there, too many at once to be believed without being asked about, and then once more. It's `n` that's agreed to: if that changes meanwhile, it's asked from the beginning. */
export function Gone({ n, onClose }: { n: number; onClose: () => void }) {
  const [agreed, set] = useState(0), sure = agreed === n, doing = useDoing();
  const agree = async () => { if ((await doing.run(async () => { try { await call('older.agree', { body: { n } }); } finally { await again(); } })).ok) { onClose(); say('That’s written down. Everything they have here stays'); } };
  return <Sheet of="" title={sure ? `Have all ${n} really gone?` : `${n} people’s older accounts weren’t there`} onClose={onClose} footer={sure ? <><Button onClick={() => { doing.clear(); set(0); }}>Go back</Button><Button kind="bad" disabled={!!doing.busy || !online.value} onClick={() => { void agree(); }}>{doing.busy ? 'Looking once more' : `Yes, all ${n} have gone`}</Button></>
    : <><Button kind="bad" onClick={() => { doing.clear(); set(n); }}>They’ve been deleted</Button><Button kind="go" onClick={onClose}>Look again tomorrow</Button></>}>
    {sure ? <Text>InFlite looks for them once more first. Then what they have in the older InFlite isn’t shown here any more, and each of them is told. What they have here stays.</Text>
      : <><Text>{`When InFlite last looked in the older one, it couldn’t find these ${n}. That’s too many at once to believe without asking you, so nothing’s been changed for them.`}</Text><Text tone="mut">If the older InFlite is having trouble, leave this. They’re looked for again each night, and it goes from here by itself once they’re found.</Text></>}<Trouble of={doing.error} /><NeedsConnection /></Sheet>;
}

/* ---- reports ---- */
/** Those that couldn't be read. With no connection, what was read before is still the best there is, and the page has said so. */
export const lostOf = (from: Source[]) => from.filter(({ read, all }) => read.error && !read.waiting && !(all && read.error.code === 'offline'));
function Reports() {
  const from = useReports(true), all = inTurn(from), lost = lostOf(from), waits = from.some((s) => s.read.waiting), [done, show] = useState(false), [open, set] = useState<{ of: Report; from: Source } | null>(null), [answers, write] = useState<Record<string, string>>({});
  return <div><Label end={<Button kind="plain" expanded={done} onClick={() => show(!done)}>{done ? 'Hide those done' : 'Those done'}</Button>}>Reports</Label><Stack gap={3}><Listed all={all} onOpen={set} />
    {waits ? <Waiting lines={1} label="Opening reports" /> : !all.length && !lost.length && <Text size={2} tone="mut">None waiting to be read.</Text>}<Lost all={lost} />{done && <Done onOpen={set} />}</Stack>
    {open && <Reading of={open.of} from={open.from} answer={answers[open.of.id] ?? ''} onAnswer={(v) => write({ ...answers, [open.of.id]: v })} onClose={() => set(null)} />}</div>;
}
/** Those that can't be read just now. The rest are shown all the same. */
const Lost = ({ all }: { all: Source[] }) => <>{all.map((s) => <Banner key={s.name} action={<Button label={`Try again: ${s.name}`} onClick={() => { void s.read.refresh(); }}>Try again</Button>}>{`${s.name} couldn’t be read${s.all ? ' again, so these may have changed' : ''}. ${s.read.error!.message}`}</Banner>)}</>;
function Listed({ all, onOpen }: { all: { of: Report; from: Source }[]; onOpen: (r: { of: Report; from: Source }) => void }) {
  const clock = useNow(); return !all.length ? null : <Rows>{all.map((r) => { const { by } = r.of; return <Row key={r.of.id} lead={by ? <Avatar id={by.account} name={by.name} src={faceOf(by.account)} hue={by.account === me.value?.account ? 'navy' : undefined} /> : <Tile glyph="flag" />} wrap title={briefly(r.of.words)} detail={reportSaid(r.of, clock)} onOpen={() => onOpen(r)} />; })}</Rows>;
}
const FEW = 10;
function Done({ onOpen }: { onOpen: (r: { of: Report; from: Source }) => void }) {
  const from = useReports(true, true), all = inTurn(from), lost = lostOf(from), waits = from.some((s) => s.read.waiting), [n, more] = useState(FEW);
  return <><Text size={2} tone="mut">{waits || all.length || lost.length ? 'Done' : 'None are done yet.'}</Text>{waits && <Waiting lines={1} label="Opening those done" />}<Listed all={all.slice(0, n)} onOpen={onOpen} />{all.length > n && <Button wide onClick={() => more(n + 50)}>Show more</Button>}<Lost all={lost} /></>;
}
/** One of them, whole. What's being written back is kept while the page is open, so shutting this loses nothing. */
export function Reading({ of, from, answer, onAnswer, onClose }: { of: Report; from: Source; answer: string; onAnswer: (v: string) => void; onClose: () => void }) {
  const doing = useDoing(), { now, zone } = useNow(), [broke, show] = useState(false), at = (x: string) => cap(whenSaid(x, zone, now)), mine = of.by?.account === me.value?.account, writes = from.answers && !of.done && of.by && !mine;
  const close = async () => { if (!(await doing.run(() => from.close(of.id, writes ? answer : ''))).ok) return; onAnswer(''); onClose(); say(from.answers && of.by && !mine ? `Done. ${of.by.name} has been told` : 'Done'); };
  return <Sheet of="" title={of.kind} onClose={onClose} footer={<><Button onClick={() => { void copy(copied(of), of.by || of.about ? ', without who sent it or who it’s about' : ''); }}>Copy</Button>{!of.done && <Button kind="go" disabled={!!doing.busy || !online.value} onClick={() => { void close(); }}>{writes && answer.trim() ? doing.busy ? 'Sending it' : 'Send and mark it done' : doing.busy ? 'Finishing it' : 'Mark it done'}</Button>}</>}>
    <Written>{of.words}</Written>
    {!!of.said?.length && <div><Label>What was sent with it</Label><Stack gap={2}>{of.said.map((m, i) => <Message key={i} who={m.who} foot={`${m.who}, ${whenSaid(m.at, zone, now)}. ${m.checked ? 'InFlite checked this is what was sent' : 'In their words'}`}>{m.words}</Message>)}</Stack></div>}
    <Facts items={[['From', of.by ? mine ? 'You' : of.by.name : 'Someone who’s left'], ...of.about ? [['About', of.about.name] as [string, string]] : [], ['When', at(of.at)], ...of.facts.map(([k, v]) => [k, v] as [string, string]), ...of.code ? [['Code', of.code] as [string, string]] : [], ...of.answer ? [['What you answered', of.answer, 'long'] as [string, string, 'long']] : []]} />
    {of.broke && <Fold label="What broke" open={broke} onToggle={show}><Written quiet>{of.broke}</Written></Fold>}
    {writes && <Field label={`An answer for ${of.by!.name}, if there’s one`} value={answer} onInput={onAnswer} rows={3} maxLength={500} hint="They’re told it’s been looked at, with or without one." error={doing.error?.field === 'answer' ? doing.error.message : undefined} />}<Trouble of={doing.error} but={['answer']} /><NeedsConnection /></Sheet>;
}
