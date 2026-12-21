# Keys and locks, byte for byte

Everything only a person's own devices may open is locked with what's here. Another client can be written from this page;
`test/vectors.json` has a fixed example of each format to check it against, made from this page by a separate program. The formats never change in place: a new one
gets a new label, and the old one still opens.

## In one picture

```
passkey (WebAuthn PRF) ─┐
recovery key ───────────┤ each opens a wrap:   ┌─ box   the Chat key and what others lock to you (ECDH P-256)
this device's own key ──┤ a locked copy of ──▶ AK ─┤ sign  shows the AK was opened (ECDSA P-256)
someone you trust ──────┘ the account key          ├─ chat  an older Chat key, if it was brought across later
                                                   ├─ ask   Ask's key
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
| `inflite2/secret/1` | sealed secrets |
| `inflite2/note/1` | sealed notes |
| `inflite2/recovery-hint/1`, `inflite2/recovery-proof/1` | what the server may know about a recovery key |
| `inflite2/opened/1` | signatures showing the AK was opened |
| `inflite2/words/1` | the two words |
| `inflight/prf/v1`, `inflight/passkey-vault/v1`, `inflight/vault/v1` | Gen 1's. Not length-prefixed: plain UTF-8 |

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

**PRF input.** `prf.eval.first` = SHA-256(`utf8("inflight/prf/v1")`) =
`3414d923df9fe9b2cf209dc0e883e3a1acd258bc24a75ca7d104a7c4f32befd0` (hex; `PRF_SALT`). It's Gen 1's, so one prompt gives one result that opens both generations' locks; the
HKDF contexts keep the keys made from it apart.

**P-256.** The locker makes a new ephemeral pair for every wrap. `Z` = ECDH(ephemeral private, recipient public), the
32-byte x coordinate. The opener computes ECDH(its private, `salt` read as a public half). The ephemeral private half is
thrown away at once.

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

`{ name, iv, box, epoch }`, `name` one of `box`, `sign`, `chat`, `ask`.
`c = ctx("inflite2/secret/1", name, epoch)`, `(iv, box) = LOCK(AK, zero32, c, plain)`.

| name | plain |
|---|---|
| `box` | `utf8` of `{"ecdh": <private JWK>}`, the same content as Gen 1's vault |
| `chat` | the same, for a Gen 1 Chat key brought across after `box` was made. When it's there, conversations use it; `box` still opens wraps |
| `sign` | `utf8` of `{"ecdsa": <private JWK>}` |
| `ask` | 32 random bytes |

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

## Showing the AK was opened

`sig` = b64u of the 64-byte ECDSA P-256, SHA-256 signature (`r ‖ s`, each 32 bytes, not DER) by `sign` over
`ctx("inflite2/opened/1", text)`. For `recover.passkey`, `text` is the recovery's id, so each signature is good for one
recovery only.

## The two words

`h = SHA-256(ctx("inflite2/words/1", recovery id, one-time public key in b64u))`. The first 10 bits of `h` pick one word
of the 1,024 in `src/words.ts` (counted from 0), the next 10 the other. Written with one space between.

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
  recovery's id, and a `passkey` wrap for the new passkey.
- **Someone you trust:** they hold a `trusted` wrap `for` their account id, locked to their `keys.box`. To help, they open
  it and lock the AK again to the asking device's one-time key, kind `device`, `for` the recovery's id. They keep the
  epoch of the wrap they opened.
- **From Gen 1:** `gen1.openVault` gives the old Chat key, and `newKeys` takes it, so `box` is that key and every old
  conversation opens. If the vault can't be opened yet, `newKeys` makes a new `box`, and `lockChat` brings the old key
  across later. Until then conversations have no key here: Gen 1's public key for the account isn't `keys.box`.

## What to check

A lock says what it's for. It can't say these, so whoever calls has to:

- **Whose public key it is.** `wrapTo` locks to the key it's given. For a trusted person, compare `keys.of`'s `box` with
  the key already pinned for them in Chat, and stop if it changed. For someone asking to be let back in, both people
  compare `askWords`, each worked out on their own device and never copied from the server's answer. For a QR sign-in, the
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
