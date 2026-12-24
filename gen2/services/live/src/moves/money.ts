// Investments. They're here already, through a connector, as the diary's are: what changes is where they live, and who says
// when a price is reached. The steps are the diary's, with two of money's own. Before the switch both sides are added up, by
// the older one's prices, and nothing moves unless they come to the same to the penny. After it, what was written here before
// they went back, if they did, is put back a thing at a time; and only then does the older one stop telling them of any of it.
import { SignedOut, type Actor, type Connector, type Found, type Pull, type Tally } from '@inflite/contract';
import { hashText } from '@inflite/server';
import { apply } from '../apply.ts';
import { going, rowOf } from '../connections.ts';
import { quietOlder, wakeOlder } from '../hush.ts';
import { rowIn, type Hands, type MoveRow, type Mover, type Was, type Went } from '../moving.ts';
import { asking, broke, system } from '../types.ts';
import { CHANGING, canTell, forget, home, isHere, pushed, send, steady, unsent } from './diary.ts';
import { onlyOurs } from './look.ts';

export const MARKETS = 'gen1-markets';
const MIN = 60, HOUR = 3600, ROUNDS = 5, KEY = `move:${MARKETS}`, STAY = 'Your investments stay there for now.', LOUD = 'The older InFlite goes on telling you about prices until notifications are on here.';
/** What was written here that the older one can't be told, as core counts it. */
interface Written { added: number; sales: boolean; changed: number; removed: number; fields: number; gone: number }
/** What money keeps in `was`, beside what the machine does. */
interface Money extends Was { closed?: true; keep?: true; brake?: false; /** what going back set aside */ written?: Written }
const was = (r: Pick<MoveRow, 'was'>) => JSON.parse(r.was) as Money;
/** What the connector's own count has beside the contract's: the prices and rates it was made with, what each is called, and everything there by ref (connectors/gen1-markets.ts). */
type There = Tally & { quotes: Record<string, { price: number; currency: string }>; rates: Record<string, number>; names: Record<string, string>; refs: string[] };
/** How far it's got, kept in the object. `refs`: what each last said its mark was; `sums`: and what it said, but for what it's worth. */
interface Read { at: string | null; whole?: true; refs: Record<string, string | null>; sums: Record<string, [string, string?]>; held: number; gone: string[]; rounds: number; differed?: true; done?: true }
const recalled = (h: Hands): Read | null => { const v = h.recall(KEY); return v ? JSON.parse(v) as Read : null; }, kept = (h: Hands, p: Read) => h.remember(KEY, JSON.stringify(p));

/* ---- reading it ---- */
/** The connector's place, with what it knew of each kept but not that it has given them: so that all of it comes again, and what has no price just now is still known. */
const fromTheStart = (at: string | null) => { if (!at) return null; const { was: had = {} } = JSON.parse(at) as { was?: Record<string, Record<string, unknown>> }; return JSON.stringify({ marks: {}, was: Object.fromEntries(Object.entries(had).map(([ref, { said: _, list: __, ...w }]) => [ref, w])) }); };
const marksOf = (at: string | null) => (at ? JSON.parse(at) as { marks?: Record<string, string> } : {}).marks ?? {};
/** Gives core one answer of the older one's. How much of it was news: a price moving isn't. */
async function take(h: Hands, actor: Actor, c: Connector, w: Money, p: Read, got: Pull): Promise<{ news: number; hurt: number }> {
  const gone = got.gone ?? [], careful = w.brake !== false; let news = 0;
  const r = await apply(h.env, { connector: MARKETS, actor, reads: c.reads, alive: () => h.signal.throwIfAborted(), items: got.items, gone: w.keep ? [] : careful ? gone : [...new Set([...p.gone, ...gone])], careful });
  for (const f of got.items as Extract<Found, { type: 'money' }>[]) {
    const { trades, amount, ...data } = f.data, had = p.sums[f.ref], is: [string, string?] = [await hashText(JSON.stringify([f.title, data.symbol ? null : amount, data])), trades ? await hashText(JSON.stringify(trades)) : had?.[1]];
    if (!had || had[0] !== is[0] || had[1] !== is[1]) news++; p.sums[f.ref] = is; p.refs[f.ref] = f.updated ?? null;
  }
  for (const g of gone) { if (g in p.refs) news++; delete p.refs[g]; delete p.sums[g]; }
  p.at = got.cursor ?? null; p.held = r.held ?? 0; p.gone = careful ? [...new Set([...p.gone, ...gone])] : []; await h.spread(r.touched); return { news, hurt: r.hurt };
}
const stopped = (h: Hands, p: Read, here: number): Went => { p.done = true; kept(h, p); return { state: 'stuck', held: p.held, needs: 'answer', note: isHere(p.held, MARKETS, here), here, again: null }; };
const unread = (h: Hands, n: number): Went => { forget(h, MARKETS); return { state: 'stuck', note: `${n === 1 ? 'One investment' : `${n} investments`} in the older InFlite couldn’t be read. ${STAY}`, again: null }; };
async function read(h: Hands, actor: Actor, r: MoveRow): Promise<Went> {
  const w = was(r), { c, row, api } = await h.open(MARKETS, actor), had = recalled(h), p: Read = had && !had.done ? had : { at: had?.at ?? row?.cursor ?? null, refs: {}, sums: {}, held: 0, gone: had?.gone ?? [], rounds: had?.rounds ?? 0, ...had?.differed ? { differed: true as const } : {} };
  // (told to remove them, it's those that are still missing: some may be back)
  if (had?.done && w.brake === false && p.gone.length) { const has = new Set((await c.tally!({ api }) as There).refs); p.gone = p.gone.filter((ref) => !has.has(ref)); }
  // (first on from where it had got to, which is how what has gone since is known. Then all of it, so that nothing's taken as read)
  const a = await take(h, actor, c, w, p, await c.pull!({ since: p.at, api })); if (a.hurt) return unread(h, a.hurt);
  const marks = marksOf(p.at); if (p.held && !w.keep) return stopped(h, p, Object.keys(marks).length);
  const b = await take(h, actor, c, w, p, await c.pull!({ since: fromTheStart(p.at), api })); if (b.hurt) return unread(h, b.hurt);
  // (what it didn't give is what it can't say just now, or has forgotten since April. It's here, and hasn't gone)
  const place = JSON.parse(p.at ?? '{}') as { marks?: Record<string, string> }; p.at = JSON.stringify({ ...place, marks: { ...marks, ...place.marks } }); for (const ref of Object.keys(marks)) p.refs[ref] ??= null;
  p.whole = true; kept(h, p); return { step: 'again', here: Object.keys(p.refs).length, was: { brake: null }, again: 0 };
}
/** What has changed since, until nothing has. */
async function again(h: Hands, actor: Actor, r: MoveRow): Promise<Went> {
  const p = recalled(h); if (!p?.whole) return { step: 'send', again: 0 }; const waits = await pushed(h, actor, MARKETS); if (waits) return waits;
  const { c, api } = await h.open(MARKETS, actor), { news, hurt } = await take(h, actor, c, was(r), p, await c.pull!({ since: p.at, api })), here = Object.keys(p.refs).length; if (hurt) return unread(h, hurt);
  if (p.held && !was(r).keep) return stopped(h, p, here); kept(h, p); if (!news) return { step: 'count', here, again: 0 };
  if (++p.rounds > ROUNDS) { forget(h, MARKETS); return { ...CHANGING, here }; } kept(h, p); return { here, again: 0 };
}

/* ---- adding it up ---- */
/** What each side says it all comes to. Core refuses, in words, when something's here twice, as only they can say which is right. */
async function tallied(h: Hands, actor: Actor, keep = false): Promise<{ there: There; here: Tally }> {
  const { c, api } = await h.open(MARKETS, actor), there = await c.tally!({ api }) as There, only = keep ? Object.fromEntries(there.refs.map((ref) => [ref, { price: 0, currency: 'GBP' }])) : {};
  // (what they've said to keep, though it has gone from there, isn't counted: then all that is there is named, by ref)
  return { there, here: (await asking(h.env.CORE, actor, 'money.tally', { body: { quotes: { ...there.quotes, ...only }, rates: there.rates } })).body };
}
const pounds = (pence: number) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(pence / 100), number = (n: number | undefined) => n ? n.toLocaleString('en-GB', { maximumFractionDigits: 6 }) : 'none';
/** Where they differ, the first thing that says most: "Rolls-Royce: 120 there, 100 here." */
export function differs(there: Tally & { names?: Record<string, string> }, here: Tally): string[] {
  const out: string[] = [], one = (what: string, a: unknown, b: unknown) => { if (a !== b) out.push(`${what}: ${a} there, ${b} here.`); }, all = [...new Set([...Object.keys(there.units), ...Object.keys(here.units)])], name = (s: string) => there.names?.[s] ?? s;
  for (const s of all) one(name(s), number(there.units[s]), number(here.units[s]));
  // (to a tenth of a penny: they're worked out a little differently)
  for (const s of all) { const a = there.each[s], b = here.each[s]; if (s in there.units && s in here.units && (a === undefined ? b !== undefined : b === undefined || Math.abs(a - b) > .001)) one(`What one of ${name(s)} cost`, a === undefined ? 'not known' : +a.toFixed(4), b === undefined ? 'not known' : +b.toFixed(4)); }
  one('Savings accounts', there.cash.n, here.cash.n); one('Savings', pounds(there.cash.pence), pounds(here.cash.pence)); one('Buys and sales', there.trades, here.trades); one('Investments you have', there.owned, here.owned); one('Ones you follow', there.watching, here.watching); one('Ones you’ve sold', there.sold, here.sold); one('Price alerts', there.alerts, here.alerts);
  const isa = (t: Tally) => t.isa ? pounds(t.isa.pence) : 'nothing'; one('Paid into your ISA', isa(there), isa(here)); if (!out.length) one('All of it together', pounds(there.worth), pounds(here.worth)); return out;
}
async function counted(h: Hands, actor: Actor, r: MoveRow): Promise<Went> {
  const p = recalled(h); if (!p?.whole) return { step: 'send', again: 0 }; const { there: t, here } = await tallied(h, actor, was(r).keep), refs = Object.keys(p.refs), new_ = t.refs.filter((ref) => !(ref in p.refs)), n = new Set([...t.refs, ...refs.filter((ref) => ref.startsWith('isa:'))]).size;
  // (there's nothing to say what it's worth, and nobody has ever known: it isn't here yet, and is in a day whether it has a price or not)
  const priceless = new_.find((ref) => ref.startsWith('holding:') && t.units[ref.slice(8)] && !t.quotes[ref.slice(8)]?.price); if (priceless) { forget(h, MARKETS); return { state: 'waiting', step: 'send', there: n, note: `The older InFlite has no price for ${t.names[priceless.slice(8)]} just now, so it can’t be counted. This tries again in an hour.`, again: HOUR }; }
  const out = differs(t, here); if (!out.length && !new_.length && n === refs.length) return { step: 'switch', there: n, here: n, was: { bare: !n }, again: 0 };
  if (!p.differed) { Object.assign(p, { differed: true, done: true }); kept(h, p); return { step: 'read', again: 0 }; }
  forget(h, MARKETS); return { state: 'stuck', there: n, here: refs.length, note: `${out[0] ?? `The older InFlite has ${n}, and ${refs.length} could be read.`} ${STAY}`, again: null };
}
/** Core compares every record, and moves them all or none. */
async function switched(h: Hands, actor: Actor, r: MoveRow): Promise<Went> {
  const p = recalled(h), w = was(r); if (!p?.whole) return { step: 'send', again: 0 };
  const { body, touched } = await asking(h.env.CORE, actor, 'source.move', { body: { connector: MARKETS, refs: Object.entries(p.refs), hurt: 0, own: [], keep: !!w.keep, closed: false } }); await h.spread(touched);
  if (body.moved) {
    // (from now on it's read from here, each hour)
    await h.env.DB.prepare("UPDATE connections SET cursor = ?3, state = 'on', fails = 0, note = NULL, last = ?4 WHERE account = ?1 AND id = ?2").bind(h.account, MARKETS, p.at, h.d.now()).run();
    h.ring(`sync:${MARKETS}`, h.d.now() + HOUR * 1000); return { state: 'moved', step: 'after', here: body.here, note: null, needs: null, was: { keep: null }, again: 0 };
  }
  if (body.waiting) return { ...unsent(body.waiting), step: 'again' };
  if (p.differed) { forget(h, MARKETS); const n = Math.max(1, body.differ.length); return { state: 'stuck', note: `${n === 1 ? 'One investment' : `${n} investments`} didn’t match on both sides. ${STAY}`, again: null }; }
  // (one that's here and not there went without a word: it's said to have gone, as carefully as any other. Then all of it is read once more)
  p.differed = true; const gone = body.differ.filter((x) => !(x in p.refs)); if (gone.length) { await take(h, actor, (await h.open(MARKETS, actor)).c, w, p, { items: [], gone, cursor: p.at }); if (p.held && !w.keep) return stopped(h, p, Object.keys(p.refs).length); }
  p.done = true; kept(h, p); return { step: 'read', again: 0 };
}

/* ---- once it's here ---- */
/** What was set aside is put back, and whatever only they can say is asked. (Asked of core again, `source.move` does that: services/core/src/money-moves.ts) */
async function after(h: Hands, actor: Actor, r: MoveRow): Promise<Went> {
  // (disconnected, or the account there has gone: what was set aside is theirs as much as ever, and only then is it done)
  forget(h, MARKETS); const { closed } = was(r), { body, touched } = await asking(h.env.CORE, actor, 'source.move', { body: { connector: MARKETS, refs: [], hurt: 0, own: [], keep: false, closed: false } }); await h.spread(touched); if (body.waiting) return { again: 0 };
  // (each is the item, a space, and the question)
  const [first] = body.differ, i = first?.indexOf(' ') ?? 0; return { step: closed ? 'done' : 'hush', ...first ? { needs: 'answer' as const, note: first.slice(i + 1) } : r.held || closed ? {} : { needs: null, note: null }, was: { ask: first ? first.slice(0, i) : null, written: null }, again: closed ? null : 0 };
}
/** Not until something here can tell them instead; and not for someone who hasn't been here yet. A question waiting for them holds none of it up. */
async function hushed(h: Hands, actor: Actor, r: MoveRow): Promise<Went> {
  const w = was(r), asked = w.needs === 'answer'; if (w.run) return { again: null };
  // (nor is somebody new told that it goes on telling them of what they haven't got there)
  if (!actor.gen1gone && !await canTell(h.env, h.account)) return { ...asked || w.asked?.quiet || (actor.gen1made || w.must) && w.bare ? {} : { needs: 'notify', note: LOUD }, again: null };
  return await quietOlder(h.env, h.d, actor, 'money') ? { step: 'done', ...asked ? {} : { needs: null, note: null }, again: null } : { again: 10 * MIN };
}
const buys = (n: number, sales: boolean) => `${n} ${sales ? n === 1 ? 'buy or sale' : 'buys and sales' : n === 1 ? 'buy' : 'buys'}`;
/** What going back would leave, before it's pressed. */
export function leaves(w: Written): string | undefined {
  const say = [w.added && `${buys(w.added, w.sales)} ${w.added === 1 ? 'was' : 'were'} added here. ${w.added === 1 ? 'It won’t be in the older InFlite, and is' : 'They won’t be in the older InFlite, and are'} kept for if you move again.`, w.removed && `${w.removed} you removed will be back there.`, w.gone && `${w.gone === 1 ? 'An investment' : `${w.gone} investments`} you removed will be back there too, with what you’d bought and sold.`, w.changed && `${w.changed} you changed will be as ${w.changed === 1 ? 'it was' : 'they were'} there.`,
    w.fields && `${w.fields === 1 ? 'One other thing' : `${w.fields} other things`} you set here, like a rate or an alert, ${w.fields === 1 ? 'is' : 'are'} kept for then too.`].filter(Boolean); return say.join(' ') || undefined;
}
const keeps = (w: Written) => { const n = w.added + w.changed; return n || w.removed || w.fields ? `${n ? `${buys(n, w.sales)} you wrote here ${n === 1 ? 'is' : 'are'}` : 'What you changed here is'} kept, and ${n === 1 || !n ? 'goes' : 'go'} back if you move again.` : undefined; };
/** What core says would be, or is, set aside. */
const writtenOf = (homes: { part: string; was: Record<string, unknown> }[]) => homes.find((x) => x.part === MARKETS)?.was.written as Written | undefined;

/** What has changed there since the hour's reading, before any of it goes back: whatever was changed here is written over what's there, all of it at once, so the rest of it must be as it is there by now.
 *  What has gone there is left for the next reading, which knows how sure to be of that: its place is kept in the cursor. */
async function lastRead(h: Hands, actor: Actor): Promise<void> {
  const { c, row, api } = await h.open(MARKETS, actor); if (!row || !going(row)) return; const got = await c.pull!({ since: row.cursor, api });
  const r = await apply(h.env, { connector: MARKETS, actor, reads: c.reads, alive: () => h.signal.throwIfAborted(), items: got.items, careful: true, here: true }); await h.spread(r.touched);
  const had = JSON.parse(row.cursor ?? '{}') as Place, now = JSON.parse(got.cursor ?? '{}') as Place, left = (got.gone ?? []).filter((g) => had.marks?.[g] !== undefined), of = <T>(x: Record<string, T> | undefined) => Object.fromEntries(left.flatMap((g) => x?.[g] === undefined ? [] : [[g, x[g]] as const]));
  await at(h, JSON.stringify({ ...now, marks: { ...now.marks, ...of(had.marks) }, was: { ...now.was, ...of(had.was) } }));
}
/** Once it's back there, all of it is read again: something the older one has that stood beside theirs here was never brought. What it had is still known, so what has gone is still seen to. */
async function allAgain(h: Hands): Promise<void> {
  const row = await rowOf(h.env, h.account, MARKETS); if (!row?.cursor) return; const { marks } = JSON.parse(row.cursor) as Place, start = JSON.parse(fromTheStart(row.cursor)!) as Place;
  await at(h, JSON.stringify({ ...start, marks: Object.fromEntries(Object.entries(marks ?? {}).map(([ref, m]) => [ref, m.replace(/^[^.]*/, '-')])) }));
}
interface Place { marks?: Record<string, string>; was?: Record<string, object> }
const at = (h: Hands, cursor: string) => h.env.DB.prepare('UPDATE connections SET cursor = ?3 WHERE account = ?1 AND id = ?2').bind(h.account, MARKETS, cursor).run();

const ON = { state: 'moving', note: null, needs: null } as const;
export const money: Mover = {
  name: 'investments', parts: [{ id: MARKETS, name: 'Investments' }],
  async go(h, actor, r) {
    if (r.state !== 'moved' && r.step !== 'send' && (actor.gen1gone || !await steady(h, MARKETS))) return { step: 'send', again: 0 };
    switch (r.step) {
      case 'read': return { ...ON, ...await read(h, actor, r) }; case 'again': return { ...ON, ...await again(h, actor, r) }; case 'count': return { ...ON, ...await counted(h, actor, r) }; case 'switch': return { ...ON, ...await switched(h, actor, r) };
      case 'after': return after(h, actor, r); case 'hush': return hushed(h, actor, r); case 'done': return { again: null };
      default: {
        const w = await send(h, actor, r, MARKETS);
        // (what won't go there may never: something shared that it still has the buys of. That's for them to put right, and is said now)
        if (w.state === 'waiting' && r.state === 'moving') try { await tallied(h, actor); } catch (e) { if (e instanceof SignedOut || (e as { code?: string }).code === 'cannot') throw e; } return w;
      }
    }
  },
  async bare(h, actor) { const { c, api } = await h.open(MARKETS, actor); const { refs } = await c.tally!({ api }) as There; return !refs.length || await onlyOurs(h, actor, MARKETS, async () => refs); },
  /** The older one tells them of it again before any of it goes back. */
  async back(h, actor, r) {
    if (actor.gen1gone) return { state: 'moving', step: 'send', again: 0 }; forget(h, MARKETS);
    if (r.step !== 'give') {
      await h.halt(MARKETS); const homes = async () => (await asking(h.env.CORE, actor, 'source.homes')).body.homes;
      if ((await homes()).some((x) => x.part === MARKETS)) { if (!was(r).closed) await lastRead(h, actor); const written = writtenOf(await homes()) ?? null; return await wakeOlder(h.env, h.d, actor, 'money') ? { step: 'give', was: { written }, again: 0 } : { again: MIN }; }
    } else { const { body, touched } = await asking(h.env.CORE, actor, 'source.back', { body: { connector: MARKETS, limit: 200 } }); await h.spread(touched); if (body.left) return { again: 0 }; }
    await allAgain(h); h.ring(`sync:${MARKETS}`, h.d.now()); return { state: 'back', step: 'send', note: null, needs: null, was: { ask: null, left: null }, again: null };
  },
  /** Either what to do with those the older one says have gone; or whether their own buys are right ('keep'), or the older one's number. */
  async answer(h, actor, r, gone) {
    const { ask } = was(r); if (r.held) { const { touched } = await asking(h.env.CORE, { ...actor, via: 'connector' }, 'source.missing', { body: { connector: MARKETS, do: gone } }); await h.spread(touched); return { note: null, ...ask ? { step: 'after' } : {} }; }
    // (and then whether there's another)
    if (ask) { const { touched } = await asking(h.env.CORE, { ...actor, via: 'connector' }, 'source.move', { body: { connector: MARKETS, refs: [[ask, gone === 'keep' ? 'here' : 'there']], hurt: 0, own: [], keep: false, closed: false } }); await h.spread(touched); } return { note: null, step: 'after', was: { ask: null } };
  },
  async before(env, account): Promise<Record<string, { note?: string; fine?: true; needs?: 'resume'; leaves?: string }>> {
    const [con, r] = await Promise.all([rowOf(env, account, MARKETS), rowIn(env, account, 'money', MARKETS)]);
    if (r?.state === 'moved') { if (was(r).closed) return {}; const homes = await asking(env.CORE, system(account), 'source.homes').then((x) => x.body.homes, (e) => { broke('move:before', e); return []; }), w = writtenOf(homes), left = w && leaves(w); return left ? { [MARKETS]: { leaves: left } } : {}; }
    if (con?.state === 'off' || con?.state === 'ending') return { [MARKETS]: { note: 'Disconnected, so nothing will be brought.' } }; if (con?.paused) return { [MARKETS]: { note: 'Paused. Carry on with Investments first.', needs: 'resume' } };
    const note = r?.state === 'back' && was(r).written ? keeps(was(r).written!) : undefined; return note ? { [MARKETS]: { note, fine: true } } : {};
  },
};
