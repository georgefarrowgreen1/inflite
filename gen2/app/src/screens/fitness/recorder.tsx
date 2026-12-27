// Recording a ride, run or walk. `query`: session, route and sport. How it works is in ../../parts/ride/, and its door is ../record.tsx.
// Whatever there is of one decides what's here: nothing yet, one that's on, one that was cut off, one that's over, or one in another tab.
import { useEffect, useState } from 'preact/hooks';
import { Banner, Button, Card, Figure, Figures, RidePage, RoundButton, Text, Waiting, say } from '@inflite/ui';
import { online } from '../../data.ts'; import { back, go, useTitle, type ScreenProps } from '../../router.ts';
import { After } from '../../parts/ride/after.tsx'; import { Before } from '../../parts/ride/before.tsx'; import { Riding } from '../../parts/ride/riding.tsx';
import type { Review, Said } from '../../parts/ride/finish.ts';
import { recorder } from '../../parts/ride/here.ts';
import { CannotKeep, Refused, thisPhone } from '../../parts/ride/notes.tsx'; import { Road } from '../../parts/ride/road.tsx';
import type { Now, Other } from '../../parts/ride/runner.ts';
import { clock, cutSaid, farName, oneOf, otherNow, went } from '../../parts/ride/say.ts';
import { useDoing } from '../../parts/doing.tsx'; import { useNow } from '../../parts/now.ts';
import { saving } from '../../parts/rides.ts';

interface Over { id: string; started: number; one: string; metres: number; ms: number }
export default function Recorder({ query }: ScreenProps) {
  const now = recorder.now.value, done = recorder.done.value, other = recorder.other.value, [ready, set] = useState(false), [review, hold] = useState<Review | null>(null), [over, end] = useState<Over | null>(null), shown = review ?? done;
  // (there may be one here that it hasn't found yet, and asking what to record over it would be wrong)
  useEffect(() => { let on = true; void recorder.look().finally(() => { if (on) set(true); }); return () => { on = false; }; }, []); useEffect(() => { if (now) end(null); }, [now?.id]);
  useTitle(over ? 'Saved' : shown ? `Your ${oneOf(shown.ride.sport)}` : now ? now.name : 'Record');
  // (once it's saved the recorder has nothing of it, so what's on the screen is held until there's something to put there)
  const save = async (of: Review, said: Said) => { hold(of); try { const id = await recorder.save(said); end({ id, started: of.ride.started, one: oneOf(of.ride.sport), metres: of.of.metres, ms: of.of.now().ms }); } finally { hold(null); } };
  if (over) return <Kept of={over} />; if (shown) return <After key={shown.ride.id} of={shown} onSave={(said) => save(shown, said)} onGone={() => go('/fitness', { replace: true })} />;
  if (now) return now.cut !== undefined ? <Cut v={now} /> : <Riding key={now.id} v={now} />; if (other) return <Elsewhere of={other} />;
  return ready ? <Before query={query} /> : <RidePage title="Record" back={<RoundButton glyph="close" label="Close" onClick={back} />} foot={null}><Waiting label="Looking for a ride" /></RidePage>;
}
/** It stopped, and nobody asked it to. What happens next is theirs to say. */
function Cut({ v }: { v: Now }) {
  const doing = useDoing(), { now, zone } = useNow(), one = oneOf(v.sport), late = v.late ?? false, line = !v.indoor && recorder.fixes.value.length > 1;
  return <RidePage title={`Your ${one} is safe`} back={<RoundButton glyph="close" label="Leave it here for now" onClick={back} />}
    foot={<><Refused of={doing.error} /><Button kind={late ? 'go' : undefined} disabled={!!doing.busy} onClick={() => { void doing.run(() => recorder.finish(), 'finish'); }}>{doing.busy === 'finish' ? 'Finishing' : 'Finish and save'}</Button>{!late && <Button kind="go" disabled={!!doing.busy} onClick={() => { void doing.run(() => recorder.carryOn(), 'on'); }}>Carry on</Button>}</>}>
    <Banner>{cutSaid(v, now, zone)}</Banner>{v.held > 0 && v.where === 'page' && <CannotKeep one={one} />}<Card><Figures>{went(v.metres) && <Figure main value={farName(v.metres, v.sport)}>distance</Figure>}<Figure main={!went(v.metres)} value={clock(v.ms)}>time</Figure></Figures></Card>{line && <Card><Road id={v.id} on={false} /></Card>}
    <Text tone="mut">{late ? 'That’s more than a day ago, so it can’t be carried on with.' : 'If you carry on, the time since then counts as stopped, and no distance is added for it.'}</Text></RidePage>;
}
/** It's this tab's to show and that one's to steer. When that one's closed, it's found here by itself. */
function Elsewhere({ of }: { of: Other }) {
  const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []); const v = otherNow(of, Date.now()), over = v.state === 'finished';
  return <RidePage title={over ? 'Your last ride isn’t saved yet' : 'It’s recording in another tab'} back={<RoundButton glyph="close" label="Close" onClick={back} />} foot={<Button href="/">Go to Today</Button>}>
    <Card><Figures>{went(v.metres) && <Figure main value={farName(v.metres)}>distance</Figure>}<Figure main={!went(v.metres)} value={clock(v.ms)}>{v.state === 'paused' ? 'time, paused' : 'time'}</Figure></Figures></Card><Text tone="mut">{over ? 'It’s open in another tab. Save it there, then start another.' : 'Pause it, mark a lap or finish it there. If that tab’s been closed, it’s carried on here in a few seconds.'}</Text></RidePage>;
}
/** How long someone's kept waiting to see it before they're told it can go by itself. */
const PATIENT = 8000;
/** It's this device's to send now, whatever they do. With a connection it opens as soon as it's there. */
function Kept({ of }: { of: Over }) {
  const mine = saving.value.find((s) => s.start === of.started), [slow, set] = useState(false), up = online.value;
  useEffect(() => { const t = setTimeout(() => set(true), PATIENT); return () => clearTimeout(t); }, []);
  useEffect(() => { if (!mine && up) { say('Saved'); go(`/fitness/activities/${encodeURIComponent(of.id)}`, { replace: true }); } }, [!mine, up]);
  const why = mine?.say;
  return <RidePage title={why ? `Your ${of.one} is still only here` : up && !slow ? `Saving your ${of.one}` : `Saved on this ${thisPhone()}`} foot={<Button kind="go" href="/fitness">Done</Button>}>
    <Card><Figures>{went(of.metres) && <Figure main value={farName(of.metres)}>distance</Figure>}<Figure main={!went(of.metres)} value={clock(of.ms)}>time</Figure></Figures></Card>
    <Text live>{why ?? (!up ? `It goes to InFlite when there’s a connection.` : slow ? 'It’s on its way to InFlite, and goes by itself. You can leave this.' : 'Sending it to InFlite.')}</Text></RidePage>;
}
