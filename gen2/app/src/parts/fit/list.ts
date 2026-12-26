// The list that ./bring.ts keeps, without a page: what's in the files somebody chose, which are here already, and what became of each. Its
// deps are what a page gives it, so that it can be tried without one.
import { signal, type ReadonlySignal } from '@preact/signals';
import type { AnswerOf } from '@inflite/contract';
import { failed } from '@inflite/client';
import { sameAs, type Outing, type Workout } from '@inflite/fit';
import type { FileItem } from '../kept-files.ts';
import type { Chosen, Did, FoundIn, Taken } from './read.ts';

/** What became of one that was handed over, as ../rides.ts tells it. */
interface Came { added: string[]; already: string[]; unread: { name: string; say: string }[]; say: string | null }
export interface Row {
  id: string; /** the zip it was in */ inside: string | null; /** its own name */ file: string; size: number; is: 'activity' | 'workout' | 'route' | 'no';
  /** as it'll be called. One file with several in it, a triathlon's, takes each one's own name */ title: string; sport: string | null; all: Did[]; workout: Workout | null;
  /** what there is to say of it, in words: why it couldn't be read, or that it's here already */ say: string | null;
  /** `inflite`: they have it. `waiting`: it's on this device, on its way up. `twice`: it's in this list above */ here: 'inflite' | 'waiting' | 'twice' | null;
  /** to be added. Only an activity can be */ on: boolean;
  /** Null until it's handed over. `going`: it's safe on this device and on its way. `no`: it couldn't be added, and `say` has why */ went: 'going' | 'added' | 'already' | 'no' | null; /** the activities it is now */ items: string[];
}
export interface Doing { /** the name of the file being opened */ reading: string | null; adding: { done: number; of: number } | null; /** files in a zip that have nothing to do with training, which aren't listed */ others: number; /** why handing over stopped before the end */ stopped: string | null }
export type Known = Outing & { id: string }; export type Recorded = Pick<AnswerOf<'fitness.activities'>['activities'][number], 'id' | 'recorded'>;
export interface BringDeps {
  read(files: Chosen[], o: { signal: AbortSignal }): AsyncGenerator<FoundIn, void>; take(from: Chosen, want: { at: number; sum: string }[]): AsyncGenerator<Taken, void>;
  bytesOf(item: FileItem, signal: AbortSignal): Promise<File>; send(f: { name: string; file: ArrayBuffer; title?: string; sport?: string; gear?: string; told(came: Came): void }): Promise<void>;
  /** everything they've done, as this device knows it */ known(): Promise<Known[]>; /** which of those between two moments InFlite has a recording of */ recorded(from: number, to: number, signal: AbortSignal): Promise<Recorded[]>;
  /** the SHA-256 of each file that's waiting on this device */ waiting(account: string): Promise<string[]>;
  me: ReadonlySignal<{ account: string } | null>; /** the page asks before it goes until this settles */ hold(p: Promise<unknown>): unknown; say(text: string): void;
}

const NONE: Doing = { reading: null, adding: null, others: 0, stopped: null }, MOVED = 'This has been moved or changed since it was chosen. Choose it again.';
const HERE = 'You have this already', PLAIN = 'You have this, but without its recording. Adding it puts that right.';
const NAMES: Record<string, string> = { ride: 'Ride', run: 'Run', swim: 'Swim', walk: 'Walk', row: 'Row', strength: 'Strength', other: 'Other' };
const joined = (all: string[]) => { const low = all.map((s, i) => i ? s.toLowerCase() : s); return low.length < 2 ? low.join('') : `${low.slice(0, -1).join(', ')} and ${low.at(-1)!}`; }, cap = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1);
const count = (rows: readonly Row[], want: (r: Row) => boolean) => rows.reduce((n, r) => n + Number(want(r)), 0), said = (all: [n: number, words: string][]) => all.filter(([n]) => n).map(([n, words]) => `${n} ${words}`).join(', ');
/** Before they're added. */
export const listSaid = (rows: readonly Row[]): string => { const n = (is: Row['is']) => count(rows, (r) => r.is === is && !r.here), routes = n('route'), workouts = n('workout'); return said([[count(rows, (r) => r.on && r.went === null), 'to add'], [count(rows, (r) => !!r.here && !r.on), 'already here'], [routes, routes === 1 ? 'route' : 'routes'], [workouts, workouts === 1 ? 'workout' : 'workouts'], [n('no'), 'couldn’t be read']]); };
/** Once they have been. */
export function endSaid(rows: readonly Row[]): string {
  const went = (w: Row['went']) => count(rows, (r) => r.went === w), all = said([[went('added'), 'added'], [went('going'), 'on their way'.replace('their', went('going') === 1 ? 'its' : 'their')], [went('already') + count(rows, (r) => r.went === null && !!r.here), 'already here'], [count(rows, (r) => r.is === 'no'), 'couldn’t be read'], [went('no'), 'couldn’t be added']]);
  return all && `${all}.`;
}

export function bringer(d: BringDeps) {
  interface Own { from: Chosen; at: number; sum: string; name: string; was: { title: string; sport: string | null }; /** they've said themselves whether it's to go */ told?: true }
  const bringing = signal<Row[]>([]), doing = signal<Doing>(NONE), rows = new Map<string, Row>(), own = new Map<string, Own>(); let n = 0, open = 0, life = 0, stop = new AbortController(), reading: Promise<unknown> = Promise.resolve(), left = 0, batch = false, timer: ReturnType<typeof setTimeout> | undefined, shown = 0;
  const show = () => { clearTimeout(timer); timer = undefined; shown = Date.now(); bringing.value = [...rows.values()]; };
  // (a zip of a thousand would otherwise draw a list of a thousand a thousand times)
  const soon = () => { if (Date.now() - shown > 100) show(); else timer ??= setTimeout(show, 100); }, does = (x: Partial<Doing>) => { doing.value = { ...doing.peek(), ...x }; };
  const set = (id: string, x: Partial<Row>, at: () => void = show) => { const r = rows.get(id); if (r) { rows.set(id, { ...r, ...x }); at(); } };
  function wipe() { life++; stop.abort(); stop = new AbortController(); left = 0; batch = false; rows.clear(); own.clear(); doing.value = NONE; show(); }
  const leave = (id: string): void => { if (rows.get(id)?.went === 'going') return; rows.delete(id); own.delete(id); show(); };

  /* ---- what's in them ---- */
  /** `known` and `waiting` are asked for once for each lot, and only when there's something to look for in them. */
  const looks = (account: string) => { let known: Promise<Known[]> | undefined, waiting: Promise<Set<string>> | undefined; return { known: () => known ??= d.known().catch(() => []), waiting: () => waiting ??= d.waiting(account).then((x) => new Set(x), () => new Set<string>()) }; };
  type Looks = ReturnType<typeof looks>;
  const outing = (a: Did): Outing => ({ sport: a.guessed ? 'other' : a.sport, start: a.start, secs: a.secs, from: ['file'] });
  async function listed(f: FoundIn, from: Chosen, look: Looks, mine: number, matched: Map<string, Known[]>) {
    if (f.is === 'no' && f.other) return does({ others: doing.peek().others + 1 });
    const id = `f${++n}`, all = f.is === 'activity' ? f.all : [], bare: Row = { id, inside: f.zip ? from.name : null, file: f.name, size: f.size, is: f.is, title: f.is === 'workout' ? f.workout.name : all.length === 1 ? all[0]!.name : all.length ? joined([...new Set(all.map((a) => NAMES[a.sport] ?? cap(a.sport)))]) : f.name, sport: all.length === 1 ? all[0]!.sport : null, all, workout: f.is === 'workout' ? f.workout : null, say: f.is === 'no' ? f.say : null, here: null, on: f.is === 'activity', went: null, items: [] };
    let here: Partial<Row> = {};
    if (f.is !== 'no') {
      // (one that couldn't be added is chosen again to have another go, so the new one takes its place)
      let twin = [...own].find(([, o]) => o.sum === f.sum)?.[0]; if (twin && rows.get(twin)?.went === 'no') { leave(twin); twin = undefined; }
      if (twin) here = { here: 'twice', on: false, say: 'It’s in this list already' };
      else if (all.length) {
        const waiting = await look.waiting(), known = await look.known(), same = all.map((a) => sameAs(outing(a), known)); if (mine !== life) return;
        // (the same ride from two apps: a FIT and a GPX of it. The first is kept, and nobody's told that two are one when they only might be)
        const beside = [...rows.values()].find((r) => r.is === 'activity' && r.all.length === all.length && r.here !== 'twice' && r.went !== 'no' && all.every((a, i) => sameAs(outing(a), [outing(r.all[i]!)])));
        if (waiting.has(f.sum)) here = { here: 'waiting', on: false, say: 'On its way to InFlite already' }; else if (same.every((x) => x !== null)) { here = { here: 'inflite', on: false, say: HERE, items: same.map((x) => x!.id) }; matched.set(id, same as Known[]); } else if (beside) here = { here: 'twice', on: false, say: `The same as ${beside.file}, above` };
      }
    }
    own.set(id, { from, at: f.at, sum: f.sum, name: f.is === 'activity' && !f.name.toLowerCase().endsWith(`.${f.kind}`) ? `${f.name}.${f.kind}` : f.name, was: { title: bare.title, sport: bare.sport } }); rows.set(id, { ...bare, ...here }); soon();
  }
  async function lot(files: readonly (File | FileItem)[], mine: number, signal: AbortSignal) {
    const account = d.me.peek()?.account; if (!account || mine !== life) return; const look = looks(account), matched = new Map<string, Known[]>();
    try {
      for (const f of files) {
        const name = 'data' in f ? f.title || 'File' : f.name; does({ reading: name }); let from: Chosen;
        try { from = { name, file: 'data' in f ? await d.bytesOf(f, signal) : f }; } catch (e) { if (mine !== life || signal.aborted) return; await listed({ n: 0, at: -1, zip: false, name, size: 0, sum: '', is: 'no', say: failed(e).message }, { name, file: new Blob() }, look, mine, matched); continue; }
        for await (const x of d.read([from], { signal })) { if (mine !== life || signal.aborted) return; await listed(x, from, look, mine, matched); if (mine !== life) return; }
        if (mine !== life || signal.aborted) return;
      }
      if (!matched.size) return; does({ reading: null });
      // (one they have only the figures of is worth adding. It's only known with a connection, and it's no loss without)
      let from = Infinity, to = -Infinity; for (const all of matched.values()) for (const k of all) { from = Math.min(from, k.start); to = Math.max(to, k.start); }
      const bare = new Set((await d.recorded(from, to, signal).catch(() => [])).filter((a) => !a.recorded).map((a) => a.id)); if (mine !== life) return;
      for (const [id, all] of matched) if (all.every((k) => bare.has(k.id)) && !own.get(id)?.told && rows.get(id)?.went === null) set(id, { here: null, on: true, say: PLAIN, items: [] }, soon);
    } finally { if (mine === life) { does({ reading: null }); show(); ended(); } }
  }

  /* ---- handing them over ---- */
  /** Each one that was handed over has been answered, and nothing more is. */
  function ended() {
    if (!batch || left || doing.peek().adding) return; if (open) { batch = false; return; } if (doing.peek().reading) return;
    const all = [...rows.values()], none = doing.peek().stopped && !all.some((r) => r.went), text = none ? '' : endSaid(all); wipe(); if (text) d.say(text);
  }
  function told(id: string, c: Came, mine: number) {
    const r = rows.get(id); if (mine !== life || !r) return; if (r.went === 'going') left--; else if (c.say !== null) return;
    set(id, c.say === null ? { went: c.added.length ? 'added' : 'already', say: c.unread.length ? c.unread.map((x) => x.say).join(' ') : null, items: [...c.added, ...c.already], on: false } : { went: 'no', say: c.say, on: false }); ended();
  }
  async function hand(ids: string[], gear: string | undefined, mine: number) {
    const lots = new Map<Chosen, string[]>(); for (const id of ids) { const { from } = own.get(id)!; lots.set(from, [...lots.get(from) ?? [], id]); }
    let done = 0, sent = 0; const past = () => does({ adding: { done: ++done, of: ids.length } }), no = (id: string, say: string) => { past(); set(id, { went: 'no', say, on: false }); };
    for (const [from, chosen] of lots) {
      // (any of them may have been taken off the list since)
      const its = chosen.filter((id) => own.has(id)), want = new Map(its.map((id) => [own.get(id)!.at, id]));
      try {
        for await (const { at, bytes } of d.take(from, its.map((id) => ({ at: own.get(id)!.at, sum: own.get(id)!.sum })))) {
          if (mine !== life) return; const id = want.get(at)!, r = rows.get(id), o = own.get(id); want.delete(at); if (!r?.on || !o) { past(); continue; } if (!bytes) { no(id, MOVED); continue; }
          left++; set(id, { went: 'going', on: false, say: null, here: null }, soon);
          try { await d.send({ name: o.name, file: bytes, ...(r.title.trim() && r.title !== o.was.title && r.all.length === 1 ? { title: r.title.trim() } : {}), ...(r.sport && r.sport !== o.was.sport ? { sport: r.sport } : {}), ...(gear ? { gear } : {}), told: (c) => told(id, c, mine) }); }
          // (no room, or signed out: the next would be the same, so the rest stay in the list for when there is)
          catch (e) { if (mine !== life) return; left--; const { message } = failed(e); set(id, { went: null, on: true }); does({ stopped: message }); if (!open) d.say(`${message}${sent ? ` ${sent} of ${ids.length} went.` : ''}`); return; }
          if (mine !== life) return; sent++; past();
        }
      } catch (e) { if (mine !== life) return; for (const id of want.values()) no(id, failed(e).message); }
    }
  }

  let who = d.me.peek()?.account; d.me.subscribe((m) => { if (m?.account !== who) { who = m?.account; wipe(); } });
  return {
    bringing: bringing as ReadonlySignal<readonly Row[]>, doing: doing as ReadonlySignal<Doing>,
    /** Adds what's in these to the list. Settles once they've all been read. A lot chosen while another's being read goes after it. */
    bring(files: Iterable<File | FileItem>): Promise<void> { const all = [...files], mine = life, { signal } = stop, next = reading.then(() => lot(all, mine, signal)); reading = next.catch(() => {}); return next; },
    change(id: string, { title, sport, on }: { title?: string; sport?: string; on?: boolean }): void { const r = rows.get(id); if (!r || r.is !== 'activity' || r.went && r.went !== 'no') return; const x: Partial<Row> = { ...(r.all.length > 1 ? {} : { ...(title === undefined ? {} : { title }), ...(sport === undefined ? {} : { sport }) }), ...(on === undefined ? {} : { on }) }; if (on !== undefined) own.get(id)!.told = true; set(id, on && r.went === 'no' ? { ...x, went: null } : x); },
    leave,
    /** Hands over each that's ticked. Settles once they're all on this device, which is before they're all in InFlite: `went` says how each is getting on. */
    async add({ gear }: { gear?: string } = {}): Promise<void> {
      if (doing.peek().adding) return; const ids = [...rows.values()].filter((r) => r.on && r.went === null).map((r) => r.id), mine = life; if (!ids.length) return;
      batch = true; does({ adding: { done: 0, of: ids.length }, stopped: null }); const p = hand(ids, gear, mine).finally(() => { if (mine !== life) return; does({ adding: null }); show(); ended(); }); d.hold(p); await p;
    },
    /** Empties the list, but for what's being added. */
    clear(): void { if (!batch) return wipe(); stop.abort(); stop = new AbortController(); for (const r of [...rows.values()]) if (r.went !== 'going' && !(r.on && doing.peek().adding)) { rows.delete(r.id); own.delete(r.id); } if (!rows.size) wipe(); else show(); },
    /** Someone's looking, until what this gives is called: `useEffect(watch, [])`. Closing it leaves what was being added going, and lets go of the rest. */
    watch(): () => void { open++; let gone = false; return () => { if (gone) return; gone = true; if (--open) return; if (!batch) wipe(); else ended(); }; },
    /** The file itself. Null when it isn't what it was. */
    async fileOf(id: string): Promise<File | null> { const o = own.get(id); if (!o || o.at < 0) return null; for await (const { bytes } of d.take(o.from, [{ at: o.at, sum: o.sum }])) return bytes && new File([bytes], o.name); return null; },
  };
}
