// One ride or race in Astra, for the app to draw. What it says and what can be done with it are the web page's own (../screens/astra/event.tsx), and so are its sheets.
import { useEffect } from 'preact/hooks'; import { say as pass } from '@inflite/ui';
import { ago } from '../parts/words.ts'; import { me, online, seen, useRoute } from '../data.ts'; import { useSpaces } from '../parts/where.tsx';
import { mayJoin } from '../screens/astra/event-words.ts'; import { EVERY, LIST, Over, PLANS, PLAN_HINT, UNSCORED, factsOf, seenSaid, useOne, usePlan, useTable, type Got, type Opens } from '../screens/astra/event.tsx';
import { older } from './bits.ts'; import { eventPaper } from './events-paper.ts'; import { asksMore, deep14 } from './here.ts'; import type { Maker, MakerProps } from './made.ts'; import { AGAIN, lost } from './page-bits.ts'; import type { Part } from './paper.ts'; import { Not, sheet, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => !me.value || !p.id || !deep14() && asksMore(p.query, ['on']) ? <Not say={p.say} wait={false} /> : <Asks key={p.id} {...p} />;
export default Page;
function Asks({ at, id, shows, say }: MakerProps) {
  const r = useRoute('astra.event', { params: { id: id! } }), shell = useShellSaid(at), again = () => r.refresh(), on = shows && seen.value && online.value && r.data?.slot !== undefined;
  useEffect(() => { if (!on) return; const t = setInterval(() => { void again(); }, EVERY); return () => clearInterval(t); }, [on]);
  return r.data ? <Is of={r.data} notes={shell} from={r} say={say} again={again} /> : <Told say={say} of={r} again={again} />;
}
function Told({ say, of: r, again }: { say: MakerProps['say']; of: Pick<ReturnType<typeof useRoute<'astra.event'>>, 'error' | 'waiting'>; again: () => void }) { usePaper(say, r.error && !r.waiting ? lost('This event', r.error, online.value, { up: { href: LIST, label: 'Events' } }) : undefined, { [AGAIN]: again }); return null; }
/** (it does its own leaving, so that what came of it is said there) */
function Asking({ what, of: d, onClose }: { what: Opens; of: Got; onClose: () => void }) { const one = useOne({ of: d, opens: () => {} }); return <Over what={what} of={d} one={one} onClose={onClose} />; }
function Is({ of: d, notes, from, say, again }: { of: Got; notes: Part[]; from: { error: { code: string; message: string } | null; at: number }; say: MakerProps['say']; again: () => void }) {
  const { spaces } = useSpaces(), opens = (what: Opens) => sheet((shut) => <Asking what={what} of={d} onClose={shut} />), one = useOne({ of: d, opens }), { now, zone, away, doing } = one, e = d.event, table = useTable(d, now), plan = usePlan(e), chooses = !!(e.series && d.captain && mayJoin(e, now));
  const more = one.more.map((m, i) => ({ ...m, id: `more:${i}` }));
  usePaper(say, eventPaper({ event: e, rows: d.rows, ...(d.rounds ? { rounds: d.rounds } : {}), table: d.table ? { ...table, note: UNSCORED } : null, facts: factsOf(d, one.course, e.space ? spaces.find((s) => s.id === e.space)?.name : undefined), stage: one.stage, now, zone, account: one.account, sided: one.sided, full: one.full, joinable: one.joinable, relay: one.relay, off: away,
    ...(away && from.at ? { from: seenSaid(ago(from.at, now, zone)) } : {}), ...(doing.error ? { error: doing.error.message } : {}), main: one.main, more: more.map((m) => ({ id: m.id, label: m.label, ...(m.glyph ? { glyph: m.glyph } : {}), ...(m.href ? { href: m.href } : {}), ...(m.glyph === 'bin' ? { danger: true as const } : {}) })),
    ...(chooses ? { plan: { on: plan.shown ?? d.plan ?? '', items: PLANS.map((x) => ({ id: x.value, label: x.label })), hint: PLAN_HINT, ...(plan.error ? { error: plan.error.message } : {}) } } : {}), notes: [...notes, ...(away ? [] : older(from, online.value, { now, zone }))] }),
    { [AGAIN]: again, plan: (v) => { if (v !== undefined) { if (away) pass('Choosing a plan needs a connection.'); else plan.put(v); } }, ...Object.fromEntries([...one.main.map((m) => [m.id, () => m.does?.()]), ...more.map((m) => [m.id, () => m.onPick?.()])]) }); return null;
}
