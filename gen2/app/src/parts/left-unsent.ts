// A browser that several people use. When somebody else signs in, what the person before hadn't sent is kept for them, locked to their own account key
// (packages/crypto/docs/keys.md), so that nobody who has the browser meanwhile can read it. It's put back, and sent, once their key's open here again.
// It's given the store it works on, so it can be tested without a browser; ./left-unsent-here.ts joins it to this page.
import { lockUnsent, openUnsent, type Unsent } from '@inflite/crypto';
import type { Db, Write } from '@inflite/client';

/** Where it's kept, under whose it is. (`draft:`, so that it's counted before signing out, and stays when a sign-in runs out: packages/client/src/store.ts) */
export const LOCKED = 'draft:locked';
/** The public half of what opens it, put here while they're in. */
export const LOCK = 'lock';
interface Inside { queue: [string, object][]; keys: [string, unknown][] }
const of = (k: string) => k.split(' ', 1)[0]!, name = (k: string) => k.slice(of(k).length + 1);

/** Locks away whatever's here of anybody but who's in. Someone whose key was never open here has nothing to lock it to: theirs stays as it is, shown to nobody.
 *  Gives whether anything's locked here, anybody's. Do it with nothing else changing the queue. */
export async function lockOthers(db: Db, now: number): Promise<boolean> {
  const [who, me, queue, keys] = await Promise.all([db.get<string>('meta', 'account'), db.get('meta', 'me'), db.all<{ by?: string }>('queue'), db.all('keys')]); if (!who || !me) return true;
  const all = new Map<string, Inside>(), at = (a: string) => { let x = all.get(a); if (!x) all.set(a, x = { queue: [], keys: [] }); return x; };
  for (const [k, o] of queue) if (o.by && o.by !== who) at(o.by).queue.push([k, o]); for (const [k, v] of keys) if (of(k) !== who && ![LOCK, LOCKED].includes(name(k))) at(of(k)).keys.push([name(k), v]);
  for (const [a, x] of all) {
    const box = keys.find(([k]) => k === `${a} ${LOCK}`)?.[1]; if (typeof box !== 'string') continue;
    const row = `${a} ${LOCKED}`, sealed = await lockUnsent(box, a, x, now).catch(() => null); if (!sealed) continue;
    await db.write([...x.queue.map(([key]): Write => ({ in: 'queue', key })), ...x.keys.map(([k]): Write => ({ in: 'keys', key: `${a} ${k}` })), { in: 'keys', key: row, put: [...await db.get<Unsent[]>('keys', row) ?? [], sealed] }], [], who);
  }
  return (await db.all('keys')).some(([k]) => name(k) === LOCKED);
}

/** What was here before, and what they've done under the same name since they came back, which is newer. */
const both = (was: unknown, now: unknown): unknown => now === undefined ? was : Array.isArray(was) && Array.isArray(now) ? [...was, ...now] : now && was && typeof now === 'object' && typeof was === 'object' ? { ...was, ...now } : now;
/** Puts theirs back as it was, now that they're here with their key open. Gives what there was, by name. One that takes a key they don't have here stays locked. */
export async function putBack(db: Db, who: string, box: CryptoKeyPair[]): Promise<string[]> {
  const row = `${who} ${LOCKED}`, all = await db.get<Unsent[]>('keys', row); if (!all || await db.get('meta', 'account') !== who) return [];
  const left: Unsent[] = [], back = new Map<string, unknown>(), w: Write[] = [];
  for (const x of all) try { const was = await openUnsent<Inside>(box, who, x); for (const [key, put] of was.queue) w.push({ in: 'queue', key, put }); for (const [k, v] of was.keys) back.set(k, both(back.get(k), v)); } catch { left.push(x); }
  for (const [k, v] of back) w.push({ in: 'keys', key: `${who} ${k}`, put: both(v, await db.get('keys', `${who} ${k}`)) }); if (left.length === all.length) return [];
  await db.write([...w, { in: 'keys', key: row, put: left.length ? left : undefined }], [], who); return [...back.keys()];
}
