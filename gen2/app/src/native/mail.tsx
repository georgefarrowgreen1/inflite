// The inbox, for the app to draw: people's mail, with updates apart, as ../screens/mail/list.tsx has it. Nothing's marked as read from here but by pressing for it: a
// letter is opened, looked at and answered on the web's own page, where the guard says all it has to.
import { useMemo, useState } from 'preact/hooks';
import type { AnswerOf } from '@inflite/contract';
import { me, online, useRoute } from '../data.ts';
import { SHOWS, changesOf, isShown, itemOf, unreadLeft, type Row as Letter, type Show } from '../parts/mail.ts';
import { useMailAccess } from '../parts/may-mail.tsx';
import { useNow } from '../parts/now.ts';
import { change, foundNow, hold, readAll, under } from '../parts/post.ts';
import { useSettled } from '../parts/pick.tsx';
import { go } from '../router.ts';
import { useWhose } from '../parts/whose.ts';
import { sameAddress } from '../screens/mail/sender.tsx';
import { useFromMail, useOwn } from '../screens/mail/shared.tsx';
import { missing, older } from './bits.ts';
import { asksMore, deep14, glassy, whole } from './here.ts';
import { MailList, inStep } from './mail-list.tsx';
import { foundPaper, laidOut, mailPaper } from './mail-paper.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import type { Paper } from './paper.ts';
import { Not, picOf, tried, usePages, usePaper, useStrip, useShellSaid } from './wires.tsx';

type Got = AnswerOf<'mail.list'>;
/** The inbox as the web's page asks for it, so that it's one answer for both. */
const ASK = { box: 'inbox', sort: 'people', apart: '1' } as const;
const Mail: Maker = (p) => deep14() && me.value && (Object.keys(p.query).some((k) => k === 'q' || k === 'at') || me.value.role === 'guest') ? <MailList {...p} list="inbox" /> : <Front {...p} />;
const Front: Maker = (p) => { const { may } = useMailAccess(), odd = asksMore(p.query, ['at']) || !me.value || me.value.role === 'guest' || may === false; return may && (!odd || deep14() && !!me.value) ? <Box key={p.query.q ?? ''} {...p} /> : deep14() && me.value ? <MailList {...p} list="inbox" /> : <Not say={p.say} wait={!odd} />; };
/** The inbox, or looking through all of it: an address with `?q` begins with that, and an app from before never gets here with one. (With the rebuilt pages that's ./mail-list.tsx's.) */
function Box(p: MakerProps) { const [finding, find] = useState(p.query.q !== undefined); return finding ? <Finds {...p} shut={() => { find(false); if (p.query.q !== undefined) go(p.at, { replace: true }); }} /> : <Inbox {...p} find={() => find(true)} />; }
function Finds({ at, query, say, shut }: MakerProps & { shut: () => void }) {
  const { now, zone } = useNow(), { all: addresses } = useOwn(), whose = useWhose(), shell = useShellSaid(at), [typed, type] = useState(query.q ?? ''), asked = useSettled(typed.trim(), 300), ask = { box: 'inbox' as const, q: asked }, first = useRoute('mail.list', asked ? { query: ask } : null, { hold: true, fresh: 5000 }), jobs = under.value;
  const rest = usePages<Got>(first.data?.next, (x) => x.next, (cursor) => useRoute('mail.list', { query: { ...ask, cursor } }, { hold: true }), `found ${asked}`), gone = new Set(jobs.flatMap((j) => j.do === 'bin' ? [j.id] : [])), seen = new Set<string>(), all = !asked ? [] : first.data && [...first.data.threads, ...rest.pages.flatMap((p) => p.threads)].filter((r) => !gone.has(r.id) && !seen.has(r.id) && seen.add(r.id)).map((r) => ({ ...r, found: foundNow(r) })), things = useFromMail(!!all?.some((r) => r.found.length > 0));
  const does: Does = { find: (v = '') => type(v), 'search:shut': shut, more: rest.on }; for (const r of all ?? []) for (const w of ['archive', 'bin'] as const) does[`${w}:${r.id}`] = () => change([r.id], changesOf(w, 'inbox'));
  usePaper(say, foundPaper({ at, typed, asked, letters: all, next: rest.more, busy: rest.busy, stuck: rest.error, wrong: asked && first.error && !first.waiting && !first.data ? first.error.message : '', now, zone, usual: addresses[0]?.address, flow: true, who: (r) => whose.of(r.address), face: (r) => picOf(whose.face(r)), added: (r) => r.found.some((f) => !!itemOf(things, f)), notes: shell }), does); return <>{rest.draws}</>;
}
function Inbox({ at, say, find, ...p }: MakerProps & { find: () => void }) {
  const { now, zone } = useNow(), { route: own, all: addresses } = useOwn(), whose = useWhose(), shell = useShellSaid(at), [every, setEvery] = useState(false), glass = glassy(), [show, setShow] = useState<Show | null>(null), ask = show && online.value ? { ...ASK, show } : ASK, first = useRoute('mail.list', { query: ask }, { hold: true, fresh: 5000 }), jobs = under.value, data = first.data, crossing = useRoute('mail.crossing', me.value?.role === 'owner' ? {} : null, { fresh: 60e3 }).data?.state === 'switching';
  const rest = usePages<Got>(data?.next, (x) => x.next, (cursor) => useRoute('mail.list', { query: { ...ask, cursor } }, { hold: true }), `inbox ${show ?? ''}`), moving = jobs.flatMap((j) => j.do === 'change' || j.do === 'read' ? [j] : []);
  const letters = useMemo(() => {
    const gone = new Set(jobs.flatMap((j) => j.do === 'bin' ? [j.id] : j.do === 'send' ? [j.draft.id] : [])), sorts = jobs.flatMap((j) => j.do === 'sender' && j.body.sort ? [j.body] : []), found = (all: Letter[]) => all.filter((r) => isShown(r, show)).map((r) => ({ ...r, found: foundNow(r) }));
    return laidOut(found([...data?.threads ?? [], ...rest.pages.flatMap((p) => p.threads)]), found(data?.strangers ?? []), { moving, now, next: rest.more, gone, apart: (r) => sorts.some((d) => sameAddress(d.address, r.address) && d.sort !== ASK.sort), isIn: (r) => !r.wary && !!whose.of(r.address) || jobs.some((j) => j.do === 'sender' && j.body.known && sameAddress(j.body.address, r.address)) });
  }, [data, rest.pages.length, rest.more, jobs, now, whose.emails, show]), all = [...letters.known, ...letters.strange, ...letters.rest], things = useFromMail(all.some((r) => r.found.length > 0));
  const parted = !!data?.split && (data.split.updates > 0 || data.split.from.length > 0), left = data?.split && unreadLeft(data.split, data.threads, moving, now), unread = all.filter((r) => r.unread).length, many = parted ? left?.people : data?.unread;
  // (nothing to read or write from here, or it couldn't be read: the web's page has what to do about it)
  const none = !!own.data && !addresses.length && !data?.missing.length && !all.length, lost = !data && !!first.error && !first.waiting, deep = deep14(), steps = online.value && own.data && !own.data.asked ? addresses.filter((a) => a.kind === 'connected' && a.mirror === 'off' && a.state === 'on').map((a) => a.address) : [];
  const does: Does = {
    search: find,
    show: (v) => setShow(v && Object.hasOwn(SHOWS, v) ? v as Show : null),
    'step:yes': () => inStep(steps, true), 'step:no': () => inStep(steps, false), more: rest.on, every: () => setEvery(true), again: () => first.refresh(),
    // (up to the newest that's shown, so what comes meanwhile stays unread)
    readall: () => readAll({ until: all.reduce((a, r) => r.at > a ? r.at : a, ''), sort: ASK.sort }, Math.max(many ?? 0, unread)),
  };
  for (const r of all) for (const w of ['archive', 'bin'] as const) does[`${w}:${r.id}`] = () => change([r.id], changesOf(w, 'inbox')); const waits = jobs.flatMap((j) => j.do === 'send' && !j.now ? [j.draft] : []); for (const d of waits) does[`hold:${d.id}`] = () => tried(() => hold(d));
  if (deep && (none || lost)) return <MailList at={at} say={say} {...p} list="inbox" />;
  return <><Strip say={say} does={does} paper={none || lost ? null : !data ? undefined : mailPaper({
    at, letters, every, next: rest.more, busy: rest.busy, stuck: rest.error, left: parted && left ? left : null, unread: many ?? 0, addresses: addresses.map((a) => a.address), out: data.out ?? 0, glassy: glass, flow: whole(), show, mayRead: (!show || show === 'unread') && all.length > 0 && (many ?? unread) > 0, crossing, waits, now, zone, usual: addresses[0]?.address,
    step: steps, opens: whole(), deep, who: (r) => whose.of(r.address), face: (r) => picOf(whose.face(r)), added: (r) => r.found.some((f) => !!itemOf(things, f)), notes: [...shell, ...older(first, online.value, { now, zone }), ...(online.value ? missing(data.missing) : [])],
  })} />{rest.draws}</>;
}
function Strip({ say, paper, does }: { say: MakerProps['say']; paper: Omit<Paper, 'at'> | null | undefined; does: Does }) { useStrip(say, 'shore', paper, does); return null; }
export default Mail;
