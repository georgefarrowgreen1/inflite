// The stand-in for InFlite 1.0. Staging has none, so moving across is practised there against this: one small Worker with
// invented people in it, Maya, Tom and Ada. Every service's tests may use it too, as what they're bound to:
//
//   const gen1 = older({ diary }, { key: GEN2_KEY });  env.GEN1 = gen1;      (GEN1MAIL is the same)
//   await gen1.order({ area: 'diary', do: 'fill' });                         then 'late', 'stop' and 'back', as tools/practice.mjs has them
//   actor.gen1 = await gen1.as('maya');                                      signed in there as her
//   gen1.noted()                                                             what it was asked that it shouldn't have been, or can't answer
//
// An area is tools/older/<area>.mjs, and is found by itself. It's plain functions of a request and its own part of a store:
//
//   answers(request, state)   a Response, or null when the address isn't one of its own
//   seed(state)               the invented things, from nothing. May answer with what they are, in words
//   later(state)              what somebody does there afterwards, as a phone that was asleep would. The same
//   holds(state)              optional: what's there now, counted: { 'Maya’s notes': 180 }. Shown beside what there was at first
//   ways                      optional: how it can go wrong of its own, besides WAYS below: { spoil: 'spoils a byte of a file' }
//
// `state` is get, put, delete and list (by how a key begins, in order), all at once and never awaited, and:
//   who(request)   who's asking, by their cookie or key, or null. `who` is 'maya', 'tom' or 'ada', and is what to keep things by:
//                  their `id` changes when someone joins staging as them. Anyone else has nothing, and their id for `who`
//   people()       everyone      now()   the time      wrong(way)   whether to go wrong in this way of its own, this time
//   note(text)     says something to whoever's practising, and to a test
//   sign(one)      signs a browser in as one of them, and gives their cookie: the one browsers there have already, if any do
// A request has the store to itself: what it changes is kept once it's answered, and not at all if it's refused or it breaks.

import * as accounts from './accounts-stand.mjs'; import { there, three, token } from './accounts-stand.mjs';

/** How 1.0 can go wrong whatever's asked of it, in words that follow "it". */
export const WAYS = { 401: 'says nobody’s signed in', 409: 'says it’s been changed somewhere else', 429: 'asks for a minute', 503: 'stops answering', half: 'gives half an answer', lost: 'does as it’s asked, and its answer never arrives' };
/** Areas that are part of another's file. */
export const WITH = { photo: 'files' };
/** Where the practice command leaves what's to be done, and reads what came of it. */
export const TABLE = 'CREATE TABLE IF NOT EXISTS asked (id TEXT PRIMARY KEY, what TEXT NOT NULL, at INTEGER NOT NULL, said TEXT)';

export const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'private, no-store' } });
export const signedOut = () => json({ error: 'Not signed in.', field: 'session' }, 401);
const REFUSES = {
  401: signedOut, 409: () => json({ error: 'That changed somewhere else. Refresh and try again.' }, 409), 429: () => json({ error: 'Too many tries. Try again in a minute.' }, 429),
  503: () => new Response('<h1>Back soon</h1>', { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } }), lost: () => new Response(null, { status: 504 }),
};
/** Something practising should say as it is, rather than a fault. */
class Cannot extends Error {}

/* ---- the store ---- */
// (the most a Durable Object keeps under one key is 2 MB. A bigger file is made afresh, the same each time, when it's asked for)
const MOST = 1_900_000, copy = (v) => v === undefined ? v : structuredClone(v);
/** About how many bytes it takes there: files as they are, two for each letter once one isn't Latin, nine for a part of a number. */
const size = (v) => { let files = 0; const words = JSON.stringify(v, (_, x) => x?.byteLength >= 0 ? (files += x.byteLength, 0) : typeof x === 'string' && /[^\0-\xff]/.test(x) ? x + x : typeof x === 'number' && !Number.isInteger(x) ? 'a double' : x); return files + words.length; };
const byKey = ([a], [b]) => a < b ? -1 : 1;
/** A store in memory, as the Worker's is on disk. */
export function memory() { const all = new Map(); return { get: (k) => copy(all.get(k)), put: (k, v) => { all.set(k, copy(v)); }, delete: (k) => { all.delete(k); }, list: (from) => [...all].filter(([k]) => k.startsWith(from)).sort(byKey).map(([k, v]) => [k, copy(v)]) }; }
/** Changes to a store that aren't made until they're kept. */
function draft(store) {
  const now = new Map();
  return {
    get: (k) => now.has(k) ? copy(now.get(k)) : store.get(k), delete: (k) => { now.set(k, undefined); },
    put(k, v) { if (v === undefined) throw new Error(`Nothing was given to keep as ${k}`); if (size(v) > MOST) throw new Error(`${k} is too big to keep. Make it when it’s asked for`); now.set(k, copy(v)); },
    list(from) { const all = new Map(store.list(from)); for (const [k, v] of now) if (k.startsWith(from)) if (v === undefined) all.delete(k); else all.set(k, copy(v)); return [...all].sort(byKey); },
    keep() { for (const [k, v] of now) if (v === undefined) store.delete(k); else store.put(k, v); now.clear(); },
  };
}

/* ---- the page of notices ---- */
/** It's one page of every app's there, and here several areas each have a part of it: these keys are theirs, and all the rest is Weather's, which has the whole page. */
const NOTICES = '/api/account/today/notify', PARTS = { fitness: ['fitness', 'chat'], money: ['markets', 'mail'] };
/** What they've all said of it, as one. What's changed on it is told to each, and whoever hasn't got that part says nothing. */
function together(all) {
  const page = Object.assign({}, ...all.filter(([name]) => !PARTS[name]).map(([, x]) => x));
  for (const [name, x] of all) for (const k of PARTS[name] ?? []) if (k in x) page[k] = k === 'fitness' ? { ...page[k], ...x[k] } : x[k]; return page;
}

/* ---- who's there ---- */
const BRIDGE = '/api/account/gen2/', OWNERS = ['x-inflite-owner', 'x-inflite-files-owner', 'x-inflite-workspace-owner'];

/** `areas`: { diary: the module }. `key`: what InFlite 2 must hold to ask about accounts, as 1.0 has it. */
export function older(parts, { store = memory(), now = Date.now, key } = {}) {
  // (who's there is a part like any, and always is one: every other's things are somebody's)
  const areas = { accounts, ...parts }; let last = Promise.resolve(); const turn = (f) => { const mine = last.then(f); last = mine.catch(() => {}); return mine; };
  const everyone = (s = store) => s.get('people') ?? three(), out = ({ cookie: _, bearer: __, browser: ___, ...p }) => p;
  const note = (text) => { const all = store.get('noted') ?? {}; if (all[text] || Object.keys(all).length < 40) store.put('noted', { ...all, [text]: (all[text] ?? 0) + 1 }); };
  /** Whether it's to go wrong now, this way. Counted here, so an area asks once each time it could. */
  const wrong = (area, way) => { const t = store.get(`told/${area}`); if (t?.as !== String(way)) return false; store.put(`told/${area}`, { ...t, seen: t.seen + 1 }); return t.seen >= t.after && (t.times === null || t.seen < t.after + t.times); };
  // (a cookie it never gave is nobody's, and is neither kept nor said: a browser may bring its real one to staging)
  const who = (r) => {
    const cookie = /(?:^|;\s*)(?:__Secure-)?account=([\w-]+)/.exec(r.headers.get('cookie') ?? '')?.[1], bearer = /^Bearer ([\w-]+)$/.exec(r.headers.get('authorization') ?? '')?.[1];
    const p = everyone().find((x) => !x.deleting && (cookie ? x.cookie === cookie || x.browser === cookie : bearer && x.bearer === bearer)); return p && OWNERS.every((h) => (r.headers.get(h) ?? p.id) === p.id) ? out(p) : null;
  };
  const state = (area, s) => { const at = `in/${area}/`; return {
    get: (k) => s.get(at + k), put: (k, v) => s.put(at + k, v), delete: (k) => s.delete(at + k), list: (from = '') => s.list(at + from).map(([k, v]) => [k.slice(at.length), v]),
    who, people: () => everyone(s).map(out), now, wrong: (way) => wrong(area, way), note, sign: (one) => browser(s, one),
    ...(area === 'accounts' ? { all: () => everyone(s), keep: (all) => s.put('people', all) } : {}),
  }; };
  /** (InFlite 2's sign-in there and a browser's own are two, as they are in the first InFlite: neither puts the other out) */
  const change = (s, one, r) => { const p = everyone(s).find((x) => x.who === one); if (!p) throw new Error(`Nobody there is called ${one}`); s.put('people', everyone(s).map((x) => x.who === one ? { ...x, ...r } : x)); return p; };
  const sign = (s, one) => { const r = { cookie: token(), bearer: token() }; return { id: change(s, one, r).id, ...r }; }, browser = (s, one) => { const had = everyone(s).find((p) => p.who === one)?.browser, r = { browser: had ?? token() }; if (!had) change(s, one, r); return r.browser; };

  async function answer(request) {
    const { pathname: path, href } = new URL(request.url), { method, headers } = request, body = method === 'GET' || method === 'HEAD' ? undefined : await request.arrayBuffer(), again = () => new Request(href, { method, headers, body });
    if (path.startsWith(BRIDGE)) { if (!key) return json({ error: 'Not found.' }, 404); if (headers.get('x-gen2-key') !== key) { note('It was asked about an account with another GEN2_KEY than its own'); return json({ error: 'Not allowed.' }, 401); } }
    /** What one area says. Null: that address isn't one of its own. */
    const saidBy = async (name, area) => {
      const s = draft(store); let r; try { r = await area.answers(again(), state(name, s)); } catch (e) { note(`${name} broke at ${method} ${path}: ${e.message}`); return json({ error: 'Something went wrong.' }, 500); }
      if (!r) return null; const t = store.get(`told/${name}`), as = t && Object.hasOwn(WAYS, t.as) && wrong(name, t.as) ? t.as : null;
      if (as && as !== 'half' && as !== 'lost') return REFUSES[as](); s.keep(); if (as === 'lost') return REFUSES.lost(); if (!as || !r.body) return r;
      const all = await r.arrayBuffer(), kept = new Headers(r.headers); kept.delete('content-length'); return new Response(all.slice(0, all.byteLength >> 1), { status: r.status, headers: kept });
    };
    const said = []; for (const [name, area] of Object.entries(areas)) { const r = await saidBy(name, area); if (!r) continue; const x = path === NOTICES && r.ok ? await r.clone().json().catch(() => null) : null; if (!x) return r; said.push([name, x, r]); }
    if (said.length) return said.length === 1 ? said[0][2] : json(together(said));
    // (as if it were down, never "not found": nobody should take it for word that something has gone)
    note(`Nothing here answers ${method} ${path.replace(/[\w-]*\d[\w-]{7,}/g, '…').slice(0, 120)}`); return REFUSES[503]();
  }

  /** What the practice command asks: { area, do: 'fill' | 'late' | 'stop' | 'back', as?, after?, times? }. And 'look', which changes nothing and says whose accounts there are, by id (accounts.mjs). */
  async function order({ area: named, do: what, as = '503', after = 3, times = null }) {
    const name = WITH[named] ?? named, area = Object.hasOwn(areas, name) ? areas[name] : null; if (!area) throw new Cannot(`It hasn’t got a part for ${named}.`);
    const s = draft(store), mine = state(name, s), had = store.get(`first/${name}`); let words; if (what !== 'fill' && what !== 'look' && !had) throw new Cannot(`There’s nothing of ${named} in it yet. Fill it first.`);
    // (only looked at: nothing's changed, whether or not it's been filled)
    const people = Object.fromEntries(['maya', 'tom', 'ada'].map((w) => [w, !!everyone().find((p) => p.who === w)?.joined])); if (what === 'look') return { area: named, did: what, words: null, holds: await area.holds?.(mine) ?? null, first: had?.holds ?? null, people, noted: store.get('noted') ?? {}, ids: there(everyone()) };
    if (what === 'fill') { for (const [k] of mine.list()) mine.delete(k); words = await area.seed(mine); s.delete(`told/${name}`); }
    else if (what === 'late') words = await area.later(mine);
    else if (what === 'stop') { const how = { ...area.ways, ...WAYS }; if (!Object.hasOwn(how, as)) throw new Cannot(`It can’t go wrong that way. It can: ${Object.keys(how).join(', ')}.`); s.put(`told/${name}`, { as: String(as), after, times, seen: 0 }); words = how[as]; }
    else if (what === 'back') s.delete(`told/${name}`); else throw new Cannot('It can be filled, changed later, stopped, or put back.');
    const holds = await area.holds?.(mine) ?? null, first = what === 'fill' ? holds : had.holds; if (what === 'fill') s.put(`first/${name}`, { holds }); const noted = store.get('noted') ?? {}; s.delete('noted'); s.keep();
    return { area: named, did: what, words: typeof words === 'string' ? words : null, holds, first, people, noted };
  }
  return {
    fetch: (at, init) => turn(() => answer(new Request(at, init))), order: (o) => turn(() => order(o)), noted: () => store.get('noted') ?? {},
    /** Signed in there as one of them, as `actor.gen1` has it. */
    as: (one) => turn(() => { const s = draft(store), r = sign(s, one); s.keep(); return r; }),
    /** One area's part, to look at in a test or change under it. What's changed is kept at once. */
    state: (area) => state(area, store),
  };
}
