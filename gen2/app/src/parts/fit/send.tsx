// A workout, or a planned session, sent to a bike computer or a trainer: its file, and what to do with it there. None of them lets InFlite
// put one on by itself. The file's made by InFlite, fetched as soon as what it's for is known, so that a tap can hand it to another app.
import { useEffect, useState } from 'preact/hooks';
import { Button, Select, Sheet, Stack, Steps, Text, say } from '@inflite/ui';
import type { Workout } from '@inflite/contract';
import { call, failed, kept, online, type CallFailed } from '../../data.ts';
import { NeedsConnection } from '../state.tsx';
import { giveAway } from './picture.ts';
import { TO, kindsFor, type To } from './send.ts';

const keep = (file: File) => { const url = URL.createObjectURL(file), a = document.createElement('a'); a.href = url; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60e3); };
/** `id` is the workout's, or a session's: a session's own workout may be one that's nowhere else. */
export function SendWorkout({ id, workout, day, onClose }: { id: string; workout: Pick<Workout, 'name' | 'sport'>; /** the day it's for, which goes in the file's name */ day?: string; onClose: () => void }) {
  const all = kindsFor(workout.sport), [had, set] = useState<To | null>(null), to = had ?? 'garmin', name = [workout.name.replace(/[/\\:]/g, '-'), day].filter(Boolean).join(' '), [made, got] = useState<{ as: string; file: File } | null>(null), [error, fail] = useState<CallFailed | null>(null), [go, again] = useState(0), { as, steps, share, about } = TO[to], file = made?.as === as ? made.file : null; // (never the last one's, for the moment before this one's here)
  // (the one they used last time)
  useEffect(() => { void kept.get<To>('send-to').then((x) => { set(x && all.includes(x) ? x : 'garmin'); }, () => set('garmin')); }, []);
  useEffect(() => { let on = true; got(null); fail(null); if (!had || !online.value) return; void call('workouts.file', { params: { id }, query: { as } }).then(async (r) => { const b = await r.blob(); if (on) got({ as, file: new File([b], `${name}.${as}`, { type: b.type || 'application/octet-stream' }) }); }).catch((e: unknown) => { if (on) fail(failed(e)); }); return () => { on = false; }; }, [id, had, go, online.value]);
  const hands = !!share && !!file && !!navigator.canShare?.({ files: [file] }), pick = (x: To) => { set(x); void kept.set('send-to', x); };
  const give = async () => { if (!file) return; if (hands) { const how = await giveAway(file, workout.name); if (how !== 'stopped') say(how === 'shared' ? 'It’s on its way' : `${file.name} is in your downloads`); return; } keep(file); say(`${file.name} is in your downloads`); };
  return <Sheet title={`Send “${workout.name}”`} onClose={onClose} footer={error ? <Button onClick={() => again(go + 1)}>Try again</Button> : <Button kind="go" disabled={!file || !online.value} onClick={() => { void give(); }}>{online.value && !file ? 'Getting the file' : hands ? 'Share the file' : 'Download the file'}</Button>}><Stack>
    <Select label="Where to" value={to} onChange={pick} hint={about} options={all.map((x) => ({ value: x, label: TO[x].name }))} />
    {error ? <Text tone="bad" live>{error.message}</Text> : <Steps>{steps(hands)}</Steps>}<NeedsConnection>The file needs a connection.</NeedsConnection></Stack></Sheet>;
}
