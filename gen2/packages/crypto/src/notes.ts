// Sealed notes: the words, the real title and the ticks, readable only on your devices.
import { accountKey, b64u, check, context, epochOf, join, json, lock, random, readU32, u32, unb64u, unlock, utf8 } from './bytes.ts';
export interface Note { id: string; title: string; body: string; checks?: { id: string; text: string; done: boolean }[] }
const FORMAT = 1, HEAD = 1 + 4 + 16 + 12, MAX = 600000;       // (the contract's limit on `sealed`)
const about = (id: string, epoch: number) => { check(id); return context('inflite2/note/1', id, epochOf(epoch)); };
// Padded to 1 KB, then to whole 4 KBs, so how much was written shows only roughly.
const padded = (n: number) => n <= 1024 ? 1024 : Math.ceil(n / 4096) * 4096;
/** The text for the item's `sealed` field. `note.id` is the item's own id, so make that first. */
export async function lockNote(ak: Uint8Array, epoch: number, note: Note): Promise<string> {
  const { id, title, body, checks } = note, words = utf8(JSON.stringify({ title, body, ...checks && { checks } })), plain = new Uint8Array(padded(4 + words.length));
  check(Math.ceil((HEAD + plain.length + 16) * 4 / 3) <= MAX, 'too_big'); plain.set(u32(words.length)); plain.set(words, 4);
  const salt = random(16), { iv, box } = await lock(accountKey(ak), salt, about(id, epoch), plain); return b64u(join(Uint8Array.of(FORMAT), u32(epoch), salt, iv, box));
}
/** `id` is the item it was read from: a note moved to another item doesn't open. */
export async function openNote(ak: Uint8Array, sealed: string, id: string): Promise<Note> {
  const b = unb64u(sealed, 'wrong_key'); check(b.length === 0 || b[0] === FORMAT, 'unsupported'); check(b.length >= HEAD + 16, 'wrong_key'); const epoch = readU32(b, 1); check(epoch >= 1, 'wrong_key');
  const plain = await unlock(accountKey(ak), b.slice(5, 21), about(id, epoch), b.slice(21, 33), b.slice(33)), n = plain.length >= 4 ? readU32(plain, 0) : Infinity; check(n <= plain.length - 4, 'unsupported');
  const { title, body, checks } = json<Omit<Note, 'id'>>(plain.subarray(4, 4 + n)); check(typeof title === 'string' && typeof body === 'string', 'unsupported');
  return { id, title, body, ...checks && { checks } };
}
