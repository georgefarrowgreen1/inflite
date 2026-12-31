// A ride that's on while nothing that's kept is shown, as InFlite hasn't said for 30 days that it's still them (../../screens/connect.tsx). It goes on being recorded, and can be paused and
// finished. How far, how long and where aren't said. It's saved from its own page, once that's there again.
import { Banner, Button, Line } from '@inflite/ui';
import { useDoing } from '../doing.tsx'; import { recorder } from './here.ts'; import { CannotKeep, Refused } from './notes.tsx'; import { oneOf } from './say.ts';

export default function RideShut() {
  const v = recorder.now.value, done = recorder.done.value, other = recorder.other.value, doing = useDoing(), does = (what: 'pause' | 'carryOn' | 'finish') => { void doing.run(() => recorder[what](), what); };
  if (done) return <Banner>{`Your ${oneOf(done.ride.sport)} is safe on this device. You can save it once InFlite’s open.`}</Banner>;
  if (!v) return other && <Banner>{other.state === 'on' ? 'What you’re recording is still going, in another tab.' : 'What you were recording is safe, in another tab.'}</Banner>;
  const one = oneOf(v.sport), is = v.state === 'on';
  return <><Banner action={<Line gap={2}>{is ? <Button disabled={!!doing.busy} onClick={() => { does('pause'); }}>Pause</Button> : !v.late && <Button disabled={!!doing.busy} onClick={() => { does('carryOn'); }}>Carry on</Button>}<Button disabled={!!doing.busy} onClick={() => { does('finish'); }}>Finish</Button></Line>}>{is ? `Your ${one} is still being recorded.` : `Your ${one} is paused.`}</Banner><Refused of={doing.error} />{v.held > 0 && v.where === 'page' && <CannotKeep one={one} />}</>;
}
