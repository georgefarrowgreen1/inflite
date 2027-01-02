// What an assistant asks of somebody, for the app to draw from 14 on: a job to read before it's theirs, what one left, a line to remember, and something it wants to see. What's asked for and what each answer does are the web's own pages' (../screens/jobs.tsx, likes.tsx, more.tsx).
import { useEffect, useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import type { AnswerOf } from '@inflite/contract';
import { call, confirmThen, failed, me, online, refresh, useRoute, type CallFailed } from '../data.ts';
import { UNSURE } from '../parts/checked-said.ts';
import { useDoing } from '../parts/doing.tsx';
import { STARTS, calledSaid, everySaid, halves, type Job } from '../parts/jobs-said.ts';
import { heedSaid, suggestedSaid, type Waits } from '../parts/likes.ts';
import { useNow } from '../parts/now.ts';
import { sharedOf } from '../parts/reach.tsx';
import { answeredSaid, moreSaid, unchecked, whoseIn } from '../parts/reach-said.ts';
import { timeAt } from '../parts/words.ts';
import { go } from '../router.ts';
import { glyphFor } from '../screens/jobs-left.ts';
import { When, named, useAskedJob, useLeft, type AskedJob } from '../screens/jobs.tsx';
import { LONG } from '../screens/likes.tsx';
import { deep14 } from './here.ts';
import type { Maker, MakerProps } from './made.ts';
import { jobPage, leftPage, likePage, morePage, only } from './near-ask.ts';
import { AGAIN, lost } from './page-bits.ts';
import type { Page as Said } from './page-bits.ts';
import type { Does } from './made.ts';
import { Not, sheet, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => { const what = p.at.split('/')[2], Of = what === 'job' ? Reads : what === 'left' ? Left : what === 'like' ? Like : More; return deep14() && me.value && (what === 'job' || !Object.keys(p.query).length) ? <Of key={p.at + (p.query.to ?? '') + (p.query.start ?? '')} {...p} /> : <Not say={p.say} wait={false} />; };
export default Page;
const wrongOf = (e: { message: string } | null | undefined) => e ? { wrong: e.message } : {};
function Says({ say, page, does }: Pick<MakerProps, 'say'> & { page: Said | undefined; does?: Does }) { usePaper(say, page, does ?? {}); return null; }

const JOBS = { href: '/settings/jobs', label: 'Jobs' }, toJobs = { id: 'jobs', label: 'See your jobs', kind: 'go' as const, href: JOBS.href };
function Reads({ at, query, say }: MakerProps) {
  const id = at.split('/')[3]!, all = useRoute('jobs.list', {}, { keep: false }), here = all.data?.jobs.find((j) => j.id === id), [had, keep] = useState<Job | null>(null), j = here ?? had, { start, to } = query; if (here && !had) keep(here);
  if (id === 'new') { const s = STARTS.find((x) => x.id === start); return <Job1 at={at} say={say} from={s ? { ...s, days: [...s.days] } : { name: '', say: '', days: [7], at: '18:00' }} title={s?.name ?? 'Write your own'} {...(to ? { to } : {})} />; }
  // (what's been shown stays while it's being answered, which takes it off the list)
  if (had && (had.state === 'waiting' || to)) return <Job1 at={at} say={say} job={had} from={had} title={had.name} {...(to ? { to } : {})} />;
  return <Says say={say} does={{ [AGAIN]: () => all.refresh() }} page={j ? j.state === 'waiting' || to ? undefined : only('You’ve said yes to this', `“${j.name}” is one of your jobs. You can change it or stop it there.`, [{ id: 'job', label: 'See this job', kind: 'go', href: `/settings/jobs/${j.id}` }], JOBS, [], false) : all.data ? only('This job isn’t here', 'You may have answered it, its seven days may be up, or it was for somebody else.', [toJobs], JOBS) : all.error && !all.waiting ? lost('This job', all.error, online.value, { up: JOBS }) : undefined} />;
}
function Job1({ at, say, ...its }: AskedJob & Pick<MakerProps, 'at' | 'say'>) {
  const { job: j, from, title } = its, d = useAskedJob(its), { w, it, name, waiting, able, those } = d, shell = useShellSaid(at), own = it?.reach?.acts === 'own';
  const when = () => sheet((shut) => <When of={w} clock={d.clock} onClose={shut} onDone={(x) => { d.set((was) => ({ ...was, ...x })); shut(); }} />);
  usePaper(say, jobPage({ title, lead: name ? `A job for ${name}` : 'A job for an assistant', heeds: [...(d.by?.mailed ? [`${d.by.known ? d.by.name : 'What wrote this'} has been able to read Mail, so this could have come from an email.`] : []), ...(it && !it.known ? [`InFlite can’t check who made this assistant. ${name} is only what it calls itself.`] : []), ...(those.of.data && waiting && !d.on ? [`${d.called} isn’t connected now. If you add this, it’s stopped until you give it to one that is.`] : [])],
    ...(!j && !named(from) ? { name: { value: w.name, most: 60 } } : {}), what: { label: d.written ? `What to do. ${d.written} wrote this` : 'What to do', value: w.say, most: 1000 }, ...(!waiting && able.length > 1 ? { who: { on: it?.id ?? '', items: able.map((x) => ({ id: x.id, label: calledSaid({ name: x.name, known: !!x.known }) })) } } : {}), when: `${everySaid(w.days)}, ${w.at}${d.clock ? ` ${d.clock}` : ''}`,
    ...(it && d.r ? { sees: { text: `What ${it.name} can see now, and no more: ${d.r.see.charAt(0).toLowerCase()}${d.r.see.slice(1)}. ${d.r.whose}`, href: `/settings/access/${encodeURIComponent(it.id)}` } } : {}), nothing: `It changes nothing by itself. What it finds is left for you, to keep or not.${own && it ? ` InFlite only knows it’s a job if ${it.name} says so as it starts. To be certain, leave ${it.name} on “Asks you first” in What can get in.` : ''}`,
    lacks: !!those.of.data && !waiting && !able.length, yes: d.doing.busy === 'yes' ? 'Adding it' : j && !waiting ? `Give it to ${d.called}` : 'Add it', no: 'Don’t', off: d.off || !d.whole || !waiting && !d.on, noOff: !!d.doing.busy || !!waiting && d.off, online: online.value, ...wrongOf(d.doing.error), notes: shell }), {
    name: (v) => d.set((was) => ({ ...was, name: v ?? '' })), what: (v) => d.set((was) => ({ ...was, say: v ?? '' })), who: (v) => { if (v) d.pick(v); }, when, no: d.no, 'yes:go': d.yes,
  }); return null;
}

function Left({ at, id, say }: MakerProps) {
  const d = useLeft(id!), { jobs, plans, r } = d, shell = useShellSaid(at), bad = !jobs.data ? jobs : plans;
  const page = !jobs.data || !plans.data ? bad.error && !bad.waiting ? lost('What was left', bad.error, online.value, { up: JOBS }) : undefined : !r && !d.its?.length && !d.came ? only('Nothing’s here', 'What a job leaves is kept for 30 days, and this may have been for somebody else.', [toJobs], JOBS)
    : leftPage({ title: d.title, lead: d.lead, heeds: [...d.heeds.map((x) => x.text), ...(d.hidden.unsure ? [UNSURE] : [])], lines: d.lines.map((l) => { const { title, detail } = halves(l.step.say), says = l.over ? `${detail ? `${detail}. ` : ''}The time for this has gone` : detail; return { id: l.id, title, ...(says ? { detail: says } : {}), glyph: glyphFor(l.step), on: d.on.includes(l), over: l.over }; }), votes: d.votes.map((p) => ({ id: p.id, title: `“${p.steps[0]!.item?.title ?? p.title}”`, detail: p.steps[0]!.say })),
      ...(r?.note ? { note: { by: d.whose, text: r.note } } : {}), busy: d.doing.busy || '', online: online.value, ...wrongOf(d.doing.error), last: d.last, said: !r?.put ? 'It left nothing for you to answer.' : `You’ve answered ${r.put === 1 ? 'this' : 'these'}. You kept ${r.kept || 'none'}${r.kept ? ` of ${r.put}` : ''}.`, ...(d.came ? { came: { did: d.came.reduce((n, c) => n + (c.plan?.results.filter((x) => x.ok).length ?? 0), 0), not: d.came.flatMap((c) => c.wrong) } } : {}), notes: shell });
  usePaper(say, page, { [AGAIN]: () => { void jobs.refresh(); void plans.refresh(); }, none: d.none, 'yes:go': d.keep, back: d.back, ...Object.fromEntries(d.lines.map((l) => [`tick:${l.id}`, (v?: string) => d.tick(l.id, v === 'on')])) }); return null;
}

const LIKES = { href: '/settings/likes', label: 'How I like things' };
function Like({ at, id, say }: MakerProps) {
  const all = useRoute('likes.waiting', {}, { keep: false }), here = all.data?.waiting.find((w) => w.id === id), [had, keep] = useState<Waits | null>(null), w = here ?? had, [text, write] = useState<string | null>(null), doing = useDoing(), { now, zone } = useNow(), shell = useShellSaid(at); if (here && !had) keep(here); const words = text ?? w?.say ?? '';
  const answer = (yes: boolean) => void doing.run(async () => { await call('likes.answer', { params: { id: w!.id }, body: yes ? { yes, say: words } : { yes } }); go(LIKES.href, { replace: true }); pass(yes ? 'Remembered' : 'It won’t be suggested again'); void refresh((n) => n === 'likes.get' || n === 'likes.waiting'); }, yes ? 'yes' : 'no'), heed = w && heedSaid(w);
  usePaper(say, w ? likePage({ by: suggestedSaid(w, zone, now), ...(heed ? { heed } : {}), text: words, most: LONG, busy: !!doing.busy, yes: doing.busy === 'yes', online: online.value, ...wrongOf(doing.error), notes: shell }) : all.data ? only('This suggestion isn’t here', 'You may have answered it, its seven days may be up, or it was for somebody else.', [{ id: 'likes', label: 'See how you like things', kind: 'go', href: LIKES.href }], LIKES) : all.error && !all.waiting ? lost('This suggestion', all.error, online.value, { up: LIKES }) : undefined, { [AGAIN]: () => all.refresh(), text: (v) => write(v ?? ''), no: () => answer(false), 'yes:go': () => answer(true) }); return null;
}

type Wanted = AnswerOf<'access.wanted'>; const IN = { href: '/settings/access', label: 'What can get in' };
function More({ at, id, say }: MakerProps) {
  // (asked for each time, and never this phone's copy: that could be a question that's been answered. `n`: which this is, so that nothing ticked for one is there for the next)
  const [q, show] = useState<{ of: Wanted; n: number; other: boolean } | null>(null), [bad, fail] = useState<CallFailed | null>(null), [answer, said] = useState<{ of: Wanted; yes: boolean; till: string | null } | null>(null), today = { id: 'today', label: 'Open Today', kind: 'go' as const, href: '/' };
  const look = async (other = false) => { fail(null); try { const of = await call('access.wanted', { params: { id: id! } }); show((was) => ({ of, n: (was?.n ?? 0) + 1, other })); } catch (e) { show(null); fail(failed(e)); } }; useEffect(() => { void look(); }, []);
  if (answer) { const s = answeredSaid(answer.of.name, answer.of.what, answer.yes, answer.till); return <Says say={say} page={only(s.title, s.lead, [{ id: 'its', label: `See what ${answer.of.name} can see`, href: `/settings/access/${encodeURIComponent(id!)}` }, today], IN, [], false)} />; }
  if (bad || !q) return <Says say={say} does={{ [AGAIN]: () => look() }} page={!bad ? undefined : bad.code === 'not_found' ? only('Nothing’s asking', 'An assistant’s question can be answered for ten minutes. If yours still needs something, ask it to try again.', [{ id: 'in', label: 'See what can get in', href: IN.href }, today], IN) : lost('What it wants', bad, online.value, { up: IN })} />;
  return <Wants key={q.n} at={at} id={id!} say={say} of={q.of} other={q.other} onOther={() => { void look(true); }} onNone={fail} onDone={(yes, till) => { said({ of: q.of, yes, till }); void refresh((n) => n === 'access.list' || n === 'access.sees'); }} />;
}
function Wants({ at, id, say, of: q, other, onOther, onNone, onDone }: Pick<MakerProps, 'at' | 'say'> & { id: string; of: Wanted; other: boolean; onOther: () => void; onNone: (e: CallFailed) => void; onDone: (yes: boolean, till: string | null) => void }) {
  const { now, zone } = useNow(), shell = useShellSaid(at), shared = q.what === 'shared', all = useRoute('spaces.list', shared || q.reach.more?.spaces.length ? {} : null), spaces = sharedOf(all.data?.spaces), had = q.reach.spaces, left = spaces.filter((s) => had !== 'all' && !had.includes(s.id)), [picked, pick] = useState<string[]>([]), doing = useDoing(), s = moreSaid(q, spaces, { now, zone }), not = unchecked({ kind: 'app', known: q.known, name: q.name });
  const put = (body: Parameters<typeof call<'access.more'>>[1]['body'], name: string) => void doing.run(async () => {
    try { await confirmThen(() => call('access.more', { params: { id }, body })); onDone(body.yes, body.yes && body.hour ? timeAt(zone, q.reach.more && Date.parse(q.reach.more.until) > Date.now() ? q.reach.more.until : Date.now() + 36e5) : null); }
    catch (e) { const f = failed(e); if (f.code === 'changed_elsewhere') onOther(); else if (f.code === 'not_found') onNone(f); else throw e; }
  }, name), yes = (hour: boolean) => put({ yes: true, what: q.what, hour, ...(shared && { spaces: picked }) }, hour ? 'hour' : 'end');
  usePaper(say, morePage({ title: s.title, lead: other ? 'It’s asking for this now, and not what was here before.' : 'It asked for this just now.', heeds: [...(not ? [`${not} Anything you let it see goes to whoever made it.`] : []), ...(s.heed ? [s.heed] : [])], ...(!shared ? {} : { spaces: !all.data ? all.error && !all.waiting ? 'lost' as const : 'wait' as const : left.length ? left.map((x) => ({ id: x.id, title: x.name, detail: whoseIn(x, me.value?.account ?? ''), on: picked.includes(x.id) })) : spaces.length ? 'all' as const : 'none' as const }), hour: s.hour, after: [s.after, s.ends].filter(Boolean).join(' '), busy: doing.busy || '', off: shared && !picked.length, online: online.value, ...wrongOf(doing.error), notes: shell }), {
    spaces: () => all.refresh(), ...Object.fromEntries(left.map((x) => [`space:${x.id}`, (v?: string) => pick((was) => v === 'on' ? [...was.filter((y) => y !== x.id), x.id] : was.filter((y) => y !== x.id))])), 'yes:go': () => yes(true), end: () => yes(false), no: () => put({ yes: false, what: q.what }, 'no'),
  }); return null;
}
