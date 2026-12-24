// Two changes to one item: putting them together field by field, and what a person's answer comes to when only they can say.
// It's fetched apart from the rest, as most changes never meet another, and nor are most taken back: that's here too, for queue.ts to call on. All but that is pure.
import { batch } from '@preact/signals';
import type { Item, NewItem } from '@inflite/contract';
import { WHEN, apart, dataOf, drafted, inverse, nothing, patched, rebased, same, sameWhen, type Clash, type Data, type Patch } from './apply.ts';
import { CallFailed, failed, newId } from './call.ts';
import type { Write } from './db.ts';
import { REMOVED, SINCE, UNHEARD, isFolder, nameOf, touches, whole, type Done, type Kit, type Op, type Problem, type QueueDeps } from './queue.ts';
import { mergeHtml } from './words.ts';

/** Words someone wrote: when two devices both changed these, only a person can say which is right. */
const WORDS = new Set(['body', 'notes', 'sealed']);
/** Where a route goes, and all that's measured along it. They only mean anything together, so two devices' are never joined or mixed. */
export const WAY = ['line', 'distance', 'heights', 'climb', 'by', 'made', 'through', 'ground', 'busy', 'turns', 'stops'] as const;
const isWay = (k: string) => (WAY as readonly string[]).includes(k), isRoute = (i: Item) => i.type === 'document' && i.data.kind === 'route';
/** Which of them aren't the same in both. */
export const strayed = (a: Item, b: Item) => WAY.filter((k) => !same(dataOf(a)[k], dataOf(b)[k]));
export interface Merged { patch: Patch; clashes: Clash[]; /** short fields both changed, where this device's was kept */ over: Clash[]; /** it was ticked for a day it has already moved on from, so that's left out: the day it's on now */ moved?: string | null }
const byId = (v: unknown): v is { id: string }[] => Array.isArray(v) && v.every((x) => x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string');
/** Lines with no name of their own, each of which is there or isn't: words, numbers, or who owes what. */
const plain = (v: unknown): v is unknown[] => Array.isArray(v) && v.every((x) => typeof x === 'string' || typeof x === 'number' || (x && typeof x === 'object' && !('id' in x)));
/** Two lists changed apart: what either added is there, what either took away isn't, and what this device didn't touch is theirs. */
export function lists(base: unknown, mine: unknown, theirs: unknown): unknown[] | null {
  const b = base ?? [], m = mine ?? [], t = theirs ?? [];
  if (plain(b) && plain(m) && plain(t)) { const has = (all: unknown[], x: unknown) => all.some((y) => same(x, y)); return [...t.filter((x) => has(m, x) || !has(b, x)), ...m.filter((x) => !has(b, x) && !has(t, x))]; }
  if (!byId(b) || !byId(m) || !byId(t)) return null;
  const was = new Map(b.map((x) => [x.id, x])), ours = new Map(m.map((x) => [x.id, x])), had = new Set(t.map((x) => x.id));
  const kept = t.flatMap((x) => { const w = was.get(x.id), o = ours.get(x.id); return !w ? [x] : !o ? same(w, x) ? [] : [x] : [fields(w, o, x)]; });
  // (one they took away stays away, unless it was changed here since)
  return [...kept, ...m.filter((x) => !had.has(x.id) && (!was.has(x.id) || !same(was.get(x.id), x)))];
}
const fields = (was: object, mine: object, theirs: object) => { const w = was as Data, m = mine as Data, out = { ...theirs } as Data; for (const k of new Set([...Object.keys(w), ...Object.keys(m)])) if (!same(w[k], m[k])) { if (m[k] === undefined) delete out[k]; else out[k] = m[k]; } return out; };

/** `was` is the item this device was looking at, `now` is the item as it is there. What's left to send, and what to ask. */
export function merge(was: Item, p: Patch, now: Item): Merged {
  const out: Patch = {}, data: Data = {}, clashes: Clash[] = [], over: Clash[] = [], w = was as unknown as Data, n = now as unknown as Data;
  const one = (field: string, base: unknown, mine: unknown, theirs: unknown, put: (v: unknown) => void) => {
    if (same(mine, theirs)) return; if (same(base, theirs)) return put(mine);
    // (different lines of one note go together; the same line is for them to settle)
    if (field === 'body') { const both = mergeHtml(String(base ?? ''), String(mine ?? ''), String(theirs ?? '')); if (both !== null) { if (both !== theirs) put(both); return; } }
    if (WORDS.has(field)) { clashes.push({ field, mine, theirs }); return; }
    const both = Array.isArray(mine) || Array.isArray(theirs) ? lists(base, mine, theirs) : null;
    if (both) { if (!same(both, theirs)) put(both); return; }
    over.push({ field, mine, theirs }); put(mine);
  };
  if (p.title !== undefined) one('title', w.title, p.title, n.title, (v) => { out.title = v as string; });
  if (p.space !== undefined) one('space', w.space, p.space, n.space, (v) => { out.space = v as string; });
  if (p.links !== undefined) one('links', w.links, p.links, n.links, (v) => { out.links = v as string[]; });
  if (WHEN.some((k) => p[k] !== undefined)) {
    const mine = patched(was, p);
    if (!sameWhen(mine, now)) {
      if (sameWhen(was, now)) for (const k of WHEN) { if (p[k] !== undefined) (out as Data)[k] = p[k]; }
      else { over.push({ field: 'when', mine: mine.starts ?? mine.allDay, theirs: now.starts ?? now.allDay }); for (const k of WHEN) (out as Data)[k] = (mine as unknown as Data)[k] ?? null; }
    }
  }
  // (sealed there since: these words can't go where the server could read them)
  const sealedSince = now.sealed && !was.sealed;
  // (ticked for a day it has moved on from. The day it was put off to with that tick goes with it, or it would come back)
  const moved = p.data?.done && dataOf(was).repeat && !same(dataOf(was).due, dataOf(now).due) ? dataOf(now).due as string ?? null : undefined;
  // (once it goes another way there, this device's is left out if it's as it was, and is otherwise for them to settle: the whole of each, whatever this change names)
  const theirs = isRoute(was) ? strayed(was, now) : [];
  if (theirs.length) { const mine = patched(was, p), ours = strayed(was, mine); if (ours.length && strayed(mine, now).length) for (const k of new Set([...ours, ...theirs])) clashes.push({ field: k, mine: dataOf(mine)[k] ?? null, theirs: dataOf(now)[k] }); }
  for (const [k, v] of Object.entries(p.data ?? {})) {
    if (theirs.length && isWay(k)) continue;
    if (sealedSince && (k === 'body' || k === 'checks')) { clashes.push({ field: k, mine: v, theirs: undefined }); continue; }
    if (moved !== undefined && (k === 'done' || k === 'due' || k === 'alert')) continue;
    one(k, dataOf(was)[k], v, dataOf(now)[k], (x) => { data[k] = x ?? null; });
  }
  if (Object.keys(data).length) out.data = data;
  return { patch: out, clashes, over, moved };
}

/** `was`, which a later change of ours started from, once `o` has been sent over someone else's: what they hadn't touched is as core has it now, and the rest is as it was, still to be put together with theirs.
 *  `over`: the item as it was sent to change it, `now`: what core made of that. */
export function movedOn(was: Item, o: Pick<Op, 'from' | 'patch'>, over: Item, now: Item): Item {
  const left = patched(o.from!, o.patch!), to = { ...now, version: was.version, updated: was.updated } as Item & Data, d = { ...dataOf(now) }, had = o.from as Item & Data, sent = over as Item & Data, l = left as Item & Data; if (over.sealed !== o.from!.sealed || now.sealed !== was.sealed) return was;
  const keep = (into: Data, from: Data, k: string) => { if (from[k] === undefined) delete into[k]; else into[k] = from[k]; }, when = !sameWhen(o.from!, over), way = isRoute(over) && strayed(o.from!, over).length > 0;
  for (const k of ['title', 'space', 'links', ...WHEN]) if ((WHEN as readonly string[]).includes(k) ? when : !same(had[k], sent[k])) keep(to, l, k);
  for (const k of new Set([...Object.keys(d), ...Object.keys(dataOf(left)), ...Object.keys(dataOf(over)), ...WAY])) if (isWay(k) && way || !same(dataOf(o.from!)[k], dataOf(over)[k])) keep(d, dataOf(left), k);
  return rebased(was, o.patch!, o.from!, { ...to, data: d } as unknown as Item);
}

/* ---- what the person said ---- */
/** The item as this device saw it, but with the clashing words as they are there: so this device's now simply follow them. */
const agreed = (x: Op, theirs: Item): Item => ({ ...x.from!, sealed: theirs.sealed, data: { ...x.from!.data, ...Object.fromEntries(x.clashes!.map((c) => [c.field, (theirs.data as Data)[c.field]])) } } as Item);

/* ---- what's said once two changes have met ---- */
const dayName = (due: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: due.length > 10 ? undefined : 'UTC' }).format(new Date(due));
const FIELD: Record<string, string> = { title: 'title', when: 'time', space: 'space', location: 'place', due: 'date', done: 'tick', amount: 'amount', owed: 'line for who owes what', split: 'list of who shares it', paid: 'payment', leave: 'time to leave', alert: 'reminder', lat: 'spot on the map', lon: 'spot on the map' };
/** `on`: the day it's moved on to. `maybe`: it was this device's own tick, if its answer was lost. */
export const movedSaid = (on: string | null, name: string, maybe: boolean) => { const has = on ? ` moved on to ${dayName(on)}` : ' been changed'; return maybe ? `${name} has${has}.` : `${name} had already${has}, so your tick wasn’t counted.`; };
export const overSaid = (over: Clash[], name: string) => `${name} was changed on another device too. The ${over.map((c) => FIELD[c.field] ?? c.field).join(' and ')} from this one ${over.length > 1 ? 'were' : 'was'} kept.`;

export interface Answered { keep: Op[]; go: Op[]; /** what those that go came to; without it they were let go */ done?: Done; /** the words, for an item of their own */ copy?: NewItem }
/** What an answer does to the queue: what's kept, what goes, and what's copied out of it first. */
export function answered(x: Op, all: Op[], how: Parameters<Problem['answer']>[0]): Answered {
  const of = all.filter((y) => y.id === x.id), rest = of.filter((y) => y.n > x.n), next: Op = { ...x, state: 'waiting', tries: 0, why: undefined, code: undefined, message: undefined, clashes: undefined, theirs: undefined, sent: undefined };
  const copy = (i: Item, space = i.space, title = i.title): NewItem => { const { type, sealed, starts, ends, allDay, allDayUntil, links, data } = i, { folder, ...more } = data as Data; return { type, title, space, sealed, starts, ends, allDay, allDayUntil, links, data: space === i.space ? data : more } as NewItem; };
  if (x.state === 'waiting') return { keep: [], go: [] };      // (it was answered already, here or in another tab)
  if (how === 'own' || (how === 'again' && x.why === 'space')) return { keep: [], go: of, copy: copy(whole(of.find((y) => y.from)!, all)!, 'me') };
  if (x.state === 'refused') return how === 'again' ? { keep: [next], go: [] } : { keep: [], go: [x, ...x.did === 'make' ? rest : []] };
  if (x.why !== 'both') return { keep: [], go: [x, ...rest], copy: how === 'again' ? copy(whole(x, all)!) : undefined };
  const theirs = x.theirs!, fields = x.clashes!.map((c) => c.field), clash = new Set(isRoute(theirs) && fields.some(isWay) ? [...fields, ...WAY] : fields), apart = ({ data, ...more }: Patch): Patch => { const left = Object.entries(data ?? {}).filter(([k]) => !clash.has(k)); return left.length ? { ...more, data: Object.fromEntries(left) } : more; };
  // (a route's is sent whole: a change to its stops alone would put them on the other one's line)
  if (how === 'mine') return { keep: [{ ...next, from: agreed(x, theirs), patch: { ...x.patch, data: { ...Object.fromEntries(x.clashes!.map((c) => [c.field, c.mine])), ...x.patch!.data } } }], go: [] };
  const mine = whole(x, all)!, given = typeof how === 'object', patch = given ? how : apart(x.patch!), gone = nothing(patch);
  // (what was typed after it stands on words that aren't there any more: they're in the answer, or were let go with it)
  return { keep: [...gone ? [] : [{ ...next, patch, ...given ? { from: theirs } : {} }], ...rest.filter((y) => y.did === 'change').map((y) => ({ ...y, from: theirs, patch: apart(y.patch!) }))], go: gone ? [x] : [], done: { id: x.id, item: theirs }, copy: how === 'both' ? copy(mine, mine.space, mine.title && !mine.sealed ? `${mine.title} (from this device)` : mine.title) : undefined };
}
/** The same, as it's written down. `place`: one after everything that's waiting. */
export async function written(x: Op, all: Op[], how: Parameters<Problem['answer']>[0], d: Pick<QueueDeps, 'now' | 'account' | 'held' | 'reseal'>, place: () => string): Promise<{ w: Write[]; go: Op[]; done?: Done }> {
  const { keep, go, done, copy } = answered(x, all, how), w: Write[] = [], put = (o: Op) => { w.push({ in: 'queue', key: o.n, put: o }); };
  // (sealed words are locked again before anything's written down: with the key that's in use now, and for a copy, as the copy's)
  const locked = async (data: Record<string, unknown> | undefined, id: string) => typeof data?.sealed === 'string' && d.reseal ? { ...data, sealed: await d.reseal(data.sealed, x.id, id) } : data;
  if (how === 'mine' || how === 'again') for (const y of [...keep, ...all.filter((y) => y.id === x.id && y.n > x.n && !go.includes(y))]) if (typeof y.patch?.data?.sealed === 'string') put(Object.assign(y, { patch: { ...y.patch, data: await locked(y.patch.data, y.id) } }));
  // (a copy's written down as the old ones go, so that the words are always in one or the other)
  for (const y of go) w.push({ in: 'queue', key: y.n }); keep.forEach(put); if (!copy) return { w, go, done };
  const id = newId(copy.type), at = d.now(), data = await locked(copy.data as Record<string, unknown>, id); d.held(id);
  put({ n: place(), id, did: 'make', at, by: d.account(), from: drafted({ ...copy, id, data } as NewItem & { id: string }, d.account(), new Date(at).toISOString()), merged: 1, tries: 0, state: 'waiting' }); return { w, go, done };
}

/* ---- taking one back ---- */
/** Undoes one of this device's own changes: out of the queue if it's still here, otherwise with core's journal. */
export async function takeBack(q: Kit, n: string, o: Op): Promise<void> {
  const { d, add, edit, over } = q;
  const left = n && !over.has(n) ? (await q.load()).find((x) => x.n === n) : undefined, done = n && !left ? await q.known(n) : undefined, only = { id: o.id, at: d.now() };
  // (another tab may have sent it and not said so yet: how it is now goes by the disk)
  const disk = await d.db.get<Item>('items', o.id); if (o.by !== d.account()) throw new CallFailed('signed_out');
  const c = q.changes.value.get(o.id), held = d.held(o.id).value, ahead = !!disk && disk.version > (held?.version ?? 0), now = c ? c.item && ahead ? { ...c.item, version: disk.version } : c.item : ahead ? disk : held;
  const opposite = async () => { if (!now) { if (o.did === 'make') return; throw new CallFailed('cannot', REMOVED); } await add(o.did === 'make' ? { ...only, did: 'remove', from: now, undoes: n } : { ...only, did: 'change', from: now, patch: inverse(o.from!, o.patch!), undoes: n }).landed; };
  // (made and removed before it ever left: the making goes back where it was, with all that was put in it from any tab)
  if (!n) { if (o.did === 'change') await opposite(); else if (o.took) { const x = o.took; over.delete(x.n); await edit((_, write) => { write(q.put(x)); }); } return; }
  if (done?.error) return;
  // (nobody's said what it came to, so it can't be known what undoing it would take with it: nothing is, and they're told where it can be)
  if (!left && !done) { q.asKept(o.id, disk); throw new CallFailed('cannot', `${nameOf(disk ?? o.from)} couldn’t be put back. ${UNHEARD}`); }
  if (left && !left.sent) {
    if (o.did === 'remove') {
      // (it may have begun to go as this was being worked out: then it's put back once it has gone)
      const kept = await edit((all, write) => { const x = all.find((y) => y.n === n); if (!x || x.sent) return false; write(q.gone(x), ...x.aside ? [q.put(q.asked(x.id, x.aside, all))] : []); return true; }); if (!kept) return takeBack(q, n, o);
      q.finished(n, { id: o.id, item: o.from ?? null }, 1); return;
    }
    return opposite();
  }
  // (several changes went as one, or its entry isn't known: the opposite change, not the whole of it, and only to what this one left. What's been changed since that this one didn't touch is no matter)
  if (o.did !== 'remove' && ((done?.merged ?? left?.merged ?? 1) > 1 || (done && !done.journal))) {
    if (done && now && (done.version !== null && now.version > done.version && !(o.patch && !apart(patched(o.from!, o.patch), now, inverse(o.from!, o.patch)).length) || touches(o.patch, done.mixed))) throw new CallFailed('cannot', SINCE); return opposite();
  }
  await add({ ...only, did: 'undo', of: n, journal: done?.journal, to: o.did === 'make' ? null : o.from, patch: o.did === 'change' ? inverse(o.from!, o.patch!) : undefined }).landed;
}
/** By its journal entry: a change made by a rule, another person or another device. */
export async function undoEntry(q: Kit, journal: string): Promise<Done> {
  const { d, add, edit } = q, still = q.still(); try { const r = await d.call('journal.undo', { params: { id: journal } }), id = r.entry.item ?? ''; if (!still()) throw new CallFailed('signed_out'); if (id) { const was = d.held(id).peek() ?? undefined; await edit(async (all, write) => { if (r.item) r.item = await q.latest(r.item); write({ in: 'items', key: id, put: r.item ?? undefined }, ...r.item ? await q.back(id, all) : []); }); batch(() => { d.held(id).value = r.item; d.settled(new Map([[id, { item: r.item, made: false, was }]])); }); if (isFolder(r.item)) d.pull?.(); void q.flush(); } return { id, item: r.item, ...(r.left?.length ? { left: r.left } : {}) }; }
  catch (e) { const f = failed(e); if (f.code !== 'offline' || !still()) throw f; await add({ id: '', did: 'undo', at: d.now(), journal }).landed; void q.flush(); return { id: '', item: null }; }
}
