// "Recording, 1:12:04, 31.4 km", at the top of every screen while a ride's on, in this tab or another. The shell draws it while there's one
// open (RIDE in ./db.ts), and only for whose it is. One that was cut off, or is over and isn't saved, says so here, with the way on.
import { useEffect, useState } from 'preact/hooks';
import { Banner, Button, Line, RecordBar } from '@inflite/ui';
import { go } from '../../router.ts';
import { useDoing } from '../doing.tsx'; import { useNow } from '../now.ts';
import './habits.ts'; import { recorder } from './here.ts';
import { CannotKeep, Refused } from './notes.tsx';
import { barSaid, clock, cutSaid, farName, oneOf, otherNow, went } from './say.ts';

const HREF = '/fitness/record';
export default function RideBar() {
  const v = recorder.now.value, done = recorder.done.value, other = recorder.other.value, doing = useDoing(), { now, zone } = useNow(), [, tick] = useState(0), theirs = !v && !done && other?.state === 'on';
  useEffect(() => { if (!theirs) return; const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, [theirs]);
  const does = (what: 'carryOn' | 'finish') => { void doing.run(() => recorder[what](), what).then((r) => { if (r.ok && what === 'finish') go(HREF); }); };
  if (done) return <Banner action={<Button href={HREF}>Look and save</Button>}>{`Your ${oneOf(done.ride.sport)} isn’t saved yet: ${[!done.ride.indoor && went(done.of.metres) && farName(done.of.metres, done.ride.sport), clock(done.of.now().ms)].filter(Boolean).join(', ')}.`}</Banner>;
  if (v?.cut !== undefined) return <><Banner action={<Line gap={2}><Button disabled={!!doing.busy} onClick={() => does('finish')}>Finish and save</Button>{!v.late && <Button disabled={!!doing.busy} onClick={() => does('carryOn')}>Carry on</Button>}</Line>}>{cutSaid(v, now, zone)}</Banner><Refused of={doing.error} /></>;
  if (v) return <><RecordBar said={barSaid(v)} href={HREF} paused={v.state === 'paused'} />{v.held > 0 && v.where === 'page' && <CannotKeep one={oneOf(v.sport)} />}</>;
  // (it's the other tab's to steer, so what's there to open is only what that one's doing)
  return !other ? null : <RecordBar said={other.state === 'finished' ? 'Your last ride isn’t saved yet. It’s open in another tab.' : `${barSaid(otherNow(other, Date.now()))}, in another tab`} href={HREF} paused={other.state !== 'on'} />;
}
