// One assistant that's been let in: what it may see and do, and changing that. Less is at once. More is for someone who's just shown it's them.
import { useRef, useState } from 'preact/hooks';
import type { Reach } from '@inflite/contract';
import { Button, Detail, Heed, Onward, Out, Rows, Stack, Text, Thing } from '@inflite/ui';
import { call, confirmThen, refresh, useRoute } from '../data.ts';
import { go, useTitle, type ScreenProps } from '../router.ts';
import { toClaude } from '../parts/add-to.ts';
import { latelySaid, movedSaid } from '../parts/coming-back.ts';
import { useLatest } from '../parts/doing.tsx';
import { Ender } from '../parts/ender.tsx';
import { usedSaid, type Way } from '../parts/getting-in.ts';
import { LiveOnly } from '../parts/not-kept.tsx';
import { useNow } from '../parts/now.ts';
import { pausedAt } from '../parts/paused-said.ts';
import { PauseIt, Stopped } from '../parts/paused.tsx';
import { ReachLines, useShared } from '../parts/reach.tsx';
import { runOut, unchecked } from '../parts/reach-said.ts';
import { Gone, NeedsConnection } from '../parts/state.tsx';

export default function Assistant({ params }: ScreenProps) {
  const all = useRoute('access.list', {}), w = all.data?.access.find((x) => x.id === params.id && x.kind === 'app'); useTitle(w?.name ?? null);
  return <LiveOnly of={all} what="This assistant" lines={4}>{() => w?.reach ? <One key={w.id} of={w} reach={w.reach} /> : <Gone what="That assistant" href="/settings/access" back="See what can get in" why="Its access may have ended." />}</LiveOnly>;
}
/** Only what's different is sent: what it has for an hour is in the list of what it has, and stays for the hour. */
const changes = (was: Reach, to: Reach): Partial<Reach> => { const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b); return { ...(same(was.scopes, to.scopes) ? {} : { scopes: to.scopes }), ...(same(was.spaces, to.spaces) ? {} : { spaces: to.spaces }), ...(was.acts === to.acts ? {} : { acts: to.acts }), ...(was.until === to.until ? {} : { until: to.until }), ...(!!was.busy === !!to.busy ? {} : { busy: !!to.busy }) }; };
function One({ of: w, reach }: { of: Way; reach: Reach }) {
  const { now, zone } = useNow(), spaces = useShared(), [ending, end] = useState(false), moved = movedSaid(w, location.host), over = runOut(reach, now), gone = !!moved || over, held = !gone && !!(w.paused || w.barred), did = latelySaid(w.lately), not = unchecked(w), was = useRef(reach);
  // (what's tapped shows at once, and goes back if they stop, or if it couldn't be. Asking for a passkey is left to the server, which knows what's more than it was)
  const put = useLatest<Reach>(async (to) => { const body = changes(was.current, to); if (!Object.keys(body).length) return; await confirmThen(() => call('access.set', { params: { id: w.id }, body })); was.current = to; await refresh((n) => n === 'access.list' || n === 'access.sees'); }), shown = put.shown ?? reach; if (!put.shown) was.current = reach;
  const again = w.known && w.name === 'Claude' ? <Out kind="go" href={toClaude(location.origin)}>Add it again</Out> : <Button kind="go" href="/settings/assistants">Add it again</Button>;
  return <Detail title={w.name} lead={held && w.paused ? pausedAt(w.paused, now, zone) : w.used ? usedSaid({ ...w, here: false }, now, zone) : 'Not used yet'}><Stack>{not && <Heed>{`${not} Anything you let it see goes to whoever made it.`}</Heed>}
    {gone ? <><Text>{moved ? 'This was connected at an address InFlite no longer has, so it can’t reach you. Add it again, then end this one.' : 'Its time is up, so it can’t see or change anything. If you still want it, add it again, then end this one.'}</Text>{again}</>
      : held ? <Stopped of={w} onEnd={() => end(true)} />
      : <>{reach.spaces === 'all' && <Heed>It can see every space you’re in, as it could before. Choose which.</Heed>}
        <ReachLines of={shown} asked={w.asked ?? reach.scopes} known={!!w.known} spaces={spaces} now={now} zone={zone} onChange={put.put} error={put.error} busy />
        <Rows><Thing glyph="eye" wrap title={`See what ${w.name} sees`} detail="Your day, as it gets it" end={<Onward />} href={`/settings/access/${encodeURIComponent(w.id)}/sees`} /></Rows>
        <Text size={2} tone="mut">Less is at once. More needs your passkey.</Text></>}
    {did && <Text size={2} tone="mut">{`In the last 30 days: ${did.charAt(0).toLowerCase()}${did.slice(1)}.`}</Text>}<NeedsConnection>Changing this needs a connection.</NeedsConnection>
    {!gone && !held && <PauseIt of={w} />}{!held && <Button kind="bad" wide onClick={() => end(true)}>{gone ? 'End this one' : 'End its access'}</Button>}</Stack>
    {ending && <Ender of={w} onClose={() => end(false)} onEnded={() => { go('/settings/access', { replace: true }); }} />}</Detail>;
}
