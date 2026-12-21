// Hive 10.1: data sync end to end. Several devices, each with its own keys, History and memories, through the real
// routes and a local D1, the way the screens drive them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { hive } from '../today/src/hive.js';
import { upgradeStorage } from '../today/src/hive-store.js';
import { syncEngine, memoryStore } from '../today/public/hive/roof/local-sync.js';
import * as K from '../today/public/hive/roof/local-sync-keys.js';

const origin = 'https://inflite.ai', admin = { signedIn: true, user: { id: 'owner' }, apps: { mail: true } };
const uuid = () => crypto.randomUUID();

async function world() {
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: 'export default {fetch(){return new Response("fixture")}}', compatibilityDate: '2026-10-01', cf: false, d1Databases: ['HIVE_DB'] }));
  const env = { HIVE_DB: await mf.getD1Database('HIVE_DB') };
  await upgradeStorage(env);
  const account = async (_e, _r, o) => o.path === 'hive/fresh' ? Response.json({ fresh: true, owner: 'owner' }) : Response.json(admin);
  const send = (path, method = 'GET', body, headers = {}) => hive(new Request(origin + '/hive/api/' + path, { method, headers: {
    Cookie: 'account=abcdefghijklmnopqrstuvwxyz', ...(method === 'GET' ? {} : { Origin: origin, 'X-Inflite': '1', 'Content-Type': 'application/json' }), ...headers },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), env, { account });
  const marker = (await send('session')).headers.get('X-Hive-Owner');
  const request = async (path, method, body) => {
    const response = await send(path, method, body, { 'X-Hive-Owner': marker });
    const data = await response.json();
    if (!response.ok) throw Object.assign(Error(data.error), { code: data.code, status: response.status });
    return data;
  };
  let clock = Date.now();
  const device = name => {
    const threads = new Map(), facts = new Map(), changes = [], store = memoryStore();
    const self = { tap: null, failPuts: 0 };
    const sources = {
      history: {
        async list() { return [...threads.values()].map(t => ({ id: t.id, updated: t.updated })); },
        async get(id) { return threads.has(id) ? structuredClone(threads.get(id)) : null; },
        async put(t) { if (self.failPuts > 0) { self.failPuts--; throw Error('quota'); } threads.set(t.id, structuredClone(t)); },
        async remove(id) { threads.delete(id); },
      },
      memory: {
        async list() { return [...facts.values()].filter(f => f.until > clock); },
        async put(f) { facts.set(f.id, { ...f }); },
        async remove(id) { facts.delete(id); },
      },
    };
    // (tap: what the server sends this device, for a test to change)
    const engine = syncEngine({ marker, request: async (...a) => self.tap ? self.tap(await request(...a), ...a) : request(...a), store, sources, name, now: () => clock, persist: () => {}, onChange: k => changes.push(k), locks: null });
    const say = (prompt, answer, id = uuid()) => {
      const t = threads.get(id) || { v: 1, id, title: prompt, created: clock, updated: clock, turns: [] };
      clock += 1000;
      t.turns.push({ prompt, answer, status: 'completed', at: clock }); t.updated = clock;
      threads.set(id, t);
      return id;
    };
    const remember = text => { const id = uuid(); facts.set(id, { id, text, until: clock + 30 * 864e5 }); return id; };
    return Object.assign(self, { name, engine, threads, facts, changes, say, remember, store });
  };
  return { mf, env, marker, request, device, tick: ms => { clock += ms; }, now: () => clock };
}
async function turnOn(d) {
  const { text, groups } = await d.engine.begin();
  const parts = text.split('-');
  return { text, result: await d.engine.confirm(groups.map(g => parts[g - 1].toLowerCase())) };
}
async function pair(member, newcomer, { pick = 'right' } = {}) {
  await newcomer.engine.pairNew();
  const [waiting] = await member.engine.waitingDevices();
  await member.engine.approve(waiting.id);
  const shown = await newcomer.engine.pairNewStep();
  assert.equal(shown.step, 'show');
  const offered = await member.engine.approveStep();
  assert.equal(offered.choices.length, 3);
  const right = offered.choices.find(c => c.join() === shown.words.join());
  assert.ok(right, 'the words the new device shows are one of the three');
  if (pick === 'wrong') return member.engine.approveFinish(offered.choices.find(c => c !== right));
  const { words } = await member.engine.approveFinish(right);
  const choose = await newcomer.engine.pairNewStep();
  assert.equal(choose.step, 'choose');
  return newcomer.engine.pairNewFinish(choose.choices.find(c => c.join() === words.join()));
}

test('turn on, then a second device with the recovery key gets History and memories; edits, merges and deletions follow', async () => {
  const w = await world();
  try {
    const phone = w.device('iPhone'), mac = w.device('Mac');
    const trip = phone.say('Plan Lisbon', 'Three days: Alfama, Belém, Sintra.');
    phone.say('Boiler', 'Book the annual service.');
    const seat = phone.remember('I prefer aisle seats');
    // Typing the wrong groups back sends nothing.
    const { groups } = await phone.engine.begin();
    await assert.rejects(phone.engine.confirm(groups.map(() => 'AAAA')), /mismatch/);
    assert.equal((await w.request('sync')).sync, 'claimed');
    const { text, result } = await turnOn(phone);
    assert.equal(result.state, 'on');
    assert.equal(result.pushed, 4, 'two conversations, one memory and the device names');

    const opened = await mac.engine.recover(text.toLowerCase().replace(/-/g, ' '));
    assert.equal(opened.last.kind, 'genesis');
    const joined = await opened.finish();
    assert.equal(joined.state, 'on');
    assert.deepEqual([...mac.threads.keys()].sort(), [...phone.threads.keys()].sort());
    assert.equal(mac.threads.get(trip).turns[0].answer, 'Three days: Alfama, Belém, Sintra.');
    assert.equal(mac.facts.get(seat).text, 'I prefer aisle seats');
    assert.deepEqual(joined.devices.map(d => d.name).sort(), ['Mac', 'iPhone']);
    assert.ok(mac.changes.flat().includes('history'));
    // The phone shows that the recovery key added the Mac, and waits for the person to say it was them.
    const told = await phone.engine.run();
    assert.equal(told.blocked, 'changes');
    assert.deepEqual(told.changes.map(c => [c.kind, c.byName, c.idName]), [['add', 'Your recovery key', 'Mac']]);
    await phone.engine.acknowledge();

    // Both change the same conversation before syncing: both keep both turns.
    phone.say('Where to eat?', 'Try Taberna da Rua das Flores.', trip);
    mac.say('Day trip?', 'Sintra by train from Rossio.', trip);
    await phone.engine.run(); await mac.engine.run(); await phone.engine.run();
    for (const d of [phone, mac]) assert.deepEqual(d.threads.get(trip).turns.map(t => t.prompt), ['Plan Lisbon', 'Where to eat?', 'Day trip?'], d.name);

    // A memory added on one and one removed on the other.
    const anna = mac.remember('My sister is called Anna');
    phone.facts.delete(seat); await phone.engine.deleted('memory', seat);
    await mac.engine.run(); await phone.engine.run(); await mac.engine.run();
    for (const d of [phone, mac]) assert.deepEqual([...d.facts.values()].map(f => f.text), ['My sister is called Anna'], d.name);
    assert.ok(phone.facts.has(anna));
    // Memories this device lost (not forgotten) aren't deleted anywhere else.
    mac.facts.clear();
    await mac.engine.run(); await phone.engine.run();
    assert.ok(phone.facts.has(anna), 'a memory a device lost stays on the others');

    // Deleting a conversation here deletes it there; one History let go of here doesn't.
    phone.threads.delete(trip); await phone.engine.deleted('history', trip);
    await phone.engine.run(); await mac.engine.run();
    assert.ok(!mac.threads.has(trip));
    const boiler = [...phone.threads.keys()][0];
    phone.threads.delete(boiler);
    await phone.engine.run(); await mac.engine.run();
    assert.ok(mac.threads.has(boiler), 'only a deletion made here goes out');

    // Nothing the server holds is readable.
    const rows = JSON.stringify((await w.env.HIVE_DB.prepare('SELECT * FROM hive_sync_records').all()).results);
    for (const secret of ['Alfama', 'aisle', 'Anna', 'Boiler', 'iPhone', 'Mac']) assert.ok(!rows.includes(secret), secret);
  } finally { await w.mf.dispose(); }
});

test('approving a device from another: matching words on both screens, a wrong pick adds nothing', async () => {
  const w = await world();
  try {
    const phone = w.device('iPhone'), ipad = w.device('iPad'), other = w.device('Mac');
    phone.say('Hello', 'Hi there.');
    await turnOn(phone);
    await assert.rejects(pair(phone, other, { pick: 'wrong' }), /mismatch/);
    assert.equal((await w.request('sync')).log.length, 1, 'nothing was added');
    const joined = await pair(phone, ipad);
    assert.equal(joined.state, 'on');
    assert.equal([...ipad.threads.values()][0].turns[0].answer, 'Hi there.');
    const back = await phone.engine.run();
    assert.deepEqual(back.devices.map(d => d.name).sort(), ['iPad', 'iPhone']);
  } finally { await w.mf.dispose(); }
});

test('removing a device: the others move to a new key, re-seal everything, and the removed one gets nothing new', async () => {
  const w = await world();
  try {
    const phone = w.device('iPhone'), mac = w.device('Mac'), ipad = w.device('iPad');
    const id = phone.say('Passport', 'Renew by March.');
    const { text } = await turnOn(phone);
    await (await mac.engine.recover(text)).finish();
    await phone.engine.run(); await phone.engine.acknowledge();
    await pair(phone, ipad);
    for (const d of [phone, mac, ipad]) await d.engine.run();
    const removed = await phone.engine.remove((await phone.engine.local()) && (await mac.engine.local()).device.id);
    assert.equal(removed.state, 'on');
    assert.equal(removed.epoch, 2);
    // (each device's book, its list of what it holds, is sealed again by that device; the Mac's stays as it was)
    const epochs = (await w.env.HIVE_DB.prepare("SELECT DISTINCT epoch FROM hive_sync_records WHERE id NOT LIKE 'book-%'").all()).results.map(r => r.epoch);
    assert.deepEqual(epochs, [2], 'everything is sealed again under the new key');

    assert.equal((await mac.engine.run()).state, 'removed');
    // The iPad sees a change it didn't make, and waits for the person before writing.
    ipad.say('New', 'Written after the removal.');
    const held = await ipad.engine.run();
    assert.equal(held.blocked, 'changes');
    assert.deepEqual(held.changes.map(c => [c.kind, c.byName, c.idName]), [['remove', 'iPhone', 'Mac']]);
    const ok = await ipad.engine.acknowledge();
    assert.equal(ok.blocked, null);
    assert.equal(ok.pushed, 1);
    await phone.engine.run();
    assert.ok([...phone.threads.values()].some(t => t.turns[0].answer === 'Written after the removal.'));
    const books = (await w.env.HIVE_DB.prepare("SELECT id,epoch FROM hive_sync_records WHERE id LIKE 'book-%'").all()).results;
    const macId = (await mac.engine.local())?.device.id;
    for (const b of books) assert.equal(b.epoch, b.id === 'book-' + macId ? 1 : 2, b.id);
    assert.equal(phone.threads.get(id).turns[0].answer, 'Renew by March.');
    // The removed Mac can't read the new conversation (it has no key for epoch 2) and the server refuses its writes.
    const fresh = (await w.request('sync/records?after=0')).records.find(r => r.kind === 'history' && r.id !== id);
    assert.equal(fresh.epoch, 2);
  } finally { await w.mf.dispose(); }
});

test('a device that hasn\u2019t checked in for 14 days holds writes back until the person says to', async () => {
  const w = await world();
  try {
    const phone = w.device('iPhone'), mac = w.device('Mac');
    const { text } = await turnOn(phone);
    await (await mac.engine.recover(text)).finish();
    await phone.engine.run(); await phone.engine.acknowledge();
    w.tick(15 * 864e5);
    phone.say('Later', 'Much later.');
    const held = await phone.engine.run();
    assert.equal(held.blocked, 'unconfirmed');
    assert.deepEqual(held.heads.unconfirmed.map(d => d.name), ['Mac']);
    const anyway = await phone.engine.syncAnyway();
    assert.equal(anyway.blocked, null);
    assert.equal(anyway.pushed, 1);
  } finally { await w.mf.dispose(); }
});

test('a record the server changed, rolled back or forged is refused and reported, never applied', async () => {
  const w = await world();
  try {
    const phone = w.device('iPhone'), mac = w.device('Mac');
    const a = phone.say('One', 'First answer.'), b = phone.say('Two', 'Second answer.');
    const { text } = await turnOn(phone);
    phone.say('Two more', 'Updated.', b);
    await phone.engine.run();
    // The server swaps one record's bytes for another's (the first conversation gets the second's)...
    const sealedOf = async id => (await w.env.HIVE_DB.prepare("SELECT sealed FROM hive_sync_records WHERE id=?").bind(id).first()).sealed;
    await w.env.HIVE_DB.prepare("UPDATE hive_sync_records SET sealed=? WHERE id=?").bind(await sealedOf(b), a).run();
    await (await mac.engine.recover(text)).finish();
    const seen = await mac.engine.run();
    assert.ok(seen.problems >= 1);
    assert.ok(!mac.threads.has(a), 'a swapped record isn\u2019t applied');
    assert.equal(mac.threads.get(b).turns.length, 2);
    // ...then serves an older version of the second as if it were new.
    await w.env.HIVE_DB.prepare("UPDATE hive_sync_records SET version=version-1, rev=rev+100 WHERE id=?").bind(b).run();
    const again = await mac.engine.run();
    assert.ok(again.problems >= 2);
    assert.equal(mac.threads.get(b).turns.length, 2, 'what was seen stays');
  } finally { await w.mf.dispose(); }
});

test('start over on one device turns sync off everywhere; the others ask before starting again', async () => {
  const w = await world();
  try {
    const phone = w.device('iPhone'), mac = w.device('Mac');
    const { text } = await turnOn(phone);
    await (await mac.engine.recover(text)).finish();
    await phone.engine.startOver();
    assert.deepEqual(await phone.engine.status(), { state: 'off' });
    assert.deepEqual(await mac.engine.status(), { state: 'missing' });
    await assert.rejects(mac.engine.begin(), /exists/);
    await mac.engine.forget();
    assert.deepEqual(await mac.engine.status(), { state: 'off' });
    assert.equal((await w.env.HIVE_DB.prepare('SELECT COUNT(*) AS n FROM hive_sync_records').first()).n, 0);
  } finally { await w.mf.dispose(); }
});

// ---- what the review of 10.1 found, each now covered

test('a removed device can\u2019t write, even with the server\u2019s help, and the next write here goes past it', async () => {
  const w = await world();
  try {
    const phone = w.device('iPhone'), mac = w.device('Mac');
    const id = phone.say('Passport', 'Renew by March.');
    const { text } = await turnOn(phone);
    await (await mac.engine.recover(text)).finish();
    await phone.engine.run(); await phone.engine.acknowledge(); await mac.engine.run();
    await phone.engine.remove((await mac.engine.local()).device.id);
    // The server, with the removed Mac, serves a newer version of the conversation sealed under the old key.
    const row = await w.env.HIVE_DB.prepare("SELECT owner,version FROM hive_sync_records WHERE id=?").bind(id).first();
    const macDevice = await mac.store.get('device'), macKeys = (await mac.store.get('keys'))[1];
    const forged = { v: 1, id, title: 'Passport', created: 1, updated: w.now() + 1e6, turns: [{ prompt: 'Passport', answer: 'FORGED', status: 'completed', at: 5 }] };
    const sealed = await K.sealRecord(macKeys, w.marker, 'history', id, row.version + 1, forged);
    const signed = await K.signWrite(w.marker, macDevice, { kind: 'history', id, version: row.version + 1, epoch: 1, sealed });
    await w.env.HIVE_DB.prepare("UPDATE hive_sync_revs SET rev=rev+1 WHERE owner=?").bind(row.owner).run();
    await w.env.HIVE_DB.prepare("UPDATE hive_sync_records SET version=?,epoch=1,sealed=?,writer=?,sig=?,rev=(SELECT rev FROM hive_sync_revs WHERE owner=?) WHERE id=?")
      .bind(signed.version, K.b64(sealed), signed.by, signed.sig, row.owner, id).run();
    const seen = await phone.engine.run();
    assert.ok(seen.problems >= 1, 'reported');
    assert.equal(phone.threads.get(id).turns[0].answer, 'Renew by March.', 'not applied');
    // The phone's next change lands past the forged version, as its own.
    phone.say('Passport, again', 'Book an appointment.', id);
    const after = await phone.engine.run();
    assert.ok(after.pushed >= 1);
    const now = await w.env.HIVE_DB.prepare("SELECT version,writer FROM hive_sync_records WHERE id=?").bind(id).first();
    assert.equal(now.version, row.version + 2);
    assert.equal(now.writer, (await phone.engine.local()).device.id);
    assert.equal((await phone.engine.run()).problems, 0, 'and the problem clears');
  } finally { await w.mf.dispose(); }
});

test('a record held back from one device is noticed against another device\u2019s book, and heals when it arrives', async () => {
  const w = await world();
  try {
    const phone = w.device('iPhone'), mac = w.device('Mac');
    const { text } = await turnOn(phone);
    await (await mac.engine.recover(text)).finish();
    await phone.engine.run(); await phone.engine.acknowledge(); await mac.engine.run(); await phone.engine.run();
    const x = phone.say('Held back', 'The server keeps this from the Mac.'), y = phone.say('Shown', 'This one it passes on.');
    assert.equal((await phone.engine.run()).blocked, null);
    mac.tap = (reply, path) => path.startsWith('sync/records?') ? { ...reply, records: reply.records.filter(r => r.id !== x) } : reply;
    const held = await mac.engine.run();
    assert.equal(held.blocked, 'disagree');
    assert.ok(mac.threads.has(y) && !mac.threads.has(x));
    // Served honestly again: the Mac reads the feed from the start and catches up.
    mac.tap = null;
    const healed = await mac.engine.run();
    assert.equal(healed.blocked, null);
    assert.ok(mac.threads.has(x));
    // A newer version kept from the Mac, so it stays on the old one, is noticed the same way.
    phone.say('Held back, edited', 'A second turn.', x);
    await phone.engine.run();
    mac.tap = (reply, path) => path.startsWith('sync/records?') ? { ...reply, records: reply.records.filter(r => r.id !== x) } : reply;
    assert.equal((await mac.engine.run()).blocked, 'disagree');
    mac.tap = null;
    assert.equal((await mac.engine.run()).blocked, null);
    assert.equal(mac.threads.get(x).turns.length, 2);
  } finally { await w.mf.dispose(); }
});

test('a conversation too long for one record syncs its newest turns, and no device loses the others', async () => {
  const w = await world();
  try {
    const phone = w.device('iPhone'), mac = w.device('Mac');
    let id;
    for (let i = 0; i < 10; i++) id = phone.say('Turn ' + i, 'x'.repeat(40000) + i, id);
    const { text } = await turnOn(phone);
    await (await mac.engine.recover(text)).finish();
    const shortened = mac.threads.get(id).turns.length;
    assert.ok(shortened >= 1 && shortened < 10, 'the Mac has the newest turns');
    assert.equal(mac.threads.get(id).turns.at(-1).prompt, 'Turn 9');
    await phone.engine.run(); await phone.engine.acknowledge();
    mac.say('From the Mac', 'One more.', id);
    await mac.engine.run(); await phone.engine.run();
    assert.equal(phone.threads.get(id).turns.length, 11, 'the phone keeps every turn and gets the new one');
    assert.equal(phone.threads.get(id).turns.at(-1).prompt, 'From the Mac');
  } finally { await w.mf.dispose(); }
});

test('a record this device couldn\u2019t save is tried again on the next pass', async () => {
  const w = await world();
  try {
    const phone = w.device('iPhone'), mac = w.device('Mac');
    const id = phone.say('Boiler', 'Book the annual service.');
    const { text } = await turnOn(phone);
    mac.failPuts = 1;
    await (await mac.engine.recover(text)).finish();
    assert.ok(!mac.threads.has(id));
    await mac.engine.run();
    assert.equal(mac.threads.get(id)?.turns[0].answer, 'Book the annual service.');
  } finally { await w.mf.dispose(); }
});

test('at the account\u2019s limit an edit still syncs; new items wait here and say why', async () => {
  const w = await world();
  try {
    const phone = w.device('iPhone');
    const id = phone.say('Boiler', 'Book the annual service.');
    await turnOn(phone);
    const { owner, n } = await w.env.HIVE_DB.prepare("SELECT owner, COUNT(*) AS n FROM hive_sync_records GROUP BY owner").first();
    await w.env.HIVE_DB.prepare(`INSERT INTO hive_sync_records(owner,kind,id,version,epoch,sealed,writer,sig,rev,updated_at)
      WITH RECURSIVE c(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM c WHERE i<?) SELECT ?,'index','filler-'||i,1,1,'x','w','s',0,0 FROM c`).bind(3000 - n, owner).run();
    const before = (await w.env.HIVE_DB.prepare("SELECT version FROM hive_sync_records WHERE id=?").bind(id).first()).version;
    phone.say('Boiler, again', 'Booked for Tuesday.', id);
    const fresh = phone.say('New', 'This waits.');
    const result = await phone.engine.run();
    assert.equal(result.full, true);
    assert.equal((await w.env.HIVE_DB.prepare("SELECT version FROM hive_sync_records WHERE id=?").bind(id).first()).version, before + 1);
    assert.equal(await w.env.HIVE_DB.prepare("SELECT 1 FROM hive_sync_records WHERE id=?").bind(fresh).first(), null);
  } finally { await w.mf.dispose(); }
});

test('values of every size go to text and back', () => {
  for (const n of [0, 1, 2, 3, 32767, 32768, 32769, 250000]) {
    const bytes = crypto.getRandomValues(new Uint8Array(Math.min(n, 65536)));
    const big = n > 65536 ? new Uint8Array(n).map((_, i) => bytes[i % bytes.length]) : bytes;
    assert.deepEqual(K.unb64(K.b64(big)), big);
  }
});
