// The jobs they’ve set up, and what they left, for the app to draw. It asks for what the web's own pages do, and answers what was left just as they do (../screens/jobs.tsx).
import { useRef, useState } from 'preact/hooks'; import { say as pass } from '@inflite/ui';
import { call, failed, me, online, refresh, useRoute } from '../data.ts'; import { approving, undoPlan } from '../parts/acts.tsx'; import { useNow } from '../parts/now.ts';
import { approveAll, inSight, type Came } from '../screens/ask/together.ts'; import { useClashes } from '../screens/ask/clashes.ts';
import { older } from './bits.ts'; import { backOf, here, jobsPaper, leftOf, ticked, turned, unkept, type CameOf } from './jobs-paper.ts'; import { asksMore, deep14 } from './here.ts'; import type { Does, Maker, MakerProps } from './made.ts'; import { AGAIN, lost } from './page-bits.ts'; import { Not, tried, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => !me.value || !deep14() && asksMore(p.query, ['start', 'to']) ? <Not say={p.say} wait={false} /> : <All {...p} />;
export default Page;
const UP = { href: '/settings', label: 'Settings' }, again = () => refresh((n) => n === 'jobs.list');
function All({ at, say }: MakerProps) {
  const r = useRoute('jobs.list', {}, { keep: false }), plans = useRoute('plans.list', {}, { hold: true }), clock = useNow(), shell = useShellSaid(at), [, draw] = useState(0), renew = () => draw((n) => n + 1);
  // (what's ticked is kept where a press reads it at once: Keep may come a moment after a tick, before the page has been drawn again)
  const t = useRef({ run: '', shown: null as string[] | null, unticked: [] as string[], stay: [] as string[], later: [] as string[], busy: '', giving: '' }).current, [gave, had] = useState<(Omit<CameOf, 'wrong'> & { of: Came[]; plans: string[] }) | undefined>(), /* (what couldn't be done is said by its name, so not once that's locked) */ came = gave && { ...gave, wrong: inSight(gave.of).flatMap((c) => c.wrong) };
  // (it waits for what was left, so that its name doesn't change under them)
  const jobs = r.data?.jobs, left = jobs && plans.data ? leftOf(jobs, plans.data.plans, clock) : [], one = here(left[0]) ? left[0] : undefined, clashes = useClashes((one?.open ?? []).filter((p) => p.from));
  if (one && t.run !== one.run.id && !t.busy) { t.run = one.run.id; t.shown = null; t.unticked = []; } if (one && !t.shown && (one.lines.length || !plans.stale)) t.shown = one.lines.map((l) => l.id);
  const doing = async (name: string, f: () => Promise<void>) => { if (t.busy || !online.value) return; t.busy = name; renew(); await tried(f); t.busy = ''; renew(); }, core = () => refresh((_, s) => s === 'core');
  const keep = () => one && doing('keep', async () => {
    const on = new Set(ticked(one, t.shown, t.unticked).map((l) => l.id)); if (!on.size) return; const got = await approveAll(one.open, (p, s) => on.has(`${p.id}/${s}`), approving, (e) => failed(e).message);
    had({ did: got.reduce((n, c) => n + (c.plan?.results.filter((x) => x.ok).length ?? 0), 0), of: got, busy: false, plans: got.flatMap((c) => c.plan ? [c.id] : []) });
    for (const p of one.open) if (![...on].some((l) => l.startsWith(`${p.id}/`))) await call('plans.dismiss', { params: { id: p.id } }); await core();
  });
  const none = () => one && doing('none', async () => { for (const p of one.open) await call('plans.dismiss', { params: { id: p.id } }); had({ did: 0, of: [], busy: false, plans: [] }); await core(); });
  const back = () => gave && doing('back', async () => { had({ ...gave, busy: true }); const not: string[] = []; for (const id of gave.plans) if (!await undoPlan(id, { quiet: true })) not.push(id);
    // (what couldn't be has said why, and is still there to be put back)
    had(not.length ? { ...gave, busy: false, plans: not } : undefined); await core(); if (!not.length) pass('Put back'); });
  const give = (id: string) => async () => {
    const its = backOf(jobs ?? []).find((b) => b.id === id)?.of.filter((j) => !t.stay.includes(j.id)); if (!its?.length || t.giving || !online.value) return; t.giving = id; renew();
    // (each is given to it by itself. One that couldn't be is still there, and still stopped)
    const x = await tried(async () => { try { for (const j of its) await call('jobs.give', { params: { id: j.id }, body: { access: id } }); } finally { void again(); } }); t.giving = ''; renew(); if (x.ok) pass(`${its[0]!.app!.name} can carry on`);
  };
  const does: Does = { [AGAIN]: () => { void r.refresh(); void plans.refresh(); }, keep, none, back,
    ...Object.fromEntries((one?.lines ?? []).map((l) => [`line:${l.id}`, (v?: string) => { if (t.busy) return; t.unticked = turned(one!, t.shown, t.unticked, l.id, v === 'on'); t.shown = one!.lines.map((x) => x.id); renew(); }])),
    ...Object.fromEntries(backOf(jobs ?? []).flatMap(({ id, of }): [string, Does[string]][] => [[`give:${id}`, give(id)], [`later:${id}`, () => { t.later.push(id); renew(); }], ...of.map((j): [string, Does[string]] => [`carry:${j.id}`, (v) => { t.stay = v === 'on' ? t.stay.filter((x) => x !== j.id) : [...new Set([...t.stay, j.id])]; renew(); }])])) };
  usePaper(say, jobs && (plans.data || plans.error && !plans.waiting) ? jobsPaper({ jobs, left, answering: { shown: t.shown, unticked: t.unticked, clashes: clashes.of, unsure: clashes.unsure, busy: t.busy }, came, stay: t.stay, later: t.later, giving: t.giving, off: !online.value, clock, notes: [...shell, ...older(r, online.value, clock), ...older(plans, online.value, clock)].filter((p, i, all) => all.findIndex((q) => q.id === p.id) === i) })
    : !online.value ? unkept('Your jobs', true, UP) : r.error && !r.waiting ? lost('Your jobs', r.error, online.value, { up: UP }) : undefined, does); return null;
}
