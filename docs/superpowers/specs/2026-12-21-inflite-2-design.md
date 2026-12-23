# InFlite 2: the design

Approved 21 December 2026: "Build InFlite Gen 2 exactly as shown, use your design as the design system."
What was shown is the proposal page (https://claude.ai/artifact/EgZzPA9iByAjEDZ2scANNM, private to its owner). This is that page as decisions a builder can work from.

## Why
Gen 1 put twelve apps in one window. InFlite 2 is one product for your day, shared with your people. It is for the owner and an invited circle, and everyone invited gets the whole product.

**Goals.** Four places instead of an app grid. One set of records. One sign-in with nothing to remember. One kind of connector. One typed API, live by default. One design system. Built beside Gen 1 on the same data, one stage at a time.
**Not goals.** Public sign-up, billing, a cloud model for Hive, a rewrite of Fitness's engines or Astra's 3D ride screen.
**It has failed if** it needs a second unlock for Chat, a member sees less than the owner, an automatic change can't be undone, a sealed thing is readable by the server, or Gen 1 breaks while both run.

## Approaches considered
1. *Tidy Gen 1*: safest, but keeps the app grid, single-owner Mail and two repositories.
2. **New spine, old apps (chosen)**: identity, shared records and the four places first; apps move onto them; both run on the same data until 2 wins. Costs two shells for a while.
3. *Start again*: cleanest code, throws away years of detail and gives nothing to use until late.

## Where it lives
`gen2/` in this repository, an npm workspace of its own. Everything new goes there. Gen 1 stays where it is, deployed as it is, until it is deleted. The one Gen 1 change is a small bridge in the accounts repository, `functions/_gen2.js`.
Address: `2.inflite.ai`, and one path of `inflite.ai`'s, which lets the iPhone app use the passkeys there (staging: `2-next.inflite.ai`, with its own databases, buckets and keys, and a Gen 1 stand-in, never the live one).

```
gen2/
  packages/contract   items, routes, errors, permissions, the connector shape. The source of truth.
  packages/ui         the design system: tokens.css, ui.css, components. The only place with colours, sizes or CSS.
  packages/server     what every service is made of: handlers, do-it-once, locking at rest, the way to Gen 1
  packages/crypto     the account key and everything only a person's devices may open
  packages/client     the browser's client (made from the contract), local store, unsent changes, live stream
  services/web        the front door: serves the app, checks every request against the contract
  services/identity   accounts, keys, permissions        (D1 identity)
  services/core       day, items, people, library, spaces, plans, money, fitness, weather  (D1 core, R2 files)
  services/mail       receiving and sending               (D1 mail, R2 mail)
  services/live       streams, timers, jobs, connectors   (Durable Objects, D1 live, Queue)
  services/routes     the route planner's front           (binding to inflite-routing)
  connectors/         one file each
  app/                the screens. No CSS, no colours, no raw <button>: only packages/ui
  ios/                the iPhone app: this app in a native shell, with Health, widgets, sharing and notifications
  tools/              building, checking, and releasing: ready.mjs says what's missing, release.mjs sends it and goes back
  tests/e2e           the whole thing, in real browsers on real workerd
```

## Walls
Calls go one way: web → identity, core, mail, live, routes. live → core, mail, identity (jobs only). core, mail, live → Gen 1. Nothing calls web. core, mail, identity and routes call no other service. `tools/lint-walls.mjs` checks imports and bindings. Only web has an address.
Work that spans services is the front door's: it adds a new member to their space after `join.finish`, collects the parts of an export, removes an account everywhere, and passes `touched` and `tell` from every answer to `live.tell`.

## The contract
`packages/contract/src/routes.ts` is the API. A route says which service, who may call (`public`, `member`, `fresh`, `owner`, `internal`), which permission a token needs, its input and its output. The front door serves only what is in the table, never `internal`, and never passes on an answer the contract doesn't describe in tests.
Same rules everywhere: one error shape; a write carries `Idempotency-Key`; an edit carries the `version` it was looking at, and a stale one gets `changed_elsewhere` with the current version.

## Items
Nine types: person, event, task, place, document, message, activity, money, trip. Stored in core's `items`, with an owner, a space, a source, links, a version and a place (`seq`) in that space's history. A private space is stored as the account id and spoken as `me`.
- Every change writes a journal entry: who (you, a member, a rule, Ask, a connector, a token), why, before and after. Undo puts `before` back if nothing has changed it since; otherwise `cannot`, saying why.
- Privacy: **sealed** (only your devices can read it: chats, Ask's memory, sealed notes), **private** (the service reads it to work), **shared** (people in that space). Every item says which. A sealed item has a neutral title, never its real one, and is never indexed. Items in a shared space can't be sealed. New private notes are sealed unless you say otherwise; a note that came from Gen 1 stays private until you seal it, which removes the Gen 1 copy.
- `source` items are changed at their source too: core puts the change in `outbox`, live hands it to that connector's `push`.

## Both generations on the same data
Gen 1's apps are connectors like any other (`connectors/gen1-*.ts`): calendar, notes, people, reminders, mail's findings, fitness, markets. An item made in Gen 2's private space goes to the matching Gen 1 app, and one made in Gen 1 arrives here; a shared space, a sealed note and anything Gen 1 has no idea of (repeats, polls, trips you start yourself) lives only in Gen 2. Opening InFlite 2 asks live to bring them up to date.
Gen 1's own automatic changes show in Day with their reason and their Undo. A rule with a twin in Gen 1 is quiet here for someone who has a Gen 1 account, until they turn it on here, which turns the twin off, so a ride is never moved twice.
Chat is one system: Gen 2 speaks to the same conversations with the same keys, through Gen 1's headless client. Everything said goes 30 days after it was sent, for everyone, on InFlite and on every device (`CHAT_DAYS` in the contract). Mail: the owner's existing mailbox is shown through Gen 1's Mail service; members' inboxes and connected mailboxes are Gen 2's own.

## Identity
- Its own service and database. `acc_…` ids, linked to a Gen 1 user id while both run. Roles: owner, member, guest. Owner is a duty, not the switch that unlocks the product.
- **Sessions**: `__Host-inflite`, 32 random bytes, stored hashed, 180 days idle, 365 at most, `HttpOnly; Secure; SameSite=Lax; Path=/`. Fresh for ten minutes after a passkey.
- **Passkeys**: relying party `inflite.ai`, user verification required, discoverable, `prf` asked for every time. Identity checks them itself. Gen 1's passkeys are carried over (public key, counter) the first time someone arrives signed in to Gen 1; ones tied to georgefarrowgreen.com are offered a one-tap replacement.
- **Gen 1 sessions**: identity keeps one per account, made through the bridge, locked at rest, given to services inside `actor.gen1`. The browser never sees it. Gen 1's own cookie is read once, to carry on (`signin.gen1`), and never passed further.
- **The account key** (AK): 32 random bytes made on the device. It never leaves in the clear. It locks the Chat private key, the signing key, Ask's key and sealed notes. Locked copies: one per passkey (PRF), one per device (a non-extractable key in IndexedDB, kept locally), a recovery key, and one for each trusted person (to their public key).
- **Recovery**: another device (QR with number matching, which also hands the key over), the recovery key, or someone you trust (they compare two words with you, then re-lock the key for your new device's one-time key). All keep every old message. Every way in tells your other devices. If the account was used in the last week, what someone you trust locked reaches the new device a day later, and any of the account's own devices can stop it before then. Before it makes a passkey, the new device shows who helped and whose account it is. If it isn't theirs, that's the end of it: what was locked is deleted, and the owner is told and asked to replace the key.
- **Replacing the account key**: for when someone else may have it. A device with the key open makes a new one, and nothing else can. The new key is never locked with an old one: it's locked only to the passkey just used and to a new recovery key, and every other locked copy goes, so other devices open it with their passkey or the recovery key, and trusted people are chosen again. The Chat key stays as it was, locked again, so conversations go on and no friend sees a change. Earlier keys are kept inside the new one, and sealed notes are locked again little by little; until that's done both open. What someone had already copied stays open to them. The exact shapes are in `gen2/packages/crypto/docs/keys.md`.
- **Access**: devices, apps, tokens, connections and keys in one list; each can be ended alone; "This wasn't me" ends all but this one, Gen 1's sessions too, and asks for a new recovery key.
- **Outside apps**: OAuth 2.1 with PKCE in the front door (`@cloudflare/workers-oauth-provider`), narrow permissions, consent on our own screen.

## Live
One Durable Object per account: hibernating WebSockets, the account's timer (alarm), its connections and their state. The stream says only that something changed and where; the client then asks core. Jobs that can fail go through a Queue. A connector gets only the `Api` in the contract: no database, only its own hosts.

## Rules and plans
Rules have three levels, do, suggest, quiet: `ride-weather` (move an outdoor session out of the rain, same day, never over an event, never within two hours of starting), `bookings` (put a booking from mail in Day), `bills` (put a bill in Day), `leave` (say when to set off), `birthdays`. Everything a rule does is in the journal with Undo.
A plan is up to twenty steps that wait for approval. Approving does each through the same path as a person's own change; steps that can't be done say why; Undo all puts back everything still undoable. A message is only ever a draft until the person sends it.

## Screens
The design system is the approved page's own look: `packages/ui`. Calm ground, content on it; one orb, which always means Ask; one lime button per screen, for its main action; seven text sizes in rem; three widths (under 700, under 1080, wide); five patterns: moment, person, plan, receipt, sheet. On a phone, one slim title and the dock. On a wide screen: places, list, open item.
Words: Day, People, Library, Ask; Weather, Fitness, Money, Mail, Astra, Status; Settings. "Chat" for a conversation, never "Chats" as an app; never "Markets".
Every screen works offline from the local store, says when it's waiting, empty or can't reach a source, and never shows a blank.

## Done when
1 Foundations: Weather has one front end, and every deploy passes the same checks. 2 Account: someone joins with only a passkey, loses the phone, and still reads old chats. 3 Four places: used for two weeks without wanting to go back. 4 Everyone: a member sees the same product as the owner. 5 Connections: a new service is one file, no shell edits. 6 iPhone app, and Gen 1's code is deleted.
Targets: invite to a useful Day in under three minutes; one sign-in per device; a change on one device on another within a second; one request becomes a plan across three apps and one tap undoes it; navigation 16% of a phone's height; first load under 60 KB of script, compressed.
Stage 6's deletion, and anything live, waits for the owner's word. The order for going live, and back, is `gen2/docs/going-live.md`; what must be true before an old address may send people on is `gen2/docs/moving-across.md`.
