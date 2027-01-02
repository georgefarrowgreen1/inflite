// A workout of their own, written beside the list at /fitness/workouts/new. `query`: from, one to copy; change, one of theirs; file, one that
// was brought in. What's written stays on this device as it's written, for a week, so nothing's lost by leaving or by having no connection.
import { Banner, Button, Card, Choice, Detail, Field, Select, Shape, Stack, StepEditor, Text, Waiting } from '@inflite/ui';
import { online } from '../../data.ts';
import { useTitle, type ScreenProps } from '../../router.ts';
import { Trouble } from '../../parts/doing.tsx';
import { drawnOf, farSaid, hardSaid, levelsFor, sizeOf, zonesFor } from '../../parts/fit/workout.ts';
import { Failed, Gone, NeedsConnection } from '../../parts/state.tsx';
import { KINDS, fine, whichOf, type Kind, type WorkoutDraft } from './workout-draft.ts';
import { sportName } from './week.ts';
import { TITLES, asSport, sportsFor } from './writing-words.ts';
import { useBegun, useWriting } from './writing.ts';

export default function WriteWorkout({ query }: ScreenProps) { const which = whichOf(query); /* (each file that's brought in is looked at afresh, though the last is still open) */ return <Begin key={`${which} ${query.file ?? ''}`} which={which} query={query} />; }
function Begin({ which, query }: { which: string; query: Record<string, string> }) {
  const b = useBegun(query); return b.is === 'here' ? <Write which={which} first={b.first} again={b.again} /> : b.is === 'gone' ? <Gone what="That workout" href="/fitness/workouts" back="See the workouts" /> : b.is === 'failed' ? <Failed error={b.error} what="This workout" onRetry={b.again} /> : <Waiting lines={5} label="Opening it" />;
}
function Write({ which, first, again }: { which: string; first: WorkoutDraft; again: boolean }) {
  const { d, set, old, tried, doing, used, wrong, body, is, afresh, keep } = useWriting(which, first, again), rides = d.sport !== 'strength', shown = drawnOf(body, used), sports = sportsFor(d, first); useTitle(TITLES[d.from]);
  return <Detail title={TITLES[d.from]} lead={is ? sizeOf(is, d.sport) : undefined}><Stack gap={4}>
    {old && <Banner action={<Button onClick={afresh}>{d.from === 'new' ? 'Start again' : 'Leave it as it was'}</Button>}>This is where you left it.</Banner>}
    <Field label="Name" value={d.name} onInput={(name) => set({ name })} maxLength={60} error={tried && wrong.name ? wrong.name : undefined} />
    {sports.length > 0 && <Choice label="Sport" value={d.sport} onChange={(sport) => set(asSport(d, sport))} options={sports.map((value) => ({ value, label: sportName(value) }))} />}
    <Select label="What it’s for" value={d.kind} onChange={(kind) => set({ kind })} options={KINDS.map((k) => ({ value: k as Kind, label: k }))} />
    {rides && shown.length > 0 && <Card><Shape label={`What you’ve written${is ? `, ${sizeOf(is, d.sport)}` : ''}`} steps={shown} levels={levelsFor(d.sport)} format={(n) => hardSaid(d.sport, n, used).replace(/ (a km|a mile|for 100 m)$/, '')} /></Card>}
    <StepEditor steps={d.steps} onChange={(steps) => set({ steps })} wrong={tried ? wrong.steps : {}} zones={zonesFor(d.sport)} said={farSaid} />
    <Field label="Anything to remember" rows={2} value={d.about} onInput={(about) => set({ about })} maxLength={500} />
    {tried && !fine(wrong) && <Text tone="bad" live>{wrong.all ?? (wrong.name ?? 'One of the steps needs something. It says so beside it.')}</Text>}<Trouble of={doing.error} /><NeedsConnection>What you’ve written stays on this device. Keeping it needs a connection.</NeedsConnection>
    <Button kind="go" wide disabled={!!doing.busy || !online.value} onClick={() => { void keep(); }}>{doing.busy ? 'Keeping it' : d.from === 'change' ? 'Save changes' : 'Keep it'}</Button></Stack></Detail>;
}
