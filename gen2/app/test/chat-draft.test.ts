// What's being written in a chat, read while it's being written: what's read is never older than what this page has already had kept.
import { afterEach, test } from 'node:test'; import assert from 'node:assert/strict';
import { mineOf } from '@inflite/crypto';
import { MAYA, TOM } from '../../services/chat/test/fakes.ts'; import { talking } from '../../services/chat/test/talk.ts';
import { keeping } from '../src/chat/kept.ts'; import { media } from '../src/chat/media.ts';
import { page } from './chat-page.ts';

const stops: (() => void)[] = []; afterEach(() => { for (const f of stops.splice(0)) f(); });

test('a draft read as more of it is being kept is the newest there is, not what was there when the reading began', async () => {
  const w = await talking(), me = await mineOf(await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair), c = await w.pair(MAYA, TOM), p = page(w, MAYA), files = media({ db: p.db, call: p.call, online: p.online, now: w.now, draw: async (f) => ({ blob: f, w: 1, h: 1 }) });
  let held: Promise<void> | undefined, on = () => {}, reading = () => {}; const db = { ...p.db, get: (async (...a: Parameters<typeof p.db.get>) => { const wait = held, had = await p.db.get(...a); if (wait) { reading(); await wait; } return had; }) as typeof p.db.get };
  const kept = keeping({ db, call: p.call, lock: p.lock, me: async () => [me], together: (a) => a, look: p.wire.look, files, online: p.online, seen: p.seen, now: w.now, pause: p.time.pause }); stops.push(() => { kept.stop(); files.stop(); p.stop(); });
  await kept.write(c, { t: 'See you' }); const begun = new Promise<void>((ok) => { reading = ok; }); held = new Promise((ok) => { on = ok; }); const read = kept.draft(c); await begun; held = undefined;
  w.pass(400); const more = kept.write(c, { t: 'See you at nine' }); await new Promise((ok) => setTimeout(ok, 50)); on(); assert.equal((await read)?.t, 'See you at nine'); await more; assert.equal((await kept.draft(c))?.t, 'See you at nine');
});
