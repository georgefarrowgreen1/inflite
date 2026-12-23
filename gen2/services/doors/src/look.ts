// What runs in the page at an old address: it looks on this device for anything the older app hadn't sent, and goes straight on when there's
// nothing. It only looks. Only that address can open what's there, so what waits is sent by the older app itself, which the page offers to open.
//
// The three functions are sent to the browser as they're written here (LOOK, at the end), so each may use only what it's given and what a browser has.

/** What's here. `sends`: goes by itself once the older app is open. `back`: tried, and the person has to say. `begun`: half written. `places`: Weather's, for the address. `unsure`: something couldn't be opened. */
export interface Found { sends: { message: number; change: number; file: number }; back: number; withFile: boolean; begun: number; ride: boolean; places: string; unsure: boolean }

/** Looks in the stores the first generation made, by its own names for them. It makes none, writes nothing, and gives up on one that doesn't answer. */
export async function look(idb: IDBFactory | undefined, kept: Storage, now: number, wait = 4000): Promise<Found> {
  const out: Found = { sends: { message: 0, change: 0, file: 0 }, back: 0, withFile: false, begun: 0, ride: false, places: '', unsure: false }, ORGANISE = 'ifl:offline:v1:';
  const read = (key: string): unknown => { try { return JSON.parse(kept.getItem(key) ?? 'null'); } catch { return null; } }, keys = Array.from({ length: kept.length }, (_, i) => kept.key(i) ?? '');
  const said = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  // (a database that isn't there is made by asking for it, unless that's stopped)
  const open = (name: string) => new Promise<IDBDatabase | null>((ok, no) => {
    let none = false; const r = idb!.open(name); r.onupgradeneeded = () => { none = true; r.transaction!.abort(); }; r.onerror = (e) => { e.preventDefault(); if (none) ok(null); else no(r.error); };
    r.onsuccess = () => { const db = r.result; db.onversionchange = () => db.close(); ok(db); };
  });
  const inside = async (name: string, store: string, see: (s: IDBObjectStore) => Promise<void>): Promise<void> => { const db = await open(name); if (!db) return; try { if (db.objectStoreNames.contains(store)) await see(db.transaction(store).objectStore(store)); } finally { db.close(); } };
  // (a phone that has just woken may say no the first time)
  const safely = (name: string, store: string, see: (s: IDBObjectStore) => Promise<void>) => { let timer: ReturnType<typeof setTimeout> | undefined; return Promise.race([inside(name, store, see).catch(() => inside(name, store, see)), new Promise<never>((_, no) => { timer = setTimeout(no, wait); })]).catch(() => { out.unsure = true; }).finally(() => clearTimeout(timer)); };

  const organise = async (s: IDBObjectStore) => {
    // (only what kind each is: the rest is locked, and may be a hundred megabytes)
    const kinds: string[] = []; if (s.indexNames.contains('kind')) await new Promise<void>((ok, no) => { const r = s.index('kind').openKeyCursor(); r.onerror = () => no(r.error); r.onsuccess = () => { const c = r.result; if (c) { kinds.push(String(c.key)); c.continue(); } else ok(); }; }); else kinds.push(...Array<string>(await said(s.count())).fill('organise'));
    const n = { message: 0, change: 0, file: 0 }; let begun = 0; for (const k of kinds) if (k === 'upload') n.file++; else if (/^organise-form-|^capture$/.test(k)) begun++; else if (!/preferences$/.test(k)) n.change++;
    out.sends.file += n.file; out.sends.change += n.change; out.begun += begun;
  };
  const letters = new Set<unknown>(), mail = async (s: IDBObjectStore) => { const rows = await said(s.getAll() as IDBRequest<{ c?: { attachments?: unknown[]; composeId?: unknown } }[]>); for (const x of rows) if (x.c?.composeId) letters.add(x.c.composeId); out.back += rows.length; if (rows.some((x) => x.c?.attachments?.length)) out.withFile = true; };
  const chat = async (s: IDBObjectStore) => {
    let sends = 0, back = 0; for (const k of await said(s.getAllKeys())) if (typeof k === 'string' && k.startsWith('outbox:')) { const rows = await said(s.get(k) as IDBRequest<unknown>); if (Array.isArray(rows)) for (const x of rows as ({ err?: unknown } | null)[]) if (x?.err) back++; else sends++; } out.sends.message += sends; out.back += back;
  };
  const fitness = async (s: IDBObjectStore) => {
    const all = await said(s.getAllKeys()); let n = 0; if (all.includes('me:outbox')) { const box = await said(s.get('me:outbox') as IDBRequest<unknown>); try { const parts = (typeof box === 'string' ? JSON.parse(box) as { parts?: unknown[] } : box as { parts?: unknown[] } | null)?.parts; n = Array.isArray(parts) ? parts.length : 0; } catch { /* one its own app couldn't read either */ } }
    out.sends.change += n; out.ride ||= all.some((k) => Array.isArray(k) && k[0] === 'ride-in-progress');
  };
  if (idb) {
    // (a browser that can list them may know of one whose name wasn't kept)
    const listed = await Promise.race([idb.databases?.().catch(() => []) ?? [], new Promise<[]>((ok) => { setTimeout(() => ok([]), wait / 4); })]), ours = new Set([...keys, ...listed.map((x) => x.name ?? '')].filter((x) => x.startsWith(ORGANISE)));
    await Promise.all([safely('mail-outbox', 'outbox', mail), safely('inflight', 'kv', chat), safely('fitness', 'files', fitness), ...[...ours].map((x) => safely(x, 'work', organise))]);
  }
  // (Mail's one copy when it had nowhere better, unless that's one of those. Its own page lets go of one that's a fortnight old, so that isn't sent back to it)
  for (const k of keys) if (k.startsWith('mail:unsent:')) { const c = read(k) as { at?: unknown; composeId?: unknown } | null; if (typeof c?.at === 'number' && now - c.at < 14 * 864e5 && !letters.has(c.composeId)) out.back++; }
  // (and Mail inside the first InFlite's own page, which kept what had no connection, and what was being written, each under one name, with whose it is around it)
  for (const k of ['mail:outbox:v1', 'mail:unsent:v1']) { const v = (read(k) as { value?: unknown } | null)?.value; out.back += Array.isArray(v) ? v.length : v ? 1 : 0; }

  // Weather's places, kept by someone who never signed in there: nowhere else has them. Not where they are now, nor what stood in for it.
  type Place = { name?: unknown; lat?: unknown; lon?: unknown; gps?: unknown; approx?: unknown; standin?: unknown } | null;
  const all = read('wx:acct') ? null : read('wx:places'), seen = new Set<string>(), places: { name: string; lat: number; lon: number }[] = [];
  if (Array.isArray(all)) for (const p of all as Place[]) if (p && !p.gps && !p.approx && !p.standin && typeof p.name === 'string' && p.name.trim() && typeof p.lat === 'number' && typeof p.lon === 'number' && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180) { const lat = Math.round(p.lat * 100) / 100, lon = Math.round(p.lon * 100) / 100, at = `${lat},${lon}`; if (!seen.has(at)) { seen.add(at); places.push({ name: [...p.name.trim()].slice(0, 100).join(''), lat, lon }); } }
  const packed = (l: typeof places) => btoa(Array.from(new TextEncoder().encode(JSON.stringify(l)), (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const some = places.slice(0, 20); while (some.length && packed(some).length > 4096) some.pop(); if (some.length) out.places = packed(some);
  return out;
}

/** What to say about it, or null when there's nothing to say. */
export function words(f: Found, old: string): { title: string; lines: string[] } | null {
  const some = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`, and = (l: string[]) => l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]!;
  const { message, change, file } = f.sends, sends = message + change + file, going = [message && some(message, 'message'), change && some(change, 'change'), file && some(file, 'file')].filter((x) => typeof x === 'string'), then = 'Then this address will take you to InFlite.';
  if (!sends && !f.back && !f.begun && !f.ride) return f.unsure ? { title: 'This device couldn’t be looked at', lines: [`InFlite looks for anything the older ${old} hadn’t sent before it takes you on, and this time it couldn’t.`, 'If you may have left something there, open it and see. If not, go on.'] } : null;
  const has = [f.ride && 'a ride that isn’t saved', f.back && `${some(f.back, 'message')}${f.withFile && f.back === 1 ? ' with a file' : ''} that didn’t go`, f.begun && `${f.begun === 1 ? 'something' : `${f.begun} things`} half written`].filter((x) => typeof x === 'string'), all = and([...has, ...going]) + (sends ? ' to send' : ''), only = has.length + (sends ? 1 : 0) === 1;
  const what = only && sends ? `The older ${old} still has ${all} from this device.` : `The older ${old} has ${all}.`;
  const how = !only ? 'Open it, stay online, and see to each.' : sends ? `Open it, stay online, and it will send ${sends === 1 ? 'it' : 'them'} by itself.` : f.ride ? 'Open it to finish the ride and save it.' : f.back ? `Open it to send ${f.back === 1 ? 'it' : 'them'} again, or let ${f.back === 1 ? 'it' : 'them'} go.` : 'Open it to finish what’s there.';
  return { title: 'Before you go on', lines: [what, `${how} ${then}`] };
}

/** The page itself. What the server knows is on <body>; what's after the # is only known here, and goes along. */
export async function run(find: typeof look, say: typeof words): Promise<void> {
  const d = document, { to, old, title, host, gone } = d.body.dataset as Record<string, string>, box = d.querySelector('main > div')!; d.documentElement.className = 'js';
  const link = (text: string, href: string, kind = '', tap?: () => void) => { const a = d.createElement('a'); a.textContent = text; a.href = href; a.className = kind; if (tap) a.addEventListener('click', tap); return a; };
  const tell = (what: 'on' | 'waiting') => { try { navigator.sendBeacon('/~/seen', JSON.stringify({ what })); } catch { /* it's only a count */ } };
  const show = (head: string, lines: string[], ways: HTMLElement[]) => {
    const h = d.createElement('h1'), end = d.createElement('nav'); h.tabIndex = -1; h.textContent = head; end.replaceChildren(...ways); box.className = 'said'; box.replaceChildren(h, ...lines.map((x) => { const p = d.createElement('p'); p.textContent = x; return p; }), end); d.title = `${head} · InFlite`; h.focus();
  };
  if (gone) { for (const a of d.querySelectorAll<HTMLAnchorElement>('main a')) a.href = to + location.hash; return; }
  // (where storage is refused altogether, nothing can have been kept)
  let f: Found | null = null; try { f = await find(globalThis.indexedDB, localStorage, Date.now()); } catch { /* nothing, then */ }
  const mine = location.hash.length > 1, on = to + (f?.places && !mine && /\/weather\/$/.test(to!) ? `#places=${f.places}` : location.hash), said = f && say(f, old!);
  if (said) {
    const sure = f!.sends.message + f!.sends.change + f!.sends.file + f!.back + f!.begun > 0 || f!.ride, there = link(`Open the older ${old}`, `/~/older${location.hash}`, sure ? 'go' : ''), here = link(sure ? 'Go to InFlite now' : 'Go to InFlite', on, sure ? '' : 'go');
    tell('waiting'); show(said.title, said.lines, sure ? [there, here] : [here, there]); if (sure) { const p = d.createElement('p'); p.textContent = 'If you go now, it stays on this device until you come back here.'; box.appendChild(p); } return;
  }
  // Opened from an icon of its own, it's told where its new one is: going on by itself would only show InFlite inside the old one, every time.
  const phone = /iPhone|iPad|iPod/.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
  if (matchMedia('(display-mode: standalone), (display-mode: minimal-ui)').matches || (navigator as { standalone?: boolean }).standalone) {
    show(title!, [phone ? `To have it on your Home Screen, open ${host} in Safari, tap Share, then Add to Home Screen.` : /Android/.test(navigator.userAgent) ? `To have it on your Home screen, open ${host} in Chrome, then tap Install in its menu.` : `To have it as an app, open ${host} in your browser and choose Install.`, 'Then remove this icon.'], [link('Open InFlite', on, 'go', () => tell('on'))]); return;
  }
  tell('on'); location.replace(on);
}

/** What a page's own names are for the browser: each function under a name of its own, whatever it's called where this was put together (`__name` is what that adds to say so). */
export const LOOK = `(() => { const __name = (f) => f; return (${run})(${look}, ${words}); })();`;
