// Fitness and Astra while they're in the older InFlite, for the app to draw from 14 on, in place of every one of their pages (run.tsx asks for it). And what the older Fitness left on this device, for its front page once it's here.
import { useRef, useState } from 'preact/hooks';
import { call, confirmThen, me, online, refresh, useRoute } from '../data.ts';
import { useOpening } from '../parts/astra-open.ts'; import { dayAt } from '../parts/words.ts';
import { useLeft } from '../screens/fitness/left-here.ts';
import { leftPart, olderPaper } from './deep-older.ts';
import type { Does, Maker } from './made.ts';
import type { Part } from './paper.ts';
import { tried, usePaper, useShellSaid } from './wires.tsx';

const Older: Maker = ({ at, say }) => {
  const none = !me.value?.has.gen1, of = useRoute('moves.list', none ? null : {}, { fresh: 20e3 }), id = at.startsWith('/astra') ? 'astra' : 'fitness', shell = useShellSaid(at), [busy, be] = useState(false),
    // (nothing's said of where Astra is while that's being found out, but what's been said stays as it's asked again)
    { asking, again } = useOpening(id === 'astra'), told = useRef(false), wait = of.waiting && !of.data || asking && !told.current; told.current ||= !wait;
  // (it asks who they are first. It can be left: it goes on by itself)
  const start = async () => { if (busy) return; be(true); await tried(async () => { await confirmThen(() => call('moves.start', { params: { id }, body: {} })); await refresh((n) => n === 'moves.list' || n === 'astra.home' || n === 'fitness.get'); }); be(false); };
  const retry = async () => { if (id === 'astra') return again(); be(true); await refresh((n) => n === 'fitness.get'); be(false); };
  usePaper(say, wait ? undefined : olderPaper({ id, none, move: of.data?.moves.find((m) => m.id === id), must: !!of.data?.must?.areas.includes(id), online: online.value, busy: busy || none && asking, notes: shell }), { start, retry }); return null;
};
export default Older;
/** `on`: this app can be told of it, and is looking. */
export function useLeftPart(on: boolean): { parts: Part[]; does: Does } {
  const { c, ride, kept, doing, wrong, today, zone, use, leave, save, away, notNow } = useLeft(on); if (!on) return { parts: [], does: {} };
  return { parts: leftPart({ changes: c ? { parts: c.parts, day: dayAt(zone, c.at) } : null, ride: ride ? { day: dayAt(zone, ride.start), metres: ride.metres } : null, astra: kept?.for === 'astra', today, busy: doing.busy || null, wrong: wrong?.message ?? null }), does: { 'left:use': use, 'left:leave': leave, 'left:save': save, 'left:later': notNow, 'left:away': away } };
}
