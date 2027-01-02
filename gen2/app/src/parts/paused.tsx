// Pausing an assistant, and what its own page says while it's stopped, whoever stopped it. Stopping it is at once. Letting it go on is for someone who's just shown it's them.
import { Button, Halted, Rows, Text, Thing } from '@inflite/ui';
import { call, confirmThen, refresh } from '../data.ts';
import { Trouble, useDoing } from './doing.tsx';
import type { Way } from './getting-in.ts';
import { useNow } from './now.ts';
import { barredSaid, betweenSaid, whyPaused } from './paused-said.ts';

export function useHold(w: Way) { const doing = useDoing(); return { doing, put: (on: boolean) => void doing.run(async () => { await confirmThen(() => call('access.hold', { params: { id: w.id }, body: { on } })); await refresh((n) => n === 'access.list' || n === 'access.sees'); }) }; }
/** For one that's going: it's stopped from its next question, and nothing it was let see is forgotten. */
export function PauseIt({ of: w }: { of: Way }) { const { doing, put } = useHold(w); return <><Trouble of={doing.error} /><Button wide disabled={!!doing.busy} onClick={() => put(true)}>{doing.busy ? 'Pausing it' : 'Pause it'}</Button></>; }
/** In place of what it may do, for one that's stopped. */
export function Stopped({ of: w, onEnd }: { of: Way; onEnd: () => void }) {
  const { zone } = useNow(), { doing, put } = useHold(w), p = w.paused, why = p && whyPaused(p.why), no = w.barred && barredSaid(w.barred, w.known), when = p && betweenSaid(p, zone), end = <Button kind="bad" wide onClick={onEnd}>End its access</Button>;
  return <>{no && <Halted glyph="lock" title={no.title}><Text>{no.says}</Text>{no.again && <Button kind="go" wide href="/settings/assistants">Add it again</Button>}</Halted>}
    {p && why && <Halted glyph="pause" title={why.title}><Text>{why.says}</Text>{why.maybe && <Text>{why.maybe}</Text>}<Trouble of={doing.error} />
      <Button kind="go" wide disabled={!!doing.busy} onClick={() => put(false)}>{doing.busy ? 'Letting it go on' : 'Let it go on'}</Button>{end}</Halted>}
    {p && p.why !== 'you' && <Rows>{when && <Thing glyph="clock" wrap title={when} />}{p.changed ? <Thing glyph="edit" wrap title="It put changes forward, too" detail="Anything it did is in Changes" href="/settings/changes" /> : <Thing glyph="check" wrap title="Nothing was changed" />}</Rows>}
    {!p && end}</>;
}
