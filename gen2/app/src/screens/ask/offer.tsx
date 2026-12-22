// A plan, wherever it's shown: what it would do with a switch for each part, then what it did and the way back. Changing
// it makes a new one, so what's approved is always exactly what's on the screen. For one an app put forward, each line is
// InFlite's own, written from what the part does; what the app said of it is shown apart, as the app's words.
import { useState } from 'preact/hooks';
import { AskTurn, Button, Card, Check, Field, Label, Line, Plan, Receipt, Sheet, Stack, Text } from '@inflite/ui';
import { online } from '../../data.ts';
import { useNow } from '../../parts/now.ts';
import { editable, edited, receiptOf, toWhom, type Edits } from './planner.ts';
import type { Step } from './records.ts';
import type { Offer } from './talk.ts';

const NOTHING = 'Nothing happens until you approve.';
/** What an app said of its own plan: once each, and not at length. */
const wordsOf = (o: Offer, theirs?: string) => { const all = [...new Set([theirs, ...o.steps.map((s) => s.said)].filter((x): x is string => !!x))].map((x) => `“${x}”`).join(', '); return all.length > 400 ? `${all.slice(0, 398).trimEnd()}…` : all; };
export function OfferCard({ of: o, by, theirs, front = true, onToggle, onApprove, onChange, onDrop, onUndo }: { of: Offer; /** the one that matters now, so the one with the lime button */ front?: boolean; /** who put it forward, when that isn't the line above it */ by?: string; /** what the app that put it forward called it */ theirs?: string; onToggle: (id: string, on: boolean) => void; onApprove: () => void; onChange: (steps: Step[]) => Promise<void>; onDrop: () => void; onUndo: () => void }) {
  const clock = useNow(), [changing, change] = useState(false), done = o.state === 'done' || o.state === 'undone', r = done ? receiptOf(o.steps, clock, o.id, o.on) : null, left = (o.plan?.steps.length ?? o.steps.length + o.off.length) - o.steps.length, words = wordsOf(o, theirs);
  return <AskTurn label={done ? 'What was done' : o.title} now={o.state}>
    {r ? <Receipt title={r.title} undone={o.state === 'undone'} onUndo={onUndo} undoLabel={o.steps.length > 1 ? 'Undo all' : 'Undo'} action={o.state === 'done' && r.go ? <Button kind={front ? 'go' : undefined} href={r.go.href}>{r.go.label}</Button> : undefined}>{o.state === 'undone' ? 'Everything it did has been put back.' : <>{o.here && !online.value ? 'It’s kept on this device until you’re online. ' : ''}{r.text}{left > 0 && o.plan ? ` ${left === 1 ? 'One part wasn’t' : `${left} parts weren’t`} done.` : ''}</>}</Receipt>
      : o.state === 'gone' ? <Text size={2} tone="mut">This plan isn’t waiting any more. Nothing in it was done.</Text>
        : <Plan title={by ? o.title : undefined} busy={o.state === 'busy'} lines={o.steps.map((s) => ({ id: s.id, when: s.when, text: s.say, on: !o.off.includes(s.id) }))} onToggle={onToggle} onApprove={onApprove} onChange={() => change(true)} note={o.state === 'busy' ? 'Doing it now.' : <>{by && <>{by}<br /></>}{words && <>{`In its own words: ${words}`}<br /></>}{o.notes.map((n) => <span key={n}>{n}<br /></span>)}{NOTHING}</>} />}
    {changing && o.state === 'open' && <ChangeSheet of={o} onClose={() => change(false)} onDrop={() => { change(false); onDrop(); }} onSave={async (steps) => { await onChange(steps); change(false); }} />}</AskTurn>;
}
/** An earlier plan that's still waiting, while a newer one is in front of it. */
export const OfferWaiting = ({ of: o, onFront }: { of: Offer; onFront: () => void }) => <Card title={o.title} actions={<Button onClick={onFront}>Look at it again</Button>}>Still waiting. Nothing in it has been done.</Card>;

function ChangeSheet({ of: o, onClose, onSave, onDrop }: { of: Offer; onClose: () => void; onSave: (steps: Step[]) => Promise<void>; onDrop: () => void }) {
  const clock = useNow(), [edits, set] = useState<Record<string, Edits>>({}), [off, leave] = useState(o.off), [busy, work] = useState(false), at = (s: Step): Edits => ({ ...editable(s, clock), ...edits[s.id] }), put = (id: string, e: Edits) => set({ ...edits, [id]: { ...edits[id], ...e } });
  const bad = (s: Step) => { const e = at(s); return off.includes(s.id) ? {} : { title: e.title !== undefined && !e.title.trim() ? 'Give it a name.' : undefined, day: e.day === '' && s.item?.type !== 'task' ? 'Choose a day.' : undefined, time: e.time === '' && s.do === 'move-session' ? 'Choose a time.' : undefined, text: e.text !== undefined && !e.text.trim() ? 'Write something, or leave this out.' : undefined }; };
  const keep = o.steps.filter((s) => !off.includes(s.id)), wrong = keep.some((s) => Object.values(bad(s)).some(Boolean)), save = () => { work(true); void onSave(keep.map((s) => edits[s.id] ? edited(s, edits[s.id]!, clock, o.on) : s)).finally(() => work(false)); };
  return <Sheet title="Change the plan" onClose={onClose} footer={<><Button kind="go" disabled={busy || wrong || !keep.length} onClick={save}>Save</Button><Button disabled={busy} onClick={onDrop}>Throw it away</Button></>}><Stack gap={4}>{o.steps.map((s) => { const e = at(s), no = bad(s), out = off.includes(s.id), name = s.draft ? `Message to ${toWhom(s)}` : e.title ?? s.say.split(/, | at \d/)[0]!, any = Object.keys(e).length > 0; return <section key={s.id} aria-label={name}><Label end={o.steps.length > 1 ? <Check label={`Include: ${name}`} on={!out} onChange={(on) => leave(on ? off.filter((x) => x !== s.id) : [...off, s.id])} /> : undefined}>{name || 'No name'}</Label>
    {out ? <Text size={2} tone="mut">Left out.</Text> : !any ? <Text size={2} tone="mut">{s.say}</Text> : <Stack gap={3}>{e.title !== undefined && <Field label="What" value={e.title} error={no.title} onInput={(title) => put(s.id, { title })} />}{e.text !== undefined && <Field label="What it says" rows={3} value={e.text} error={no.text} onInput={(text) => put(s.id, { text })} />}{e.day !== undefined && <Line gap={3}><Field type="date" label="Day" value={e.day} error={no.day} onInput={(day) => put(s.id, { day })} />{(e.time !== undefined || s.item?.type === 'task' || s.item?.type === 'event') && <Field type="time" label="Time" value={e.time ?? ''} error={no.time} onInput={(time) => put(s.id, { time })} />}</Line>}</Stack>}</section>; })}</Stack></Sheet>;
}
