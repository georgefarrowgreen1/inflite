// One thing they've done, at /fitness/activities/:id: where it went, its figures, what was measured from start to end, its efforts, laps and
// bests, others like it, and how it was. Its figures are there at once. Only what's drawn from its samples has to be waited for.
import type { ComponentType } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Banner, Button, Card, Choice, Detail, Facts, Field, Figure, Figures, Fold, Label, Line, Mix, ReadChart, Row, Rows, Scale, Select, Stack, Text, Waiting, say, type MenuItem } from '@inflite/ui'; import { LapList } from '@inflite/ui/more/effort.tsx';
import type { FitActivity, Item } from '@inflite/contract'; import { summarise } from '@inflite/fit';
import { call, changes, did, failed, items, kept, online, useItem, useRoute, type CallFailed } from '../../data.ts'; import { closePane, useTitle, type ScreenProps } from '../../router.ts';
import { putBack } from '../../parts/acts.tsx'; import { Trouble, useDoing, useLatest } from '../../parts/doing.tsx'; import { ShareSheet } from '../../parts/fit/share.tsx'; import { FELT_ENDS } from '../../parts/fit/workout.ts'; import { useNow } from '../../parts/now.ts'; import { removedSaid } from '../../parts/removed.ts'; import { openRides } from '../../parts/ride/db.ts'; import { saving, type Saving } from '../../parts/rides.ts'; import { Failed, Gone, NeedsConnection, Older } from '../../parts/state.tsx'; import { useWhyNot } from '../../parts/where.tsx'; import { addDays, count, daysFrom, lengthName } from '../../parts/words.ts';
import { again, lineOf, ownOf, useOne, useServices, useSettings } from './asked.ts'; import { bestsOf, cameSaid, curveOf, effortsOf, figuresOf, fromHere, ftpFrom, hrefTo, lapsOf, sendable, twinOf, whenSaid, zonesOf, type StillHere } from './done.ts';
import { WhatItDid } from './answer.tsx'; import { Used } from './routes/used.tsx'; import { Apart, Download, Picture, Rename, Same } from './sheets.tsx'; import { bestOf } from './stretch.ts'; import { Measured, Together, Where, useThrough, type Through } from './through.tsx';

const LIST = '/fitness/activities';
export default function Activity({ params }: ScreenProps) {
  const id = params.id!, r = useOne(id), { zone, today } = useNow(), here = saving.value.find((s) => s.item === id), own = ownOf(id), line = lineOf(id), a = r.data, mine = own?.item ?? null; useTitle(mine?.title ?? a?.title ?? here?.name ?? line?.title ?? 'Activity');
  // (InFlite was asked for one that's just gone up before it had it, so it's asked again, and this goes on showing what was here till it answers)
  const was = useRef<Saving | null>(null), [, looked] = useState(0), waited = here ?? (was.current?.item === id ? was.current : null); useEffect(() => { if (here) was.current = here; else if (waited) void r.refresh().then(() => { was.current = null; looked((n) => n + 1); }); }, [here, id]);
  if (removedHere(own, id, a)) return <Missing />; if (a) return <Whole key={id} of={withOwn(a, mine)} read={r} />;
  if (waited) return <Waited key={id} of={waited} />; if (mine && own?.made) return <Whole key={id} of={fromHere(stillOf(mine), zone)} />;
  if (r.error?.code === 'not_found') return <Missing />;
  // (it was in a list, so what that said of it is here before the rest)
  if (line) return <Detail title={line.title} lead={cameSaid(line, today, zone)}><TheFigures of={{ ...line, sums: {} }} />{r.error && !r.waiting ? r.error.code === 'offline' ? <Text tone="mut" live>The detail needs a connection the first time.</Text> : <Failed error={r.error} what="This activity" onRetry={() => { void r.refresh(); }} /> : <Waiting lines={4} label="Opening the detail" />}</Detail>;
  return r.error && !r.waiting ? <Failed error={r.error} what="This activity" onRetry={() => { void r.refresh(); }} /> : <Waiting lines={6} label="Opening the activity" />;
}
export const Missing = () => <Gone what="That activity" href={LIST} back="Go to Activities" />;
/** (one that's been made one with another goes by its own id still, and it's the other that comes) */
export const removedHere = (own: ReturnType<typeof ownOf>, id: string, a: FitActivity | undefined): boolean => !!own && !own.item && (!a || a.id === id);
type Mine = Extract<Item, { type: 'activity' }>;
/** With what's been changed here, and may not have been sent. (Another's name isn't put on the one it was made one with.) */
export const withOwn = (a: FitActivity, i: Mine | null): FitActivity => !i || i.id !== a.id ? a : { ...a, title: i.title, sport: i.data.sport, indoor: i.data.indoor ?? false, notes: i.data.notes };
export const stillOf = (i: Mine): StillHere => ({ id: i.id, title: i.title, sport: i.data.sport, indoor: i.data.indoor, starts: Date.parse(i.starts ?? i.created), minutes: i.data.minutes ?? 0, distance: i.data.distance, climb: i.data.climb, notes: i.data.notes });
/** One that's still to be sent: from the recording on this device. */
function Waited({ of: s }: { of: Saving }) {
  const { zone } = useNow(), [ride, set] = useState<StillHere>({ id: s.item!, title: s.name, starts: s.start, minutes: s.minutes });
  useEffect(() => { let on = true; void openRides().then((db) => db.one(s.id)).then((w) => { if (on && w) set({ id: s.item!, title: w.title ?? w.name, sport: w.sport, indoor: w.indoor, starts: w.start ?? s.start, minutes: w.minutes ?? s.minutes, distance: w.distance, climb: w.climb, effort: w.effort, notes: w.notes, gear: w.gear }); }).catch(() => {}); return () => { on = false; }; }, [s.id]);
  return <Whole of={fromHere(ride, zone)} here={s} />;
}

type Open = '' | 'rename' | 'picture' | 'share' | 'download' | 'apart' | 'same';
function Whole({ of: given, read, here }: { of: FitActivity; read?: ReturnType<typeof useOne>; /** it's only on this device */ here?: Saving }) {
  const { zone, today } = useNow(), fit = useSettings(), t = useThrough(given), n = fit.data?.numbers, [open, set] = useState<Open>(''), shut = () => set(''), only = !read;
  // (InFlite hasn't worked anything out for one that's only here, so it's done here, by the same sums)
  const sums = useMemo(() => here && t.got ? summarise({ sport: given.sport, indoor: given.indoor, s: t.got.s as never }, { ftp: n?.ftp?.value, lthr: n?.heart?.value, maxHr: n?.max?.value }) : null, [here, t.got, n]), is: FitActivity = sums ? fromHere({ ...given, starts: Date.parse(given.starts) }, zone, sums as never) : given;
  const feel = useLatest(async (n: number) => { await felt(is, n); say('How it felt is saved'); await again(); }), kit = useLatest(async (id: string) => { await changed(is, { gear: id || null }); say(id ? 'What you used is saved' : `No ${given.sport === 'ride' ? 'bike is' : 'shoes are'} down for this now`); await again(); }), a: FitActivity = { ...is, ...(feel.shown === null ? {} : { effort: feel.shown }), ...(kit.shown === null ? {} : { gear: kit.shown || undefined }) };
  const { item } = useItem(only && !changes.value.has(a.id) ? null : a.id), fixed = useWhyNot(item), services = useServices(!only), strava = sendable(a) && services?.on.some((c) => c.id === 'strava' && c.writes.includes('activity')), page = a.sources.find((s) => s.source === 'strava')?.page, twin = twinOf(a, (id) => lineOf(id)?.starts);
  /** Its name, its sport and its notes, which go from this device, connection or not. `from`: it as they were looking at it when they began. */
  const change = async (body: Record<string, unknown>, said: string, from?: Item) => {
    if (item && !fixed) { const { title, ...rest } = body, data = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v || null])), c = items.change(a.id, { ...(title === undefined ? {} : { title }), ...(Object.keys(data).length ? { data } : {}) } as never, from); await c.kept; did(said, c); void c.saved.then(again, () => {}); return; }
    const { journal } = await changed(a, body); say(said, () => { void putBack(journal).then(again); }); void again();
  };
  const remove = () => { try { const c = items.remove(a.id); did(removedSaid(`“${a.title}”`), c); void c.saved.then(again, () => {}); closePane(); } catch (e) { say(failed(e).message); } }, send = async () => { try { const x = await call('fitness.send', { params: { id: a.id }, body: { to: 'strava' } }); say(x.say); void again(); } catch (e) { say(failed(e).message); } };
  const menu: MenuItem[] = here ? [{ label: 'Download', glyph: 'down', onPick: () => set('download') }] : [...(fixed ? [] : [{ label: 'Change its name or sport', glyph: 'edit' as const, onPick: () => set('rename') }]), ...(only ? [] : [{ label: 'Share a picture', glyph: 'image' as const, onPick: () => set('picture') }, ...(a.alone || !item ? [] : [{ label: 'Share with a space', glyph: 'people' as const, onPick: () => set('share') }]), ...(page ? [{ label: 'View on Strava', glyph: 'link' as const, href: page }] : strava ? [{ label: a.notes ? 'Send to Strava with its notes' : 'Send to Strava', glyph: 'send' as const, onPick: () => { void send(); } }] : []),
    ...(a.recorded ? [{ label: 'Download', glyph: 'down' as const, onPick: () => set('download') }] : []), ...(a.sources.length > 1 ? [{ label: 'These aren’t the same one', glyph: 'link' as const, onPick: () => set('apart') }] : []), ...(twin ? [{ label: 'There are two of this', glyph: 'link' as const, onPick: () => set('same') }] : [])]), ...(fixed ? [] : [{ label: 'Delete', glyph: 'bin' as const, onPick: remove }])];
  const went = a.session && effortsOf(a.session.review, a.sport), laps = lapsOf(a), bests = bestsOf(a), power = laps.length && a.laps.some((l) => l.avgPwr);
  return <Detail title={a.title} lead={cameSaid(a, today, zone)} more={menu} from={a.alone ? 'Strava lets only you see this one.' : undefined}><Stack gap={5}>
    {here ? <Banner>{here.say ?? (online.value ? 'On this device, and on its way to InFlite.' : 'On this device only until there’s a connection.')}</Banner> : only && <Banner>On this device only until there’s a connection.</Banner>}{read?.error && read.error.code !== 'offline' && <Older of={read} />}
    <Where of={t} /><TheFigures of={a} />{!only && daysFrom(a.day, today) <= 7 && <WhatItDid id={a.id} />}<Measured of={t} compare />
    {went && a.session && <div><Label end={went.rows.length > 0 && <Button kind="plain" href={`${hrefTo(a.id)}/review`}>Look at each effort</Button>}>Efforts</Label><Stack gap={1}><Text strong>{went.said || went.none}</Text><Text size={2} tone="mut">{[`Planned as ${a.session.name}.`, went.said && went.unread].filter(Boolean).join(' ')}</Text></Stack></div>}
    {laps.length > 0 && <div><Label>{count(laps.length, 'lap')}</Label><LapList laps={laps} heads={{ time: 'Time', far: laps.some((l) => l.far) ? 'Distance' : '', main: laps.some((l) => l.main) ? power ? 'Power' : a.sport === 'ride' || a.sport === 'row' ? 'Speed' : 'Pace' : '', heart: laps.some((l) => l.heart) ? 'Heart' : '' }} on={laps.find((l) => t.stretch?.from === l.at.from && t.stretch.to === l.at.to)?.n} onPick={(k) => t.pick(laps[k - 1]!.at, true)} /></div>}
    <Zones of={a} /><Bests of={t} a={a} rows={bests} ftp={ftpFrom(a, n?.ftp, today)} />{a.same.length > 0 && <Others of={t} />}
    {!here && <HowItWas a={a} item={item ?? null} onNotes={(notes, from) => change({ notes }, notes ? 'Your notes are kept' : 'Your notes are gone', from)} fixed={!!fixed || !item && only} only={only} onGear={kit.put} onEffort={feel.put} wrong={feel.error ?? kit.error} />}
    {!only && Used && <Uses by={a.id} Part={Used} />}<Who of={a} onShare={a.alone || !item ? undefined : () => set('share')} onSend={() => { void send(); }} /></Stack>
    {open === 'rename' && <Rename of={a} onClose={shut} onSave={(x) => change(x, x.title ? `It’s called “${x.title}” now` : 'That’s changed')} />}{open === 'picture' && <Picture of={a} line={t.way?.line} onClose={shut} />}{open === 'share' && item && <ShareSheet item={item} onClose={() => { shut(); void again(); }} />}{open === 'download' && <Download of={a} here={here?.id} onClose={shut} />}{open === 'apart' && <Apart of={a} onClose={shut} />}{open === 'same' && twin && <Same of={a} twin={twin} onClose={shut} />}</Detail>;
}
/** What's InFlite's to work out from, and so needs a connection. Said over whatever's been changed since, but for notes: nobody has read the ones that would go. */
export async function changed(a: FitActivity, body: object) { const go = (version: number) => call('fitness.change', { params: { id: a.id }, body: { version, ...body } }); try { return await go(a.version); } catch (e) { const f = failed(e); if (f.code !== 'changed_elsewhere' || f.current === undefined || 'notes' in body) throw e; return go(f.current); } }
/** How it felt is the session's as well, where it was one: what comes next is worked out from that. */
export async function felt(a: FitActivity, effort: number): Promise<void> {
  const went = async (s: FitActivity['session']) => { if (s) await call('session.went', { params: { id: s.id }, body: { completion: s.went?.completion === 'reduced' ? 'reduced' : 'completed', reason: s.went?.reason ?? 'none', effort, ...(s.went?.marks ? { marks: s.went.marks } : {}), revision: s.revision } }); };
  // (said again at once, or after only half of it went: what's there by now is asked for, and kept but for this. One that's gone doesn't stop the rest)
  try { await went(a.session); } catch (e) { const { code } = failed(e); if (code === 'changed_elsewhere') await went((await call('fitness.activity', { params: { id: a.id } })).session); else if (code !== 'not_found') throw e; }
  await changed(a, { effort });
}

/* ---- its figures ---- */
function TheFigures({ of }: { of: Parameters<typeof figuresOf>[0] }) {
  const [open, set] = useState(false), f = figuresOf(of); return <Stack gap={3}><Figures>{f.first.map(([v, n], i) => <Figure key={n} value={v} main={!i}>{n}</Figure>)}</Figures>
    {f.rest.length > 0 ? <Fold label="All the figures" open={open} onToggle={set}><Stack gap={3}><Rows>{f.rest.map(([name, value, means]) => <Row key={name} wrap title={name} detail={means} end={<Text as="span" strong num>{value}</Text>} />)}</Rows><Text size={2} tone="mut">{f.why}</Text></Stack></Fold> : of.load > 0 && <Text size={2} tone="mut">{f.why}</Text>}</Stack>;
}
function Zones({ of: a }: { of: FitActivity }) {
  const all = { power: zonesOf(a, 'power'), heart: zonesOf(a, 'heart') }, [by, set] = useState<'power' | 'heart'>('power'), now = all[by] ? by : by === 'power' ? 'heart' : 'power', rows = all[now]; if (!rows) return null;
  return <div><Label>Time at each effort</Label><Stack gap={3}>{all.power && all.heart && <Choice label="By power or heart rate" value={now} onChange={set} options={[{ value: 'power', label: 'Power' }, { value: 'heart', label: 'Heart rate' }]} />}<Mix rows={rows} label={now === 'power' ? 'Time at each power' : 'Time at each heart rate'} /></Stack></div>;
}

/* ---- its bests ---- */
function Bests({ of: t, a, rows, ftp }: { of: Through; a: FitActivity; rows: ReturnType<typeof bestsOf>; ftp: number | null }) {
  const has = !!a.sums.curve && !!Object.keys(a.sums.curve).length, had = useRoute('fitness.progress', has && a.version ? { query: { sport: a.sport, from: addDays(a.day, -90), to: a.day } } : null, { fresh: 36e5 }), curve = curveOf(a, had.data?.curve ?? []), pick = (of: { secs: number } | { metres: number }) => { const s = t.got && bestOf(t.got.each, of); if (s) t.pick(s, true); }; if (!curve && !rows.length && !ftp) return null;
  const both = curve?.some((p) => p.second !== null);
  return <div><Label>Best efforts</Label><Stack gap={3}>{ftp && <Ftp of={a} value={ftp} />}{curve && <ReadChart label="Best power, by how long it was held" points={curve} format={(v) => String(Math.round(v))} summary={`The most you held for each length of time${both ? ', beside the 90 days before' : ''}`} names={both ? ['This one', 'The 90 days before'] : undefined} table={{ head: ['For', 'Power'] }} />}
    {rows.length > 0 && <Rows>{rows.map((b) => <Row key={b.key} title={b.title} detail={b.detail} end={b.end} onOpen={t.got ? () => pick(b.of) : undefined} />)}</Rows>}</Stack></div>;
}
/** An offer that's made once: Not now is for this one, and it's remembered of each. */
function Ftp({ of: a, value }: { of: FitActivity; value: number }) {
  const key = `fit:ftp:${a.id}`, [no, say_] = useState<boolean | undefined>(undefined), doing = useDoing(), now = useSettings().data?.numbers.ftp?.value; useEffect(() => { void kept.get<boolean>(key).then((x) => say_(!!x), () => say_(false)); }, [key]); if (no !== false || !now) return null;
  const use = async () => { const r = await doing.run(() => call('fitness.number.set', { params: { what: 'ftp', day: a.day }, body: { value } })); if (r.ok) { say(`Your FTP is ${value} W from then on${r.got.redone ? `, and ${count(r.got.redone, 'activity', 'activities')} since ${r.got.redone === 1 ? 'is' : 'are'} worked out again` : ''}`); void again(); } };
  return <Card title={`This suggests an FTP of ${value} W. Yours is ${now}.`} actions={<><Button kind="go" disabled={!!doing.busy || !online.value} onClick={() => { void use(); }}>Use it</Button><Button onClick={() => { say_(true); void kept.set(key, true); }}>Not now</Button></>}><Text size={2} tone="mut">{doing.error?.message ?? (online.value ? 'It’s from your best 20 minutes. FTP is about what you could hold for an hour.' : 'Changing it needs a connection.')}</Text></Card>;
}

/* ---- others like it ---- */
function Others({ of: t }: { of: Through }) {
  const { a } = t, { today } = useNow(), all = [...a.same].sort((x, y) => Number(y.route) - Number(x.route)).slice(0, 5), [on, set] = useState<string | null>(null), other = all.find((x) => x.id === on);
  return <div><Label>Compared with</Label><Stack gap={3}><Rows>{all.map((x) => <Row key={x.id} wrap title={x.title} detail={[whenSaid(x.day, today), lengthName(x.minutes), x.power && `${x.power} W`, x.heart && `${x.heart} bpm`, x.route && 'the same way'].filter(Boolean).join(', ')} href={hrefTo(x.id)} end={t.got && <Button label={`Put them together: this and ${x.title}, ${whenSaid(x.day, today)}`} pressed={on === x.id} onClick={() => set(on === x.id ? null : x.id)}>Put them together</Button>} />)}</Rows>{other && <Together of={t} other={other} />}</Stack></div>;
}

/* ---- how it was ---- */
const notesOf = (i: Item | null) => i?.type === 'activity' ? i.data.notes ?? '' : '';
function HowItWas({ a, item, fixed, only, wrong, onNotes, onEffort, onGear }: { a: FitActivity; item: Item | null; fixed: boolean; only: boolean; wrong: CallFailed | null; onNotes: (s: string, from?: Item) => Promise<unknown>; onEffort: (n: number) => void; onGear: (id: string) => void }) {
  const [notes, type] = useState(a.notes ?? ''), doing = useDoing(), was = a.notes ?? '', gear = useRoute('gear.list', only ? null : {}, { fresh: 60e3 }).data?.gear ?? [], kind = a.sport === 'ride' ? 'bike' : a.sport === 'run' || a.sport === 'walk' ? 'shoes' : null, fits = gear.filter((g) => g.id === a.gear || g.kind === kind && !g.retired), effort = a.effort || a.session?.went?.effort || null;
  // (what's being typed stays, whatever another device says meanwhile, and goes as a change to the words it was begun from: so both are kept, and they're asked)
  const had = useRef(was), from = useRef(item); useEffect(() => { const before = had.current; had.current = was; type((v) => v.trim() === before.trim() ? was : v); }, [was]); if (notes.trim() === was.trim() && notesOf(item).trim() === was.trim()) from.current = item;
  const keep = () => void doing.run(async () => { const words = notes.trim(); await onNotes(words, from.current ?? undefined); had.current = words; });
  return <><div><Label>How it was</Label><Stack>{only ? null : online.value ? <Scale label="How did it feel?" value={effort} onChange={onEffort} ends={FELT_ENDS} /> : <Stack gap={1}>{effort && <Text>{`You said ${effort} out of 10.`}</Text>}<NeedsConnection>Saying how it felt needs a connection.</NeedsConnection></Stack>}<Trouble of={wrong} />
    {fixed ? was && <Text>{was}</Text> : <Stack gap={2}><Field label="Notes" rows={3} value={notes} maxLength={5000} placeholder="What you’d like to remember" onInput={type} />{notes.trim() !== was.trim() && <Line gap={2}><Button disabled={!!doing.busy} onClick={keep}>Keep the notes</Button><Button kind="plain" onClick={() => type(was)}>Leave them as they were</Button></Line>}{doing.error && <Text tone="bad" live>{doing.error.message}</Text>}</Stack>}</Stack></div>
    {kind && !only && (fits.length > 0 ? online.value ? <Select label={kind === 'bike' ? 'Which bike' : 'Which shoes'} value={a.gear ?? ''} options={[{ value: '', label: 'Not said' }, ...fits.map((g) => ({ value: g.id, label: g.name }))]} onChange={onGear} /> : a.gear && <Facts items={[[kind === 'bike' ? 'Bike' : 'Shoes', fits.find((g) => g.id === a.gear)?.name ?? '']]} /> : null)}</>;
}
const Uses = ({ by, Part }: { by: string; Part: ComponentType<{ by: string }> }) => <Part by={by} />;
/** Who else can see it, and where it's been sent. */
function Who({ of: a, onShare, onSend }: { of: FitActivity; onShare?: () => void; onSend: () => void }) {
  if (!a.shares.length && !a.sent) return null; return <div><Label end={onShare && a.shares.length > 0 && <Button kind="plain" onClick={onShare}>Change</Button>}>Who else has it</Label><Rows>{a.shares.map((s) => <Row key={s.space} title={s.name} detail={[s.kudos && `${s.kudos} said well done`, s.words && count(s.words, 'comment')].filter(Boolean).join(', ') || 'Shared'} href={`/fitness/friends/${encodeURIComponent(s.space)}`} />)}{a.sent && <Row wrap title="Strava" detail={a.sent.say} end={a.sent.state === 'failed' ? <Button label="Try again to send it to Strava" onClick={onSend}>Try again</Button> : undefined} />}</Rows></div>;
}
