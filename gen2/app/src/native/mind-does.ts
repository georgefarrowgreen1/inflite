// What's pressed, said or shown on the page Ask makes, whichever page it's pressed on: the app's own (./mind.tsx) or the web's underneath it (screens/ask/minded.tsx). And which of
// what's been asked is on it. Nothing here changes anything but through Ask's mind (screens/ask/mind/mind.ts), and only what's been kept.
import { effect, signal } from '@preact/signals'; import { useEffect, useMemo, useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui'; import { failed, me, state, useRoute } from '../data.ts'; import { ask as askApp, hello, openLock, plainly } from '../native.ts'; import { asks as tries } from '../parts/asks.ts'; import { hourAt } from '../parts/hellos.ts'; import { nowHere } from '../parts/now.ts'; import { at as here, back, go } from '../router.ts';
import { helpers } from '../screens/ask/hive.ts'; import { afresh, drop, edit, forward, keep, mind, minded, stopMind, undo } from '../screens/ask/mind/mind.ts'; import { patch } from '../screens/ask/mind/store.ts'; import { bringTalk, isBrought } from '../screens/ask/mind/talk-keep.ts'; import { isStale } from '../screens/ask/mind/talk-fresh.ts'; import { isOver, rests, talkOf, waitsIn } from '../screens/ask/mind/talk-now.ts'; import { onlyStops, plainOf, stopsIt } from '../screens/ask/mind/talk-sort.ts'; import { sending, stopSending, toGo } from '../screens/ask/mind/talk-wait.ts'; import type { Minded } from '../screens/ask/mind/types.ts'; import { held as howHeld, inFitness } from '../screens/ask/next/how-keep.ts'; import { saidFine, saidNo, saidYes } from '../screens/ask/next/how-words.ts'; import { HOW } from '../screens/ask/next/on.ts'; import { ownLines, type Own } from '../screens/ask/own.ts'; import { reads } from '../screens/ask/reads.ts'; import { past } from '../screens/ask/talk.ts';
import { openers, signOf } from './ask-parts.ts'; import { away, putAway } from './offered.ts'; import { BACK, goldHere, isMissing, namesIn } from './mind-line.ts'; import { isOffer, labelOf, shownOf, toAsk, upOf, type MindSeen, type Press } from './mind-paper.ts';

/** One they've gone back to, or one InFlite offered. Undefined: the last thing asked. */
export const chosen = signal<string | undefined>(undefined);
/** Offers they've opened, which are among what they've been asked from then on. */
const opened = new Set<string>();
/** All that's been asked of the mind here. It keeps each in Ask's own history too, by the same id, and that isn't somebody asking it again. */
const known = new Set<string>(); minded.subscribe((all) => { for (const m of all) known.add(m.id); });
export const isMind = (id: string): boolean => known.has(id);
/** The words read off each picture, for asking about it again. */
const words = new Map<string, string>();
/** Said while something was being kept, put back or sent, which can't be changed under itself: it's asked as soon as that's over. Only the last of it, as they've thought again by then. */
let held: { text: string; o: Said } | undefined;
minded.subscribe((all) => { if (held && !all.some((m) => m.state === 'busy')) void Promise.resolve().then(() => { const h = held; if (!h || minded.peek().some((m) => m.state === 'busy')) return; held = undefined; void put(h.text, h.o); }); });
effect(() => { if (state.value === 'out') { chosen.value = undefined; held = undefined; opened.clear(); words.clear(); known.clear(); } });
/** The app has the line at the foot, and all that goes with it (./here.ts, `talks`, where the page is this one anyway). In any other a page goes away as it always did. */
const talks = (): boolean => !!hello.peek()?.can.talk;

export const isBusy = (m: Minded | undefined): boolean => m?.state === 'look' || m?.state === 'busy';
/** Opens one InFlite offered, by its address. */
export function openFirst(id: string): void { if (away.peek().includes(id) || !minded.peek().some((m) => m.id === id)) return; opened.add(id); chosen.value = id; }
const tried = async (f: () => unknown): Promise<boolean> => { try { await f(); return true; } catch (e) { pass(failed(e).message); return false; } };

/** Ends the talk (../screens/ask/mind/talk-now.ts, `endTalk`), at once: what's pressed or said right after is of the next one, and mustn't go with it. What InFlite asks of how they are, three days on, is no part of a talk that was over days ago: it stays until they've seen it, and `but` is the one that they're answering. */
export const ends = (but?: string): void => {
  const asks = minded.peek().filter((m) => m.state === 'made' && m.how?.asks?.opened && (m.id === but || !opened.has(m.id))); chosen.value = undefined; rests.value = false; afresh(); const gone = asks.filter((m) => !minded.peek().some((x) => x.id === m.id)); if (gone.length) minded.value = [...minded.peek(), ...gone];
};
/** An app without the line has no way on from Ask's start to what they were at. So what they ask there is a new talk, as it always was, and it's kept from the start only by what they've to be told: something still being done, or that didn't go. */
const hasNews = (all: readonly Minded[]): boolean => { const m = talkOf(all).at(-1); return !!m && (m.state === 'busy' || !!m.unsent || !!m.wrong && (!!m.change || m.wrong.startsWith('InFlite was shut'))); };
interface Said { on?: string; pic?: { pic: string; words: string }; /** the figure they're holding, by its fact, on the page that's shown */ fig?: string }
/** Two hours on, or its day gone, what's said next is of a new talk, whether or not the page has been open all along. (nothing's ended while it's being done or thought about) */
const over = (): boolean => { const all = minded.peek(); if (all.some(isBusy) || !isOver(all, Date.now(), nowHere().today)) return false; const at = chosen.peek(); ends(at); if (!at || !minded.peek().some((m) => m.id === at)) return true; chosen.value = at; return false; };
const today = () => nowHere().today, isDoing = () => minded.peek().some((m) => m.state === 'busy');
/** Not to be sent after all. It may have just gone. */
const halt = (): void => { const all = minded.peek().find((m) => m.id === toGo()); if (!stopSending()) return void pass('That’s already gone'); pass(all?.change?.steps.length ? 'That wasn’t sent' : 'Nothing was sent'); };
/** What they've said that InFlite does by itself, with no page of its own and no model. True: it's done. */
async function byItself(said: string, was: Minded | undefined): Promise<boolean> {
  // (something's about to go to somebody: it's stopped first, and then whatever else they said of it is asked)
  const goes = toGo(); if (goes && stopsIt(said, minded.peek().find((m) => m.id === goes), nowHere())) { halt(); return onlyStops(said); }
  // (it's of something that's locked here: opened, it's asked again, and the page that only said so goes)
  if (was?.opens && (said === was.reply?.next[0] || /^(?:please )?(?:open|unlock)(?: (?:it|them|money|mail|chats))?(?: please)?[.!]*$/i.test(said))) { await tried(async () => { if (!await openLock(was.opens!)) return; minded.value = minded.peek().filter((m) => m.id !== was.id); void put(was.asked, { on: was.on }); }); return true; }
  // (asked how they are, or offered a rest, “no” is their answer to that, and not a word on whatever else is waiting)
  if (HOW.on && was?.state === 'made' && !was.change && (was.how?.asks && (saidYes(said) || saidFine(said)) || (was.how?.asks || was.how?.rest || was.how?.wants) && saidNo(said))) return false;
  // (said while it's only looking, that's Stop. While something's being kept it can't be stopped part of the way, and it can be put back once it is)
  if (onlyStops(said)) { if (minded.peek().some((m) => m.state === 'look')) { stopMind(); return true; } if (talks() && minded.peek().some((m) => m.state === 'busy' && !!m.change && !m.undo)) { pass('You can put it back as soon as it’s done'); return true; } }
  if (!talks() || isDoing()) return false;
  const all = talkOf(minded.peek()), waits = was?.change && was.state === 'made' ? was : waitsIn(minded.peek(), today()), i = all.findIndex((m) => m.id === was?.id), to = (m: Minded | undefined) => { rests.value = false; if (m) chosen.value = m.id; };
  switch (plainOf(said, { kept: was?.state === 'done' && !!was.undo, waits: !!waits, more: i > 0 })) {
    case 'back': to(rests.peek() && !chosen.peek() ? was : all[i - 1]); return true; case 'where': if (!all.length) return false; to(waits ?? all.at(-1)); return true;
    case 'putback': to(was); await press('undo', was); return true;
    // (the page stays, for what it says: only what it would have done has gone. One InFlite offered goes, as it does when it's pressed)
    case 'leave': if (isOffer(waits!)) return press('drop', waits).then(() => true); to(was); if (await tried(() => drop(waits!.id))) pass('Everything’s as it was'); return true; default: return false;
  }
}
/** Asks it. A second thing said while it's looking is asked together with the first. What's said while something's being kept, put back or sent waits until that's done. */
export async function put(text: string, o: Said = {}): Promise<void> {
  if (!talks() && rests.peek() && !chosen.peek() && !hasNews(minded.peek())) ends(); const said = text.trim().slice(0, 20_000), going = toGo(); let was = shownOf(minded.peek(), chosen.peek()); if (!said && !o.pic || !o.pic && await byItself(said, was)) return;
  if (isDoing()) { held = { text: said, o }; if (!going || toGo() === going) pass('I’ll come to that as soon as this is done'); return; } if (over()) was = undefined;
  if (minded.peek().some((m) => m.state === 'look')) stopMind(true); if (chosen.peek()) putAway(chosen.peek()!); chosen.value = undefined; rests.value = false; if (o.pic) words.set(o.pic.pic, o.pic.words);
  // (the talk that was going on may only now be brought back, which opens on Ask's start: they've said something since, so it's that they're shown)
  if (!isBrought()) void bringTalk().then((did) => { if (did && !talks() && !hasNews(minded.peek()) && !minded.peek().some(isBusy)) ends(); rests.value = false; });
  // (what's said on Ask's own page goes on from where the first of it was asked: that's where back goes, and what "it" is)
  const on = o.on && upOf(o.on).up ? o.on : was?.on ?? o.on ?? '/ask'; await tried(() => mind(said, { on, ...(was ? { of: was.id } : {}), ...(was && o.fig ? { fig: o.fig } : {}), ...(o.pic ?? {}) }));
}
let taking = false;
/** A picture they take or choose, with what they'd typed to go with it. Nothing's asked if they think better of it, and if the camera isn't allowed they're told where that's changed. */
async function show(from: 'camera' | 'photos', text = ''): Promise<void> { if (taking) return; taking = true; try { await tried(async () => { const got = await plainly(askApp('eye.take', { from })); if (got) void put(text, { pic: { pic: got.pic, words: got.words } }); }); } finally { taking = false; } }

export async function press(p: Press, of: Minded | undefined, value?: string): Promise<void> {
  if (typeof p === 'object') { if ('say' in p) return put(p.say); if ('fig' in p) return value ? put(value, { fig: p.fig }) : undefined; if ('eye' in p) return show(p.eye, value); if ('show' in p) { rests.value = false; chosen.value = p.show; return; } const its = p.of ? minded.peek().find((m) => m.id === p.of) : of; if (its && value !== undefined && its.state === 'made') edit(its.id, p.edit, value); return; }
  switch (p) {
    case 'say': return value ? put(value) : undefined; case 'stop': return sending.peek() ? halt() : stopMind();
    // (what's being done goes on being done, and is still there to go back to)
    case 'new': held = undefined; ends(); rests.value = isDoing(); return;
    // (Ask's start, with nothing ended by it, and the way back from there)
    case 'rest': chosen.value = undefined; rests.value = true; return; case 'carry': chosen.value = waitsIn(minded.peek(), today())?.id; rests.value = false; return;
    // (what an earlier page put forward, put forward again: it goes on the end, and isn't left on that page to be kept twice)
    case 'use': if (of && forward(of.id)) chosen.value = undefined; return;
    // (what was put back is there to be put forward again as it was: "Actually, nine" says nothing by itself)
    case 'again': if (of?.once && of.reply?.title === BACK && forward(of.id)) { chosen.value = undefined; return; } /* (it can't be kept as it was, so it isn't left waiting under the next) */ if (of?.change && isStale(of.wrong)) await tried(() => drop(of.id)); return of ? put(of.asked, { on: of.on, ...(of.pic ? { pic: { pic: of.pic, words: words.get(of.pic) ?? '' } } : {}) }) : undefined;
    case 'keep': {
      // (something it's made that has a page of its own, as a ride to start does, opens once it's there)
      if (!of?.change || of.state !== 'made' && !(of.state === 'done' && of.unsent)) return; const { go: to } = of.change, all = talkOf(minded.peek()), waits = waitsIn(minded.peek(), today()), { zone } = nowHere();
      // (the words they pressed count as something they've said: ./mind-paper.ts has them over the title)
      patch(of.id, { pressed: of.state === 'done' ? `Send it to ${of.unsent!.to}` : (talks() ? goldHere(of, { talk: all, ...(waits ? { waits } : {}), today: today(), zone }) : undefined) ?? labelOf(of.reply?.keep, of.change) });
       if (await tried(() => keep(of.id)) && to && minded.peek().find((m) => m.id === of.id)?.state === 'done' && here.peek().path.split(/[?#]/)[0] === '/ask') go(to); return;
    }
    case 'undo': if (of?.undo) await tried(() => undo(of.id)); return;
    // (everything's as it was, so there's nothing left here to read: it's back to the page they asked from)
    case 'drop': {
      if (!of || of.state !== 'made' || !await tried(() => drop(of.id))) return; const first = isOffer(of); putAway(of.id);
      // (in a talk, the rest of what's been said is still there, and so is this page of it)
      if (!first && talks()) { pass('Everything’s as it was'); return; } chosen.value = undefined;
      // (something else of theirs that waits, or was kept and can still be put back, isn't what they've said no to: only this one goes, and the page shows what's left)
      if (!first && minded.peek().some((m) => m.id !== of.id && !isOffer(m) && (m.state === 'busy' || m.state === 'made' && !!m.change || m.state === 'done' && !!m.undo))) { minded.value = minded.peek().filter((m) => m.id !== of.id); pass('That’s been put away'); return; }
      if (!first) ends(); pass('Everything’s as it was');
      if (here.peek().path.split(/[?#]/)[0] !== '/ask') return;
      const to = first ? '/' : upOf(of.on).up?.href ?? '/ask', s = history.state as { n?: number; from?: string } | null; if (s?.n && s.from === to) back(); else go(to, { replace: true });
    }
  }
}

/** What's on Ask's page just now, but for what the app's own page has round it. */
export function useMinded(): { of: Minded | undefined; talk: NonNullable<MindSeen['talk']> } & Pick<MindSeen, 'others' | 'openers' | 'plans' | 'past' | 'eyes' | 'sending' | 'still'> {
  const who = me.value, all = minded.value.filter((m) => !m.account || m.account === who?.account), resting = rests.value && !chosen.value && (talks() || !hasNews(all)), of = resting ? undefined : shownOf(all, chosen.value), waits = useRoute('plans.list', {}), was = past.value, none = !of, [first, have] = useState<readonly Own[]>(), mine = useMemo(() => { const { now, zone } = nowHere(); return tries(hourAt(now, zone)); }, [none]);
  // (left open and come back to, it may be over)
  useEffect(() => { const seen = () => { if (document.visibilityState === 'visible') over(); }; document.addEventListener('visibilitychange', seen); return () => document.removeEventListener('visibilitychange', seen); }, []);
  // (what's theirs goes first, and isn't waited for long: buttons that change under a finger are worse than ones that are anybody's)
  useEffect(() => {
    if (!none || !who) return; let on = true; have(undefined); const add = (x: readonly Own[]) => { if (on) { on = false; have(x); } }, plain = () => add(mine.slice(0, 2).map((line) => ({ line, as: line }))), t = setTimeout(plain, 1500);
    void (async () => { const r = reads(), own = await ownLines(r, await helpers()).catch((): Own[] => []); add([...own.slice(0, 2), ...(await openers(r, own.slice(0, 1), [])).filter((x) => !own.some((o) => o.line === x.line))]); })().catch(plain); return () => { on = false; clearTimeout(t); };
  }, [none, who?.account]);
  // (who they know is only read where somebody they've named might be asked)
  const [people, know] = useState<readonly string[]>(), naming = !!of && isMissing(of) && namesIn(of.asked).length > 0; useEffect(() => { if (!naming || people || !who) return; let on = true; void reads().people().then((x) => x.filter((p) => p.kind !== 'business').map((p) => p.name.split(' ')[0]!), () => []).then((x) => { if (on) know(x); }); return () => { on = false; }; }, [naming, who?.account]);
  const others = all.filter((m) => !m.heard && (!isOffer(m) || opened.has(m.id))), { today: day, zone } = nowHere(), gold = waitsIn(others, day), { from } = (history.state ?? {}) as { from?: string }, going = sending.value;
  return { of, others, sending: going, still: !!howHeld.value?.is && howHeld.value.is.is !== 'well' || !!inFitness.value, talk: { all: others, ...(gold ? { waits: gold } : {}), rests: resting, today: day, zone, ...(from ? { from } : {}), ...(people ? { people } : {}) }, ...(first ? { openers: toAsk(first, nowHere().today).map((x) => ({ ...x, glyph: x.glyph ?? signOf(x.as) })) } : {}), plans: (waits.data?.plans ?? []).filter((p) => p.state === 'proposed' && !all.some((m) => m.plan === p.id)), past: Array.isArray(was) && was.length > 0, eyes: !!hello.value?.can.mind };
}
