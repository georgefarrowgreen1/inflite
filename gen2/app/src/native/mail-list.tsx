// Lists of letters for an app with the rebuilt pages to draw: a box, one address's mail, what a search finds, and Mail for somebody who has no address yet. It asks for what the web's list does (../screens/mail/list.tsx) and does the same with it.
// Nothing's marked as read from here but by pressing for it. What's on each is in ./deep-mail.ts.
import type { ComponentChild } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import type { AnswerOf } from '@inflite/contract';
import { call, me, online, refresh, useRoute } from '../data.ts';
import { SHOWS, askOf, boxHref, changesOf, claimable, claimed, inBox, isShown, itemOf, listingOf, settled, unreadLeft, type Act as Doing, type Listing, type Row as Letter, type Show } from '../parts/mail.ts';
import { useMailAccess } from '../parts/may-mail.tsx';
import { NO_MAIL } from '../parts/no-mail.ts';
import { useNow } from '../parts/now.ts';
import { useSettled } from '../parts/pick.tsx';
import { binDraft, change, draftHere, draftRows, foundNow, hold, readAll, under } from '../parts/post.ts';
import { useWhose } from '../parts/whose.ts';
import { go } from '../router.ts';
import { Sure } from '../screens/mail/choose.tsx';
import { DeleteSheet } from '../screens/mail/list.tsx';
import { unplanned } from '../screens/mail/plan.tsx';
import { sameAddress } from '../screens/mail/sender.tsx';
import { EmptySheet, EraseSheet, LaterSheet, useFromMail, useOwn } from '../screens/mail/shared.tsx';
import { missing, older } from './bits.ts';
import { boxPaper, choosePaper, noSuchBox, shutPaper } from './deep-mail.ts';
import { deep14 } from './here.ts';
import { laidOut, type Letters } from './mail-paper.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import type { Paper } from './paper.ts';
import { Not, picOf, sheet, tried, usePages, usePaper, useReadOn, useShellSaid } from './wires.tsx';

type Got = AnswerOf<'mail.list'>;
const CONNECT = { id: 'connect', label: 'Connect a mailbox', href: '/settings/connections', kind: 'go' as const };
/** One of the boxes, where the app has the rebuilt pages. */
const MailBox: Maker = (p) => deep14() && me.value ? noSuchBox(p.id) ? <Plain say={p.say} paper={noSuchBox(p.id)} /> : <MailList {...p} list={listingOf(p.id)} /> : <Not say={p.say} wait={false} />;
export default MailBox;
/** Whoever may not see mail is told why, and whoever has nowhere for it to come is asked for that first. */
export function MailList(p: MakerProps & { list: Listing }) {
  const { may, of } = useMailAccess(), { route: own, all, domain, choose, wait } = useOwn(), guest = me.value?.role === 'guest', up = { up: { href: '/library', label: 'Library' } };
  if (guest) return <Plain say={p.say} paper={shutPaper('Mail is for members', 'You’re a guest here, so there’s no inbox to show. What’s shared with you is in Today and your spaces.')} />;
  if (!may) return may === false ? <Plain say={p.say} paper={shutPaper('Mail isn’t on for you', NO_MAIL)} /> : <Plain say={p.say} paper={of.error && !of.waiting ? lost('Mail', of.error, online.value, up) : undefined} does={{ [AGAIN]: () => of.refresh() }} />;
  if (p.list === 'bin') { return <ToBin {...p} />; }
  // (what an address they had brought stays readable: only when there's nothing here is this all there is)
  return <Box key={`${p.list} ${p.query.at ?? ''}`} {...p} bare={!own.data || all.length ? null : choose ? <Choosing say={p.say} domain={domain} /> : <Plain say={p.say} paper={shutPaper('No mailbox yet', wait ?? 'Connect one you have already, and you can read and answer it here.', [CONNECT])} />} />;
}
function Plain({ say, paper, does }: { say: MakerProps['say']; paper: Omit<Paper, 'at'> | undefined; does?: Does }) { usePaper(say, paper, does); return null; }
function ToBin({ say }: MakerProps) { useEffect(() => { go('/bin?kind=mail', { replace: true }); }, []); return <Not say={say} wait />; }

function Box({ at, query, say, list, bare }: MakerProps & { list: Listing; bare: ComponentChild }) {
  const { now, zone, today } = useNow(), clock = { now, zone }, box = inBox(list), mailbox = query.at, { all: addresses } = useOwn(), whose = useWhose(), shell = useShellSaid(at), [typed, type] = useState(query.q ?? ''), asked = useSettled(typed.trim()), [show, setShow] = useState<Show | null>(null), [every, setEvery] = useState(false), [chosen, choose] = useState<ReadonlySet<string> | null>(null);
  useEffect(() => { if (query.q !== undefined) type(query.q); }, [query.q]);
  // (a search looks everywhere, so it's of everyone's. With no connection what's kept of the whole list is cut down here)
  const base = { ...(asked ? { box } : askOf(list)), ...(asked ? { q: asked } : list === 'inbox' ? { apart: '1' as const } : {}), ...(mailbox ? { mailbox } : {}) }, ask = show && online.value && !asked ? { ...base, show } : base, first = useRoute('mail.list', { query: ask }, { hold: true, fresh: 5000 }), jobs = under.value, data = first.data, by = JSON.stringify(ask);
  const rest = usePages<Got>(data?.next, (x) => x.next, (cursor) => useRoute('mail.list', { query: { ...ask, cursor } }, { hold: true }), by, true), moving = jobs.flatMap((j) => j.do === 'change' || j.do === 'read' ? [j] : []), crossing = useRoute('mail.crossing', me.value?.role === 'owner' ? {} : null, { fresh: 60e3 }).data?.state === 'switching';
  const letters = useMemo((): Letters => {
    const gone = new Set(jobs.flatMap((j) => j.do === 'bin' ? [j.id] : j.do === 'send' ? [j.draft.id] : [])), sorts = jobs.flatMap((j) => j.do === 'sender' && j.body.sort ? [j.body] : []), found = (all: Letter[]) => all.filter((r) => isShown(r, asked ? null : show)).map((r) => ({ ...r, found: foundNow(r) })), got = [...data?.threads ?? [], ...rest.pages.flatMap((p) => p.threads)], sort = 'sort' in ask ? ask.sort : undefined, apart = (r: Letter) => !!sort && sorts.some((d) => sameAddress(d.address, r.address) && d.sort !== sort);
    if (list === 'inbox' && !asked) return laidOut(found(got), found(data?.strangers ?? []), { moving, now, next: rest.more, gone, apart, isIn: (r) => !r.wary && !!whose.of(r.address) || jobs.some((j) => j.do === 'sender' && j.body.known && sameAddress(j.body.address, r.address)) });
    const seen = new Set<string>(), all = [...box === 'drafts' && !asked ? draftRows(jobs) : [], ...got].filter((r) => !gone.has(r.id) && !seen.has(r.id) && seen.add(r.id)); return { known: found(settled(all, box, moving, now, mailbox).filter((r) => !apart(r))), strange: [], rest: [] };
  }, [data, ...rest.pages, rest.more, jobs, now, whose.emails, show, by]), all = [...letters.known, ...letters.strange, ...letters.rest], things = useFromMail(all.some((r) => r.found.length > 0)), some = chosen ? all.filter((r) => chosen.has(r.id)) : [], look = useReadOn(rest, all.length, by);
  const parted = list === 'updates' || !!data?.split && (data.split.updates > 0 || data.split.from.length > 0), left = data?.split && unreadLeft(data.split, data.threads, moving, now), unread = all.filter((r) => r.unread).length, many = list === 'updates' || parted ? left?.[list === 'updates' ? 'updates' : 'people'] : data?.unread, whole = !asked && (!show || show === 'unread') && box === 'inbox';
  const done = () => choose(null), put = (on: Letter[], what: Doing, later?: { at: string | null; said: string }) => { if (on.length) change(on.map((r) => r.id), changesOf(what, box, later?.at), later ? { when: later.said } : {}); done(); };
  const wait = (on: Letter[]) => sheet((shut) => <LaterSheet n={on.length} set={on.length === 1 ? on[0]!.later : undefined} onClose={shut} onPick={(when, said) => { shut(); put(on, 'later', { at: when, said }); }} />);
  const drop = (on: Letter[]) => box !== 'drafts' ? put(on, 'bin') : sheet((shut) => <DeleteSheet n={on.length} onClose={shut} onDelete={() => { shut(); const had = on.map((r) => { const d = draftHere(r.id); void binDraft(r.id, d ?? { was: r.at }); unplanned(d?.plan); return d?.plan?.item; }); done(); if (on.length > 1 || !had[0]) pass(on.length === 1 ? 'Draft deleted' : `${on.length} drafts deleted`); }} />);
  const does: Does = { find: (v) => { type(v ?? ''); setShow(null); }, clear: () => type(''), show: (v) => setShow(v && Object.hasOwn(SHOWS, v) ? v as Show : null), 'show:all': () => setShow(null), more: look.on, every: () => setEvery(true), [AGAIN]: () => first.refresh(), choose: () => choose(new Set()), 'choose:stop': done, 'chosen:all': () => choose(new Set(all.map((r) => r.id))),
    // (up to the newest that's shown, so what comes meanwhile stays unread. One address's own count isn't known)
    readall: () => readAll({ until: all.reduce((a, r) => r.at > a ? r.at : a, ''), sort: list === 'updates' ? 'updates' : 'people', ...(mailbox ? { mailbox } : {}) }, mailbox ? rest.more ? 0 : unread : Math.max(many ?? 0, unread)),
    empty: () => sheet((shut) => <EmptySheet box="spam" n={rest.more || !data ? null : all.length} until={new Date(Math.max(first.at, ...all.map((r) => Date.parse(r.binned ?? r.at)))).toISOString()} onClose={shut} />), 'chosen:later': () => wait(some), 'chosen:bin': () => drop(some), 'chosen:erase': () => sheet((shut) => <EraseSheet ids={some.map((r) => r.id)} onDone={done} onClose={shut} />), 'at:': () => go(boxHref(list), { replace: true }) };
  for (const w of ['archive', 'inbox', 'flag', 'unflag', 'read', 'unread', 'spam'] as const) does[`chosen:${w}`] = () => put(some, w); for (const a of addresses) does[`at:${a.address}`] = () => go(boxHref(list, a.address), { replace: true });
  for (const r of all) { does[`archive:${r.id}`] = () => put([r], 'archive'); does[`inbox:${r.id}`] = () => put([r], 'inbox'); does[`later:${r.id}`] = () => wait([r]); does[`bin:${r.id}`] = () => drop([r]); does[`pick:${r.id}`] = (v) => choose((was) => { const next = new Set(was ?? []); if (v === 'on' || v === undefined && !next.has(r.id)) next.add(r.id); else next.delete(r.id); return next; }); }
  const waits = jobs.flatMap((j) => j.do === 'send' && !j.now ? [j.draft] : []); for (const d of waits) does[`hold:${d.id}`] = () => tried(() => hold(d));
  const none = !!bare && !all.length && !asked && !show && !data?.missing.length; if (none) return <>{bare}</>;
  return <><Plain say={say} does={does} paper={!data && !all.length ? first.error && !first.waiting ? lost('Your mail', first.error, online.value, { up: { href: '/mail', label: 'Mail' } }) : undefined : boxPaper({
    list, ...(mailbox ? { mailbox } : {}), addresses: addresses.map((a) => a.address), typed, asked, looks: query.q !== undefined, show, letters, every, next: !!data && rest.more, stuck: look.stuck, today, now, zone, usual: mailbox ?? addresses[0]?.address, notes: [...shell, ...older(first, online.value, clock), ...(online.value ? missing(data?.missing ?? []) : [])], waits, updates: list === 'inbox' && parted ? mailbox ? 0 : left?.updates ?? 0 : null, out: data?.out ?? 0, chosen, crossing,
    mayRead: whole && all.length > 0 && (mailbox ? unread > 0 : (many ?? unread) > 0), mayEmpty: box === 'spam' && all.length > 0 && !asked && !show && !mailbox, who: (r) => whose.of(r.address), face: (r) => picOf(whose.face(r)), added: (r) => r.found.some((f) => !!itemOf(things, f)),
  })} />{rest.draws}</>;
}
/** An address of their own: whether it's free is said as it's typed, and it's asked again before it's taken. */
function Choosing({ say, domain }: { say: MakerProps['say']; domain: string }) {
  const [typed, type] = useState(''), [wrong, setWrong] = useState(''), net = online.value, name = claimed(typed), amiss = claimable(typed), still = useSettled(name, 400), ideas = useRoute('mail.name', net ? { query: {} } : null, { keep: false, fresh: 600e3 }).data?.ideas ?? [], asked = useRoute('mail.name', net && still && !claimable(still) ? { query: { name: still } } : null, { keep: false, fresh: 60e3 });
  const known = name && still === name && !amiss ? asked.data : undefined, no = known?.free === false ? known.why ?? '' : '', couldnt = name && still === name && !amiss && !known && !asked.waiting && asked.error && asked.error.code !== 'offline' ? asked.error.message : '', does: Does = { name: (v) => { type(v ?? ''); setWrong(''); }, next: () => { const bad = !name ? 'Type the name you’d like.' : amiss || no; if (bad) return setWrong(bad); sheet((shut) => <Sure name={name} domain={domain} onClose={shut} onWrong={(w) => { shut(); setWrong(w); }} />); } }; for (const x of ideas) does[`idea:${x}`] = () => { type(x); setWrong(''); };
  usePaper(say, choosePaper({ domain, typed, wrong: wrong || no, hint: !net ? 'Whether it’s free can only be seen with a connection.' : couldnt || (name && amiss ? amiss : name && !known ? 'Seeing whether it’s free.' : ''), free: known?.free === true, ideas: ideas.filter((x) => x !== name), ready: net && !!name && !amiss && !no, busy: false }), does); return null;
}
/** Whether what's done here is done in a mailbox from before InFlite could, which is asked once. */
export const inStep = (all: string[], yes: boolean) => tried(async () => { if (yes) for (const address of all) await call('mail.address.set', { body: { address, mirror: true } }); await call('mail.settings', { body: { asked: true } }); await refresh((_, s) => s === 'mail'); pass(yes ? all.length === 1 ? `${all[0]} will be kept in step` : 'They’ll be kept in step' : 'Nothing there will change. You can turn it on in Settings'); });
