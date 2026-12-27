# Keys and locks, byte for byte

Everything only a person's own devices may open is locked with what's here. Another client can be written from this page;
`test/vectors.json` has a fixed example of each format to check it against, made from this page by a separate program, and
`test/chat-vectors.json` one of each of [Chat's](#chat), by `tools/chat-vectors.mjs`. `test/second-vectors.json` has those of [the second
lock](#the-second-lock), made from this page in Python with OpenSSL's ML-KEM (`tools/second-vectors.py`). The formats never change in place: a new one
gets a new label, and the old one still opens.

## In one picture

```
passkey (WebAuthn PRF) ─┐
recovery key ───────────┤ each opens a wrap:   ┌─ box   the Chat key and what others lock to you (ECDH P-256)
this device's own key ──┤ a locked copy of ──▶ AK ─┤ sign  shows the AK was opened (ECDSA P-256)
someone you trust ──────┘ the account key          ├─ chat  an older Chat key, if it was brought across later
                                                   ├─ ask   Ask's key
                                                   ├─ kem   the second key (ML-KEM-768)
                                                   ├─ was   the AKs, box keys and second keys before this one
                                                   └─ sealed notes
```

The account key (AK) is 32 random bytes made on the device. The server gets wraps, sealed secrets, sealed notes and
public halves. It never gets the AK, a PRF result, a recovery key, a password or a private key.

## Notation

- `‖` joins bytes. `u32(n)` is 4 bytes, big-endian. `utf8("…")` is the text's UTF-8 bytes, with no terminator.
- **b64u** is base64url without padding, with the unused low bits of the last character zero. Every binary value in JSON
  is b64u except inside Gen 1's vaults.
- **ctx(a, b, …)** = `u32(len(utf8(a))) ‖ utf8(a) ‖ u32(len(utf8(b))) ‖ utf8(b) ‖ …`. Numbers are written in decimal with
  no leading zeros. Because each part follows its length, two different lists never give the same bytes.
- **HKDF(ikm, salt, info, n)** is HKDF-SHA-256 (RFC 5869), extract and expand, giving n bytes. `zero32` is 32 zero bytes.
- **LOCK(ikm, salt, c, plain)**: `key = HKDF(ikm, salt, c, 32)`; `iv` = 12 random bytes; `box` = AES-256-GCM(key, iv,
  additional data = c, plain), the ciphertext followed by its 16-byte tag. Opening is the reverse. The context `c` is
  bound twice: it makes the key, and it's the additional data.
- **P-256 public halves** are b64u of the 65-byte uncompressed point `0x04 ‖ x ‖ y` (87 characters). Refuse any other
  length, any other first byte, and a point that isn't on the curve.
- **Private JWK** is `{"kty":"EC","crv":"P-256","x":b64u(32),"y":b64u(32),"d":b64u(32)}`. Read the fields by name; the
  order isn't part of the format, and extra fields are ignored.
- An **epoch** is a whole number from 1 to 4294967295. It names one AK: a new AK takes the next epoch.

### Every label

| Label | Used for |
|---|---|
| `inflite2/wrap` | wraps of the AK, followed by the algorithm's own label |
| `inflite2/prf/1`, `inflite2/recovery/1`, `inflite2/p256/1` | the algorithm (`alg`) of a wrap |
| `inflite2/p256+mlkem768/1` | the same, for a wrap with [the second lock](#the-second-lock) |
| `inflite2/secret/1` | sealed secrets |
| `inflite2/note/1` | sealed notes |
| `inflite2/recovery-hint/1`, `inflite2/recovery-proof/1` | what the server may know about a recovery key |
| `inflite2/opened/1` | signatures showing the AK was opened |
| `inflite2/ask/1` | what a device asking to be let back in settles first |
| `inflite2/words/2` | the two words |
| `inflite2/key-words/1` | the six words for someone's public key |
| `inflite2/renew/1` | what's signed when the AK is replaced |
| `inflite2/join/1` | what's signed when an earlier AK is brought back beside the one in use |
| `inflite2/unsent/1` | what someone hadn't sent from a browser somebody else has signed in to since |
| `inflite2/unsent-file/1` | a piece of a file they hadn't sent from there |
| `inflite2/chat/1` | everything said in Chat, its files, and what's kept there for oneself |
| `inflite2/chat/2` | a message's key, locked to someone with the second lock |
| `inflite2/second/1` | what's signed to put the second key beside an AK that had none |
| `inflite2/self/1` | the second secret of what's locked to oneself |
| `inflite2/chat-list/1` | what a message in a group says of the list it was sealed for |
| `inflite2/chat-safety/1` | the sixty digits |
| `inflight/prf/v1`, `inflight/passkey-vault/v1`, `inflight/vault/v1`, and those under [Gen 1's Chat](#gen-1s-chat) | Gen 1's. Not length-prefixed: plain UTF-8 |

## Wraps

A wrap is JSON: `{ id, kind, for, alg, salt, iv, box, epoch }`, and `created` once the server has kept it. `id` is
`wrp_` and 20 b64u characters (15 random bytes); it isn't bound, being only a name.

`c = ctx("inflite2/wrap", alg, kind, for, epoch)`, `(iv, box) = LOCK(ikm, salt, c, AK)`. `box` is 48 bytes.

| kind | alg | `for` | ikm | salt |
|---|---|---|---|---|
| `passkey` | `inflite2/prf/1` | the credential id, b64u, as `PublicKeyCredential.id` | the 32-byte PRF result | 16 random bytes |
| `recovery` | `inflite2/recovery/1` | the recovery key's hint | `utf8` of the key's 26 characters | 16 random bytes |
| `device` | `inflite2/p256/1` | the device's id | Z (below) | the ephemeral public half, 65 bytes |
| `trusted` | `inflite2/p256/1` | whoever is to open it: that account's id | Z (below) | the ephemeral public half, 65 bytes |
| `device`, `trusted` | `inflite2/p256+mlkem768/1` | as above | [below](#the-second-lock) | below |

**PRF input.** `prf.eval.first` = SHA-256(`utf8("inflight/prf/v1")`) =
`3414d923df9fe9b2cf209dc0e883e3a1acd258bc24a75ca7d104a7c4f32befd0` (hex; `PRF_SALT`). It's Gen 1's, so one prompt gives one result that opens both generations' locks; the
HKDF contexts keep the keys made from it apart.

**P-256.** The locker makes a new ephemeral pair for every wrap. `Z` = ECDH(ephemeral private, recipient public), the
32-byte x coordinate. The opener computes ECDH(its private, `salt` read as a public half). The ephemeral private half is
thrown away at once.

## The second lock

Everything above that's locked with a shared secret, a passkey's, a recovery key's or the AK is AES-256, which a quantum computer isn't
known to help with enough to matter. P-256 is another thing: a large enough one could work out a private half from the public one, and
open what had been copied years before. So what's locked to somebody's P-256 key is locked to an ML-KEM-768 key (FIPS 203) of theirs too, and
**takes both to open**. It's never weaker than P-256 alone, whatever may be found out about ML-KEM or about the library it's from.

An account's second key is `kem`, 64 random bytes: the seed `d ‖ z` that FIPS 203's `ML-KEM.KeyGen_internal` makes both halves from. The public
half, `KEM`, is 1184 bytes. An AK made since there was one has it from the start. Any other is given one by whichever of the person's devices has the key open first, and
it's marked `late`: a P-256 copy of that AK may have been passed on before. It goes there with `proveOpened`'s
signature over `kem:` ‖ epoch ‖ `:` ‖ b64u(SHA-256(`ctx("inflite2/second/1", epoch, iv, box, KEM)`)), so only a device that has the AK open can put one there, and only on that account.
The server takes the first and never another for the same AK. One that won't open shuts nothing else.
Something locked to a device once only, as it signs in or asks to be let back in, uses a pair of each kind that the device makes and throws away.

`Encaps(KEM)` gives `ct`, 1088 bytes, and `K`, 32 bytes. `Decaps` of `ct` gives `K`, or for another key's something else, with no sign of
it: it's then the lock that doesn't open.

**A wrap of the AK.** `salt = E ‖ ct`, 1153 bytes, `E` being the ephemeral public half. `ikm = Z ‖ K`, 64 bytes. With `B` the recipient's
P-256 public half, b64u: `c = ctx("inflite2/wrap", "inflite2/p256+mlkem768/1", kind, for, epoch, B)`, and `(iv, box) = LOCK(ikm, SHA-256(salt), c, AK)`.

**A message's key**, in Chat: [below](#something-said).

Not everybody has one yet, so each copy is locked with what its reader has. A message in a group is safe from this only once everybody in it does.

What this doesn't do:

- **The words and digits people compare are of the P-256 key.** So is what a code on a screen carries. The second key is what the server says it is. A server that lied about it could stop
  something opening, or be left with P-256 alone to break, which is where everybody was before. It couldn't read anything by it.
- **Signatures are P-256 still**, and so are most passkeys. Breaking those takes a quantum computer at the time, and not later with what was copied now, so they can wait for what
  browsers and passkey makers do.
- **What was locked before stays locked as it was**, wherever somebody has a copy.

## The recovery key

26 characters of `0123456789ABCDEFGHJKMNPQRSTVWXYZ` (Crockford base32: no I, L, O or U), printed in fours with dashes:
`XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XX`. The first 25 are random (125 bits); the last checks them.

**Reading one:** apply Unicode NFKC, make it upper case, remove white space, dashes (category Pd) and invisible format
characters (category Cf), then O → 0 and I, L → 1. It must be 26 characters of the alphabet and pass the check. These 26
characters, without dashes, are the ikm above and below.

**Check:** with `v(c)` the character's place in the alphabet (0 to 31), start at `x = 0` and for each character set
`x = 2·x ⊕ v(c)`, where `2·x` is multiplication in GF(32) with polynomial `x⁵ + x² + 1`: `(x << 1) ⊕ (0x25 if x & 16)`,
kept to 5 bits. A right key ends at 0, so the last character is `2·x` of the first 25. It catches any one wrong
character and any two swapped.

- **hint** = HKDF(ikm, zero32, ctx("inflite2/recovery-hint/1"), 5), as 8 characters of the same alphabet, most significant
  bits first, printed `XXXX-XXXX`. It's the wrap's `for`, and how the account is found.
- **proof** = b64u(HKDF(ikm, zero32, ctx("inflite2/recovery-proof/1"), 32)), 43 characters. It's sent once with the new
  wrap as `proof`. The server keeps only SHA-256 of it, never gives it back, and wants it before handing over the wrap.
  The proof doesn't help open the wrap.

## Sealed secrets

`{ name, iv, box, epoch }`, `name` one of `box`, `sign`, `chat`, `ask`, `kem`, `was`.
`c = ctx("inflite2/secret/1", name, epoch)`, `(iv, box) = LOCK(AK, zero32, c, plain)`.

| name | plain |
|---|---|
| `box` | `utf8` of `{"ecdh": <private JWK>}`, the same content as Gen 1's vault |
| `chat` | the same, for a Chat key that isn't `box`: Gen 1's, brought across after `box` was made, or the one in use before the AK was replaced. When it's there, conversations use it; `box` still opens wraps. If it won't open, the rest still do |
| `sign` | `utf8` of `{"ecdsa": <private JWK>}` |
| `ask` | 32 random bytes |
| `kem` | `utf8` of `{"kem": b64u(64), "late"?: true}`: [the second key](#the-second-lock). The server keeps its public half beside it |
| `was` | `utf8` of `{"ak": {"1": b64u(32), …}, "box": [<private JWK>, …], "ask"?: [b64u(32), …], "kem"?: [b64u(64), …]}`: every AK before this one by its epoch, and every `box` before this one, newest first. `ask` is only there after an earlier AK was [brought back](#starting-again-and-bringing-the-earlier-key-back): Ask's keys from before, newest first. `kem` is every second key before this one, newest first |

## Sealed notes

The item's `data.sealed` is b64u of:

| Bytes | |
|---|---|
| 0 | `0x01`, the format |
| 1–4 | `u32(epoch)` |
| 5–20 | salt, 16 random bytes |
| 21–32 | iv |
| 33– | box |

`c = ctx("inflite2/note/1", item id, epoch)`, `(iv, box) = LOCK(AK, salt, c, plain)`.
`plain = u32(n) ‖ json ‖ zeros`, where `json` is n bytes of UTF-8: `{"title": …, "body": …, "checks"?: [{"id","text","done"}]}`.
Zeros fill it to 1024 bytes, or to the next whole 4096 when `4 + n` is over 1024, so its size says little. The whole text
is at most 600,000 characters.

## What wasn't sent from a shared browser

When somebody else signs in to a browser, what the person before hadn't sent stays there for them and never leaves it.
`{ at, wrap, iv, box }`: `k` is 32 random bytes, `wrap` is a `device` wrap of `k` to that account's own public `box`, with the
account's id as `for` and epoch 1, and `c = ctx("inflite2/unsent/1", account)`, `(iv, box) = LOCK(k, zero32, c, plain)`. `plain` is
`utf8` of `{"queue": [[key, change], …], "keys": [[name, value], …]}`. It opens with `box`, or with an older one from `was`.

A file that was waiting to go up is locked in pieces of 4 MB, each by itself, so that it never has to be in memory whole. For each piece there's a
new one-time P-256 pair: `epub` is its public half (65 bytes), `Z` = ECDH(one-time private, `box`),
`c = ctx("inflite2/unsent-file/1", account, file id, n, of)`, with `n` counted from 0, `(iv, sealed) = LOCK(Z, epub, c, piece)`, and what's kept is
`epub ‖ iv ‖ sealed`. Its name, its kind and where it was going are locked as above, with `plain` being `utf8` of that as JSON. What can still be seen
on the device is whose it is, by the account's id, when it was locked, and about how big it is.

## Showing the AK was opened

`sig` = b64u of the 64-byte ECDSA P-256, SHA-256 signature (`r ‖ s`, each 32 bytes, not DER) by `sign` over
`ctx("inflite2/opened/1", text)`. For `recover.passkey`, `text` is the recovery's id, so each signature is good for one
recovery only. For `passkey.start`, it's `passkey:` and the id of the sign-in that's asking, so it's good for that sign-in only. It
stands in place of confirming only on a device that another one let in, and only while no passkey on the account opens the AK.

## The two words

Someone locked out reads two words to a person they trust, who types them in. The words show that the helper's device and the
asking device hold the same one-time key, whatever passed the messages between them. Two words are 20 bits, which is enough
only because neither side can be shown to anyone before the other is settled:

1. The **asking** device makes a one-time pair, whose public half is `key`, and 32 random bytes, `nonce` (b64u). It sends only
   `commit = b64u(SHA-256(ctx("inflite2/ask/1", key, nonce)))`.
2. The **helper's** device gets every `commit` waiting in that person's name, keeps them, and only then makes its own 32
   random bytes, `part` (b64u), and sends it.
3. The asking device takes the first `part` it's given, and no other, and only then sends `key` and `nonce`.
4. The helper's device believes a `key` and `nonce` only if they give a `commit` it was holding before it made its `part`.
5. Each works out `h = SHA-256(ctx("inflite2/words/2", key, nonce, part))`, and shows, or checks, two words.

The first 10 bits of `h` pick one word of the 1,024 in `src/words.ts` (counted from 0), the next 10 the other. Written with one
space between. A new request makes a new pair and a new `nonce`, and a new answer makes a new `part`: none is used twice. The
helper's device holds at most 50 requests at once, and goes on only with one whose words are those it was told. Whoever's asking
also says whom they're asking, and only helpers of that name are given the `commit`. The helper's own name is shown with the words.

## The six words for a key

`h = SHA-256(ctx("inflite2/key-words/1", account id, that account's box in b64u))`, and six words from its first 60 bits, as
above. Someone sees their own in Settings. Whoever's about to lock something to them compares them, unless Chat has the same
key pinned already. They're longer than the two because a public key stays as it is.

## Replacing the account key

For when someone else may have it. A device with the AK open does it, and nothing else can:

- A new AK at the next epoch, with new `box`, `sign` and `kem`. `chat` is the Chat key in use, locked again, so conversations go on
  and no friend sees a new key. `ask` is locked again too. `was` holds the AK and `box` being replaced, and all before them.
- **The new AK is never locked with an old one**, or with anything an old one opens. It has new wraps only: the passkey that
  was just used, and a new recovery key. Every other wrap goes. Other devices open it with their passkey or the recovery key.
- `proof` is the signature (below) by the **old** `sign` over the text `renew:` ‖ from ‖ `:` ‖ b64u(SHA-256(`ctx("inflite2/renew/1",
  from, keys.box, keys.sign, chat, others, number of sealed, …, number of wraps, …)`)), where `others` is 1 or 0; each sealed
  secret, in the order of their names, adds name, iv, box, epoch; each wrap, in the order of their ids, adds id, kind, for, alg,
  salt, iv, box, epoch, proof, with an empty string for what it hasn't got. With a second key, `kem` and the new one's public half come last, and then `was` and the old one's, if it had one.
  The server
  refuses it if there's one that isn't said: another device may have put it there since, and what's locked to it would never open again. One that won't open is said to be `lost`, and doesn't stop anything. It's the same for `join`.
- Afterwards each sealed note is opened with the AK for its own epoch (bytes 1–4), from `was` when it's an older one, and locked
  again with the new one. Until that's done both open. A device goes on doing it whenever it has the key open, so it can stop anywhere.
- A device that holds an older AK than the account's epoch seals nothing with it, and forgets it, unless that one has been put
  aside (below): then it keeps its own copy for as long as the server does.

What the old AK had locked and someone has already copied stays open to them. The Chat key isn't changed by this.

## Starting again, and bringing the earlier key back

Someone who's let back in with nothing that opens their AK may start again with a new one, made as when joining but at the next
epoch. They couldn't open the old one, so nothing says they're who they say but how they got in. So the old one isn't thrown
away: its public halves, wraps and sealed secrets are put aside for 30 days, as they were, and still open with whatever opened
them. Nothing done with the new AK alone can end that. What others had locked to the old `box` can't be opened meanwhile, and doesn't
count as a way back for them.

**It was them.** A device with both AKs open puts into the present `was`, beside what's there: the earlier AK by its epoch; the
earlier Chat key, its `box`, and every `box` in its own `was`; and the earlier `ask`, with any in its own `was`. `sealed` changes in
nothing else. Then older notes, messages and helpers' wraps open as they do after a replacement, and notes are locked again in the
same way. `proofs.now` and `proofs.then` are signatures (above) by the present and the earlier `sign` over one text, `join:` ‖ then ‖
`:` ‖ now ‖ `:` ‖ b64u(SHA-256(`ctx("inflite2/join/1", then, now, was.iv, was.box, from.iv, from.box)`)), with the public half of the earlier key's second key after them when it has one. `then` and `now` are the two
epochs, `was` is the new one, and `from` the one it's made from, with two empty strings if there was none. The server checks `from` is
what it has, so nothing that was put there meanwhile is lost. What was put aside then goes, its recovery key with it.

**It wasn't them.** The earlier AK is replaced, as above and signed by the earlier `sign`, with two differences: `from` is the earlier
epoch, and the new one takes the epoch after the **present** one. An epoch never names two AKs, or a sealed note couldn't say which it
takes. The present AK is put aside in its turn, but its recovery key gets nobody in.

**Signed out, with only the earlier recovery key:** as with any recovery key, with the earlier wrap, sealed secrets and `sign`. The new
passkey's wrap holds the earlier AK, and is kept with it, until whoever it is has said which of the two it was.

## Gen 1's vaults (only ever opened)

A vault is a JSON string `{"v":1,"iv":…,"d":…}`, both **standard base64 with padding**. AES-256-GCM, additional data
`utf8("inflight/vault/v1")`, `d` is ciphertext then tag, plain is `utf8` of `{"ecdh": <private JWK>}`. The key is one of:

- **Passkey:** HKDF(PRF result, zero32, `utf8("inflight/passkey-vault/v1")`, 32).
- **Password, salt starting `a2:`:** the first 32 of 64 bytes of Argon2id (version 0x13) of `utf8(NFKC(password))`, with
  the 16 bytes that are b64u after `a2:` as salt, 65536 KiB, 3 passes, 1 lane. (The other 32 are what Gen 1's server
  checks. They're never made into a key here.)
- **Password, any other salt:** the first 32 of 64 bytes of PBKDF2-SHA-256, 600,000 rounds, salt b64u.

Gen 1's public key is `{"kty":"EC","crv":"P-256","x":…,"y":…}`: the same x and y as `keys.box`.

## How they're used together

- **Joining:** new AK, `wrapPasskey`, `newKeys`, and, once the person has written it down, `wrapRecovery`. A device also
  keeps its own copy: a `oneTimePair` in IndexedDB and a `device` wrap to it, `for` the device's id.
- **Signing in by QR:** the new device makes a `oneTimePair`; the phone locks the AK to it, kind `device`, `for` the QR's id.
- **Recovery key:** the hint finds the account, the proof gets the wrap, the key opens it. Then `proveOpened` with the
  recovery's id, and a `passkey` wrap for the new passkey. An earlier one, [put aside](#starting-again-and-bringing-the-earlier-key-back), is found in the same way.
- **Someone you trust:** they hold a `trusted` wrap `for` their account id, locked to their `keys.box`. To help, they open
  it, with an older `box` from `was` if it was locked to that, and lock the AK again to the asking device's one-time key, kind
  `device`, `for` the recovery's id. They keep the epoch of the wrap they opened. If the account's been used in the last week,
  the server gives that to the asking device a day later, and any of the account's own devices can stop it before then.
  Before the asking device makes a passkey it shows who helped, and whose account it is: its name, the spaces it's in and when it
  joined. Two people may go by one name, so nothing goes on until the person has said it's theirs. If it isn't, that's over, what
  was locked for the device is deleted, the account's owner sees that it happened and is asked to replace their key, and that helper isn't
  asked for that account again.
- **From Gen 1:** `gen1.openVault` gives the old Chat key, and `newKeys` takes it, so `box` is that key and every old
  conversation opens. If the vault can't be opened yet, `newKeys` makes a new `box`, and `lockChat` brings the old key
  across later. Until then conversations have no key here: Gen 1's public key for the account isn't `keys.box`.

## What to check

A lock says what it's for. It can't say these, so whoever calls has to:

- **Whose public key it is.** `wrapTo` locks to the key it's given. For a trusted person, compare `keys.of`'s `box` with
  the key already pinned for them in Chat. If it isn't that one, or there's none, have the two people compare `keyWords`
  first. It can differ honestly: their Chat key may have come from Gen 1, or their account key been replaced. `wrapTo` says
  which key it locked to (`pub`), and the server refuses one that person has replaced since. For someone asking to be let
  back in, follow "The two words" exactly, and take nothing in it from the server's answer unchecked. For a QR sign-in, the
  code on the screen carries the new device's key in its fragment, and the phone uses it only if `signin.qr.look` gives
  the same one.
- **Who locked it.** Anyone with a public key can lock something to it. After `openTo`, `openKeys` has to open the
  account's sealed secrets with the same AK before the AK is used for anything new.
- **How old it is.** The server could give back an earlier version of a note, secret or wrap. The epoch is bound, so an
  old lock can't pass for a new one, but within one epoch only the item's version says which is latest.
- **That it was opened at all.** A failure says `wrong_key` for a wrong key, a changed lock and a lock meant for
  something else alike.

Rules for any client: never log or send an AK, PRF result, recovery key, password or private JWK; never write one to
storage (a device's own copy is a `device` wrap to a key that can't be taken out of IndexedDB); show a recovery key once.

## Chat

What's said is locked on the writer's device to each person in the chat, and opened on theirs. The service keeps letters it can't
read, and who wrote them, to whom, when, and how long they are. Someone's **Chat key** is the P-256 pair conversations use: `chat`
when there is one, or `box`. `A` is the writer's public half and `B` that of the person it's locked to, both b64u.

### Something said

`k` is 32 random bytes, new every time. `parts` says what it is and where it belongs: `kind, chat, id, n`, and for a `mark` one
more, the id of the message it's on.

- `c = ctx("inflite2/chat/1", "body", parts…, A)`, `(iv, box) = LOCK(k, zero32, c, plain)`, and `body = b64u(iv ‖ box)`.
- For each person, the writer too: `Z` = ECDH(their two keys), `salt` = 16 random bytes,
  `c = ctx("inflite2/chat/1", "wrap", parts…, A, B, b64u(SHA-256(iv ‖ box of the body)))`, `(iv, box) = LOCK(Z, salt, c, k)`, and
  `wrap = b64u(salt ‖ iv ‖ box)`, 76 bytes.
- For someone who has [a second key](#the-second-lock), `(ct, K) = Encaps(KEM)`, `h = b64u(SHA-256(ct))`, `ikm = Z ‖ K`,
  `c = ctx("inflite2/chat/2", "wrap", parts…, A, B, b64u(SHA-256(iv ‖ box of the body)), h)`, `(iv, box) = LOCK(ikm, salt, c, k)`, and
  `wrap = b64u(2 ‖ ct ‖ salt ‖ iv ‖ box)`, 1165 bytes, the 2 being one byte. A device may use one `ct` and `K` again for the same reader for as long as it's
  open: `salt` is new every time, and so is the key made from it.
- For the writer, when they have one, nothing has to be sent: `K = HKDF(kem, zero32, ctx("inflite2/self/1"), 32)`, `h` is `self`, and `wrap = b64u(3 ‖ salt ‖ iv ‖ box)`, 77 bytes.

| `kind` | | `id` | `n` |
|---|---|---|---|
| `said` | something said now | the message's | 0, then one more for each edit |
| `later` | something locked to go at a time to come, and still that once it's gone. An edit of it is a `said` | the message's | 0 |
| `mark` | an emoji, or an answer | the mark's own | 0 |
| `join` | a group's list (below) | the message's | the list's own number, the same as inside it |

`plain` is `utf8` of a JSON object, filled out with a field `z` of spaces to 1024, 4096 or 8192 bytes and then to the next whole
4096. A body is at most 48,000 bytes locked, and a mark 3,000. Whoever opens one drops `z`, leaves alone a field it doesn't know,
and says it's from a newer InFlite if `v` is over 1.

A reported message goes with its `k`. The service opens the body it has with it, so what it reads is what was sent. `k` opens that
body only.

### A file

`k` is 32 random bytes, sent inside the message. `c = ctx("inflite2/chat/1", "file", chat, file)`, `(iv, box) = LOCK(k, zero32, c,
plain)`, and what's kept is `iv ‖ box`. `plain = u32(n) ‖ bytes ‖ zeros`, to the next whole 16384.

### What's kept for oneself

The keys someone trusts (`keys`), each group's list (`list:` and the chat's id) and drafts (`draft:` and the chat's id): a body and
one wrap, as above, with `parts` = `"kept", "me", name, version` and `A = B`, their own Chat key. It's kept as b64u of the wrap's 76
bytes ‖ the body's; or, for a draft, of the 77 with the second lock. (`keys` and `list:` stay as they were: they're public halves and accounts' names, and a page
from before would put its own in place of one it couldn't open.) `version` is the one it will be: one more than the one it's made from.

### The sixty digits

`h = SHA-512(ctx("inflite2/chat-safety/1", the lower key, the higher))`, by the order of their characters. Twelve groups: for each five bytes of `h`
from the first, that number (big-endian) modulo 100,000, in five digits. Both people see the same. A check is about the key, so it
still stands when the number for the same key is made another way.

They aren't words because words would be too few. Eight are 80 bits, and whoever could swap both people's keys may choose freely for
each, so needs only two that meet, about 2^40 tries. Sixty digits need about 2^100.

### Who's in a group

The service says who's in a group, and a device doesn't take its word for it.

1. **Each device holds the list it trusts**: `{ n, all: [{ account, key }] }`, kept as `list:` so that it's the same on all of someone's
   devices, where the higher `n` wins. It seals to the people in that list, by the keys in it, and to nobody else.
2. **Every change is a whole new list**, sealed as a `join` to everyone who's in it afterwards by whoever makes the change:
   `{ v: 1, n, add?, out?, all }`, with `n` one more than before. A new group's is 1. `add` and `out` are for showing what happened; `all` is what
   counts. The service takes only the next number, so of two changes at once the second is made again.
3. **A device takes a list** (`takeList`) if it opens, its `n` is higher than the one held, and the key it was sealed with is in the one held. A
   key in it that was never trusted for that person has to be checked first. A list whose number has been passed changes nothing, so an old "joined" never
   brings back someone who's been taken out.
4. **Someone who's just been added** holds none. They start from a list sealed by a person they already chat with, or by themselves on
   another device. Someone who leaves keeps the number, with nobody in it, and starts from a higher one if they're added again.
5. **Without a seal a list only gets shorter** (`takeBare`). Someone who deletes their account can't seal anything, so the service says they've
   left, with the next `n`. In the same way it says someone's key has changed, and the new one goes into a device's list once its
   person has agreed to it. Nothing unsealed ever adds, and one that isn't the very next number waits for those before it.
6. **Every message in a group says which list it was sealed for**, inside its body: `list: { n, h }`, with
   `h` = b64u(SHA-256(`ctx("inflite2/chat-list/1", chat, n, keys…)`)), the keys of everyone in it in the order of their characters. The device that opens it
   compares both with what it holds at that place in the chat, and looks that whoever wrote it is in that list too (`listAgrees`), as the service can
   work out `h` as well as anyone. If any of it differs, or there's no `list`, it asks again once for what it may have missed, and if it still differs it
   sends nothing more and says so. What was locked to go later, and edits, were each sealed at another time, so only their writer is looked for. What
   came from Gen 1 isn't compared.

`h` is over keys and not accounts, because a friend who comes across from Gen 1 later has another account here and the same key. Until then they're
`old_` and their Gen 1 id. In a list from before, that's the person who has that id now, if the key is one that was trusted for them.

### What holds

- Only the devices of people in a chat read its messages, files, reactions and drafts. Once they all have a second key, that's so for whoever keeps a copy until there's a quantum computer too.
- The service can't change a message, move it to another chat, pass it off as someone else's or as another kind, put a mark on another
  message, or give people different bodies. Nor can anyone else in the group.
- Someone new can't read what came before, nor someone who's been taken out what comes after, even if the service lists them again.
- Nor can anything someone locks after they've been taken out be passed off as said since, even if the service passes it on.
- Nobody can prove to anyone else who wrote something: nothing is signed, and whoever a message was locked to could have made it.

### What doesn't

- **No forward secrecy.** Someone who gets a person's Chat key can open everything that was locked to it. It's the other side of a new
  device having the whole history. With an earlier key of theirs and the service's help, they could also pass something off as said back then.
- **The service still knows** who talks to whom, when, roughly how much, who's named or answered, and a group's name and picture.
- **When** something was said, and in what order, is the service's word. So is when something locked to go later went. With its help someone
  who's been taken out could still put something among what was said while they were in it, or change what they'd said then.
- **Whoever writes something**, with a program of their own, may have it say different things to different people, as they could by writing to each apart.
- **It can keep something back**, show an older edit or an earlier mark to a device that never saw the newer one, or give a device that's new
  an older copy of what's kept.
- **In a group**, a service that lies could hide from someone that a person's been taken out. What that someone says before the next message or change
  reaches them still goes to the person taken out; then their device finds out, stops and says so. And it could hide from everybody that someone left by
  themselves, or deleted their account, since nobody else's device knows. Taking someone out isn't like that: the device that did it knows.

### What a caller has to check

- **Whose key it is.** `openSaid` says a message was written by whoever has the key `from`, and no more. Use only a key this device trusts for the
  person it's said to be from, now or before, and never one because it came with the message.
- **That it may be sealed to.** Each key in a group's list has to be the one trusted for that person now. A device that's behind may hold an earlier one.
- **That whoever wrote it was in the group then.** `openSaid` opens what anyone locked to you, with a key you trust. `listAgrees` sees to it for what's said; a mark
  by someone who isn't in the list at its place is left out.
- **What people are called now.** A list from before a friend came across has their older account in it, and the service takes only the new one: put
  it right after each list that's taken, before sealing to it. `takeBare` finds them by their key when it's their new account that goes.
- **That a list is the one the note said**: the note's own number is `n` in the `join`'s `parts`, and it has to be in the list too. `openSaid` sees to both.
- **That the inside is what it should be.** It was written on someone else's device: read it field by field, and draw it as text.

## Gen 1's Chat

Opened for good, so that nothing said there is lost. It's sealed only to put back what was said here, if everyone goes back. All
values are standard base64 with padding, JSON is what `JSON.stringify` gives, and accounts are Gen 1's ids.

- **`base`** = HKDF's input key from ECDH(the two people's keys).
- **Between two people**: `{"v":2,"s":salt,"iv":…,"d":…}`. The key is HKDF(base, 16-byte salt, `utf8("inflight/msg/v1")`, 32), the additional data
  `utf8("inflight/v2|" ‖ type ‖ "|" ‖ id ‖ "|" ‖ from ‖ "|" ‖ to)`, and `type` one of `msg`, `react`, `wrap`, `via`, `note`, `pins`, `draft`. The older `"v":1` has
  `inflight/v1|id|from|to`.
- **In a group**: a body `{"v":2,"iv":…,"d":…}` under 32 random bytes, additional data `inflight/group/v2|type|id|from|group` (`msg` or
  `react`), and for each person a `wrap` as above, whose plain is `{"k": the key, "h": base64(SHA-256(utf8(body)))}`. **The body has to have the hash `h`**, or
  anyone in the group could have put another in its place. The older `"v":1` has `inflight/group/v1|id|from|group`, and only it may come without an `h`.
- **A photo, file or recording**: ciphertext and tag, under the 32-byte `k` and `iv` that are in the message, additional data `inflight/photo/v1|id`
  or `inflight/voice/v1|id`.
- **Its sixty digits**: SHA-512 of `utf8(x ‖ "." ‖ y ‖ "|" ‖ x ‖ "." ‖ y)`, the two keys in the order of the people's ids, cut up as above.
