// One assistant that's been let in, and what it sees, for the app to draw. What it may do is changed on the web's own four sheets, by its own rules (../screens/assistant.tsx, ../parts/reach.tsx).
import { useEffect, useRef, useState } from 'preact/hooks';
import { sifted } from '@inflite/client';
import type { AnswerOf, Reach } from '@inflite/contract';
import { say as pass } from '@inflite/ui';
import { call, failed, online, useRoute, type CallFailed } from '../data.ts';
import { undoPlan, undoing } from '../parts/acts.tsx';
import { toClaude } from '../parts/add-to.ts';
import { movedSaid } from '../parts/coming-back.ts';
import { named } from '../parts/done-by.tsx';
import { Ender } from '../parts/ender.tsx';
import { usedSaid, type Way } from '../parts/getting-in.ts';
import { useNow } from '../parts/now.ts';
import { barredSaid, betweenSaid, pausedAt, whyPaused } from '../parts/paused-said.ts';
import { useHold } from '../parts/paused.tsx';
import { ReachSheet, useShared, type Which } from '../parts/reach.tsx';
import { byNow, elsewhere, runOut, said, seesOnly, unchecked } from '../parts/reach-said.ts';
import { undoVisit, visits } from '../parts/visits.ts';
import { addDays, dateName, timeAt, weekdayName } from '../parts/words.ts';
import { go } from '../router.ts';
import { useReach } from '../screens/assistant.tsx';
import { assistantPaper, seesPaper } from './access-paper.ts';
import { missing } from './bits.ts';
import type { MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { MORE, type Page as Paper } from './settled-bits.ts';
import { FIRST, away, settledAs, useOver, coming } from './settled.tsx';
import { sheet, tried, usePaper } from './wires.tsx';

const UP = { href: '/settings/access', label: 'What can get in' }, GONE: Paper = { title: 'That assistant', look: 'plain', up: UP, parts: [{ id: 'stand:gone', k: 'say', text: 'That assistant isn’t here. Its access may have ended.' }, { id: 'stand:to', k: 'acts', acts: [{ id: 'all', label: 'What can get in', href: '/settings/access' }] }] };
const useWay = (id: string) => { const all = useRoute('access.list', {}); return { all, w: all.data?.access.find((x) => x.id === id && x.kind === 'app' && x.reach) }; };
/** One of the four, as it stands now: what's pressed in it shows at once, and it's put right by what comes back. */
function Changing({ id, which, shut }: { id: string; which: Which; shut: () => void }) { const { w } = useWay(id); return w?.reach ? <One of={w} had={w.reach} which={which} shut={shut} /> : null; }
function One({ of: w, had, which, shut }: { of: Way; had: Reach; which: Which; shut: () => void }) { const { now, zone } = useNow(), spaces = useShared(), { shown, put, change } = useReach(w, byNow(had, now)); return <ReachSheet which={which} of={shown} asked={w.asked ?? had.scopes} known={!!w.known} spaces={spaces} now={now} zone={zone} onChange={change} onClose={shut} error={put.error} busy />; }

function Page({ at, say, id }: MakerProps) { const { all, w } = useWay(id!); return w ? <Its key={w.id} at={at} say={say} w={w} /> : <Without say={say} none={!!all.data} error={all.waiting ? null : all.error} again={() => all.refresh()} what="This assistant" />; }
function Without({ say, none, error, again, what }: { say: MakerProps['say']; none: boolean; error: CallFailed | null; again: () => void; what: string }) { usePaper(say, none ? GONE : error ? lost(what, error, online.value, { up: UP }) : undefined, { [AGAIN]: again }); return null; }
function Its({ at, say, w }: { at: string; say: MakerProps['say']; w: Way }) {
  const { now, zone } = useNow(), reach = byNow(w.reach!, now), spaces = useShared(), moved = movedSaid(w, location.host), gone = !!moved || runOut(reach, now), held = !gone && !!(w.paused || w.barred), { doing, put } = useHold(w), r = useRoute('access.did', { params: { id: w.id } }), [most, all] = useState(3), [busy, set] = useState(false), at1 = useRef(false), [not2, left] = useState<string[]>([]), did = r.data ? visits(r.data.did, zone) : null;
  const s = said(reach, spaces.spaces, { now, zone }), p = w.paused, why = p && whyPaused(p.why), no = w.barred && barredSaid(w.barred, w.known), over = useOver(at, doing.error), put2 = (f: () => Promise<unknown>) => { if (at1.current) return; at1.current = true; set(true); left([]); tried(async () => { try { await f(); await r.refresh(); } finally { at1.current = false; set(false); } }); };
  const not = unchecked(w), open = (which: Which) => () => sheet((shut) => <Changing id={w.id} which={which} shut={shut} />);
  usePaper(say, assistantPaper({ ...over, waits: coming(r), now, zone, id: w.id, name: w.name, lead: held && p ? pausedAt(p, now, zone) : w.used ? usedSaid({ ...w, here: false }, now, zone) : 'Not used yet', ...(not ? { not } : {}),
    ...(gone ? { gone: { says: moved ? 'This was connected at an address InFlite no longer has, so it can’t reach you. Add it again, then end this one.' : 'Its time is up, so it can’t see or change anything. If you still want it, add it again, then end this one.', out: !!w.known && w.name === 'Claude' } } : held ? { held: [...(no ? [{ title: no.title, says: [no.says], ...(no.again ? { again: true } : {}) }] : []), ...(p && why ? [{ title: why.title, says: [why.says, ...(why.maybe ? [why.maybe] : [])], goOn: true, ...(p.why !== 'you' ? { when: betweenSaid(p, zone) ?? undefined, changed: !!p.changed } : {}) }] : [])] } : { reach: { ...s, whose: spaces.of.data || reach.spaces !== 'all' && !reach.spaces.length ? s.whose : 'Yours, and some that’s shared', wide: reach.spaces === 'all' } }),
    did, ...(!r.data && r.error && !r.waiting ? { lost: `What ${w.name} has done couldn’t be read. ${r.error.message}` } : {}), most, not2, busy: busy || !!doing.busy, named }), {
    ...FIRST, see: open('see'), whose: open('whose'), acts: open('acts'), time: open('time'), pause: () => put(true), 'go-on': () => put(false), again: () => go('/settings/assistants'), add: () => away(toClaude(location.origin)), every: () => all((n) => n + MORE),
    end: () => sheet((shut) => <Ender of={w} onClose={shut} onEnded={() => { shut(); go('/settings/access', { replace: true }); }} />),
    ...Object.fromEntries((did ?? []).flatMap((v, i) => [...v.flatMap((d) => d.undo ? [[`undo:${d.undo}`, () => put2(() => undoPlan(d.undo!))] as const] : []), [`back:${i}`, () => put2(async () => { const x = await undoVisit(v, undoing); left(x.not); if (x.done) pass(x.not.length ? 'The rest was put back' : 'Put back'); })] as const])) });
  return null;
}

function SeesPage({ at, say, id }: MakerProps) { const { all, w } = useWay(id!); return w ? <Sees key={w.id} at={at} say={say} w={w} /> : <Without say={say} none={!!all.data} error={all.waiting ? null : all.error} again={() => all.refresh()} what="What it sees" />; }
type Day = AnswerOf<'day.get'>; type Its = AnswerOf<'access.sees'>;
function Sees({ at, say, w }: { at: string; say: MakerProps['say']; w: Way }) {
  const { now: t, today, zone } = useNow(), [next, turn] = useState(false), day = next ? addDays(today, 1) : today, mine = useRoute('day.get', { query: { from: day } }), { spaces } = useShared(), [held, set] = useState<{ day: string; mine: Day; its: Its } | null>(null), /* (the day as it was when it was held against theirs, without what's been locked since) */ both = held && { ...held, mine: sifted('day.get', held.mine), its: sifted('access.sees', held.its) }, [bad, fail] = useState<CallFailed | null>(null), [tries, again] = useState(0), over = useOver(at);
  // (asked as the web's own page asks: as soon as there's one of theirs from now to hold it against, and whenever that changes)
  const from = mine.data && !mine.stale ? mine.data : null, reach = JSON.stringify(w.reach);
  useEffect(() => { if (!from) return; let on = true; fail(null); call('access.sees', { params: { id: w.id }, query: { day } }).then((its) => { if (on) set({ day, mine: from, its }); }, (e) => { if (on) fail(failed(e)); }); return () => { on = false; }; }, [from, day, reach, tries]);
  const whose = (x: string) => x === 'me' ? 'Yours' : spaces.find((s) => s.id === x)?.name ?? 'Shared', now = both?.day === day ? both : null, its = byNow(w.reach!, t), off = !!movedSaid(w, location.host) || runOut(its, t) || !!(w.paused || w.barred), shut = off || !(both ? both.its.open : its.scopes.includes('day:read')), rest = elsewhere(its, !shut, off), theirs = its.spaces === 'all' ? 'Every space you’re in' : said(its, spaces, { now: t, zone }).whose, error = bad ?? (!mine.data && mine.error && !mine.waiting ? mine.error : null);
  usePaper(say, seesPaper({ ...over, id: w.id, name: w.name, lead: `${weekdayName(day)} ${dateName(day, today)}`, ...(shut ? { shut: { some: rest.some((x) => x.sees) } } : {}), rows: now && seesOnly(now.mine, now.its).map(({ of: m, sees }) => ({ id: m.id, title: m.title, detail: `${m.slot === 'timed' && m.at ? timeAt(zone, m.at) : m.slot === 'to-do' ? 'To do' : 'All day'}. ${whose(m.space)}`, sees })), next, rest: rest.map((x) => ({ id: x.of.id, label: x.label, detail: x.sees ? theirs : 'All of it', sees: x.sees })), missing: shut ? [] : missing(mine.data?.missing), ...(error ? { lost: error.code === 'offline' ? 'Seeing what it sees needs a connection.' : `What it sees couldn’t be read. ${error.message}` } : {}) }),
    { next: () => turn(!next), again: () => { void mine.refresh(); again(tries + 1); } });
  return null;
}
export const Assistant = settledAs(Page), SeesIt = settledAs(SeesPage);
