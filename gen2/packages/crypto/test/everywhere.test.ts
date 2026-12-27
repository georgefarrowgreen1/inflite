// The same code in the other two places it runs: a Worker (the identity service checks signatures and words) and a browser.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { existsSync } from 'node:fs'; import { createServer } from 'node:http'; import type { AddressInfo } from 'node:net'; import { build } from 'esbuild'; import { Miniflare, convertV4MiniflareOptions } from 'miniflare'; import { chromium } from 'playwright';
import { chat } from './chat-lib.ts'; import { v } from './lib.ts';
const all = { ...v, chat };
const bundle = async (run: string) => (await build({ stdin: { contents: `import * as c from './index.ts';\n${trip}\n${run}`, resolveDir: `${import.meta.dirname}/../src`, loader: 'ts' }, bundle: true, format: 'esm', write: false })).outputFiles[0]!.text;
// Opens what another client made, then goes all the way round with new keys: a join, a second device, a recovery.
const trip = `const un = (s) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (x) => x.charCodeAt(0)), eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
async function go(v, password) {
  const ak = un(v.ak), k = await c.openKeys(ak, v.sealed), no = async (p) => { try { await p; return false; } catch (e) { return e instanceof c.LockError && e.code === 'wrong_key'; } }, out = {};
  out.passkey = eq(await c.openPasskey(v.wraps.passkey, un(v.prf)), ak); out.recovery = eq(await c.openRecovery(v.wraps.recovery, v.recovery.code), ak); out.trusted = eq(await c.openTo(v.wraps.trusted, k.box.privateKey), ak);
  out.note = (await c.openNote(ak, v.note.sealed, v.note.id)).body === v.note.note.body; out.opened = await c.checkOpened(v.keys.sign, v.opened.text, v.opened.sig); out.words = await c.askWords(v.words.key, v.words.nonce, v.words.part) === v.words.say && await c.keptTo(v.words.commit, v.words.key, v.words.nonce); out.badPoint = await c.checkOpened(v.keys.sign.slice(0, -2) + 'AA', 'x', v.opened.sig) === false;
  const mine = c.newAccountKey(), made = await c.newKeys(mine, 1), r = await c.newRecoveryKey(), w = await c.wrapRecovery(mine, 1, r.code), pair = await c.oneTimePair(), back = await c.openRecovery(w, r.code), there = await c.openTo(await c.wrapTo(back, 1, 'device', 'dev_1', pair.key), pair.privateKey), keys = await c.openKeys(there, made.sealed);
  out.round = await c.checkOpened(made.keys.sign, 'rcv_1', await c.proveOpened(keys.sign, 'rcv_1')); out.shut = await no(c.openRecovery({ ...w, epoch: 2 }, r.code)) && await no(c.openPasskey(v.wraps.passkey, mine));
  out.vault = (await c.gen1.openVault({ ...v.gen1.passkey, prf: un(v.prf) })).d === k.chatJwk.d;
  await talk(v, made, no, out);
  if (password) out.password = (await c.gen1.openVault({ ...v.gen1.argon2, password: v.gen1.password })).d === k.chatJwk.d;
  return out;
}
// Chat: opens what the first generation locked and what another program did, then says, reports and keeps something with keys made here, with a file.
async function talk(v, made, no, out) {
  const { people: w, gen1: g, now: n } = v.chat, pair = async (x) => ({ publicKey: await crypto.subtle.importKey('raw', un(w[x].key), { name: 'ECDH', namedCurve: 'P-256' }, true, []), privateKey: await crypto.subtle.importKey('jwk', w[x].jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']) }), tom = await c.mineOf(await pair('tom')), s = n.said[0];
  out.older = (await c.openGen1Said(await c.pairGen1(tom.pair.privateKey, c.gen1.toJwk(w.maya.key)), g.pairs[0].meta, g.pairs[0].sealed)).t === g.pairs[0].says.t; out.said = (await c.openSaid([tom], s.about, w.maya.key, s.body, s.wraps.acc_tom)).what.t === s.what.t && (await c.openShown(s.about, w.maya.key, s.k, s.body)).t === s.what.t;
  const me = await c.mineOf(made.box), at = { kind: 'said', chat: 'cht_1', id: 'msg_1', n: 0 }, f = await c.sealFile('cht_1', 'cfl_1', un(v.ak)), l = await c.sealSaid(me, at, { t: 'Kites', k: f.k }, { me: me.key, tom: tom.key }), got = await c.openSaid([me, tom], at, me.key, l.body, l.wraps.tom);
  out.chat = eq(await c.openFile('cht_1', 'cfl_1', got.what.k, f.data), un(v.ak)) && await no(c.openSaid([tom], { ...at, id: 'msg_2' }, me.key, l.body, l.wraps.tom)) && (await c.openKept([me], 'keys', 1, await c.sealKept(me, 'keys', 1, { t: 'x' }))).t === 'x' && (await c.safety(w.maya.key, tom.key)).join() === n.safety.digits.join();
}`;
const good = (out: unknown, n: number) => { const o = out as Record<string, boolean>; assert.equal(Object.keys(o).length, n); assert.deepEqual(Object.entries(o).filter(([, ok]) => !ok), []); };
test('in a Worker', async () => {
  const mf = new Miniflare({ telemetry: { enabled: false }, ...convertV4MiniflareOptions({ cf: false, modules: true, compatibilityDate: '2026-12-01', script: await bundle('export default { fetch: async (r) => { try { return Response.json(await go(await r.json(), false)); } catch (e) { return new Response(e.stack, { status: 500 }); } } };') }) });
  try { const r = await mf.dispatchFetch('http://x/', { method: 'POST', body: JSON.stringify(all) }), said = await r.text(); assert.equal(r.status, 200, said); good(JSON.parse(said), 13); } finally { await mf.dispose(); }
});
test('in a browser, without stopping the page while a password is worked out', async () => {
  const js = await bundle('window.go = go;'), page = `<!DOCTYPE html><meta charset="utf-8"><script type="module">${js.replaceAll('</script', '<\\/script')}</script>`;
  const server = createServer((_, r) => { r.setHeader('content-type', 'text/html'); r.end(page); }); await new Promise<void>((ok) => { server.listen(0, '127.0.0.1', ok); });
  const local = process.env.CHROMIUM || '/opt/pw-browsers/chromium', browser = await chromium.launch(existsSync(local) ? { executablePath: local } : {});
  try {
    const p = await browser.newPage(); await p.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
    const [out, longest] = await p.evaluate(async (vectors) => {
      let last = performance.now(), most = 0; const t = setInterval(() => { const n = performance.now(); most = Math.max(most, n - last); last = n; }, 10);
      const r = await (window as unknown as { go(v: unknown, p: boolean): Promise<unknown> }).go(vectors, true); clearInterval(t); return [r, most] as const;
    }, all);
    good(out, 14); assert.ok(longest < 1000, `the page stopped for ${Math.round(longest)} ms`);
  } finally { await browser.close(); server.close(); }
});
