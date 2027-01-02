// A chat for an app with the rebuilt pages, whatever state it's in: what its own page (./chat.tsx) has only there, and the pages beside it. Nothing here ever gives way to the web's page: a chat that can't be had says why. It asks for and does what ../screens/chat/open.tsx and compose.tsx do; what's on each page is in ./deep-chat.ts and ./chat-paper.ts.
import type { ComponentType } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, EmojiPick, Field, Sheet, Stack, Text, say as pass } from '@inflite/ui';
import { changeLater, chats, draft as keep, edit, forward, hide, later, lookAgain, lookingBack, mark, mine, say as send, search, standing, useTalk, type Card, type Chat as Of, type Draft, type Found, type Later, type Line, type Put, type Talk } from '../chat/index.ts';
import { home } from '../chat/home.ts';
import { failed, online } from '../data.ts';
import { ChatsAway, type AwayNow } from '../parts/chats.tsx';
import { unblock } from '../parts/chats-here.tsx';
import { Trouble, useDoing } from '../parts/doing.tsx';
import { useInHand } from '../parts/in-hand.ts';
import { nowHere, useNow } from '../parts/now.ts';
import { useSettled } from '../parts/pick.tsx';
import { canRecord } from '../parts/record.ts';
import { chatHref } from '../parts/talk.ts';
import { calledIn, count } from '../parts/words.ts';
import { go } from '../router.ts';
import { MakeCard, Shared } from '../screens/chat/cards.tsx';
import { FromLibrary } from '../screens/chat/library.tsx';
import { PickWhen, ToGo } from '../screens/chat/later.tsx';
import { Describe, Files, Large, Once, UNREAD, UNREAD_ONCE, putsOf, smallOf, type Small } from '../screens/chat/photos.tsx';
import { ChatPick } from '../screens/chat/pick.tsx';
import { Report } from '../screens/chat/report.tsx';
import { Safety } from '../screens/chat/safety.tsx';
import { Played, Recording } from '../screens/chat/voice.tsx';
import { Everyone, useHue } from '../screens/chat/who.tsx';
import { FILES, LETTERS, atSaid, canEdit, copied, couldBe, first, isOut, moved, naming, type Named } from '../screens/chat/words.ts';
import type { TalkingProps } from './chat.tsx';
import type { ChatIn } from './chat-paper.ts';
import { ATONCE, around, awayChat, carried, findPaper, further, joined, nearer, noChat, noticeOf, opensOf, pickFrom, pickPaper, trayPart, windowOf, type Going, type Notice, type Reach } from './deep-chat.ts';
import { isShut } from './locks.ts';
import type { Does, MakerProps } from './made.ts';
import type { Part } from './paper.ts';
import { sendPic } from './run.tsx';
import { sheet as over_ } from './till.tsx';
import { chooseHere, picOf, tried, usePaper, useShellSaid } from './wires.tsx';

/** A sheet over a chat. None opens once Chats are locked on this iPhone (./locks.ts), whatever asked for it: what a chat's made of would be in it. (One that's open goes as they go somewhere else: ./till.tsx) */
const sheet: typeof over_ = (made) => { if (!isShut('chats')) over_(made); };
/** What a chat's own page is told by this one: that it's all there, and what's said of chats not being reached. */
export interface Deeper { notes: Part[]; does: Does }

/* ---- which page it is ---- */
export function ChatDeep({ talking: Talking, ...p }: MakerProps & { talking: ComponentType<TalkingProps> }) {
  const [away, tell] = useState<AwayNow | null>(null), all = home.value === 'here' ? chats.value : null, c = all?.find((x) => x.id === p.id), group = p.at.startsWith('/people/group/'), ready = home.value === null || home.value === 'here' && (standing.value === 'opening' || standing.value === 'ready'), does: Does = away?.act ? { away: () => away.act!.does() } : {};
  return <><ChatsAway tell={tell} />{!all ? <Away say={p.say} at={p.at} away={away} wait={ready && !away} does={does} /> : !c || (c.kind === 'group') !== group ? <Elsewhere key={p.id} {...p} group={group} /> : p.query.find ? <Finding key={c.id} {...p} chat={c} /> : p.query.do === 'pick' ? <Picking key={c.id} {...p} chat={c} />
    : <Talking key={c.id} {...p} chat={c} deeper={{ does, notes: away ? [{ id: 'standing', k: 'note', text: `${away.title}. ${away.text}`, ...(away.act ? { acts: [{ id: 'away', label: away.act.label, ...(away.act.off ? { off: true } : {}) }] } : {}) }] : [] }} />}</>;
}
export function Away({ say, at, away, wait, does }: { say: MakerProps['say']; at: string; away: AwayNow | null; wait: boolean; does: Does }) { const shell = useShellSaid(at); usePaper(say, wait ? undefined : awayChat(away ?? { title: 'Chats can’t be reached just now', text: 'Everything else about people still works.' }, shell), does); return null; }
/** From the older InFlite, or of the other kind: put right. Or there's no such chat, or not any more. */
export function Elsewhere({ id, say, query, group, tail = '' }: MakerProps & { group: boolean; /** the rest of the address, for a page under it */ tail?: string }) { const { chat } = useTalk(id!), to = chat && `${chatHref(chat.id, chat.kind === 'group')}${tail}${Object.keys(query).length ? `?${new URLSearchParams(query)}` : ''}`; useEffect(() => { if (to) go(to, { replace: true }); }, [to]); usePaper(say, chat === null ? noChat(group) : undefined); return null; }

/* ---- looking through it ---- */
function Finding({ at, say, chat }: MakerProps & { chat: Of }) {
  const clock = useNow(), hue = useHue(), [q, set] = useState(''), asked = useSettled(q.trim(), 200), [got, have] = useState<{ q: string; all: Found[] }>(), [wrong, no] = useState(''), last = (chats.value ?? []).find((c) => c.id === chat.id)?.at ?? 0, back = lookingBack.value, { lines } = useTalk(chat.id);
  // (again when something's said, or older ones come)
  useEffect(() => { let on = true; no(''); if (asked.length < 2) { have(undefined); return; } void search(asked.slice(0, 100), chat.id).then((all) => { if (on) have({ q: asked, all }); }, (e) => { if (on) { have(undefined); no(failed(e).message); } }); return () => { on = false; }; }, [asked, chat.id, last, back]);
  const of = (f: Found) => { const l = lines.find((x) => x.id === f.msg), p = l && !l.mine ? chat.people.find((x) => x.account === l.by) : undefined, pic = p && picOf(p.avatar ?? undefined); return { who: !l ? first(chat.name) : l.mine ? 'You' : first(l.name), at: f.at, ...(p ? { face: { id: hue(p.account), name: p.name, ...(pic ? { pic } : {}) } } : {}) }; };
  usePaper(say, findPaper({ chat, path: at, q, ...(got && got.q === q.trim() ? { found: got.all } : {}), ...(wrong ? { wrong } : {}), back, clock, of }), { find: (v = '') => set(v) }); return null;
}

/* ---- several at once ---- */
function Picking({ at, say, query, chat }: MakerProps & { chat: Of }) {
  const clock = useNow(), talk = useTalk(chat.id, query.at || undefined), [chosen, choose] = useState<ReadonlySet<string>>(new Set()), [most, show] = useState<number>(ATONCE.step), first_ = useRef(false), its = query.at ? talk.lines.find((l) => l.id === query.at || l.was === query.at)?.id : undefined, { from, to, full } = pickFrom(talk.lines, most, its), lines = talk.lines.slice(from, to), all = talk.lines.filter((l) => chosen.has(l.id)), done = () => go(at, { replace: true });
  // (it began at the one that was held)
  useEffect(() => { if (!its || first_.current) return; first_.current = true; choose(new Set([its])); }, [its]);
  const does: Does = { 'choose:stop': done, more: () => { if (from < ATONCE.step) talk.older?.get(); show((n) => n + ATONCE.step); }, 'chosen:copy': () => { const words = copied(all, clock); if (words) void navigator.clipboard.writeText(words).then(() => { pass('Copied'); done(); }, () => pass('This couldn’t be copied just now.')); }, 'chosen:on': () => sheet((shut) => <ChatPick title={all.length > 1 ? `Send ${all.length} messages on` : 'Send on'} onSend={async (to, words) => { await forward(all.map((l) => l.id), to, words || undefined); done(); }} onClose={shut} />), 'chosen:hide': async () => { if ((await tried(() => hide(all.map((l) => l.id)))).ok) done(); } };
  for (const l of lines) does[`pick:${l.id}`] = (v) => choose((was) => { const next = new Set(was); if (v === 'on' || v === undefined && !next.has(l.id)) next.add(l.id); else next.delete(l.id); return next; });
  usePaper(say, talk.chat === undefined || !!query.at && !talk.lines.length ? undefined : pickPaper({ chat, path: at, lines, ...(mine.value ? { me: mine.value.account } : {}), chosen, clock, full, next: !full && (from > 0 || !!talk.older && !talk.older.error), ...(talk.older?.error && !from ? { stuck: 'The rest can’t be reached just now.' } : {}) }), does); return null;
}

/* ---- the chat itself ---- */
export interface Own { /** what's in the app's box */ text(): string; /** keeps it there, with what goes with it */ keeps(t: string): Promise<void>; re(): string | undefined }
export interface Deep { paper: NonNullable<ChatIn['deep']>; notice?: Notice; later: boolean; does: Does; draws: preact.ComponentChildren; earlier(): void; change(of: Line): void; typed(t: string): void; /** what's kept with these words */ with(t: string): Pick<Draft, 'files' | 'at'>; /** what goes with them, which isn't here from then on unless it's put back */ take(t: string): { files: Put[]; at: Named[]; back(): void } }
interface On { chat: Of; talk: Talk; query: Record<string, string>; at: string; blocked: ReadonlySet<string>; late: boolean; opening: boolean; shows: boolean; me: string | undefined; own: Own }
export function useDeep(deeper: Deeper | undefined, o: On): Deep | undefined {
  const { chat, talk, query, at, own } = o, id = chat.id, lines = talk.lines, group = chat.kind === 'group', spot = query.at;
  /* ---- how far back they are ---- */
  const [reach, to] = useState<Reach>({ most: ATONCE.step }), aimed = useRef<string | undefined>(undefined), wants = useRef<'earlier' | 'later' | ''>(''), aim = spot ? lines.find((l) => l.id === spot || l.was === spot)?.id : undefined;
  // (it may come with only a few after it, and the rest of them a moment later: until they've gone on from it, it's one of those that are shown)
  const gone = useRef(false), away = () => { const w = windowOf(lines, reach), i = lines.findIndex((l) => l.id === aim); return i < w.from || i >= w.to; };
  if (aim && (aimed.current !== spot || !gone.current && away())) { if (aimed.current !== spot) gone.current = false; aimed.current = spot; to(around(lines, spot!)); } if (!spot) aimed.current = undefined;
  const shown = windowOf(lines, reach), more = shown.to < lines.length || !!talk.newer, ends = `${lines[0]?.id} ${lines.at(-1)?.id}`;
  // (what was asked for has come, so it's shown)
  useEffect(() => { const w = wants.current; if (!w) return; wants.current = ''; to((r) => w === 'earlier' ? further(lines, r) : nearer(lines, r)); }, [ends]);
  const lost = !!deeper && !!spot && talk.chat !== undefined && !talk.older?.waiting && !aim && !o.opening; useEffect(() => { if (!lost) return; const t = setTimeout(() => { pass(talk.older?.error ? 'That message can’t be reached just now.' : 'That message isn’t here any more.'); go(at, { replace: true }); }, 700); return () => clearTimeout(t); }, [lost, spot]);
  const earlier = () => { gone.current = true; if (!shown.from) { if (talk.older) { wants.current = 'earlier'; talk.older.get(); } return; } if (shown.from < ATONCE.step) talk.older?.get(); to(further(lines, reach)); }, later_ = () => { gone.current = true; if (shown.to < lines.length) return to(nearer(lines, reach)); if (!talk.newer) return; const last = lines.at(-1)?.id; if (last) to((r) => ({ ...r, end: last })); wants.current = 'later'; talk.newer.get(); };

  /* ---- what goes with the words ---- */
  const [files, setFiles] = useState<Put[] | undefined>(), now = useRef<Put[]>([]), names = useRef<Named[]>([]), last = useRef<string | undefined>(undefined), [could, ask] = useState<{ from: number; q: string } | null>(null), [fill, put] = useState<{ n: number; text: string }>(), [busy, wait] = useState(0), all = files ?? talk.draft.files ?? []; now.current = all; if (last.current === undefined && talk.chat) { last.current = talk.draft.t; names.current = talk.draft.at ?? []; }
  useInHand(!!deeper && busy > 0);
  const fills = (text: string) => { last.current = text; put((was) => ({ n: (was?.n ?? 0) + 1, text })); }, set = (next: Put[]) => { now.current = next; setFiles(next); void own.keeps(own.text()).catch((e) => pass(failed(e).message)); }, going = async (f: () => Promise<unknown>) => { wait((n) => n + 1); try { return await f(); } finally { wait((n) => n - 1); } };
  /** Something that goes as soon as it's made. A recording that couldn't be sent stays over the box: it can't be made again. */
  const straight = (d: Omit<Draft, 't'>) => void going(async () => { const re = own.re(); try { await send(id, { t: '', ...(re ? { re } : {}), ...d }); } catch (e) { pass(failed(e).message); if (d.files) set([...now.current, ...d.files]); } });
  const add = async (given: File[], as?: 'once' | 'file') => {
    const { puts, said } = putsOf(given, { had: now.current.length, ...(as === 'file' ? { as } : as === 'once' ? { once: true } : {}) }); if (said) pass(said); const good: Put[] = [];
    for (const p of puts) { if (p.kind === 'photo') try { (await createImageBitmap(p.file)).close(); } catch { pass(p.once ? UNREAD_ONCE : UNREAD, () => { void add([p.file as File], 'file'); }, 'Send it as a file'); continue; } good.push(p); } if (good.length) set([...now.current, ...good].slice(0, FILES));
  };
  const choose = (want: Parameters<typeof chooseHere>[1], as?: 'once' | 'file') => () => { if (!chooseHere((got) => { void add(got, as); }, want)) pass('This iPhone needs a newer iOS to choose files here.'); };
  // (one that's changed is another one: what was sealed before it was to be seen once must never go)
  const change = (was: string, p: Partial<Put>) => set(now.current.map((x) => x.id === was ? { ...x, ...p, id: `put_${crypto.randomUUID()}` } : x));
  /** What's in the box, to be sent some other time: it's empty at once, and what couldn't be is put back. */
  const sendAt = (due: number) => void going(async () => { const t = own.text(), put_ = now.current, at = names.current, re = own.re(), done = atSaid(due, nowHere()); if (t.length > LETTERS) return pass(`That’s ${count(t.length - LETTERS, 'letter')} too long. Send it in two.`); setFiles([]); now.current = []; names.current = []; fills('');
    try { await later(id, { t, ...(re ? { re } : {}), ...(put_.length ? { files: put_ } : {}), ...(at.length ? { at } : {}) }, due); await keep(id, { t: '' }).catch(() => {}); void own.keeps('').catch(() => {}); pass(`It’ll go ${/^\d\d:/.test(done) ? 'at ' : ''}${done}`); } catch (e) { pass(failed(e).message); setFiles(put_); now.current = put_; names.current = at; fills(t); void own.keeps(t).catch(() => {}); } });
  const [smalls, know] = useState<ReadonlyMap<string, Small>>(new Map()), made = useRef(new Set<string>()).current;
  // (one at a time: ten large photos open at once are more than a phone has room for)
  // (and none of them's the app's to have while Chats are locked)
  const locked = isShut('chats'); useEffect(() => { if (locked) return; let on = true; void (async () => { for (const p of all) { if (made.has(p.id) || !on) continue; made.add(p.id); const s = await smallOf(p); if (isShut('chats')) { made.delete(p.id); return; } if (s.src) sendPic(`put:${p.id}`, s.src); know((was) => new Map([...was, [p.id, s]])); } })(); return () => { on = false; }; }, [all.map((p) => p.id).join(), locked]);

  /* ---- what's wrong ---- */
  const lift = useDoing(), again = useDoing(), [same, still] = useState(false), notice = deeper ? noticeOf(chat, talk.who, { bare: !talk.older && !lines.some((l) => !l.happened), blocked: o.blocked, late: o.late, online: online.value, busy: !!lift.busy || !!again.busy, same }) : undefined, wrong = (lift.error ?? again.error)?.message; useEffect(() => { if (wrong) pass(wrong); }, [wrong]);

  /* ---- what came after the address ---- */
  const ready = !!deeper && !o.opening && o.shows && !locked, line = aim && lines.find((l) => l.id === aim), begun = useRef(''), here = spot ? `${at}?at=${encodeURIComponent(spot)}` : at;
  useEffect(() => { if (!ready || !query.say || notice) return; const t = joined(own.text(), query.say); fills(t); void own.keeps(t).catch(() => {}); go(here, { replace: true }); }, [ready, query.say]);
  useEffect(() => { if (!ready || !query.whole) return; const t = setTimeout(() => go(here, { replace: true }), 2500); return () => clearTimeout(t); }, [ready, query.whole]);
  const edits = (of: Line) => sheet((shut) => <ChangeWords of={{ t: of.body?.t ?? '', at: of.body?.at }} title="Change what you said" onSave={(what) => edit(of.id, what)} onClose={shut} />);
  useEffect(() => { if (!ready || query.do !== 'edit' || !line || begun.current === line.id) return; begun.current = line.id; if (canEdit(line) && !isOut(line) && !notice) edits(line); go(here, { replace: true }); }, [ready, query.do, line && line.id]);
  useLayoutEffect(() => { if (!query.do) begun.current = ''; }, [query.do]);
  if (!deeper) return undefined;

  const people = group && could ? couldBe(chat.people, could.q) : [], over = (made_: Parameters<typeof sheet>[0]) => () => sheet(made_), card = (is: 'event' | 'times' | 'note' | 'place') => over((shut) => <MakeCard is={is} onDone={(c: Card) => { shut(); straight({ card: c }); }} onClose={shut} />), room = () => FILES - now.current.length;
  const large = (l: Line, file: string) => sheet((shut) => <Large chat={id} line={l.id} file={file} onForward={(x) => sheet((done) => <ChatPick title="Send on" onSend={(to_, words) => forward([x], to_, words || undefined)} onClose={done} />)} onClose={shut} />), opens = (l: Line, file?: string) => { const what = file ? undefined : opensOf(l), f = file && l.files.find((x) => x.id === file); if (f) { if (f.gone || f.once && (l.mine || f.seen)) return; return f.once ? sheet((shut) => <Once of={l} file={f.id} onClose={shut} />) : large(l, f.id); } if (!what) return;
    switch (what.is) { case 'large': return large(l, what.file); case 'once': return sheet((shut) => <Once of={l} file={what.file} onClose={shut} />); case 'why': return sheet((shut) => <Why of={l} onClose={shut} />); default: return sheet((shut) => <OneMessage chat={chat} id={l.id} at={spot} onFile={(x, which) => opens(x, which)} onClose={shut} />); } };
  const report = (account: string) => over((shut) => <Report account={account} chat={id} why="pretending" onClose={shut} />), words = (l: Later) => sheet((shut) => <ChangeWords of={{ t: l.body?.t ?? '', at: l.body?.at }} title="Change what goes later" onSave={(what) => changeLater(l.id, { what })} onClose={shut} />);
  const does: Does = { ...deeper.does, 'later:more': later_, newest: () => { gone.current = true; to({ most: ATONCE.step }); if (spot) go(at, { replace: true }); }, later: over((shut) => <Going_ id={id} onChange={words} onClose={shut} />),
    unblock: () => { const them = chat.people[0]; if (them) void lift.run(() => unblock(them.account, chat.name)); }, 'who:see': over((shut) => <Everyone chat={chat} who={talk.who} onClose={shut} />), 'who:again': async () => { still(false); if ((await again.run(() => lookAgain(id))).ok) still(true); },
    'send:pictures': choose({ accept: 'image/*,video/*' }), 'send:camera': choose({ accept: 'image/*,video/*', camera: true }), 'send:once': choose({ accept: 'image/*', one: true }, 'once'), 'send:file': choose(undefined, 'file'), 'send:voice': over((shut) => <Sheet title="Your voice" onClose={shut}><Recording onDone={(p) => straight({ files: [p] })} onClose={shut} /></Sheet>), 'send:library': over((shut) => <FromLibrary room={room()} onDone={(got) => set([...now.current, ...got].slice(0, FILES))} onClose={shut} />),
    'send:event': card('event'), 'send:times': card('times'), 'send:note': card('note'), 'send:place': card('place'), 'send:later': over((shut) => <PickWhen onPick={sendAt} onClose={shut} />), 'send:move': (v = '') => set(carried(now.current, v)) };
  for (const p of chat.people) { if (p.keyChanged) does[`check:${p.account}`] = over((shut) => <Safety account={p.account} onClose={shut} />); } for (const p of talk.who.unknown) does[`who:report:${p.account}`] = report(p.account);
  for (const p of all) { does[`send:out:${p.id}`] = () => set(now.current.filter((x) => x.id !== p.id)); does[`send:asfile:${p.id}`] = () => change(p.id, { kind: 'file', once: undefined, alt: undefined }); does[`send:keep:${p.id}`] = () => change(p.id, { once: p.once ? undefined : true }); does[`send:say:${p.id}`] = over((shut) => <Describe of={p} src={smalls.get(p.id)?.src} onClose={(alt) => { shut(); if (alt !== (p.alt ?? '')) change(p.id, { alt: alt || undefined }); }} />); }
  for (const l of lines.slice(shown.from, shown.to)) { if (opensOf(l)) does[`open:${l.id}`] = () => opens(l); if (l.can.mark && !notice) does[`emoji:${l.id}`] = over((shut) => <EmojiPick onPick={(r) => { shut(); void tried(() => mark(l.id, { r })); }} onClose={shut} />); }
  // (the words are taken as they were last told: a name's put where the @ was)
  for (const p of people) does[`name:${p.account}`] = () => { const was = own.text(), from = could!.from, said = `@${calledIn(chat.people, p.account) ?? first(p.name)}`, t = `${was.slice(0, from)}${said} ${was.slice(from + 1 + could!.q.length).replace(/^ /, '')}`; names.current = [...moved(names.current, was, t), { who: p.account, from, to: from + said.length }].sort((a, b) => a.from - b.from); ask(null); fills(t); void own.keeps(t).catch(() => {}); };
  const sends = all.map((p): Going => { const s = smalls.get(p.id), secs = p.secs ?? s?.secs; return { id: p.id, kind: p.kind, ...(p.name ? { name: p.name } : {}), ...(p.alt ? { alt: p.alt } : {}), ...(p.once ? { once: true } : {}), ...(secs ? { secs } : {}), ...(s?.src ? { pic: true } : {}), ...(s?.bad ? { bad: true } : {}) }; });
  return { ...(notice ? { notice } : {}), later: more, does, draws: null, earlier, change: edits,
    paper: { shown, earlier: shown.from > 0 || !!talk.older, later: more, ...(aim ? { at: aim } : {}), ...(reach.stay ? { stay: reach.stay } : {}), ...(notice ? { notice } : { tray: trayPart(sends, { most: FILES, open: !!query.whole, records: canRecord(), some: !!own.text().trim() || all.length > 0 }), ...(people.length ? { names: people.map((p) => ({ id: `name:${p.account}`, label: p.name })) } : {}), ...(fill ? { fill } : {}) }) },
    typed(t) { names.current = moved(names.current, last.current ?? '', t); last.current = t; ask(group ? naming(t, t.length) : null); },
    with: (t) => { if (t !== last.current) { names.current = moved(names.current, last.current ?? '', t); last.current = t; } return { files: now.current.length ? now.current : undefined, at: names.current.length ? names.current : undefined }; },
    take(t) { const files_ = now.current, at_ = moved(names.current, last.current ?? '', t); now.current = []; setFiles([]); names.current = []; last.current = ''; ask(null); return { files: files_, at: at_, back() { now.current = [...files_, ...now.current]; setFiles(now.current); names.current = at_; last.current = t; } }; } };
}
/** What's to be sent later, as it is while it's looked at. */
function Going_({ id, onChange, onClose }: { id: string; onChange(l: Later): void; onClose(): void }) { const { later: all } = useTalk(id), none = !all.length; useEffect(() => { if (none) onClose(); }, [none]); return none ? null : <ToGo all={all} onChange={onChange} onClose={onClose} />; }

/* ---- over it ---- */
function ChangeWords({ of, title, onSave, onClose }: { of: { t: string; at?: Named[] }; title: string; onSave(what: Draft): Promise<unknown>; onClose(): void }) {
  const [t, set] = useState(of.t), at = useRef<Named[]>(of.at ?? []), does = useDoing(), over = t.length - LETTERS, go_ = async () => { if (t === of.t) return onClose(); if (over > 0) return; if ((await does.run(() => onSave({ t, ...(at.current.length ? { at: at.current } : {}) }))).ok) onClose(); };
  return <Sheet title={title} onClose={onClose} footer={<Button kind="go" disabled={!!does.busy || !t.trim() || over > 0} onClick={() => { void go_(); }}>Save</Button>}><Stack><Field label="What it says" rows={5} value={t} onInput={(v) => { at.current = moved(at.current, t, v); set(v); }} error={over > 0 ? `${count(over, 'letter')} too many. Send it in two.` : undefined} autoFocus /><Trouble of={does.error} /></Stack></Sheet>;
}
const Why = ({ of, onClose }: { of: Line; onClose(): void }) => <Sheet title="Why can’t it be opened?" onClose={onClose}><Text>{`It was locked for a key this device hasn’t got. That happens to what was said before your account key was made, or before you put a new one in its place. Nothing’s wrong with the chat, and what’s said from now on opens here. ${of.mine ? '' : `If it matters, ask ${first(of.name)} to send it again.`}`.trim()}</Text></Sheet>;
/** What's in one message besides its words: its files, a recording, and a card that's answered there. */
function OneMessage({ chat, id, at, onFile, onClose }: { chat: Of; id: string; at?: string; onFile(of: Line, file: string): void; onClose(): void }) {
  const { lines } = useTalk(chat.id, at), l = lines.find((x) => x.id === id), gone = !l || l.not === 'back'; useEffect(() => { if (gone) onClose(); }, [gone]); if (!l || gone) return null; const voice = l.files.filter((f) => f.kind === 'voice');
  return <Sheet title={l.mine ? 'Your message' : `From ${first(l.name)}`} onClose={onClose}><Stack>{l.body?.t && <Text>{l.body.t}</Text>}<Files of={l} onOpen={(f) => onFile(l, f)} />{voice.map((f) => <Played key={f.id} of={l} file={f} />)}{l.body?.card && <Shared of={l} chat={chat} />}</Stack></Sheet>;
}
