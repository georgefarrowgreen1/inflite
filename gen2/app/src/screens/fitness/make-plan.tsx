// Making a plan, or changing it, at /fitness/plan/new: a question to a screen, and at the end what the answers come to. What there is to ask
// and what's sent is in plan-draft.ts. Nothing's kept in InFlite until the end; until then it's on this device, so it can be left and come back to.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Banner, Beside, Button, Card, Choice, DayBars, Empty, Field, Grid, Label, Line, ReadChart, Row, Rows, Select, Shape, Stack, Switch, Text, Title, Waiting, say } from '@inflite/ui';
import type { AnswerOf, FitSettings, Fitness, Race } from '@inflite/contract';
import { call, failed, kept, newId, online, refresh, useRoute, type CallFailed } from '../../data.ts';
import { go } from '../../router.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { drawnOf, sizeOf, usedOf } from '../../parts/fit/workout.ts';
import { useNow } from '../../parts/now.ts';
import { Failed, NeedsConnection } from '../../parts/state.tsx';
import { cap, dateName, dayAt, dayShort, weekdayName } from '../../parts/words.ts';
import { AIMS, DAYS, EVERY, FOLLOW, GOALS, KINDS, LEVELS, STARTS, after, alsoSaid, answersOf, before, changing, closeSaid, daysSaid, elsewhere, firstDays, followSaid, following, keptDraft, lacking, newDraft, numbersOf, raceAs, raceBody, raceName, raceSaid, settingsOf, startsFor, stepSaid, weekSaid, weeksOf, weeksSummary, wrongIn, type Phase, type PlanDraft, type Step } from './plan-draft.ts';

// (`draft:` is what's counted before signing out, and what waits for them when a sign-in runs out: packages/client/src/store.ts)
const KEPT = 'draft:plan', raceId = () => `rac_${newId('key')}`; type Preview = AnswerOf<'plan.preview'>;
export default function MakePlan() {
  const of = useRoute('fitness.get', {}), races = useRoute('races.list', {}), f = of.data, all = races.data?.races, bad = !f ? of : !all ? races : null, { today } = useNow(), [had, set] = useState<PlanDraft | null | undefined>(undefined);
  useEffect(() => { void kept.get(KEPT).then((x) => { const d = keptDraft(x, Date.now(), today); set(d); if (x && !d) void kept.set(KEPT, undefined); }, () => set(null)); }, []);
  const inside = bad ? bad.error && !bad.waiting ? <Failed error={bad.error} what="Your plan" onRetry={() => { void bad.refresh(); }} /> : <Waiting lines={6} label="Opening your plan" /> : had === undefined ? <Waiting lines={6} label="Opening your plan" /> : null;
  return inside || !f || !all ? <Stack gap={4}><Head f={f} />{inside}</Stack> : <Making f={f} races={all} had={had ?? null} again={async () => { await Promise.all([of.refresh(), races.refresh()]); }} />;
}
const Head = ({ f, detail }: { f: Fitness | undefined; detail?: string }) => <Title title={f && changing(f.settings, useNow().today) ? 'Change your plan' : 'Make a plan'} detail={detail} back={{ label: 'Back to your plan', href: '/fitness/plan' }} />;

const ASKS: Record<Step, string> = { for: 'What’s it for?', when: 'When can you train?', now: 'Where are you now?', numbers: 'What can you hold for an hour?', lean: 'What should it lean towards?', see: 'See it' };
function Making({ f, races, had, again }: { f: Fitness; races: Race[]; had: PlanDraft | null; again: () => Promise<void> }) {
  const { today, zone, now } = useNow(), [id, another] = useState(raceId), anew = () => newDraft(f, races, { today, now: Date.now(), id }), /* (until something's answered it goes by what InFlite says, which may still be on its way) */ [begun, put] = useState(had), mine = begun ?? anew(), lacks = mine.on === 'see' && lacking(mine, today), d = lacks ? { ...mine, on: lacks } : mine, [old, seen] = useState(!!had), [tried, trying] = useState(false), doing = useDoing(), done = useRef(false), was = useRef(d.on), raced = useRef<{ id: string; had: Race | undefined; revision: number } | null>(null), gave = useRef<{ numbers: string[]; clear: boolean }>({ numbers: [], clear: false });
  const hold = (x: PlanDraft | null) => { void kept.set(KEPT, x ?? undefined); }, set = (p: Partial<PlanDraft>) => { const x = { ...d, ...p, at: Date.now() }; put(x); hold(x); }, to = (on: Step) => { trying(false); seen(false); doing.clear(); set({ on, been: d.been || on === 'see' }); };
  // (each question starts at its top, and when Next has gone the cursor goes to the page it was on)
  useLayoutEffect(() => { if (was.current === d.on) return; was.current = d.on; scrollTo(0, 0); const main = document.querySelector<HTMLElement>('#main'), on = document.activeElement; main?.parentElement?.scrollTo(0, 0); if (!on || on === document.body) main?.focus({ preventScroll: true }); }, [d.on]);
  const change = changing(f.settings, today), clash = !done.current && elsewhere(d, f.settings), seeing = d.on === 'see' && !clash, preview = usePreview(seeing ? settingsOf(d, today) : null), wrong = wrongIn(d, d.on, today), next = after(d, d.on), back = before(d, d.on), answers = answersOf(d, today);
  const onward = () => { if (Object.keys(wrong).length) { trying(true); return; } to(d.been ? 'see' : next ?? 'see'); }, afresh = () => { hold(null); put(null); another(raceId()); seen(false); trying(false); };
  const race = async (x: PlanDraft) => { const r = raceBody(x, races, zone); if (!r) return; const { race: is } = await call('races.set', { params: { id: r.id }, body: r.body }); raced.current = { id: r.id, had: raced.current?.id === r.id ? raced.current.had : races.find((o) => o.id === r.id), revision: is.revision }; };
  /** All of it as it was: their numbers, the plan, and the race it's for. Each is the same done twice, so one that's stopped half way can be pressed again. A first plan leaves nothing: what it put today goes too, unless today had something already. */
  const undo = async () => {
    const { settings: s } = f, r = raced.current, gone = (...codes: string[]) => (e: unknown) => { if (!codes.includes(failed(e).code)) throw e; };
    // (a number they've changed again since stays as they've put it)
    for (const id of gave.current.numbers) await call('journal.undo', { params: { id } }).catch(gone('cannot', 'already_done', 'not_found'));
    const { version } = await call('fitness.get', {}); await call('fitness.set', { body: { version, settings: { plan: s.plan, days: s.days, level: s.level, aim: s.aim, mode: s.mode, run: s.run, swim: s.swim }, ...(gave.current.clear ? { clear: true } : {}) } });
    if (r) await (r.had ? call('races.set', { params: { id: r.id }, body: raceAs(r.had, r.revision) }).then(({ race }) => { r.revision = race.revision; }) : call('races.remove', { params: { id: r.id } }).catch(gone('not_found')));
    void refresh((_, service) => service === 'core'); say(change ? 'Your plan is as it was' : 'Your plan’s been taken out');
  };
  const save = async () => {
    const got = await doing.run(async () => {
      // (looked at before anything's kept: if their plan is another by now they're asked first. Anything else of theirs may have changed)
      let at = await call('fitness.get', {}); if (elsewhere(d, at.settings)) return false; gave.current.clear = !change && !at.today.session;
      for (const { what, value } of numbersOf(d)) { const { journal } = await call('fitness.number.set', { params: { what, day: today }, body: { value } }); if (journal) gave.current.numbers.push(journal); }
      // (a race that has been taken out since goes in again as another, which its old id can't be)
      await race(d).catch((e: unknown) => { if (failed(e).code !== 'not_found') throw e; const x = { ...d, race: { ...d.race, id: raceId() } }; put(x); hold(x); return race(x); });
      const settings = settingsOf(d, today), keep = () => call('fitness.set', { body: { version: at.version, settings } }); try { await keep(); } catch (e) { if (failed(e).code !== 'changed_elsewhere') throw e; at = await call('fitness.get', {}); if (elsewhere(d, at.settings)) return false; await keep(); } return true;
    });
    if (!got.ok || !got.got) { await again(); return; } done.current = true; hold(null); void refresh((_, service) => service === 'core');
    const takeBack = () => { void undo().catch((e: unknown) => say(failed(e).message, takeBack, 'Try again')); }; say(change ? 'Your plan is changed' : d.is === 'follow' && d.follow.from > today ? `Your plan starts on ${weekdayName(d.follow.from)} ${dateName(d.follow.from, today)}` : 'Your plan is ready', takeBack); go('/fitness/plan', { replace: true });
  };
  if (clash) return <Stack gap={4}><Head f={f} /><Clash f={f} races={races} mine={d} today={today} onKeep={afresh} onMine={() => { const x = anew(); set({ base: x.base, since: x.since, on: 'see', been: true }); }} /></Stack>;
  const p = { d, set, wrong: tried || lacks ? wrong : {}, today, races };
  return <Stack gap={4}><Head f={f} detail={seeing ? change ? undefined : stepSaid(d, 'see') : d.been ? 'Change what you like, then see what it comes to' : stepSaid(d, d.on)} />
    {old && <Banner action={<Button onClick={afresh}>Start again</Button>}>{`This is as you left it ${leftSaid(had?.at ?? d.at, now, zone, today)}.`}</Banner>}
    {!seeing ? <Beside side={d.on === 'for' && !d.been ? <Card title="How it works"><Stack gap={3}><Text>InFlite plans a fortnight at a time, from the days you have, how your training goes and how you’ve slept.</Text><Text>You can move, swap or rest any day, and change these answers whenever you like. Nothing’s kept until the end.</Text></Stack></Card> : <Answers all={answers.filter((a) => d.been || answers.findIndex((x) => x.step === a.step) < answers.findIndex((x) => x.step === d.on))} on={d.on} title={d.been ? 'Your answers' : 'So far'} onOpen={to} />}>
      <Stack gap={4}><Text as="h2" size={5} strong live>{ASKS[d.on]}</Text>{d.on === 'for' ? <For {...p} /> : d.on === 'when' ? <When {...p} /> : d.on === 'now' ? <Now {...p} /> : d.on === 'numbers' ? <Numbers {...p} /> : <Lean {...p} />}
        <Line>{!d.been && back && <Button onClick={() => to(back)}>Back</Button>}<Button kind="go" onClick={onward}>{d.been || next === 'see' ? 'See the plan' : 'Next'}</Button></Line></Stack></Beside>
      : <See {...p} f={f} of={preview} answers={<Answers all={answers} on={d.on} title="Your answers" onOpen={to} />} end={<Stack gap={3}><Trouble of={doing.error} /><Button kind="go" wide disabled={!!doing.busy || !online.value || !preview.data} onClick={() => { void save(); }}>{doing.busy ? change ? 'Saving it' : 'Starting it' : change ? 'Save changes' : 'Start this plan'}</Button></Stack>} />}</Stack>;
}
const leftSaid = (at: number, now: number, zone: string, today: string) => now - at < 36e5 ? 'a little while ago' : dayShort(dayAt(zone, new Date(at).toISOString()), today).replace(/^(?=[A-Z]|\d)/, 'on ');
const Answers = ({ all, on, title, onOpen }: { all: ReturnType<typeof answersOf>; on: Step; title: string; onOpen: (s: Step) => void }) => all.length ? <div><Label>{title}</Label><Rows>{all.map((a) => <Row key={a.step} wrap title={a.title} detail={a.detail} on={a.step === on} onOpen={() => onOpen(a.step)} />)}</Rows></div> : null;

/* ---- the questions ---- */
interface Q { d: PlanDraft; set: (p: Partial<PlanDraft>) => void; wrong: ReturnType<typeof wrongIn>; today: string; races: Race[] }
const said = <T extends string>(all: { value: T; say?: string }[], v: T) => all.find((x) => x.value === v)?.say;
function For({ d, set, wrong, today, races }: Q) {
  const theirs = races.filter((r) => r.day >= today).sort((a, b) => a.day < b.day ? -1 : 1), one = theirs.find((r) => r.id === d.race.id), race = (p: Partial<PlanDraft['race']>) => set({ race: { ...d.race, ...p } }), tells = raceSaid(d, today);
  return <Stack gap={4}><Choice label="What’s it for?" value={d.is} onChange={(is) => set({ is })} options={GOALS} /><Text tone="mut" live>{said(GOALS, d.is)}</Text>
    {d.is === 'event' && <Stack gap={3}>{theirs.length > 0 && <Select label="Which one?" value={one?.id ?? ''} onChange={(id) => { const r = theirs.find((x) => x.id === id); race(r ? { id: r.id, kind: r.kind, day: r.day, name: r.name } : { id: raceId(), day: '', name: '' }); }} options={[...theirs.map((r) => ({ value: r.id as string, label: `${r.name}, ${dateName(r.day, today)}` })), { value: '', label: 'Another one' }]} />}
      <Grid><Select label="What kind?" value={d.race.kind} onChange={(kind) => race({ kind })} options={KINDS} /><Field label="When?" type="date" min={today} value={d.race.day} onInput={(day) => race({ day })} error={wrong.day} /></Grid><Field label="What’s it called?" value={d.race.name} onInput={(name) => race({ name })} maxLength={80} placeholder={raceName({ ...d.race, name: '' })} />{tells && <Text live>{tells}</Text>}</Stack>}
    {d.is === 'follow' && <Stack gap={3}><Grid><Select label="Which one?" value={d.follow.id} onChange={(id) => set({ follow: following(d, id, today) })} options={FOLLOW.map((x) => ({ value: x.id, label: `${x.name}, ${x.weeks} weeks` }))} /><Select label="Starting" error={wrong.from} value={d.follow.from} onChange={(from) => set({ follow: { ...d.follow, from } })} options={[...(startsFor(today).some((x) => x.value === d.follow.from) ? [] : [{ value: d.follow.from, label: `${weekdayName(d.follow.from)} ${dateName(d.follow.from, today)}, as now` }]), ...startsFor(today)]} /></Grid><Text live>{`${FOLLOW.find((x) => x.id === d.follow.id)!.about} ${followSaid(d.follow, today)}`}</Text></Stack>}</Stack>;
}
const When = ({ d, set, wrong }: Q) => <Stack gap={4}><Card><DayBars label="How long you have each day" {...EVERY} days={DAYS.map((name, i) => ({ name: name.slice(0, 3), minutes: d.days[i]! }))} onChange={(i, minutes) => set({ days: d.days.with(i, minutes) })} /></Card><Text tone={wrong.days ? 'bad' : undefined} live>{wrong.days ?? daysSaid(d.days)}</Text>
  <div><Label>Start from</Label><Line>{STARTS.map((s) => <Button key={s.label} pressed={s.days.join() === d.days.join()} onClick={() => set({ days: s.days })}>{s.label}</Button>)}</Line></div></Stack>;
const Now = ({ d, set }: Q) => <Stack gap={4}><Text tone="mut">There’s little here to go by yet, so say how much you train. The plan starts from there, and goes by what you do after that.</Text><Choice label="How much do you train now?" value={d.level} onChange={(level) => set({ level })} options={LEVELS} /></Stack>;
const Numbers = ({ d, set, wrong }: Q) => <Stack gap={4}><Text tone="mut">They set how hard each session is. Leave them empty if you don’t know: InFlite works them out as you go.</Text><Grid>{d.asks.map((k) => <Field key={k} label={k === 'ftp' ? 'Power, in watts' : 'Heart rate, in beats a minute'} hint={k === 'ftp' ? 'Often called your FTP' : 'Often called your threshold'} inputMode="decimal" value={d.numbers[k]} onInput={(v) => set({ numbers: { ...d.numbers, [k]: v } })} error={wrong[k]} />)}</Grid></Stack>;
const Lean = ({ d, set }: Q) => <Stack gap={4}><Choice label="What should it lean towards?" value={d.aim} onChange={(aim) => set({ aim })} options={AIMS} /><Text tone="mut" live>{said(AIMS, d.aim)}</Text>
  <div><Label>Also</Label><Rows><Row wrap title="A run" detail="A short one each week, where there’s room" end={<Switch label="A run" on={d.run} onChange={(run) => set({ run })} />} /><Row wrap title="A swim" detail="One each week, where there’s room" end={<Switch label="A swim" on={d.swim} onChange={(swim) => set({ swim })} />} /></Rows></div></Stack>;

/* ---- what it comes to ---- */
interface Preview1 { data: Preview | null; error: CallFailed | null; again: () => void }
/** What the plan would be, asked again when an answer changes and when there's a connection again. Null: not yet wanted. */
function usePreview(settings: Partial<FitSettings> | null): Preview1 {
  const key = settings && JSON.stringify(settings), [got, set] = useState<{ key: string; data?: Preview; error?: CallFailed } | null>(null), [n, more] = useState(0), up = online.value;
  useEffect(() => { if (!key || !up || got?.key === key && got.data) return; let on = true; set(null); void call('plan.preview', { body: { settings: JSON.parse(key) as Partial<FitSettings> } }).then((data) => { if (on) set({ key, data }); }, (e: unknown) => { if (on) set({ key, error: failed(e) }); }); return () => { on = false; }; }, [key, n, up]);
  const mine = got?.key === key ? got : null; return { data: mine?.data ?? null, error: mine?.error ?? null, again: () => { set(null); more(n + 1); } };
}
const LEVEL: Record<Phase, 1 | 2 | 3 | 5> = { easier: 1, taper: 1, base: 2, build: 3, race: 5 }, NAMES = { 1: 'Lighter', 2: 'Steady', 3: 'Building', 5: 'Race week' };
function See({ d, today, races, f, of, answers, end }: Q & { f: Fitness; of: Preview1; answers: ComponentChildren; end: ComponentChildren }) {
  const p = of.data, notes = [alsoSaid(d, races, today), closeSaid(d, races, today)].filter((x): x is string => !!x);
  const main = p ? <Seen d={d} today={today} races={races} f={f} p={p} /> : !online.value ? <Empty title="Needs a connection to work it out">Your answers are kept.</Empty> : of.error ? <Empty title="The plan couldn’t be worked out just now" action={<Button onClick={of.again}>Try again</Button>}>{`Nothing’s lost. ${of.error.message}`}</Empty> : <Waiting lines={7} label="Working it out" />;
  return <Beside side={<Stack gap={4}>{p && <Card title="What to expect"><Stack gap={3}><Text>{p.say}</Text>{notes.map((x) => <Text key={x} size={2} tone="mut">{x}</Text>)}</Stack></Card>}{answers}{end}{p && <NeedsConnection>Starting it needs a connection. Your answers are kept.</NeedsConnection>}</Stack>}>{main}</Beside>;
}
function Seen({ d, today, races, f, p }: { d: PlanDraft; today: string; races: Race[]; f: Fitness; p: Preview }) {
  const weeks = weeksOf(d, p, today, races), used = usedOf(f.numbers), summary = weeksSummary(weeks, d, today), ahead = weeks.findIndex((w) => !w.chosen), each = Math.max(1, Math.ceil(weeks.length / 4)), race = d.is === 'event' ? weeks.length - 1 : -1;
  return <Stack gap={4}><Card title="Week by week"><Stack gap={3}><ReadChart kind="bar" label="How long each week is" summary={summary} levels={NAMES} format={(n) => `${n} h`} {...(ahead > 0 ? { ahead } : {})} marks={race >= 0 ? [{ at: race, label: raceName(d.race) }] : undefined} table={{ head: ['Week from', 'What’s in it'] }}
    points={weeks.map((w, i) => ({ at: `Week from ${dateName(w.from, today)}`, value: w.minutes / 60, said: weekSaid(w, d), tick: i % each ? undefined : dateName(w.from, today).replace(/ (\w{3})\w*/, ' $1'), level: w.phase ? LEVEL[w.phase] : undefined }))} /><Text size={2} tone="mut">{summary}{ahead > 0 ? ' The weeks still to come are a guide: InFlite chooses each as you get near it.' : ''}</Text></Stack></Card>
    <div><Label>The first seven days</Label><Rows>{firstDays(d, p, today).flatMap(({ day, sessions, race: named }) => { const name = cap(dayShort(day, today)); return [...(named ? [<Row key={`${day}r`} wrap title={named} detail={name} />] : []), ...sessions.map((s) => <Row key={s.id} title={s.workout.name} detail={`${name}, ${sizeOf(s.is, s.workout.sport)}`} end={s.workout.sport === 'strength' ? undefined : <Shape small label="Its shape" steps={drawnOf(s.workout, used)} />} />), ...(!named && !sessions.length ? [<Row key={day} title="Rest" detail={name} />] : [])]; })}</Rows></div></Stack>;
}
/** Their plan has become something else since this was begun. Both are kept until they say. */
function Clash({ f, races, mine, today, onKeep, onMine }: { f: Fitness; races: Race[]; mine: PlanDraft; today: string; onKeep: () => void; onMine: () => void }) {
  const is = newDraft(f, races, { today, now: 0, id: mine.race.id }), list = (d: PlanDraft) => <Rows>{answersOf(d, today).map((a) => <Row key={a.step} wrap title={a.title} detail={a.detail} />)}</Rows>;
  return <Stack gap={4}><Banner>Your plan was changed on another device. This is how it is now.</Banner><Beside side={<Stack gap={3}><div><Label>What you were changing it to</Label>{list(mine)}</div><Line><Button onClick={onMine}>Use my answers</Button></Line></Stack>}><Stack gap={3}><div><Label>Your plan now</Label>{changing(f.settings, today) ? list(is) : <Text>There’s no plan now.</Text>}</div><Line><Button kind="go" onClick={onKeep}>Keep it like this</Button></Line></Stack></Beside></Stack>;
}
