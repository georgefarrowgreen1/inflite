import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import { sealSaid } from '@inflite/crypto'; import { newId } from '@inflite/server';
import { DAY, MAYA, NAN, TOM, ago, place, town, type Place } from './chat-whole.ts';
let at: Place; before(async () => { at = await place(); }, { timeout: 120_000 }); after(() => at?.shut());
const ALL = 5000, WORDS = 'the lake was still when we set off and by noon the wind had come round so we took the long way back past the mill and the old bridge'.split(' ');
test('probe', { timeout: 500_000 }, async () => {
  const t = await town(), m = await at.on(t.w, MAYA, {}), id = await t.w.pair(MAYA, TOM), nan = await t.w.pair(MAYA, NAN), tom = await t.on(TOM), n = await t.on(NAN); try {
    await tom.h.say(id, { t: 'The first' }); await tom.gone(); await ago(t.w, id, 400); await tom.h.say(id, { t: 'The newest' }); await tom.gone(); await n.h.say(nan, { t: 'Hello from Nan' }); await n.gone(); await m.at('/people'); await m.locator('#main').getByText('The newest').waitFor();
    const his = t.w.mine(TOM), to = { [MAYA]: m.key(), [TOM]: his.key }; let s0 = performance.now();
    const rows = await Promise.all(Array.from({ length: ALL }, async (_, i) => { const by = TOM, me = his, mid = newId('msg'), words = Array.from({ length: 4 + i % 17 }, (_, j) => WORDS[(i * 7 + j * 5) % WORDS.length]).join(' ') + (i % 11 ? '' : ' café') + (i === 40 ? ' lantern' : ''), b = await sealSaid(me, { kind: 'said', chat: id, id: mid, n: 0 }, { v: 1, t: words }, to); return { id: mid, chat: id, by, at: new Date(Date.now() - 390 * DAY + i * (389 * DAY / ALL)).toISOString(), form: 2, n: 0, key: b.key, body: b.body, wrap: b.wraps[MAYA] }; }));
    console.log('sealed', performance.now() - s0);
    await m.evaluate(async (all) => { const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('inflite2-chat-acc_maya'); r.onsuccess = () => ok(r.result); }), tx = db.transaction('said', 'readwrite'), s = tx.objectStore('said'), one = await new Promise<object>((ok) => { const r = s.getAll(); r.onsuccess = () => ok(r.result[0]); }); console.info(JSON.stringify(Object.keys(one))); for (const x of all) s.put({ ...one, ...x }); await new Promise((ok) => { tx.oncomplete = ok; }); db.close(); }, rows);
    const cdp = await m.context().newCDPSession(m);


    { const rate = 6; await m.at('/people'); await m.locator('#main').getByText('The newest').waitFor(); await m.evaluate(() => whole.chat.search('lantern')); await cdp.send('Emulation.setCPUThrottlingRate', { rate });
      const again = (name: string, last: string) => m.evaluate(async ([name, last]) => { const link = [...document.querySelectorAll<HTMLElement>('#main a')].find((a) => a.closest('.i-people-line')?.textContent?.includes(name!))!, t0 = performance.now(); link.click(); const c = performance.now(); for (;;) { const p = [...document.querySelectorAll('#pane .i-talk-msg')].at(-1); if (p?.textContent?.includes(last!)) break; await new Promise(requestAnimationFrame); } return [Math.round(c - t0), Math.round(performance.now() - t0)]; }, [name, last] as const);
      for (let i = 0; i < 3; i++) { console.log('nan', await again('Nan Hill', 'Hello from Nan'), 'tom', await again('Tom Reyes', 'The newest')); await m.waitForTimeout(300); }
      await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
      const total = new Map<string, number>(), self = new Map<string, number>(); let whole_ = 0;
      for (let i = 0; i < 6; i++) { await again('Nan Hill', 'Hello from Nan'); await m.waitForTimeout(400); await cdp.send('Profiler.start'); console.log(await again('Tom Reyes', 'The newest')); const { profile } = await cdp.send('Profiler.stop'); await m.waitForTimeout(400);
        const by = new Map(profile.nodes.map((n) => [n.id, n])), up = new Map<number, number>(); for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id); const nm = (id: number) => { const f = by.get(id)!.callFrame; return `${f.functionName || '?'}:${f.lineNumber}`; };
        profile.samples!.forEach((x, i) => { const d = profile.timeDeltas![i]! / 6000; whole_ += d; self.set(nm(x), (self.get(nm(x)) ?? 0) + d); const had = new Set<string>(); for (let k: number | undefined = x; k !== undefined; k = up.get(k)) had.add(nm(k)); for (const h of had) total.set(h, (total.get(h) ?? 0) + d); }); }
      const top = (m: Map<string, number>, n: number) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', '); console.log('all', whole_.toFixed(0)); console.log('SELF', top(self, 40)); console.log('TOTAL', top(total, 90));
    }
    assert.fail('only looking');
  } finally { t.end(); await m.done(); }
});
