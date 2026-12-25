// Puts sending (send.ts) to work in the browser: when someone's signed in, one tab at a time, again when there's a connection or after a while, and as the
// last thing before signing out. What the screens show of it is in state.ts.
import { effect } from '@preact/signals';
import { say } from '@inflite/ui';
import { ALONE } from '../alone.ts';
import { home } from '../chat/home.ts';
import { call, items, load, me, online, state } from '../data.ts';
import { upload } from '../parts/upload.ts';
import { attach } from '../parts/post.ts';
import { aside, sweep } from './aside.ts';
import { back, leaving, look } from './letters.ts';
import { found, still, type Left } from './names.ts';
import { countOf, goal, workOf, type Work } from './read.ts';
import { KEY, only, run, settle, standsIn, type Ways } from './send.ts';
import { how, notes, seen, sentThere, type How } from './state.ts';

/** This device's name for itself, to say how it went here. */
async function device(): Promise<string> { let d = await notes.get<string>('device'); if (!d) { d = [...crypto.getRandomValues(new Uint8Array(26))].map((b) => 'abcdefghijklmnopqrstuvwxyz234567'[b & 31]).join(''); await notes.set('device', d); } return d; }
/** Stops what's on its way, which can be a big file waiting for a connection, when whoever it's for goes. */
let gone = new AbortController(), held = false;
export const ways: Ways = {
  look: () => call('left.look'), send: async (things) => (await call('left.send', { body: { things } })).done, seen: async (body) => call('left.seen', { params: { device: await device() }, body: { found: body.found, sent: body.sent, kept: body.kept, waiting: body.waiting } }), find: async (part, ref) => (await call('left.find', { query: { part, ref } })).to,
  make: (x) => items.make(x).kept, file: async (f, o) => (await upload(f, o, () => {}, gone.signal)).id, attach: async (f) => (await attach(f, () => {}, gone.signal)).id, draft: (id, body) => call('mail.draft', { params: { id }, body }),
  // (Chat opens and brings them itself. While everyone's chats are still in the older one, or nobody can say, they're counted as waiting, and kept)
  chat: async () => home.peek() === 'here' && (await load.quietly(() => import('../chat/bring.ts'))).leftHere(),
  // (Fitness asks about it itself, as it's theirs to keep or leave. It's over once they've said, and until then it's counted here)
  async fitness() { const { changes, ride } = await (await load.quietly(() => import('../parts/fit/older.ts'))).leftHere(); return !changes && !ride; },
  // (in pounds there and pence here. What it began with was nobody's choice, and what they've chosen here since stays)
  async goal() {
    const g = goal(how.peek()?.account ?? undefined); if (!g || g.goal === 100 && !g.add && g.reinvest) return true; const now = await call('money.plan', { body: {} });
    if (now.goal === null && !now.adding) await call('money.plan', { body: { goal: Math.round(g.goal * 100), adding: Math.round(g.add * 100), reinvest: g.reinvest } }); return true;
  },
};
/** How messages from the older Mail stand here, and which of them went from there. */
const askLeft = ({ ids, keys }: { ids: string[]; keys: string[] }) => call('mail.left', { query: { ids: ids.join(','), keys: keys.filter((k) => KEY.test(k)).join(',') } });
/** For what sends mail (parts/post.ts): just before a message goes, and once one's been taken back. */
export const sending = async (id: string) => { const who = me.peek()?.account; return who ? leaving(id, who, notes, askLeft) : null; }, unsent = async (id: string) => { const who = me.peek()?.account; if (who) await back(id, who, notes); };
const PAUSE = [1, 5, 30]; let tries = 0, timer: ReturnType<typeof setTimeout> | undefined, going: Promise<void> | null = null, more = false, all = false;
const theirs = (who: string) => only(ways, () => !held && me.peek()?.account === who), locked = <T>(go: () => Promise<T>): Promise<T> => navigator.locks ? navigator.locks.request('left', go) as Promise<T> : go();
/** Goes as far as it can now. */
export function go(): Promise<void> {
  more = true; clearTimeout(timer); return going ??= (async () => {
    while (more) {
      more = false; const left = found.peek(), who = me.peek()?.account; if (!left || !who || me.peek()?.role === 'guest') return; const tell = (h: How) => { if (me.peek()?.account === who) how.value = h; };
      const r = await locked(() => run({ ways: theirs(who), notes, left, who, now: Date.now, tell, all })).catch(() => 'later' as const), h = how.peek(); if (me.peek()?.account !== who) continue;
      if (h?.account) { const ids = await notes.get<string[]>('accounts') ?? []; if (!ids.includes(h.account)) await notes.set('accounts', [...ids, h.account]); seen.value = await notes.get(`looked ${h.account}`) === h.needs.join('\n'); }
      // (a draft that's been sent since, from here or there, needs nobody)
      if (h?.account && await locked(() => look(h.account!, notes, askLeft)).catch(() => false)) more = true; if (me.peek()?.account !== who) continue;
      if (r === 'later') timer = setTimeout(() => { void go(); }, PAUSE[Math.min(tries++, 2)]! * 60e3); else tries = 0;
    }
  })().finally(() => { going = null; });
}
/** Everything there was, one by one, for whoever opens the card. */
export function open(): void { const h = how.peek(); if (all && !h?.waiting) return; all = true; if (!h?.busy) void go(); }
/** They've been to look: Day needn't say it again, unless something else needs them. */
export async function looked(): Promise<void> { const h = how.peek(); if (!h?.account) return; seen.value = true; await notes.set(`looked ${h.account}`, h.needs.join('\n')); }
/** Lets these go, tries them again, or keeps what can't be sent as notes. */
export async function settled(ids: string[], as: 'left' | 'noted' | 'waiting'): Promise<void> { const left = found.peek(), who = me.peek()?.account; if (!left || !who) return; await locked(() => settle(ids, as, { ways: theirs(who), notes, left, who })); all = true; await go(); }
/** One of them whole, to be copied or saved somewhere else. */
export async function whole(id: string): Promise<Work | undefined> { const left = found.peek(), who = me.peek()?.account, account = how.peek()?.account; return left && who && account ? (await workOf(account, who, left)).work.find((w) => w.id === id) : undefined; }
/** Before signing out: a last few seconds to send what's here, unless they've `had` them. Nothing more is begun after that until what this gives is called, as
 *  a note made now would go with the rest of what signing out empties. What's still waiting stays, as it was, in the first generation's own store. */
export async function lastGo(had = false): Promise<() => void> {
  const h = how.peek(); if (!had && (!h || h.waiting)) await Promise.race([go(), new Promise((r) => setTimeout(r, 5000))]); held = true; return () => { held = false; if (how.peek()?.waiting) void go(); };
}

/** The permission someone gave the first generation is this address's, so it's InFlite's too, but what it was told by was made with another key, and nothing
 *  would come. So where they had notifications, here or at the address InFlite 2 had first, they have them here, and it's said once. */
async function told(): Promise<void> {
  // (at Weather's own address what tells them is the older Weather, and it's only that person's, whole, that may move by itself)
  if (ALONE) return (await load.quietly(() => import('./weather.ts'))).moveOver();
  const was = await notes.get<boolean>('notify'); if (was === false) return; const s = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription(); if (!was && !s || !('Notification' in globalThis) || Notification.permission !== 'granted') return;
  if (!(await call('push.key')).key) return; const { notify, notifying } = await load.quietly(() => import('../notices.ts')); const on = await notifying() === 'on'; if (!was && on) { await notes.set('notify', false); return; }
  // (what it was told by goes before there's another, so it's written down in case this stops between them. The shell may have finished it by now: then it's only said)
  await notes.set('notify', true); if (on || await notify() === 'on') { await notes.set('notify', false); say('Notifications are on here'); }
}
/** Nobody's home here until the last release says so, and then it's for good. */
const final = async () => { const r = await fetch('/v2/health').catch(() => null); return !!r?.ok && (await r.json().catch(() => null) as { home?: string } | null)?.home === 'settled'; };
let begun = false;
/** Called once, by find.ts, when there's something. */
export async function begin(left: Left | null): Promise<void> {
  if (begun) return; begun = true; if (location.hash === '#notify=1') { await notes.set('notify', true); history.replaceState(history.state, '', location.pathname + location.search); }
  let who: string | null | undefined; effect(() => {
    const now = state.value === 'opening' ? undefined : state.value === 'in' ? me.value?.account ?? null : null; if (now === who || now === undefined) return; who = now; gone.abort(); gone = new AbortController(); clearTimeout(timer); tries = 0; all = false; seen.value = true; how.value = null; sentThere.value = {}; still.value = 0;
    if (now) { void go(); void told().catch(() => {}); } else if (left) void countOf(left, standsIn(notes)).then((n) => { if (who === null) still.value = n; }, () => {});
  });
  online.subscribe((yes) => { if (yes && how.peek()?.waiting) void go(); }); if (!left) return;
  void aside(); await locked(() => sweep({ left, notes, now: Date.now(), settled: final })).catch(() => {});
}
