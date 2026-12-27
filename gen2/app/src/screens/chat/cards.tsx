// What's shared in a chat: an event, some times, a note or a list, a place, and something in a space. Each is drawn from what its sender's device sealed, with
// everyone's answers from their marks, and what's put with this person's own things is made here, by them. How their day looks is worked out on this device: it's
// asked of InFlite as any day is, and nobody in the chat is told.
import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { Banner, Button, Choice, Field, Grid, Line as Across, Out, Row, Rows, Select, Sheet, Stack, TalkCard, Text, Written, say } from '@inflite/ui';
import type { Item, NewItem } from '@inflite/contract';
import { edit, mark, type Card, type Chat, type Line, type Mark, type MarkTo } from '../../chat/index.ts';
import { CallFailed, did, failed, items, load, me, newId, online, useItem, useRoute, type Change } from '../../data.ts';
import { act } from '../../parts/acts.tsx';
import { useLatest } from '../../parts/doing.tsx';
import { begins, blank, bodyOf, check, endDay, type Draft } from '../../parts/draft.ts';
import { mapOf, votesOf } from '../../parts/facts.ts';
import { useInHand } from '../../parts/in-hand.ts';
import { detailOf, glyphOf, hrefOf, type Moment } from '../../parts/kinds.ts';
import { nowHere, useNow } from '../../parts/now.ts';
import { PlacePick, TickRow } from '../../parts/pick.tsx';
import { spotHref } from '../../parts/sky.ts';
import { useSpaces, useWhyNot } from '../../parts/where.tsx';
import { DAY, HOUR, MIN, addDays, calledIn, cap, count, dayAt, dayName, instantOn, isDay, listOf, timeAt, whenName } from '../../parts/words.ts';
import { useNear } from './photos.tsx';

type Of<K extends Card['is']> = Extract<Card, { is: K }>;
/** (InFlite lets someone settle on a time for this long) */
const SETTLES = 60 * DAY;

/* ---- how their own day looks then ---- */
interface Then { title: string; starts?: string; ends?: string; allDay?: string }
const BUSY = new Set<Moment['type']>(['event', 'activity', 'trip']), endOf = (starts: string, ends?: string) => Math.max(ends ? Date.parse(ends) : Date.parse(starts) + HOUR, Date.parse(starts) + MIN);
/** Whether it's there already, and what else there is: "You’re free", "Dentist until 14:30, and 1 more". `sure`: everything that has their days answered, or being free can't be said. */
export function looks(all: Moment[], x: Then, zone: string, sure: boolean): { has: boolean; say: string } {
  const own = (m: Moment) => m.type === 'event' && m.title.trim() === x.title.trim() && (x.starts ? !!m.at && Date.parse(m.at) === Date.parse(x.starts) : m.slot === 'all-day'), has = all.some(own), rest = all.filter((m, i) => BUSY.has(m.type) && !own(m) && all.findIndex((y) => y.id === m.id) === i);
  const from = x.starts ? Date.parse(x.starts) : 0, to = x.starts ? endOf(x.starts, x.ends) : Infinity, timed = rest.filter((m) => m.slot === 'timed' && m.at && Date.parse(m.at) < to && endOf(m.at, m.until) > from).sort((a, b) => a.at! < b.at! ? -1 : 1), one = timed[0], whole = rest.find((m) => m.slot === 'all-day'), name = (m: Moment) => m.title || 'Something';
  if (one) return { has, say: `${name(one)} ${one.until && Date.parse(one.at!) <= from ? 'until' : 'at'} ${timeAt(zone, one.until && Date.parse(one.at!) <= from ? one.until : one.at!)}${timed.length > 1 ? `, and ${timed.length - 1} more` : ''}` };
  return { has, say: whole ? `${name(whole)}, all day` : sure && !has ? 'You’re free' : '' };
}
/** The same, followed as their day changes. Nothing until it's known, or for what's been and gone. */
function useLooks(x: Then | null, on = true): { has: boolean; say: string } {
  const { zone, now } = useNow(), first = x && (x.starts ? dayAt(zone, x.starts) : x.allDay), last = x && (x.starts ? dayAt(zone, endOf(x.starts, x.ends) - 1) : x.allDay), gone = !x || over(x, zone, now);
  const { data } = useRoute('day.get', on && !gone && first && last ? { query: { from: first, to: addDays(last < addDays(first, 7) ? last : addDays(first, 7), 1) } } : null, { fresh: 300e3 });
  return !data || !x || gone ? { has: false, say: '' } : looks(data.days.flatMap((d) => d.moments), x, zone, !data.missing.length);
}
const over = (x: Then, zone: string, now: number) => x.starts ? endOf(x.starts, x.ends) <= now : !!x.allDay && x.allDay < dayAt(zone, now);

/* ---- who's said what ---- */
/** First names, this person first: "you", "Tom", and "3 others" after so many. */
function namesOf(who: Line['marks'], chat: Chat): string[] {
  const all = [...who].sort((a, b) => Number(b.mine) - Number(a.mine)).map((m) => m.mine ? 'you' : calledIn(chat.people, m.by) ?? m.name.split(' ')[0]!); return all.length > 5 ? [...all.slice(0, 4), count(all.length - 4, 'other')] : all;
}
const they = (all: string[], one: string, many: string) => all.length === 1 && all[0] !== 'you' ? `${all[0]}${one}` : `${cap(listOf(all))}${many}`, can = (all: string[]) => `${cap(listOf(all))} can`;
const said = (...all: (string | false | undefined)[]) => all.filter((x): x is string => !!x).map((x) => /[.!?]$/.test(x) ? x : `${x}.`).join(' ');
/** This person's own mark, and a way to change part of it: there's one for each person, so the rest of theirs goes with it. */
function useMine(of: Line): { mine: Mark; put(to: MarkTo): Promise<void> } { return { mine: of.marks.find((m) => m.mine)?.mark ?? {}, put: (to) => mark(of.id, to) }; }
const tell = (e: unknown) => say(failed(e).message);
/** What was pressed goes once it's done, so the cursor goes to the message it's in. */
const stay = (el: Element) => { const to = el === document.activeElement ? el.closest<HTMLElement>('[role=article]') : null; return () => { const on = document.activeElement; if (!on || on === el || on === document.body) to?.focus({ preventScroll: true }); }; };

/* ---- with their own things ---- */
/** What they have of it already, in their own day or one they share. */
const hadOf = async (x: Then): Promise<Item | undefined> => (await items.all((i) => i.type === 'event' && i.title.trim() === x.title.trim() && (x.starts ? !!i.starts && Date.parse(i.starts) === Date.parse(x.starts) : !!x.allDay && i.allDay === x.allDay)).catch(() => []))[0];
/** (a time from another app may be written shorter than an item's can be) */
const whole = (t: string) => new Date(t).toISOString();
function toMyDay(x: Then, more: { zone?: string; place?: string; notes?: string }): Change { return items.make({ type: 'event', title: x.title, ...(x.starts ? { starts: whole(x.starts), ...(x.ends ? { ends: whole(x.ends) } : {}) } : { allDay: x.allDay }), data: { ...(more.zone ? { zone: more.zone } : {}), ...(more.place ? { location: more.place } : {}), ...(more.notes ? { notes: more.notes } : {}) } } as NewItem); }

/** What's in a message besides words and files. */
export function Shared({ of, chat }: { of: Line; chat: Chat }) {
  const card = of.body?.card; switch (card?.is) {
    case 'event': return <AnEvent of={of} chat={chat} card={card} />; case 'times': return <Times of={of} chat={chat} card={card} />; case 'note': return <ANote card={card} />; case 'place': return <APlace card={card} />; case 'item': return <InASpace card={card} />; default: return null;
  }
}

// (what's looked for, to know that it's near, is inside the card: a card's only kept to the screen's width where it's put straight into a message)
function AnEvent({ of, chat, card }: { of: Line; chat: Chat; card: Of<'event'> }) {
  const { zone, now, today } = useNow(), [ref, near] = useNear(), look = useLooks(card, near), { mine, put } = useMine(of), [open, set] = useState(false), busy = useRef(false), been = over(card, zone, now), may = of.can.mark && !been, long = (card.notes?.length ?? 0) > 160;
  const by = (s: Mark['say']) => namesOf(of.marks.filter((m) => m.mark.say === s), chat), yes = by('yes'), maybe = by('maybe'), no = by('no');
  const answer = async (s: NonNullable<Mark['say']>) => {
    if (busy.current) return; busy.current = true;
    try {
      const was = mine.say, next = was === s ? undefined : s, had = await hadOf(card); await put({ say: next });
      // (undone, what they've answered since, if they have, stays)
      if (next === 'yes' && !had) { const c = toMyDay(card, card); say(`You’re in, and “${card.title}” is in your day`, () => { void items.undo(c); void put(({ say: is }) => ({ say: is === 'yes' ? was : is })).catch(tell); }); }
      // (what they put there goes only if they say so)
      else if (was === 'yes' && next !== 'maybe' && had?.space === 'me') say(`“${card.title}” is still in your day`, () => { did(`“${card.title}” is out of your day`, items.remove(had.id)); }, 'Take it out');
    } catch (e) { tell(e); } finally { busy.current = false; }
  };
  const one = (s: NonNullable<Mark['say']>, label: string) => <Button key={s} pressed={mine.say === s} label={`${label}: ${card.title}`} onClick={() => { void answer(s); }}>{label}</Button>;
  return <TalkCard glyph="day" title={card.title} detail={[whenName(card, zone, today), card.place].filter(Boolean).join('. ')} actions={(may || long) && <>{may && [one('yes', 'I’m in'), one('maybe', 'Maybe'), one('no', 'Can’t')]}{long && <Button onClick={() => set(true)}>Read the rest</Button>}</>}><div ref={ref}><Stack gap={2}>
    {card.notes && <Written quiet>{long ? `${card.notes.slice(0, 140).trimEnd()}…` : card.notes}</Written>}{been ? <Text size={2} tone="mut">That’s been and gone.</Text> : (look.say || look.has) && <Text size={2}>{said(look.has && 'It’s in your day', look.say)}</Text>}
    {(yes.length > 0 || maybe.length > 0 || no.length > 0) && <Text size={2} live>{said(yes.length > 0 && they(yes, '’s in', yes[0] === 'you' && yes.length === 1 ? '’re in' : ' are in'), maybe.length > 0 && `${cap(listOf(maybe))} might be`, no.length > 0 && `${cap(listOf(no))} can’t`)}</Text>}
    </Stack></div>{open && <Sheet title={card.title} onClose={() => set(false)}><Written>{card.notes!}</Written></Sheet>}</TalkCard>;
}

function Times({ of, chat, card }: { of: Line; chat: Chat; card: Of<'times'> }) {
  const { zone, now, today } = useNow(), [ref, near] = useNear(), { mine, put } = useMine(of), // (what's been ticked and unticked since the last was kept, put to what there is by then: more may have been ticked than is drawn yet)
    picks = useLatest<Record<string, boolean>>((x) => put(({ picks: was = [] }) => ({ picks: card.options.flatMap((o) => x[o.id] ?? was.includes(o.id) ? [o.id] : []) }))), on = (id: string) => picks.shown?.[id] ?? !!mine.picks?.includes(id), [busy, set] = useState(''), settled = card.options.find((o) => o.id === card.settled), at = settled && { ...settled, title: card.title }, look = useLooks(at ?? null, near);
  const who = (id: string) => namesOf(of.marks.filter((m) => m.mark.picks?.includes(id)), chat), voted = of.marks.some((m) => m.mark.picks?.length), mayChoose = of.mine && of.can.mark && now - of.at < SETTLES;
  // (the words go with it as they are, or they'd be taken off)
  const settle = (to?: string) => { const { settled: _, ...rest } = card; return edit(of.id, { t: of.body?.t ?? '', at: of.body?.at, card: { ...rest, ...(to ? { settled: to } : {}) } }); };
  const choose = async (id: string, when: string, el: Element) => { if (busy) return; const on = stay(el); set(id); try { await settle(id); on(); say(`“${card.title}” is ${inside(when)}`, of.can.edit ? () => { void settle().catch(tell); } : undefined); } catch (e) { tell(e); } finally { set(''); } };
  const keep = async (el: Element) => { if (busy || !at) return; const on = stay(el); set('keep'); try { if (await hadOf(at)) say(`“${card.title}” is in your day already`); else did(`“${card.title}” is in your day`, toMyDay(at, { place: card.place })); on(); } catch (e) { tell(e); } finally { set(''); } };
  if (at) { const all = who(at.id), been = over(at, zone, now); return <TalkCard glyph="day" title={card.title} detail={[whenName(at, zone, today), card.place].filter(Boolean).join('. ')} actions={!been && !look.has && <Button label={`Put it in my day: ${card.title}`} onClick={(e) => { void keep(e.currentTarget); }}>Put it in my day</Button>}><div ref={ref}>
    <Text size={2} live>{said(been ? 'That’s been and gone' : 'This is the time that was chosen', all.length > 0 && can(all), look.has && 'It’s in your day', look.say)}</Text></div></TalkCard>; }
  return <TalkCard glyph="clock" title={card.title} detail={[card.place, of.can.mark ? 'Tick each time you can make' : undefined].filter(Boolean).join('. ')}><div ref={ref}><Rows>{card.options.map((o) => <ATime key={o.id} of={o} title={card.title} near={near} who={who(o.id)} on={on(o.id)}
    onChange={of.can.mark ? (yes) => { picks.put({ ...picks.shown, [o.id]: yes }); } : undefined} choose={mayChoose && who(o.id).length > 0 ? (when, el) => { void choose(o.id, when, el); } : undefined} />)}</Rows></div>
    {picks.error ? <Text size={2} tone="bad" live>{picks.error.message}</Text> : !voted && <Text size={2} tone="mut">Nobody’s said yet.</Text>}</TalkCard>;
}
/** (each looks at its own day, so that times months apart aren't months to ask for) */
function ATime({ of: o, title, near, who, on, onChange, choose }: { of: Of<'times'>['options'][number]; title: string; near: boolean; who: string[]; on: boolean; onChange?: (on: boolean) => void; choose?: (when: string, el: Element) => void }) {
  const { zone, now, today } = useNow(), look = useLooks({ ...o, title }, near), when = whenName(o, zone, today), gone = Date.parse(o.starts) <= now, detail = gone ? 'That time has gone' : said(who.length > 0 && can(who), look.say);
  if (gone || !onChange) return <Row wrap title={when} detail={detail || undefined} />;
  return <><TickRow label={when} detail={detail || undefined} on={on} onChange={onChange} />{choose && <Across><Button label={`Choose this one: ${when}`} onClick={(e) => choose(when, e.currentTarget)}>Choose this one</Button></Across>}</>;
}
/** In a sentence: "today, 09:00", "Saturday 26 December, 09:00" */
const inside = (when: string) => when.replace(/^(Today|Tomorrow|Yesterday)/, (x) => x.toLowerCase());

/* ---- a note or a list ---- */
function ANote({ card }: { card: Of<'note'> }) {
  const [open, set] = useState(false), [busy, hold] = useState(false), all = card.list ?? [], left = all.filter((l) => !l.done), shown = (left.length ? left : all).slice(0, 4), rest = all.length - shown.length;
  const copy = async () => { if (busy) return; hold(true); try { did(`A copy of “${card.title}” is in your Library`, await copyOf(card)); set(false); } catch (e) { tell(e); } finally { hold(false); } }, keep = (go?: 'go') => <Button kind={go} label={`Keep a copy of ${card.title}`} onClick={() => { void copy(); }}>{busy ? 'Keeping it' : 'Keep a copy'}</Button>;
  const first = (card.text ?? '').trim(), text = first.length > 220 || first.split('\n').length > 5 ? `${first.split('\n').slice(0, 5).join('\n').slice(0, 200).trimEnd()}…` : first;
  return <TalkCard glyph={all.length ? 'list' : 'note'} title={card.title} detail={all.length ? `${count(all.length, 'thing')}${all.length > left.length ? `, ${all.length - left.length} done` : ''}` : undefined} actions={<><Button label={`Open ${card.title}`} onClick={() => set(true)}>Open</Button>{keep()}</>}>
    {text && <Written quiet>{text}</Written>}{shown.length > 0 && <Rows>{shown.map((l, i) => <Row key={i} wrap title={l.t} end={l.done ? 'Done' : undefined} />)}</Rows>}{rest > 0 && <Text size={2} tone="mut">{`And ${rest} more.`}</Text>}
    {open && <Sheet title={card.title} onClose={() => set(false)} footer={<><Text size={2} tone="mut">A copy is yours: what you do to it isn’t seen here.</Text>{keep('go')}</>}><Stack>{card.text && <Written>{card.text}</Written>}{all.length > 0 && <Rows>{all.map((l, i) => <Row key={i} wrap title={l.t} end={l.done ? 'Done' : undefined} />)}</Rows>}</Stack></Sheet>}</TalkCard>;
}
/** Sealed as any note of theirs is: InFlite couldn't read it in the chat, and it can't in the Library. */
async function copyOf(card: Of<'note'>): Promise<Change> {
  const s = await load(() => import('../../session.ts')); if (!await s.openKey()) throw new CallFailed('cannot', 'Your account key isn’t open on this device, so this can’t be sealed. You can open it in Settings.');
  // (a list has no words of its own, so one that came with some is kept as a note, with its lines after them)
  const id = newId('document'), text = card.text?.trim(), list = text ? undefined : card.list, body = bodyOf([text, ...(text && card.list ? [card.list.map((l) => `${l.done ? '✓' : '•'} ${l.t}`).join('\n')] : [])].filter(Boolean).join('\n\n'));
  const sealed = await s.sealNote({ id, title: card.title, body, checks: list?.map((l) => ({ id: newId('document'), text: l.t, done: l.done })) }); return items.make({ id, type: 'document', title: '', sealed: true, data: { kind: list ? 'list' : 'note', sealed } });
}

/* ---- a place ---- */
function APlace({ card }: { card: Of<'place'> }) {
  const at = card.lat !== undefined && card.lon !== undefined ? { lat: card.lat, lon: card.lon } : null, busy = useRef(false);
  const keep = async () => {
    if (!at || busy.current) return; busy.current = true;
    try {
      const had = (await items.all((i) => i.type === 'place' && i.title.trim() === card.name.trim() && Math.abs(i.data.lat - at.lat) < .001 && Math.abs(i.data.lon - at.lon) < .001))[0], done = `${card.name} is one of your places`;
      if (had?.type === 'place' && had.data.saved) say(`${done} already`); else did(done, had ? items.change(had.id, { data: { saved: true } }) : items.make({ type: 'place', title: card.name, data: { ...at, ...(card.address ? { address: card.address } : {}), saved: true } }));
    } catch (e) { tell(e); } finally { busy.current = false; }
  };
  // (Weather asks InFlite for it by its address, so it isn't told what the chat calls it)
  return <TalkCard glyph="pin" title={card.name} detail={card.address} actions={<><Out href={mapOf(at ?? [card.name, card.address].filter(Boolean).join(', '))} label={`Map of ${card.name}`}>Map</Out>{at && <><Button label={`Save it: ${card.name}`} onClick={() => { void keep(); }}>Save it</Button><Button href={spotHref({ ...at, label: 'A place in a chat' })} label={`Weather there: ${card.name}`}>Weather there</Button></>}</>} />;
}

/* ---- something in a space ---- */
/** The thing itself, as it is now and as it is anywhere else: what's done here is done to it. */
function InASpace({ card }: { card: Of<'item'> }) {
  const { zone, now } = useNow(), { item, waiting } = useItem(card.id), glyph = glyphOf({ id: card.id, type: card.type as Item['type'] }) ?? 'file';
  if (!item) return <TalkCard glyph={glyph} title={card.title} detail={item === null ? online.value ? 'It isn’t there any more, or you aren’t in its space' : 'It isn’t on this device, so it needs a connection' : waiting ? 'Opening it' : 'It can’t be reached just now'} />;
  return <TalkCard glyph={glyphOf(item)} title={item.title || 'Untitled'} detail={detailOf(item, zone, now)} href={hrefOf(item)} actions={<Offers item={item} />}>{item.type === 'event' && item.data.poll && !item.data.poll.settled && <Votes item={item} />}</TalkCard>;
}
function Offers({ item }: { item: Item }) {
  const fixed = useWhyNot(item); if (item.type !== 'task' || fixed) return null; const done = item.data.done;
  return <Button pressed={!!done} label={`Done: ${item.title}`} onClick={() => { did(done ? `“${item.title}” is still to do` : `“${item.title}” is done`, items.change(item.id, { data: { done: done ? null : new Date().toISOString() } })); }}>Done</Button>;
}
function Votes({ item }: { item: Extract<Item, { type: 'event' }> }) {
  const { zone, now } = useNow(), who = me.value?.account ?? '', { spaces } = useSpaces(), [busy, set] = useState(''), members = spaces.find((s) => s.id === item.space)?.members ?? [], names = (yes: string[]) => [...yes].sort((x, y) => Number(y === who) - Number(x === who)).map((id) => id === who ? 'you' : calledIn(members, id) ?? 'someone');
  return <><Rows>{votesOf(item, { zone, now }, who).map((o) => { const detail = o.past ? 'That time has gone' : o.yes.length ? can(names(o.yes)) : undefined; return o.past || !online.value ? <Row key={o.id} wrap title={o.when} detail={detail} /> : <TickRow key={o.id} label={o.when} detail={detail} on={busy === o.id ? !o.mine : o.mine} onChange={(yes) => { if (busy) return; set(o.id); void act({ kind: 'vote', label: yes ? 'I can' : 'I can’t', route: 'items.vote', params: { id: item.id }, body: { option: o.id, yes } }, o.when).finally(() => set('')); }} />; })}</Rows>{!online.value && <Text size={2} tone="mut">Voting needs a connection.</Text>}</>;
}

/* ---- making one ---- */
const LONGS = [['', 'It depends'], ['30', '30 minutes'], ['60', '1 hour'], ['120', '2 hours'], ['180', '3 hours'], ['240', '4 hours']] as const, MOST = { title: 200, place: 300, note: 6000, lines: 200, line: 500 };
interface Making { draft: Draft; long: string; list: boolean }
const NEW = { event: 'An event', times: 'Find a time', note: 'A note', place: 'A place' };
type Bad = Partial<Record<'title' | 'day' | 'from' | 'to' | 'times' | 'notes' | 'lines', string>>;
/** The sheet that makes one. Nothing's in their own day or Library because of it: it's only in the chat. */
export function MakeCard({ is, onDone, onClose }: { is: 'event' | 'times' | 'note' | 'place'; onDone(card: Card): void; onClose(): void }) {
  const a = useRef(nowHere()).current, [was] = useState<Making>(() => { const d = blank('event', a, is === 'times' ? { vote: true, times: ['t1', 't2'].map((id, i) => ({ id, day: addDays(a.today, 1), from: i ? '' : '09:00' })) } : {}); return { draft: d, long: '60', list: false }; }), [m, setM] = useState(was), d = m.draft, set = (p: Partial<Draft>) => setM((x) => ({ ...x, draft: { ...x.draft, ...p } }));
  const [tried, tryIt] = useState(false), [leaving, leave] = useState(false), wrong = tried ? wrongOf(is, m) : {}, dirty = JSON.stringify(m) !== JSON.stringify(was), { today } = useNow(); useInHand(dirty);
  const close = () => { if (dirty && !leaving) leave(true); else onClose(); };
  const send = () => { if (Object.keys(wrongOf(is, m)).length) { tryIt(true); leave(false); requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector<HTMLElement>('dialog[open] [aria-invalid="true"]')?.focus())); return; } onDone(cardOf(is, m)); onClose(); };
  const title = (label: string, first = true) => <Field label={label} value={d.title} onInput={(v) => set({ title: v })} error={wrong.title} maxLength={MOST.title} autoFocus={first} onEnter={send} />, where = <Field label="Where, if you know" value={d.place} onInput={(v) => set({ place: v })} maxLength={MOST.place} />;
  return <Sheet title={NEW[is]} onClose={close} footer={leaving ? <><Button onClick={() => leave(false)}>Keep going</Button><Button kind="bad" onClick={onClose}>Throw it away</Button></> : <Button kind="go" onClick={send}>Send</Button>}><Stack>{leaving && <Banner>You haven’t sent this yet.</Banner>}
    {is === 'event' && <>{title('What is it?')}<Choice label="When" value={d.allDay ? 'day' : 'time'} onChange={(v) => set({ allDay: v === 'day' })} options={[{ value: 'time', label: 'At a time' }, { value: 'day', label: 'All day' }]} /><Field label="Day" type="date" value={d.day} onInput={(v) => setM((x) => ({ ...x, draft: begins(x.draft, { day: v }) }))} error={wrong.day} />
      {!d.allDay && <Grid min="small"><Field label="Starts" type="time" value={d.from} onInput={(v) => setM((x) => ({ ...x, draft: begins(x.draft, { from: v }) }))} error={wrong.from} /><Field label="Ends" type="time" value={d.to} onInput={(v) => set({ to: v })} hint={isDay(d.day) && endDay(d) > d.day ? dayName(endDay(d), today) : undefined} /></Grid>}<MyDay of={thenOf(m)} />{where}<Field label="Anything else" rows={3} value={d.notes} onInput={(v) => set({ notes: v })} maxLength={MOST.note} /></>}
    {is === 'times' && <>{title('What’s it for?')}<Several m={m} set={set} error={wrong.times} /><Select label="How long" value={m.long} onChange={(long) => setM((x) => ({ ...x, long }))} options={LONGS.map(([value, label]) => ({ value, label }))} />{where}</>}
    {is === 'note' && <><Choice label="What kind" value={m.list ? 'list' : 'note'} onChange={(v) => setM((x) => ({ ...x, list: v === 'list' }))} options={[{ value: 'note', label: 'Note' }, { value: 'list', label: 'List' }]} />{title(m.list ? 'What’s it called?' : 'Title')}{m.list ? <Field label="What’s on it" hint="One on each line." rows={6} value={d.lines} onInput={(v) => set({ lines: v })} error={wrong.lines} /> : <Field label="What does it say?" rows={6} value={d.notes} onInput={(v) => set({ notes: v })} error={wrong.notes} />}</>}
    {is === 'place' && <><PlacePick chosen={d.at ? d.address || d.title : undefined} onPick={(p) => set({ at: { lat: p.lat, lon: p.lon }, address: p.detail ? `${p.label}, ${p.detail}` : p.label, title: d.title || p.label })} />{title('What do you call it?', false)}<Field label="Address" rows={2} value={d.address} onInput={(v) => set({ address: v })} maxLength={MOST.place} hint={d.at ? undefined : 'Without finding it above, it can be looked for on a map, but not saved.'} /></>}
  </Stack></Sheet>;
}
const linesOf = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);
/** What's to be put right, by the field it's in. */
function wrongOf(is: Of<'event' | 'times' | 'note' | 'place'>['is'], { draft: d, list }: Making): Bad {
  if (is === 'event' || is === 'times') { const w = check(d); return { ...(w.title ? { title: is === 'times' ? 'Say what it’s for.' : w.title } : {}), ...(w.day ? { day: w.day } : {}), ...(w.from ? { from: w.from } : {}), ...(w.times ? { times: w.times } : is === 'times' && d.times.some((t) => Date.parse(instantOn(d.zone, t.day, t.from)) <= Date.now()) ? { times: 'One of those times has gone by.' } : {}) }; }
  if (is === 'place') return d.title.trim() ? {} : { title: 'Give it a name.' }; const lines = linesOf(d.lines), over = d.notes.trim().length - MOST.note;
  return { ...(d.title.trim() ? {} : { title: 'Give it a name.' }), ...(!list ? !d.notes.trim() ? { notes: 'Write something in it.' } : over > 0 ? { notes: `That’s ${count(over, 'letter')} too long for a chat. Put it in your Library, and share it in a space.` } : {} : !lines.length ? { lines: 'Put something on it.' } : lines.length > MOST.lines ? { lines: `A list here can have ${MOST.lines} things on it, and that’s ${lines.length}.` } : lines.some((l) => l.length > MOST.line) ? { lines: `One of those is over ${MOST.line} letters. Make it shorter, or a note.` } : {}) };
}
const thenOf = ({ draft: d }: Making): Then | null => !isDay(d.day) ? null : d.allDay ? { title: d.title, allDay: d.day } : d.from ? { title: d.title, starts: instantOn(d.zone, d.day, d.from), ...(d.to ? { ends: instantOn(d.zone, endDay(d), d.to) } : {}) } : null;
function cardOf(is: 'event' | 'times' | 'note' | 'place', m: Making): Card {
  const d = m.draft, title = d.title.trim(), place = d.place.trim() ? { place: d.place.trim() } : {}, notes = d.notes.trim();
  switch (is) {
    case 'event': return { is, zone: d.zone, ...thenOf(m)!, title, ...place, ...(notes ? { notes } : {}) };
    case 'times': return { is, title, ...place, options: d.times.map((t) => { const starts = instantOn(d.zone, t.day, t.from); return { id: t.id, starts, ...(m.long ? { ends: new Date(Date.parse(starts) + Number(m.long) * MIN).toISOString() } : {}) }; }).sort((a, b) => a.starts < b.starts ? -1 : 1) };
    case 'note': return { is, title, ...(m.list ? { list: linesOf(d.lines).map((t) => ({ t, done: false })) } : { text: notes }) };
    case 'place': return { is, name: title, ...(d.address.trim() ? { address: d.address.trim() } : {}), ...(d.at ?? {}) };
  }
}
/** How that would sit with what they have on. */
function MyDay({ of }: { of: Then | null }): ComponentChildren { const { say: s } = useLooks(of); return s ? <Text size={2} tone="mut" live>{`Your day then: ${s === 'You’re free' ? 'you’re free' : s}.`}</Text> : null; }
function Several({ m, set, error }: { m: Making; set: (p: Partial<Draft>) => void; error?: string }) {
  const d = m.draft, change = (id: string, p: Partial<Draft['times'][number]>) => set({ times: d.times.map((t) => t.id === id ? { ...t, ...p } : t) }), next = () => `t${Math.max(0, ...d.times.map((t) => Number(t.id.slice(1)) || 0)) + 1}`, of = (t: Draft['times'][number]): Then | null => isDay(t.day) && t.from ? { title: d.title, starts: instantOn(d.zone, t.day, t.from), ...(m.long ? { ends: new Date(Date.parse(instantOn(d.zone, t.day, t.from)) + Number(m.long) * MIN).toISOString() } : {}) } : null;
  return <Stack gap={3}>{d.times.map((t, i) => <Stack key={t.id} gap={1}><Grid min="small"><Field label={`Day ${i + 1}`} type="date" value={t.day} onInput={(day) => change(t.id, { day })} error={i ? undefined : error} /><Field label={`Time ${i + 1}`} type="time" value={t.from} onInput={(from) => change(t.id, { from })} /></Grid><MyDay of={of(t)} /></Stack>)}
    <Across gap={2}>{d.times.length < 8 && <Button glyph="plus" onClick={() => set({ times: [...d.times, { id: next(), day: d.times.at(-1)?.day ?? d.day, from: '' }] })}>Another time</Button>}{d.times.length > 2 && <Button onClick={() => set({ times: d.times.slice(0, -1) })}>Take out the last one</Button>}</Across></Stack>;
}
