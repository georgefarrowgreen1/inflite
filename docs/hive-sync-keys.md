# Hive sync keys (design for Hive 10.0)

Status: design v3, built and tested for keys, the log and recovery (`hive/roof/local-sync-keys.js`, `src/hive-sync.js`,
`tests/hive-sync-keys.test.mjs`, `tests/hive-sync.test.mjs`), and since Hive 10.1.1 for records: History and memory
(`hive/roof/local-sync.js`, `tests/hive-sync-engine.test.mjs`; see "Records"). v1 and v2 were each reviewed on their own
(see "Review" at the end); v3 answers both.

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
- **Records** (Hive 10.1.1; see "Records" below): kind, id, version, epoch, the sealed value, the writer and its
  signature, and the feed revision it was written at.

## Records

Hive 10.1.1 syncs History (one record per conversation) and memory (one per fact), and a `meta/devices` record of
device names. The personal index isn't synced: each device rebuilds it from synced History and the apps.

- **Sealed** under the epoch's record key for that kind, with additional data
  `inflite hive sync record v1/<owner marker>/<kind>/<id>/<version>/<epoch>`, so a value can't be moved to another
  account, kind, id, version or epoch. Deletions are sealed tombstones.
- **Signed** by the writing device's A over `(owner marker, kind, id, version, epoch, hash of the sealed bytes, writer)`
  (`signWrite`, `verifyWrite`). The server takes a write only from a current member at the current epoch, as version
  previous + 1 (compare-and-swap per record), and only if the log hasn't changed since it checked the writer (the insert
  is conditioned on the account's seq and epoch). Each accepted write gets the next feed revision. Devices apply a write
  only from a **current** member: a removed device keeps the keys it had, so with the server's help it could otherwise
  still write under an old epoch. A validly signed version from a former member is noted (`held`), reported, and never
  applied; this device's next write of that record goes past it.
- **Rollback and swaps.** Each device keeps the version, epoch and hash of every record it has applied, and refuses a
  version not higher than the one it has. A record that fails to verify or open is skipped and counted as a problem
  until a valid version replaces it. A record this device couldn't save is tried again on the next pass (three times).
- **Held back records: books.** Each device writes its book, a `meta/book-<device id>` record only it may write,
  listing every record it holds (kind, id, version, epoch and the start of its hash), whenever that changes. Its signed
  head names the book's version and the digest of its lines (`bookLine`, `recordsDigest`). After reading the whole feed,
  a device compares each other current member's latest head and book with what it holds: a head naming a book version
  it wasn't given, a book whose digest doesn't match its head, or a record a member holds at a newer version (or the
  same version with other contents) means the server is holding something back from one of them. The device reads the
  feed again from the start once, and if it's still behind it stops sending until it isn't. Feed revisions are the
  server's own numbering and are only a cursor; nothing trusts them. This takes the place of the manifest this design
  first planned. What the server can still do, with a removed device's help, is keep one record's newest version from a
  device by serving the removed device's signed version in its place; it isn't applied, and is reported.
- **Removal.** Before removing a device, the remover reads the feed once more for what that device last wrote. After a
  new epoch, devices seal again, as the next version, every record they hold that an older epoch sealed, and write their
  book under the new epoch. One they can't open yet is left for another device. A removed device's own book stays.
- **Merges and deletions.** On a conflict a device pulls and tries again (twice a pass). A conversation from another
  device is merged with this device's copy as the union of their turns (by time and prompt), so a shortened copy never
  loses turns; only a change made here too is sent back. A conversation is deleted everywhere only when it was deleted
  in History, never when a device's History lets it go. A memory is deleted everywhere only when you forget it; one that
  runs out is removed by each device on its own, and one a device lost stays on the others.
- **When a device holds back.** A device doesn't send while it has log changes not yet acknowledged (shown as "Was that
  you?"), while heads or books disagree, while it hasn't read the whole feed, or while a member hasn't posted a head
  within 14 days, unless the person chose to sync anyway (7 days). It still posts its head, so the others find out. A
  member's log that forks from this device's, or runs past it, stops records being applied too. Sync pauses while "Keep
  conversations on this device" is off.
- **Limits:** a sealed record is at most 256 KB (a longer conversation syncs its newest turns, marked as shortened);
  3,000 records an account, counting only new records, so an edit always fits (at the limit, new items wait on the
  device and the settings say so); writes 10 at a time, new items in batches of their own; the feed pages at 40 records
  or 3 MB. Deleted items' markers count towards the 3,000 until Start over.

## The server

Routes under `/hive/api/sync`, each needing the account marker header. Hive's D1 keeps them in `hive_sync_accounts`,
`hive_sync_log`, `hive_sync_grants`, `hive_sync_heads` and `hive_sync_pairings` (migration 0017), and records in
`hive_sync_records` and `hive_sync_revs` (migration 0018).

| Route | What it does |
|---|---|
| `GET /sync` | `off`, `claimed`, or the account: S, wrapped recovery keys, sealed genesis, the log, the current epoch's grants and the heads. |
| `POST /sync/claim` | After a fresh identity check, holds sync for one device for 15 minutes. |
| `POST /sync/start` | With the claim: the genesis entry, grants for the device and the recovery identity, and the recovery values. |
| `POST /sync/append` | `{base, entries, grants}`: compare-and-swap on the log's length. A new epoch must grant every member in the same change; replacing the recovery identity needs a fresh identity check. |
| `POST /sync/head` | A member's signed head; the newest from each member is kept. |
| `POST /sync/pairs`, `GET /sync/pairs[/id]`, `POST /sync/pairs/<id>/member`, `.../reveal`, `DELETE /sync/pairs/<id>` | The pairing steps above; each lasts 10 minutes, at most three at once. |
| `GET /sync/records?after=<rev>` | The records written after a feed revision, oldest first, a page at a time. |
| `POST /sync/records` | `{records}`: up to 10 signed writes, each as the next version of its record; each succeeds or loses on its own. |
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
- Records, through the real routes (`tests/hive-sync-engine.test.mjs`): History and memory reach a second device and
  merge; deletions follow; no plaintext reaches the server; removal moves records to the new epoch; a swapped or
  rolled-back record is refused and reported; Start over.
- The settings screens across two browser profiles (`tests/hive-ui-browser.test.cjs`): turning on, pairing, History
  arriving, removal and joining again with R.
- Still to do: the same flows in Safari on a real iPhone (non-extractable P-256 keys in IndexedDB and PKCS #8 unwrap).
  **Check this device for sync** runs them there.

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

### 10.1 (records)

Reviewed on its own before release. Each finding, and what changed:

1. Encoding a record of more than about 100 KB overflowed the stack and would have stopped a device syncing for good:
   `b64` now works in 32 KB slices (tested to 250 KB).
2. Devices accepted writes from any former member, so a removed device, with the server's help, could still write under
   an old epoch, and the re-seal would then pass the write on as a current member's: only current members' writes are
   applied now, and records aren't applied while the log forks or runs ahead.
3. The server's membership check and its write were separate steps, so a removal could commit between them: the write
   is now conditioned on the log being the one checked.
4. A shortened copy of a long conversation replaced the full one on other devices: copies are merged by turn now.
5. The record limit counted edits as new records, so a full account couldn't save an edit: only new records count, and
   new items wait on the device.
6. Comparing digests only at the same feed revision let the server, which numbers the feed, hide a held-back record:
   books replace that comparison, record by record.
7. A device that lost its memories would have deleted them everywhere: only memories you forget are.
8. A record a device failed to save was marked as seen and never tried again: it's tried again on the next pass.

