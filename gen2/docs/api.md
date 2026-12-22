<!-- Written by tools/docs.mjs from packages/contract. Change that, then run: npm run docs -->
# InFlite’s API

Everything InFlite’s own app does, it does through these. They’re at https://2.inflite.ai, and [openapi.json](openapi.json) says the same for programs.

- **Who may call.** Someone signed in, by the browser’s cookie. A personal token (made in Settings) or an outside app someone has allowed sends `Authorization: Bearer …`, and may call only what lists a permission it has.
- **A change** may carry `Idempotency-Key`, a new random value for each change: sent twice with the same one, it’s done once.
- **An edit** carries the `version` it was looking at. If that’s out of date the answer is `changed_elsewhere`, with the version there is now in `current`.
- **An error** is always `{ error: { code, message } }`: the code is for programs, the message is for people.

## Errors

| Code | Status | What it says |
| --- | --- | --- |
| `bad_request` | 400 | That request isn’t right. |
| `signed_out` | 401 | Sign in to carry on. |
| `confirm` | 403 | Confirm it’s you to do this. |
| `not_allowed` | 403 | You can’t do that here. |
| `not_found` | 404 | That isn’t here any more. |
| `changed_elsewhere` | 409 | This was edited on another device. |
| `already_done` | 409 | That’s already been done. |
| `too_big` | 413 | That’s too big. |
| `cannot` | 422 | That can’t be done. |
| `slow_down` | 429 | Too many tries. Wait a minute. |
| `source_down` | 502 | The service this comes from isn’t answering. |
| `source_signed_out` | 502 | That service needs you to sign in again. |
| `broken` | 500 | Something went wrong here. |
| `busy` | 503 | InFlite is busy. Try again in a moment. |

## Permissions

| Permission | What it allows |
| --- | --- |
| `day:read` | See your day |
| `items:read` | Read your events, tasks, notes and places |
| `items:write` | Add, change and remove them, each with an undo |
| `people:read` | See the people you know |
| `mail:read` | Read your mail |
| `mail:send` | Send mail as you |
| `plans:write` | Propose plans, which you still approve here |
| `rides:read` | See your rides and training plan |
| `rides:write` | Save rides |
| `health:write` | Add health readings |
| `weather:read` | See the weather at your places |
| `money:read` | See your bills and balances |

## Accounts, keys and permissions

### GET /v2/invites/{code}

Who asked, and what you’ll share. `invite.look`

- Who: anyone. At most 30 a minute
- Sent in the address: `{ code: string }`
- Answer: `{ from: string, space: { name: string, kind: string } | null, role: "owner" | "member" | "guest", expires: string }`

### POST /v2/invites

Invite someone. `invite.make`

- Who: signed in, confirmed with a passkey in the last ten minutes, not a guest. At most 20 a minute
- Sent in the body: `{ name?: string, email?: string, role?: "member" | "guest", space?: "me" | string, spaceName?: string, spaceKind?: "household" | "group", spaceRole?: "edit" | "view" }`
- Answer: `{ id: string, code: string, url: string, expires: string }`

### GET /v2/invites

Invitations you’ve sent. `invite.list`

- Who: signed in
- Answer: `{ invites: ({ id: string, name: string | null, role: "owner" | "member" | "guest", state: "open" | "used" | "expired", expires: string })[] }`

### DELETE /v2/invites/{id}

Take back an invitation. `invite.cancel`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### POST /v2/join/start

Begin joining: passkey options. `join.start`

- Who: anyone. At most 10 a minute
- Sent in the body: `{ invite: string, name: string }`
- Answer: `{ ceremony: string, options: { [name]: anything } }`

### POST /v2/join/finish

Finish joining with the new passkey and the locked account key. `join.finish`

- Who: anyone. At most 10 a minute
- Sent in the body: `{ ceremony: string, credential: { [name]: anything }, wraps: ({ id: string, kind: "passkey" | "device" | "recovery" | "password" | "trusted", for: string, alg: string, salt?: string, iv?: string, box: string, epoch: whole number, proof?: string, pub?: string })[], keys: { box: string, sign: string }, sealed: Sealed[], zone: string, device: string }`
- Answer: `{ me: Me, enter?: { space: "me" | string, role: "edit" | "view", by: string } }`

### POST /v2/signin/start

Begin signing in, or confirming it’s you. `signin.start`

- Who: anyone. At most 30 a minute
- Sent in the body: `{ purpose?: "signin" | "confirm" }`
- Answer: `{ ceremony: string, options: { [name]: anything } }`

### POST /v2/signin/finish

Finish signing in with a passkey. `signin.finish`

- Who: anyone. At most 30 a minute
- Sent in the body: `{ ceremony: string, credential: { [name]: anything }, device: string }`
- Answer: `{ me: Me, wraps: Wrap[], sealed: Sealed[] }`

### POST /v2/signin/current

Carry on with the InFlite account you’re already signed in to. `signin.gen1`

- Who: anyone. At most 30 a minute
- Sent in the body: `{ device: string, zone: string }`
- Answer: `{ me: Me, wraps: Wrap[], sealed: Sealed[], first: boolean }`

### POST /v2/signin/qr

Sign in here using a phone. `signin.qr.start`

- Who: anyone. At most 10 a minute
- Sent in the body: `{ device: string, key: string }`
- Answer: `{ id: string, secret: string, url: string, number: string, expires: string }`

### POST /v2/signin/qr/{id}/wait

Has the phone agreed?. `signin.qr.wait`

- Who: anyone. At most 120 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ secret: string }`
- Answer: `{ state: "waiting" | "seen" | "approved" | "refused" | "expired", me?: Me, wrap?: Wrap, sealed?: Sealed[] }`

### GET /v2/signin/qr/{id}

What’s asking to sign in. `signin.qr.look`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ device: string, where: string | null, numbers: string[], key: string, expires: string }`

### POST /v2/signin/qr/{id}/answer

Let it in, or don’t. `signin.qr.answer`

- Who: signed in, confirmed with a passkey in the last ten minutes
- Sent in the address: `{ id: string }`
- Sent in the body: `{ yes: boolean, number?: string, wrap?: { id: string, kind: "passkey" | "device" | "recovery" | "password" | "trusted", for: string, alg: string, salt?: string, iv?: string, box: string, epoch: whole number, proof?: string, pub?: string } }`
- Answer: `{ ok: true }`

### POST /v2/signout/others

Sign out everywhere else. `signout.others`

- Who: signed in, confirmed with a passkey in the last ten minutes
- Answer: `{ ended: whole number }`

### POST /v2/signout

Sign out here. `signout`

- Who: signed in
- Answer: `{ ok: true }`

### GET /v2/me

You. `me.get`

- Who: signed in, or `day:read`
- Answer: `Me`

### PATCH /v2/me

Change your name, home, look or morning summary. `me.change`

- Who: signed in
- Sent in the body: `{ name?: string, zone?: string, home?: { label: string, lat: number, lon: number } | null, theme?: "auto" | "light" | "dark", morning?: string | null, pinned?: string[] }`
- Answer: `Me`

### GET /v2/me/export

Everything InFlite holds about you. `me.export`

- Who: signed in, confirmed with a passkey in the last ten minutes. At most 3 a minute
- Answer: bytes

### DELETE /v2/me

Delete your account and everything in it. `me.delete`

- Who: signed in, confirmed with a passkey in the last ten minutes. At most 3 a minute
- Sent in the body: `{ sure: "delete my account" }`
- Answer: `{ ok: true }`

### POST /v2/passkeys/start

Add a passkey, or replace an older one. `passkey.start`

- Who: signed in. At most 10 a minute
- Sent in the body: `{ proof?: string }`
- Answer: `{ ceremony: string, options: { [name]: anything } }`

### POST /v2/passkeys/finish

Save the new passkey. `passkey.finish`

- Who: signed in. At most 10 a minute
- Sent in the body: `{ ceremony: string, credential: { [name]: anything }, wrap?: { id: string, kind: "passkey" | "device" | "recovery" | "password" | "trusted", for: string, alg: string, salt?: string, iv?: string, box: string, epoch: whole number, proof?: string, pub?: string }, replaces?: string }`
- Answer: `{ id: string }`

### DELETE /v2/passkeys/{id}

Remove a passkey. `passkey.remove`

- Who: signed in, confirmed with a passkey in the last ten minutes
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### GET /v2/keys

Your public keys and the locked copies of your account key. `keys.get`

- Who: signed in
- Sent in the query: `{ old?: "yes" }`
- Answer: `{ epoch: whole number, keys: { box: string, sign: string } | null, wraps: Wrap[], sealed: Sealed[], old: { vault: string | null, salt: string | null, passkeys: ({ id: string, vault: string | null })[] } | null }`

### PUT /v2/keys/sealed/{name}

Keep something only your devices can open: the Chat key, Ask’s memory key. `keys.seal`

- Who: signed in
- Sent in the address: `{ name: "chat" | "ask" | "sign" | "box" }`
- Sent in the body: `{ iv: string, box: string, epoch: whole number, pub?: string }`
- Answer: `{ ok: true }`

### POST /v2/keys

Set up the account key on an account that has none. `keys.start`

- Who: signed in, confirmed with a passkey in the last ten minutes
- Sent in the body: `{ keys: { box: string, sign: string }, wraps: ({ id: string, kind: "passkey" | "device" | "recovery" | "password" | "trusted", for: string, alg: string, salt?: string, iv?: string, box: string, epoch: whole number, proof?: string, pub?: string })[], sealed: Sealed[] }`
- Answer: `{ ok: true }`

### POST /v2/keys/replace

A new account key in place of one someone else may have. Every other locked copy goes. `keys.replace`

- Who: signed in, confirmed with a passkey in the last ten minutes. At most 5 a minute
- Sent in the body: `{ from: whole number, keys: { box: string, sign: string }, chat: string, others: boolean, sealed: Sealed[], wraps: ({ id: string, kind: "passkey" | "device" | "recovery" | "password" | "trusted", for: string, alg: string, salt?: string, iv?: string, box: string, epoch: whole number, proof?: string, pub?: string })[], proof: string }`
- Answer: `{ ok: true }`

### PUT /v2/keys/wraps/{id}

Add a locked copy: a device, a recovery key or someone you trust. `keys.wrap`

- Who: signed in, confirmed with a passkey in the last ten minutes
- Sent in the address: `{ id: string }`
- Sent in the body: `{ id: string, kind: "passkey" | "device" | "recovery" | "password" | "trusted", for: string, alg: string, salt?: string, iv?: string, box: string, epoch: whole number, proof?: string, pub?: string }`
- Answer: `{ ok: true }`

### DELETE /v2/keys/wraps/{id}

Take away a way back in. `keys.unwrap`

- Who: signed in, confirmed with a passkey in the last ten minutes
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### GET /v2/keys/of/{account}

Someone’s public keys, to seal something for them. `keys.of`

- Who: signed in
- Sent in the address: `{ account: string }`
- Sent in the query: `{ chat?: "yes" }`
- Answer: `{ account: string, name: string, keys: { box: string, sign: string }, chat?: string }`

### POST /v2/recover/start

Get back in with a recovery key, or someone you trust. `recover.start`

- Who: anyone. At most 5 a minute
- Sent in the body: `{ account: string, by: "recovery" | "trusted", commit?: string, helper?: string, instead?: { id: string, secret: string, wrong?: boolean }, proof?: string }`
- Answer: `{ id: string, secret: string, wrap?: Wrap, sealed?: Sealed[], expires: string }`

### POST /v2/recover/{id}/wait

Has the person you trust helped?. `recover.wait`

- Who: anyone. At most 60 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ secret: string, key?: string, nonce?: string }`
- Answer: `{ state: "waiting" | "answered" | "held" | "ready" | "refused" | "expired", part?: string, by?: string, from?: string, expires?: string, whose?: { account: string, name: string, email: string | null, joined: string, spaces?: string[] }, wrap?: Wrap, sealed?: Sealed[] }`

### GET /v2/recover/asks

People asking you to help them back in: one of each, however many times they’ve asked. `recover.asks`

- Who: signed in
- Sent in the query: `{ waiting?: "yes" }`
- Answer: `{ asks: ({ account: string, name: string, was?: string, email: string | null, since: string, taken: boolean, requests: { id: string, commit: string, key?: string, nonce?: string, expires: string }[] })[] }`

### POST /v2/recover/answer

You’re talking to them: your device’s part of the two words, and their locked key. `recover.answer`

- Who: signed in, confirmed with a passkey in the last ten minutes. At most 20 a minute
- Sent in the body: `{ account: string, ids: string[], part: string }`
- Answer: `{ ids: string[], wrap: Wrap }`

### POST /v2/recover/{id}/help

Help them back in, once they’ve said both words. Or don’t. `recover.help`

- Who: signed in, confirmed with a passkey in the last ten minutes
- Sent in the address: `{ id: string }`
- Sent in the body: `{ yes: boolean, account: string, code?: string, wrap?: { id: string, kind: "passkey" | "device" | "recovery" | "password" | "trusted", for: string, alg: string, salt?: string, iv?: string, box: string, epoch: whole number, proof?: string, pub?: string } }`
- Answer: `{ from: string | null }`

### POST /v2/recover/{id}/refuse

Stop someone being let into your account. `recover.refuse`

- Who: signed in, confirmed with a passkey in the last ten minutes
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### POST /v2/recover/{id}/passkey

Make a passkey for the recovered account. `recover.passkey`

- Who: anyone. At most 10 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ secret: string, proof: string }`
- Answer: `{ ceremony: string, options: { [name]: anything } }`

### POST /v2/recover/{id}/finish

Back in. `recover.finish`

- Who: anyone. At most 10 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ secret: string, ceremony: string, credential: { [name]: anything }, wrap: { id: string, kind: "passkey" | "device" | "recovery" | "password" | "trusted", for: string, alg: string, salt?: string, iv?: string, box: string, epoch: whole number, proof?: string, pub?: string }, device: string }`
- Answer: `{ me: Me }`

### GET /v2/access

Everything that can reach your account. `access.list`

- Who: signed in
- Answer: `{ access: Access[], recent: ({ at: string, say: string, where: string | null })[], held?: ({ id: string, by: string, where: string | null, at: string, from: string })[] }`

### DELETE /v2/access/{id}

End one of them. `access.end`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### POST /v2/access/not-me

This wasn’t me: end every other sign-in, app, token and connection and, just after confirming it’s you, every other key. `access.notme`

- Who: signed in. At most 5 a minute
- Answer: `{ ended: whole number, keys?: "gone" | "kept", trusted?: string, recovery?: true, passkey?: true, older?: "open" | "shut" }`

### PUT /v2/access/older

Shut or open the way in from the older InFlite. `access.older`

- Who: signed in, confirmed with a passkey in the last ten minutes. At most 10 a minute
- Sent in the body: `{ open: boolean }`
- Answer: `{ ok: true }`

### POST /v2/tokens

A personal token, for your own tools. `token.make`

- Who: signed in, confirmed with a passkey in the last ten minutes, not a guest. At most 10 a minute
- Sent in the body: `{ name: string, scopes: ("day:read" | "items:read" | "items:write" | "people:read" | "mail:read" | "mail:send" | "plans:write" | "rides:read" | "rides:write" | "health:write" | "weather:read" | "money:read")[], days?: whole number, here?: boolean }`
- Answer: `{ id: string, token: string, expires: string }`

## The day, items, people, the library, spaces, rules and plans

### GET /v2/day

Everything on a day or a run of days, in time order. `day.get`

- Who: signed in, or `day:read`
- Sent in the query: `{ from: string, to?: string, space?: "me" | string }`
- Answer: `{ days: DayView[], now: string, missing: Missing[] }`
- Ask’s tool: `read_day`

### GET /v2/items

Items, newest change first. `items.list`

- Who: signed in, or `items:read`
- Sent in the query: `{ type?: "person" | "event" | "task" | "place" | "document" | "message" | "activity" | "money" | "trip", space?: "me" | string, link?: string, from?: string, to?: string, cursor?: string, limit?: whole number }`
- Answer: `{ items: Item[], next: string | null }`

### GET /v2/items/{id}

One item, and what it’s linked to. `items.get`

- Who: signed in, or `items:read`
- Sent in the address: `{ id: string }`
- Answer: `{ item: Item, linked: Brief[], weather: Hour | null, history: Entry[] }`
- Ask’s tool: `read_item`

### POST /v2/items

Add one. `items.make`

- Who: signed in, or `items:write`
- Sent in the body: `NewItem`
- Answer: `{ item: Item, journal: string }`

### PATCH /v2/items/{id}

Change one. `items.change`

- Who: signed in, or `items:write`
- Sent in the address: `{ id: string }`
- Sent in the body: `ItemPatch`
- Answer: `{ item: Item, journal: string }`

### DELETE /v2/items/{id}

Remove one. `items.remove`

- Who: signed in, or `items:write`
- Sent in the address: `{ id: string }`
- Sent in the query: `{ version: whole number }`
- Answer: `{ journal: string }`

### POST /v2/items/{id}/vote

Say which times suit you. `items.vote`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the body: `{ option: string, yes: boolean }`
- Answer: `{ item: Item }`

### POST /v2/items/{id}/settle

Settle a vote, which puts it in everyone’s day. `items.settle`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the body: `{ option: string, version: whole number }`
- Answer: `{ item: Item, journal: string }`

### GET /v2/sync

What changed since a point in each space’s history. `sync.pull`

- Who: signed in
- Sent in the query: `{ since?: string }`
- Answer: `{ spaces: { space: string, seq: whole number, items: Item[], gone: string[], reset: boolean }[], more: boolean }`

### GET /v2/people

Everyone, once. `people.list`

- Who: signed in, or `people:read`
- Sent in the query: `{ q?: string, friends?: "new" }`
- Answer: `{ people: ({ id: string, name: string, kind: "person" | "business", account?: string, goesBy?: string, shares?: ("me" | string)[], detail?: string, gen1?: string })[], shared: Brief[] }`
- Ask’s tool: `list_people`

### GET /v2/people/{id}

One person: plans, rides, notes and their birthday. `people.get`

- Who: signed in, or `people:read`
- Sent in the address: `{ id: string }`
- Answer: `{ person: Item, plans: Brief[], shared: Brief[], activity: Brief[], birthday: { date: string, turns?: whole number } | null, elsewhere: ({ space: "me" | string, emails: string[], phones: string[], address?: string })[], like?: { id: string, name: string, goesBy: string, shares: ("me" | string)[] }, gen1?: string }`

### POST /v2/people/{id}/join

These two are the same person. `people.join`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the body: `{ with: string }`
- Answer: `{ item: Item, journal: string }`

### GET /v2/library

What you keep. `library.get`

- Who: signed in, or `items:read`
- Sent in the query: `{ kind?: "all" | "note" | "list" | "file" | "trip" | "route", folder?: string, space?: "me" | string, cursor?: string, limit?: whole number }`
- Answer: `{ items: Brief[], next: string | null }`

### GET /v2/search

Find anything that isn’t sealed. `search`

- Who: signed in, or `items:read`
- Sent in the query: `{ q: string, type?: "person" | "event" | "task" | "place" | "document" | "message" | "activity" | "money" | "trip", limit?: whole number }`
- Answer: `{ results: ({ id: string, type: "person" | "event" | "task" | "place" | "document" | "message" | "activity" | "money" | "trip", title: string, kind?: string, detail?: string, end?: string, space: "me" | string, sealed?: boolean, shared?: boolean, source: string, updated: string, snippet?: string })[] }`
- Ask’s tool: `search`

### POST /v2/files

Begin a file of any size up to 5 GB. `file.start`

- Who: signed in, not a guest, or `items:write`
- Sent in the body: `{ name: string, size: whole number, mime: string, space?: "me" | string, folder?: string }`
- Answer: `{ upload: string, part: whole number, parts: whole number }`

### PUT /v2/files/{id}/parts/{n}

One part. `file.part`

- Who: signed in, or `items:write`. At most 600 a minute
- Sent in the address: `{ id: string, n: whole number }`
- Sent: bytes
- Answer: `{ etag: string }`

### POST /v2/files/{id}/finish

All the parts are up. `file.finish`

- Who: signed in, or `items:write`
- Sent in the address: `{ id: string }`
- Sent in the body: `{ etags: string[] }`
- Answer: `{ item: Item, journal: string }`

### GET /v2/files/{id}

The file itself. `file.get`

- Who: signed in, or `items:read`
- Sent in the address: `{ id: string }`
- Answer: bytes

### GET /v2/spaces

Your spaces. `spaces.list`

- Who: signed in
- Answer: `{ spaces: Space[] }`

### POST /v2/spaces

A household or a group. `spaces.make`

- Who: signed in, not a guest. At most 10 a minute
- Sent in the body: `{ name: string, kind: "household" | "group" }`
- Answer: `{ space: Space }`

### PATCH /v2/spaces/{id}

Rename a space. `spaces.change`

- Who: signed in
- Sent in the address: `{ id: "me" | string }`
- Sent in the body: `{ version: whole number, name: string }`
- Answer: `{ space: Space }`

### PUT /v2/spaces/{id}/members/{account}

Add someone, or change what they may do. `spaces.member`

- Who: signed in
- Sent in the address: `{ id: "me" | string, account: string }`
- Sent in the body: `{ role: "edit" | "view" }`
- Answer: `{ space: Space }`

### DELETE /v2/spaces/{id}/members/{account}

Leave, or remove someone. `spaces.leave`

- Who: signed in
- Sent in the address: `{ id: "me" | string, account: string }`
- Answer: `{ ok: true }`

### DELETE /v2/spaces/{id}

Close a space for everyone. `spaces.remove`

- Who: signed in, confirmed with a passkey in the last ten minutes
- Sent in the address: `{ id: "me" | string }`
- Answer: `{ ok: true }`

### POST /v2/plans

Propose changes, which wait for you to approve them. `plans.make`

- Who: signed in, or `plans:write`. At most 30 a minute
- Sent in the body: `{ title: string, asked?: string, said?: string, steps: Step[] }`
- Answer: `{ plan: Plan }`
- Ask’s tool: `propose_plan`

### GET /v2/plans

Plans waiting, and the last few done. `plans.list`

- Who: signed in
- Answer: `{ plans: Plan[] }`

### POST /v2/plans/{id}/approve

Do it. `plans.approve`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the body: `{ steps?: string[] }`
- Answer: `{ plan: Plan }`

### POST /v2/plans/{id}/undo

Undo all of it. `plans.undo`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ plan: Plan }`

### POST /v2/plans/{id}/dismiss

Not this one. `plans.dismiss`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### GET /v2/journal

Every change: who, why, and the way back. `journal.list`

- Who: signed in
- Sent in the query: `{ item?: string, space?: "me" | string, cursor?: string, limit?: whole number }`
- Answer: `{ entries: Entry[], next: string | null }`

### POST /v2/journal/{id}/undo

Put it back. `journal.undo`

- Who: signed in, or `items:write`
- Sent in the address: `{ id: string }`
- Answer: `{ entry: Entry, item: Item | null, left?: string[] }`

### GET /v2/rules

What InFlite may do by itself. `rules.list`

- Who: signed in
- Answer: `{ rules: Rule[] }`

### PUT /v2/rules/{id}

Do it, suggest it, or keep quiet. `rules.set`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the body: `{ mode: "do" | "suggest" | "quiet" }`
- Answer: `{ rule: Rule }`

### GET /v2/weather

The forecast for a place; signed out too. `weather.get`

- Who: anyone, or `weather:read`. At most 60 a minute
- Sent in the query: `{ lat?: number, lon?: number, place?: string, label?: string, day?: string, temp?: "c" | "f", speed?: "kmh" | "mph" | "ms" | "kn" }`
- Answer: `{ place: string, lat: number, lon: number, zone: string, say: string, why?: string, now: { temp: number, feels: number, wind: number, sky: "sun" | "moon" | "cloud" | "part" | "rain" | "snow" | "storm" | "fog", label: string, gust?: number, dir?: number, humidity?: number, dew?: number, pressure?: number, trend?: number, visibility?: number, uv?: number }, hours: Hour[], soon: { at: string, time: string, mm: number, snow?: boolean }[], days: ({ date: string, high: number, low: number, mm: number, chance?: number, wind: number, sky: "sun" | "moon" | "cloud" | "part" | "rain" | "snow" | "storm" | "fog", sunrise?: string, sunset?: string, say: string, gust?: number, dir?: number, uv?: number, sun?: whole number, sure?: { level: "high" | "medium" | "low", models: whole number, wet: whole number, high: anything[] } })[], air: { index: whole number, fine?: number, pollen: { kind: string, level: "low" | "moderate" | "high" | "very high" } | null } | null, sea: { km: whole number, temp?: number, wave?: number, tides: { at: string, high: boolean }[] } | null, missing: ("air" | "sea" | "models")[], warnings: ({ title: string, level: "yellow" | "amber" | "red", from: string, to?: string, text: string, issuer?: string, area?: string, advice?: string, url?: string })[], checked: boolean, covered: boolean, updated: string, credit: string }`
- Ask’s tool: `weather`

### GET /v2/weather/saved

Your saved places, and how it is at each now. `weather.places`

- Who: signed in, or `weather:read`
- Answer: `{ places: ({ id?: string, label: string, lat: number, lon: number, home?: boolean, now: { temp: number, sky: "sun" | "moon" | "cloud" | "part" | "rain" | "snow" | "storm" | "fog", label: string, high: number, low: number } | null })[] }`

### GET /v2/weather/places

Find a place by name. `weather.find`

- Who: anyone. At most 60 a minute
- Sent in the query: `{ q: string }`
- Answer: `{ places: { label: string, detail?: string, lat: number, lon: number }[] }`

### GET /v2/fitness/week

The training week: planned and done. `fitness.week`

- Who: signed in, or `rides:read`
- Sent in the query: `{ from: string }`
- Answer: `{ from: string, plan: { name: string, week?: whole number, of?: whole number } | null, days: { date: string, planned: Item[], done: Item[] }[], totals: { minutes: number, distance: number, climb: number, load: number }, weeks: { from: string, minutes: number, distance: number, climb: number, load: number, count: whole number }[], form: { fitness: whole number, fatigue: whole number, form: whole number, on: string, before: whole number, said: whole number, of: whole number } | null }`
- Ask’s tool: `read_training_week`

### POST /v2/fitness/sessions/{id}/move

Move a session to another time or day. `fitness.move`

- Who: signed in, or `items:write`
- Sent in the address: `{ id: string }`
- Sent in the body: `{ starts: string }`
- Answer: `{ item: Item, journal: string }`

### GET /v2/money

Bills, subscriptions, cash and investments. `money.get`

- Who: signed in, or `money:read`
- Answer: `{ due: Item[], subscriptions: Item[], payments: Item[], accounts: { name: string, balance: whole number, currency: string, asOf: string }[], investments: { value: whole number, currency: string, change: whole number, holdings: ({ name: string, symbol: string, units: number, value: whole number | null, change: number | null, id?: string })[], priced: string | null, credit: string } | null, month: { in: whole number, out: whole number, currency: string }, kept: Item[], owing: Item[], pay: { [name]: Action }, months: { month: string, currency: string, in: whole number, out: whole number }[] }`

### POST /v2/money/import

Read a bank statement (CSV, OFX or QIF). `money.import`

- Who: signed in, not a guest. At most 10 a minute
- Sent in the body: `{ account: string, text: string, save?: boolean, currency?: string }`
- Answer: `{ found: whole number, fresh: whole number, first: string | null, last: string | null, sample: { date: string, payee: string, amount: whole number, currency: string }[], matched: whole number, passed: { title: string, days: string[] }[], skipped: whole number, journal?: string }`

## Mail

### GET /v2/mail/threads

Your mail. `mail.list`

- Who: signed in, not a guest, or `mail:read`
- Sent in the query: `{ box?: "inbox" | "later" | "sent" | "drafts" | "archive" | "spam" | "bin", q?: string, person?: string, mailbox?: string, cursor?: string, limit?: whole number }`
- Answer: `{ threads: MailRow[], next: string | null, unread: whole number, missing: Missing[] }`
- Ask’s tool: `list_mail`

### GET /v2/mail/threads/{id}

One conversation, oldest message first. `mail.thread`

- Who: signed in, not a guest, or `mail:read`
- Sent in the address: `{ id: string }`
- Sent in the query: `{ images?: "0" | "1", older?: string }`
- Answer: `{ thread: MailRow, messages: MailMessage[], older: string | null }`
- Ask’s tool: `read_mail`

### PATCH /v2/mail/threads/{id}

Read, file, put off or bin. `mail.change`

- Who: signed in, not a guest
- Sent in the address: `{ id: string }`
- Sent in the body: `{ unread?: boolean, box?: "inbox" | "archive" | "spam" | "bin", later?: string | null }`
- Answer: `{ thread: MailRow, before: { unread: boolean, box: string, later: string | null } }`

### POST /v2/mail/send

Send, after a few seconds in which you can take it back. `mail.send`

- Who: signed in, not a guest, or `mail:send`. At most 20 a minute
- Sent in the body: `Compose`
- Answer: `{ id: string, leaves: string }`

### POST /v2/mail/messages/{id}/unsend

Take it back. `mail.unsend`

- Who: signed in, not a guest
- Sent in the address: `{ id: string }`
- Answer: `{ draft: MailMessage }`

### PUT /v2/mail/drafts/{id}

Keep a draft. `mail.draft`

- Who: signed in, not a guest. At most 120 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ id?: string, from?: string, to?: string[], cc?: string[], bcc?: string[], subject?: string, text?: string, html?: string, reply?: string, quote?: "none" | "reply" | "forward", files?: string[] }`
- Answer: `{ id: string, saved: string }`

### DELETE /v2/mail/drafts/{id}

Bin a draft. `mail.draft.remove`

- Who: signed in, not a guest
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### GET /v2/mail/files/{id}

An attachment. `mail.file`

- Who: signed in, not a guest, or `mail:read`
- Sent in the address: `{ id: string }`
- Answer: bytes

### POST /v2/mail/files

Put a file with a message you’re writing: its id goes in `files`. `mail.attach`

- Who: signed in, not a guest, or `mail:send`. At most 60 a minute
- Sent in the query: `{ name: string, mime?: string }`
- Sent: bytes
- Answer: `{ id: string, size: whole number }`

### GET /v2/mail/addresses

Your addresses. `mail.addresses`

- Who: signed in, not a guest
- Answer: `{ addresses: ({ address: string, main: boolean, kind: "inflite" | "connected", state: "on" | "signed-out" })[], domain: string }`

### POST /v2/mail/addresses

Choose your InFlite address. `mail.claim`

- Who: signed in, not a guest. At most 10 a minute
- Sent in the body: `{ name: string }`
- Answer: `{ address: string }`

## Live notes, connections, notifications and webhooks

### GET /v2/live

One stream of everything that changes (a WebSocket). `live`

- Who: signed in
- Answer: bytes

### GET /v2/connections

What InFlite is connected to, and what it could be. `connections.list`

- Who: signed in
- Answer: `{ connections: Connection[] }`

### POST /v2/connections/{id}/start

Connect a service. `connections.start`

- Who: signed in, confirmed with a passkey in the last ten minutes, not a guest. At most 20 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ fields?: { [name]: string } }`
- Answer: `{ state: "on" | "go", url?: string, key?: string }`

### GET /v2/connections/{id}/back

Back from signing in to a service. `connections.back`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the query: `{ state: string, code?: string, error?: string }`
- Answer: bytes

### PATCH /v2/connections/{id}

Pause it, start it again, or sync now. `connections.set`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the body: `{ paused?: boolean, sync?: true }`
- Answer: `{ connection: Connection }`

### DELETE /v2/connections/{id}

Disconnect, and delete its data. `connections.end`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the query: `{ keep?: "0" | "1" }`
- Answer: `{ ok: true }`

### GET /v2/connections/{id}/log

What it has read and changed. `connections.log`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ log: ({ at: string, did: "read" | "changed" | "connected" | "paused" | "failed" | "removed", say: string, count: whole number })[] }`

### POST /v2/in/{id}

Where a service that sends to InFlite sends. `connections.send`

- Who: anyone. At most 120 a minute
- Sent in the address: `{ id: string }`
- Sent: bytes
- Answer: `{ ok: true }`

### GET /v2/webhooks

Your webhooks. `hooks.list`

- Who: signed in
- Answer: `{ hooks: ({ id: string, url: string, events: string[], state: "on" | "failing" | "off", made?: string, last?: string })[] }`

### POST /v2/webhooks

Tell another service when something changes. `hooks.make`

- Who: signed in, confirmed with a passkey in the last ten minutes, not a guest. At most 10 a minute
- Sent in the body: `{ url: string, events: ("item.made" | "item.changed" | "item.removed" | "mail.received" | "plan.done")[] }`
- Answer: `{ id: string, secret: string }`

### DELETE /v2/webhooks/{id}

Stop one. `hooks.remove`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### PUT /v2/push

Notify this device. `push.on`

- Who: signed in
- Sent in the body: `{ endpoint: string, keys: { p256dh: string, auth: string }, device: string }`
- Answer: `{ ok: true }`

### DELETE /v2/push

Stop notifying this device. `push.off`

- Who: signed in
- Sent in the body: `{ endpoint: string }`
- Answer: `{ ok: true }`

### GET /v2/push/key

The key push subscriptions are made for. `push.key`

- Who: signed in
- Answer: `{ key: string | null, apple?: boolean }`

## Routes

### POST /v2/routes

Plan a ride. `routes.plan`

- Who: signed in, or `rides:read`. At most 30 a minute
- Sent in the body: `{ points: { lat: number, lon: number }[], loop?: number, by?: "road" | "gravel" | "quiet" }`
- Answer: `{ distance: number, climb: number, minutes: number, line: anything[][], heights: number[], credit: string }`

## The front door itself

### GET /v2/apps/ask

What an outside app wants. `app.ask`

- Who: signed in
- Sent in the query: `{ request: string }`
- Answer: `{ name: string, site: string | null, scopes: ("day:read" | "items:read" | "items:write" | "people:read" | "mail:read" | "mail:send" | "plans:write" | "rides:read" | "rides:write" | "health:write" | "weather:read" | "money:read")[], to?: string, local?: boolean, known?: boolean }`

### POST /v2/apps/allow

Let an outside app in, or don’t. `app.allow`

- Who: signed in, confirmed with a passkey in the last ten minutes. At most 20 a minute
- Sent in the body: `{ request: string, yes: boolean, scopes?: ("day:read" | "items:read" | "items:write" | "people:read" | "mail:read" | "mail:send" | "plans:write" | "rides:read" | "rides:write" | "health:write" | "weather:read" | "money:read")[] }`
- Answer: `{ url: string }`

## Between the services

Never served by the front door: only services bound to each other can call these.

| Name | Service | What it does |
| --- | --- | --- |
| `actor.resolve` | identity | Who a cookie, a token or an app’s grant belongs to. Only the front door calls it, and never serves it |
| `actor.of` | identity | An account acting in the background, for a connector or a rule |
| `app.grant` | identity | An outside app was allowed: keep it in the list of access |
| `identity.export` | identity | Everything identity holds about an account |
| `identity.gone` | identity | Accounts whose first-generation account has been deleted, for the front door to remove everywhere |
| `identity.due` | identity | Notices whose time has come: the front door passes them on |
| `identity.remove` | identity | Delete it all, last of the services |
| `item.apply` | core | What a connector read: added, changed or gone |
| `outbox.take` | core | Changes made here that a connector should make at its source |
| `outbox.done` | core | How that went |
| `source.end` | core | A connection ended: delete what it gave |
| `rules.run` | core | Look at the next two days and do, or suggest, what the rules allow |
| `day.morning` | core | The morning summary, in a sentence or two |
| `day.alerts` | core | Reminders due between two times |
| `spaces.accounts` | core | Who’s in a space |
| `spaces.enter` | core | An invitation accepted |
| `core.export` | core | Everything core holds about an account |
| `core.remove` | core | Delete it all |
| `mail.ingest` | mail | A message a mailbox connector fetched |
| `mail.out` | mail | One message waiting to leave through a connected mailbox, whole, with any Bcc still in its headers; not_found once it’s been taken back or sent |
| `mail.sent` | mail | How sending it went |
| `mail.export` | mail | Everything mail holds about an account, as JSON that’s written as it’s read. A very large mailbox comes in parts: `next`, at its end, is null on the last |
| `mail.remove` | mail | Delete it all |
| `mail.box` | mail | A connected mailbox, and how to send from it |
| `live.tell` | live | Something changed: tell the streams, webhooks and devices |
| `live.sync` | live | Someone is looking: bring their connections up to date if they’re behind |
| `live.end` | live | Close streams whose sign-in has ended |
| `live.export` | live | Everything live holds about an account |
| `live.remove` | live | Delete it all, and sign out of connected services |

## Shapes

- **Access**: `{ id: string, kind: "device" | "app" | "token" | "connection" | "key", name: string, detail?: string, scopes?: ("day:read" | "items:read" | "items:write" | "people:read" | "mail:read" | "mail:send" | "plans:write" | "rides:read" | "rides:write" | "health:write" | "weather:read" | "money:read")[], created: string, used?: string, account?: string, here: boolean, off?: boolean }`
- **Action**: `{ kind: "undo" | "move" | "done" | "pay" | "reply" | "open" | "approve" | "dismiss" | "vote", label: string, href?: string, route?: string, params?: { [name]: string }, body?: anything }`
- **Because**: `{ title: string, text?: string, by: "you" | "member" | "rule" | "ask" | "connector" | "token", at: string, journal?: string, undo: boolean }`
- **Brief**: `{ id: string, type: "person" | "event" | "task" | "place" | "document" | "message" | "activity" | "money" | "trip", title: string, kind?: string, detail?: string, end?: string, space: "me" | string, sealed?: boolean, shared?: boolean, source: string, updated: string }`
- **Connection**: `{ id: string, name: string, kind: "inflite" | "calendar" | "contacts" | "mail" | "rides" | "health" | "files" | "other", gives: string, reads: ("person" | "event" | "task" | "place" | "document" | "message" | "activity" | "money" | "trip")[], writes: ("person" | "event" | "task" | "place" | "document" | "message" | "activity" | "money" | "trip")[], signIn: "none" | "oauth" | "fields" | "key" | "link", fields?: ({ id: string, label: string, type: "text" | "email" | "password" | "url", hint?: string, optional?: boolean })[], state: "off" | "on" | "paused" | "signed-out" | "failing" | "soon", note?: string, account?: string, connected?: string, lastSync?: string, nextSync?: string, read: whole number, changed: whole number }`
- **DayView**: `{ date: string, zone: string, weather: { place: string, hours: Hour[], say: string } | null, moments: Moment[] }`
- **Entry**: `{ id: string, at: string, by: "you" | "member" | "rule" | "ask" | "connector" | "token", who: string, why?: string, say: string, item?: string, space: "me" | string, plan?: string, undo: "can" | "done" | "cannot", reason?: string }`
- **Hour**: `{ time: string, at: string, temp: number, rain: boolean, mm: number, chance?: number, wind: number, gust?: number, dir?: number, feels?: number, uv?: number, sky: "sun" | "moon" | "cloud" | "part" | "rain" | "snow" | "storm" | "fog", label: string }`
- **Item**: `{ id: string, title: string, space: "me" | string, owner: string, source: string, ref?: string, sealed: boolean, readonly?: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], because?: Because, version: whole number, created: string, updated: string, deleted?: string, type: "person", data: { kind: "person" | "business", emails: string[], phones: string[], birthday?: string, address?: string, notes?: string, account?: string, same?: string[] } } | { id: string, title: string, space: "me" | string, owner: string, source: string, ref?: string, sealed: boolean, readonly?: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], because?: Because, version: whole number, created: string, updated: string, deleted?: string, type: "event", data: { zone?: string, location?: string, notes?: string, repeat?: Repeat, except?: string[], series?: string, people?: string[], leave?: string, poll?: Poll, alerts?: whole number[] } } | { id: string, title: string, space: "me" | string, owner: string, source: string, ref?: string, sealed: boolean, readonly?: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], because?: Because, version: whole number, created: string, updated: string, deleted?: string, type: "task", data: { due?: string, done?: string, notes?: string, list?: string, repeat?: Repeat, alert?: string, from?: string } } | { id: string, title: string, space: "me" | string, owner: string, source: string, ref?: string, sealed: boolean, readonly?: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], because?: Because, version: whole number, created: string, updated: string, deleted?: string, type: "place", data: { lat: number, lon: number, address?: string, saved: boolean, home?: boolean } } | { id: string, title: string, space: "me" | string, owner: string, source: string, ref?: string, sealed: boolean, readonly?: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], because?: Because, version: whole number, created: string, updated: string, deleted?: string, type: "document", data: { kind: "note" | "list" | "file" | "folder" | "route", body?: string, sealed?: string, checks?: { id: string, text: string, done: boolean }[], mime?: string, size?: whole number, file?: string, folder?: string, expires?: string, distance?: number, climb?: number, line?: string, heights?: number[], outside?: string } } | { id: string, title: string, space: "me" | string, owner: string, source: string, ref?: string, sealed: boolean, readonly?: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], because?: Because, version: whole number, created: string, updated: string, deleted?: string, type: "message", data: { kind: "mail" | "chat" | "pigeon", from?: string, thread: string, preview?: string, unread?: boolean, lands?: string, miles?: number } } | { id: string, title: string, space: "me" | string, owner: string, source: string, ref?: string, sealed: boolean, readonly?: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], because?: Because, version: whole number, created: string, updated: string, deleted?: string, type: "activity", data: { sport: "ride" | "run" | "swim" | "walk" | "strength" | "other", planned: boolean, minutes?: number, distance?: number, climb?: number, effort?: string, load?: number, power?: number, heart?: number, route?: string, notes?: string, indoor?: boolean, done?: boolean, outside?: string } } | { id: string, title: string, space: "me" | string, owner: string, source: string, ref?: string, sealed: boolean, readonly?: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], because?: Because, version: whole number, created: string, updated: string, deleted?: string, type: "money", data: { kind: "bill" | "subscription" | "payment" | "income" | "holding" | "account", amount: whole number, currency: string, due?: string, paid?: string, payee?: string, repeat?: Repeat, from?: string, account?: string, units?: number, symbol?: string, cost?: whole number, category?: string, split?: string[], owed?: { who: string, to: string, amount: whole number, on: string }[] } } | { id: string, title: string, space: "me" | string, owner: string, source: string, ref?: string, sealed: boolean, readonly?: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], because?: Because, version: whole number, created: string, updated: string, deleted?: string, type: "trip", data: { place?: string, notes?: string, parts: ({ id: string, kind: "flight" | "train" | "ferry" | "coach" | "car" | "stay" | "activity" | "other", title: string, starts: string, ends?: string, from?: string, to?: string, reference?: string, ticket?: string, notes?: string })[], packing?: string } }`
- **ItemPatch**: `{ version: whole number, title?: string, space?: "me" | string, starts?: string | null, ends?: string | null, allDay?: string | null, allDayUntil?: string | null, links?: string[], data?: { [name]: anything } }`
- **MailMessage**: `{ id: string, from: { name: string, address: string }, to: { name: string, address: string }[], cc: { name: string, address: string }[], at: string, html: string | null, text: string, images: "none" | "blocked" | "shown", files: { id: string, name: string, mime: string, size: whole number }[], state: "received" | "sending" | "sent" | "failed" | "draft", problem?: string, leaves?: string, subject?: string, bcc?: { name: string, address: string }[], replyTo?: string, reply?: string, quote?: "none" | "reply" | "forward" }`
- **MailRow**: `{ id: string, subject: string, from: string, address: string, preview: string, at: string, unread: boolean, count: whole number, labels: string[], later?: string, files: whole number, found: ({ kind: "bill" | "parcel" | "booking" | "time", say: string, item?: string, ref?: string })[] }`
- **Me**: `{ account: string, name: string, role: "owner" | "member" | "guest", email: string | null, zone: string, home: { label: string, lat: number, lon: number } | null, theme: "auto" | "light" | "dark", morning: string | null, pinned: string[], has: { password: boolean, passkeys: whole number, recovery: boolean, trusted: whole number, gen1: boolean, renew?: boolean }, epoch?: whole number, fresh: boolean, created: string }`
- **Member**: `{ account: string, name: string, role: "owner" | "edit" | "view", joined: string }`
- **Missing**: `{ source: string, label: string, since?: string, message: string }`
- **Moment**: `{ id: string, item?: string, type: "person" | "event" | "task" | "place" | "document" | "message" | "activity" | "money" | "trip", slot: "timed" | "all-day" | "to-do", at?: string, until?: string, title: string, detail?: string, source: string, from?: string, space: "me" | string, sealed?: boolean, because?: Because, actions: Action[], past: boolean }`
- **NewItem**: `{ type: "person", id?: string, title: string, space: "me" | string, sealed: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], data: { kind: "person" | "business", emails: string[], phones: string[], birthday?: string, address?: string, notes?: string, account?: string, same?: string[] } } | { type: "event", id?: string, title: string, space: "me" | string, sealed: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], data: { zone?: string, location?: string, notes?: string, repeat?: Repeat, except?: string[], series?: string, people?: string[], leave?: string, poll?: Poll, alerts?: whole number[] } } | { type: "task", id?: string, title: string, space: "me" | string, sealed: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], data: { due?: string, done?: string, notes?: string, list?: string, repeat?: Repeat, alert?: string, from?: string } } | { type: "place", id?: string, title: string, space: "me" | string, sealed: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], data: { lat: number, lon: number, address?: string, saved: boolean, home?: boolean } } | { type: "document", id?: string, title: string, space: "me" | string, sealed: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], data: { kind: "note" | "list" | "file" | "folder" | "route", body?: string, sealed?: string, checks?: { id: string, text: string, done: boolean }[], mime?: string, size?: whole number, file?: string, folder?: string, expires?: string, distance?: number, climb?: number, line?: string, heights?: number[], outside?: string } } | { type: "message", id?: string, title: string, space: "me" | string, sealed: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], data: { kind: "mail" | "chat" | "pigeon", from?: string, thread: string, preview?: string, unread?: boolean, lands?: string, miles?: number } } | { type: "activity", id?: string, title: string, space: "me" | string, sealed: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], data: { sport: "ride" | "run" | "swim" | "walk" | "strength" | "other", planned: boolean, minutes?: number, distance?: number, climb?: number, effort?: string, load?: number, power?: number, heart?: number, route?: string, notes?: string, indoor?: boolean, done?: boolean, outside?: string } } | { type: "money", id?: string, title: string, space: "me" | string, sealed: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], data: { kind: "bill" | "subscription" | "payment" | "income" | "holding" | "account", amount: whole number, currency: string, due?: string, paid?: string, payee?: string, repeat?: Repeat, from?: string, account?: string, units?: number, symbol?: string, cost?: whole number, category?: string, split?: string[], owed?: { who: string, to: string, amount: whole number, on: string }[] } } | { type: "trip", id?: string, title: string, space: "me" | string, sealed: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], data: { place?: string, notes?: string, parts: ({ id: string, kind: "flight" | "train" | "ferry" | "coach" | "car" | "stay" | "activity" | "other", title: string, starts: string, ends?: string, from?: string, to?: string, reference?: string, ticket?: string, notes?: string })[], packing?: string } }`
- **Plan**: `{ id: string, title: string, asked?: string, said?: string, steps: Step[], state: "proposed" | "done" | "part-done" | "undone" | "dismissed" | "expired", journal: string[], results: { step: string, ok: boolean, item?: string, message?: string }[], created: string, by: "ask" | "app" | "rule" }`
- **Poll**: `{ options: { id: string, starts: string, ends?: string, yes: string[] }[], settled?: string }`
- **Repeat**: `{ every: "day" | "week" | "month" | "year", interval: whole number, on?: whole number[], until?: string, count?: whole number, day?: whole number }`
- **Rule**: `{ id: string, label: string, detail: string, mode: "do" | "suggest" | "quiet", last?: string }`
- **Sealed**: `{ name: "chat" | "ask" | "sign" | "box" | "was", iv: string, box: string, epoch: whole number }`
- **Space**: `{ id: "me" | string, name: string, kind: "private" | "household" | "group", role: "owner" | "edit" | "view", members: Member[], version: whole number, created: string }`
- **Step**: `{ id: string, do: "create" | "change" | "remove" | "draft" | "move-session" | "rsvp", when?: string, say: string, said?: string, item?: NewItem, target?: string, patch?: ItemPatch, draft?: { to: string[], subject?: string, text: string, via: "mail" | "chat" }, args?: { [name]: anything } }`
- **Wrap**: `{ id: string, kind: "passkey" | "device" | "recovery" | "password" | "trusted", for: string, alg: string, salt?: string, iv?: string, box: string, epoch: whole number, created: string, left?: true }`
