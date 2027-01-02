// A plan or a vote that's waiting for a yes, for the app to draw from 14 on. What's asked for, and what a yes, a no and a switch do, are Ask's own page's (../screens/ask/one-plan.ts, ../screens/ask/vote.ts).
import { call, confirmThen, me, online, refresh, useRoute } from '../data.ts';
import { say as pass } from '@inflite/ui';
import { undoPlan } from '../parts/acts.tsx';
import { UNSURE, clashSaid, untickSaid } from '../parts/checked-said.ts';
import { useShown } from '../parts/days.tsx';
import { useNow } from '../parts/now.ts';
import { addDays } from '../parts/words.ts';
import { wroteSaid } from '../screens/ask-people.tsx';
import { ATONCE, INCHAT, offerOf, useOnePlan, usePlan, type OnePlan } from '../screens/ask/one-plan.ts';
import { ChangeSheet, useHere, wordsOf } from '../screens/ask/offer.tsx';
import { proposedBy } from '../screens/ask/planner.ts';
import { useVote, type Vote } from '../screens/ask/vote.ts';
import { hears, isVote } from '../screens/ask/votes.ts';
import { older } from './bits.ts';
import { deep14 } from './here.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { dayOfIt, donePage, noPlan, votePage, yesPage } from './near-yes.ts';
import { AGAIN, lost } from './page-bits.ts';
import type { Part } from './paper.ts';
import { Not, sheet, tried, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => deep14() && me.value && p.id && !Object.keys(p.query).length ? <One key={p.id} {...p} /> : <Not say={p.say} wait={false} />;
export default Page;
type Say = Pick<MakerProps, 'say'> & { notes: Part[] };
function One({ at, id, say }: MakerProps) {
  const one = useOnePlan(id!), { r, p, dropped, came, had, gone, hers, made } = one, shell = useShellSaid(at), clock = useNow(), notes = [...shell, ...older(r, online.value, clock)];
  if (!r.data) return <Said say={say} page={r.error && !r.waiting ? lost('This plan', r.error, online.value, { up: { href: '/ask', label: 'Ask' } }) : undefined} does={{ [AGAIN]: () => r.refresh() }} />;
  if (dropped || !p) return <Said say={say} page={!dropped && r.waiting ? undefined : noPlan(dropped)} />; const drop = () => gone({ ...(p.from ? { from: p.from.name } : {}) });
  return isVote(p) ? <Asks key={id} say={say} notes={notes} of={p} since={p.id !== id && p.state === 'proposed'} again={r.refresh} onDropped={drop} /> : <Waits key={p.id} say={say} notes={notes} of={p} all={r.data.plans} since={p.id !== id && p.id !== hers} onMade={made} came={came} onCame={had} again={r.refresh} onDropped={drop} />;
}
function Said({ say, page, does }: Pick<MakerProps, 'say'> & { page: ReturnType<typeof noPlan> | undefined; does?: Does }) { usePaper(say, page, does ?? {}); return null; }

function Waits({ say, notes, ...its }: OnePlan & Say) {
  const { of: p, came } = its, d = usePlan(its), { o, others, clock } = d, here = useHere([o, ...others.map(offerOf)].flatMap((x) => x.steps), d.waiting), day = dayOfIt(o.steps, here, clock.zone), days = useRoute('day.get', d.waiting && day ? { query: { from: day, to: addDays(day, 1) } } : null), show = useShown(), moments = day && days.data ? show(days.data.days).find((x) => x.date === day)?.moments : undefined;
  const from = p.from?.name ?? '', asks = d.chat ? INCHAT : d.may ? ATONCE : null;
  const answer = (yes: boolean) => { if (!asks || !p.from) return; const over = () => { if (asks === INCHAT) { d.talk(false); if (yes) d.offer(false); } else d.offer(false); }; if (!yes) { over(); return; } return tried(async () => { await confirmThen(() => call('access.set', { params: { id: p.from!.id }, body: { acts: asks.acts } })); await refresh((_, s) => s === 'identity'); pass(asks.did(from)); over(); }); };
  const change = () => sheet((shut) => <ChangeSheet of={o} onClose={shut} onDrop={() => { shut(); d.drop(); }} onSave={async (steps) => { await d.change(steps); shut(); }} />);
  const also = others.map((x) => ({ of: offerOf(x), on: d.ticked(x) })), ids = [...o.steps.map((s) => s.id), ...also.flatMap(({ of }) => of.steps.map((s) => `${of.id}/${s.id}`))], turns: Does = Object.fromEntries(ids.map((id) => [id, (v?: string) => d.toggle(id, v === 'on')]));
  const page = d.waiting ? yesPage({ plan: p, offer: o, also, here, ...(moments ? { moments } : {}), clock, online: online.value, busy: d.busy, unread: d.unread, by: p.from || p.by === 'rule' ? proposedBy(p) : '', words: wordsOf([o, ...also.map((x) => x.of)].flatMap((x) => x.steps), p.said), clash: [...d.into.map((x) => x.step), ...d.runs.map((x) => x.at)],
    heeds: [...(p.from ? d.into.map((x) => clashSaid(x, p.steps, from, clock)) : []), ...d.runs.flatMap(({ x, hits, at }) => d.on.includes(at) ? [clashSaid(hits, x.steps, x.from?.name ?? from, clock)] : []), ...(p.from && d.unsure ? [UNSURE] : [])], ...(p.from && d.into.length ? { under: untickSaid(d.into, p.steps, from) } : {}), cut: also.some(({ of, on }) => on.length > 0 && on.length < of.steps.length), ...(d.wrong ? { wrong: d.wrong } : {}), notes })
    : donePage({ plan: p, offer: o, also: d.did.map(offerOf), clock, online: online.value, busy: d.busy, not: d.not, ...(p.from && p.state !== 'undone' && came.some((x) => x.id === p.id && x.plan) ? { back: from } : {}), ...(asks ? { ask: { title: asks.title, text: asks.text(from), yes: asks.yes, no: asks.no } } : {}), ...(d.wrong ? { wrong: d.wrong } : {}), notes });
  usePaper(say, page, { ...turns, change, read: () => d.read(true), no: d.drop, 'yes:go': d.approve, [`undo:${p.id}`]: () => d.back(p.id), ...Object.fromEntries(d.did.map((x) => [`undo:${x.id}`, () => d.back(x.id)])), 'ask:yes': () => answer(true), 'ask:no': () => answer(false) }); return null;
}

function Asks({ say, notes, ...its }: Vote & Say) {
  const { of: p, since } = its, v = useVote(its), clock = useNow(), mine = v.mine.current.has(p.id), item = p.results.find((r) => r.ok)?.item, undone = p.state === 'undone', not = p.results.find((r) => !r.ok);
  const changed = mine || v.busy ? '' : v.swapped || v.other ? 'It’s been changed since you opened it, so read it again and choose who to ask.' : since ? 'It’s been changed since that link was made, so read it again.' : '';
  const done = p.state === 'proposed' ? undefined : !item && !undone ? { title: not ? 'That couldn’t be done' : 'This isn’t waiting any more', text: `Nobody was asked.${not?.message ? ` ${not.message}` : ''}`, undone: true } : { title: undone ? 'It’s been taken back' : v.to ? `${v.to.others} ${v.to.n === 1 ? 'has' : 'have'} been asked` : 'They’ve been asked', text: undone ? 'Nobody can answer it any more.' : `It’s in your calendar for each of those times, until you settle it on one.${p.from ? ` You can go back to ${p.from.name}.` : ''}`, ...(item ? { item } : {}), undone };
  usePaper(say, votePage({ plan: p, clock, wrote: wroteSaid(p, clock.now, clock.zone), could: v.all.data ? v.could : null, ...(v.to ? { to: v.to.id } : {}), changed, busy: v.busy, online: online.value, hears: hears(v.app, v.to, v.sees), ...(v.wrong ? { wrong: v.wrong } : {}), ...(!v.all.data && v.all.error && !v.all.waiting ? { lost: 'Your spaces couldn’t be opened.' } : {}), ...(done ? { done } : {}), notes }), {
    ...Object.fromEntries(v.could.map((x) => [`to:${x.id}`, () => { v.choose(x.id === v.to?.id ? '' : x.id); }])), no: v.no, 'yes:go': v.yes, spaces: () => v.all.refresh(), undo: () => v.doing(() => undoPlan(p.id, { quiet: true })),
  }); return null;
}
