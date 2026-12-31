// Fitness's two timers: what's due there, and the recordings behind what services listed. A service is asked for one at a
// time, a few seconds a turn, behind everything that has to be on time.
import { Refused, SignedOut, TryLater, type Actor, type AnswerOf, type Api, type Connector, type Touched } from '@inflite/contract';
import { live, rowsOf } from './connections.ts';
import { bytes } from './runtime.ts';
import { TooBig } from './safe.ts';
import { actorOf, asking, broke, type Deps, type Env, type Tell } from './types.ts';

const MIN = 60e3, HOUR = 60 * MIN;
type Spread = (touched: Touched[], tell: Tell[]) => Promise<void>;
/** The timer `fitness`: the night's plan, a reminder, sums to do again. Says when to ask next, or null when their Fitness isn't here (core refuses then), which is what starts and stops it for everyone. */
export async function fitnessTime(env: Env, d: Deps, account: string, spread: Spread): Promise<number | null> {
  const actor = await actorOf(env, account, 'system'); if (!actor) return null;
  try { const r = await asking(env.CORE, actor, 'fitness.tick'), now = d.now(); await spread(r.touched, r.tell); return Math.min(r.body.next === null ? Infinity : Math.max(Date.parse(r.body.next), now + MIN), now + 360 * MIN); } catch (e) { if (e instanceof Refused && ['cannot', 'not_found'].includes(e.code)) return null; throw e; }
}
/** One connection, in someone's hands: signed in, and `signal` says it's been paused or ended. */
export interface Lent { connector: Connector; actor: Actor; api: Api; signal: AbortSignal }
export interface Rider {
  env: Env; d: Deps; account: string;
  /** Null: it isn't on, a sync has it, or it needs them to sign in again, which they've been told. `TryLater` comes through: ask again then. */
  lend<T>(id: string, work: (o: Lent) => Promise<T>): Promise<T | null>;
  spread: Spread;
}

/* ---- the timer `rides` ---- */
/** At most this many a turn, and none begun after this long. While one's going the timer looks in as often as SOON, so whatever else is due is on time. */
const MOST = 20, LONG = 25e3, SOON = 3000;
/** One to send is given out by core once, and again only if nothing's heard of it in a quarter of an hour. */
const OUT = 16 * MIN;
type Wanted = AnswerOf<'fitness.wanted'>;
/** What's known between turns. None of it matters if it's lost: core keeps what's due, and a service says again what it said. */
interface Memory {
  /** the turn that's going, and when it must be over by: one cut off with the object never says so */ turn: { until: number } | null; /** whose it was, so that one with years to fetch leaves the others theirs */ last: string;
  /** until when a service has asked to be left, or has failed enough. `:fetch` after its name is only for fetching, which mustn't keep back what someone's asked to send */ holds: Map<string, number>; /** what's been dealt with, and until when it isn't again, whatever core says */ dealt: Map<string, number>;
  /** when ones that failed are due again: each minute that has any */ due: Set<number>; /** the read each has made way for */ way: Map<string, number>;
}
const memories = new WeakMap<Env, Map<string, Memory>>();
function memoryOf(env: Env, account: string): Memory {
  let all = memories.get(env); if (!all) memories.set(env, all = new Map()); let m = all.get(account); if (!m) all.set(account, m = { turn: null, last: '', holds: new Map(), dealt: new Map(), due: new Set(), way: new Map() }); return m;
}
const due = (m: Memory, at: number) => { m.due.add(Math.ceil(at / MIN) * MIN); };
/** What core said others should hear of: that one's on its way now, waits again, or can't go. What it was asked for stands, whether or not that could be said. */
const say = (r: Rider, x: { touched: Touched[]; tell: Tell[] }) => r.spread(x.touched, x.tell).catch((e) => broke('tell', e));
/** Ones to send that weren't got to go back to core, which would otherwise keep them for a quarter of an hour, saying they're on their way. */
async function giveBack(r: Rider, m: Memory, actor: Actor, connector: string, left: Wanted['send']): Promise<void> {
  for (const { item } of left) try { await asking(r.env.CORE, actor, 'fitness.passed', { body: { connector, item, did: 'send', ok: false, again: 0 } }).then((x) => say(r, x)); } catch { return due(m, r.d.now() + OUT); }
}
const none = (e: unknown) => e instanceof Refused && ['cannot', 'not_found'].includes(e.code);
/** What core or a service says when it's the one in trouble, not what it was asked for. */
const waits = (e: unknown) => e instanceof Refused && ['source_down', 'busy', 'slow_down'].includes(e.code);
/** Theirs is on its way here or back: until that's done nothing's fetched and nothing sent, or it would be on one side and not the other. */
const onTheWay = async (env: Env, account: string) => !!await env.DB.prepare("SELECT 1 FROM moves WHERE account = ?1 AND area = 'fitness' AND (state IN ('moving', 'returning') OR state = 'waiting' AND step <> 'send') LIMIT 1").bind(account).first();

/** For each connection that can, what core wants fetched and sent. Says when to go on, or null when there's nothing more to do until something asks. */
export async function rides(r: Rider): Promise<number | null> {
  const { env, d, account } = r, now = d.now(), m = memoryOf(env, account); if (m.turn && m.turn.until > now) return now + SOON;
  for (const [k, until] of m.dealt) if (until <= now) m.dealt.delete(k); for (const at of m.due) if (at <= now) m.due.delete(at);
  const able = (await rowsOf(env, account)).flatMap((row) => { const c = live(row) ? d.connectors.find((x) => x.id === row.id && (x.record || x.upload)) : undefined; return c ? [{ c, row }] : []; }).sort((a, b) => Number(a.c.id === m.last) - Number(b.c.id === m.last)); if (!able.length) return null;
  const actor = await actorOf(env, account, 'connector'); if (!actor) return null; if (await onTheWay(env, account)) return now + 5 * MIN;
  let next = Infinity;
  for (const { c, row } of able) {
    const held = m.holds.get(c.id) ?? 0; if (held > now) { next = Math.min(next, held); continue; }
    // (what's new there comes before what's behind it. Once for each read, in case it's not to be)
    if (row.next !== null && row.next <= now && m.way.get(c.id) !== row.next) { m.way.set(c.id, row.next); next = Math.min(next, now + SOON); continue; }
    const resting = m.holds.get(`${c.id}:fetch`) ?? 0; if (resting > now) { next = Math.min(next, resting); if (!c.upload) continue; }
    let w: Wanted; try { const x = await asking(env.CORE, actor, 'fitness.wanted', { body: { connector: c.id, limit: MOST } }); w = x.body; await say(r, x); } catch (e) { if (none(e)) return null; throw e; }
    const send = c.upload ? w.send.filter((x) => !m.dealt.has(x.item)) : [], fetch = c.record && resting <= now ? w.fetch.filter((x) => !m.dealt.has(`${c.id}:${x.ref}`)).sort((a, b) => Date.parse(b.starts) - Date.parse(a.starts)) : []; if (send.length < w.send.length) due(m, now + OUT); if (!send.length && !fetch.length) continue;
    // (left to go on by itself: a slow service must never hold up a reminder)
    const turn = { until: now + 3 * MIN }; m.turn = turn; m.last = c.id; let has = false, began!: () => void; const start = new Promise<void>((f) => { began = f; });
    r.lend(c.id, (o) => { has = true; began(); return go(r, m, o, send, fetch); }).catch((e) => { broke('rides', e, { connector: c.id }); m.holds.set(c.id, d.now() + 5 * MIN); }).finally(() => { if (m.turn === turn) m.turn = null; began(); });
    await start; if (has) return d.now() + SOON; await giveBack(r, m, actor, c.id, send); next = Math.min(next, Math.max(m.holds.get(c.id) ?? 0, now + MIN / 2));
  }
  // (within the hour even so: something they've just asked to send may be waiting behind this)
  next = Math.min(next, ...m.due); return next === Infinity ? null : Math.min(next, now + HOUR);
}

/** A turn with one connection: what they've asked to send first, then what's to fetch, the newest first, one at a time. */
async function go(r: Rider, m: Memory, o: Lent, send: Wanted['send'], fetch: Wanted['fetch']): Promise<void> {
  const { env, d } = r, { connector: c, actor, api, signal } = o, began = d.now(); let touched: Touched[] = [], tell: Tell[] = [], told = began, inARow = 0, leave: Refused | null = null;
  // (one with a number and one without are two things to tell, as in packages/server/src/handle.ts)
  const flush = async () => { const t = [...new Map(touched.map((x) => [`${x.space} ${x.kind} ${x.seq === undefined}`, x])).values()], s = tell; touched = []; tell = []; told = d.now(); if (t.length || s.length) await r.spread(t, s).catch((e) => broke('spread', e)); };
  // (screens hear every few seconds, not twenty times over)
  const heard = async (x: { touched: Touched[]; tell: Tell[] }) => { touched.push(...x.touched); tell.push(...x.tell); if (x.tell.length || d.now() - told > 5000) await flush(); };
  const got = new Set<string>(), hold = (seconds: number, only = '') => m.holds.set(c.id + only, d.now() + seconds * 1000);
  try {
    for (const job of [...send.map((s) => ({ s, f: null, key: s.item, tries: 0, at: { item: s.item, did: 'send' as const } })), ...fetch.map((f) => ({ s: null, f, key: `${c.id}:${f.ref}`, tries: f.tries, at: { ref: f.ref, did: 'fetch' as const } }))].slice(0, MOST)) {
      const from = d.now(); if (signal.aborted || from - began > LONG) return;
      /** where it went wrong, if it does: asking the service, giving it to core (or getting it from there), or saying how it went */
      let who: 'service' | 'core' | 'saying' = 'core';
      const passed = async (how: { ok: boolean; had?: boolean; to?: string; again?: number; say?: string }) => {
        who = 'saying'; got.add(job.key); if (how.ok || how.again !== undefined || job.f) m.dealt.set(job.key, d.now() + (how.again ?? 600) * 1000); if (how.again !== undefined) due(m, d.now() + how.again * 1000);
        let x; try { x = await asking(env.CORE, actor, 'fitness.passed', { body: { connector: c.id, ...job.at, ...how, ...(how.say === undefined ? {} : { say: how.say.slice(0, 300) }) } }); } catch (e) { m.dealt.set(job.key, d.now() + 10 * MIN); due(m, d.now() + (job.s ? OUT : 10 * MIN)); throw e; } await heard(x);
      };
      /** This one's fault, for all anyone can tell: again in an hour, then the next day, and then it's passed over. */
      const failed = (say: string) => { const again = [HOUR, 23 * HOUR][job.tries]; return passed({ ok: false, say, ...(again ? { again: again / 1000 } : {}) }); };
      try {
        if (job.s) {
          const { item: id, title, sport, indoor, notes, kind } = job.s; if (leave) throw leave; const file = new Uint8Array(await (await bytes(env.CORE, actor, 'fitness.out', { params: { id } })).r.arrayBuffer());
          if (signal.aborted) return; who = 'service'; const up = await c.upload!({ bytes: file, kind, id, title, sport, indoor, notes, api }); await passed({ ok: true, to: up.ref, had: !!up.had });
        } else {
          const { ref, starts } = job.f, ask = { ref, starts, api }; who = 'service'; const file = await c.record!(ask); if (signal.aborted) return;
          // (it has none: one written in by hand, or a treadmill's)
          if (!file) await passed({ ok: true }); else { who = 'core'; const x = await bytes(env.CORE, actor, 'fitness.ingest', { query: { connector: c.id, ref, kind: file.kind, ...(file.name ? { name: file.name.slice(0, 255) } : {}) } }, file.bytes); m.dealt.set(job.key, d.now() + 10 * MIN); await heard(x); }
        }
        inARow = 0; continue;
      } catch (e) {
        if (signal.aborted || e instanceof SignedOut || e instanceof Refused && e.code === 'source_signed_out') throw e; const where = who as string;
        try {
          // (core can't be told, or can't take anything just now. Or theirs has gone from here since. One that stops core short, with no word from it, is that one's fault if core can still be told so)
          if (where === 'saying' || where === 'core' && waits(e)) { if (!none(e)) { hold(Math.max(60, e instanceof Refused && e.extra.retry || 120)); if (!waits(e)) broke('rides:core', e, { connector: c.id }); } return; }
          if (where === 'service' && (e instanceof TryLater || waits(e)) && d.now() - from < LONG) { const wait = e instanceof TryLater ? e.seconds : 300; hold(wait, job.f ? ':fetch' : ''); await passed({ ok: false, again: Math.round(wait) + 60 }); return; }
          if (e instanceof TooBig || e instanceof Refused && e.code !== 'broken' && !waits(e)) { if (job.s && e instanceof Refused && e.code === 'not_allowed') leave = e; await passed({ ok: false, say: e instanceof TooBig ? 'Its recording is too big for InFlite to read.' : e.message }); continue; }
          if (!(e instanceof TryLater)) broke('rides:one', e, { connector: c.id }); await failed(where === 'core' ? 'InFlite couldn’t read its recording.' : job.s ? `${c.name} didn’t take it.` : `${c.name} didn’t give its recording.`);
          // (three running is the service, not the recordings)
          if (++inARow >= 3) { hold(1800, job.f ? ':fetch' : ''); return; }
        } catch (x) { if (!none(x)) { hold(120); if (!waits(x)) broke('rides:core', x, { connector: c.id }); } return; }
      }
    }
  } finally { await giveBack(r, m, actor, c.id, send.filter((s) => !got.has(s.item))); await flush(); }
}
