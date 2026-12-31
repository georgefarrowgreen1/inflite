// What's pressed, said or shown on the page Ask makes, whichever page it's pressed on: the app's own (./mind.tsx) or the web's underneath it (screens/ask/minded.tsx). And which of
// what's been asked is on it. Nothing here changes anything but through Ask's mind (screens/ask/mind/mind.ts), and only what's been kept.
import { effect, signal } from '@preact/signals'; import { useEffect, useMemo, useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui'; import { failed, me, state, useRoute } from '../data.ts'; import { ask as askApp, hello, plainly } from '../native.ts'; import { asks as tries } from '../parts/asks.ts'; import { hourAt } from '../parts/hellos.ts'; import { nowHere } from '../parts/now.ts'; import { at as here, back, go } from '../router.ts';
import { helpers } from '../screens/ask/hive.ts'; import { afresh, drop, edit, keep, mind, minded, stopMind, undo } from '../screens/ask/mind/mind.ts'; import type { Minded } from '../screens/ask/mind/types.ts'; import { ownLines, type Own } from '../screens/ask/own.ts'; import { reads } from '../screens/ask/reads.ts'; import { past } from '../screens/ask/talk.ts';
import { openers, signOf } from './ask-parts.ts'; import { away, putAway } from './offered.ts'; import { isOffer, shownOf, toAsk, upOf, type MindSeen, type Press } from './mind-paper.ts';

/** One they've gone back to, or one InFlite offered. Undefined: the last thing asked. */
export const chosen = signal<string | undefined>(undefined);
/** Offers they've opened, which are among what they've been asked from then on. */
const opened = new Set<string>();
/** All that's been asked of the mind here. It keeps each in Ask's own history too, by the same id, and that isn't somebody asking it again. */
const known = new Set<string>(); minded.subscribe((all) => { for (const m of all) known.add(m.id); });
export const isMind = (id: string): boolean => known.has(id);
/** The words read off each picture, for asking about it again. */
const words = new Map<string, string>();
effect(() => { if (state.value === 'out') { chosen.value = undefined; opened.clear(); words.clear(); known.clear(); } });

export const isBusy = (m: Minded | undefined): boolean => m?.state === 'look' || m?.state === 'busy';
/** Opens one InFlite offered, by its address. */
export function openFirst(id: string): void { if (away.peek().includes(id) || !minded.peek().some((m) => m.id === id)) return; opened.add(id); chosen.value = id; }
const tried = async (f: () => unknown): Promise<boolean> => { try { await f(); return true; } catch (e) { pass(failed(e).message); return false; } };

/** Asks it. A second thing said while it's looking takes the place of the first; nothing's asked while something they've kept is being done. */
export async function put(text: string, o: { on?: string; pic?: { pic: string; words: string } } = {}): Promise<void> {
  const said = text.trim().slice(0, 20_000), all = minded.peek(), was = shownOf(all, chosen.peek()); if (!said && !o.pic || all.some((m) => m.state === 'busy')) return;
  if (all.some((m) => m.state === 'look')) stopMind(); if (chosen.peek()) putAway(chosen.peek()!); chosen.value = undefined; if (o.pic) words.set(o.pic.pic, o.pic.words);
  // (what's said on Ask's own page goes on from where the first of it was asked: that's where back goes, and what "it" is)
  const on = o.on && upOf(o.on).up ? o.on : was?.on ?? o.on ?? '/ask'; await tried(() => mind(said, { on, ...(was ? { of: was.id } : {}), ...(o.pic ?? {}) }));
}
let taking = false;
/** A picture they take or choose, with what they'd typed to go with it. Nothing's asked if they think better of it, and if the camera isn't allowed they're told where that's changed. */
async function show(from: 'camera' | 'photos', text = ''): Promise<void> { if (taking) return; taking = true; try { await tried(async () => { const got = await plainly(askApp('eye.take', { from })); if (got) void put(text, { pic: { pic: got.pic, words: got.words } }); }); } finally { taking = false; } }

export async function press(p: Press, of: Minded | undefined, value?: string): Promise<void> {
  if (typeof p === 'object') { if ('say' in p) return put(p.say); if ('eye' in p) return show(p.eye, value); if ('show' in p) { chosen.value = p.show; return; } if (of && value !== undefined && of.state === 'made') edit(of.id, p.edit, value); return; }
  switch (p) {
    case 'say': return value ? put(value) : undefined; case 'stop': return stopMind(); case 'new': chosen.value = undefined; return afresh();
    case 'again': return of ? put(of.asked, { on: of.on, ...(of.pic ? { pic: { pic: of.pic, words: words.get(of.pic) ?? '' } } : {}) }) : undefined;
    case 'keep': {
      // (something it's made that has a page of its own, as a ride to start does, opens once it's there)
      if (!of?.change || of.state !== 'made') return; const { go: to } = of.change; if (await tried(() => keep(of.id)) && to && minded.peek().find((m) => m.id === of.id)?.state === 'done' && here.peek().path.split(/[?#]/)[0] === '/ask') go(to); return;
    }
    case 'undo': if (of?.undo) await tried(() => undo(of.id)); return;
    // (everything's as it was, so there's nothing left here to read: it's back to the page they asked from)
    case 'drop': {
      if (!of || of.state !== 'made' || !await tried(() => drop(of.id))) return; const first = isOffer(of); putAway(of.id); chosen.value = undefined;
      // (something else of theirs that waits, or was kept and can still be put back, isn't what they've said no to: only this one goes, and the page shows what's left)
      if (!first && minded.peek().some((m) => m.id !== of.id && !isOffer(m) && (m.state === 'busy' || m.state === 'made' && !!m.change || m.state === 'done' && !!m.undo))) { minded.value = minded.peek().filter((m) => m.id !== of.id); pass('That’s been put away'); return; }
      if (!first) afresh(); pass('Everything’s as it was');
      if (here.peek().path.split(/[?#]/)[0] !== '/ask') return;
      const to = first ? '/' : upOf(of.on).up?.href ?? '/ask', s = history.state as { n?: number; from?: string } | null; if (s?.n && s.from === to) back(); else go(to, { replace: true });
    }
  }
}

/** What's on Ask's page just now, but for what the app's own page has round it. */
export function useMinded(): { of: Minded | undefined } & Pick<MindSeen, 'others' | 'openers' | 'plans' | 'past' | 'eyes'> {
  const who = me.value, all = minded.value.filter((m) => !m.account || m.account === who?.account), of = shownOf(all, chosen.value), waits = useRoute('plans.list', {}), was = past.value, none = !of, [first, have] = useState<readonly Own[]>(), mine = useMemo(() => { const { now, zone } = nowHere(); return tries(hourAt(now, zone)); }, [none]);
  // (what's theirs goes first, and isn't waited for long: buttons that change under a finger are worse than ones that are anybody's)
  useEffect(() => {
    if (!none || !who) return; let on = true; have(undefined); const add = (x: readonly Own[]) => { if (on) { on = false; have(x); } }, plain = () => add(mine.slice(0, 2).map((line) => ({ line, as: line }))), t = setTimeout(plain, 1500);
    void (async () => { const r = reads(), own = await ownLines(r, await helpers()).catch((): Own[] => []); add([...own.slice(0, 2), ...(await openers(r, own.slice(0, 1), [])).filter((x) => !own.some((o) => o.line === x.line))]); })().catch(plain); return () => { on = false; clearTimeout(t); };
  }, [none, who?.account]);
  return { of, others: all.filter((m) => !isOffer(m) || opened.has(m.id)), ...(first ? { openers: toAsk(first, nowHere().today).map((x) => ({ ...x, glyph: x.glyph ?? signOf(x.as) })) } : {}), plans: (waits.data?.plans ?? []).filter((p) => p.state === 'proposed' && !all.some((m) => m.plan === p.id)), past: Array.isArray(was) && was.length > 0, eyes: !!hello.value?.can.mind };
}
