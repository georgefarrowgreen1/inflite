// The first generation’s own tests of these files, word for word but for where they are and who’s in them.
// Hive 10.0: the sync keys (docs/hive-sync-keys.md, v2) and the recovery flow, tested before any data syncs.
import test from "node:test";
import assert from "node:assert/strict";
import * as keys from "../roof/local-sync-keys.js";

const marker = "0123456789abcdef0123456789abcdef", other = "fedcba9876543210fedcba9876543210";
const device = async () => ({ id: keys.newId(), ...(await keys.newMemberKeys()) });
// (the server: it keeps what it's sent, and appends what members send)
const serverFrom = setup => ({ salt: setup.upload.salt, recoveryE: setup.upload.recoveryE, recoveryA: setup.upload.recoveryA,
  genesis: setup.upload.genesis, log: [...setup.upload.log], grants: [...setup.upload.grants] });
const apply = (account, upload) => {
  assert.equal(upload.base, account.log.length, "compare-and-swap on the log's length");
  return { ...account, log: [...account.log, ...upload.entries], grants: [...account.grants.filter(g => !upload.grants.some(n => n.to === g.to && n.epoch === g.epoch)), ...upload.grants] };
};
const same = async (a, b) => {
  const sealed = await keys.sealRecord(a, marker, "history", "thread-1", 3, { title: "Lisbon trip" });
  assert.deepEqual(await keys.openRecord(b, marker, "history", "thread-1", 3, sealed), { title: "Lisbon trip" });
};

test("the recovery key reads back however it's typed, and catches a typo", async () => {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  const text = await keys.recoveryText(bytes);
  assert.match(text, /^([0-9A-HJKMNP-TV-Z]{4}-){8}[0-9A-HJKMNP-TV-Z]{2}$/);
  assert.deepEqual(await keys.parseRecovery(text), bytes);
  assert.deepEqual(await keys.parseRecovery(text.toLowerCase().replace(/-/g, " ")), bytes);
  assert.deepEqual(await keys.parseRecovery(text.replace(/0/g, "O").replace(/1/g, "l")), bytes);
  // Every one-character typo and every swap of two neighbours is caught, check characters included.
  const plain = text.replace(/-/g, ""), ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  let passed = 0, tried = 0;
  for (let i = 0; i < plain.length; i++) {
    for (const c of ALPHABET) if (c !== plain[i]) { tried++; await keys.parseRecovery(plain.slice(0, i) + c + plain.slice(i + 1)).then(() => passed++, () => {}); }
    if (i + 1 < plain.length && plain[i] !== plain[i + 1]) { tried++; await keys.parseRecovery(plain.slice(0, i) + plain[i + 1] + plain[i] + plain.slice(i + 2)).then(() => passed++, () => {}); }
  }
  assert.equal(passed, 0, "no typo of one character, or swap, gets through (" + tried + " tried)");
  await assert.rejects(keys.parseRecovery(text.slice(0, -3)), /mistyped/);
  await assert.rejects(keys.parseRecovery("x".repeat(200)), /mistyped/);
});

test("turning on sync, then the recovery key on a new device, gives the same K and a checked log", async () => {
  const phone = await device(), mac = await device();
  const setup = await keys.startSync({ marker, device: phone, at: 1000 });
  const sent = JSON.stringify(setup.upload, (k, v) => v instanceof Uint8Array ? Buffer.from(v).toString("hex") : v);
  assert.ok(!sent.includes(setup.text) && !sent.toLowerCase().includes(setup.text.replace(/-/g, "").toLowerCase()), "R is never sent");
  let account = serverFrom(setup);
  const again = await keys.openAsMember({ marker, device: phone, account, trust: setup.trust });
  await same(setup.keys, again.keys);
  const join = await keys.joinWithRecovery({ marker, device: mac, text: setup.text.toLowerCase(), account, at: 2000 });
  await same(setup.keys, join.keys);
  assert.deepEqual(join.last, { seq: 1, kind: "genesis", by: phone.id, at: 1000, id: null }, "it shows the log's last change");
  account = apply(account, join.upload);
  const macAgain = await keys.openAsMember({ marker, device: mac, account, trust: join.trust });
  await same(setup.keys, macAgain.keys);
  assert.deepEqual([...macAgain.state.members.keys()].sort(), [phone.id, mac.id, "recovery"].sort());
  // The phone sees the Mac, and checks the longer log from what it trusted.
  assert.equal((await keys.openAsMember({ marker, device: phone, account, trust: setup.trust })).state.seq, 2);
});

test("a wrong recovery key, account, grant or epoch opens nothing", async () => {
  const phone = await device(), mac = await device();
  const setup = await keys.startSync({ marker, device: phone });
  const account = serverFrom(setup);
  const wrong = await keys.recoveryText(crypto.getRandomValues(new Uint8Array(20)));
  await assert.rejects(keys.joinWithRecovery({ marker, device: mac, text: wrong, account }), /refused/);
  await assert.rejects(keys.joinWithRecovery({ marker: other, device: mac, text: setup.text, account }), /refused/);
  await assert.rejects(keys.openAsMember({ marker, device: { ...mac, id: phone.id }, account, trust: setup.trust }), /removed/);
  const grant = setup.upload.grants[0].grant;
  await assert.rejects(keys.openGrant(grant, phone.e, phone.ePublic, { marker, to: phone.id, epoch: 2 }), /refused/);
  await assert.rejects(keys.openGrant(grant, mac.e, mac.ePublic, { marker, to: phone.id, epoch: 1 }), /refused/);
});

test("the server can't hand a device a key of its own, or forge, shorten or fork the log", async () => {
  const phone = await device(), mac = await device(), server = await device();
  const setup = await keys.startSync({ marker, device: phone });
  const account = serverFrom(setup);
  // A grant with a K the log never committed to (anyone can write a grant to a public key).
  const chosen = crypto.getRandomValues(new Uint8Array(32));
  const forged = { ...account, grants: account.grants.map(g => ({ ...g, grant: keys.grantKey(chosen, g.to === "recovery" ? keys.unb64(setup.state.members.get("recovery").e) : phone.ePublic, { marker, to: g.to, epoch: 1 }) })) };
  for (const g of forged.grants) g.grant = await g.grant;
  await assert.rejects(keys.openAsMember({ marker, device: phone, account: forged, trust: setup.trust }), /refused/);
  await assert.rejects(keys.joinWithRecovery({ marker, device: mac, text: setup.text, account: forged }), /refused/);
  // An "add" the server signed itself, and one from a whole new genesis of its own.
  const fake = await keys.appendEntry(marker, setup.state, { kind: "add", member: { id: server.id, e: keys.b64(server.ePublic), a: keys.b64(server.aPublic) } }, { id: phone.id, a: server.a });
  await assert.rejects(keys.openAsMember({ marker, device: phone, account: { ...account, log: [...account.log, fake] }, trust: setup.trust }), /refused/);
  const rival = await keys.startSync({ marker, device: server });
  await assert.rejects(keys.openAsMember({ marker, device: phone, account: { ...account, log: rival.upload.log }, trust: setup.trust }), /refused/);
  await assert.rejects(keys.joinWithRecovery({ marker, device: mac, text: setup.text, account: { ...account, log: rival.upload.log } }), /refused/);
  // A changed entry, and a log shorter than the device has seen.
  const join = await keys.joinWithRecovery({ marker, device: mac, text: setup.text, account });
  const longer = apply(account, join.upload);
  const edited = structuredClone(longer.log); edited[1].entry.at += 1;
  await assert.rejects(keys.openAsMember({ marker, device: phone, account: { ...longer, log: edited }, trust: setup.trust }), /refused/);
  await assert.rejects(keys.openAsMember({ marker, device: mac, account, trust: join.trust }), /rollback|removed/);
});

test("pairing words agree on both screens, and change if anything between them does", async () => {
  const n = await device(), memberNonce = keys.newNonce(), deviceNonce = keys.newNonce(), head = "a".repeat(64);
  const commit = await keys.pairCommit(marker, deviceNonce, n);
  assert.ok(await keys.checkReveal(marker, commit, deviceNonce, n));
  for (const [m, nonce, k] of [[marker, keys.newNonce(), n], [other, deviceNonce, n], [marker, deviceNonce, { ...n, id: keys.newId() }], [marker, deviceNonce, { ...n, ePublic: (await device()).ePublic }]])
    assert.equal(await keys.checkReveal(m, commit, nonce, k), false, "the account, nonce, id and keys are all in the commitment");
  const words = await keys.pairWords(marker, { memberNonce, deviceNonce, device: n, head });
  assert.equal(words.first.length, 6);
  assert.equal(words.second.length, 4);
  assert.ok([...words.first, ...words.second].every(w => keys.WORDS.includes(w)));
  for (const change of [{ memberNonce: keys.newNonce() }, { deviceNonce: keys.newNonce() }, { head: "b".repeat(64) }, { device: { ...n, ePublic: (await device()).ePublic } }, { device: { ...n, id: keys.newId() } }])
    assert.notDeepEqual(await keys.pairWords(marker, { memberNonce, deviceNonce, device: n, head, ...change }), words);
  // Values that aren't bytes are refused, not read as zeros.
  await assert.rejects(keys.pairWords(marker, { memberNonce: "x".repeat(16), deviceNonce, device: n, head }), /invalid/);
  // The two other choices are near misses: a person can't match on the first word alone.
  let sameFirst = 0;
  for (let i = 0; i < 300; i++) {
    const choices = keys.wordChoices(words.first);
    assert.equal(choices.length, 3);
    assert.equal(choices.filter(c => c.join() === words.first.join()).length, 1);
    for (const c of choices) {
      const differ = c.filter((w, j) => w !== words.first[j]).length;
      assert.ok(c === words.first || (differ >= 1 && differ <= 2));
      if (c !== words.first && c[0] === words.first[0]) sameFirst++;
    }
  }
  assert.ok(sameFirst > 300, "most near misses share the first word (" + sameFirst + "/600)");
});

test("a re-spelled signature doesn't change the log's head", async () => {
  const N = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551n;
  const maul = sig => {
    const b = keys.unb64(sig), s = BigInt("0x" + Buffer.from(b.subarray(32)).toString("hex"));
    return keys.b64(new Uint8Array([...b.subarray(0, 32), ...Buffer.from((N - s).toString(16).padStart(64, "0"), "hex")]));
  };
  const phone = await device(), ipad = await device();
  const setup = await keys.startSync({ marker, device: phone });
  let account = serverFrom(setup);
  const ok = await keys.approveDevice({ marker, device: phone, account, trust: setup.trust, pending: ipad });
  account = apply(account, ok.upload);
  const mauled = { ...account, log: [account.log[0], { ...account.log[1], sig: maul(account.log[1].sig) }] };
  const ipadJoin = await keys.joinByPairing({ marker, device: ipad, account: mauled, head: setup.trust.head });
  assert.equal(ipadJoin.trust.head, ok.trust.head);
  assert.equal((await keys.openAsMember({ marker, device: phone, account: mauled, trust: ok.trust })).state.head, ok.trust.head);
});

test("signed heads expose a log held back from a device, or a fork made with a removed device", async () => {
  const phone = await device(), mac = await device(), ipad = await device(), now = 1e12;
  const setup = await keys.startSync({ marker, device: phone, at: now });
  let account = serverFrom(setup);
  const a1 = await keys.approveDevice({ marker, device: phone, account, trust: setup.trust, pending: mac, at: now }); account = apply(account, a1.upload);
  const a2 = await keys.approveDevice({ marker, device: phone, account, trust: a1.trust, pending: ipad, at: now }); account = apply(account, a2.upload);
  const ipadOpen = await keys.joinByPairing({ marker, device: ipad, account, head: a2.trust.head });
  const removed = await keys.removeDevice({ marker, device: phone, account, trust: a2.trust, remove: mac.id, at: now });
  const real = apply(account, removed.upload);
  const phoneHead = await keys.signHead(marker, removed.state, phone, now);
  // Held back: the server serves the iPad the log before the removal, but the phone's head is past it.
  const stale = await keys.openAsMember({ marker, device: ipad, account, trust: ipadOpen.trust });
  const macHead = await keys.signHead(marker, stale.state, mac, now);
  const heldBack = await keys.checkHeads(marker, stale.state, [phoneHead, macHead], { self: ipad.id, now });
  assert.deepEqual(heldBack.ahead, [phone.id]);
  assert.equal(heldBack.ok, false);
  // ...and if the phone's head is held back too, the phone hasn't confirmed: the iPad doesn't write.
  const quiet = await keys.checkHeads(marker, stale.state, [macHead], { self: ipad.id, now });
  assert.deepEqual(quiet.unconfirmed, [phone.id]);
  assert.equal(quiet.ok, false);
  // A fork the removed Mac signs, removing the phone: the phone's head disagrees at the same seq.
  const forkState = await keys.checkLog(marker, account.log, { genesis: setup.trust.genesis });
  const forkKeys = await keys.epochKeys(crypto.getRandomValues(new Uint8Array(32)), marker, 2);
  const evil = await keys.appendEntry(marker, forkState, { kind: "remove", id: phone.id, epoch: 2, commit: forkKeys.commit }, mac, now);
  const forked = await keys.checkLog(marker, [...account.log, evil], { genesis: setup.trust.genesis });
  // On the fork the phone isn't a member, so the iPad can't count on the phone's head; but the phone, on the real log,
  // sees the iPad's head disagree (or, if the server holds it back, sees the iPad hasn't confirmed) and stops writing.
  const ipadForkHead = await keys.signHead(marker, forked, ipad, now);
  const onPhone = await keys.checkHeads(marker, removed.state, [ipadForkHead], { self: phone.id, now });
  assert.deepEqual(onPhone.fork, [ipad.id]);
  assert.deepEqual((await keys.checkHeads(marker, removed.state, [], { self: phone.id, now })).unconfirmed, [ipad.id]);
  // The iPad also shows the person the change it didn't make before writing again.
  assert.deepEqual(keys.changesSince(forked, ipadOpen.state.seq, ipad.id).map(c => [c.kind, c.by, c.id]), [["remove", mac.id, phone.id]]);
  // Honest heads, all recent: fine. A forged head (wrong key) is ignored.
  const ipadNow = await keys.openAsMember({ marker, device: ipad, account: real, trust: ipadOpen.trust });
  assert.equal((await keys.checkHeads(marker, ipadNow.state, [phoneHead], { self: ipad.id, now })).ok, true);
  const forged = { ...phoneHead, at: now + 1 };
  assert.deepEqual((await keys.checkHeads(marker, ipadNow.state, [forged], { self: ipad.id, now })).unconfirmed, [phone.id]);
  assert.deepEqual((await keys.checkHeads(marker, ipadNow.state, [phoneHead], { self: ipad.id, now: now + 15 * 864e5 })).unconfirmed, [phone.id]);
});

test("the log refuses entries with extra fields, bad points or a recovery key doing more than adding", async () => {
  const phone = await device(), mac = await device();
  const setup = await keys.startSync({ marker, device: phone });
  const state = setup.state, log = setup.upload.log, genesis = setup.trust.genesis;
  const extra = await keys.appendEntry(marker, state, { kind: "add", member: { id: mac.id, e: keys.b64(mac.ePublic), a: keys.b64(mac.aPublic) }, note: "x".repeat(10) }, phone);
  await assert.rejects(keys.checkLog(marker, [...log, extra], { genesis }), /refused/);
  const off = new Uint8Array(65); off[0] = 4; off[64] = 1;
  const offCurve = await keys.appendEntry(marker, state, { kind: "add", member: { id: mac.id, e: keys.b64(off), a: keys.b64(mac.aPublic) } }, phone);
  await assert.rejects(keys.checkLog(marker, [...log, offCurve], { genesis }), /refused/);
  const huge = await keys.appendEntry(marker, state, { kind: "add", member: { id: mac.id, e: keys.b64(mac.ePublic), a: "A".repeat(4000) } }, phone);
  await assert.rejects(keys.checkLog(marker, [...log, huge], { genesis }), /refused/);
  // With R, someone can add a device, but can't remove one directly.
  const q = await keys.joinWithRecovery({ marker, device: mac, text: setup.text, account: serverFrom(setup) });
  assert.equal(q.upload.entries[0].entry.by, "recovery");
  // (a "remove" signed with the recovery identity: the recovery key pair isn't exposed, so sign with a fake one under its id)
  const fakeRecovery = await device();
  const byRecovery = await keys.appendEntry(marker, state, { kind: "rotate", epoch: 2, commit: "a".repeat(64) }, { id: "recovery", a: fakeRecovery.a });
  await assert.rejects(keys.checkLog(marker, [...log, byRecovery], { genesis }), /refused/);
  // Base64 has one spelling.
  assert.throws(() => keys.unb64("AB"), /refused/);
  assert.deepEqual(keys.unb64("AA"), new Uint8Array([0]));
});

test("a device approved from another one joins at the head the person matched", async () => {
  const phone = await device(), ipad = await device();
  const setup = await keys.startSync({ marker, device: phone });
  let account = serverFrom(setup);
  const approved = await keys.approveDevice({ marker, device: phone, account, trust: setup.trust, pending: { id: ipad.id, ePublic: ipad.ePublic, aPublic: ipad.aPublic } });
  account = apply(account, approved.upload);
  const joined = await keys.joinByPairing({ marker, device: ipad, account, head: setup.trust.head });
  await same(setup.keys, joined.keys);
  // A head the person never saw: refused.
  await assert.rejects(keys.joinByPairing({ marker, device: ipad, account, head: "c".repeat(64) }), /refused/);
});

test("removing a device moves to a new epoch it can't open, and recovery still can", async () => {
  const phone = await device(), mac = await device(), newer = await device();
  const setup = await keys.startSync({ marker, device: phone });
  let account = serverFrom(setup);
  const join = await keys.joinWithRecovery({ marker, device: mac, text: setup.text, account });
  account = apply(account, join.upload);
  const removed = await keys.removeDevice({ marker, device: phone, account, trust: setup.trust, remove: mac.id });
  assert.deepEqual(removed.upload.grants.map(g => g.to).sort(), [phone.id, "recovery"].sort(), "no grant for the removed device");
  account = apply(account, removed.upload);
  assert.equal(removed.state.epoch, 2);
  await assert.rejects(keys.openAsMember({ marker, device: mac, account, trust: join.trust }), /removed/);
  // The removed Mac can't sign its way back in.
  const back = await keys.appendEntry(marker, removed.state, { kind: "add", member: { id: keys.newId(), e: keys.b64(newer.ePublic), a: keys.b64(newer.aPublic) } }, { id: mac.id, a: mac.a });
  await assert.rejects(keys.openAsMember({ marker, device: phone, account: { ...account, log: [...account.log, back] }, trust: removed.trust }), /refused/);
  // The phone and a new device with R share the new epoch's K; it isn't the old one.
  const phoneNow = await keys.openAsMember({ marker, device: phone, account, trust: removed.trust });
  const restored = await keys.joinWithRecovery({ marker, device: newer, text: setup.text, account });
  await same(phoneNow.keys, restored.keys);
  assert.equal(restored.last.kind, "remove");
  const old = await keys.sealRecord(setup.keys, marker, "memory", "m", 1, { x: 1 });
  await assert.rejects(keys.openRecord(phoneNow.keys, marker, "memory", "m", 1, old), /refused/);
});

test("a sealed record opens only where it was sealed", async () => {
  const setup = await keys.startSync({ marker, device: await device() });
  const sealed = await keys.sealRecord(setup.keys, marker, "memory", "m1", 4, { text: "I prefer aisle seats" });
  assert.ok(!Buffer.from(sealed).toString("latin1").includes("aisle"));
  assert.deepEqual(await keys.openRecord(setup.keys, marker, "memory", "m1", 4, sealed), { text: "I prefer aisle seats" });
  for (const [kind, id, version, m] of [["memory", "m2", 4, marker], ["history", "m1", 4, marker], ["memory", "m1", 3, marker], ["memory", "m1", 4, other]])
    await assert.rejects(keys.openRecord(setup.keys, m, kind, id, version, sealed), /refused|invalid/);
  const flipped = sealed.slice(); flipped[20] ^= 1;
  await assert.rejects(keys.openRecord(setup.keys, marker, "memory", "m1", 4, flipped), /refused/);
});

test("the readiness check runs every step on this device and sends nothing", async () => {
  let cleared = false;
  const store = { async put(v) { return structuredClone(v); }, async clear() { cleared = true; } };
  const sent = [];
  const saved = globalThis.fetch;
  globalThis.fetch = (...args) => { sent.push(args); throw Error("no network"); };
  try {
    const result = await keys.readinessCheck({ store });
    assert.equal(result.ok, true, JSON.stringify(result.steps));
    assert.deepEqual(result.steps.map(s => s.name), ["keys", "recovery", "devices"]);
    assert.ok(cleared, "the throwaway keys are deleted");
    assert.equal(sent.length, 0);
    // A browser that hands keys back extractable (or not at all) isn't ready.
    const leaky = await keys.readinessCheck({ store: { async put() { return { ...(await keys.newMemberKeys(true)), id: keys.newId() }; } } });
    assert.equal(leaky.ok, false);
    assert.deepEqual(leaky.steps, [{ name: "keys", ok: false }]);
  } finally { globalThis.fetch = saved; }
});
