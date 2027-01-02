// Looking ahead, for the app to draw from 14 on (../screens/money/ahead.tsx): what dividends could come to a month, a dot for each of twenty years, and everything it's reckoned from. The sums are the web page's own (../screens/money/earn.ts).
// It's arithmetic and not a forecast, so it's dotted and says “about”, and there's no goal until someone sets one. Pure.
import { growing, percent, pounds, project, reachSaid, roughly, type Plan } from '../screens/money/earn.ts';
import { list, quietly } from './bits.ts';
import { INK, shareOf, tell } from './deep-bits.ts';
import { INVESTED, along, inPounds, veiled } from './held-bits.ts';
import type { Page } from './page-bits.ts';
import type { Part } from './paper.ts';
import type { Deep } from './parts-deep.ts';

export interface Ahead {
  hidden: boolean; online: boolean; /** where they start from (earn.ts, `startOf`). Null: there's nothing of theirs to go by, and `why` says which */ from: { worth: number; yield: number; year: number } | null; why: 'prices' | 'unsure' | 'none';
  plan: Plan; /** how fast theirs have grown, per cent a year */ theirs: number | null; /** this year, and how many are looked ahead */ first: number; years: number; /** some of what they've chosen isn't saved yet; and why it couldn't be */ waits: boolean; trouble?: string | undefined; foot: string[]; notes: Part[];
}
/** The least and the most a year's growth can be set to, and by how much at a time. */
export const GROWTH = { from: -5, to: 10, step: .5 };
const PAGE = { title: 'Looking ahead', look: 'plain' as const, up: INVESTED }, BUT = 'It’s arithmetic, not a forecast: prices and dividends fall as well as rise.';
const WHY: Record<Ahead['why'], Part> = {
  prices: tell('none', 'Prices aren’t answering just now', { text: 'Looking ahead starts from what you hold is worth. This is here again once they do.' }), unsure: tell('none', 'Not known just now', { text: 'What these pay comes with their prices. It’s here again once they answer.' }),
  none: tell('none', 'Nothing of yours pays dividends yet', { text: 'When something you hold does, you can see here where it could get to.', acts: [{ id: 'income', label: 'Go to Dividends', href: '/money/income' }] }),
};

export function aheadPaper(o: Ahead): Page {
  const { from, plan, theirs, years } = o, foot = o.foot.flatMap((x, i) => quietly(`foot:${i}`, x)); if (!from) return { ...PAGE, parts: [...o.notes, WHY[o.why], ...foot] };
  const growth = growing(plan, theirs), { income, reach, taken } = project({ ...from, growth, adding: plan.adding, reinvest: plan.reinvest, goal: (plan.goal ?? 0) * 12 }), month = (y: number) => Math.round(y / 12), here = month(from.year), { goal } = plan, said = (t: number) => `About ${roughly(month(income[t]!))} a month`, [when, until] = goal ? reachSaid(goal, reach) : ['', ''];
  const near = !!goal && reach !== null && reach <= years, most = Math.max(...income.map(month), near ? goal : 0, 1) * 1.06, name = (t: number) => t ? String(o.first + t) : 'Now', last = name(years);
  const chart: Deep = {
    mark: 'dots', name: 'Dividends a month, for twenty years', inks: [INK.easy], rest: last, tall: 260, axis: income.flatMap((_, t) => t % 5 ? [] : [{ at: along(t, income.length), label: name(t) }]), figs: [], lead: goal ? { value: when, text: until } : { value: `About ${roughly(here)}`, text: 'a month now, if they pay what they did last year' },
    stops: income.map((y, t) => ({ id: name(t), at: along(t, income.length), values: [shareOf(month(y), most)], top: `About ${roughly(month(y))}`, foot: name(t), figs: [], ...(t === years ? {} : { title: t ? `${said(t)} in ${name(t)}` : `${said(0)} now`, text: BUT }), said: `${name(t)}. ${said(t)}` })),
    ...(near ? { band: { low: shareOf(goal, most), high: shareOf(goal, most), label: `${pounds(goal)} a month` } } : {}), title: `On these sums, ${said(years).toLowerCase()} in ${last}`, text: `${plan.reinvest ? '' : `Taken out, they come to ${roughly(taken)} over the ${years} years. `}${BUT}`, scale: inPounds(0, most),
  };
  const grew = theirs === null ? 'How yours have grown isn’t known.' : `Yours have ${theirs ? `${theirs < 0 ? 'fallen' : 'grown'} ${percent(Math.abs(theirs))} a year` : 'stayed level'}.`;
  return veiled({ ...PAGE, parts: [...o.notes, { id: 'ahead', k: 'deep', ...chart }, ...(goal ? [{ id: 'way', k: 'deepSplit' as const, title: 'Your goal', end: `${pounds(goal)} a month`, items: [{ id: 'now', part: Math.min(1, here / goal), ink: INK.easy, value: roughly(here), label: 'a month now' }] }] : []),
    ...list('sets', [{ id: 'goal', title: goal ? 'Change your goal' : 'Set a goal', detail: goal ? 'Or take it away' : 'What you’d like dividends to come to, a month', press: 'goal' }, { id: 'adding', title: 'Added each month', end: plan.adding ? pounds(plan.adding) : 'Nothing', press: 'adding' }], { title: 'What this assumes' }),
    { id: 'reinvest', k: 'choose', label: 'What happens to the dividends', items: [{ id: 'in', label: 'Dividends put back in' }, { id: 'out', label: 'Taken out' }], on: plan.reinvest ? 'in' : 'out' },
    { id: 'growth', k: 'slide', label: 'Growth a year', value: Math.min(GROWTH.to, Math.max(GROWTH.from, growth)), ...GROWTH, says: percent(growth), hint: `Of prices and dividends alike. ${grew}` },
    ...(plan.growth !== null && theirs !== null && plan.growth !== theirs ? [{ id: 'theirs', k: 'acts' as const, acts: [{ id: 'theirs', label: `Use ${percent(theirs)}, as yours have` }] }] : []),
    ...quietly('waits', o.waits && !o.online && 'What you choose is kept on this device until you’re online.'), ...(o.trouble ? [{ id: 'trouble', k: 'note' as const, text: o.trouble, bad: true, acts: [{ id: 'save', label: 'Try again' }] }] : []), ...foot] }, o.hidden);
}
