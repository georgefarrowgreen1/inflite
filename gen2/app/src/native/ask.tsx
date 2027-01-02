// Ask, for the app to draw. The web's own Ask understands what's asked and answers it (screens/ask/talk.ts), and this makes a page of the answer
// (./ask-parts.ts), with Apple's model choosing among its parts where there is one. Anything Ask would do is approved on the web's own page, or from 14 on one of the app's (./ask-talk.tsx).
import { effect, signal } from '@preact/signals';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { answer, load, me, newId, state, useRoute } from '../data.ts';
import { ask as askApp, openLock, spoken } from '../native.ts';
import { asks as tries } from '../parts/asks.ts';
import { hourAt } from '../parts/hellos.ts';
import { nowHere } from '../parts/now.ts';
import { apple, look } from '../screens/ask/engine.ts';
import { helpers } from '../screens/ask/hive.ts';
import { ownLines, type Own } from '../screens/ask/own.ts';
import { reads } from '../screens/ask/reads.ts';
import type { Intent } from '../screens/ask/read.ts';
import { again, ask, lookBack, past, startAfresh, stop, talk, type Turn } from '../screens/ask/talk.ts';
import { VIEWS, askPaper, askedOf, checked, hasMore, heardHere, knotted, leaves, undecided, meantBy, menuOf, nightMenu, nightOf, openers, ruled, sceneThen, warnedOf, type Made, type Menu, type More, type Picked, type Seen } from './ask-parts.ts';
import { Knot } from './ask-talk.tsx';
import { deep14, glassy, mind11, useScene, whole as newest } from './here.ts';
import { AREAS, shutting } from './locks.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { asksHow } from './offered.ts';
import type { Scene, View } from './paper.ts';
import { Not, tried, usePaper, useShellSaid } from './wires.tsx';

/** What was made of each answer, by its turn. Null: nothing could be. It lasts as long as the conversation does, so coming back is to the same page. */
const made = signal<Record<string, Made | null>>({}), named = new Map<string, string>(), nights = new Set<string>(), making = new WeakSet<object>();
effect(() => { if (state.value === 'out' || !talk.value.turns.length) { made.value = {}; named.clear(); nights.clear(); } });
// (made of what was read when something was open: it's asked again)
shutting.add(() => { made.value = {}; named.clear(); });

const none = () => null, more: More = {
  progress: (from, to) => answer('fitness.progress', { query: { sport: 'all', from, to } }).then((x) => x.data, none), line: (id) => answer('fitness.activity', { params: { id } }).then((x) => x.data.line ?? null, none),
  months: () => answer('money.get', {}).then((x) => x.data, none), worth: () => answer('money.worth', { query: { range: 'month' } }).then((x) => x.data, none),
};
const lastMeant = async (turns: readonly Turn[]): Promise<Intent | null> => meantBy(turns, nowHere().zone, await helpers());

/** Asks it, in words Ask has. One at a time: a second press while this one's being read asks nothing, and nor does one for a conversation that's gone since. */
let sending = false;
async function send(words: string): Promise<void> {
  const text = words.trim(), { id: of, turns } = talk.peek(); if (!text || sending || turns.some((t) => t.busy)) return; const same = () => state.peek() !== 'out' && talk.peek().id === of; let going: Promise<void> | undefined; sending = true;
  try {
    const here = heardHere(text, nowHere(), await helpers().catch(none), await lastMeant(turns).catch(none) ?? undefined); if (!same()) return;
    if (here && 'night' in here) { const said = await nightOf(reads()); if (!same()) return; const id = newId('key'); nights.add(id); talk.value = { ...talk.peek(), turns: [...talk.peek().turns, { id, asked: text, at: Date.now(), answer: said }] }; return; }
    going = ask(here ? here.as : text); const t = talk.peek().turns.at(-1); if (here && t?.asked === here.as) named.set(t.id, text);
  } finally { sending = false; }
  await going;
}

/** As long as the page waits for the model, which is a little longer than the app gives it. */
const LONGEST = 4500;
/** The parts and the view: Apple's model's choice, if it's one that was offered, and this page's own otherwise. */
async function pick(m: Menu, question: string, answered: boolean): Promise<Picked> {
  const own = ruled(m, answered), parts = askedOf(m, answered); if (parts.length < 3) return own; await Promise.race([look().catch(none), new Promise((ok) => setTimeout(ok, 1000))]); const a = apple.peek(); if (!a?.chosen || a.state !== 'ready') return own;
  try { return checked(await Promise.race([askApp('make.pick', { id: newId('key'), question: question.slice(0, 500), parts, views: VIEWS }), new Promise((ok) => setTimeout(() => ok(null), LONGEST))]), m, answered) ?? own; } catch { return own; }
}
async function make(t: Turn): Promise<void> {
  const a = t.answer; if (!a || making.has(a)) return; making.add(a); let out: Made | null = null; const turns = talk.peek().turns, upTo = turns.slice(0, turns.findIndex((x) => x.id === t.id) + 1);
  try {
    const r = reads(); if (nights.has(t.id)) { const f = r.home ? await Promise.race([r.weather(r.home).catch(none), new Promise<null>((ok) => setTimeout(() => ok(null), 2000))]) : null; out = nightMenu(f && warnedOf(f, r.clock.today, r.clock)); }
    else { const menu = await menuOf({ intent: await lastMeant(upTo), answer: a, r, more, hive: await helpers() }), asked = named.get(t.id) ?? t.asked; out = { menu, picked: await pick(menu, asked, hasMore(asked, a)) }; }
  } catch { /* the web's own page has the answer */ }
  making.delete(a); if (talk.peek().turns.some((x) => x.id === t.id && x.answer === a)) made.value = { ...made.peek(), [t.id]: out };
}

/** What it's showing of the conversation: a plan that waits for a yes, which they've gone back to, or the last thing said. */
const Asked: Maker = (p) => {
  const { id, turns } = talk.value, [front, bring] = useState(''), last = turns.at(-1), its = deep14() && me.value ? undecided(turns).find((t) => t.id === front) ?? (knotted(last) ? last : undefined) : undefined; useEffect(() => bring(''), [id, last?.id]);
  // (said to the orb, on any page)
  useEffect(() => { const s = spoken.value; if (!s) return; spoken.value = null; void send(s.text); }, [spoken.value]);
  return its ? <Knot key={its.id} {...p} of={its} last={its === last} others={undecided(turns).filter((t) => t !== its)} bring={bring} send={send} /> : <Plainly {...p} bring={bring} />;
};
const Plainly = ({ at, query, say, bring }: MakerProps & { bring: (turn: string) => void }) => {
  const { id, turns } = talk.value, last = turns.at(-1), shell = useShellSaid(at), waits = useRoute('plans.list', {}), whole = 'whole' in query && !deep14(), [first, have] = useState<readonly Own[]>(), was = past.value, mine = useMemo(() => { const { now, zone } = nowHere(); return tries(hourAt(now, zone)); }, [id]);
  useEffect(() => { void lookBack(); void look(); }, []);
  // (what's theirs goes first, and isn't waited for long: buttons that change under a finger are worse than ones that are anybody's)
  useEffect(() => {
    if (turns.length || !me.value) return; let on = true; have(undefined); const put = (x: readonly Own[]) => { if (on) { on = false; have(x); } }, plain = () => put(mine.slice(0, 4).map((line) => ({ line, as: line }))), t = setTimeout(plain, 1500);
    void (async () => { const r = reads(), own = await ownLines(r, await helpers()).catch((): Own[] => []); put(await openers(r, own, mine)); })().catch(plain); return () => { on = false; clearTimeout(t); };
  }, [id, !turns.length, me.value?.account]);
  useEffect(() => { if (last?.busy) { if (last.id in made.peek()) { const { [last.id]: _, ...rest } = made.peek(); made.value = rest; } } else if (last?.answer && !(last.id in made.peek()) && !(deep14() ? knotted(last) : leaves(turns))) void make(last); }, [last?.id, last?.busy, last?.answer]);
  // (a page about another time has that time's weather, and any other has what it's doing now. Hidden from Today, it's hidden here)
  const here = useScene('reeds'), hid = !!me.value?.day?.off.includes('weather'), valley = (view: View, seen?: Seen): Scene | undefined => hid ? undefined : seen && sceneThen(seen, view, nowHere().now) || here && { ...here, view }, page = whole || !me.value ? null : askPaper({ turns, named: (t) => named.get(t), made: last && made.value[last.id], openers: first, plans: (waits.data?.plans ?? []).filter((p) => p.state === 'proposed'), past: Array.isArray(was) && was.length > 0, shell, valley, glass: glassy(), whole: newest(), deep: deep14() });
  const does: Does = { ...Object.fromEntries(undecided(turns).map((t) => [`front:${t.id}`, () => bring(t.id)])), ask: (v) => { if (v) void send(v); }, stop, new: startAfresh, again: () => { if (last) void again(last.id); }, ...Object.fromEntries(AREAS.map((a) => [`lock:${a}`, () => tried(async () => { if (await openLock(a) && last) void again(last.id); })])), ...Object.fromEntries(Object.entries(page?.asks ?? {}).map(([k, as]) => [k, () => { void send(as); }])) };
  usePaper(say, page?.paper ?? null, does); return null;
};

/** Ask's mind, where the app has one and it hasn't been turned off, with a page made for each answer (./mind.tsx). Otherwise what's above. */
const Page: Maker = (p) => {
  const [M, set] = useState<{ is: Maker } | null>(null), a = apple.value, [cannot, not] = useState(false), can = mind11() && !cannot && (/* (what InFlite asks as it's opened needs no model) */ asksHow(p.query.first) || !a || a.chosen && a.state === 'ready');
  useEffect(() => { if (mind11()) void look(); }, []); useEffect(() => { if (can && !M) void load.quietly(() => import('./mind.tsx')).then((m) => set({ is: m.default }), () => not(true)); }, [can, !M]);
  return !can ? <Asked {...p} /> : M ? <M.is {...p} /> : <Not say={p.say} wait />;
};
export default Page;
