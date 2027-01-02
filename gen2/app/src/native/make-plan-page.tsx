// Making a plan, or changing it, for the app to draw from 14 on: a question to a page. What's kept, what's sent and the way back from it are the web's own (../screens/fitness/making.ts), and so is the draft, which either can carry on with. An app from before is left to the web's page, as it was.
import { useState } from 'preact/hooks';
import type { Fitness, Race } from '@inflite/contract';
import { online, useRoute } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { go } from '../router.ts';
import { leftSaid, raceId, useHad, useMaking, usePreview } from '../screens/fitness/making.ts';
import { changing, settingsOf, type PlanDraft } from '../screens/fitness/plan-draft.ts';
import { useFitnessHome } from '../screens/fitness/reads.ts';
import { STEP, askPaper, backOf, clashPaper, firstOf, nextOf, seePaper, stuckAt, toldTo, type Press, type Q } from './deep-make-plan.ts';
import { deep14 } from './here.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, usePaper, useShellSaid } from './wires.tsx';

const MakePlan: Maker = (p) => { const { is } = useFitnessHome(); return !deep14() || is === 'older' ? <Not say={p.say} wait={false} /> : <Whole {...p} />; };
export default MakePlan;
function Whole(p: MakerProps) {
  const of = useRoute('fitness.get', {}), races = useRoute('races.list', {}), f = of.data, all = races.data?.races, bad = !f ? of : !all ? races : null, { today } = useNow(), had = useHad(today), again = async () => { await Promise.all([of.refresh(), races.refresh()]); };
  return f && all && had !== undefined ? <Making {...p} f={f} races={all} had={had} again={again} /> : <Wait say={p.say} paper={bad?.error && !bad.waiting ? lost('Your plan', bad.error, online.value, { up: { href: '/fitness/plan', label: 'Plan' } }) : undefined} again={() => { void again(); }} />;
}
const Wait = ({ say, paper, again }: { say: MakerProps['say']; paper: Parameters<typeof usePaper>[1]; again: () => void }) => { usePaper(say, paper, { [AGAIN]: again }); return null; };
function Making({ at, say, f, races, had, again }: MakerProps & { f: Fitness; races: Race[]; had: PlanDraft | null; again: () => Promise<void> }) {
  const m = useMaking({ f, races, had, again }), { d, today, set, to } = m, coming = races.filter((r) => r.day >= today), [asked, ask] = useState<{ q: Q; flow: boolean } | null>(null), notes = useShellSaid(at), seeing = d.on === 'see' && !m.clash, preview = usePreview(seeing ? settingsOf(d, today) : null), left = m.old ? leftSaid(had?.at ?? d.at, m.now, m.zone, today) : null;
  // (the question they're at is one of the draft's own step: come back to another day, it's the first of that)
  const here = asked && STEP[asked.q] === d.on ? asked : { q: d.on === 'see' ? 'for' as const : firstOf(d.on, d, coming, today), flow: true }, { q } = here, open = (x: Q, p: Partial<PlanDraft> = {}, flow = true) => { ask({ q: x, flow }); to(STEP[x], p); };
  const onward = (x: Q, p: Partial<PlanDraft> = {}) => { const now = { ...d, ...p }; if (stuckAt(x, now, today)) { set(p); m.trying(true); return; } const next = nextOf(x, now, coming, here.flow); if (next) open(next, p, here.flow); else { ask(null); to('see', p); } };
  const got = m.clash ? clashPaper({ now: f, d, today, races }) : seeing ? seePaper({ d, today, races, numbers: f.numbers, change: m.change, online: online.value, busy: !!m.doing.busy, preview: preview.data, error: preview.error?.message ?? null, wrong: m.doing.error?.message ?? null, left, notes }) : askPaper({ q, d, today, races: coming, tried: m.tried, change: changing(f.settings, today), left, flow: here.flow, notes });
  const press = (p: Press) => (value = '') => {
    if (p === 'save') return m.doing.busy || !preview.data ? undefined : m.save(); if (p === 'afresh') { ask(null); return m.afresh(); } if (p === 'mine') return m.mine(); if (p === 'preview') return preview.again(); if (p === 'back') { const b = backOf(q, d, coming); return b ? open(b) : d.been ? (ask(null), to('see')) : go('/fitness/plan'); }
    if ('to' in p) return open(p.to, {}, ['for', 'which', 'follow', 'lean', 'usual', 'ftp'].includes(p.to)); if ('skip' in p) return onward(p.skip, { numbers: { ...d.numbers, [p.skip]: '' } });
    if ('next' in p) return onward(p.next, p.value && (p.next === 'ftp' || p.next === 'heart') ? { numbers: { ...d.numbers, [p.next]: p.value } } : {}); const now = toldTo(p.told, value, d, { today, races, id: raceId }); if (now && Object.keys(now).length) set(now);
  };
  const does: Does = Object.fromEntries(Object.entries(got.does).map(([k, p]) => [k, press(p)])); usePaper(say, got.paper, does); return null;
}
