// Sends what's been said of somebody's outing: a "Well done", a comment, or one taken away. Each shows at once (./outings.ts), and is kept on this
// device until InFlite has it, so that it can be done with no connection and isn't lost when the page goes. It's how Mail's own works (../post.ts).
import { signal } from '@preact/signals';
import type { Shared } from '@inflite/contract';
import { say } from '@inflite/ui';
import { call, failed, kept, lock, me, newId, onFlush, online, refresh, same, writing } from '../../data.ts';
import { doneWith, isOf, refusedSaid, sending, withJob, type Done, type Job } from './outings.ts';

/** What's yet to go, oldest first. */
export const waiting = signal<Job[]>([]);
// (words nobody's had yet are counted by what begins so: they're asked about before signing out, and wait for whoever's signed out by something else)
const NAME = 'draft:outings', /** ms that one taken away can be put back for */ LET = 9000, WEEK = 7 * 864e5;
/** Comments being written, and any that were refused, by what they're about: a sheet that's shut doesn't lose them. */
export const typed = new Map<string, string>(); export const typedFor = (o: Pick<Shared, 'id' | 'space'>) => `${o.space} ${o.id}`;

/** What was kept last, and what's been done since that isn't kept yet. */
let base: Job[] = [], since: ((all: Job[]) => Job[])[] = [], /** the last of it couldn't be kept: there's no room, say */ unkept = false;
/** (another tab may have some of its own, so it's done to what's kept. It's done here first, to be seen at once, and what was done after it isn't lost while it's being kept) */
const edit = (change: (all: Job[]) => Job[]) => { const mine = who; since.push(change); waiting.value = change(waiting.peek()); return writing(lock('inflite:outings', async () => {
  const had = unkept ? base : await kept.get<Job[]>(NAME).catch(() => undefined) ?? base; if (mine !== who) return; const all = change(had), no = (all !== had || unkept) && await kept.set(NAME, all).then(() => false, () => true); if (mine !== who) return; unkept = no; base = all; since = since.filter((x) => x !== change); waiting.value = since.reduce((now, x) => x(now), all);
})); };
const mark = (key: string, x: Partial<Pick<Job, 'sent' | 'done' | 'bad'>>) => edit((all) => all.map((j) => j.key === key ? { ...j, ...x } : j)), drop = (keys: string[]) => edit((all) => all.filter((j) => !keys.includes(j.key)));

let begun = Promise.resolve(), going: Promise<void> | null = null, more = false, every = false, timer: ReturnType<typeof setTimeout> | undefined;
/** Sends what's waiting, in the order it was done, from one tab at a time. `all`: they're leaving, so what could still be taken back goes too. */
export function flush(all = false): Promise<void> {
  more = true; every ||= all; return going ??= (async () => {
    await begun; while (more && online.peek()) { more = false; await lock('inflite:outings-out', async () => {
      // (as it's kept now: another tab may have sent some of these since, or taken one back)
      await edit((x) => x); const held = new Set<string>();
      for (const j of sending(waiting.peek(), Date.now(), every)) if (there(j) && !held.has(about(j))) { const went = await run(j); if (went === 'later') held.add(about(j)); else if (!went) { more = false; break; } }
      const been = waiting.peek().filter((j) => j.done).map((j) => j.key); if (!been.length) return;
      // (what InFlite said stands in for the page's own answer until that's been asked for again)
      await refresh((n) => n === 'share.list' || n === 'share.words' || n === 'fitness.activity'); if (online.peek()) await drop(been);
    }); }
  })().catch(() => { more = false; }).then(() => { going = null; if (more && online.peek()) return flush(); every = false; const next = Math.min(...waiting.peek().flatMap((j) => j.do === 'unsay' && j.from > Date.now() ? [j.from] : [])); if (next < Infinity) again(next - Date.now()); });
}
const again = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => void flush(), Math.max(0, ms) + 20); };
const there = (j: Job) => waiting.peek().some((x) => x.key === j.key && !x.done), about = (j: Job) => `${j.space} ${j.item}`;
/** False: nothing can be done now, and what's after it waits too. `later`: only this can't, so the rest of what's been done to that outing waits behind it. */
async function run(j: Job): Promise<boolean | 'later'> {
  // (another tab may have signed in as somebody else, and this one not heard: nothing's sent as them)
  const mine = who, at = { id: j.space, item: j.item }; if (!await same()) return false;
  try {
    if (j.do === 'say' && !j.sent) { await mark(j.key, { sent: true }); if (!there(j)) return true; }
    const got = j.do === 'kudos' ? await call('share.kudos', { params: at, body: { on: j.on }, key: j.key }) : j.do === 'say' ? await call('share.say', { params: at, body: { id: j.id, text: j.text }, key: j.key }) : await call('share.unsay', { params: { ...at, word: j.word }, key: j.key });
    if (mine !== who) return false; await mark(j.key, { done: doneWith(got) }); return true;
  } catch (e) {
    const f = failed(e); if (mine !== who || f.code === 'offline' || f.code === 'signed_out' || f.field === 'leaving') return false;
    const wait = () => again(Math.min(Math.max(f.retry ?? 60, 1), 300) * 1000); if (/^(busy|slow_down|source_down)$/.test(f.code)) { wait(); return false; }
    // (one that goes wrong every time is given up in the end, a week after it first did, however long it had waited for a connection before that)
    if (f.code === 'broken') { if (!j.bad) await mark(j.key, { bad: Date.now() }); if (Date.now() - (j.bad ?? Date.now()) < WEEK) { wait(); return 'later'; } }
    // (the words are theirs to use again: they're in the box when it's next opened, before anything they've begun there since)
    if (j.do === 'say') typed.set(about(j), [j.text, typed.get(about(j))].filter((x) => x?.trim()).join('\n')); const said = refusedSaid(j, f); if (said) say(said); await drop([j.key]); if (f.code === 'not_found') void refresh((n) => n === 'share.list'); return true;
  }
}
type Its = Pick<Shared, 'id' | 'space' | 'name'>;
const add = (o: Its, x: { do: 'kudos'; on: boolean } | { do: 'say'; id: string; text: string } | { do: 'unsay'; word: string; from: number }) => { const j = { key: newId('key'), at: Date.now(), space: o.space, item: o.id, name: o.name, ...x } as Job; void edit((all) => all.some((y) => y.key === j.key) ? all : withJob(all, j)).then(() => flush()); return j; };
export const like = (o: Its, on: boolean): void => { add(o, { do: 'kudos', on }); };
/** (its id is made here, so that sending it twice makes one) */
export const comment = (o: Its, text: string): void => { add(o, { do: 'say', id: `wrd_${newId('key')}`, text: text.trim() }); };
/** It goes from here now, and from InFlite once it's too late to change their mind. */
export function unsay(o: Its, word: string): void {
  const own = waiting.peek().find((j) => isOf(o)(j) && j.do === 'say' && j.id === word), j = add(o, { do: 'unsay', word, from: Date.now() + LET });
  say('That comment’s gone', () => { void edit((all) => { const less = all.filter((x) => x.key !== j.key); return own && !own.sent && !less.some((x) => x.key === own.key) ? [...less, own] : less; }).then(() => flush()); });
}

/* ---- keeping at it ---- */
export function begin() { const mine = who; begun = kept.get<Job[]>(NAME).then((all) => { if (mine !== who || !all) return; base = all; waiting.value = since.reduce((now, x) => x(now), all); }, () => {}); void flush(); }
let who = me.peek()?.account, leaves = me.peek()?.leaves;
me.subscribe((m) => { const stays = !!leaves && !m?.leaves; leaves = m?.leaves; if (m?.account !== who) { who = m?.account; waiting.value = base = []; since = []; unkept = false; typed.clear(); if (m) begin(); } else if (stays) void flush(); }); if (who) begin();
online.subscribe((yes) => { if (yes) void flush(); }); onFlush(() => flush(true));
