// An email and its answers for an app with the rebuilt pages to draw, in every state there is of one. It's what the web's own page under it has (`standing` in ../screens/mail/conversation.tsx): the same open and shut, and the same done with it. An answer while it's written is the app's own page for one (./letter.tsx
// leaves it to that). Its clean copy is made here (letter-body.ts) and handed over by its key, never inside the paper. What's on the page is in ./deep-letter.ts.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Viewer, wordsAlone, type MenuItem } from '@inflite/ui';
import { me, online, refresh } from '../data.ts';
import { AddSheet } from '../parts/add.tsx';
import { putBack } from '../parts/acts.tsx';
import { faceOf } from '../parts/faces.ts';
import { itemOf, nameOf, newSaid, plain, said, siteIn, waryOf, warySaid, type Letter as Message } from '../parts/mail.ts';
import { useNow } from '../parts/now.ts';
import { foundNow, notRight, takeBack } from '../parts/post.ts';
import { ago } from '../parts/words.ts';
import { useWhose } from '../parts/whose.ts';
import { at as place, go } from '../router.ts';
import { says as answered, useFree } from '../screens/mail/asked.tsx';
import { LOOKED, detailsSaid, filesOf, linkless, toSaid, type Standing } from '../screens/mail/conversation.tsx';
import { planSaid } from '../screens/mail/plan.tsx';
import { DOES, doesIn, useFromMail } from '../screens/mail/shared.tsx';
import { deepLetterPaper, type DeepOne } from './deep-letter.ts';
import type { Does, MakerProps } from './made.ts';
import { openOut } from './out.ts';
import type { Act, Row } from './paper.ts';
import { againBig, bigLetter } from './whole-send.ts';
import { followable, readied } from './whole.ts';
import { picOf, sheet, usePaper, useShellSaid } from './wires.tsx';

/** As a press on the web's own link would: it opens over this, or is kept in Files. */
const press = (href: string, save?: string) => { const a = document.createElement('a'); a.href = href; if (save) a.download = save; else { a.target = '_blank'; a.rel = 'noopener'; } a.click(); };
/** Longer than a paper has room for, as somebody can paste a book: it's handed over as a letter of their own writing is. */
const LONG = 40_000, paged = (words: string) => `<div>${words.replace(/[&<>]/g, (c) => c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;').split('\n').map((l) => l || '&nbsp;').join('<br>')}</div>`;
const turned = (s: ReadonlySet<string>, id: string) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; };

export function DeepLetter({ at, say, x }: MakerProps & { x: Standing }) {
  const { now, zone, today } = useNow(), whose = useWhose(), shell = useShellSaid(at), [unfolded, unfold] = useState<ReadonlySet<string>>(new Set()), [full, fill] = useState<ReadonlySet<string>>(new Set()), [, redraw] = useState(0), does: Does = {}, all = x.all, { row } = all, last = x.last, on = online.value;
  const free = useFree(x.asks, (over) => { if (x.asks) x.begin(x.asks, 'reply', over); }), found = foundNow(row), things = useFromMail(found.length > 0), [undone, undo] = useState<ReadonlySet<string>>(new Set());
  // (one that goes in a few seconds can be taken back until it has)
  const leaves = x.messages.reduce((t, m) => Math.max(t, m.leaves ? Date.parse(m.leaves) : 0), 0); useEffect(() => { const left = leaves - Date.now(); if (left <= 0) return; const t = setTimeout(() => redraw((n) => n + 1), left + 50); return () => clearTimeout(t); }, [leaves]);
  const words = useMemo(() => new Map(x.messages.map((m) => [m.id, m.html ? wordsAlone(m.html) : null])), [x.messages.map((m) => `${m.id}${m.html?.length ?? 0}${m.images}`).join()]);
  const act = (id: string, label: string, run: () => unknown, o: Partial<Act> = {}): Act => { does[id] = run; return { id, label, ...o }; }, menu = (items: MenuItem[], id: string): Act[] => items.flatMap((i, n) => i.onPick ? [act(`${id}:${n}`, i.label, i.onPick, i.glyph ? { glyph: i.glyph } : {})] : []);
  const frame = (m: Message, html: string, pictures: boolean): DeepOne['frame'] => { const { body, own } = readied(html, pictures), key = bigLetter(body); if (!key) return undefined; does[`framed:${m.id}`] = (to) => { const safe = followable(to); if (safe) openOut(safe); }; does[`framed:${m.id}:again`] = () => { againBig(body); redraw((n) => n + 1); }; return { key, ...(own ? { own } : {}), ...(pictures ? { pictures } : {}) }; };
  const one = (m: Message): DeepOne => {
    const is = all.of(m), mine = m.state !== 'received' || !!m.proved && x.own.some((a) => a.toLowerCase() === m.from.address.toLowerCase()), who = whose.of(m.from.address), wary = mine || is.known ? null : waryOf(m), fresh = !mine && !is.known && !who && !wary && !!m.stranger, name = mine ? 'You' : wary && wary.is !== 'unproved' ? siteIn(m.from.address) : nameOf(m.from), alone = words.get(m.id), body = said(alone || m.text), open = x.open.has(m.id), pic = picOf(mine ? faceOf(me.value?.account) : whose.face({ id: m.id, address: m.from.address, labels: m.unproved ? ['Unverified'] : [] }));
    const asWords = is.plainly || !!alone || !!wary, shown = is.pictures || m.images === 'shown', strip = m === all.theirs ? all.strip : null, its = body.words.trim(), framed = open && !asWords && on ? frame(m, m.html!, shown) : open && !wary && its.length > LONG ? frame(m, paged(its), false) : undefined, due = !!m.leaves && Date.parse(m.leaves) > Date.now(), files = open ? filesOf(m.files, mine ? 'whoever made it' : wary ? 'whoever sent it' : is.from) : [], seen = files.flatMap((f) => f.seen ?? []);
    does[`open:${m.id}`] = () => x.toggle(m.id); does[`who:${m.id}`] = () => x.who(m); does[`quoted:${m.id}`] = () => unfold((s) => turned(s, m.id));
    const its2: DeepOne = { id: m.id, open, mine, name, face: { id: who?.id ?? (m.from.address || m.id), name: mine ? me.value?.name || name : name, ...(pic && !wary ? { pic } : {}) }, address: mine || plain(m.from.address) === name ? '' : plain(m.from.address), to: toSaid(m, x.own), time: ago(m.at, now, zone), words: wary ? linkless(m.text) : open ? its : its.slice(0, 200), ...(body.quoted && !wary ? { quoted: body.quoted.replace(/^> ?/gm, '').slice(0, LONG) } : {}), unfolded: unfolded.has(m.id),
      elsewhere: m.replyTo && !mine ? `An answer goes to ${plain(m.replyTo)}, not to the address it came from.` : '', details: full.has(m.id) ? detailsSaid(m, zone, today) : '', tools: open && m.state !== 'sending' ? [...menu(x.toolsOf(m), `tool:${m.id}`), act(`details:${m.id}`, full.has(m.id) ? 'Hide the details' : 'Show the details', () => fill((s) => turned(s, m.id)), { glyph: 'list' })] : [] };
    if (wary) { its2.mark = { says: warySaid(wary), bad: true }; its2.dead = (wary.links ?? []).map((l) => ({ says: plain(l.says), to: plain(l.to) })); } else if (fresh) its2.mark = { says: newSaid(m) };
    if (!open) return its2;
    if (strip) its2.asks = { says: strip.says, ...(strip.warn ? { bad: true as const } : {}), ...(strip.act ? { acts: [act(`strip:${m.id}`, strip.act.label, strip.act.does)] } : {}) };
    const back = (label: string) => [act(`taken:${m.id}`, label, () => takeBack(m.id))]; if (m.state === 'failed') its2.sent = { says: `This wasn’t sent. ${m.problem ?? 'Try again.'}`, bad: true, acts: back('Open it') }; else if (m.state === 'sending') its2.sent = { says: due ? 'It goes in a few seconds.' : m.problem ?? 'It’s on its way.', ...(due ? { acts: back('Take it back') } : {}) };
    if (!strip && !asWords && m.images === 'blocked' && !is.pictures && on) its2.pictures = [act(`show:${m.id}`, 'Show pictures', () => all.picture(m)), ...(is.always ? [act(`always:${m.id}`, is.always.label, is.always.does)] : [])];
    if (framed) { its2.frame = framed; if (!asWords) delete its2.quoted; } else if (!asWords) its2.under = on ? 'It couldn’t be shown as it was sent, so these are its words.' : 'These are its words. It’s shown as it was sent when you’re online.';
    if (!framed && its2.words.length > LONG) its2.words = its2.words.slice(0, LONG);
    if (m.plan && !wary) its2.plan = planSaid(m.plan, today);
    its2.guests = (all.went ?? []).filter((a) => a.message === m.id).flatMap((a) => a.guests.map((g): Row => ({ id: `guest:${g.id}`, title: plain(g.name) || plain(g.address), ...(g.note ? { detail: `“${plain(g.note)}”` } : {}), end: answered(a, g), face: { id: g.address, name: plain(g.name) || g.address } })));
    its2.files = files.map((f): Row => {
      const id = `file:${f.id}`, { href, save, keep } = f, small = f.seen && on ? picOf(f.src) : undefined; if (f.seen) { const i = seen.indexOf(f.seen); does[id] = () => sheet((shut) => <Look items={seen} first={i} onClose={shut} />); } else if (href) does[id] = () => press(href, save);
      return { id, title: f.name, detail: f.note, glyph: f.glyph, ...(f.bad ? { tone: 'late' as const } : { press: id }), ...(small ? { pic: small } : {}), ...(keep ? { acts: [act(`keep:${f.id}`, `Download ${f.name}`, () => press(keep.href, keep.name), { glyph: 'fell', small: true })] } : {}) };
    });
    return its2;
  };
  const ones = x.messages.map(one), ideas: { says?: string; acts: Act[] }[] = [];
  if (free) ideas.push({ says: free.says, acts: free.acts.map((a) => act(`free:${a.id}`, a.label, a.does, a.off ? { off: true } : {})) });
  const time = (t: string) => sheet((shut) => <AddSheet kind="event" over={{ title: x.subject.replace(/^(?:re|fwd?):\s*/i, ''), day: today, from: /\b(\d{1,2}:\d\d)\b/.exec(t)?.[1]?.padStart(5, '0') ?? '' }} onClose={shut} onDone={() => {}} />);
  const times = found.filter((f) => f.kind === 'time'); if (times.length) ideas.push({ acts: times.map((f, i) => act(`add:${i}`, `Put it in your calendar, ${plain(f.say)}`, () => time(f.say), { glyph: 'plus' })) });
  const rows = found.filter((f) => f.kind !== 'time').map((f, i): Row => {
    const item = itemOf(things, f), gone = !!item && undone.has(item.id), b = item?.because, title = plain(f.say), can = item && !gone && b?.undo && b.journal, acts = [...(can ? [act(`undo:${i}`, 'Undo', async () => { if (await putBack(b.journal!)) { undo((s) => new Set([...s, item.id])); void refresh((_, s) => s === 'core'); } })] : []), ...(f.ref ? [act(`wrong:${i}`, 'This isn’t right', () => notRight(row.id, f.ref!, `InFlite won’t look for ${LOOKED[f.kind]} from ${all.them ?? 'them'} again`))] : [])];
    return { id: `found:${i}`, title, detail: gone ? 'Taken out of your calendar' : item ? 'Added to your calendar from this message' : 'Found in this message', glyph: f.kind === 'bill' ? 'money' : f.kind === 'parcel' ? 'library' : 'calendar', ...(item && !gone ? { href: `/item/${encodeURIComponent(item.id)}` } : {}), ...(acts.length ? { acts } : {}) };
  });
  // (the bar: an answer first, then the two things that are mostly done with one. All else is behind More)
  const way = (w: Standing['first'][number]) => act(`do:${w}`, doesIn(w, x.box), () => x.does(w), { glyph: DOES[w].glyph }), theirs = all.theirs, few = x.first.filter((w) => w !== 'bin').slice(0, 2), reply = last && last.state !== 'sending' ? act('reply', 'Reply', () => x.begin(last, 'reply'), { glyph: 'reply' }) : null;
  const bar = all.shady && theirs ? [...(x.box !== 'spam' ? [act('spam', 'Move to Spam', all.block, { glyph: 'spam' })] : []), act('fine', 'It’s fine', all.fine, { glyph: 'check' })] : all.fresh && theirs ? [act('reply', 'Reply', () => x.begin(theirs, 'reply'), { glyph: 'reply' }), act('in', 'Let in', all.letIn, { glyph: 'check' }), act('block', 'Block', all.block, { glyph: 'spam' })] : reply ? [reply, ...few.map(way)] : [];
  const held = new Set(bar.map((a) => a.id)), rest = [...(last && !all.shady && last.state !== 'sending' ? [...(x.many ? [act('all', 'Reply to all', () => x.begin(last, 'all'), { glyph: 'people' })] : []), act('forward', 'Forward', () => x.begin(last, 'forward'), { glyph: 'forward' })] : []), ...x.first.map(way).filter((a) => !held.has(a.id)), ...menu(x.menu, 'menu')];
  const fromPeople = place.value.path.startsWith('/people/');
  does.every = all.showAll; if (all.back) does.back = all.back.more;
  const { paper, out } = deepLetterPaper({ subject: x.subject, from: x.from, all: ones, notes: shell, ...(all.waits ? { waits: { says: all.waits.says, acts: [act('waits', 'Don’t', all.waits.stop)] } } : {}), ...(all.back && on ? { back: { busy: all.back.busy } } : {}), hide: all.hide, ...(all.half ? { half: { says: all.half.says, acts: [act('carry', 'Carry on', all.half.on)] } } : {}), found: rows, ideas, bar, more: rest, up: fromPeople ? { href: '/people', label: 'People' } : { href: '/mail', label: 'Mail' } });
  for (const [id, href] of Object.entries(out)) does[id] = () => { openOut(href, { go }); };
  usePaper(say, paper, does); return null;
}
/** Pictures sent with it, over the whole screen. */
function Look({ items, first, onClose }: { items: Parameters<typeof Viewer>[0]['items']; first: number; onClose: () => void }) { const [n, set] = useState(first); return <Viewer items={items} at={n} onAt={set} onClose={onClose} />; }
