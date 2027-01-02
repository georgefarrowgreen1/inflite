// Fitness in Settings, for the app to draw (../screens/settings/fitness.tsx). A goal is set and changed on the sheet Fitness has for it.
import { useState } from 'preact/hooks';
import { online, useRoute } from '../data.ts';
import { useLatest } from '../parts/doing.tsx';
import { GoalSheet } from '../parts/fit/goal-sheet.tsx';
import { goalSaid, goalWent } from '../parts/fit/goals.ts';
import { homeOf } from '../parts/home.ts';
import { useNow } from '../parts/now.ts';
import { MOST, MapSources, keepFit, useAloud } from '../screens/settings/fitness.tsx';
import { fitPaper } from './iphone-paper.ts';
import type { MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { UP } from './settled-bits.ts';
import { FIRST, notGuest, settledAs, useOver } from './settled.tsx';
import { sheet, usePaper } from './wires.tsx';

function Page({ at, say }: MakerProps) {
  const r = useRoute('fitness.get', {}, { fresh: 60e3 }), f = r.data, { today } = useNow(), { its, can } = useAloud(), [aloud, said] = useState<boolean | null>(null), v = f?.version ?? 0, maps = useLatest((to: 'now' | 'ask') => keepFit(v, { maps: to })), ask = useLatest((to: boolean) => keepFit(v, { ask: to })), over = useOver(at, maps.error, ask.error), n = f?.numbers;
  usePaper(say, homeOf(r) === 'older' ? { title: 'Fitness', look: 'plain', up: UP, parts: [{ id: 'none', k: 'none', title: 'Your Fitness is still in the older InFlite', text: 'Its settings are there too. Once it’s been brought across, they’re here.', acts: [{ id: 'see', label: 'Go to Fitness', href: '/fitness' }] }] } : !f ? r.error && !r.waiting ? lost('Your Fitness settings', r.error, online.value, { up: UP }) : undefined
    : fitPaper({ ...over, numbers: [n?.ftp && `FTP ${Math.round(n.ftp.value)} W`, n?.max && `highest heart rate ${Math.round(n.max.value)}`, n?.weight && `${n.weight.value} kg`].filter(Boolean).join(', '), goals: f.goals.map((g) => ({ id: g.id, title: goalSaid(g, today), detail: goalWent(g, today), end: `${Math.round(g.share * 100)}%` })), most: MOST, maps: maps.shown ?? f.settings.maps, ask: ask.shown ?? f.settings.ask, ...(can && its ? { aloud: { on: aloud ?? its.isAloud(), says: its.ALOUD } } : {}) }), {
    ...FIRST, [AGAIN]: () => r.refresh(), goal: () => sheet((shut) => <GoalSheet was={undefined} onClose={shut} />), ...Object.fromEntries((f?.goals ?? []).map((g) => [`goal:${g.id}`, () => sheet((shut) => <GoalSheet was={g} onClose={shut} />)])),
    maps: (to) => { if (to === 'now' || to === 'ask') maps.put(to); }, ask: (to) => { if (to) ask.put(to === 'on'); }, aloud: (to) => { if (!to || !its) return; its.putAloud(to === 'on'); said(to === 'on'); }, whose: () => sheet((shut) => <MapSources onClose={shut} />) });
  return null;
}
export default settledAs(Page, notGuest);
