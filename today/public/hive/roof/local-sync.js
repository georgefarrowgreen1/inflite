// Hive 10.1: sync between your devices, end to end encrypted (docs/hive-sync-keys.md). History's conversations and
// your memories are sealed records on the server; only your devices hold the keys. This is the engine: it keeps this
// device's keys and what it trusts, and in each pass checks the log, pulls what changed, merges, pushes, re-seals what
// an older key sealed, and signs its head for the other devices to check. The personal index isn't synced: each device
// rebuilds it from the synced History and the apps.
import * as K from "./local-sync-keys.js";

export const syncTiming = Object.freeze({ every: 5 * 60e3, soon: 3000, within: 14 * 864e5, override: 7 * 864e5, pages: 50 });
const RECORD_BYTES = 262144, BATCH = 10, BATCH_BYTES = 1200000;
const encoder = new TextEncoder();
const NAME = /^[^\u0000-\u001f\u007f]{1,40}$/;
const UUID = /^[0-9a-f-]{36}$/;
const fail = code => { throw Object.assign(Error(code), { code }); };

// ---- what this device keeps (keys stay non-extractable CryptoKeys in IndexedDB), one row per name
export function syncStore(marker, api = globalThis.indexedDB) {
  let opened;
  const db = () => opened ||= new Promise((resolve, reject) => {
    if (!api) return reject(Error("storage"));
    const open = api.open("ifl:hive:sync:v1", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("state");
    open.onblocked = open.onerror = () => { opened = null; reject(Error("storage")); };
    open.onsuccess = () => { const h = open.result; h.onversionchange = () => { h.close(); opened = null; }; resolve(h); };
  });
  const key = name => marker + "/" + name;
  const run = (mode, work) => db().then(h => new Promise((resolve, reject) => {
    const tx = h.transaction("state", mode), store = tx.objectStore("state");
    let result; const request = work(store);
    if (request) request.onsuccess = () => { result = request.result; };
    tx.oncomplete = () => resolve(result);
    tx.onabort = tx.onerror = () => reject(tx.error || Error("storage"));
  }));
  return {
    get: name => run("readonly", s => s.get(key(name))),
    put: (name, value) => run("readwrite", s => s.put(value, key(name))),
    clear: () => run("readwrite", s => s.delete(IDBKeyRange.bound(marker + "/", marker + "/\uffff"))),
  };
}
export function memoryStore() {
  const rows = new Map();
  return { async get(n) { return rows.has(n) ? structuredClone(rows.get(n)) : undefined; }, async put(n, v) { rows.set(n, structuredClone(v)); }, async clear() { rows.clear(); } };
}

export function deviceName(nav = globalThis.navigator) {
  const ua = nav?.userAgent || "";
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && nav?.maxTouchPoints > 1)) return "iPad";
  if (/Macintosh/.test(ua)) return "Mac";
  if (/Android/.test(ua)) return "Android";
  if (/Windows/.test(ua)) return "Windows PC";
  return "This browser";
}
// The two groups of the recovery key the person types back before anything is sent.
function twoGroups() {
  const r = crypto.getRandomValues(new Uint8Array(2)), a = r[0] % 8;
  let b = r[1] % 7; if (b >= a) b++;
  return [a, b].sort((x, y) => x - y).map(i => i + 1);
}
const normal = text => String(text || "").toUpperCase().replace(/[\s-]+/g, "").replace(/O/g, "0").replace(/[IL]/g, "1").replace(/U/g, "V");

// sources: { history: { list() → [{ id, updated }], get(id), put(thread), remove(id) },
//            memory: { list() → [{ id, text, until }], put(fact), remove(id) } }
// request(path, method, body) → the reply's JSON, or throws an Error with .code. onChange(kinds) after remote changes.
export function syncEngine({ marker, request, store, sources, name = deviceName(), now = () => Date.now(),
  persist = () => globalThis.navigator?.storage?.persist?.(), onChange = () => {}, locks = globalThis.navigator?.locks }) {
  let setup = null, pairing = null, approving = null, running = null, claim = null;
  const get = n => store.get(n), put = (n, v) => store.put(n, v);
  const local = async () => { const [device, trust] = await Promise.all([get("device"), get("trust")]); return device && trust ? { device, trust } : null; };
  async function keep(keys) { const all = (await get("keys")) || {}; all[keys.epoch] = keys; await put("keys", all); }
  async function account() { const raw = await request("sync"); return raw.sync === "on" ? { raw, account: K.fromWire(raw) } : { raw, account: null }; }
  async function settle({ device, trust, keys, seq }) {
    await put("device", device); await put("trust", trust); await keep(keys);
    await put("ack", { seq }); await put("mirror", { rev: 0, records: {} });
    try { await persist(); } catch {}
  }

  // ---- the state the screens show
  async function status() {
    const [{ raw, account: acc }, mine] = await Promise.all([account(), local()]);
    if (!acc) return mine ? { state: "missing" } : { state: raw.sync === "claimed" ? "claimed" : "off" };
    if (!mine) return { state: "join" };
    try { await K.openAsMember({ marker, device: mine.device, account: acc, trust: mine.trust }); }
    catch (e) { return e.message === "removed" ? { state: "removed" } : { state: "broken", reason: e.message }; }
    return { state: "on", ...(await get("last")) };
  }

  // ---- turning on: claim, show R, the person types two groups back, then the one request
  async function begin() {
    if (await local()) fail("exists");
    claim ||= K.newId(); // (the same claim if the person starts again, so it renews instead of competing)
    await request("sync/claim", "POST", { claim });
    const device = { id: K.newId(), ...await K.newMemberKeys(), name };
    const made = await K.startSync({ marker, device });
    setup = { claim, device, made, groups: twoGroups() };
    return { text: made.text, groups: setup.groups };
  }
  async function confirm(answers) {
    if (!setup) fail("expired");
    const groups = setup.made.text.split("-");
    if (setup.groups.some((g, i) => normal(answers?.[i]) !== groups[g - 1])) fail("mismatch");
    const { device, made } = setup;
    await request("sync/start", "POST", { claim: setup.claim, ...K.toWire(made.upload) });
    setup = null; claim = null;
    await settle({ device, trust: made.trust, keys: made.keys, seq: made.state.seq });
    return run();
  }
  const cancelSetup = () => { setup = null; };

  // ---- a new device with the recovery key: open it, show the log's last change, then join
  async function recover(text) {
    if (await local()) fail("exists");
    const { account: acc } = await account();
    if (!acc) fail("off");
    const device = { id: K.newId(), ...await K.newMemberKeys(), name };
    const joined = await K.joinWithRecovery({ marker, device, text, account: acc });
    return { last: joined.last, async finish() {
      await request("sync/append", "POST", K.toWire(joined.upload));
      await settle({ device, trust: joined.trust, keys: joined.keys, seq: joined.state.seq });
      return run();
    } };
  }

  // ---- a new device approved from another: commit, reveal, six words shown here, then four picked here
  async function pairNew() {
    if (await local()) fail("exists");
    const device = { id: K.newId(), ...await K.newMemberKeys(), name }, nonce = K.newNonce();
    const { id } = await request("sync/pairs", "POST", { commit: await K.pairCommit(marker, nonce, device) });
    pairing = { id, device, nonce, revealed: false };
    return { id };
  }
  async function pairNewStep() {
    if (!pairing) fail("expired");
    const p = await request("sync/pairs/" + pairing.id);
    if (!p.memberNonce) return { step: "waiting" };
    if (!pairing.revealed) {
      const { device, nonce } = pairing;
      await request(`sync/pairs/${pairing.id}/reveal`, "POST", { id: device.id, deviceNonce: K.b64(nonce), ePublic: K.b64(device.ePublic), aPublic: K.b64(device.aPublic) });
      pairing.revealed = true;
      pairing.head = p.head;
      pairing.words = await K.pairWords(marker, { memberNonce: K.unb64(p.memberNonce), deviceNonce: nonce, device, head: p.head });
    }
    const { raw } = await account();
    const added = raw.sync === "on" && raw.log.some(s => s.entry?.kind === "add" && s.entry.member?.id === pairing.device.id);
    if (!added) return { step: "show", words: pairing.words.first };
    pairing.choices ||= K.wordChoices(pairing.words.second);
    return { step: "choose", words: pairing.words.first, choices: pairing.choices };
  }
  async function pairNewFinish(chosen) {
    if (!pairing?.words) fail("expired");
    const { id, device, head, words } = pairing;
    if (chosen?.join(" ") !== words.second.join(" ")) { pairing = null; await request("sync/pairs/" + id, "DELETE").catch(() => {}); fail("mismatch"); }
    const { account: acc } = await account();
    const joined = await K.joinByPairing({ marker, device, account: acc, head });
    pairing = null;
    await request("sync/pairs/" + id, "DELETE").catch(() => {});
    await settle({ device, trust: joined.trust, keys: joined.keys, seq: joined.state.seq });
    return run();
  }
  const cancelPairing = async () => { const id = pairing?.id ?? approving?.id; pairing = approving = null; if (id) await request("sync/pairs/" + id, "DELETE").catch(() => {}); };

  // ---- a member approving it: post a nonce and the head, check the reveal, pick the six words, add it, show four
  const waitingDevices = async () => (await request("sync/pairs")).pairs.filter(p => !p.memberNonce);
  async function approve(id) {
    const mine = await local(), { account: acc } = await account();
    if (!mine || !acc) fail("off");
    const opened = await K.openAsMember({ marker, device: mine.device, account: acc, trust: mine.trust });
    const nonce = K.newNonce();
    await request(`sync/pairs/${id}/member`, "POST", { memberNonce: K.b64(nonce), head: opened.state.head });
    approving = { id, nonce, head: opened.state.head };
  }
  async function approveStep() {
    if (!approving) fail("expired");
    const p = await request("sync/pairs/" + approving.id);
    if (!p.deviceNonce) return { step: "waiting" };
    if (!approving.words) {
      const device = { id: p.device?.id, ePublic: K.unb64(p.device?.ePublic), aPublic: K.unb64(p.device?.aPublic) };
      if (p.head !== approving.head || !await K.checkReveal(marker, p.commit, K.unb64(p.deviceNonce), device)) { await cancelPairing(); fail("refused"); }
      approving.device = device;
      approving.words = await K.pairWords(marker, { memberNonce: approving.nonce, deviceNonce: K.unb64(p.deviceNonce), device, head: approving.head });
      approving.choices = K.wordChoices(approving.words.first);
    }
    return { step: "choose", choices: approving.choices };
  }
  async function approveFinish(chosen) {
    if (!approving?.words) fail("expired");
    if (chosen?.join(" ") !== approving.words.first.join(" ")) { await cancelPairing(); fail("mismatch"); }
    const mine = await local(), { account: acc } = await account();
    const done = await K.approveDevice({ marker, device: mine.device, account: acc, trust: mine.trust, pending: approving.device });
    await request("sync/append", "POST", K.toWire(done.upload));
    await put("trust", done.trust); await put("ack", { seq: done.state.seq });
    const words = approving.words.second;
    approving = null;
    return { words };
  }

  // ---- removing a device: a new epoch for everyone else; this device then re-seals what it holds
  async function remove(id) {
    // (first, what the device being removed last wrote while it was a member: this device seals it again after)
    await run().catch(() => {});
    for (let attempt = 0; attempt < 2; attempt++) {
      const mine = await local(), { account: acc } = await account();
      if (!mine || !acc) fail("off");
      const done = await K.removeDevice({ marker, device: mine.device, account: acc, trust: mine.trust, remove: id });
      try { await request("sync/append", "POST", K.toWire(done.upload)); }
      catch (e) { if (e.code === "sync_changed" && !attempt) continue; throw e; }
      await keep(done.previous); await keep(done.keys); await put("trust", done.trust); await put("ack", { seq: done.state.seq });
      return run();
    }
  }
  async function rename(text) {
    const mine = await local(), value = String(text || "").trim();
    if (!mine || !NAME.test(value)) fail("invalid");
    await put("device", { ...mine.device, name: value });
    return run();
  }
  // (only what was shown: a change that arrives after it is shown in turn)
  async function acknowledge() { const shown = await get("shown"); if (shown) await put("ack", { seq: shown.seq }); return run(); }
  async function syncAnyway() { await put("override", { until: now() + syncTiming.override }); return run(); }
  async function startOver() { await request("sync/reset", "POST", { confirm: "start over" }); await store.clear(); setup = pairing = approving = null; }
  async function forget() { await store.clear(); setup = pairing = approving = null; }
  async function deleted(kind, id) {
    const list = (await get("deletes")) || [];
    if (!list.some(d => d.kind === kind && d.id === id)) list.push({ kind, id });
    await put("deletes", list.slice(-500));
  }

  // ---- one pass
  function run() {
    if (running) return running;
    const work = () => pass().finally(() => { running = null; });
    running = locks?.request ? locks.request("ifl:hive:sync:" + marker, work) : work();
    return running;
  }
  const BOOK = id => "book-" + id;
  const isBook = key => key.startsWith("meta/book-");
  async function pass() {
    const mine = await local();
    if (!mine) return { state: "off" };
    const { account: acc, raw } = await account();
    if (!acc) return { state: "missing" };
    let opened;
    try { opened = await K.openAsMember({ marker, device: mine.device, account: acc, trust: mine.trust }); }
    catch (e) { return e.message === "removed" ? { state: "removed" } : { state: "broken", reason: e.message }; }
    const { state } = opened, self = mine.device.id;
    await put("trust", opened.trust); await keep(opened.keys);
    const keys = (await get("keys")) || {};
    const ack = (await get("ack"))?.seq ?? state.seq;
    const changes = K.changesSince(state, ack, self);
    if (changes.length) await put("shown", { seq: state.seq });
    const heads = await K.checkHeads(marker, state, raw.heads || [], { self, now: now(), within: syncTiming.within });
    const problems = [], changed = new Set();
    let mirror = (await get("mirror")) || { rev: 0, records: {} }, complete = false, behind = [];
    // (a member's log that forks from this one, or runs past it, means the server is showing this device something
    // else: nothing is applied or sent until that's resolved)
    const forked = heads.fork.length || heads.ahead.length;
    if (!forked) {
      ({ mirror, complete } = await pull(mirror, state, keys, problems, changed));
      if (complete) behind = await compare(mirror, heads.latest);
      // (behind another device: read the whole feed again, in case a record was skipped past, then look again)
      if (behind.length && mirror.rev) {
        mirror.rev = 0;
        ({ mirror, complete } = await pull(mirror, state, keys, problems, changed));
        behind = complete ? await compare(mirror, heads.latest) : behind;
      }
    }
    const override = ((await get("override"))?.until || 0) > now();
    const disagree = forked || behind.length;
    const blocked = changes.length ? "changes" : disagree ? "disagree" : heads.unconfirmed.length && !override ? "unconfirmed" : null;
    let pushed = 0, full = false;
    if (!blocked && complete) {
      for (let round = 0; round < 2; round++) {
        const result = await push(mirror, state, keys, mine.device);
        pushed += result.pushed; full ||= result.full;
        ({ mirror } = await pull(mirror, state, keys, problems, changed));
        if (!result.conflicts) break;
      }
      await writeBook(mirror, state, keys, mine.device).catch(() => {});
    }
    // (a head even when blocked: it's how the other devices find out)
    const book = (await get("book")) || { version: 0, digest: await K.recordsDigest([]) };
    try { await request("sync/head", "POST", { head: await K.signHead(marker, state, mine.device, now(), { book: book.version, digest: book.digest }) }); } catch {}
    if (changed.size) { try { onChange([...changed]); } catch {} }
    const names = (await get("names")) || {}, seen = new Map((raw.heads || []).map(h => [h.by, h.at]));
    const devices = [...state.members.keys()].filter(id => id !== "recovery").map(id => ({ id, name: id === self ? mine.device.name : names[id] || "Another device", self: id === self, seen: seen.get(id) ?? null }));
    const last = { at: now(), pushed, epoch: state.epoch };
    await put("last", last);
    return { state: "on", ...last, devices, changes: changes.map(c => ({ ...c, byName: names[c.by] || (c.by === "recovery" ? "Your recovery key" : "Another device"), idName: names[c.id] || "a device" })),
      blocked, heads: { unconfirmed: heads.unconfirmed.map(id => ({ id, name: names[id] || "Another device", seen: seen.get(id) ?? null })), disagree: !!disagree }, problems: Object.keys(mirror.bad || {}).length, full, override };
  }

  // Pull the feed after the last revision applied. A record is applied only if it's newer than what this device has
  // seen, signed by a current member, and opens under its epoch's key. `complete`: the feed was read to its end.
  async function pull(mirror, state, keys, problems, changed) {
    mirror.bad ||= {}; mirror.held ||= {}; mirror.fails ||= {};
    let complete = false;
    const bad = key => { problems.push(key); mirror.bad[key] = mirror.rev; };
    feed: for (let page = 0; page < syncTiming.pages; page++) {
      const reply = await request("sync/records?after=" + mirror.rev);
      for (const w of reply.records || []) {
        if (!Number.isSafeInteger(w?.rev) || w.rev <= mirror.rev) continue;
        const outcome = await take(w, mirror, state, keys, bad);
        // (saving it failed here: the feed stops at it and tries again next pass, three times)
        if (outcome === "retry") break feed;
        if (outcome === "applied") changed.add(w.kind);
        mirror.rev = w.rev;
      }
      await put("mirror", mirror);
      if (!reply.more) { complete = true; break; }
    }
    await put("mirror", mirror);
    return { mirror, complete };
  }
  async function take(w, mirror, state, keys, bad) {
    const key = w.kind + "/" + w.id, known = mirror.records[key];
    let sealed;
    try { sealed = K.unb64(w.sealed); } catch { bad(key); return "bad"; }
    const hash = await K.recordHash(sealed);
    if (known && w.version < known.version) { bad(key); return "bad"; }
    if (known && w.version === known.version) { if (hash !== known.hash) bad(key); return "same"; }
    // (a member's book is written only by that member)
    const own = !(w.kind === "meta" && String(w.id).startsWith("book-")) || w.id === BOOK(w.by);
    if (!K.KINDS.includes(w.kind) || !own || !await K.verifyWrite(marker, state.known, { ...w, sealed })) { bad(key); return "bad"; }
    // Only a current member's write is applied. A removed device keeps the keys it had, so with the server's help it
    // could otherwise still write under an old epoch. Its version is noted, so this device's next write goes past it.
    if (!state.members.has(w.by) || w.by === "recovery") { mirror.held[key] = Math.max(mirror.held[key] || 0, w.version); bad(key); return "bad"; }
    const clear = () => { delete mirror.bad[key]; delete mirror.fails[key]; if ((mirror.held[key] || 0) <= w.version) delete mirror.held[key]; };
    const epochKeys = keys[w.epoch];
    if (!epochKeys) { clear(); mirror.records[key] = { version: w.version, epoch: w.epoch, hash, stamp: known?.stamp ?? null, unopened: true }; return "unopened"; }
    let value;
    try { value = await K.openRecord(epochKeys, marker, w.kind, w.id, w.version, sealed); } catch { bad(key); return "bad"; }
    let applied = true;
    try { applied = await applyRemote(w.kind, w.id, value, known) !== false; }
    catch { if ((mirror.fails[key] = (mirror.fails[key] || 0) + 1) < 3) return "retry"; applied = false; }
    clear();
    mirror.records[key] = { version: w.version, epoch: w.epoch, hash, stamp: stampOf(w.kind, value), deleted: !!value?.deleted, applied };
    return applied ? "applied" : "skipped";
  }
  const stampOf = (kind, value) => value?.deleted ? "deleted" : kind === "history" ? value.updated : kind === "memory" ? value.text + "|" + value.until : "names";
  async function applyRemote(kind, id, value, known) {
    if (kind === "meta") {
      if (id === "devices" && value?.names && typeof value.names === "object") await put("names", value.names);
      if (id.startsWith("book-") && Array.isArray(value?.lines)) await put("book:" + id.slice(5), value.lines.filter(l => typeof l === "string").slice(0, 4000));
      return true;
    }
    if (kind === "memory") {
      if (value?.deleted || !(value?.until > now())) { await sources.memory.remove(id); return true; }
      await sources.memory.put({ id, text: String(value.text || "").slice(0, 280), until: value.until });
      return true;
    }
    if (kind !== "history" || !UUID.test(id)) return false;
    if (value?.deleted) { await sources.history.remove(id); return true; }
    // (deleted here, changed elsewhere: the deletion goes out next and wins)
    if (((await get("deletes")) || []).some(d => d.kind === "history" && d.id === id)) return true;
    const mine = await sources.history.get(id);
    const ours = mine && (await sources.history.list()).find(t => t.id === id);
    const here = !!(mine && ours && known && ours.updated > (known.stamp ?? -1));
    // Both sides' turns, in order: a copy from elsewhere (perhaps shortened, from a conversation too long for one record)
    // never loses turns this device has. Only a change made here too is sent back.
    if (mine) {
      const seen = new Set(), turns = [];
      for (const t of [...value.turns, ...mine.turns].sort((a, b) => a.at - b.at)) {
        const k = t.at + "\n" + t.prompt;
        if (!seen.has(k)) { seen.add(k); turns.push(t); }
      }
      await sources.history.put({ id, title: value.title, created: value.created, turns, updated: here ? Math.max(now(), value.updated + 1) : value.updated });
    } else await sources.history.put({ id, title: value.title, created: value.created, updated: value.updated, turns: value.turns });
    return true;
  }

  // Each other current member's book against what this device holds, once it has read the whole feed. A member that
  // holds a newer version of a record than this device was given, or the same version with other contents, means the
  // server is holding something back from one of us, or rolling it back.
  async function compare(mirror, latest) {
    const out = [];
    for (const h of latest) {
      const m = mirror.records["meta/" + BOOK(h.by)];
      if (h.book && !(m && m.version >= h.book)) { out.push(h.by); continue; }
      if (!m || m.unopened) continue;
      const lines = (await get("book:" + h.by)) || [];
      if (m.version === h.book && await K.recordsDigest(lines) !== h.digest) { out.push(h.by); continue; }
      for (const line of lines) {
        const e = K.readBookLine(line), key = e.kind + "/" + e.id, mine = mirror.records[key];
        if ((mirror.held[key] || 0) >= e.version) continue;
        if (!mine || mine.version < e.version || (mine.version === e.version && !mine.hash.startsWith(e.hash))) { out.push(h.by); break; }
      }
    }
    return out;
  }
  // This device's book: every record it holds but the books themselves, written when it changes.
  async function writeBook(mirror, state, keys, device) {
    const lines = Object.entries(mirror.records).filter(([key]) => !isBook(key))
      .map(([key, v]) => K.bookLine({ kind: key.slice(0, key.indexOf("/")), id: key.slice(key.indexOf("/") + 1), version: v.version, epoch: v.epoch, hash: v.hash }));
    const digest = await K.recordsDigest(lines), last = await get("book"), key = "meta/" + BOOK(device.id), m = mirror.records[key];
    if (last?.digest === digest && m?.epoch === state.epoch) return;
    const version = Math.max(m?.version || 0, mirror.held[key] || 0) + 1;
    const sealed = await K.sealRecord(keys[state.epoch], marker, "meta", BOOK(device.id), version, { lines });
    if (sealed.length > RECORD_BYTES) return;
    const signed = await K.signWrite(marker, device, { kind: "meta", id: BOOK(device.id), version, epoch: state.epoch, sealed });
    const reply = await request("sync/records", "POST", { records: [{ ...signed, sealed: K.b64(sealed) }] });
    if (!reply.results?.[0]?.ok) return;
    mirror.records[key] = { version, epoch: state.epoch, hash: await K.recordHash(sealed), stamp: "book", applied: true };
    await put("mirror", mirror); await put("book", { version, digest });
  }

  // Push what changed here, what was deleted here, and anything an older epoch sealed, as the next version of each.
  async function push(mirror, state, keys, device) {
    const keysNow = keys[state.epoch], writes = [], deletes = (await get("deletes")) || [];
    const want = (kind, id, value, stamp) => writes.push({ kind, id, value, stamp });
    const old = m => m && m.epoch < state.epoch;
    const gone = (kind, id) => deletes.some(d => d.kind === kind && d.id === id);
    for (const t of await sources.history.list()) {
      const m = mirror.records["history/" + t.id];
      // (one this device can't open yet, from before a removal, is left until another device seals it again)
      if (!UUID.test(t.id) || m?.unopened || gone("history", t.id)) continue;
      if (!m || t.updated > (m.stamp ?? -1) || old(m)) {
        const thread = await sources.history.get(t.id);
        if (thread) want("history", t.id, { v: 1, id: thread.id, title: thread.title, created: thread.created, updated: t.updated, turns: thread.turns }, t.updated);
      }
    }
    for (const f of await sources.memory.list()) {
      const m = mirror.records["memory/" + f.id], stamp = f.text + "|" + f.until;
      if (UUID.test(f.id) && !gone("memory", f.id) && (!m || m.stamp !== stamp || old(m))) want("memory", f.id, { text: f.text, until: f.until }, stamp);
    }
    // Deletions only as you made them: a conversation History let go of, or memories this device lost, stay elsewhere.
    for (const [key, m] of Object.entries(mirror.records)) {
      const [kind, id] = [key.slice(0, key.indexOf("/")), key.slice(key.indexOf("/") + 1)];
      if (m.deleted) { if (old(m)) want(kind, id, { deleted: true }, "deleted"); continue; }
      if ((kind === "memory" || kind === "history") && gone(kind, id)) want(kind, id, { deleted: true }, "deleted");
    }
    const names = (await get("names")) || {}, meta = mirror.records["meta/devices"];
    // (names of removed devices too, so a change can still say who it was about)
    const members = new Set(state.known.keys()), kept = Object.fromEntries(Object.entries(names).filter(([id]) => members.has(id)));
    if (kept[device.id] !== device.name || old(meta) || !meta) want("meta", "devices", { names: { ...kept, [device.id]: device.name } }, "names");
    let pushed = 0, conflicts = 0, full = false, batch = [], size = 0;
    const send = async () => {
      if (!batch.length) return;
      let reply;
      // (at the account's limit, changes to what's already in sync still go; new items wait here)
      try { reply = await request("sync/records", "POST", { records: batch.map(b => b.wire) }); }
      catch (e) { if (e.code !== "sync_full") throw e; full = true; batch = []; size = 0; return; }
      for (const r of reply.results || []) {
        const b = batch.find(x => x.kind === r.kind && x.id === r.id);
        if (!b) continue;
        const key = b.kind + "/" + b.id;
        if (r.ok) {
          mirror.records[key] = { version: b.wire.version, epoch: state.epoch, hash: b.hash, stamp: b.stamp, deleted: b.stamp === "deleted", applied: true };
          delete mirror.held[key]; delete mirror.bad[key];
          if (b.kind === "meta") await put("names", b.value.names);
          pushed++;
        } else conflicts++;
      }
      await put("mirror", mirror);
      batch = []; size = 0;
    };
    writes.sort((a, b) => !mirror.records[a.kind + "/" + a.id] - !mirror.records[b.kind + "/" + b.id]);
    let fresh = false;
    for (const w of writes) {
      // (new items in batches of their own, so a full account never holds back an edit)
      if (!fresh && !mirror.records[w.kind + "/" + w.id]) { fresh = true; await send(); }
      if (full && fresh) break;
      const key = w.kind + "/" + w.id, m = mirror.records[key], version = Math.max(m?.version || 0, mirror.held[key] || 0) + 1;
      let value = w.value, sealed = await K.sealRecord(keysNow, marker, w.kind, w.id, version, value);
      // (a very long conversation syncs its newest turns, marked as shortened so no device drops the others)
      while (sealed.length > RECORD_BYTES && w.kind === "history" && value.turns.length > 1) {
        value = { ...value, cut: true, turns: value.turns.slice(Math.ceil(value.turns.length / 4)) };
        sealed = await K.sealRecord(keysNow, marker, w.kind, w.id, version, value);
      }
      if (sealed.length > RECORD_BYTES) continue;
      const signed = await K.signWrite(marker, device, { kind: w.kind, id: w.id, version, epoch: state.epoch, sealed });
      const wire = { ...signed, sealed: K.b64(sealed) };
      if (batch.length >= BATCH || size + wire.sealed.length > BATCH_BYTES) await send();
      batch.push({ ...w, value, wire, hash: await K.recordHash(sealed) }); size += wire.sealed.length;
    }
    await send();
    const left = deletes.filter(d => mirror.records[d.kind + "/" + d.id] && !mirror.records[d.kind + "/" + d.id].deleted);
    await put("deletes", left);
    return { pushed, conflicts, full };
  }

  return { status, begin, confirm, cancelSetup, recover, pairNew, pairNewStep, pairNewFinish, cancelPairing, waitingDevices, approve, approveStep,
    approveFinish, remove, rename, acknowledge, syncAnyway, startOver, forget, deleted, run, local };
}
