// One assistant that's been let in: what it may see and do, and changing that. Less is at once. More is for someone who's just shown it's them.
import { useRef, useState } from 'preact/hooks';
import type { Reach } from '@inflite/contract';
import { Button, Detail, Heed, Onward, Out, Rows, Stack, Text, Thing } from '@inflite/ui';
import { call, confirmThen, refresh, useRoute } from '../data.ts';
import { go, useTitle, type ScreenProps } from '../router.ts';
import { toClaude } from '../parts/add-to.ts';
import { movedSaid } from '../parts/coming-back.ts';
import { useLatest } from '../parts/doing.tsx';
import { DoneBy } from '../parts/done-by.tsx';
import { Ender } from '../parts/ender.tsx';
import { usedSaid, type Way } from '../parts/getting-in.ts';
import { LiveOnly } from '../parts/not-kept.tsx';
import { useNow } from '../parts/now.ts';
import { pausedAt } from '../parts/paused-said.ts';
import { PauseIt, Stopped } from '../parts/paused.tsx';
import { ReachLines, useShared } from '../parts/reach.tsx';
import { byNow, changes, lessOf, runOut, unchecked } from '../parts/reach-said.ts';
import { Gone, NeedsConnection } from '../parts/state.tsx';

export default function Assistant({ params }: ScreenProps) {
  const all = useRoute('access.list', {}), w = all.data?.access.find((x) => x.id === params.id && x.kind === 'app'); useTitle(w?.name ?? null);
  return <LiveOnly of={all} what="This assistant" lines={4}>{() => w?.reach ? <One key={w.id} of={w} reach={w.reach} /> : <Gone what="That assistant" href="/settings/access" back="See what can get in" why="Its access may have ended." />}</LiveOnly>;
}
/** Changing what it may do, and how that stands on the way: its own page's, and the iPhone app's (../native/assistant-page.tsx). `reach`: as it is now. */
export function useReach(w: Pick<Way, 'id'>, reach: Reach) {
  const now = useNow().now, was = useRef(reach), last = useRef(reach);
  // (what's tapped shows at once, and goes back if they stop, or if it couldn't be. Asking for a passkey is left to the server, which knows what's more than it was)
  // (and what only takes away goes by itself, before anything that needs one, and even if they stop at that: it's never lost with the rest)
  const send = async (to: Reach) => { const body = changes(was.current, to); if (!Object.keys(body).length) return; await confirmThen(() => call('access.set', { params: { id: w.id }, body })); was.current = to; }, less = (to: Reach) => send(lessOf(was.current, to));
  const put = useLatest<Reach>(async (to) => { try { await less(to); try { await send(to); } catch (e) { await less(last.current).catch(() => {}); throw e; } } finally { await refresh((n) => n === 'access.list' || n === 'access.sees'); } }), shown = byNow(put.shown ?? reach, now); if (!put.shown) was.current = reach;
  return { shown, put, change: (to: Reach) => { last.current = to; put.put(to); } };
}
function One({ of: w, reach: had }: { of: Way; reach: Reach }) {
  const { now, zone } = useNow(), reach = byNow(had, now), spaces = useShared(), [ending, end] = useState(false), moved = movedSaid(w, location.host), over = runOut(reach, now), gone = !!moved || over, held = !gone && !!(w.paused || w.barred), not = unchecked(w);
  const { shown, put, change } = useReach(w, reach);
  const again = w.known && w.name === 'Claude' ? <Out kind="go" href={toClaude(location.origin)}>Add it again</Out> : <Button kind="go" href="/settings/assistants">Add it again</Button>;
  return <Detail title={w.name} lead={held && w.paused ? pausedAt(w.paused, now, zone) : w.used ? usedSaid({ ...w, here: false }, now, zone) : 'Not used yet'}><Stack>{not && <Heed>{`${not} Anything you let it see goes to whoever made it.`}</Heed>}
    {gone ? <><Text>{moved ? 'This was connected at an address InFlite no longer has, so it can’t reach you. Add it again, then end this one.' : 'Its time is up, so it can’t see or change anything. If you still want it, add it again, then end this one.'}</Text>{again}</>
      : held ? <Stopped of={w} onEnd={() => end(true)} />
      : <>{reach.spaces === 'all' && <Heed>It can see every space you’re in, as it could before. Choose which.</Heed>}
        <ReachLines of={shown} asked={w.asked ?? reach.scopes} known={!!w.known} spaces={spaces} now={now} zone={zone} onChange={change} onOpen={put.clear} error={put.error} busy />
        <Rows><Thing glyph="eye" wrap title={`See what ${w.name} sees`} detail="Your day, as it gets it" end={<Onward />} href={`/settings/access/${encodeURIComponent(w.id)}/sees`} /></Rows>
        <Text size={2} tone="mut">Less is at once. More needs your passkey.</Text></>}
    <DoneBy id={w.id} name={w.name} /><NeedsConnection>Changing this needs a connection.</NeedsConnection>
    {!gone && !held && <PauseIt of={w} />}{!held && <Button kind="bad" wide onClick={() => end(true)}>{gone ? 'End this one' : 'End its access'}</Button>}</Stack>
    {ending && <Ender of={w} onClose={() => end(false)} onEnded={() => { go('/settings/access', { replace: true }); }} />}</Detail>;
}
