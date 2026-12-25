// Taking a passkey off, and the devices that are signed in with it. It stops being a way in at once, but a device that's in already stays in,
// so whoever takes it off is told which those are, and may sign them out as it goes. Pure: ender.tsx gives it the calls.
import { CallFailed, failed } from '@inflite/client';
import type { Way } from './getting-in.ts';
import { count, listOf } from './words.ts';

export interface Users { /** those that last used it, but for this one */ used: Way[]; /** every other device but this one: they got in another way, or have used another passkey since */ rest: Way[]; /** this one last used it too */ here: boolean }
export function usersOf(all: Way[], passkey: string): Users {
  const devices = all.filter((w) => w.kind === 'device'), others = devices.filter((w) => !w.here);
  return { used: others.filter((w) => w.passkey === passkey), rest: others.filter((w) => w.passkey !== passkey), here: devices.some((w) => w.here && w.passkey === passkey) };
}
/** Which of those go with it. */
export interface Going { used: boolean; rest: boolean }
const goingOf = (u: Users, g: Going) => [...g.used ? u.used : [], ...g.rest ? u.rest : []];
/** What its button does, in few enough words for a small phone with large ones. */
export const actSaid = (act: string, u: Users, g: Going): string => { const n = goingOf(u, g).length; return n ? `Remove and sign out ${n}` : act; };
/** One's called by its name, unless there are several or two go by the same one. */
export const named = (all: Way[]) => all.length > 3 || new Set(all.map((w) => w.name)).size < all.length ? count(all.length, 'device') : listOf(all.map((w) => w.name));

/** Takes it off, and only then signs them out: the other way round, one of them could come straight back in with it. If it can't be taken off, nobody's signed out. Asked
 *  again after some of it couldn't be done, it does the rest. Gives who went. `list` is asked again once it's off, for one that came in with it meanwhile. */
export async function takeOff(passkey: string, g: Going, had: Way[], d: { remove(): Promise<unknown>; end(id: string): Promise<unknown>; list(): Promise<Way[]> }): Promise<Way[]> {
  // (another device may have taken it off a moment ago)
  await d.remove().catch((e: unknown) => { if (failed(e).code !== 'not_found') throw e; }); if (!g.used && !g.rest) return [];
  const out: Way[] = [], left: Way[] = [], all = goingOf(usersOf(await d.list().catch((e: unknown) => { if (failed(e).code === 'signed_out') throw e; return had; }), passkey), g);
  // (and signed it out: then it's asked for as a key would be, which there isn't one of by that name)
  for (const w of all) try { await d.end(w.id).catch((e: unknown) => { if (!['not_found', 'confirm'].includes(failed(e).code)) throw e; }); out.push(w); } catch (e) { if (failed(e).code === 'signed_out') throw e; left.push(w); }
  if (left.length) throw new CallFailed('broken', `The passkey is removed, but ${named(left)} couldn’t be signed out just now. Try again.`); return out;
}
