// A thousand things at once: several people's devices saying, changing, taking back and marking things, coming to and leaving a group, with connections that come and go and answers that are
// lost, in any order. When it's all quiet there's one of each, in one order, on every device, and nobody's been told that something was wrong when it wasn't.
// (The same each time, for a SEED. Another finds other orders: SEED=7 node --test …)
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { effect } from '@preact/signals'; import { CallFailed } from '@inflite/client';
import { ADA, MAYA, NAN, TOM, nap, newKey, phone, until, world, type Phone } from './chat-world.ts';

const SEED = Number(process.env.SEED ?? 1), STEPS = Number(process.env.STEPS ?? 1000), FAST = 25;
const chance = (s: number) => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

test(`a thousand changes, sends and arrivals in any order (seed ${SEED})`, async () => {
  const w = await world([MAYA, TOM, ADA, NAN]), r = chance(SEED), one = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)]!, all: Phone[] = []; const began = Date.now(), now = () => began + (Date.now() - began) * FAST, pause = (ms: number) => new Promise((ok) => { setTimeout(ok, ms / FAST); });
  try {
    const pair = await w.pair(MAYA, TOM); await w.pair(MAYA, ADA); await w.pair(MAYA, NAN); await w.pair(TOM, ADA); for (const a of [MAYA, MAYA, TOM, TOM, ADA, NAN]) all.push(await phone(w, a, { now, pause }));
    const [m, m2, t, t2, a, n] = all as [Phone, Phone, Phone, Phone, Phone, Phone], group = await m.h.group('Riders', [TOM, ADA]); for (const d of [m2, t, t2, a]) await d.look();
    // (what anybody's told that isn't so)
    let changed = false; const wrong: string[] = []; for (const [i, d] of all.entries()) effect(() => { const s = d.h.groups.who(group); if (s.state === 'wrong') wrong.push(`${d.account} ${i}: ${s.unknown.join()}`); for (const x of d.h.warned.value) if (!(changed && x === TOM)) wrong.push(`${d.account} ${i}: key of ${x}`); });
    let lossy = 0.04; for (const d of all) { d.way.after = (name) => { if (r() < lossy && /^chat\.(say|edit|back|mark|hide|read|mine|group|add|out)$/.test(name)) throw new CallFailed('offline'); }; d.way.before = async () => { if (lossy && r() < 0.2) await nap(r() * 4); }; }
    const said = new Map<string, { by: string; chat: string }>(), backs = new Set<string>(), busy: Promise<unknown>[] = []; let tag = 0; const calm = (p: Promise<unknown>) => { busy.push(p.catch((e) => { if (!(e instanceof CallFailed)) throw e; })); };
    const tagOf = (words: string) => /^#\d+/.exec(words)?.[0], own = async (d: Phone, chat: string, mine: boolean) => { const some = (await d.db.page(chat, { most: 12 })).filter((s) => !s.note && !s.back && (!mine || s.by === d.account)); if (!some.length) return null; const s = one(some), x = (await d.h.shown.words([s])).get(s.id); return x && 'body' in x ? { s, tag: tagOf(x.body.t!)! } : null; };
    const inIt = (d: Phone) => { const c = d.h.groups.row(group); return !!c && !c.left; };
    for (let i = 0; i < STEPS; i++) {
      if (i === Math.floor(STEPS / 2)) { changed = true; await w.enter(TOM, await newKey()); }
      // (one device of each says that it's still him, and their others have it from that)
      if (i === Math.floor(STEPS / 2) + 60) for (const x of [m, a, n]) { x.online.value = true; await until(() => !x.h.groups.person(TOM) || x.h.groups.changed(TOM), `${x.account} to be told of it`); if (x.h.groups.person(TOM)) await x.h.trust(TOM); }
      const d = one(all), chat = d.account === MAYA || d.account === TOM ? r() < .5 ? pair : group : group, k = r(); if (chat === group && !inIt(d)) { await nap(); continue; }
      if (k < .46) { const x = `#${++tag}`; said.set(x, { by: d.account, chat }); calm(d.h.say(chat, { t: `${x} said` })); }
      else if (k < .58) { const x = await own(d, chat, true); if (x) calm(d.h.send.edit(x.s.id, { t: `${x.tag} changed ${i}` })); }
      else if (k < .63) { const x = await own(d, chat, true); if (x) { backs.add(x.tag); calm(d.h.send.takeBack(x.s.id)); } }
      else if (k < .78) { const x = await own(d, chat, false); if (x) calm(d.h.send.mark(x.s.id, r() < .2 ? null : { r: one(['👍', '🎉', '❤️']) })); }
      else if (k < .84) calm(d.h.send.read(chat, (await d.db.page(chat, { most: 1 }))[0]?.at ?? new Date().toISOString()));
      else if (k < .93) { d.online.value = !d.online.peek(); }
      else if (k < .96) { if (d.online.peek() && d.account === MAYA) calm(r() < .5 ? d.h.add(group, [one([NAN, ADA])]) : d.h.takeOut(group, one([NAN, ADA]))); else if (d.online.peek() && (d === a || d === n) && r() < .4) calm(d.h.leave(group)); }
      else await nap(r() * 15);
      if (i % 25 === 0) await nap(1);
    }
    lossy = 0; for (const d of all) d.online.value = true; await Promise.all(busy);
    for (const d of all) await d.look(); if (n.h.groups.changed(TOM)) await n.h.trust(TOM); /* (she may only have been put with him since) */
    // (something that InFlite wouldn't have waits for them to say what's to be done with it, and whatever they've done to it since waits with it)
    const waiting = async (d: Phone) => { const out = await d.db.all('out'), no = new Set(out.filter((o) => o.trouble?.why === 'no').map((o) => o.id)); return out.filter((o) => !no.has(o.id) && (o.chat === pair || inIt(d))); }; const left = async () => { let k = 0; for (const d of all) k += (await waiting(d)).length; return k; };
    // (for as long as it's getting anywhere: how fast that is depends on what else the machine's doing)
    for (let was = await left(), at = Date.now(); was;) { await nap(50); const is = await left(); if (is !== was) { was = is; at = Date.now(); } else if (Date.now() - at > 20_000) throw new Error(`stuck: ${(await Promise.all(all.map(async (d) => `${d.account} ${JSON.stringify((await waiting(d)).slice(0, 2).map((o) => ({ ...o, box: undefined })))} ${d.h.groups.who(group).state}, warned of ${d.h.warned.value.join()}`))).join('\n')}`); }
    for (let i = 0; i < 3; i++) for (const d of all) { await d.look(); for (const c of [pair, group]) if (d.h.groups.row(c)) while (!await d.h.wire.older(c)); }

    assert.deepEqual(wrong, [], 'nobody was told of anything that wasn’t so');
    /** a chat as somebody has it, all but what's theirs alone */
    const has = async (d: Phone, chat: string) => { const rows = await d.db.page(chat, { most: Infinity }), words = await d.words(chat), marks = (await d.db.marksOn(rows.map((s) => s.id))).map((x) => `${x.msg} ${x.by} ${x.id}`).sort(); return { order: rows.map((s, i) => `${s.id} ${s.at} ${words[i]}`), marks }; };
    const same = async (chat: string, ...some: Phone[]) => { const first = await has(some[0]!, chat); for (const d of some.slice(1)) assert.deepEqual(await has(d, chat), first, `${d.account} has it as ${some[0]!.account} does`); return first; };
    const p = await same(pair, m, m2, t, t2), g = await same(group, m, m2, t, t2), stopped = new Set<string>(); for (const d of all) for (const o of await d.db.all('out')) if (o.do === 'say') { assert.equal(await d.db.said(o.id), undefined, `${d.account}: it got there, and it’s still waiting to`); const x = await d.h.open.waiting(o); if (x && 't' in x) stopped.add(tagOf(x.t!)!); }
    const seen = [...p.order, ...g.order].map((x) => x.split(' ').slice(2).join(' ')), count = new Map<string, number>(); for (const s of seen) { assert.doesNotMatch(s, /^\((locked|stranger|newer|undefined)\)/); const x = tagOf(s); if (x) count.set(x, (count.get(x) ?? 0) + 1); }
    for (const [x, s] of said) { const times = count.get(x) ?? 0; if (backs.has(x)) assert.ok(times <= 1, x); else if (!stopped.has(x)) assert.equal(times, 1, `${x}, by ${s.by} in the ${s.chat === pair ? 'pair' : 'group'}`); else assert.equal(times, 0, `${x} was stopped`); }
    assert.ok(count.size > STEPS / 5, `${count.size} were said`); assert.ok([...stopped].every((x) => [ADA, NAN].includes(said.get(x)!.by)), 'only somebody who’d gone from the group was stopped');
    // (what those who came and went have is what the others have, in the same order, and all of it opens)
    const full = g.order; for (const d of [a, n]) if (d.h.groups.row(group)) { const mine = (await has(d, group)).order; let at = -1; for (const x of mine) { const i = full.indexOf(x); assert.ok(i > at, `${d.account} has ${x} in its place`); at = i; } }
    const lists = await Promise.all([m, m2, t, t2].map((d) => d.h.groups.list(group))); for (const l of lists) assert.deepEqual(l, lists[0]);
  } finally { for (const d of all) d.stop(); await nap(30); }
});
