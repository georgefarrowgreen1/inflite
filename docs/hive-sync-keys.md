# Hive sync keys (design for Hive 10.0)

Status: design v3, built and tested for keys, the log and recovery (`hive/roof/local-sync-keys.js`, `src/hive-sync.js`,
`tests/hive-sync-keys.test.mjs`, `tests/hive-sync.test.mjs`). Nothing sends History, memory or the index anywhere yet.
v1 and v2 were each reviewed on their own (see "Review" at the end); v3 answers both.

Hive 10.0 syncs a person's History, memory and personal index between their own devices (iPhone, iPad, Mac) through
Hive's D1 database, as ciphertext only. This is the key design the [roadmap](hive-roadmap.md) asks to be reviewed on its
own, and the recovery flow that is tested before any data syncs.

## Goals

1. **The server never holds a key** that opens synced data, and **can't choose one**: it can't give a device a key of
   its own, add a device, swap the recovery key, or undo a removal for a device that has seen it. Working with a removed
   device it can try to keep a device on an old log or a fork; the signed heads below expose that within a set time.
2. **Each device keeps its own secrets** in the browser, non-extractable, and never sends them.
3. **A recovery key the person keeps** restores sync on a new device when no other device is at hand, and can be replaced.
4. **Losing every device and the recovery key loses the synced data**, and the person is told so before turning sync on.
5. **A removed device can't read anything written after its removal**, even with the server's help.
6. Only Web Crypto, and every step works in Safari 26 on iPhone.

Non-goals: protecting against a compromised device while it's in use; hiding sizes, counts and times from the server;
sharing between accounts. A server that serves altered JavaScript can read anything the page can (true of every web app;
limited by Hive's strict CSP, Subresource Integrity on the shell and the service worker's sealed file list).

## Keys

| Key | What it is | Where it lives |
|---|---|---|
| **Account sync key** K (per epoch) | 32 random bytes. Everything synced is sealed with keys derived from it. | Only on the person's devices. Raw only while being granted, then dropped. |
| **Device keys** | Two P-256 pairs made on the device: E for receiving grants (ECDH), A for signing the log (ECDSA). | Private: non-extractable in the device's IndexedDB. Public: in the log. |
| **Recovery key** R | 160 random bits, shown once as 32 Crockford base32 characters in 8 groups of 4, then 2 check characters: 5 bits of SHA-256 of "inflite hive recovery check v2" ‖ R, then one that makes x ↦ 2x + d over GF(32) (x⁵ + x² + 1) end at zero over all 34. The second catches every single mistyped character and every swap of two neighbours, check characters included. Read forgivingly: any case, spaces and dashes ignored, O as 0, I and L as 1, U as V. | With the person. Never stored by Hive. |
| **Recovery identity** | Two P-256 pairs like a device's (E_Q, A_Q). | Public: in the log. Private: on the server only wrapped under R. |
| **Recovery salt** S | 32 random bytes. | Server. |

Every derivation is HKDF-SHA-256. Every label, info and additional data is ASCII parts joined by `/`; each part is a
fixed label, lower-case hex or a decimal number, so none contains `/` and the joining is unambiguous. Every sealed
value starts with a format byte (1 = AES-GCM-256, 96-bit random IV): `format ‖ iv ‖ ciphertext`.

- From K for epoch e, with salt `inflite hive sync v1/<owner marker>/<e>`: `seal/history`, `seal/memory`, `seal/index`
  (AES-GCM, non-extractable) and `commit` (HMAC-SHA-256). The owner marker is the 32-hex account marker Hive already uses.
- From R, with salt S and info `inflite hive sync recovery v1/<owner marker>`: an AES-GCM key that wraps the recovery
  identity's private keys (`unwrapKey`, PKCS #8, so they come back non-extractable) and seals the log's genesis hash.

## The log

The person's devices, the recovery identity and each epoch are kept as an append-only **log**, a hash chain of signed
entries, stored on the server in the clear (it holds public keys, device ids, times and K commitments, never a key):

```
entry = { v:1, seq, prev: <hash of entry seq-1, or none>, at, by: <member id>, kind, ... }
hash  = SHA-256("inflite hive sync log v1/<owner marker>\n" ‖ canonical JSON of the entry)
```

The hash covers the signed bytes, not the signature: an ECDSA signature has two spellings that both verify, so a hash
over it would let the server give devices different heads for the same log. Each kind allows only its own fields,
`at` is an integer, an entry is at most 2,048 bytes, and every public key in the log must import as a point on P-256.

- `genesis` (seq 1, signed by the first device): members = that device and the recovery identity, epoch 1, `commit`.
- `add` (a device): its id, E and A public keys, signed by a member. The only kind the recovery identity can sign.
- `remove` (a device), always with `epoch` = the next epoch and its `commit`.
- `recovery` (the recovery identity replaced), with a new epoch and `commit`.
- `rotate` (a new epoch on request), with `commit`.

`commit` = HMAC(commit key of K for that epoch, `inflite hive sync commit v1/<owner marker>/<epoch>`). It reveals nothing
about K, but **a device accepts a K only if its commit matches the signed entry that started that epoch**.

**Checking a log:** each entry's `prev` is the hash of the one before; `seq` goes up by one; each entry is signed by a
member in the state after the entry before it (a removed device can't sign); epochs only go up; the genesis hash is the
one the device trusts. Device names aren't in the log: they're in a small record sealed under K (`seal/memory`, id
`devices`), so the server never sees them.

**Where trust comes from.** A device trusts a genesis hash because it made it (the first device), because it opened it
with R (sealed under R's key, so only someone with R could have made that blob), or because a member showed it to the
person on another screen (approval, below). Each device keeps the highest `seq` and head hash it has checked, and refuses
a log that's shorter or forks from it.

**Signed heads.** That alone doesn't stop a server working with a removed device: it can hold the `remove` back from a
device that hasn't seen it, or serve a fork the removed device signed from before its removal. So each member signs its
head, `{by, seq, head, epoch, at}`, each time it checks the log, and the server keeps the newest from each current member.
Before writing, a device checks every other member's head: one that disagrees with its own log at the same `seq` is a
fork; one past its log means entries are being held back; and a member with no head in the last 14 days hasn't
confirmed. In any of those cases the device says so ("Mac hasn't confirmed since 3 Dec") and doesn't write until it
clears or the person says to. A fork that removes an honest device is seen by that device, which is still on the real
log and finds the others' heads disagree or missing. Membership changes another device made since this one last looked
are shown to the person before it writes again (`changesSince`), so a removal nobody made on purpose is noticed.

The log holds up to 2,000 entries; a signed checkpoint that later checks can start from comes with data sync.

## What's stored on the server

- **Account:** owner, S, the recovery identity's two private keys wrapped under R, the genesis hash sealed under R, and
  a version counter for compare-and-swap.
- **The log** (entries and signatures).
- **Grants:** for each member and epoch, K for that member's E (or E_Q), as ECIES: a fresh ephemeral P-256 key for every
  grant, HKDF(shared secret, salt = ephemeral public ‖ recipient public, info = `inflite hive sync grant v1/<owner
  marker>/<recipient id or recovery>/<epoch>`), AES-GCM with that info as additional data. A grant isn't trusted for what
  it is: the K inside it is accepted only if it matches the epoch's commit in the log. Each device also keeps its own
  grants locally, so the server can't withhold them.
- **Device heads:** each member's latest checked head, signed with its A (above). Only current members' are kept.
- Grants of a superseded epoch are deleted when a new epoch starts.
- **Records** (10.0's data sync, after this step): collection, id, version, epoch, sealed value. Additional data
  `inflite hive sync record v1/<owner marker>/<collection>/<id>/<version>/<epoch>`. Deletions are sealed tombstones.
  The additional data stops a value being moved, not replayed, so data sync must also: keep the highest version each
  device has seen per record and refuse lower ones; and add a manifest of `(collection, id, version, hash)` sealed and
  MACed under K, whose hash goes in each signed head, so a record held back or rolled back within an epoch is noticed.

## Flows

### Turning on sync (the first device)

1. The person turns on sync in Hive settings. Hive confirms the account (the fresh identity check used for other
   account changes) and explains: "If you lose all your devices and this recovery key, your synced history can't be
   recovered, by you or by InFlite."
2. **Claim first:** the device asks the server to claim sync for the account (compare-and-swap from none; held for 15
   minutes). If another device holds the claim or sync exists, this device joins instead. A device that already has
   sync state never starts again because the server says there's none; it asks the person first ("Start over").
3. The device makes its keys, K for epoch 1, R, S and the recovery identity, and the genesis entry.
4. Hive shows R once, with Copy and Save, and a warning that on Apple devices Copy reaches other devices through
   Universal Clipboard and a saved file may go to iCloud Drive. **To go on, the person types back two of its groups**,
   chosen at random. Only then is anything sent.
5. One request: S, the wrapped recovery keys, the sealed genesis hash, the genesis entry, the grants for the device and
   the recovery identity, and the sealed device names. Then R and the raw keys are dropped.

### A new device, with the recovery key

1. The new device makes its keys. The person types R; the check characters catch a typo locally.
2. The device fetches S, the wrapped recovery keys, the sealed genesis hash, the log and the recovery identity's grant.
   It opens the genesis hash and the recovery keys with R (a wrong R fails AES-GCM and opens nothing), checks the log
   from genesis, opens K from the grant, and checks K against the current epoch's commit.
3. It shows the log's last change ("Last change: Mac removed, 3 Dec") so the person can see the server didn't serve an
   old one, appends an `add` entry for itself signed by the recovery identity, writes its own grant, and drops R and the
   recovery keys.

### A new device, approved from another device

Both screens show words made so that neither the server nor either device can choose them alone:

1. The new device N makes its keys and a random nonce nN, and posts a commitment
   `c = SHA-256("inflite hive sync pair commit v2/<owner marker>\n" ‖ nN ‖ N's id ‖ N's public keys)`.
2. The approving device M (a member) posts its own nonce nM and the current head hash h.
3. N reveals nN, its id and its public keys; the server and M each check them against c (`checkReveal`).
4. Each computes ten words from `SHA-256("inflite hive sync pair v2/<owner marker>/<h>\n" ‖ nM ‖ nN ‖ N's id ‖ N's
   public keys)`, one byte, one word, from a fixed list of 256: six for the first check, four for the second.
5. N shows the six; on M, the person **picks them from three choices**. Only then does M append an `add` entry for N
   and grant K. M then shows the four; on N, the person picks them from three, and only then does N accept the log, and
   only if it contains h.

The other two choices are near misses, the real words with one or two changed, so matching only the first word isn't
enough.

The commitment means the server can't pick nN after seeing nM, so a server trying to sit between them has one guess at
48 bits against M (32 against N). Picking from three choices means the person must look at the other screen.

### Removing a device

On any member, the person removes a device: Hive makes K for the next epoch and, in one compare-and-swap request,
appends a `remove` entry (with the new commit), grants the new K to each remaining member and the recovery identity, and
re-seals every record under the new epoch with a sealed manifest of `(collection, id, version, hash)`. After that,
devices refuse records of an older epoch that aren't in the manifest. The removed device can no longer sign entries,
gets no grant for the new epoch, and its requests are refused. If two devices change the log at once, one wins the
compare-and-swap; the other drops its new K, reads the new log and tries again.

### Replacing the recovery key

On a member, after the fresh identity check: a new R, S and recovery identity (shown and confirmed as at setup), a
`recovery` entry with a new epoch, grants and re-sealing as for a removal. The old wrapped recovery keys are deleted.

### Losing everything

If every device is gone and R is lost, nothing can be opened. **Start over** (fresh identity check, then a confirmation
naming what's lost) deletes the account's sync on the server; sync can be turned on again with a new R.

## Safari's storage

Safari can delete a site's IndexedDB after 7 days of browsing without a visit unless the web app is on the Home Screen,
and private windows keep nothing. Hive calls `navigator.storage.persist()`, suggests adding Hive to the Home Screen
before turning sync on, notices when its device keys are gone ("This device needs to be approved again") and marks a
device that hasn't been seen for 30 days.

## The server

Routes under `/hive/api/sync`, each needing the account marker header. Hive's D1 keeps them in `hive_sync_accounts`,
`hive_sync_log`, `hive_sync_grants`, `hive_sync_heads` and `hive_sync_pairings` (migration 0017).

| Route | What it does |
|---|---|
| `GET /sync` | `off`, `claimed`, or the account: S, wrapped recovery keys, sealed genesis, the log, the current epoch's grants and the heads. |
| `POST /sync/claim` | After a fresh identity check, holds sync for one device for 15 minutes. |
| `POST /sync/start` | With the claim: the genesis entry, grants for the device and the recovery identity, and the recovery values. |
| `POST /sync/append` | `{base, entries, grants}`: compare-and-swap on the log's length. A new epoch must grant every member in the same change; replacing the recovery identity needs a fresh identity check. |
| `POST /sync/head` | A member's signed head; the newest from each member is kept. |
| `POST /sync/pairs`, `GET /sync/pairs[/id]`, `POST /sync/pairs/<id>/member`, `.../reveal`, `DELETE /sync/pairs/<id>` | The pairing steps above; each lasts 10 minutes, at most three at once. |
| `POST /sync/reset` | `{confirm: "start over"}` and a fresh identity check: deletes the account's sync. |

The server checks every entry with the same code the devices run, so a stolen session alone, without a member's signing
key, can't add a device, undo a removal or post a head. Devices don't rely on that: they check everything again.

## What the server can and can't do

- It **can** see sizes, counts, times, device ids and public keys; refuse service; delete data; and, with a removed
  device's help, serve a stale log or a fork. That is noticed within 14 days by the signed heads (sooner on any device
  whose members are in use), and a device restored with R shows the last change and asks before going on if it's old.
- It **can't** give a device a K of its own (the commit in the signed log won't match), add a member or swap the
  recovery identity (entries must be signed by a member, from a genesis the device trusts), undo a removal for a device
  that has seen it, read device names, or move a sealed value to another account, collection, id, version or epoch.
- A **removed device with the server's help** can still read what it already had, and can't sign or open anything after.

## Tests before any data syncs

- Setup, then R on a second device, gives the same K; a wrong or mistyped R opens nothing.
- R is never stored or sent.
- A grant with a K the log didn't commit to is refused; an entry not signed by a member, a broken chain, a shorter log
  or a fork from the device's head is refused; a removed device can't append.
- Pairing words match on both sides, and change with either nonce, the keys or the head.
- Every sealed value fails to open if its account, kind, id, version or epoch changes.
- Through the real routes and D1 (`tests/hive-sync.test.mjs`): claim, start, join with R, pairing, removal, heads and
  start over; R isn't in any table; the server refuses unsigned, edited and non-member entries and heads; the
  compare-and-swap loses cleanly; a held-back or forked log is exposed by heads.
- Still to do before data syncs: the same flows in Safari on an iPhone (non-extractable P-256 keys in IndexedDB and
  PKCS #8 unwrap), and in the settings screens, across two browser profiles.

## Review

### v1

v1 was reviewed on its own before any code depended on it. Its findings, and what v2 does:

1. Grants were unauthenticated, so the server could hand devices a K of its own: K is now accepted only against a
   commit in a log signed by members, anchored at a genesis the device trusts.
2. Approval authenticated only the new device: pairing now authenticates both, with commit-then-reveal words.
3. A removed device and the server could undo a removal: entries are signed and chained, a removed device can't sign,
   and devices refuse a shorter or forked log.
4. Records could be rolled back or forged under an old epoch: versions are in the additional data, deletions are
   tombstones, and an epoch change re-seals everything with a manifest.
5. Newly approved devices couldn't read older epochs: everything is re-sealed into the current one.
6. People skim word checks: the approver picks the words from three choices.
7. The recovery key couldn't be replaced: it can now.
8. Safari evicts storage: covered above.
9. Races on the first device and on rotation: claim before showing R; compare-and-swap with retry; no restart without asking.
10. Formats were underspecified: format bytes, canonical labels, the grant's additional data.
11. Recovery keys are unwrapped non-extractable, and devices keep their own grants.
12. Device names were on the server in the clear: they're now sealed.

### v2

v2 and its code were reviewed on their own, with attacks written as tests. Its findings, and what v3 does:

1. A device that hadn't seen a removal could be kept on the old K by withholding the `remove`, or moved to a fork the
   removed device signed: signed heads, the 14-day confirmation rule, `changesSince`, and old grants deleted.
2. ECDSA signatures can be re-spelled, so heads over signatures could differ for the same log: the hash covers only the
   signed bytes (tested with a re-spelled signature).
3. Records could be replayed within an epoch: a per-device high-water mark and a MACed manifest in the heads are now
   required of data sync, before it ships.
4. Decoy words were unrelated, so matching the first word was enough: decoys are near misses, and both screens pick.
5. N's id wasn't bound by pairing, and the reveal check was the caller's: the id and account are in the commitment and
   the words, and `checkReveal` is used by the server and the member.
6. Inputs: bytes must be bytes; points must be on the curve; base64 has one spelling; entries allow only their own
   fields, an integer `at`, and at most 2,048 bytes.
7. The log could fill for good at 400 entries: 2,000, with a checkpoint to come with data sync.
8. About 1 in 1,024 single-character typos passed the hash check: the GF(32) check character catches all of them, and
   every swap of neighbours (tested exhaustively).
9. The recovery identity could remove every device: it can now only add one, and every change is shown on the others.

What the review found sound: the log checks, genesis anchoring, domain separation, accepting K only against its
commit, the grants' ECIES, the recovery key's size and wrapping, `joinByPairing` at a matched head, and record binding.
