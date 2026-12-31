// Which files are kept on this device, and keeping that right. No browser in it: kept-files.ts gives it one.
//
// Some were asked for, one by one or with their folder: they stay until they're taken off. Others were only opened here, and stay
// while there's room, the least lately opened going first. An item names its own bytes (`data.file`), so whether what's here is
// still what it holds is known from the item alone, with no connection; what isn't is never shown as if it were.
import { batch, computed, signal, type ReadonlySignal } from '@preact/signals';
import type { Item } from '@inflite/contract';
import { CallFailed, failed } from '@inflite/client';
import { keyFor, type FilesDb, type Put } from './files-db.ts';

export type Doc = Extract<Item, { type: 'document' }>;
export interface Kept {
  by: string; id: string; title: string; /** used last, ms */ used: number;
  /** the bytes that are here, by the item's own name for them, and how many */ file?: string; size: number;
  /** asked for; or 'no': its folder was, and this was taken off again */ want?: 'yes' | 'no';
  folder?: true; /** when it went from their Library: it may come back */ gone?: number;
}
export type HereNote = { t: 'rows'; by: string; put: Kept[]; gone: string[] } | { t: 'full'; by: string; on: boolean };
export interface HereDeps {
  db: FilesDb; account(): string; /** whether this browser is still theirs */ same(): Promise<boolean>;
  /** every file and folder of theirs, as it is on this device. Null when that can't be known yet */ all(): Promise<Doc[] | null>;
  /** what's been removed here and not sent yet, so may be taken back */ leaving(): ReadonlySet<string>;
  bytes(id: string, signal: AbortSignal): Promise<Blob>; address(id: string): string;
  now(): number; online: ReadonlySignal<boolean>; /** nothing should be fetched that wasn't asked for */ saving(): boolean;
  lock<T>(name: string, go: () => Promise<T>): Promise<T>; tabs: { post(n: HereNote): void; hear(f: (n: HereNote) => void): void };
  say(text: string): void; /** asks the browser not to clear what's here by itself */ persist(): void; /** told before anything's kept and after, so that the next opening knows to look */ marked(): void;
  url(b: Blob): string; unurl(url: string): void; later(go: () => void, ms: number): void;
}
export interface Here { state: 'here' | 'coming' | 'full'; /** asked for by itself */ asked: boolean; /** kept because its folder is */ folder: boolean }

const MB = 1024 ** 2; export const SMALL = 10 * MB, MOST = 200 * MB; const MONTH = 30 * 864e5;
const SHOWN = new Set(['application/pdf', 'text/plain', 'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif', 'image/heic', 'image/bmp', 'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/webm', 'audio/flac', 'video/mp4', 'video/webm', 'video/ogg', 'video/quicktime']);
/** What a file's address says it is: a kind that can do nothing but be shown, or one that's only ever saved. What someone else called
 *  it is never handed on as it was: an address made here is InFlite's own, so a page in it would be too. */
export function safeType(mime: string | undefined): string { const m = (mime ?? '').split(';')[0]!.trim().toLowerCase(); return !SHOWN.has(m) ? 'application/octet-stream' : m === 'text/plain' ? 'text/plain;charset=utf-8' : m; }
const isFull = (e: unknown) => (e as Error | null)?.name === 'QuotaExceededError';

export function filesHere(d: HereDeps) {
  /** null while this device is still looking */
  const rows = signal<ReadonlyMap<string, Kept> | null>(null), full = signal(false), able = signal(true);
  /** What was asked for, as it is now: each file, and the folders it's kept for. */
  const wanted = signal<ReadonlyMap<string, { item: Doc; via: string[] }>>(new Map()), docs = signal<ReadonlyMap<string, Doc>>(new Map());
  const urls = signal<ReadonlyMap<string, { file: string; url: string }>>(new Map()), looking = new Set<string>(), given = new Map<string, string>(), opening = new Set<string>(), bad = new Map<string, number>();
  let life = 0, stop = new AbortController(), soon = false;
  const row = (id: string) => rows.peek()?.get(id), key = (id: string) => keyFor(d.account(), id), isHere = (i: Doc) => !!i.data.file && row(i.id)?.file === i.data.file;

  /* ---- what's written ---- */
  function show(put: Kept[], gone: string[]) {
    const all = new Map(rows.peek() ?? []); for (const r of put) all.set(r.id, r); for (const id of gone) all.delete(id);
    batch(() => { rows.value = all; const u = [...urls.peek()].filter(([id, x]) => all.get(id)?.file !== x.file); if (u.length) { const left = new Map(urls.peek()); for (const [id, x] of u) { left.delete(id); d.later(() => d.unurl(x.url), 60e3); } urls.value = left; } });
  }
  /** `bytes` null: they go. Undefined: they're as they were. */
  async function save(put: [Kept, (Blob | null)?][], gone: string[] = []) {
    const mine = life; if (put.length) d.marked();
    await d.db.write([...put.flatMap(([r, b]): Put[] => [{ in: 'kept', key: key(r.id), put: r }, ...b === undefined ? [] : [{ in: 'bytes', key: key(r.id), put: b ?? undefined } as Put]]), ...gone.flatMap((id): Put[] => [{ in: 'kept', key: key(id) }, { in: 'bytes', key: key(id) }])]);
    if (mine !== life) return; if (put.length) d.marked(); show(put.map(([r]) => r), gone); d.tabs.post({ t: 'rows', by: d.account(), put: put.map(([r]) => r), gone });
  }
  const isFullNow = (on: boolean) => { if (full.peek() !== on) { full.value = on; d.tabs.post({ t: 'full', by: d.account(), on }); } };
  d.tabs.hear((n) => { if (n.by !== d.account() || !rows.peek()) return; if (n.t === 'full') { full.value = n.on; return; } show(n.put, n.gone); if (!soon) { soon = true; d.later(() => { soon = false; void right(); }, 300); } });

  /** Puts a file's bytes here. When there isn't room, what was only opened goes first, then it's refused, and whatever was here stays. */
  async function keepBytes(item: Doc, blob: Blob, why: 'asked' | 'opened'): Promise<void> {
    const mine = life, size = item.data.size; if (size !== undefined && blob.size !== size) throw new CallFailed('offline');
    const b = blob.slice(0, blob.size, safeType(item.data.mime)); for (;;) {
      const was = row(item.id), r: Kept = { ...was, by: d.account(), id: item.id, title: item.title, used: why === 'opened' || !was ? d.now() : was.used, file: item.data.file, size: blob.size, gone: undefined };
      try { await save([[r, b]]); if (why === 'asked') isFullNow(false); return; }
      catch (e) { const old = isFull(e) ? opened().filter((x) => x.id !== item.id)[0] : undefined; if (!old) throw e; await save([], [old.id]); if (mine !== life) throw e; }
    }
  }
  /** What's only here because it was opened, the least lately first. */
  const opened = () => [...rows.peek()?.values() ?? []].filter((r) => r.file && r.want !== 'yes' && !wanted.peek().has(r.id)).sort((a, b) => a.used - b.used);
  async function trim() { const all = opened(); let n = all.reduce((x, r) => x + r.size, 0); const go: string[] = []; for (const r of all) { if (n <= MOST) break; n -= r.size; go.push(r.id); } if (go.length) await save([], go); }

  /* ---- keeping it right ---- */
  /** Compares what's here with what they have: takes away what's gone or was replaced, and says what's still to come. */
  async function compare(): Promise<Doc[]> {
    if (!rows.peek()?.size) { if (wanted.peek().size) wanted.value = new Map(); return []; }
    const mine = life, all = await d.all(); if (!all || mine !== life || !rows.peek()) return []; const by = new Map(all.map((i) => [i.id, i])), leaving = d.leaving(), now = d.now();
    const want = new Map<string, { item: Doc; via: string[] }>(), has = rows.peek()!; for (const i of all) {
      if (i.data.kind !== 'file' || !i.data.file) continue; const via: string[] = [], seen = new Set<string>(); for (let f = i.data.folder; f && !seen.has(f); f = by.get(f)?.data.folder) { seen.add(f); if (has.get(f)?.want === 'yes') via.push(f); }
      const said = has.get(i.id)?.want; if (said === 'yes' || (via.length && said !== 'no')) want.set(i.id, { item: i, via });
    }
    batch(() => { wanted.value = want; docs.value = by; }); const put: [Kept, (Blob | null)?][] = [], gone: string[] = [];
    for (const r of has.values()) {
      const i = by.get(r.id); if (leaving.has(r.id)) continue;
      // (what was asked for is remembered for as long as it could come back from the Bin; its bytes aren't, or its name)
      if (!i) { if (!r.want || (r.gone && now - r.gone > MONTH)) gone.push(r.id); else if (!r.gone || r.file) put.push([{ ...r, file: undefined, size: 0, title: '', gone: r.gone ?? now }, null]); continue; }
      if (r.want === 'no' && !viaAny(i, by, has)) { gone.push(r.id); continue; }
      // (kept until the new one's here, but never shown: a full disk then loses nothing)
      if (r.file && r.file !== i.data.file && !want.has(r.id)) { gone.push(r.id); continue; }
      if (r.gone || r.title !== i.title) put.push([{ ...r, title: i.title, gone: undefined }]);
    }
    if (put.length || gone.length) await save(put, gone); return [...want.values()].map((w) => w.item).filter((i) => !isHere(i));
  }
  const viaAny = (i: Doc, by: ReadonlyMap<string, Doc>, has: ReadonlyMap<string, Kept>) => { const seen = new Set<string>(); for (let f = i.data.folder; f && !seen.has(f); f = by.get(f)?.data.folder) { seen.add(f); if (has.get(f)?.want === 'yes') return true; } return false; };
  const tried = (i: Doc) => (bad.get(`${i.id} ${i.data.file}`) ?? 0) >= 3;
  /** It may have been taken off since it was last compared, here or in another tab. */
  const stillWanted = (id: string) => { const has = rows.peek(), said = has?.get(id)?.want; return said === 'yes' || (said !== 'no' && !!wanted.peek().get(id)?.via.some((f) => has?.get(f)?.want === 'yes')); };
  let going: Promise<void> | null = null, more = false;
  /** Brings what's kept up to date, two files at a time, in one tab at a time. Asked again meanwhile, it looks again. */
  function right(): Promise<void> {
    more = true; if (!rows.peek()) return Promise.resolve();
    return going ??= (async () => {
      const mine = life, { signal } = stop;
      while (more && mine === life) {
        more = false; await compare(); if (mine !== life || ![...wanted.peek().values()].some((w) => !isHere(w.item) && !tried(w.item))) continue; if (!d.online.peek() || full.peek()) continue;
        // (another tab may have been at it: what's here is looked at again once it's this one's turn)
        await d.lock('inflite:files', async () => {
          if (mine !== life || !await d.same()) return; await read(); const left = await compare(), doing = new Set<string>(); let out = false;
          const one = async () => { for (let i: Doc | undefined; !out && mine === life && (i = left.find((x) => !doing.has(x.id) && !tried(x)));) { doing.add(i.id); const now = wanted.peek().get(i.id)?.item; if (!now || isHere(now) || !stillWanted(i.id)) continue; out = !await fetched(now, signal); } };
          await Promise.all([one(), one()]);
        });
      }
    })().catch(() => {}).finally(() => { going = null; if (more && rows.peek()) void right(); });
  }
  /** False: there's no point in going on with the rest now. */
  async function fetched(item: Doc, signal: AbortSignal): Promise<boolean> {
    const mine = life; let blob: Blob; try { blob = await d.bytes(item.id, signal); } catch (e) {
      if (mine !== life) return false; if (failed(e).code === 'offline' && !d.online.peek()) return false; const k = `${item.id} ${item.data.file}`; bad.set(k, (bad.get(k) ?? 0) + (['not_found', 'not_allowed'].includes(failed(e).code) ? 3 : 1)); if (!tried(item)) d.later(() => { if (mine === life) void right(); }, 20e3); return true;
    }
    if (mine !== life) return false; if (!stillWanted(item.id)) return true; try { await keepBytes(item, blob, 'asked'); return true; }
    catch (e) {
      if (mine !== life) return false; if (!isFull(e)) { const k = `${item.id} ${item.data.file}`; bad.set(k, (bad.get(k) ?? 0) + 1); return true; }
      if (!full.peek()) d.say(`There isn’t room on this device to keep “${item.title}”. ${row(item.id)?.file ? 'It’s in your Library, and the last one is still here until there is. ' : ''}Take something off in Settings, Storage.`); isFullNow(true); return false;
    }
  }

  /* ---- asked for ---- */
  async function keep(item: Doc): Promise<void> {
    if (item.data.kind === 'file' && !item.data.file) { d.say(`“${item.title}” is kept somewhere else, so it can’t be kept on this device.`); return; }
    const mine = life; if (!rows.peek()) await begin(); if (mine !== life) return; const was = row(item.id), folder = item.data.kind === 'folder', first = ![...rows.peek()?.values() ?? []].some((r) => r.want === 'yes'); full.value = false; bad.clear();
    try { await save([[{ ...was, by: d.account(), id: item.id, title: item.title, used: d.now(), size: was?.size ?? 0, want: 'yes', gone: undefined, ...folder ? { folder } : {} }]]); } catch (e) { if (mine !== life) return; if (!isFull(e)) able.value = false; d.say(isFull(e) ? 'There isn’t room on this device to keep anything more.' : NO_KEEPING); return; }
    // (asked once, the first time there's something they'd miss)
    if (mine !== life) return; if (first) d.persist(); await compare().catch(() => {}); if (mine !== life) return; const there = hereOf(item.id)?.state === 'here';
    d.say(!there && !d.online.peek() ? `“${item.title}” will be kept on this device once you’re connected` : folder ? `Everything in “${item.title}” is ${there ? 'kept on' : 'on its way to'} this device, and what’s added to it later will be too` : `“${item.title}” is ${there ? 'kept on' : 'on its way to'} this device`); void right();
  }
  async function takeOff(item: { id: string; title: string }): Promise<void> {
    const mine = life, w = wanted.peek().get(item.id), r = row(item.id); if (!r && !w) return; const all = docs.peek(), has = rows.peek() ?? new Map<string, Kept>();
    if (r?.folder) {
      // (what's in it goes too, unless it was asked for by itself or another folder it's in was)
      const only = [...wanted.peek()].flatMap(([id, x]) => x.via.includes(item.id) && x.via.length === 1 && has.get(id)?.want !== 'yes' ? [id] : []); await save([], [item.id, ...only]);
    } else { const doc = all.get(item.id) ?? w?.item, still = doc && viaAny(doc, all, has); if (still) await save([[{ by: d.account(), id: item.id, title: item.title, used: d.now(), size: 0, want: 'no' }, null]]); else await save([], [item.id]); }
    if (mine !== life) return; isFullNow(false); d.say(`“${item.title}” is off this device. It stays in your Library.`); await compare(); void right();
  }
  async function takeAllOff(): Promise<void> { const mine = life; await save([], [...rows.peek()?.keys() ?? []]); if (mine !== life) return; wanted.value = new Map(); isFullNow(false); d.say('They’re off this device. They stay in your Library.'); }
  /** Something of theirs was opened here: it stays for a while, so that it opens again with no connection. */
  async function wasOpened(item: Doc, blob?: Blob): Promise<void> {
    const file = item.data.file, mine = life; if (!file || !rows.peek()) return; const r = row(item.id);
    if (r?.file === file) { if (d.now() - r.used > 60e3) await save([[{ ...r, used: d.now() }]]); return; } if (wanted.peek().has(item.id)) { void right(); return; }
    if ((item.data.size ?? 0) >= SMALL || d.saving() || !able.peek() || opening.has(file) || (!blob && !d.online.peek())) return; opening.add(file);
    try { const b = blob ?? await d.bytes(item.id, stop.signal); if (mine !== life || b.size >= SMALL) return; await keepBytes(item, b, 'opened'); await trim(); } catch { /* it's only a convenience: nobody asked */ } finally { opening.delete(file); }
  }

  /* ---- showing it ---- */
  function look(item: Doc) {
    const file = item.data.file!, k = `${item.id} ${file}`; if (looking.has(k)) return; looking.add(k); const mine = life;
    d.db.get<Blob>('bytes', key(item.id)).catch(() => undefined).then(async (b) => {
      // (the browser may have cleared it to make room)
      if (mine !== life) return; if (!b || row(item.id)?.file !== file) { if (!b) { const r = row(item.id); if (r?.file === file) { if (r.want) await save([[{ ...r, file: undefined, size: 0 }]]); else await save([], [item.id]); void right(); } } return; }
      urls.value = new Map([...urls.peek(), [item.id, { file, url: d.url(b.slice(0, b.size, safeType(item.data.mime))) }]]);
    }).catch(() => {}).finally(() => looking.delete(k));
  }
  /** Where it's shown from, while drawing. Once it's been given InFlite's own address it keeps that while there's a connection: a film isn't started again because it's been kept. `card`: small, among others, which isn't opening it. */
  function src(item: Doc, { card = false } = {}): string | undefined {
    const file = item.data.file, all = rows.value, on = d.online.value, there = urls.value.get(item.id), far = d.address(item.id), r = all?.get(item.id); if (!file) return far;
    // (looked at from here, it's been opened as much as if it had been fetched)
    if (!card && r?.file === file && d.now() - r.used > 36e5) void wasOpened(item).catch(() => {}); if (given.get(item.id) === file && on) return far;
    if (!all) return undefined; if (r?.file === file) { if (there?.file === file) return there.url; look(item); return undefined; }
    if (on && !card) { given.set(item.id, file); const mine = life; d.later(() => { if (mine === life) void wasOpened(item); }, 1500); } return far;
  }
  /** Its bytes from this device, or undefined when they aren't here. */
  async function bytes(item: Doc): Promise<Blob | undefined> { if (!rows.peek()) await begin(); if (!isHere(item)) return undefined; const b = await d.db.get<Blob>('bytes', key(item.id)).catch(() => undefined); if (b) void wasOpened(item).catch(() => {}); return b; }
  function hereOf(id: string): Here | undefined {
    const r = rows.value?.get(id), w = wanted.value.get(id), coming = full.value ? 'full' : 'coming'; if (!rows.value) return undefined;
    if (r?.folder) { const left = [...wanted.value.values()].some((x) => x.via.includes(id) && rows.value!.get(x.item.id)?.file !== x.item.data.file); return { state: left ? coming : 'here', asked: true, folder: false }; }
    const asked = r?.want === 'yes', file = (docs.value.get(id) ?? w?.item)?.data.file, there = !!r?.file && (!file || r.file === file); return there || w || asked ? { state: there ? 'here' : coming, asked, folder: !!w?.via.length && !asked } : undefined;
  }
  /** Every file whose bytes are here and still what it holds. */
  const there = computed<ReadonlySet<string>>(() => new Set([...rows.value?.values() ?? []].flatMap((r) => { const now = docs.value.get(r.id); return r.file && (!now || now.data.file === r.file) ? [r.id] : []; })));
  /** For Storage: how much is here, and what was asked for. */
  function sum(): { files: number; size: number; asked: { id: string; title: string; folder: boolean; files: number; size: number; state: Here['state'] }[] } {
    const all = [...rows.value?.values() ?? []], here = all.filter((r) => r.file); return { files: here.length, size: here.reduce((n, r) => n + r.size, 0),
      asked: all.filter((r) => r.want === 'yes' && !r.gone).map((r) => { const inIt = r.folder ? here.filter((x) => wanted.value.get(x.id)?.via.includes(r.id)) : r.file ? [r] : []; return { id: r.id, title: docs.value.get(r.id)?.title ?? r.title, folder: !!r.folder, files: inIt.length, size: inIt.reduce((n, x) => n + x.size, 0), state: hereOf(r.id)!.state }; }).sort((a, b) => a.title.localeCompare(b.title, 'en-GB')) };
  }

  /* ---- who ---- */
  async function read() { const mine = life, all = await d.db.all<Kept>('kept', d.account()).catch(() => { able.value = false; return []; }); if (mine === life) show(all.map(([, r]) => r), [...rows.peek()?.keys() ?? []].filter((id) => !all.some(([, r]) => r.id === id))); }
  let begun: Promise<void> | null = null;
  /** Somebody's here: reads what's kept of theirs, then puts it right. */
  const begin = (): Promise<void> => begun ??= (async () => { if (!d.account()) { begun = null; return; } const mine = life; await read(); if (mine === life) void right(); })();
  function forget() { life++; stop.abort(); stop = new AbortController(); begun = null; more = false; for (const { url } of urls.peek().values()) d.unurl(url); batch(() => { rows.value = null; wanted.value = new Map(); docs.value = new Map(); urls.value = new Map(); full.value = false; }); given.clear(); looking.clear(); opening.clear(); bad.clear(); }
  return { begin, forget, right, keep, takeOff, takeAllOff, wasOpened, src, bytes, hereOf, there, sum, able: able as ReadonlySignal<boolean>, ready: rows as ReadonlySignal<unknown>, /** tries again what wouldn't come */ again: () => { bad.clear(); return right(); } };
}
export const NO_KEEPING = 'This browser doesn’t keep files. Open InFlite in Safari or Chrome.';
