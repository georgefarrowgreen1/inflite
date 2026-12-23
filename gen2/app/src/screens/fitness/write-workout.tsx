// A workout of their own, written beside the list at /fitness/workouts/new. `query`: from, one to copy; change, one of theirs; file, one that
// was brought in. What's written stays on this device as it's written, for a week, so nothing's lost by leaving or by having no connection.
import { useEffect, useState } from 'preact/hooks';
import { Banner, Button, Card, Choice, Detail, Field, Select, Shape, Stack, StepEditor, Text, Waiting, say } from '@inflite/ui';
import { measured } from '@inflite/fit';
import { call, kept, newId, online, refresh, useRoute } from '../../data.ts';
import { go, useTitle, type ScreenProps } from '../../router.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { drawnOf, farSaid, hardSaid, levelsFor, sizeOf, usedOf, zonesFor } from '../../parts/fit/workout.ts';
import { Failed, Gone, NeedsConnection } from '../../parts/state.tsx';
import { KINDS, begun, blank, bodyOf, draftFrom, fine, keptWorkout, whichOf, wrongWith, type Kind, type WorkoutDraft } from './workout-draft.ts';
import { sportName } from './week.ts';

export default function WriteWorkout({ query }: ScreenProps) { const which = whichOf(query); /* (each file that's brought in is looked at afresh, though the last is still open) */ return <Begin key={`${which} ${query.file ?? ''}`} which={which} id={query.change ?? query.from ?? null} how={query.change ? 'change' : 'copy'} />; }
/** What it begins as: what they'd written before, or the one it's made from. */
function Begin({ which, id, how }: { which: string; id: string | null; how: 'change' | 'copy' }) {
  const [had, set] = useState<WorkoutDraft | null | undefined>(undefined), of = useRoute('workouts.get', id ? { params: { id } } : null), all = useRoute('workouts.list', {}), w = of.data?.workout ?? all.data?.workouts.find((x) => x.id === id);
  // (one that's too old to go on with goes, or signing out would warn of losing it)
  useEffect(() => { void kept.get(which).then((x) => { const d = keptWorkout(x, Date.now()); set(d); if (x && !d) void kept.set(which, undefined); }, () => set(null)); }, [which]);
  if (had === undefined) return <Waiting lines={5} label="Opening it" />; if (had) return <Write which={which} first={had} again={!which.endsWith('file')} />; if (!id) return <Write which={which} first={blank(Date.now())} />;
  if (w) return how === 'change' && !w.mine ? <Gone what="That workout" href="/fitness/workouts" back="See the workouts" /> : <Write which={which} first={draftFrom(w, how, Date.now())} />;
  return of.error && !of.waiting ? of.error.code === 'not_found' ? <Gone what="That workout" href="/fitness/workouts" back="See the workouts" /> : <Failed error={of.error} what="This workout" onRetry={() => { void of.refresh(); }} /> : <Waiting lines={5} label="Opening it" />;
}
const TITLES = { new: 'Write a workout', copy: 'Copy and change', change: 'Change it', file: 'Bring it in' } as const;
function Write({ which, first, again }: { which: string; first: WorkoutDraft; /** they began this before now */ again?: boolean }) {
  const [mine, put] = useState(again ? first : null), d = mine ?? first /* (until it's touched it goes by what InFlite says, which may still be on its way) */, [old, seen] = useState(!!again), [tried, trying] = useState(false), doing = useDoing(), used = usedOf(useRoute('fitness.get', {}).data?.numbers), wrong = wrongWith(d), body = bodyOf(d, d.id ?? 'own-new'), rides = d.sport !== 'strength'; useTitle(TITLES[d.from]);
  const hold = (x: WorkoutDraft | null) => { void kept.set(which, x && begun(x) ? x : undefined); }, set = (p: Partial<WorkoutDraft>) => { const x = { ...d, ...p, at: Date.now() }; put(x); hold(x); };
  const afresh = () => { hold(null); if (d.from === 'new') { put(blank(Date.now())); seen(false); trying(false); } else go('/fitness/workouts', { replace: true }); };
  const keep = async () => { trying(true); if (!fine(wrong)) return; const id = d.id ?? `own-${newId('key')}`; if (!d.id) set({ id }); // (kept with its name before it's sent, so that trying again doesn't make two)
    const got = await doing.run(() => call('workouts.set', { params: { id }, body: bodyOf(d, id) })); if (!got.ok) return; hold(null); void refresh((n) => n.startsWith('workouts.')); say(`“${body.name}” is kept`); go(`/fitness/workouts/${encodeURIComponent(id)}`, { replace: true }); };
  const some = d.steps.length > 0, is = some && !Object.keys(wrong.steps).length ? measured(body, used) : null, shown = drawnOf(body, used);
  return <Detail title={TITLES[d.from]} lead={is ? sizeOf(is, d.sport) : undefined}><Stack gap={4}>
    {old && begun(first) && <Banner action={<Button onClick={afresh}>{d.from === 'new' ? 'Start again' : 'Leave it as it was'}</Button>}>This is where you left it.</Banner>}
    <Field label="Name" value={d.name} onInput={(name) => set({ name })} maxLength={60} error={tried && wrong.name ? wrong.name : undefined} />
    {d.from === 'new' || d.from === 'copy' ? <Choice label="Sport" value={d.sport} onChange={(sport) => set({ sport, ...(sport === 'strength' ? { kind: 'Strength' } : d.kind === 'Strength' ? { kind: 'Endurance' } : {}) })} options={[...(['ride', 'run', 'swim'] as const), ...(first.sport === 'strength' ? ['strength' as const] : [])].map((value) => ({ value: value as WorkoutDraft['sport'], label: sportName(value) }))} /> : null}
    <Select label="What it’s for" value={d.kind} onChange={(kind) => set({ kind })} options={KINDS.map((k) => ({ value: k as Kind, label: k }))} />
    {rides && shown.length > 0 && <Card><Shape label={`What you’ve written${is ? `, ${sizeOf(is, d.sport)}` : ''}`} steps={shown} levels={levelsFor(d.sport)} format={(n) => hardSaid(d.sport, n, used).replace(/ (a km|a mile|for 100 m)$/, '')} /></Card>}
    <StepEditor steps={d.steps} onChange={(steps) => set({ steps })} wrong={tried ? wrong.steps : {}} zones={zonesFor(d.sport)} said={farSaid} />
    <Field label="Anything to remember" rows={2} value={d.about} onInput={(about) => set({ about })} maxLength={500} />
    {tried && !fine(wrong) && <Text tone="bad" live>{wrong.all ?? (wrong.name ?? 'One of the steps needs something. It says so beside it.')}</Text>}<Trouble of={doing.error} /><NeedsConnection>What you’ve written stays on this device. Keeping it needs a connection.</NeedsConnection>
    <Button kind="go" wide disabled={!!doing.busy || !online.value} onClick={() => { void keep(); }}>{doing.busy ? 'Keeping it' : d.from === 'change' ? 'Save changes' : 'Keep it'}</Button></Stack></Detail>;
}
