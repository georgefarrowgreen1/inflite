<!-- Written by tools/docs.mjs from packages/contract. Change that, then run: npm run docs -->
# InFlite’s API

Everything InFlite’s own app does, it does through these. They’re at https://inflite.ai, and [openapi.json](openapi.json) says the same for programs.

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
| `day:read` | See your day, and how you like things |
| `items:read` | Read your events, tasks and places |
| `notes:read` | Read your notes, lists and files |
| `items:write` | Add, change and remove them, each with an undo |
| `people:read` | See the people you know |
| `mail:read` | Read your mail |
| `mail:send` | Send mail as you |
| `plans:write` | Propose plans, which you still approve here |
| `rides:read` | See your rides, training plan, sleep, heart rate and weight |
| `rides:write` | Save rides |
| `health:write` | Add health readings |
| `weather:read` | See the weather at your places |
| `money:read` | See your bills and balances |

Only a personal token can have `items:write`, `mail:send`, `rides:write` or `health:write`. An outside app never does, whatever it asks for: it puts changes forward with `plans.make`, and whoever let it in approves them. What an app may reach can be changed at any time, and it holds from its next request.

## Accounts, keys and permissions

### GET /v2/invites/{code}

Who asked, and what you’ll share. `invite.look`

- Who: anyone. At most 30 a minute
- Sent in the address: `{ code: string }`
- Answer: `{ from: string, space: { name: string, kind: string } | null, role: "owner" | "member" | "guest", expires: string }`

### POST /v2/invites

Invite someone. `invite.make`

- Who: signed in, confirmed with a passkey in the last ten minutes, not a guest. At most 20 a minute
- Sent in the body: `{ name?: string, email?: string, role?: "member" | "guest", space?: "me" | string, spaceName?: string, spaceKind?: "household" | "group", spaceRole?: "edit" | "view", friend?: boolean }`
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

### POST /v2/invites/accept

Use an invitation with the account you have. `invite.accept`

- Who: signed in. At most 10 a minute
- Sent in the body: `{ code: string }`
- Answer: `{ space: { name: string, kind: string } | null, already: boolean }`

### POST /v2/join/start

Begin joining: passkey options. `join.start`

- Who: anyone. At most 10 a minute
- Sent in the body: `{ invite: string, name: string }`
- Answer: `{ ceremony: string, options: { [name]: anything } }`

### POST /v2/join/finish

Finish joining with the new passkey and the locked account key. `join.finish`

- Who: anyone. At most 10 a minute
- Sent in the body: `{ ceremony: string, credential: { [name]: anything }, wraps: ({ id: string, kind: "passkey" | "device" | "recovery" | "password" | "trusted", for: string, alg: string, salt?: string, iv?: string, box: string, epoch: whole number, proof?: string, pub?: string })[], keys: { box: string, sign: string, kem?: string }, sealed: Sealed[], zone: string, device: string }`
- Answer: `{ me: Me }`

### POST /v2/signin/start

Begin signing in, or confirming it’s you. `signin.start`

- Who: anyone. At most 30 a minute
- Sent in the body: `{ purpose?: "signin" | "confirm" }`
- Answer: `{ ceremony: string, options: { [name]: anything } }`

### POST /v2/signin/finish

Finish signing in with a passkey. `signin.finish`

- Who: anyone. At most 30 a minute
- Sent in the body: `{ ceremony: string, credential: { [name]: anything }, device: string, zone?: string }`
- Answer: `{ me: Me, wraps: Wrap[], sealed: Sealed[], first?: true }`

### POST /v2/signin/current

Carry on with the InFlite account you’re already signed in to. `signin.gen1`

- Who: anyone. At most 30 a minute
- Sent in the body: `{ device: string, zone: string }`
- Answer: `{ me: Me, wraps: Wrap[], sealed: Sealed[], first: boolean }`

### POST /v2/signin/current/look

Whose InFlite account this browser is already signed in to. Nobody is signed in by it. `signin.gen1.look`

- Who: anyone. At most 30 a minute
- Answer: `{ name: string | null, known: boolean, same: boolean, at: string | null, passkey?: boolean, shut?: boolean }`

### POST /v2/signin/qr

Sign in here using a phone. `signin.qr.start`

- Who: anyone. At most 10 a minute
- Sent in the body: `{ device: string, key: string, kem?: string }`
- Answer: `{ id: string, secret: string, url: string, expires: string }`

### POST /v2/signin/qr/{id}/wait

Has the phone agreed? Once it has, it shows a code, and sending that signs this device in. `signin.qr.wait`

- Who: anyone. At most 120 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ secret: string, code?: string }`
- Answer: `{ state: "waiting" | "seen" | "approved" | "refused" | "expired", me?: Me, wrap?: Wrap, sealed?: Sealed[] }`

### GET /v2/signin/qr/{id}

What’s asking to sign in. `signin.qr.look`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ device: string, where: string | null, here: string | null, key: string, kem?: string, expires: string }`

### POST /v2/signin/qr/{id}/answer

Let it in, or don’t. `signin.qr.answer`

- Who: signed in, confirmed with a passkey in the last ten minutes
- Sent in the address: `{ id: string }`
- Sent in the body: `{ yes: boolean, wrap?: { id: string, kind: "passkey" | "device" | "recovery" | "password" | "trusted", for: string, alg: string, salt?: string, iv?: string, box: string, epoch: whole number, proof?: string, pub?: string } }`
- Answer: `{ ok: true, code?: string }`

### POST /v2/signin/code

Send a code to your address, when you’ve no other way in. The answer’s the same whether or not anybody has it. `signin.code`

- Who: anyone. At most 5 a minute
- Sent in the body: `{ email: string }`
- Answer: `{ id: string, expires: string }`

### POST /v2/signin/back/{id}

Back in, with the code that was sent or a link you were given. `signin.back`

- Who: anyone. At most 10 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ code: string, device: string, zone: string }`
- Answer: `{ me: Me, wraps: Wrap[], sealed: Sealed[] }`

### POST /v2/signin/back/{id}/stop

Stop a way in that you didn’t ask for, with the link that told you of it. `signin.stop`

- Who: anyone. At most 10 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ stop: string }`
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

You. An app or a token hears your name, clock and units, and your home only if it may see the weather at your places. `me.get`

- Who: signed in, or `day:read`
- Answer: `Me`

### PATCH /v2/me

Change your name, home, look, units, what Today shows or what you’re told. `me.change`

- Who: signed in
- Sent in the body: `{ name?: string, zone?: string, home?: { label: string, lat: number, lon: number } | null, theme?: "auto" | "light" | "dark", morning?: string | null, pinned?: string[], units?: { temp: "c" | "f", speed: "kmh" | "mph" | "ms" | "kn", rain: "mm" | "in", distance: "km" | "mi", pressure: "hpa" | "inhg" | "mmhg" } | null, quiet?: string | null, off?: ("weather" | "mail" | "chat" | "money" | "fitness" | "space")[], ride?: "all" | "apps" | "none" | null, day?: { off: ("weather" | "birthdays" | "trips" | "training" | "money" | "pigeons")[], order: ("weather" | "whole" | "birthdays" | "trips" | "training" | "money" | "pigeons")[] }, setup?: { shut: boolean }, tip?: { of: "mail" | "money" | "astra", is: "opened" | "away" } }`
- Answer: `Me`

### GET /v2/me/export

Everything InFlite holds about you. `me.export`

- Who: signed in, confirmed with a passkey in the last ten minutes. At most 3 a minute
- Answer: bytes

### DELETE /v2/me

Delete your account and everything in it, in fourteen days. Until then it can be kept. `me.delete`

- Who: signed in, confirmed with a passkey in the last ten minutes. At most 3 a minute
- Sent in the body: `{ sure: "delete my account", now?: true }`
- Answer: `{ ok: true, leaves: string | null }`

### POST /v2/me/keep

Keep the account you asked to delete. `me.keep`

- Who: signed in. At most 10 a minute
- Answer: `Me`

### POST /v2/me/email

Use another email address: a code is sent to it. `email.change`

- Who: signed in, confirmed with a passkey in the last ten minutes. At most 5 a minute
- Sent in the body: `{ email: string }`
- Answer: `{ to: string, expires: string }`

### POST /v2/me/email/confirm

The code that was sent there. `email.confirm`

- Who: signed in. At most 10 a minute
- Sent in the body: `{ code: string }`
- Answer: `{ account: string, name: string, role: "owner" | "member" | "guest", email: string | null, zone: string, home: { label: string, lat: number, lon: number } | null, theme: "auto" | "light" | "dark", morning: string | null, pinned: string[], has: { password: boolean, passkeys: whole number, recovery: boolean, trusted: whole number, gen1: boolean, older?: "here" | "gone", renew?: boolean, oldKey?: boolean, earlier?: boolean }, epoch?: whole number, fresh: boolean, created: string, units: { temp: "c" | "f", speed: "kmh" | "mph" | "ms" | "kn", rain: "mm" | "in", distance: "km" | "mi", pressure: "hpa" | "inhg" | "mmhg" } | null, quiet: string | null, off: ("reminder" | "morning" | "weather" | "mail" | "chat" | "money" | "fitness" | "space" | "account")[], ride: "all" | "apps" | "none" | null, leaves?: string, removed?: true, day?: { off: ("weather" | "birthdays" | "trips" | "training" | "money" | "pigeons")[], order: ("weather" | "whole" | "birthdays" | "trips" | "training" | "money" | "pigeons")[] }, setup: { shut: boolean }, tips?: ("mail" | "money" | "astra")[], emailProved: boolean }`

### DELETE /v2/me/email

Keep the address you have. `email.cancel`

- Who: signed in
- Answer: `{ ok: true }`

### POST /v2/undo-email

Put an old address back, with the link that was sent to it. `email.undo`

- Who: anyone. At most 10 a minute
- Sent in the body: `{ code: string }`
- Answer: `{ email: string | null }`

### POST /v2/reports

Tell whoever runs InFlite about a problem, or a person. `report.make`

- Who: signed in. At most 5 a minute
- Sent in the body: `{ kind: "problem" | "crash" | "person", words: string, about?: string, page?: string, version?: string, detail?: string }`
- Answer: `{ code: string }`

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
- Sent in the address: `{ name: "chat" | "ask" | "sign" | "box" | "kem" }`
- Sent in the body: `{ iv: string, box: string, epoch: whole number, pub?: string, proof?: string }`
- Answer: `{ ok: true }`

### POST /v2/keys

Set up the account key on an account that has none. `keys.start`

- Who: signed in, confirmed with a passkey in the last ten minutes
- Sent in the body: `{ again?: true, keys: { box: string, sign: string, kem?: string }, wraps: ({ id: string, kind: "passkey" | "device" | "recovery" | "password" | "trusted", for: string, alg: string, salt?: string, iv?: string, box: string, epoch: whole number, proof?: string, pub?: string })[], sealed: Sealed[] }`
- Answer: `{ ok: true }`

### POST /v2/keys/replace

A new account key in place of one someone else may have. Every other locked copy goes. `keys.replace`

- Who: signed in, confirmed with a passkey in the last ten minutes. At most 5 a minute
- Sent in the body: `{ from: whole number, over?: true, keys: { box: string, sign: string, kem?: string }, chat: string, kem?: string | "lost", others: boolean, sealed: Sealed[], wraps: ({ id: string, kind: "passkey" | "device" | "recovery" | "password" | "trusted", for: string, alg: string, salt?: string, iv?: string, box: string, epoch: whole number, proof?: string, pub?: string })[], proof: string }`
- Answer: `{ ok: true }`

### GET /v2/keys/earlier

The locked copies of the account key you had before you started again, while they’re kept. `keys.earlier`

- Who: signed in
- Answer: `{ earlier: { epoch: whole number, until: string, keys: { box: string, sign: string }, wraps: Wrap[], sealed: Sealed[] } | null, others?: { epoch: whole number, until: string, keys: { box: string, sign: string }, wraps: Wrap[], sealed: Sealed[] }[] }`

### POST /v2/keys/earlier

Bring your earlier account key back beside the one you have, so that what it locked opens again. `keys.join`

- Who: signed in, confirmed with a passkey in the last ten minutes. At most 5 a minute
- Sent in the body: `{ epoch: whole number, was: Sealed, kem?: string | "lost", proofs: { now: string, then: string } }`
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
- Answer: `{ account: string, name: string, keys: { box: string, sign: string, kem?: string }, chat?: string }`

### POST /v2/recover/start

Get back in with a recovery key, or someone you trust. `recover.start`

- Who: anyone. At most 5 a minute
- Sent in the body: `{ account: string, by: "recovery" | "trusted", commit?: string, helper?: string, instead?: { id: string, secret: string, wrong?: boolean }, proof?: string }`
- Answer: `{ id: string, secret: string, wrap?: Wrap, sealed?: Sealed[], expires: string }`

### POST /v2/recover/{id}/wait

Has the person you trust helped?. `recover.wait`

- Who: anyone. At most 60 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ secret: string, key?: string, nonce?: string, kem?: string }`
- Answer: `{ state: "waiting" | "answered" | "held" | "ready" | "refused" | "expired", part?: string, by?: string, from?: string, expires?: string, whose?: { account: string, name: string, email: string | null, joined: string, spaces?: string[] }, wrap?: Wrap, sealed?: Sealed[] }`

### GET /v2/recover/asks

People asking you to help them back in: one of each, however many times they’ve asked. `recover.asks`

- Who: signed in
- Sent in the query: `{ waiting?: "yes" }`
- Answer: `{ asks: ({ account: string, name: string, was?: string, email: string | null, since: string, taken: boolean, requests: { id: string, commit: string, key?: string, nonce?: string, kem?: string, expires: string }[] })[] }`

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

- Who: signed in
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
- Answer: `{ access: Access[], recent: ({ at: string, say: string, where: string | null })[], held?: ({ id: string, how: "trusted" | "code" | "owner" | "key", by: string, where: string | null, at: string, from: string })[] }`

### DELETE /v2/access/{id}

End one of them. `access.end`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### PATCH /v2/access/{id}

Change what an app may reach. Less is at once; more is for someone who’s just confirmed it’s them. `access.set`

- Who: signed in. At most 30 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ scopes?: ("day:read" | "items:read" | "notes:read" | "items:write" | "people:read" | "mail:read" | "mail:send" | "plans:write" | "rides:read" | "rides:write" | "health:write" | "weather:read" | "money:read")[], spaces?: "all" | string[], acts?: "ask" | "chat" | "own", until?: string | null, more?: { scopes: ("day:read" | "items:read" | "notes:read" | "items:write" | "people:read" | "mail:read" | "mail:send" | "plans:write" | "rides:read" | "rides:write" | "health:write" | "weather:read" | "money:read")[], spaces: string[], until: string }, busy?: boolean, hour?: { scopes: ("day:read" | "items:read" | "notes:read" | "items:write" | "people:read" | "mail:read" | "mail:send" | "plans:write" | "rides:read" | "rides:write" | "health:write" | "weather:read" | "money:read")[], spaces: string[] } }`
- Answer: `{ access: Access }`

### POST /v2/access/{id}/hold

Pause an app, or let it go on. Letting it go on is for someone who’s just confirmed it’s them. `access.hold`

- Who: signed in. At most 30 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ on: boolean }`
- Answer: `{ ok: true }`

### GET /v2/access/{id}/wanted

What an app is asking to see, if it asked in the last ten minutes. `access.wanted`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ name: string, what: "day" | "notes" | "people" | "training" | "mail" | "money" | "shared", known: boolean, reach: Reach }`

### POST /v2/access/{id}/more

Let an app see what it’s asking to, or don’t. Yes is for someone who’s just confirmed it’s them. `access.more`

- Who: signed in. At most 30 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ yes: false, what: "day" | "notes" | "people" | "training" | "mail" | "money" | "shared" } | { yes: true, what: "day" | "notes" | "people" | "training" | "mail" | "money" | "shared", spaces?: string[], hour: boolean }`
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
- Sent in the body: `{ name: string, scopes: ("day:read" | "items:read" | "notes:read" | "items:write" | "people:read" | "mail:read" | "mail:send" | "plans:write" | "rides:read" | "rides:write" | "health:write" | "weather:read" | "money:read")[], days?: whole number, here?: boolean }`
- Answer: `{ id: string, token: string, expires: string }`

### POST /v2/owner/older

Those older accounts really have gone. `older.agree`

- Who: InFlite’s owner
- Sent in the body: `{ n: whole number }`
- Answer: `{ ok: true }`

### GET /v2/owner/reports

What people have reported. `report.list`

- Who: InFlite’s owner
- Sent in the query: `{ state?: "open" | "closed" }`
- Answer: `{ reports: ({ id: string, code: string, kind: string, by?: { account: string, name: string }, about?: { account: string, name: string }, words: string, page?: string, version?: string, device?: string, detail?: string, state: "open" | "closed", answer?: string, at: string })[] }`

### POST /v2/owner/reports/{id}/close

Done with a report, with an answer if there is one. `report.close`

- Who: InFlite’s owner
- Sent in the address: `{ id: string }`
- Sent in the body: `{ answer?: string }`
- Answer: `{ ok: true }`

### GET /v2/owner/assistants

Which assistants people may connect, and how many people have one. `assistants.get`

- Who: InFlite’s owner
- Answer: `{ who: "anyone" | "checked" | "off", connected: whole number }`

### PUT /v2/owner/assistants

Choose which assistants people may connect. It holds for those connected already, from their next request, and none of them is lost. `assistants.set`

- Who: InFlite’s owner. At most 30 a minute
- Sent in the body: `{ who: "anyone" | "checked" | "off" }`
- Answer: `{ who: "anyone" | "checked" | "off", connected: whole number }`

### GET /v2/owner/people

Everyone here, and how each would get back in. `people.all`

- Who: InFlite’s owner. At most 30 a minute
- Answer: `{ people: ({ account: string, name: string, role: "owner" | "member" | "guest", email: string | null, state: "here" | "waiting" | "leaving", made: string, used: string | null, devices: whole number, apps: whole number, back: { passkeys: whole number, recovery: boolean, trusted: whole number, email: boolean }, bytes?: whole number, leaves?: string })[], invites: ({ id: string, by: { account: string, name: string }, name: string | null, role: "owner" | "member" | "guest", made: string, expires: string })[], log: { at: string, say: string }[] }`

### PUT /v2/owner/people/{id}/role

Make someone a member or a guest. `people.role`

- Who: InFlite’s owner
- Sent in the address: `{ id: string }`
- Sent in the body: `{ role: "member" | "guest" }`
- Answer: `{ ok: true }`

### POST /v2/owner/people/{id}/end

Sign someone out everywhere. `people.end`

- Who: InFlite’s owner
- Sent in the address: `{ id: string }`
- Answer: `{ ended: whole number }`

### DELETE /v2/owner/people/{id}

Remove someone and everything of theirs, in fourteen days. `people.remove`

- Who: InFlite’s owner
- Sent in the address: `{ id: string }`
- Sent in the body: `{ sure: true, now?: true }`
- Answer: `{ leaves: string | null }`

### POST /v2/owner/people/{id}/keep

Keep someone who was going. `people.keep`

- Who: InFlite’s owner
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### DELETE /v2/owner/invites/{id}

Take back anyone’s invitation. `people.uninvite`

- Who: InFlite’s owner
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### GET /v2/owner/letters

What the contact form has brought. `letter.list`

- Who: InFlite’s owner
- Answer: `{ letters: { id: string, name: string, email: string, words: string, at: string, read: boolean }[], flooded?: string }`

### POST /v2/owner/letters/{id}/read

Read it. `letter.read`

- Who: InFlite’s owner
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### DELETE /v2/owner/letters/{id}

Remove it. `letter.remove`

- Who: InFlite’s owner
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### POST /v2/owner/first/bring

Bring people across from the older InFlite, ten at a time. `first.bring`

- Who: InFlite’s owner. At most 5 a minute
- Answer: `{ brought: whole number, left: whole number, stuck: whole number }`

### GET /v2/left

Which first-generation account was this person’s, to find what it left on this device. `left.look`

- Who: signed in, not a guest, or `rides:read`
- Answer: `{ account: string | null, on: boolean }`

## The day, items, people, the library, spaces, rules and plans

### GET /v2/day

Everything on a day or a run of days, in time order. `day.get`

- Who: signed in, or `day:read`
- Sent in the query: `{ from: string, to?: string, space?: "me" | string }`
- Answer: `{ days: DayView[], now: string, missing: Missing[] }`
- Ask’s tool: `read_day`

### GET /v2/items

Items, newest change first. `items.list`

- Who: signed in, or `items:read`, or `notes:read`
- Sent in the query: `{ type?: "person" | "event" | "task" | "place" | "document" | "message" | "activity" | "money" | "trip", space?: "me" | string, link?: string, from?: string, to?: string, cursor?: string, limit?: whole number }`
- Answer: `{ items: Item[], next: string | null }`

### GET /v2/day/gaps

Free time on a day or a run of days. What’s on all day isn’t in the way, and nor is anything you haven’t let this see, unless you let it know when you’re busy. It goes by how you like things: never earlier than you start, in time you keep clear, or closer to anything than you like. `day.gaps`

- Who: signed in, or `day:read`
- Sent in the query: `{ from: string, to: string, minutes: whole number, after?: string, before?: string }`
- Answer: `{ gaps: { start: string, end: string }[] }`
- Ask’s tool: `find_free_time`

### GET /v2/items/{id}

One item, and what it’s linked to. `items.get`

- Who: signed in, or `items:read`, or `notes:read`
- Sent in the address: `{ id: string }`
- Answer: `{ item: Item, linked: Brief[], weather: Hour | null, history: Entry[] }`
- Ask’s tool: `read_item`

### POST /v2/items

Add one. `items.make`

- Who: signed in, or `items:write`. At most 240 a minute
- Sent in the body: `NewItem`
- Answer: `{ item: Item, journal: string }`

### PATCH /v2/items/{id}

Change one. `items.change`

- Who: signed in, or `items:write`. At most 600 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `ItemPatch`
- Answer: `{ item: Item, journal: string, version?: whole number }`

### DELETE /v2/items/{id}

Remove one. `items.remove`

- Who: signed in, or `items:write`
- Sent in the address: `{ id: string }`
- Sent in the query: `{ version: whole number, all?: "0" | "1" }`
- Answer: `{ journal: string, count: whole number }`

### PUT /v2/items/{id}/pin

Keep it at the top of your Library, or don’t. `items.pin`

- Who: signed in, or `items:write`
- Sent in the address: `{ id: string }`
- Sent in the body: `{ on: boolean }`
- Answer: `{ ok: true }`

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

- Who: signed in, or `items:read`, or `notes:read`
- Sent in the query: `{ kind?: "all" | "note" | "list" | "file" | "trip" | "route", folder?: string, space?: "me" | string, cursor?: string, limit?: whole number }`
- Answer: `{ items: Brief[], next: string | null, pinned: Brief[] }`

### GET /v2/search

Find anything that isn’t sealed. `search`

- Who: signed in, or `items:read`, or `notes:read`
- Sent in the query: `{ q: string, type?: "person" | "event" | "task" | "place" | "document" | "message" | "activity" | "money" | "trip", limit?: whole number }`
- Answer: `{ results: ({ id: string, type: "person" | "event" | "task" | "place" | "document" | "message" | "activity" | "money" | "trip", title: string, kind?: string, detail?: string, end?: string, space: "me" | string, sealed?: boolean, shared?: boolean, source: string, updated: string, snippet?: string })[] }`
- Ask’s tool: `search`

### POST /v2/files

Begin a file of any size up to 5 GB. `file.start`

- Who: signed in, not a guest, or `items:write`
- Sent in the body: `{ name: string, size: whole number, mime: string, space?: "me" | string, folder?: string, replaces?: string, from?: string }`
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

- Who: signed in, or `notes:read`
- Sent in the address: `{ id: string }`
- Answer: bytes

### GET /v2/files/{id}/versions

A file as it is, and as it was before, newest first. `file.versions`

- Who: signed in, or `notes:read`
- Sent in the address: `{ id: string }`
- Answer: `{ now: { id: string, name: string, size: whole number, mime: string, made: string, who?: string }, versions: { id: string, name: string, size: whole number, mime: string, made: string, who?: string }[] }`

### GET /v2/files/{id}/versions/{version}

An earlier version itself. `file.version`

- Who: signed in, or `notes:read`
- Sent in the address: `{ id: string, version: string }`
- Answer: bytes

### POST /v2/files/{id}/versions/{version}/restore

Put an earlier version back. What it is now becomes one. `file.back`

- Who: signed in, or `items:write`
- Sent in the address: `{ id: string, version: string }`
- Answer: `{ item: Item, journal: string }`

### POST /v2/files/{id}/copy

Copy a file, or a folder and what’s in it. `file.copy`

- Who: signed in, not a guest, or `items:write`
- Sent in the address: `{ id: string }`
- Sent in the body: `{ space?: "me" | string, folder?: string | null, name?: string }`
- Answer: `{ item: Item, journal: string, count: whole number }`

### GET /v2/room

How much room your files take, and what takes most. `files.room`

- Who: signed in, or `notes:read`
- Answer: `{ used: whole number, limit: whole number, bin: whole number, versions: whole number, count: whole number, largest: ({ id: string, type: "person" | "event" | "task" | "place" | "document" | "message" | "activity" | "money" | "trip", title: string, kind?: string, detail?: string, end?: string, space: "me" | string, sealed?: boolean, shared?: boolean, source: string, updated: string, size: whole number })[], drive?: { who: string, state: "on" | "back" | "off", count: whole number, size: whole number, used?: whole number, limit?: whole number, folder?: string, full: boolean, here: { count: whole number, size: whole number }, moving?: { of: whole number, done: whole number } }, now: string }`

### GET /v2/drive

Which of your files are in your Google Drive. `drive.look`

- Who: signed in, not a guest
- Answer: `{ files: { item: string, file: string }[], folder?: string }`

### PUT /v2/drive

Move what’s here to your Google Drive, bring it all back and then disconnect, or stop doing either. `drive.set`

- Who: signed in, not a guest. At most 30 a minute
- Sent in the body: `{ do: "all" | "back" | "stop" }`
- Answer: `{ ok: true }`

### POST /v2/versions/empty

Remove for good what your files were before, up to a time: all of them, or one file’s. `versions.empty`

- Who: signed in. At most 10 a minute
- Sent in the body: `{ before: string, item?: string }`
- Answer: `{ count: whole number }`

### GET /v2/bin

What’s been removed and can be put back, newest first. `bin.list`

- Who: signed in, or `items:read`
- Sent in the query: `{ kind?: "note" | "list" | "file" | "route" | "event" | "task" | "person" | "place" | "activity" | "money" | "trip", q?: string, cursor?: string, limit?: whole number }`
- Answer: `{ items: ({ id: string, type: "person" | "event" | "task" | "place" | "document" | "message" | "activity" | "money" | "trip", title: string, kind?: string, detail?: string, end?: string, space: "me" | string, sealed?: boolean, shared?: boolean, source: string, updated: string, removed: string, goes: string, who?: string, folder?: string, inside: whole number, mine: boolean })[], next: string | null, kinds: ({ kind: "note" | "list" | "file" | "route" | "event" | "task" | "person" | "place" | "activity" | "money" | "trip", count: whole number, mine: whole number })[], now: string }`

### POST /v2/bin/{id}/restore

Put it back, and for a folder what went with it. `bin.restore`

- Who: signed in, or `items:write`
- Sent in the address: `{ id: string }`
- Answer: `{ item: Item, count: whole number, folder: boolean }`

### DELETE /v2/bin/{id}

Remove it for good. `bin.remove`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ count: whole number }`

### POST /v2/bin/empty

Remove for good what you added to the Bin before a time. `bin.empty`

- Who: signed in. At most 10 a minute
- Sent in the body: `{ before: string }`
- Answer: `{ count: whole number }`

### GET /v2/photos

Who has a photo you may see, and which. `photo.list`

- Who: signed in, or `people:read`
- Answer: `{ photos: { account: string, v: string }[] }`

### PUT /v2/photos/me

Your photo, a JPEG. `photo.put`

- Who: signed in. At most 10 a minute
- Sent: bytes
- Answer: `{ v: string }`

### DELETE /v2/photos/me

Take your photo away. `photo.remove`

- Who: signed in
- Answer: `{ ok: true }`

### GET /v2/photos/{account}

Someone’s photo. `photo.get`

- Who: signed in, or `people:read`
- Sent in the address: `{ account: string }`
- Sent in the query: `{ v?: string }`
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
- Sent in the body: `{ title: string, asked?: string, said?: string, steps: Step[], instead?: string }`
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
- Sent in the body: `{ steps?: string[], mark?: string }`
- Answer: `{ plan: Plan, yeses?: whole number, chat?: true }`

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

### POST /v2/plans/wish

Find times that work for several new things together, as a plan that waits for a yes. Say what you’d like and InFlite looks at their day, the way there, the weather and daylight, and how they like things. `plans.wish`

- Who: signed in, or `plans:write`. At most 20 a minute
- Sent in the body: `{ title: string, things: ({ title: string, type: "event" | "task" | "activity", sport?: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", minutes: whole number, from: string, to: string, around?: string, where?: string, outdoors?: boolean })[] }`
- Answer: `{ plan?: Plan, offers: ({ key: string, title: string, times: { start: string, end: string, leave?: string, sky?: string }[], moved?: "busy" | "far" | "wet" | "dark" | "likes", none?: "full" | "wet" | "far" | "dark" | "never", unchecked?: ("weather" | "travel" | "dark")[] })[], unseen: boolean, say: string }`
- Ask’s tool: `plan_times`

### GET /v2/items/{id}/better

Whether something that’s planned is at a good time, and when would be better: dry and light if it’s outdoors, clear of what else is on, and as they like things. `items.better`

- Who: signed in, or `day:read`, or `items:read`. At most 60 a minute
- Sent in the address: `{ id: string }`
- Sent in the query: `{ to?: string }`
- Answer: `{ id: string, title: string, now?: { start: string, end: string }, fine: boolean, times: { start: string, end: string, leave?: string, sky?: string }[], moved?: "busy" | "far" | "wet" | "dark" | "likes", none?: "full" | "wet" | "far" | "dark" | "never", unchecked?: ("weather" | "travel" | "dark")[], unseen: boolean, say: string }`
- Ask’s tool: `find_better_time`

### POST /v2/plans/{id}/move

Move one thing in a plan to another of the times on offer. It’s a new plan in place of that one, and the rest are worked out again. `plans.move`

- Who: signed in, or `plans:write`. At most 60 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ step: string, start: string }`
- Answer: `{ plan?: Plan, offers: ({ key: string, title: string, times: { start: string, end: string, leave?: string, sky?: string }[], moved?: "busy" | "far" | "wet" | "dark" | "likes", none?: "full" | "wet" | "far" | "dark" | "never", unchecked?: ("weather" | "travel" | "dark")[] })[], unseen: boolean, say: string }`

### GET /v2/plans/{id}/checked

What was looked at to find a plan’s times, and what an assistant had first. `plans.checked`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ title: string, by?: string, waiting: boolean, unseen: boolean, from: string, to: string, things: ({ key: string, title: string, times: { start: string, end: string, leave?: string, sky?: string }[], moved?: "busy" | "far" | "wet" | "dark" | "likes", none?: "full" | "wet" | "far" | "dark" | "never", unchecked?: ("weather" | "travel" | "dark")[], type: "event" | "task" | "activity", sport?: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", had?: string, why: ("busy" | "far" | "wet" | "dark" | "likes")[], into?: { title: string, start: string } })[] }`

### GET /v2/likes

What the person likes: nothing before a time, room between things, times they keep clear, and lines in their own words. None of it allows anything. `likes.get`

- Who: signed in, or `day:read`
- Answer: `{ about: string, times: { before: string | null, room: whole number, clear: { days: whole number[], from: string, to: string }[] }, words: ({ id: string, say: string, by: "person" | "assistant", who?: string, known?: boolean })[] }`
- Ask’s tool: `read_likes`

### PUT /v2/likes

What InFlite checks itself: only what’s sent changes. `likes.set`

- Who: signed in
- Sent in the body: `{ before?: string | null, room?: whole number, clear?: { days: whole number[], from: string, to: string }[] }`
- Answer: `{ ok: true }`

### POST /v2/likes

A line of your own. `likes.add`

- Who: signed in. At most 30 a minute
- Sent in the body: `{ say: string }`
- Answer: `{ id: string }`

### PATCH /v2/likes/{id}

Put a line another way. `likes.change`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the body: `{ say: string }`
- Answer: `{ ok: true }`

### DELETE /v2/likes/{id}

Take a line away. `likes.remove`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### GET /v2/likes/waiting

Lines an assistant suggested, which wait seven days for you. `likes.waiting`

- Who: signed in
- Answer: `{ waiting: { id: string, say: string, who: string, known: boolean, mailed: boolean, at: string }[] }`

### POST /v2/likes/{id}/answer

Remember what an assistant suggested, as it is or put another way, or don’t. `likes.answer`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the body: `{ yes: boolean, say?: string }`
- Answer: `{ ok: true }`

### POST /v2/likes/suggest

Suggest a line about how the person likes things: give them the link that comes back, as nothing is remembered until they open it and say yes there. `likes.suggest`

- Who: signed in, or `plans:write`. At most 10 a minute
- Sent in the body: `{ say: string }`
- Answer: `{ open: string }`
- Ask’s tool: `suggest_like`

### GET /v2/journal

Every change: who, why, and the way back. `journal.list`

- Who: signed in
- Sent in the query: `{ item?: string, space?: "me" | string, cursor?: string, limit?: whole number }`
- Answer: `{ entries: Entry[], next: string | null }`

### GET /v2/changes

What’s been added, changed or removed lately, newest first, and by whom. Each thing is there once, as it was last changed. `changes.list`

- Who: signed in, or `items:read`, or `notes:read`, or `rides:read`
- Sent in the query: `{ since?: string }`
- Answer: `{ since: string, changes: ({ at: string, by: "you" | "member" | "rule" | "ask" | "connector" | "token", who?: string, say: string, item?: string, type?: "person" | "event" | "task" | "place" | "document" | "message" | "activity" | "money" | "trip", title?: string, gone?: true, times?: whole number })[], more: whole number }`
- Ask’s tool: `whats_new`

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
- Answer: `{ place: string, lat: number, lon: number, zone: string, temp?: "c" | "f", say: string, why?: string, now: { temp: number, feels: number, wind: number, sky: "sun" | "moon" | "cloud" | "part" | "rain" | "snow" | "storm" | "fog", label: string, gust?: number, dir?: number, humidity?: number, dew?: number, pressure?: number, trend?: number, visibility?: number, uv?: number }, hours: Hour[], soon: { at: string, time: string, mm: number, snow?: boolean }[], days: ({ date: string, high: number, low: number, mm: number, chance?: number, wind: number, sky: "sun" | "moon" | "cloud" | "part" | "rain" | "snow" | "storm" | "fog", sunrise?: string, sunset?: string, say: string, gust?: number, dir?: number, uv?: number, sun?: whole number, sure?: { level: "high" | "medium" | "low", models: whole number, wet: whole number, high: anything[] } })[], air: { index: whole number, fine?: number, pollen: { kind: string, level: "low" | "moderate" | "high" | "very high" } | null } | null, sea: { km: whole number, temp?: number, wave?: number, tides: { at: string, high: boolean }[] } | null, missing: ("air" | "sea" | "models")[], warnings: ({ title: string, level: "yellow" | "amber" | "red", from: string, to?: string, text: string, issuer?: string, area?: string, id?: string, advice?: string, url?: string })[], checked: boolean, covered: boolean, unread?: "floods", updated: string, corrected?: true, ground?: number, credit: string }`
- Ask’s tool: `weather`

### GET /v2/weather/saved

Your saved places, and how it is at each now. `weather.places`

- Who: signed in, or `weather:read`
- Answer: `{ places: ({ id?: string, label: string, lat: number, lon: number, home?: boolean, now: { temp: number, sky: "sun" | "moon" | "cloud" | "part" | "rain" | "snow" | "storm" | "fog", label: string, high: number, low: number } | null })[] }`

### GET /v2/weather/places

Find a place by name. `weather.find`

- Who: anyone. At most 60 a minute
- Sent in the query: `{ q: string }`
- Answer: `{ places: { label: string, detail?: string, area?: string, lat: number, lon: number }[] }`

### GET /v2/weather/warnings

Official warnings at a place, with where they cover. `weather.warnings`

- Who: anyone, or `weather:read`. At most 60 a minute
- Sent in the query: `{ lat: number, lon: number }`
- Answer: `{ warnings: ({ id: string, title: string, level: "yellow" | "amber" | "red", from: string, to?: string, issuer?: string, url?: string, areas: number[][] })[], checked: boolean, covered: boolean, unread?: "floods" }`

### GET /v2/weather/more

Good times to be out, what’s changed since yesterday, and how it compares with other years. `weather.more`

- Who: anyone, or `weather:read`. At most 30 a minute
- Sent in the query: `{ lat: number, lon: number, temp?: "c" | "f", speed?: "kmh" | "mph" | "ms" | "kn", rain?: "mm" | "in" }`
- Answer: `{ best: ({ outing: "run" | "walk" | "ride" | "golf" | "sail" | "garden" | "tennis" | "hike" | "bbq" | "swim", from: string, to: string, how: "great" | "good" | "fair", say: string })[], none: ("run" | "walk" | "ride" | "golf" | "sail" | "garden" | "tennis" | "hike" | "bbq" | "swim")[], also: ({ what: "washing" | "stars" | "sunset", from: string, to?: string, say: string })[], changed: { since: string, say: string, days: { date: string, say: string }[] } | null, normal: { date: string, say: string, high: number, low: number, usual: { low: number, mid: number, high: number }, wet: number, record?: { high: { temp: number, year: whole number }, low: { temp: number, year: whole number } }, from: whole number, to: whole number } | null, solar: { days: ({ date: string, sunny: { from: string, to: string }[], best: { from: string, to: string } | null, kwh?: number, hours: { at: string, power: number }[], each: { roof: string, name: string, sunny: { from: string, to: string }[] }[] })[] } | null, missing: ("best" | "changed" | "normal" | "solar")[] }`

### GET /v2/weather/record

How close the forecast has been, against the nearest airport’s reports. `weather.record`

- Who: anyone, or `weather:read`. At most 30 a minute
- Sent in the query: `{ lat: number, lon: number }`
- Answer: `{ record: { station: string, km: whole number, days: whole number, high: number, low: number, corrected: boolean } | null }`

### GET /v2/weather/choices

What you want from Weather. `weather.choices`

- Who: signed in
- Answer: `{ choices: { rain: ("home" | string)[], warn: ("home" | string)[], outings: ("run" | "walk" | "ride" | "golf" | "sail" | "garden" | "tennis" | "hike" | "bbq" | "swim")[], also: ("washing" | "stars" | "sunset")[], roofs: ({ id: string, name: string, lat: number, lon: number, place: string, faces: "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "nw", pitch: whole number, kw: number | null })[], sun: boolean, commute: { on: boolean, am: string, pm: string } | null, page: { order: ("tips" | "changed" | "map" | "strip" | "panels" | "good" | "hours" | "days" | "usual" | "detail" | "sure" | "record")[], off: ("tips" | "changed" | "map" | "strip" | "panels" | "good" | "hours" | "days" | "usual" | "detail" | "sure" | "record")[] } | null }, places: ({ key: "home" | string, label: string })[], older: { rain: string[], warn: string[], emails: boolean, ready: boolean, left: boolean, stays?: true } | null, olderSun: { ready: boolean } | null }`

### PATCH /v2/weather/choices

Change what you want from Weather. `weather.choose`

- Who: signed in
- Sent in the body: `{ rain?: ("home" | string)[], warn?: ("home" | string)[], outings?: ("run" | "walk" | "ride" | "golf" | "sail" | "garden" | "tennis" | "hike" | "bbq" | "swim")[], also?: ("washing" | "stars" | "sunset")[], roofs?: ({ id: string, name: string, lat: number, lon: number, place: string, faces: "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "nw", pitch: whole number, kw: number | null })[], sun?: boolean, commute?: { on: boolean, am: string, pm: string } | null, page?: { order: ("tips" | "changed" | "map" | "strip" | "panels" | "good" | "hours" | "days" | "usual" | "detail" | "sure" | "record")[], off: ("tips" | "changed" | "map" | "strip" | "panels" | "good" | "hours" | "days" | "usual" | "detail" | "sure" | "record")[] } | null }`
- Answer: `{ choices: { rain: ("home" | string)[], warn: ("home" | string)[], outings: ("run" | "walk" | "ride" | "golf" | "sail" | "garden" | "tennis" | "hike" | "bbq" | "swim")[], also: ("washing" | "stars" | "sunset")[], roofs: ({ id: string, name: string, lat: number, lon: number, place: string, faces: "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "nw", pitch: whole number, kw: number | null })[], sun: boolean, commute: { on: boolean, am: string, pm: string } | null, page: { order: ("tips" | "changed" | "map" | "strip" | "panels" | "good" | "hours" | "days" | "usual" | "detail" | "sure" | "record")[], off: ("tips" | "changed" | "map" | "strip" | "panels" | "good" | "hours" | "days" | "usual" | "detail" | "sure" | "record")[] } | null }, places: ({ key: "home" | string, label: string })[], older: { rain: string[], warn: string[], emails: boolean, ready: boolean, left: boolean, stays?: true } | null, olderSun: { ready: boolean } | null }`

### POST /v2/weather/notices/bring

Be told of rain and warnings from here, not from the older InFlite. Or leave it as it is. `weather.bring`

- Who: signed in
- Sent in the body: `{ yes: boolean, itself?: true }`
- Answer: `{ choices: { rain: ("home" | string)[], warn: ("home" | string)[], outings: ("run" | "walk" | "ride" | "golf" | "sail" | "garden" | "tennis" | "hike" | "bbq" | "swim")[], also: ("washing" | "stars" | "sunset")[], roofs: ({ id: string, name: string, lat: number, lon: number, place: string, faces: "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "nw", pitch: whole number, kw: number | null })[], sun: boolean, commute: { on: boolean, am: string, pm: string } | null, page: { order: ("tips" | "changed" | "map" | "strip" | "panels" | "good" | "hours" | "days" | "usual" | "detail" | "sure" | "record")[], off: ("tips" | "changed" | "map" | "strip" | "panels" | "good" | "hours" | "days" | "usual" | "detail" | "sure" | "record")[] } | null }, places: ({ key: "home" | string, label: string })[], older: { rain: string[], warn: string[], emails: boolean, ready: boolean, left: boolean, stays?: true } | null, olderSun: { ready: boolean } | null }`

### POST /v2/routes/along

The weather along a way, for a day. `routes.along`

- Who: signed in. At most 30 a minute
- Sent in the body: `{ day: string, spots: { lat: number, lon: number }[] }`
- Answer: `{ day: string, zone: string, until: string, updated: string | null, credit: string, spots: { rise?: string, set?: string, hours: Hour[] }[], warnings: ({ id: string, title: string, level: "yellow" | "amber" | "red", from: string, to?: string, issuer?: string, url?: string, areas: number[][] })[] }`

### GET /v2/fitness

Your training today: how you are, what’s planned, and your numbers. If `home` isn’t `here`, your training is in the older InFlite and this is empty for that reason, not because nothing’s been done: read_training_week has it. `fitness.get`

- Who: signed in, or `rides:read`
- Sent in the query: `{ look?: "1" }`
- Answer: `{ home: "here" | "moving" | "older", note?: string, settings: { days: whole number[], at: (string | null)[], run: boolean, swim: boolean, aim: "balanced" | "endurance" | "threshold" | "topend", mode: "build" | "hold", level: "none" | "some" | "regular" | "lots", plan: { is: "rhythm", since: string } | { is: "programme", id: "sportive" | "ftp" | "base" | "10k" | "tri", from: string } | { is: "none" }, nights: "auto" | "garmin" | "apple-health" | "you", strava: boolean, stravaNotes: boolean, remind: string | null, examples: boolean, maps: "now" | "ask", ask: boolean }, version: whole number, numbers: { ftp?: { value: number, since: string, how: "you" | "seen" | "older" }, heart?: { value: number, since: string, how: "you" | "seen" | "older" }, max?: { value: number, since: string, how: "you" | "seen" | "older" }, rest?: { value: number, since: string, how: "you" | "seen" | "older" }, weight?: { value: number, since: string, how: "you" | "seen" | "older" }, height?: { value: number, since: string, how: "you" | "seen" | "older" }, run?: { value: number, since: string, how: "you" | "seen" | "older" }, swim?: { value: number, since: string, how: "you" | "seen" | "older" } }, zones: { power: whole number[] | null, heart: whole number[] | null, run: whole number[] | null }, form: { fitness: whole number, fatigue: whole number, form: whole number, on: string, before: whole number, said: whole number, of: whole number, guessed: whole number } | null, today: { day: string, session: { id: string, version: whole number, day: string, starts: string | null, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", workout: { id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[] }, is: { minutes: whole number, load: whole number, intensity: number, hard: boolean }, why: string, eased: { was: string, say: string } | null, held: boolean, by: "plan" | "you" | "rule", state: "planned" | "done" | "reduced" | "skipped" | "missed", activity: string | null, went: { completion: "completed" | "reduced" | "skipped", reason: "none" | "fatigue" | "traffic" | "time" | "equipment" | "other", effort: whole number, marks?: { from: whole number, to: whole number, step: whole number }[] } | null, revision: whole number, light?: true } | null, done: string[], night: { day: string, source: string, hrv?: number, low?: number, high?: number, rest?: whole number, minutes?: whole number, score?: whole number, asleep?: whole number } | null, check: { sleep: whole number, legs: whole number, mood: whole number } | null, ready: { score: whole number, word: string, say: string, parts?: ({ what: "sleep" | "body" | "legs", got: whole number, of: whole number, say: string })[] } | null, best: { from: string, to: string, say: string } | null, why: ({ what: "sleep" | "hrv" | "rest" | "week", now: number, low: number, high: number, ok: boolean })[], off: { id: string, revision: whole number, kind: "away" | "busy" | "ill" | "hurt", from: string, to?: string, asks?: string, name?: string, sports?: ("ride" | "run" | "swim" | "walk" | "row" | "strength" | "other")[], worse?: true, share?: number } | null }, goals: ({ id: string, kind: "ftp" | "kilo" | "distance" | "time" | "count" | "climb", sport?: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", value: number, per?: "week" | "month" | "year", by?: string, now: number, share: number, say: string, expect: string | null, reached: string | null })[], next: { id: string, version: whole number, day: string, starts: string | null, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", workout: { id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[] }, is: { minutes: whole number, load: whole number, intensity: number, hard: boolean }, why: string, eased: { was: string, say: string } | null, held: boolean, by: "plan" | "you" | "rule", state: "planned" | "done" | "reduced" | "skipped" | "missed", activity: string | null, went: { completion: "completed" | "reduced" | "skipped", reason: "none" | "fatigue" | "traffic" | "time" | "equipment" | "other", effort: whole number, marks?: { from: whole number, to: whole number, step: whole number }[] } | null, revision: whole number, light?: true } | null, race: { id: string, name: string, day: string, days: whole number } | null, stopped: { connection: string, name: string }[], waiting: whole number, pace: { road?: number, offroad?: number }, suggest: { what: "ftp" | "heart" | "max" | "rest" | "weight" | "height" | "run" | "swim", value: number, say: string } | null, count: whole number, first: string | null, room: { used: number, limit: number } }`
- Ask’s tool: `read_fitness`

### GET /v2/fitness/routes

Routes to ride: the ones kept in InFlite, newest first, and Astra’s roads for riding indoors. How long each is and how much it climbs, and never where it goes. `fitness.routes`

- Who: signed in, or `rides:read`
- Sent in the query: `{ q?: string }`
- Answer: `{ kept: ({ id: string, title: string, distance: number | null, climb: number | null, by?: "road" | "quiet" | "gravel" | "mtb", through: string[], open?: string })[], more: whole number, astra: { id: string, title: string, like: string, distance: number, climb: number, open?: string }[] }`
- Ask’s tool: `list_routes`

### PATCH /v2/fitness

Change what the plan works from. `fitness.set`

- Who: signed in
- Sent in the body: `{ version: whole number, settings: { days?: whole number[], at?: (string | null)[], run?: boolean, swim?: boolean, aim?: "balanced" | "endurance" | "threshold" | "topend", mode?: "build" | "hold", level?: "none" | "some" | "regular" | "lots", plan?: { is: "rhythm", since: string } | { is: "programme", id: "sportive" | "ftp" | "base" | "10k" | "tri", from: string } | { is: "none" }, nights?: "auto" | "garmin" | "apple-health" | "you", strava?: boolean, stravaNotes?: boolean, remind?: string | null, examples?: boolean, maps?: "now" | "ask", ask?: boolean }, clear?: true }`
- Answer: `{ home: "here" | "moving" | "older", note?: string, settings: { days: whole number[], at: (string | null)[], run: boolean, swim: boolean, aim: "balanced" | "endurance" | "threshold" | "topend", mode: "build" | "hold", level: "none" | "some" | "regular" | "lots", plan: { is: "rhythm", since: string } | { is: "programme", id: "sportive" | "ftp" | "base" | "10k" | "tri", from: string } | { is: "none" }, nights: "auto" | "garmin" | "apple-health" | "you", strava: boolean, stravaNotes: boolean, remind: string | null, examples: boolean, maps: "now" | "ask", ask: boolean }, version: whole number, numbers: { ftp?: { value: number, since: string, how: "you" | "seen" | "older" }, heart?: { value: number, since: string, how: "you" | "seen" | "older" }, max?: { value: number, since: string, how: "you" | "seen" | "older" }, rest?: { value: number, since: string, how: "you" | "seen" | "older" }, weight?: { value: number, since: string, how: "you" | "seen" | "older" }, height?: { value: number, since: string, how: "you" | "seen" | "older" }, run?: { value: number, since: string, how: "you" | "seen" | "older" }, swim?: { value: number, since: string, how: "you" | "seen" | "older" } }, zones: { power: whole number[] | null, heart: whole number[] | null, run: whole number[] | null }, form: { fitness: whole number, fatigue: whole number, form: whole number, on: string, before: whole number, said: whole number, of: whole number, guessed: whole number } | null, today: { day: string, session: { id: string, version: whole number, day: string, starts: string | null, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", workout: { id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[] }, is: { minutes: whole number, load: whole number, intensity: number, hard: boolean }, why: string, eased: { was: string, say: string } | null, held: boolean, by: "plan" | "you" | "rule", state: "planned" | "done" | "reduced" | "skipped" | "missed", activity: string | null, went: { completion: "completed" | "reduced" | "skipped", reason: "none" | "fatigue" | "traffic" | "time" | "equipment" | "other", effort: whole number, marks?: { from: whole number, to: whole number, step: whole number }[] } | null, revision: whole number, light?: true } | null, done: string[], night: { day: string, source: string, hrv?: number, low?: number, high?: number, rest?: whole number, minutes?: whole number, score?: whole number, asleep?: whole number } | null, check: { sleep: whole number, legs: whole number, mood: whole number } | null, ready: { score: whole number, word: string, say: string, parts?: ({ what: "sleep" | "body" | "legs", got: whole number, of: whole number, say: string })[] } | null, best: { from: string, to: string, say: string } | null, why: ({ what: "sleep" | "hrv" | "rest" | "week", now: number, low: number, high: number, ok: boolean })[], off: { id: string, revision: whole number, kind: "away" | "busy" | "ill" | "hurt", from: string, to?: string, asks?: string, name?: string, sports?: ("ride" | "run" | "swim" | "walk" | "row" | "strength" | "other")[], worse?: true, share?: number } | null }, goals: ({ id: string, kind: "ftp" | "kilo" | "distance" | "time" | "count" | "climb", sport?: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", value: number, per?: "week" | "month" | "year", by?: string, now: number, share: number, say: string, expect: string | null, reached: string | null })[], next: { id: string, version: whole number, day: string, starts: string | null, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", workout: { id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[] }, is: { minutes: whole number, load: whole number, intensity: number, hard: boolean }, why: string, eased: { was: string, say: string } | null, held: boolean, by: "plan" | "you" | "rule", state: "planned" | "done" | "reduced" | "skipped" | "missed", activity: string | null, went: { completion: "completed" | "reduced" | "skipped", reason: "none" | "fatigue" | "traffic" | "time" | "equipment" | "other", effort: whole number, marks?: { from: whole number, to: whole number, step: whole number }[] } | null, revision: whole number, light?: true } | null, race: { id: string, name: string, day: string, days: whole number } | null, stopped: { connection: string, name: string }[], waiting: whole number, pace: { road?: number, offroad?: number }, suggest: { what: "ftp" | "heart" | "max" | "rest" | "weight" | "height" | "run" | "swim", value: number, say: string } | null, count: whole number, first: string | null, room: { used: number, limit: number } }`

### GET /v2/fitness/week

The training week: planned and done. `fitness.week`

- Who: signed in, or `rides:read`
- Sent in the query: `{ from: string }`
- Answer: `{ from: string, plan: { name: string, week?: whole number, of?: whole number } | null, days: ({ date: string, planned: Item[], done: Item[], sessions: ({ id: string, version: whole number, day: string, starts: string | null, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", workout: { id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[] }, is: { minutes: whole number, load: whole number, intensity: number, hard: boolean }, why: string, eased: { was: string, say: string } | null, held: boolean, by: "plan" | "you" | "rule", state: "planned" | "done" | "reduced" | "skipped" | "missed", activity: string | null, went: { completion: "completed" | "reduced" | "skipped", reason: "none" | "fatigue" | "traffic" | "time" | "equipment" | "other", effort: whole number, marks?: { from: whole number, to: whole number, step: whole number }[] } | null, revision: whole number, light?: true })[], split?: { hard: whole number, known: whole number } })[], totals: { minutes: number, distance: number, climb: number, load: number }, weeks: { from: string, minutes: number, distance: number, climb: number, load: number, count: whole number }[], form: { fitness: whole number, fatigue: whole number, form: whole number, on: string, before: whole number, said: whole number, of: whole number, guessed: whole number } | null }`
- Ask’s tool: `read_training_week`

### POST /v2/fitness/sessions/{id}/move

Move a session to another time or day. `fitness.move`

- Who: signed in, or `items:write`
- Sent in the address: `{ id: string }`
- Sent in the body: `{ starts: string }`
- Answer: `{ item: Item, journal: string }`

### GET /v2/fitness/activities

Everything you’ve done. `fitness.activities`

- Who: signed in, or `rides:read`
- Sent in the query: `{ q?: string, sport?: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", from?: string, to?: string, gear?: string, sort?: "day" | "distance" | "load" | "climb" | "power", cursor?: string, limit?: whole number }`
- Answer: `{ activities: ({ id: string, title: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", starts: string, day: string, minutes: whole number, distance?: number, climb?: number, load: whole number, how: "power" | "heart" | "pace" | "given" | "time", indoor: boolean, power?: whole number, heart?: whole number, effort?: whole number, gear?: string, shape?: string, from: string[], records: string[], recorded: boolean })[], next: string | null, count: whole number }`
- Ask’s tool: `list_activities`

### GET /v2/fitness/activities/{id}

One activity, whole. `fitness.activity`

- Who: signed in, or `rides:read`
- Sent in the address: `{ id: string }`
- Answer: `{ id: string, title: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", starts: string, day: string, minutes: whole number, distance?: number, climb?: number, load: whole number, how: "power" | "heart" | "pace" | "given" | "time", indoor: boolean, power?: whole number, heart?: whole number, effort?: whole number, gear?: string, shape?: string, from: string[], records: string[], recorded: boolean, version: whole number, notes?: string, device?: string, line?: string, sums: { kind?: "power" | "hr" | "pace", secs?: number, moving?: number, dist?: number, ascent?: number, ftp?: number, lthr?: number, runPace?: number, css?: number, avgPwr?: number, maxPwr?: number, kj?: number, np?: number, iF?: number, tss?: number, avgHr?: number, maxHr?: number, avgCad?: number, maxSpd?: number, avgSpd?: number, kcal?: number, drift?: number, late20?: number, xv?: number, efforts?: number, held?: number, effortPct?: number, effFtp?: number, effFam?: number, faded?: number, curve?: { [name]: number }, fast?: { [name]: number }, zones?: number[], hrZones?: number[], route?: number[], by?: { ftp?: number, heart?: number, max?: number, run?: number, swim?: number }, garmin?: number, felt?: true, astra?: { course: string, ridden: number | null } }, laps: { at: number, secs: number, metres?: number, avgPwr?: number, np?: number, avgHr?: number, avgCad?: number, ascent?: number, kind?: string }[], sources: { source: string, ref: string, said: string, page?: string, used: boolean }[], session: { id: string, name: string, state: "planned" | "done" | "reduced" | "skipped" | "missed", went: { completion: "completed" | "reduced" | "skipped", reason: "none" | "fatigue" | "traffic" | "time" | "equipment" | "other", effort: whole number, marks?: { from: whole number, to: whole number, step: whole number }[] } | null, revision: whole number, review: { metric: "power" | "pace" | null, alignment: "elapsed" | "moving" | "distance" | "mixed" | null, plannedSeconds: number | null, recordedSeconds: number | null, reason: string | null, intervals: ({ index: whole number, name: string | null, kind: string, rep?: anything, plannedSeconds: number | null, plannedMetres: number | null, start: number | null, end: number | null, recordedSeconds: number | null, actual: number | null, measuredSeconds: number | null, target: { average: number } | null, status: "no-data" | "not-recorded" | "partial" | "untargeted" | "below-target" | "above-target" | "on-target" })[] } | null } | null, shares: ({ space: "me" | string, name: string, kudos: whole number, words: whole number, said: string, drawn: boolean })[], sent: { to: string, state: string, say: string } | null, alone: boolean, same: { id: string, title: string, day: string, minutes: whole number, power?: whole number, heart?: whole number, route: boolean }[], places: { kind: string, at: number, value: number, rank: whole number }[] }`
- Ask’s tool: `read_activity`

### GET /v2/fitness/activities/{id}/streams

Its samples, packed (gzip): the app unpacks them itself. `fitness.streams`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the query: `{ points?: whole number }`
- Answer: bytes

### GET /v2/fitness/activities/{id}/file

Its recording, to keep. `fitness.file`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the query: `{ as?: "original" | "fit" | "gpx" | "tcx" }`
- Answer: bytes

### POST /v2/fitness/files

Add a recording, or a zip of up to 50. With an `id` it’s one ride however often it’s sent. `fitness.add`

- Who: signed in, or `rides:write`. At most 300 a minute
- Sent in the query: `{ name: string, id?: string, title?: string, sport?: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", indoor?: "0" | "1", gear?: string, session?: string, route?: string, by?: "file" | "recorder" | "astra", course?: string, ridden?: number }`
- Sent: bytes
- Answer: `{ added: string[], already: string[], unread: { name: string, say: string }[], kept: { id: string, size: whole number, sha256: string } | null }`

### PATCH /v2/fitness/activities/{id}

Rename it, or say how it was. `fitness.change`

- Who: signed in, or `rides:write`
- Sent in the address: `{ id: string }`
- Sent in the body: `{ version: whole number, title?: string, sport?: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", indoor?: boolean, notes?: string, effort?: whole number | null, gear?: string | null, session?: string | null }`
- Answer: `{ activity: { id: string, title: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", starts: string, day: string, minutes: whole number, distance?: number, climb?: number, load: whole number, how: "power" | "heart" | "pace" | "given" | "time", indoor: boolean, power?: whole number, heart?: whole number, effort?: whole number, gear?: string, shape?: string, from: string[], records: string[], recorded: boolean, version: whole number, notes?: string, device?: string, line?: string, sums: { kind?: "power" | "hr" | "pace", secs?: number, moving?: number, dist?: number, ascent?: number, ftp?: number, lthr?: number, runPace?: number, css?: number, avgPwr?: number, maxPwr?: number, kj?: number, np?: number, iF?: number, tss?: number, avgHr?: number, maxHr?: number, avgCad?: number, maxSpd?: number, avgSpd?: number, kcal?: number, drift?: number, late20?: number, xv?: number, efforts?: number, held?: number, effortPct?: number, effFtp?: number, effFam?: number, faded?: number, curve?: { [name]: number }, fast?: { [name]: number }, zones?: number[], hrZones?: number[], route?: number[], by?: { ftp?: number, heart?: number, max?: number, run?: number, swim?: number }, garmin?: number, felt?: true, astra?: { course: string, ridden: number | null } }, laps: { at: number, secs: number, metres?: number, avgPwr?: number, np?: number, avgHr?: number, avgCad?: number, ascent?: number, kind?: string }[], sources: { source: string, ref: string, said: string, page?: string, used: boolean }[], session: { id: string, name: string, state: "planned" | "done" | "reduced" | "skipped" | "missed", went: { completion: "completed" | "reduced" | "skipped", reason: "none" | "fatigue" | "traffic" | "time" | "equipment" | "other", effort: whole number, marks?: { from: whole number, to: whole number, step: whole number }[] } | null, revision: whole number, review: { metric: "power" | "pace" | null, alignment: "elapsed" | "moving" | "distance" | "mixed" | null, plannedSeconds: number | null, recordedSeconds: number | null, reason: string | null, intervals: ({ index: whole number, name: string | null, kind: string, rep?: anything, plannedSeconds: number | null, plannedMetres: number | null, start: number | null, end: number | null, recordedSeconds: number | null, actual: number | null, measuredSeconds: number | null, target: { average: number } | null, status: "no-data" | "not-recorded" | "partial" | "untargeted" | "below-target" | "above-target" | "on-target" })[] } | null } | null, shares: ({ space: "me" | string, name: string, kudos: whole number, words: whole number, said: string, drawn: boolean })[], sent: { to: string, state: string, say: string } | null, alone: boolean, same: { id: string, title: string, day: string, minutes: whole number, power?: whole number, heart?: whole number, route: boolean }[], places: { kind: string, at: number, value: number, rank: whole number }[] }, journal: string }`

### POST /v2/fitness/activities/{id}/join

These two are the same one. `fitness.join`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the body: `{ other: string }`
- Answer: `{ activity: { id: string, title: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", starts: string, day: string, minutes: whole number, distance?: number, climb?: number, load: whole number, how: "power" | "heart" | "pace" | "given" | "time", indoor: boolean, power?: whole number, heart?: whole number, effort?: whole number, gear?: string, shape?: string, from: string[], records: string[], recorded: boolean, version: whole number, notes?: string, device?: string, line?: string, sums: { kind?: "power" | "hr" | "pace", secs?: number, moving?: number, dist?: number, ascent?: number, ftp?: number, lthr?: number, runPace?: number, css?: number, avgPwr?: number, maxPwr?: number, kj?: number, np?: number, iF?: number, tss?: number, avgHr?: number, maxHr?: number, avgCad?: number, maxSpd?: number, avgSpd?: number, kcal?: number, drift?: number, late20?: number, xv?: number, efforts?: number, held?: number, effortPct?: number, effFtp?: number, effFam?: number, faded?: number, curve?: { [name]: number }, fast?: { [name]: number }, zones?: number[], hrZones?: number[], route?: number[], by?: { ftp?: number, heart?: number, max?: number, run?: number, swim?: number }, garmin?: number, felt?: true, astra?: { course: string, ridden: number | null } }, laps: { at: number, secs: number, metres?: number, avgPwr?: number, np?: number, avgHr?: number, avgCad?: number, ascent?: number, kind?: string }[], sources: { source: string, ref: string, said: string, page?: string, used: boolean }[], session: { id: string, name: string, state: "planned" | "done" | "reduced" | "skipped" | "missed", went: { completion: "completed" | "reduced" | "skipped", reason: "none" | "fatigue" | "traffic" | "time" | "equipment" | "other", effort: whole number, marks?: { from: whole number, to: whole number, step: whole number }[] } | null, revision: whole number, review: { metric: "power" | "pace" | null, alignment: "elapsed" | "moving" | "distance" | "mixed" | null, plannedSeconds: number | null, recordedSeconds: number | null, reason: string | null, intervals: ({ index: whole number, name: string | null, kind: string, rep?: anything, plannedSeconds: number | null, plannedMetres: number | null, start: number | null, end: number | null, recordedSeconds: number | null, actual: number | null, measuredSeconds: number | null, target: { average: number } | null, status: "no-data" | "not-recorded" | "partial" | "untargeted" | "below-target" | "above-target" | "on-target" })[] } | null } | null, shares: ({ space: "me" | string, name: string, kudos: whole number, words: whole number, said: string, drawn: boolean })[], sent: { to: string, state: string, say: string } | null, alone: boolean, same: { id: string, title: string, day: string, minutes: whole number, power?: whole number, heart?: whole number, route: boolean }[], places: { kind: string, at: number, value: number, rank: whole number }[] } }`

### POST /v2/fitness/activities/{id}/part

What came from there is another one. `fitness.part`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the body: `{ source: string, ref: string }`
- Answer: `{ activity: { id: string, title: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", starts: string, day: string, minutes: whole number, distance?: number, climb?: number, load: whole number, how: "power" | "heart" | "pace" | "given" | "time", indoor: boolean, power?: whole number, heart?: whole number, effort?: whole number, gear?: string, shape?: string, from: string[], records: string[], recorded: boolean, version: whole number, notes?: string, device?: string, line?: string, sums: { kind?: "power" | "hr" | "pace", secs?: number, moving?: number, dist?: number, ascent?: number, ftp?: number, lthr?: number, runPace?: number, css?: number, avgPwr?: number, maxPwr?: number, kj?: number, np?: number, iF?: number, tss?: number, avgHr?: number, maxHr?: number, avgCad?: number, maxSpd?: number, avgSpd?: number, kcal?: number, drift?: number, late20?: number, xv?: number, efforts?: number, held?: number, effortPct?: number, effFtp?: number, effFam?: number, faded?: number, curve?: { [name]: number }, fast?: { [name]: number }, zones?: number[], hrZones?: number[], route?: number[], by?: { ftp?: number, heart?: number, max?: number, run?: number, swim?: number }, garmin?: number, felt?: true, astra?: { course: string, ridden: number | null } }, laps: { at: number, secs: number, metres?: number, avgPwr?: number, np?: number, avgHr?: number, avgCad?: number, ascent?: number, kind?: string }[], sources: { source: string, ref: string, said: string, page?: string, used: boolean }[], session: { id: string, name: string, state: "planned" | "done" | "reduced" | "skipped" | "missed", went: { completion: "completed" | "reduced" | "skipped", reason: "none" | "fatigue" | "traffic" | "time" | "equipment" | "other", effort: whole number, marks?: { from: whole number, to: whole number, step: whole number }[] } | null, revision: whole number, review: { metric: "power" | "pace" | null, alignment: "elapsed" | "moving" | "distance" | "mixed" | null, plannedSeconds: number | null, recordedSeconds: number | null, reason: string | null, intervals: ({ index: whole number, name: string | null, kind: string, rep?: anything, plannedSeconds: number | null, plannedMetres: number | null, start: number | null, end: number | null, recordedSeconds: number | null, actual: number | null, measuredSeconds: number | null, target: { average: number } | null, status: "no-data" | "not-recorded" | "partial" | "untargeted" | "below-target" | "above-target" | "on-target" })[] } | null } | null, shares: ({ space: "me" | string, name: string, kudos: whole number, words: whole number, said: string, drawn: boolean })[], sent: { to: string, state: string, say: string } | null, alone: boolean, same: { id: string, title: string, day: string, minutes: whole number, power?: whole number, heart?: whole number, route: boolean }[], places: { kind: string, at: number, value: number, rank: whole number }[] }, other: string }`

### POST /v2/fitness/activities/{id}/send

Send it to another service. `fitness.send`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the body: `{ to: "strava" }`
- Answer: `{ state: "waiting" | "sending" | "sent" | "had" | "failed", say: string }`

### GET /v2/fitness/progress

How it’s going, over up to three years. `fitness.progress`

- Who: signed in, or `rides:read`
- Sent in the query: `{ sport?: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other" | "all", from: string, to: string }`
- Answer: `{ days: { day: string, load: number, fitness: number, fatigue: number, form: number }[], ahead: { day: string, load: number, fitness: number, fatigue: number, form: number }[], weeks: { from: string, minutes: number, distance: number, climb: number, load: number, count: whole number, power?: whole number[], heart?: whole number[] }[], curve: { at: whole number, value: number, id: string, day: string }[], before: { at: whole number, value: number, id: string, day: string }[], model: { critical: number, reserve: number, peak: number, held?: { watts: whole number, seconds: whole number } } | null, was?: { critical: number, reserve: number }, efficiency: { day: string, value: number }[], numbers: ({ what: "ftp" | "heart" | "max" | "rest" | "weight" | "height" | "run" | "swim", day: string, value: number, how: "you" | "seen" | "older" })[], says: { tone: string, title: string, body: string }[] }`

### GET /v2/fitness/records

Your bests. `fitness.records`

- Who: signed in, or `rides:read`
- Sent in the query: `{ sport?: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", since?: "90" | "all" | "year" }`
- Answer: `{ bests: { kind: string, at: number, name: string, value: number, id: string, day: string, before?: number }[], longest: { id: string, title: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", starts: string, day: string, minutes: whole number, distance?: number, climb?: number, load: whole number, how: "power" | "heart" | "pace" | "given" | "time", indoor: boolean, power?: whole number, heart?: whole number, effort?: whole number, gear?: string, shape?: string, from: string[], records: string[], recorded: boolean } | null, highest: { id: string, title: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", starts: string, day: string, minutes: whole number, distance?: number, climb?: number, load: whole number, how: "power" | "heart" | "pace" | "given" | "time", indoor: boolean, power?: whole number, heart?: whole number, effort?: whole number, gear?: string, shape?: string, from: string[], records: string[], recorded: boolean } | null, hardest: { id: string, title: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", starts: string, day: string, minutes: whole number, distance?: number, climb?: number, load: whole number, how: "power" | "heart" | "pace" | "given" | "time", indoor: boolean, power?: whole number, heart?: whole number, effort?: whole number, gear?: string, shape?: string, from: string[], records: string[], recorded: boolean } | null, years: whole number[], weeks: whole number, rider: { name: string, says: string, scores: { [name]: number } } | null }`

### GET /v2/fitness/years/{year}

A year of training: how much, month by month, the longest, the biggest week and the best twenty minutes, beside the year before. `fitness.year`

- Who: signed in, or `rides:read`
- Sent in the address: `{ year: whole number }`
- Answer: `{ year: { year: whole number, count: whole number, rides: whole number, dist: number, secs: number, ascent: number, tss: number, days: whole number, months: number[], longest: { id?: string, name: string, start: string, secs: number, dist: number } | null, bigWeek: { from: string, secs: number } | null, best20: { value: number, id?: string, day?: string } | null, peak: { value: number, day: string } | null } | null, sofar: boolean, lastYear: { year: whole number, count: whole number, rides: whole number, dist: number, secs: number, ascent: number, tss: number, days: whole number, months: number[], longest: { id?: string, name: string, start: string, secs: number, dist: number } | null, bigWeek: { from: string, secs: number } | null, best20: { value: number, id?: string, day?: string } | null, peak: { value: number, day: string } | null } | null }`
- Ask’s tool: `read_training_year`

### GET /v2/fitness/totals

What you’ve done this week, this month and this year. `fitness.totals`

- Who: signed in, or `rides:read`
- Answer: `{ on: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other" | null, week: { count: whole number, minutes: whole number, distance: whole number, climb: whole number }, month: { count: whole number, minutes: whole number, distance: whole number, climb: whole number }, year: { count: whole number, minutes: whole number, distance: whole number, climb: whole number }, row: whole number }`

### GET /v2/fitness/figures

Each activity’s figures, over up to a year and a month. `fitness.figures`

- Who: signed in, or `rides:read`
- Sent in the query: `{ sport?: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", from: string, to: string }`
- Answer: `{ activities: { id: string, day: string, title: string, minutes: whole number, load: whole number, distance?: whole number, climb?: whole number, work?: whole number, power?: whole number, share?: number, heart?: whole number, cadence?: whole number }[] }`

### GET /v2/fitness/nights

How you’ve slept. `fitness.nights`

- Who: signed in, or `rides:read`
- Sent in the query: `{ from: string, to: string }`
- Answer: `{ nights: { day: string, source: string, hrv?: number, low?: number, high?: number, rest?: whole number, minutes?: whole number, score?: whole number, asleep?: whole number }[], usual: { hrv?: anything[], rest?: anything[], asleep?: anything[], minutes?: anything[] } }`

### PUT /v2/fitness/nights/{day}

Write in a night yourself, or take it out. `fitness.night`

- Who: signed in, or `health:write`
- Sent in the address: `{ day: string }`
- Sent in the body: `{ hrv?: number, rest?: whole number, minutes?: whole number } | null`
- Answer: `{ night: { day: string, source: string, hrv?: number, low?: number, high?: number, rest?: whole number, minutes?: whole number, score?: whole number, asleep?: whole number } | null }`

### GET /v2/fitness/heart/{day}

Your heart through a day. `fitness.heart`

- Who: signed in
- Sent in the address: `{ day: string }`
- Answer: `{ day: string, beats: anything[][], hrv: anything[][], night: { day: string, source: string, hrv?: number, low?: number, high?: number, rest?: whole number, minutes?: whole number, score?: whole number, asleep?: whole number } | null, why: ({ what: "sleep" | "hrv" | "rest" | "week", now: number, low: number, high: number, ok: boolean })[], usual: { hrv?: anything[], rest?: anything[], asleep?: anything[], minutes?: anything[] }, first: string | null, last: string | null }`

### DELETE /v2/fitness/heart

Take away every reading of your heart through the day. `fitness.heart.forget`

- Who: signed in
- Answer: `{ ok: true }`

### PUT /v2/fitness/checks/{day}

How you feel that day. `fitness.check`

- Who: signed in, or `rides:write`
- Sent in the address: `{ day: string }`
- Sent in the body: `{ sleep: whole number, legs: whole number, mood: whole number } | null`
- Answer: `{ ready: { score: whole number, word: string, say: string, parts?: ({ what: "sleep" | "body" | "legs", got: whole number, of: whole number, say: string })[] } | null, changed: string | null }`

### GET /v2/fitness/sources

What each place has given of your training, and what of it couldn’t be read. `fitness.sources`

- Who: signed in
- Answer: `{ sources: ({ source: string, count: whole number, last: string | null, waiting: whole number, missed: whole number, unread: { id: string, title: string, day: string }[] })[] }`

### POST /v2/fitness/sources/{source}/again

Ask a place again for the recordings that couldn’t be read. `fitness.sources.again`

- Who: signed in
- Sent in the address: `{ source: string }`
- Answer: `{ asked: whole number }`

### GET /v2/fitness/numbers

Your numbers, and what they were. `fitness.numbers`

- Who: signed in, or `rides:read`
- Answer: `{ entries: ({ what: "ftp" | "heart" | "max" | "rest" | "weight" | "height" | "run" | "swim", day: string, value: number, how: "you" | "seen" | "older" })[], zones: { power: whole number[] | null, heart: whole number[] | null, run: whole number[] | null }, suggest: { what: "ftp" | "heart" | "max" | "rest" | "weight" | "height" | "run" | "swim", value: number, say: string } | null }`

### PUT /v2/fitness/numbers/{what}/{day}

A number, from a day on. What was done since is worked out again. `fitness.number.set`

- Who: signed in
- Sent in the address: `{ what: "ftp" | "heart" | "max" | "rest" | "weight" | "height" | "run" | "swim", day: string }`
- Sent in the body: `{ value: number | null }`
- Answer: `{ entries: ({ what: "ftp" | "heart" | "max" | "rest" | "weight" | "height" | "run" | "swim", day: string, value: number, how: "you" | "seen" | "older" })[], zones: { power: whole number[] | null, heart: whole number[] | null, run: whole number[] | null }, suggest: { what: "ftp" | "heart" | "max" | "rest" | "weight" | "height" | "run" | "swim", value: number, say: string } | null, redone: whole number, journal?: string }`

### GET /v2/fitness/plan

Your training plan, for up to 120 days. `plan.get`

- Who: signed in, or `rides:read`
- Sent in the query: `{ from: string, to: string }`
- Answer: `{ sessions: ({ id: string, version: whole number, day: string, starts: string | null, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", workout: { id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[] }, is: { minutes: whole number, load: whole number, intensity: number, hard: boolean }, why: string, eased: { was: string, say: string } | null, held: boolean, by: "plan" | "you" | "rule", state: "planned" | "done" | "reduced" | "skipped" | "missed", activity: string | null, went: { completion: "completed" | "reduced" | "skipped", reason: "none" | "fatigue" | "traffic" | "time" | "equipment" | "other", effort: whole number, marks?: { from: whole number, to: whole number, step: whole number }[] } | null, revision: whole number, light?: true })[], weeks: ({ from: string, phase: "base" | "build" | "race" | "taper" | "easier" | null })[], changed: { at: string, say: string }[] }`

### POST /v2/fitness/plan/preview

What the plan would be, changing nothing. `plan.preview`

- Who: signed in. At most 60 a minute
- Sent in the body: `{ settings: { days?: whole number[], at?: (string | null)[], run?: boolean, swim?: boolean, aim?: "balanced" | "endurance" | "threshold" | "topend", mode?: "build" | "hold", level?: "none" | "some" | "regular" | "lots", plan?: { is: "rhythm", since: string } | { is: "programme", id: "sportive" | "ftp" | "base" | "10k" | "tri", from: string } | { is: "none" }, nights?: "auto" | "garmin" | "apple-health" | "you", strava?: boolean, stravaNotes?: boolean, remind?: string | null, examples?: boolean, maps?: "now" | "ask", ask?: boolean } }`
- Answer: `{ sessions: ({ id: string, version: whole number, day: string, starts: string | null, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", workout: { id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[] }, is: { minutes: whole number, load: whole number, intensity: number, hard: boolean }, why: string, eased: { was: string, say: string } | null, held: boolean, by: "plan" | "you" | "rule", state: "planned" | "done" | "reduced" | "skipped" | "missed", activity: string | null, went: { completion: "completed" | "reduced" | "skipped", reason: "none" | "fatigue" | "traffic" | "time" | "equipment" | "other", effort: whole number, marks?: { from: whole number, to: whole number, step: whole number }[] } | null, revision: whole number, light?: true })[], weeks: ({ from: string, minutes: number, load: number, phase: string | null })[], say: string }`

### GET /v2/fitness/sessions/{id}

One session: what to do, and why. `session.get`

- Who: signed in, or `rides:read`
- Sent in the address: `{ id: string }`
- Answer: `{ session: { id: string, version: whole number, day: string, starts: string | null, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", workout: { id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[] }, is: { minutes: whole number, load: whole number, intensity: number, hard: boolean }, why: string, eased: { was: string, say: string } | null, held: boolean, by: "plan" | "you" | "rule", state: "planned" | "done" | "reduced" | "skipped" | "missed", activity: string | null, went: { completion: "completed" | "reduced" | "skipped", reason: "none" | "fatigue" | "traffic" | "time" | "equipment" | "other", effort: whole number, marks?: { from: whole number, to: whole number, step: whole number }[] } | null, revision: whole number, light?: true }, best: { from: string, to: string, say: string } | null, instead: ({ workout: { id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[] }, is: { minutes: whole number, load: whole number, intensity: number, hard: boolean }, say: string })[] }`

### POST /v2/fitness/sessions

Put a session in. `session.add`

- Who: signed in, or `rides:write`
- Sent in the body: `{ id?: string, day: string, starts?: string, workout: string | { id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[] } }`
- Answer: `{ session: { id: string, version: whole number, day: string, starts: string | null, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", workout: { id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[] }, is: { minutes: whole number, load: whole number, intensity: number, hard: boolean }, why: string, eased: { was: string, say: string } | null, held: boolean, by: "plan" | "you" | "rule", state: "planned" | "done" | "reduced" | "skipped" | "missed", activity: string | null, went: { completion: "completed" | "reduced" | "skipped", reason: "none" | "fatigue" | "traffic" | "time" | "equipment" | "other", effort: whole number, marks?: { from: whole number, to: whole number, step: whole number }[] } | null, revision: whole number, light?: true }, journal: string }`

### PATCH /v2/fitness/sessions/{id}

Another workout, day or time; or let the plan choose. `session.change`

- Who: signed in, or `rides:write`
- Sent in the address: `{ id: string }`
- Sent in the body: `{ version: whole number, workout?: string | { id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[] }, day?: string, starts?: string | null, free?: true }`
- Answer: `{ session: { id: string, version: whole number, day: string, starts: string | null, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", workout: { id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[] }, is: { minutes: whole number, load: whole number, intensity: number, hard: boolean }, why: string, eased: { was: string, say: string } | null, held: boolean, by: "plan" | "you" | "rule", state: "planned" | "done" | "reduced" | "skipped" | "missed", activity: string | null, went: { completion: "completed" | "reduced" | "skipped", reason: "none" | "fatigue" | "traffic" | "time" | "equipment" | "other", effort: whole number, marks?: { from: whole number, to: whole number, step: whole number }[] } | null, revision: whole number, light?: true }, journal: string }`

### PUT /v2/fitness/sessions/{id}/went

How it went. `session.went`

- Who: signed in, or `rides:write`
- Sent in the address: `{ id: string }`
- Sent in the body: `{ completion: "completed" | "reduced" | "skipped", reason: "none" | "fatigue" | "traffic" | "time" | "equipment" | "other", effort: whole number, marks?: { from: whole number, to: whole number, step: whole number }[], revision: whole number, activity?: string | null }`
- Answer: `{ session: { id: string, version: whole number, day: string, starts: string | null, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", workout: { id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[] }, is: { minutes: whole number, load: whole number, intensity: number, hard: boolean }, why: string, eased: { was: string, say: string } | null, held: boolean, by: "plan" | "you" | "rule", state: "planned" | "done" | "reduced" | "skipped" | "missed", activity: string | null, went: { completion: "completed" | "reduced" | "skipped", reason: "none" | "fatigue" | "traffic" | "time" | "equipment" | "other", effort: whole number, marks?: { from: whole number, to: whole number, step: whole number }[] } | null, revision: whole number, light?: true }, next: string | null }`

### GET /v2/fitness/workouts

Workouts: the library, and your own. `workouts.list`

- Who: signed in, or `rides:read`
- Sent in the query: `{ sport?: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", q?: string }`
- Answer: `{ workouts: ({ id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[], is: { minutes: whole number, load: whole number, intensity: number, hard: boolean }, mine: boolean })[] }`
- Ask’s tool: `list_workouts`

### GET /v2/fitness/workouts/{id}

One workout. `workouts.get`

- Who: signed in, or `rides:read`
- Sent in the address: `{ id: string }`
- Answer: `{ workout: { id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[], is: { minutes: whole number, load: whole number, intensity: number, hard: boolean }, mine: boolean } }`

### PUT /v2/fitness/workouts/{id}

Keep a workout of your own. `workouts.set`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the body: `{ id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[] }`
- Answer: `{ workout: { id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[], is: { minutes: whole number, load: whole number, intensity: number, hard: boolean }, mine: boolean } }`

### DELETE /v2/fitness/workouts/{id}

Remove one of your own. `workouts.remove`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### POST /v2/fitness/workouts/read

Read a workout file. Nothing’s kept until you keep it. `workouts.read`

- Who: signed in
- Sent in the query: `{ name: string }`
- Sent: bytes
- Answer: `{ workout: { id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[] } }`

### GET /v2/fitness/workouts/{id}/file

A workout, or a session, as a file for a bike computer or a trainer. `workouts.file`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the query: `{ as: "fit" | "zwo" | "erg" | "mrc" }`
- Answer: bytes

### PUT /v2/fitness/goals/{id}

Set a goal, or change it. `goals.set`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the body: `{ kind: "ftp" | "kilo" | "distance" | "time" | "count" | "climb", sport?: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", value: number, per?: "week" | "month" | "year", by?: string }`
- Answer: `{ goal: { id: string, kind: "ftp" | "kilo" | "distance" | "time" | "count" | "climb", sport?: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", value: number, per?: "week" | "month" | "year", by?: string, now: number, share: number, say: string, expect: string | null, reached: string | null } }`

### DELETE /v2/fitness/goals/{id}

Let a goal go. `goals.remove`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### GET /v2/fitness/races

Your races, and how they went. `races.list`

- Who: signed in, or `rides:read`
- Answer: `{ races: ({ id: string, revision: whole number, item: string | null, name: string, kind: "sportive" | "race" | "tt" | "run" | "tri" | "other", day: string, matters?: "main" | "some" | "fun", starts?: string, target?: whole number, route?: string, bike?: string, plan?: anything, result?: { seconds: whole number, activity?: string } })[] }`
- Ask’s tool: `list_races`

### GET /v2/fitness/races/{id}

One race. `races.get`

- Who: signed in, or `rides:read`
- Sent in the address: `{ id: string }`
- Answer: `{ race: { id: string, revision: whole number, item: string | null, name: string, kind: "sportive" | "race" | "tt" | "run" | "tri" | "other", day: string, matters?: "main" | "some" | "fun", starts?: string, target?: whole number, route?: string, bike?: string, plan?: anything, result?: { seconds: whole number, activity?: string } } }`

### PUT /v2/fitness/races/{id}

Add a race, or change it. `races.set`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the body: `{ revision: whole number, name: string, kind: "sportive" | "race" | "tt" | "run" | "tri" | "other", day: string, matters?: "main" | "some" | "fun", starts?: string, target?: whole number, route?: string, bike?: string, plan?: anything, result?: { seconds: whole number, activity?: string } }`
- Answer: `{ race: { id: string, revision: whole number, item: string | null, name: string, kind: "sportive" | "race" | "tt" | "run" | "tri" | "other", day: string, matters?: "main" | "some" | "fun", starts?: string, target?: whole number, route?: string, bike?: string, plan?: anything, result?: { seconds: whole number, activity?: string } }, journal?: string }`

### DELETE /v2/fitness/races/{id}

Remove a race. `races.remove`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ journal?: string }`

### GET /v2/fitness/season

Your year: how fit you’ve been, how fit you’ll be if it goes to plan, and what’s in it. `season.get`

- Who: signed in
- Answer: `{ season: { today: string, from: string, to: string, fitness: whole number, guessed: boolean, past: ({ from: string, load: whole number, minutes: whole number, fitness: whole number, phase?: "base" | "build" | "race" | "taper" | "easier" })[], weeks: ({ from: string, phase: "base" | "build" | "race" | "taper" | "easier", nth: whole number, load: whole number, minutes: whole number, fitness: whole number, low: whole number, high: whole number, fatigue?: whole number })[], races: ({ id: string | "new", name: string, day: string, kind: "sportive" | "race" | "tt" | "run" | "tri" | "other", matters: "main" | "some" | "fun", days: whole number, fitness: whole number, low: whole number, high: whole number, form: whole number, taper: whole number, state: "been" | "week" | "taper" | "building" | "far", wants: "time" | "longer" | null })[], breaks: ({ id: string | "new", revision: whole number, kind: "away" | "busy" | "ill" | "hurt", from: string, to?: string, asks?: string, name?: string, sports?: ("ride" | "run" | "swim" | "walk" | "row" | "strength" | "other")[], worse?: true, share?: number })[], title: string, say: string, hours: whole number } }`

### POST /v2/fitness/season/try

What your year would be, changing nothing. `season.try`

- Who: signed in. At most 120 a minute
- Sent in the body: `{ do: "race", name: string, kind: "sportive" | "race" | "tt" | "run" | "tri" | "other", day: string, matters?: "main" | "some" | "fun" } | { do: "break", kind: "away" | "busy" | "ill" | "hurt", from: string, to?: string, asks?: string, name?: string, sports?: ("ride" | "run" | "swim" | "walk" | "row" | "strength" | "other")[], worse?: true, share?: number } | { do: "day" }`
- Answer: `{ season: { today: string, from: string, to: string, fitness: whole number, guessed: boolean, past: ({ from: string, load: whole number, minutes: whole number, fitness: whole number, phase?: "base" | "build" | "race" | "taper" | "easier" })[], weeks: ({ from: string, phase: "base" | "build" | "race" | "taper" | "easier", nth: whole number, load: whole number, minutes: whole number, fitness: whole number, low: whole number, high: whole number, fatigue?: whole number })[], races: ({ id: string | "new", name: string, day: string, kind: "sportive" | "race" | "tt" | "run" | "tri" | "other", matters: "main" | "some" | "fun", days: whole number, fitness: whole number, low: whole number, high: whole number, form: whole number, taper: whole number, state: "been" | "week" | "taper" | "building" | "far", wants: "time" | "longer" | null })[], breaks: ({ id: string | "new", revision: whole number, kind: "away" | "busy" | "ill" | "hurt", from: string, to?: string, asks?: string, name?: string, sports?: ("ride" | "run" | "swim" | "walk" | "row" | "strength" | "other")[], worse?: true, share?: number })[], title: string, say: string, hours: whole number }, says: string[], days?: whole number[] }`

### PUT /v2/fitness/breaks/{id}

Say you’re away, busy, ill or hurt, or change it. The plan goes round it. `breaks.set`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the body: `{ revision: whole number, kind: "away" | "busy" | "ill" | "hurt", from: string, to?: string, asks?: string, name?: string, sports?: ("ride" | "run" | "swim" | "walk" | "row" | "strength" | "other")[], worse?: true, share?: number }`
- Answer: `{ stretch: { id: string, revision: whole number, kind: "away" | "busy" | "ill" | "hurt", from: string, to?: string, asks?: string, name?: string, sports?: ("ride" | "run" | "swim" | "walk" | "row" | "strength" | "other")[], worse?: true, share?: number }, changed: string | null }`

### DELETE /v2/fitness/breaks/{id}

Take one out, as if it had never been. `breaks.remove`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ changed: string | null }`

### GET /v2/fitness/activities/{id}/after

What an activity did for you. `fitness.after`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ gained: number, fitness: whole number, best: { kind: string, at: number, value: number, say: string } | null, race: { name: string, days: whole number } | null, changed: { say: string, journal: string | null, session: string | null } | null }`

### GET /v2/fitness/gear

Your bikes and shoes, and how far they’ve been. `gear.list`

- Who: signed in, or `rides:read`
- Answer: `{ gear: ({ id: string, kind: "bike" | "shoes" | "other", name: string, weight?: number, cda?: number, crr?: number, usual: ("ride" | "run" | "swim" | "walk" | "row" | "strength" | "other")[], began: number, look: { id: string, name: string, every: number, done: number }[], retired: string | null, distance: number, count: whole number, last: string | null, due: string[] })[] }`

### PUT /v2/fitness/gear/{id}

Add a bike or shoes, or change them. `gear.set`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the body: `{ kind: "bike" | "shoes" | "other", name: string, weight?: number, cda?: number, crr?: number, usual?: ("ride" | "run" | "swim" | "walk" | "row" | "strength" | "other")[], began?: number, look?: { id: string, name: string, every: number, done?: number }[], retired?: string }`
- Answer: `{ gear: { id: string, kind: "bike" | "shoes" | "other", name: string, weight?: number, cda?: number, crr?: number, usual: ("ride" | "run" | "swim" | "walk" | "row" | "strength" | "other")[], began: number, look: { id: string, name: string, every: number, done: number }[], retired: string | null, distance: number, count: whole number, last: string | null, due: string[] } }`

### DELETE /v2/fitness/gear/{id}

Remove a bike or shoes. What was done on them stays. `gear.remove`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### PUT /v2/fitness/activities/{id}/shares/{space}

Share an activity with a space: never when it began, or where. `share.set`

- Who: signed in
- Sent in the address: `{ id: string, space: "me" | string }`
- Sent in the body: `{ words?: string, shape?: boolean }`
- Answer: `{ activity: { id: string, title: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", starts: string, day: string, minutes: whole number, distance?: number, climb?: number, load: whole number, how: "power" | "heart" | "pace" | "given" | "time", indoor: boolean, power?: whole number, heart?: whole number, effort?: whole number, gear?: string, shape?: string, from: string[], records: string[], recorded: boolean, version: whole number, notes?: string, device?: string, line?: string, sums: { kind?: "power" | "hr" | "pace", secs?: number, moving?: number, dist?: number, ascent?: number, ftp?: number, lthr?: number, runPace?: number, css?: number, avgPwr?: number, maxPwr?: number, kj?: number, np?: number, iF?: number, tss?: number, avgHr?: number, maxHr?: number, avgCad?: number, maxSpd?: number, avgSpd?: number, kcal?: number, drift?: number, late20?: number, xv?: number, efforts?: number, held?: number, effortPct?: number, effFtp?: number, effFam?: number, faded?: number, curve?: { [name]: number }, fast?: { [name]: number }, zones?: number[], hrZones?: number[], route?: number[], by?: { ftp?: number, heart?: number, max?: number, run?: number, swim?: number }, garmin?: number, felt?: true, astra?: { course: string, ridden: number | null } }, laps: { at: number, secs: number, metres?: number, avgPwr?: number, np?: number, avgHr?: number, avgCad?: number, ascent?: number, kind?: string }[], sources: { source: string, ref: string, said: string, page?: string, used: boolean }[], session: { id: string, name: string, state: "planned" | "done" | "reduced" | "skipped" | "missed", went: { completion: "completed" | "reduced" | "skipped", reason: "none" | "fatigue" | "traffic" | "time" | "equipment" | "other", effort: whole number, marks?: { from: whole number, to: whole number, step: whole number }[] } | null, revision: whole number, review: { metric: "power" | "pace" | null, alignment: "elapsed" | "moving" | "distance" | "mixed" | null, plannedSeconds: number | null, recordedSeconds: number | null, reason: string | null, intervals: ({ index: whole number, name: string | null, kind: string, rep?: anything, plannedSeconds: number | null, plannedMetres: number | null, start: number | null, end: number | null, recordedSeconds: number | null, actual: number | null, measuredSeconds: number | null, target: { average: number } | null, status: "no-data" | "not-recorded" | "partial" | "untargeted" | "below-target" | "above-target" | "on-target" })[] } | null } | null, shares: ({ space: "me" | string, name: string, kudos: whole number, words: whole number, said: string, drawn: boolean })[], sent: { to: string, state: string, say: string } | null, alone: boolean, same: { id: string, title: string, day: string, minutes: whole number, power?: whole number, heart?: whole number, route: boolean }[], places: { kind: string, at: number, value: number, rank: whole number }[] } }`

### DELETE /v2/fitness/activities/{id}/shares/{space}

Stop sharing it there. `share.remove`

- Who: signed in
- Sent in the address: `{ id: string, space: "me" | string }`
- Answer: `{ activity: { id: string, title: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", starts: string, day: string, minutes: whole number, distance?: number, climb?: number, load: whole number, how: "power" | "heart" | "pace" | "given" | "time", indoor: boolean, power?: whole number, heart?: whole number, effort?: whole number, gear?: string, shape?: string, from: string[], records: string[], recorded: boolean, version: whole number, notes?: string, device?: string, line?: string, sums: { kind?: "power" | "hr" | "pace", secs?: number, moving?: number, dist?: number, ascent?: number, ftp?: number, lthr?: number, runPace?: number, css?: number, avgPwr?: number, maxPwr?: number, kj?: number, np?: number, iF?: number, tss?: number, avgHr?: number, maxHr?: number, avgCad?: number, maxSpd?: number, avgSpd?: number, kcal?: number, drift?: number, late20?: number, xv?: number, efforts?: number, held?: number, effortPct?: number, effFtp?: number, effFam?: number, faded?: number, curve?: { [name]: number }, fast?: { [name]: number }, zones?: number[], hrZones?: number[], route?: number[], by?: { ftp?: number, heart?: number, max?: number, run?: number, swim?: number }, garmin?: number, felt?: true, astra?: { course: string, ridden: number | null } }, laps: { at: number, secs: number, metres?: number, avgPwr?: number, np?: number, avgHr?: number, avgCad?: number, ascent?: number, kind?: string }[], sources: { source: string, ref: string, said: string, page?: string, used: boolean }[], session: { id: string, name: string, state: "planned" | "done" | "reduced" | "skipped" | "missed", went: { completion: "completed" | "reduced" | "skipped", reason: "none" | "fatigue" | "traffic" | "time" | "equipment" | "other", effort: whole number, marks?: { from: whole number, to: whole number, step: whole number }[] } | null, revision: whole number, review: { metric: "power" | "pace" | null, alignment: "elapsed" | "moving" | "distance" | "mixed" | null, plannedSeconds: number | null, recordedSeconds: number | null, reason: string | null, intervals: ({ index: whole number, name: string | null, kind: string, rep?: anything, plannedSeconds: number | null, plannedMetres: number | null, start: number | null, end: number | null, recordedSeconds: number | null, actual: number | null, measuredSeconds: number | null, target: { average: number } | null, status: "no-data" | "not-recorded" | "partial" | "untargeted" | "below-target" | "above-target" | "on-target" })[] } | null } | null, shares: ({ space: "me" | string, name: string, kudos: whole number, words: whole number, said: string, drawn: boolean })[], sent: { to: string, state: string, say: string } | null, alone: boolean, same: { id: string, title: string, day: string, minutes: whole number, power?: whole number, heart?: whole number, route: boolean }[], places: { kind: string, at: number, value: number, rank: whole number }[] } }`

### GET /v2/fitness/outings

What’s been shared with your spaces. `share.list`

- Who: signed in, or `rides:read`
- Sent in the query: `{ space?: "me" | string, cursor?: string, limit?: whole number }`
- Answer: `{ outings: ({ id: string, space: "me" | string, by: { account: string, name: string }, name: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", day: string, minutes: whole number, distance?: number, climb?: number, indoor: boolean, shape?: string, words: string, kudos: { count: whole number, mine: boolean, names: string[] }, comments: whole number, mine: boolean, at: string })[], next: string | null }`

### PUT /v2/spaces/{id}/outings/{item}/kudos

Like it, or not. `share.kudos`

- Who: signed in
- Sent in the address: `{ id: "me" | string, item: string }`
- Sent in the body: `{ on: boolean }`
- Answer: `{ kudos: { count: whole number, mine: boolean, names: string[] } }`

### GET /v2/spaces/{id}/outings/{item}/words

What’s been said of it. `share.words`

- Who: signed in
- Sent in the address: `{ id: "me" | string, item: string }`
- Answer: `{ words: { id: string, account: string, who: string, mine: boolean, text: string, at: string }[] }`

### POST /v2/spaces/{id}/outings/{item}/words

Say something. `share.say`

- Who: signed in
- Sent in the address: `{ id: "me" | string, item: string }`
- Sent in the body: `{ id?: string, text: string }`
- Answer: `{ words: { id: string, account: string, who: string, mine: boolean, text: string, at: string }[] }`

### DELETE /v2/spaces/{id}/outings/{item}/words/{word}

Take a comment away: your own, or any on what’s yours. `share.unsay`

- Who: signed in
- Sent in the address: `{ id: "me" | string, item: string, word: string }`
- Answer: `{ words: { id: string, account: string, who: string, mine: boolean, text: string, at: string }[] }`

### GET /v2/spaces/{id}/board

This month, of those who’ve said yes to it. `share.board`

- Who: signed in
- Sent in the address: `{ id: "me" | string }`
- Sent in the query: `{ month: string }`
- Answer: `{ on: boolean, every: boolean, rows: { account: string, name: string, distance: number, minutes: number, climb: number, count: whole number }[] }`

### PUT /v2/spaces/{id}/board

Be on the board or not, and share each new activity there by itself or not. `share.board.set`

- Who: signed in
- Sent in the address: `{ id: "me" | string }`
- Sent in the body: `{ on: boolean, every?: boolean }`
- Answer: `{ on: boolean, every: boolean }`

### GET /v2/jobs

What your assistants do while you’re away. `jobs.list`

- Who: signed in, not a guest
- Answer: `{ jobs: ({ id: string, name: string, say: string, days: whole number[], at: string, zone: string, made: string, state: "waiting" | "on" | "stopped", app: { id: string, name: string, known: boolean } | null, back: boolean, by?: { name: string, known: boolean, mailed: boolean }, missed?: string, runs: ({ id: string, started: string, ended: string | null, put: whole number, kept: whole number, note?: string })[] })[] }`

### PUT /v2/jobs/{id}

Write a job, or change one. A new one does nothing until it’s given to an assistant. `jobs.set`

- Who: signed in, not a guest. At most 30 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ name: string, say: string, days: whole number[], at: string }`
- Answer: `{ job: { id: string, name: string, say: string, days: whole number[], at: string, zone: string, made: string, state: "waiting" | "on" | "stopped", app: { id: string, name: string, known: boolean } | null, back: boolean, by?: { name: string, known: boolean, mailed: boolean }, missed?: string, runs: ({ id: string, started: string, ended: string | null, put: whole number, kept: whole number, note?: string })[] } }`

### POST /v2/jobs/{id}/answer

Say yes or no to a job an assistant suggested. `jobs.answer`

- Who: signed in, not a guest. At most 30 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ yes: boolean, say?: string }`
- Answer: `{ job: { id: string, name: string, say: string, days: whole number[], at: string, zone: string, made: string, state: "waiting" | "on" | "stopped", app: { id: string, name: string, known: boolean } | null, back: boolean, by?: { name: string, known: boolean, mailed: boolean }, missed?: string, runs: ({ id: string, started: string, ended: string | null, put: whole number, kept: whole number, note?: string })[] } | null }`

### DELETE /v2/jobs/{id}

Stop a job, and take it off the list. `jobs.end`

- Who: signed in, not a guest
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### GET /v2/astra

What’s yours in Astra, and where it lives. `astra.home`

- Who: signed in, or `rides:read`
- Answer: `{ home: "older" | "moving" | "here", since: string | null, kept: ({ what: "garage" | "career", version: whole number })[], road: { version: whole number, size: whole number, hash: string } | null, times: ({ course: string, seconds: number, scope: "me" | "friends", made: string })[], events: ({ id: string, title: string, kind: "group" | "race" | "team" | "relay" | "tt" | "hill" | "crit" | "track" | "endurance" | "series" | "qualifier", course: string, starts: string, space: string | null, host: { account: string, name: string }, mine: boolean, entered: 1 | 2 | null, riders: whole number, series?: string, round?: whole number })[] }`

### GET /v2/astra/kept/{what}

Your garage, or your career. `astra.kept`

- Who: signed in, or `rides:read`
- Sent in the address: `{ what: "garage" | "career" }`
- Answer: `{ version: whole number, body: anything }`

### PUT /v2/astra/kept/{what}

Keep your garage, or your career. `astra.keep`

- Who: signed in, or `rides:write`
- Sent in the address: `{ what: "garage" | "career" }`
- Sent in the body: `{ version: whole number, body: anything }`
- Answer: `{ version: whole number }`

### GET /v2/astra/road

Your own road (gzip). `astra.road`

- Who: signed in, or `rides:read`
- Answer: bytes

### PUT /v2/astra/road

Keep a road of your own, in place of any you had. `astra.road.keep`

- Who: signed in, or `rides:write`. At most 10 a minute
- Sent in the query: `{ version: whole number }`
- Sent: bytes
- Answer: `{ version: whole number }`

### DELETE /v2/astra/road

Take your own road away. `astra.road.drop`

- Who: signed in, or `rides:write`
- Sent in the query: `{ version: whole number }`
- Answer: `{ version: whole number }`

### GET /v2/astra/times/{course}

The best on a course: you, and those you ride with. `astra.board`

- Who: signed in, or `rides:read`
- Sent in the address: `{ course: string }`
- Sent in the query: `{ week?: "0" | "1" }`
- Answer: `{ times: ({ account: string, name: string, me: boolean, seconds: number, made: string, scope: "me" | "friends" })[] }`

### GET /v2/astra/times/{course}/{account}

How someone’s best went, to ride against. `astra.ghost`

- Who: signed in, or `rides:read`
- Sent in the address: `{ course: string, account: string }`
- Answer: `{ name: string, seconds: number, trace: anything[][] }`

### PUT /v2/astra/times/{course}

A whole run of a course. It’s kept only if it’s your fastest. `astra.time`

- Who: signed in, or `rides:write`
- Sent in the address: `{ course: string }`
- Sent in the body: `{ seconds: number, trace: anything[][], scope?: "me" | "friends" }`
- Answer: `{ best: boolean, seconds: number }`

### PATCH /v2/astra/times/{course}

Who may see your best on a course. `astra.time.share`

- Who: signed in, or `rides:write`
- Sent in the address: `{ course: string }`
- Sent in the body: `{ scope: "me" | "friends" }`
- Answer: `{ ok: true }`

### DELETE /v2/astra/times/{course}

Remove your best on a course. `astra.time.drop`

- Who: signed in, or `rides:write`
- Sent in the address: `{ course: string }`
- Answer: `{ ok: true }`

### GET /v2/astra/events

Rides and races you can join. `astra.events`

- Who: signed in, or `rides:read`
- Sent in the query: `{ past?: "0" | "1" }`
- Answer: `{ events: ({ id: string, title: string, kind: "group" | "race" | "team" | "relay" | "tt" | "hill" | "crit" | "track" | "endurance" | "series" | "qualifier", course: string, starts: string, space: string | null, host: { account: string, name: string }, mine: boolean, entered: 1 | 2 | null, riders: whole number, series?: string, round?: whole number })[], bases: ({ space: "me" | string, name: string, cafe: whole number | null, mine: boolean })[] }`

### GET /v2/astra/events/{id}

One ride or race, and how it stands. `astra.event`

- Who: signed in, or `rides:read`
- Sent in the address: `{ id: string }`
- Answer: `{ event: { id: string, title: string, kind: "group" | "race" | "team" | "relay" | "tt" | "hill" | "crit" | "track" | "endurance" | "series" | "qualifier", course: string, starts: string, space: string | null, host: { account: string, name: string }, mine: boolean, entered: 1 | 2 | null, riders: whole number, series?: string, round?: whole number }, rows: ({ account: string, name: string, me: boolean, team: whole number, metres: whole number, finish: whole number | null, sensor: boolean | null, ruling: string | null, captain: boolean, grid?: whole number })[], plan: string | null, captain: boolean, slot?: "first" | "waiting" | "second" | "full", rounds?: ({ id: string, title: string, kind: "group" | "race" | "team" | "relay" | "tt" | "hill" | "crit" | "track" | "endurance" | "series" | "qualifier", course: string, starts: string, space: string | null, host: { account: string, name: string }, mine: boolean, entered: 1 | 2 | null, riders: whole number, series?: string, round?: whole number })[], table?: { account: string, name: string, me: boolean, team: whole number, rank: whole number, points: whole number, wins: whole number, starts: whole number, division: string, change: whole number, qualifying?: whole number }[] }`

### POST /v2/astra/events

Arrange a ride or a race. `astra.event.make`

- Who: signed in, not a guest, or `rides:write`. At most 10 a minute
- Sent in the body: `{ title: string, kind: "group" | "race" | "team" | "relay" | "tt" | "hill" | "crit" | "track" | "endurance" | "series", course: string, starts: string, space?: "me" | string, people?: string[] }`
- Answer: `{ id: string }`

### PUT /v2/astra/events/{id}/me

Join it. `astra.event.enter`

- Who: signed in, or `rides:write`
- Sent in the address: `{ id: string }`
- Sent in the body: `{ team: 1 | 2 }`
- Answer: `{ ok: true }`

### DELETE /v2/astra/events/{id}/me

Leave it. `astra.event.leave`

- Who: signed in, or `rides:write`
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### DELETE /v2/astra/events/{id}

Cancel one you arranged. Those riding are told. `astra.event.cancel`

- Who: signed in, or `rides:write`
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### PUT /v2/astra/events/{id}/rulings/{account}

Say that a finish doesn’t count, and why; or that it does. `astra.event.rule`

- Who: signed in, or `rides:write`
- Sent in the address: `{ id: string, account: string }`
- Sent in the body: `{ reason: "course" | "assistance" | "equipment" | null }`
- Answer: `{ ok: true }`

### PUT /v2/astra/events/{id}/captains/{team}

Choose a team’s captain. `astra.event.captain`

- Who: signed in, or `rides:write`
- Sent in the address: `{ id: string, team: whole number }`
- Sent in the body: `{ account: string | null }`
- Answer: `{ ok: true }`

### PUT /v2/astra/events/{id}/plan

Your team’s plan, if you’re its captain. `astra.event.plan`

- Who: signed in, or `rides:write`
- Sent in the address: `{ id: string }`
- Sent in the body: `{ plan: string | null }`
- Answer: `{ ok: true }`

### PUT /v2/astra/bases/{space}

The café a space meets at. `astra.base`

- Who: signed in, or `rides:write`
- Sent in the address: `{ space: "me" | string }`
- Sent in the body: `{ cafe: whole number | null }`
- Answer: `{ ok: true }`

### GET /v2/money

Bills, subscriptions, cash and investments. `money.get`

- Who: signed in, or `money:read`
- Answer: `{ due: Item[], subscriptions: Item[], payments: Item[], accounts: { name: string, balance: whole number, currency: string, asOf: string }[], investments: { value: whole number, currency: string, change: whole number, holdings: ({ name: string, symbol: string, units: number, value: whole number | null, change: number | null, id?: string, price: number | null, quoted: string | null, at: string | null, session: "open" | "shut" | "delayed" | null, stale: boolean, back: whole number | null, line?: number[] })[], priced: string | null, credit: string, stale: boolean, rates: string | null, left: string[], cost: whole number | null } | null, month: { in: whole number, out: whole number, currency: string, by?: { month: string, days: { on: string, currency: string, in: whole number, out: whole number, most?: { title: string, amount: whole number } }[], sorts: { name: string, currency: string, out: whole number }[] } }, kept: Item[], owing: Item[], pay: { [name]: Action }, months: { month: string, currency: string, in: whole number, out: whole number }[], watching: ({ name: string, symbol: string, units: number, value: whole number | null, change: number | null, id?: string, price: number | null, quoted: string | null, at: string | null, session: "open" | "shut" | "delayed" | null, stale: boolean, back: whole number | null, line?: number[] })[], plan: { goal: whole number | null, adding: whole number, reinvest: boolean, growth: number | null, evening: boolean, amounts?: boolean }, older?: boolean, isa: { name: string, from: string, to: string, allowance: whole number | null, paid: whole number, cash: whole number, shares: whole number } | null }`

### POST /v2/money/import

Read a bank statement (CSV, OFX or QIF). `money.import`

- Who: signed in, not a guest. At most 10 a minute
- Sent in the body: `{ account: string, text: string, save?: boolean, currency?: string }`
- Answer: `{ found: whole number, fresh: whole number, first: string | null, last: string | null, sample: { date: string, payee: string, amount: whole number, currency: string }[], matched: whole number, passed: { title: string, days: string[] }[], skipped: whole number, marked: whole number, changed: { title: string, was: whole number, now: whole number, currency: string }[], journal?: string }`

### GET /v2/money/company

One company, fund or other thing with a price. Figures only: it never advises. `money.company`

- Who: signed in, or `money:read`. At most 60 a minute
- Sent in the query: `{ symbol: string }`
- Answer: `{ symbol: string, name: string, kind: "share" | "trust" | "fund" | "index" | "crypto" | "currency", quoted: string, where: string, price: number | null, change: number | null, percent: number | null, day: { low: number, high: number } | null, year: { low: number, high: number } | null, at: string | null, session: "open" | "shut" | "delayed", stale: boolean, credit: string, dividend: { year: number, each: number, last: string } | null, splits: { on: string, times: number }[], item: string | null }`
- Ask’s tool: `read_company`

### GET /v2/money/chart

Its price over a day, a week, a month, a year or five years. `money.chart`

- Who: signed in, or `money:read`. At most 60 a minute
- Sent in the query: `{ symbol: string, range?: "day" | "week" | "month" | "year" | "five" }`
- Answer: `{ quoted: string, points: { at: string, price: number }[], before: number | null, at: string | null, stale: boolean }`

### GET /v2/money/worth

What someone’s investments have been worth over time. Figures only: it never advises. `money.worth`

- Who: signed in, or `money:read`. At most 30 a minute
- Sent in the query: `{ range?: "week" | "month" | "year" | "five", with?: string }`
- Answer: `{ points: ({ on: string, value: whole number, cost: whole number | null })[], left: { name: string, why: string }[], against: { name: string, yours: number[], theirs: number[] } | null, stale: boolean }`
- Ask’s tool: `read_investments`

### GET /v2/money/income

What someone’s investments have paid them, and may. Worked out from what they held. Figures only: it never advises. `money.income`

- Who: signed in, or `money:read`. At most 30 a minute
- Sent in the query: `{ year?: whole number }`
- Answer: `{ got: ({ item: string, title: string, own: boolean, on: string, each: number, units: number, amount: whole number, held?: "isa" | "sipp" | "gia", special: boolean })[], coming: ({ item: string, title: string, own: boolean, on: string, each: number, units: number, amount: whole number, held?: "isa" | "sipp" | "gia", special: boolean, sure: false })[], payers: ({ item: string, title: string, own: boolean, year: whole number, yield: number | null, onCost: number | null, health: { raised: whole number, held: whole number, cut: whole number | null, growth: number | null, years: whole number, paid: whole number } | null })[], year: { name: string, from: string, to: string, allowance: whole number | null, inside: whole number, outside: whole number }, years: whole number[], growth: number | null, stale: boolean, left: string[], undated: string[] }`
- Ask’s tool: `read_dividends`

### GET /v2/money/find

Companies, funds and indexes by name or symbol. `money.find`

- Who: signed in, or `money:read`. At most 30 a minute
- Sent in the query: `{ q: string }`
- Answer: `{ found: ({ symbol: string, name: string, kind: "share" | "trust" | "fund" | "index" | "crypto" | "currency", where: string, quoted?: string, item: string | null })[] }`

### GET /v2/money/news

Headlines about what someone holds or follows, or about one symbol. `money.news`

- Who: signed in, or `money:read`. At most 20 a minute
- Sent in the query: `{ symbol?: string }`
- Answer: `{ stories: { title: string, url: string, by: string, at: string, about: string[], also: { by: string, url: string }[] }[], credit?: string, offered: boolean }`

### PUT /v2/money/plan

What someone has chosen for looking ahead, and whether they’re told each evening. `money.plan`

- Who: signed in, or `items:write`. At most 20 a minute
- Sent in the body: `{ goal?: whole number | null, adding?: whole number, reinvest?: boolean, growth?: number | null, evening?: boolean, amounts?: boolean }`
- Answer: `{ goal: whole number | null, adding: whole number, reinvest: boolean, growth: number | null, evening: boolean, amounts?: boolean }`

### GET /v2/money/regular

Payments that come round and aren’t written down as a bill or a subscription. `money.regular`

- Who: signed in, or `money:read`. At most 10 a minute
- Answer: `{ found: { payee: string, amount: whole number, currency: string, repeat: Repeat, next: string, payments: string[] }[] }`

### GET /v2/money/{id}/past

Earlier payments of a bill that comes round: those tied to it, and those that look like it. `money.past`

- Who: signed in, or `money:read`. At most 30 a minute
- Sent in the address: `{ id: string }`
- Answer: `{ kept: { payment: Item, on: string }[], maybe: { payment: Item, on: string, why: string }[], usual: whole number | null, every: Repeat | null }`

### POST /v2/money/{id}/past

Say which payments were for which days of a bill. `money.past.keep`

- Who: signed in, or `items:write`. At most 20 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ payments: { id: string, on: string }[] }`
- Answer: `{ kept: whole number, journal: string }`

### GET /v2/moves/{id}/aside

What was written here that the older InFlite can’t hold, kept since they went back for if they move again. Only money has any. `moves.aside`

- Who: signed in, not a guest
- Sent in the address: `{ id: "diary" | "files" | "photo" | "weather" | "money" | "mail" | "fitness" | "astra" | "chat" }`
- Answer: `{ items: ({ id: string, title: string, quoted?: string, added: { id: string, on: string, units?: number, price?: number, times?: number }[], changed: { id: string, on: string, units?: number, price?: number, times?: number }[], removed: { id: string, on: string, units?: number, price?: number, times?: number }[], fields: ("interest" | "held" | "since" | "alerts")[] })[] }`

### GET /v2/left/find

Where something from the first generation is now. `left.find`

- Who: signed in, not a guest. At most 60 a minute
- Sent in the query: `{ part: "notes" | "calendar" | "people" | "reminders" | "files" | "folders" | "activities", ref: string }`
- Answer: `{ to: string | null }`

## Mail

### GET /v2/mail/access

Whether you have Mail here: the owner always does, and turns it on for anyone else. `mail.access`

- Who: signed in
- Answer: `{ on: boolean }`

### PUT /v2/owner/mail/{id}

Turn Mail on or off for someone. They choose their own address. It needs a fresh confirmation. `mail.give`

- Who: InFlite’s owner. At most 30 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ mail: boolean }`
- Answer: `{ account: string, mail: boolean, address: string | null, boxes: whole number }`

### GET /v2/mail/threads

Your mail. `mail.list`

- Who: signed in, not a guest, or `mail:read`
- Sent in the query: `{ box?: "inbox" | "later" | "sent" | "drafts" | "archive" | "spam" | "bin", q?: string, person?: string, mailbox?: string, sort?: "people" | "updates", apart?: "0" | "1", show?: "unread" | "flagged" | "files", cursor?: string, limit?: whole number }`
- Answer: `{ threads: MailRow[], strangers?: MailRow[], out?: whole number, next: string | null, unread: whole number, count?: whole number, now?: string, missing: Missing[], split?: { people: whole number, updates: whole number, from: string[] } }`
- Ask’s tool: `list_mail`

### GET /v2/mail/threads/{id}

One conversation, oldest message first. `mail.thread`

- Who: signed in, not a guest, or `mail:read`
- Sent in the address: `{ id: string }`
- Sent in the query: `{ images?: "0" | "1", older?: string }`
- Answer: `{ thread: MailRow, messages: MailMessage[], older: string | null, about?: { address: string, name: string, sort: "people" | "updates" | null, pictures: boolean, sure: boolean, stop: { way: "press" | "mail" | "page", to: string, subject?: string, href?: string, message: string, state: "can" | "asked" | "done" | "failed", said?: string } | null, opened?: { of: whole number, read: whole number } } | null }`
- Ask’s tool: `read_mail`

### PATCH /v2/mail/threads/{id}

Read, file, flag, put off or bin. `mail.change`

- Who: signed in, not a guest
- Sent in the address: `{ id: string }`
- Sent in the body: `{ unread?: boolean, box?: "inbox" | "archive" | "spam" | "bin" | "back", later?: string | null, flag?: boolean, chase?: string | null }`
- Answer: `{ thread: MailRow, before: { unread: boolean, box: string, later: string | null, flag?: boolean, chase?: string | null }, box?: string }`

### POST /v2/mail/read

Mark all of them as read, or some as unread again. `mail.read`

- Who: signed in, not a guest. At most 30 a minute
- Sent in the body: `{ unread?: boolean, until: string, sort?: "people" | "updates", mailbox?: string, threads?: string[] }`
- Answer: `{ threads: string[], more: boolean }`

### POST /v2/mail/empty

Remove for good what was in the Bin, or in Spam, at a time. `mail.empty`

- Who: signed in, not a guest. At most 10 a minute
- Sent in the body: `{ box: "bin" | "spam", until: string }`
- Answer: `{ count: whole number, more: boolean, missing: Missing[] }`

### DELETE /v2/mail/threads/{id}

Remove a conversation for good, from the Bin or Spam. `mail.erase`

- Who: signed in, not a guest
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### POST /v2/mail/threads/{id}/unsubscribe

Ask a sender to stop, in the way their message gives. `mail.unsubscribe`

- Who: signed in, not a guest. At most 20 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ message: string, archive?: boolean }`
- Answer: `{ stop: { way: "press" | "mail" | "page", to: string, subject?: string, href?: string, message: string, state: "can" | "asked" | "done" | "failed", said?: string }, threads: string[] }`

### POST /v2/mail/threads/{id}/wrong

What was found in it isn’t right: take it out, and stop looking for that from them. `mail.wrong`

- Who: signed in, not a guest
- Sent in the address: `{ id: string }`
- Sent in the body: `{ ref: string, undo?: true }`
- Answer: `{ thread: MailRow }`

### GET /v2/mail/letter

Which conversation something in their day was found in. `mail.letter`

- Who: signed in, not a guest, or `mail:read`
- Sent in the query: `{ ref: string }`
- Answer: `{ thread: string | null }`

### POST /v2/mail/send

Send, after a few seconds in which you can take it back. `mail.send`

- Who: signed in, not a guest, or `mail:send`. At most 20 a minute
- Sent in the body: `Compose`
- Answer: `{ id: string, leaves: string, beside?: "changed" | "sent" }`

### GET /v2/mail/asked

Who’s coming: what you asked people to, in a message or for an event, and what each has said. `mail.asked`

- Who: signed in, not a guest
- Sent in the query: `{ item?: string, thread?: string }`
- Answer: `{ asks: ({ id: string, thread: string, message: string, item?: string, ref?: string, title: string, starts?: string, allDay?: string, zone: string, times?: { starts: string, ends?: string }[], off: boolean, over: boolean, place?: string, guests: ({ id: string, name: string, address: string, answer: "yes" | "no" | null, note: string, at: string | null, by: "page" | "calendar" | null, reached: boolean })[] })[] }`

### POST /v2/coming/look

What someone’s asking you to, by the link in their message. Looking answers nothing. `coming.look`

- Who: anyone. At most 60 a minute
- Sent in the body: `{ code: string }`
- Answer: `{ state: "open" | "off" | "over", from: string, title?: string, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, zone?: string, place?: string, times?: { starts: string, ends?: string, n: whole number }[], version?: whole number, answer: "yes" | "no" | null, note: string, others?: string[] }`

### POST /v2/coming

Say whether you’re coming, or which time suits you. `coming.say`

- Who: anyone. At most 12 a minute
- Sent in the body: `{ code: string, answer: "yes" | "no", starts?: string, version?: whole number, note?: string }`
- Answer: `{ state: "open" | "off" | "over", from: string, title?: string, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, zone?: string, place?: string, times?: { starts: string, ends?: string, n: whole number }[], version?: whole number, answer: "yes" | "no" | null, note: string, others?: string[] }`

### POST /v2/mail/messages/{id}/unsend

Take it back. `mail.unsend`

- Who: signed in, not a guest
- Sent in the address: `{ id: string }`
- Answer: `{ draft: MailMessage }`

### PUT /v2/mail/drafts/{id}

Keep a draft. `mail.draft`

- Who: signed in, not a guest. At most 120 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ id?: string, from?: string, to?: string[], cc?: string[], bcc?: string[], subject?: string, text?: string, html?: string, reply?: string, quote?: "none" | "reply" | "forward", files?: string[], chase?: string, sign?: boolean, plan?: { item?: string, title: string, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, zone: string, place?: string, ask: boolean, times?: { starts: string, ends?: string }[] }, was?: string, older?: string }`
- Answer: `{ id: string, saved: string, beside?: "changed" | "sent" }`

### DELETE /v2/mail/drafts/{id}

Delete a draft. `mail.draft.remove`

- Who: signed in, not a guest
- Sent in the address: `{ id: string }`
- Sent in the query: `{ was?: string }`
- Answer: `{ ok: true }`

### GET /v2/mail/left

What became of messages that waited to be sent in the older InFlite’s Mail: here, where each is a draft, and there. `mail.left`

- Who: signed in, not a guest. At most 60 a minute
- Sent in the query: `{ ids?: string, keys?: string }`
- Answer: `{ here: ({ id: string, state: "draft" | "going" | "sent" })[], there: string[] | null }`

### GET /v2/mail/messages/{id}/original

A message exactly as it came, to keep. `mail.original`

- Who: signed in, not a guest, or `mail:read`
- Sent in the address: `{ id: string }`
- Answer: bytes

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

Your addresses, and how each is treated. `mail.addresses`

- Who: signed in, not a guest
- Answer: `{ addresses: ({ address: string, main: boolean, kind: "inflite" | "connected", state: "on" | "signed-out", home: boolean, name: string, signature: string, sort: "people" | "updates" | null, notify: "people" | "all" | "none", mirror: "on" | "off" | "cannot", count: whole number })[], domain: string, home: { domain: string, others: "keep" | "away" } | null, signature: string, asked: boolean, choose?: boolean, wait?: string | null }`

### POST /v2/mail/addresses

Choose your InFlite address. `mail.claim`

- Who: signed in, not a guest. At most 10 a minute
- Sent in the body: `{ name: string }`
- Answer: `{ address: string }`

### GET /v2/mail/names

Whether an InFlite address can be yours, or two or three that could be. `mail.name`

- Who: signed in, not a guest. At most 30 a minute
- Sent in the query: `{ name?: string }`
- Answer: `{ free: boolean | null, why: string | null, ideas: string[] }`

### PATCH /v2/mail/addresses

How one of your addresses is treated. `mail.address.set`

- Who: signed in, not a guest
- Sent in the body: `{ address: string, name?: string, signature?: string, sort?: "people" | "updates" | null, notify?: "people" | "all" | "none", main?: true, mirror?: boolean }`
- Answer: `{ addresses: ({ address: string, main: boolean, kind: "inflite" | "connected", state: "on" | "signed-out", home: boolean, name: string, signature: string, sort: "people" | "updates" | null, notify: "people" | "all" | "none", mirror: "on" | "off" | "cannot", count: whole number })[], domain: string, home: { domain: string, others: "keep" | "away" } | null, signature: string, asked: boolean, choose?: boolean, wait?: string | null }`

### POST /v2/mail/addresses/home

Another address at a domain that’s all yours. `mail.address.make`

- Who: signed in, not a guest
- Sent in the body: `{ name: string }`
- Answer: `{ address: string }`

### POST /v2/mail/addresses/home/remove

Stop using one of them. Its mail stays. `mail.address.remove`

- Who: signed in, not a guest
- Sent in the body: `{ address: string }`
- Answer: `{ addresses: ({ address: string, main: boolean, kind: "inflite" | "connected", state: "on" | "signed-out", home: boolean, name: string, signature: string, sort: "people" | "updates" | null, notify: "people" | "all" | "none", mirror: "on" | "off" | "cannot", count: whole number })[], domain: string, home: { domain: string, others: "keep" | "away" } | null, signature: string, asked: boolean, choose?: boolean, wait?: string | null }`

### PATCH /v2/mail/settings

What’s the same for every address. `mail.settings`

- Who: signed in, not a guest
- Sent in the body: `{ signature?: string, others?: "keep" | "away", asked?: true }`
- Answer: `{ addresses: ({ address: string, main: boolean, kind: "inflite" | "connected", state: "on" | "signed-out", home: boolean, name: string, signature: string, sort: "people" | "updates" | null, notify: "people" | "all" | "none", mirror: "on" | "off" | "cannot", count: whole number })[], domain: string, home: { domain: string, others: "keep" | "away" } | null, signature: string, asked: boolean, choose?: boolean, wait?: string | null }`

### PUT /v2/mail/senders

Where a sender’s mail goes, and whether their pictures show. `mail.sender`

- Who: signed in, not a guest
- Sent in the body: `{ address: string, sort?: "people" | "updates" | null, pictures?: boolean, unwanted?: boolean, known?: boolean }`
- Answer: `{ before: { sort: "people" | "updates" | null, pictures: boolean, unwanted: boolean, known?: boolean } }`

### GET /v2/mail/senders

Who you write to, those written to lately first. `mail.known`

- Who: signed in, not a guest
- Sent in the query: `{ decided?: "0" | "1" }`
- Answer: `{ people: ({ sort: "people" | "updates" | null, pictures: boolean, unwanted: boolean, known?: boolean, address: string, name: string })[] }`

### GET /v2/mail/crossing

How bringing your older mail across is going. `mail.crossing`

- Who: InFlite’s owner, not a guest
- Answer: `{ state: "none" | "copying" | "copied" | "switching" | "on" | "going back" | "back", counts: { what: string, there: whole number, here: whole number }[], same: boolean, stuck: { what: string, why: string }[], waiting: whole number, switched: string | null, direct: string | null, old: string | null, loud: whole number, told: boolean, left: string[], problem: string | null }`

## Chat

### PUT /v2/chats/me

Begin: which InFlite chats live in now, and what you’ve chosen. `chat.start`

- Who: signed in
- Answer: `{ home: "gen1" | "here", me: ChatMe }`

### PATCH /v2/chats/me

Change the name you go by, or what others see of you. `chat.set`

- Who: signed in. At most 30 a minute
- Sent in the body: `{ handle?: string, receipts?: boolean, about?: boolean, typing?: boolean, notices?: { marks?: boolean, asks?: boolean, names?: boolean } }`
- Answer: `ChatMe`

### GET /v2/chats/sync

What’s changed since. With no `since`, every chat and the newest of what was said. `chat.sync`

- Who: signed in
- Sent in the query: `{ since?: whole number, limit?: whole number }`
- Answer: `{ home: "gen1" | "here", seq: whole number, more: boolean, again?: true, me?: ChatMe, chats: ChatRow[], people: ChatPerson[], said: Said[], marks: MarkRow[], asks: ChatAsk[], later: LaterRow[], kept: { name: string, box: string, version: whole number }[], out: { chats: string[], said: string[], asks: string[], later: string[] } }`

### GET /v2/chats/{id}/said

What was said before, or since. `chat.older`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the query: `{ before?: string, after?: string, limit?: whole number }`
- Answer: `{ said: Said[], marks: MarkRow[], more: boolean }`

### PUT /v2/chats/{id}/said/{msg}

Say something. The device makes its id, so it may be sent again. `chat.say`

- Who: signed in. At most 120 a minute
- Sent in the address: `{ id: string, msg: string }`
- Sent in the body: `{ key: string, list?: whole number, wraps: { [name]: string }, body: string, files?: string[], named?: string[], answers?: string }`
- Answer: `{ said: Said }`

### PATCH /v2/chats/{id}/said/{msg}

Change what you said, for a day. `chat.edit`

- Who: signed in. At most 30 a minute
- Sent in the address: `{ id: string, msg: string }`
- Sent in the body: `{ n: whole number, key: string, list?: whole number, wraps: { [name]: string }, body: string, settle?: true }`
- Answer: `{ said: Said }`

### DELETE /v2/chats/{id}/said/{msg}

Take back what you said, for a day. `chat.back`

- Who: signed in
- Sent in the address: `{ id: string, msg: string }`
- Answer: `{ ok: true }`

### POST /v2/chats/{id}/said/{msg}/hide

Delete it for yourself only. `chat.hide`

- Who: signed in
- Sent in the address: `{ id: string, msg: string }`
- Answer: `{ ok: true }`

### PUT /v2/chats/{id}/said/{msg}/mark

Put a mark on something, or an answer to it, or take yours off. `chat.mark`

- Who: signed in. At most 120 a minute
- Sent in the address: `{ id: string, msg: string }`
- Sent in the body: `{ none: true } | { id: string, key: string, list?: whole number, wraps: { [name]: string }, body: string, answer?: true }`
- Answer: `{ ok: true }`

### PUT /v2/chats/{id}/read

You’ve read up to here, or it’s reached you. `chat.read`

- Who: signed in. At most 120 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ upto?: string, got?: string }`
- Answer: `{ ok: true }`

### POST /v2/chats/{id}/here

You’re looking at it, or typing. `chat.here`

- Who: signed in. At most 120 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ open: boolean, typing?: boolean }`
- Answer: `{ ok: true }`

### PATCH /v2/chats/{id}/mine

Pin it, quieten it, or mark it unread. `chat.mine`

- Who: signed in. At most 120 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ pinned?: boolean, quiet?: string | "always" | null, only?: "named" | "none" | null, again?: boolean }`
- Answer: `{ ok: true }`

### PUT /v2/chats/{id}/fade

Whether what’s said from now on goes sooner than the 30 days that everything’s kept. `chat.fade`

- Who: signed in. At most 30 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ days: 1 | 7 | 30 | null }`
- Answer: `{ chat: ChatRow }`

### PUT /v2/chats/{id}/files/{file}

Send a file up, sealed, to go with what you say next. `chat.file.put`

- Who: signed in. At most 30 a minute
- Sent in the address: `{ id: string, file: string }`
- Sent in the query: `{ once?: "1" }`
- Sent: bytes
- Answer: `{ id: string, size: whole number }`

### GET /v2/chats/{id}/files/{file}

A file, sealed. `chat.file.get`

- Who: signed in
- Sent in the address: `{ id: string, file: string }`
- Answer: bytes

### POST /v2/chats/{id}/files/{file}/open

One to be seen once: this is the once. `chat.file.once`

- Who: signed in. At most 30 a minute
- Sent in the address: `{ id: string, file: string }`
- Answer: bytes

### PUT /v2/chats/{id}/later/{msg}

Say something later. `chat.later.put`

- Who: signed in. At most 30 a minute
- Sent in the address: `{ id: string, msg: string }`
- Sent in the body: `{ due: string, key: string, list?: whole number, wraps: { [name]: string }, body: string, files?: string[], named?: string[], version?: whole number }`
- Answer: `{ later: LaterRow }`

### DELETE /v2/chats/{id}/later/{msg}

Don’t say it after all. `chat.later.drop`

- Who: signed in
- Sent in the address: `{ id: string, msg: string }`
- Answer: `{ ok: true }`

### GET /v2/chats/room

How much of your room your chats fill, in bytes. `chat.room`

- Who: signed in
- Answer: `{ words: whole number, files: whole number, most: { words: whole number, files: whole number } }`

### POST /v2/chats/find

Someone by the exact name they go by. `chat.find`

- Who: signed in. At most 10 a minute
- Sent in the body: `{ handle: string }`
- Answer: `{ account: string, name: string, handle: string } | null`

### POST /v2/chats/asks

Ask someone to chat, or answer the link they sent you. `chat.ask`

- Who: signed in. At most 10 a minute
- Sent in the body: `{ account?: string, handle?: string, code?: string }`
- Answer: `{ state: "asked" | "friends", chat?: ChatRow }`

### POST /v2/chats/asks/{id}

Say yes or no to someone who asked. `chat.answer`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the body: `{ yes: boolean }`
- Answer: `{ chat?: ChatRow }`

### DELETE /v2/chats/asks/{id}

Take back asking. `chat.unask`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### POST /v2/chats/link

A link for one person to chat with you. `chat.link`

- Who: signed in. At most 10 a minute
- Answer: `{ url: string, until: string }`

### POST /v2/chats/link/read

Who a link is from. `chat.link.read`

- Who: signed in. At most 30 a minute
- Sent in the body: `{ code: string }`
- Answer: `{ account: string, name: string }`

### POST /v2/chats

Make a group. `chat.group`

- Who: signed in. At most 10 a minute
- Sent in the body: `{ id: string, name: string, people: string[], join: ChatJoin }`
- Answer: `{ chat: ChatRow }`

### PATCH /v2/chats/{id}

Name a group. `chat.change`

- Who: signed in. At most 30 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ name: string }`
- Answer: `{ chat: ChatRow }`

### PUT /v2/chats/{id}/people/{account}

Add someone you chat with to a group. `chat.add`

- Who: signed in. At most 30 a minute
- Sent in the address: `{ id: string, account: string }`
- Sent in the body: `{ join: ChatJoin }`
- Answer: `{ chat: ChatRow }`

### POST /v2/chats/{id}/people/{account}/out

Leave a group, or take someone out of one you run. `chat.out`

- Who: signed in. At most 30 a minute
- Sent in the address: `{ id: string, account: string }`
- Sent in the body: `{ join?: ChatJoin }`
- Answer: `{ ok: true }`

### PUT /v2/chats/{id}/picture

A group’s picture, a JPEG. `chat.picture`

- Who: signed in. At most 10 a minute
- Sent in the address: `{ id: string }`
- Sent: bytes
- Answer: `{ picture: string }`

### GET /v2/chats/pictures/{id}/{hash}

A group’s picture. `chat.picture.get`

- Who: signed in
- Sent in the address: `{ id: string, hash: string }`
- Answer: bytes

### DELETE /v2/chats/{id}

Stop chatting with someone. You both keep what was said. `chat.end`

- Who: signed in. At most 30 a minute
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### GET /v2/chats/blocks

Whom you’ve blocked. `chat.blocks`

- Who: signed in
- Answer: `{ blocked: { account: string, name: string }[] }`

### PUT /v2/chats/blocks/{account}

Block someone. They aren’t told. `chat.block`

- Who: signed in. At most 30 a minute
- Sent in the address: `{ account: string }`
- Answer: `{ ok: true }`

### DELETE /v2/chats/blocks/{account}

Stop blocking someone. `chat.unblock`

- Who: signed in. At most 30 a minute
- Sent in the address: `{ account: string }`
- Answer: `{ ok: true }`

### POST /v2/chats/reports

Tell whoever runs InFlite about someone. Only the messages you choose can be read. `chat.report`

- Who: signed in. At most 5 a minute
- Sent in the body: `{ about: string, why: "spam" | "threats" | "pretending" | "sexual" | "other", note?: string, said?: { msg: string, k?: string, at: string, by: string, t: string }[] }`
- Answer: `{ ok: true }`

### GET /v2/chats/reports

What people have reported. `chat.reports`

- Who: InFlite’s owner
- Answer: `{ reports: ({ id: string, by: { account: string, name: string }, about: { account: string, name: string }, why: "spam" | "threats" | "pretending" | "sexual" | "other", note?: string, said: { msg: string, by: string, at: string, t: string, checked: boolean }[], at: string, done?: string })[] }`

### POST /v2/chats/reports/{id}

Dealt with. `chat.report.done`

- Who: InFlite’s owner
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### PUT /v2/chats/kept/{name}

Keep something sealed to yourself: the keys you trust, a group’s list, a draft. `chat.keep`

- Who: signed in. At most 120 a minute
- Sent in the address: `{ name: string }`
- Sent in the body: `{ box: string, version: whole number }`
- Answer: `{ version: whole number }`

### PUT /v2/chats/bring/held

What this device still had of the older Chat, sealed as it was. Up to a megabyte at a time. `chat.held`

- Who: signed in. At most 30 a minute
- Sent in the body: `{ said?: { was: { id: string, from: string, to?: string, group?: string, key?: string, type: string, sentAt: whole number, landed?: whole number }, body: string, box?: string }[], marks?: { was: { id: string, from: string, to?: string, group?: string, key?: string, type: string, sentAt: whole number, landed?: whole number }, body: string, box?: string, msg: string }[] }`
- Answer: `{ kept: whole number, had: whole number, turned: ({ id: string, why: "between" | "big" | "future" | "other" })[] }`

## Live notes, connections, notifications and webhooks

### GET /v2/astra/riding

Who’s riding now, of those you ride with. `astra.riding`

- Who: signed in, or `rides:read`. At most 30 a minute
- Answer: `{ riders: { account: string, name: string, place: string, watch: boolean }[], mine: "riding" | null }`

### GET /v2/astra/world

The road, with those on it (a WebSocket). `astra.world`

- Who: signed in
- Sent in the query: `{ event?: string }`
- Answer: bytes

### GET /v2/astra/pair

Your phone and your ride, together (a WebSocket). `astra.pair`

- Who: signed in
- Sent in the query: `{ as: "ride" | "phone" }`
- Answer: bytes

### GET /v2/astra/next

The route waiting for your next ride. `astra.next`

- Who: signed in, or `rides:read`
- Answer: `{ next: { id: string, route: string, dir: whole number, until: string } | null }`

### PUT /v2/astra/next

Send a route to your next ride. `astra.next.send`

- Who: signed in, or `rides:write`
- Sent in the body: `{ route: string, dir: 1 | -1, replaces?: string }`
- Answer: `{ next: { id: string, route: string, dir: whole number, until: string } | null }`

### DELETE /v2/astra/next/{id}

Take it: only one screen gets it. `astra.next.take`

- Who: signed in, or `rides:write`
- Sent in the address: `{ id: string }`
- Answer: `{ route: string, dir: whole number }`

### POST /v2/astra/open

Astra’s own door has been opened: someone with nothing in the older one has it here from now on, once InFlite’s owner has said so. `astra.open`

- Who: signed in. At most 30 a minute
- Answer: `{ home: "older" | "moving" | "here" }`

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
- Answer: `{ state: "on" | "go", id?: string, url?: string, key?: string }`

### GET /v2/connections/{id}/back

Back from signing in to a service. `connections.back`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the query: `{ state: string, code?: string, error?: string }`
- Answer: bytes

### PATCH /v2/connections/{id}

Pause it, start it again, or sync now. `connections.set`

- Who: signed in. At most 30 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ paused?: boolean, sync?: true }`
- Answer: `{ connection: Connection }`

### DELETE /v2/connections/{id}

Disconnect, and delete its data. `connections.end`

- Who: signed in
- Sent in the address: `{ id: string }`
- Sent in the query: `{ keep?: "0" | "1" }`
- Answer: `{ ok: true }`

### POST /v2/connections/{id}/give

Send a workout or a route straight to it. `connections.give`

- Who: signed in. At most 8 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ what: { kind: "workout", workout: { id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[] }, day?: string, starts?: string } | { kind: "route", id: string, title: string, start: { lat: number, lon: number }, distance: number, climb?: number, file: string } }`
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
- Sent in the body: `{ endpoint: string, keys: { p256dh: string, auth: string }, device: string, only?: "weather" }`
- Answer: `{ ok: true, id: string }`

### DELETE /v2/push

Stop notifying a device. `push.off`

- Who: signed in
- Sent in the body: `{ endpoint: string }`
- Answer: `{ ok: true }`

### GET /v2/push/key

The key push subscriptions are made for. `push.key`

- Who: signed in
- Answer: `{ key: string | null, apple?: boolean }`

### GET /v2/push

The devices InFlite notifies, how each is doing, and what didn’t reach you. `push.list`

- Who: signed in
- Answer: `{ devices: ({ id: string, name: string, here: boolean, made: string, sent?: string, state: "ok" | "failing" | "lost", only?: "weather", weather?: "left" | "also" })[], missed: ({ id: string, at: string, title: string, body?: string, url: string, why: "lost" | "quiet" | "ride" })[] }`

### PATCH /v2/push

Whether a device is told of the weather though Weather is on one of the same name. `push.also`

- Who: signed in
- Sent in the body: `{ id: string, also: boolean }`
- Answer: `{ ok: true }`

### PUT /v2/push/glance

Tell the InFlite app’s widgets on this iPhone when the day has changed: only for the app itself, with its own token. `push.glance`

- Who: signed in, or `items:write`. At most 20 a minute
- Sent in the body: `{ token: string, sandbox?: boolean }`
- Answer: `{ ok: true }`

### DELETE /v2/push/glance

Stop telling them. `push.glance.off`

- Who: signed in, or `items:write`. At most 20 a minute
- Sent in the body: `{ token: string, sandbox?: boolean }`
- Answer: `{ ok: true }`

### POST /v2/push/test

Send one to each of your devices, to see that it comes. `push.test`

- Who: signed in. At most 5 a minute
- Answer: `{ devices: ({ id: string, name: string, went: "sent" | "refused" | "gone" | "later" })[] }`

### DELETE /v2/push/missed

You’ve seen what you missed. `push.seen`

- Who: signed in
- Sent in the body: `{ ids: string[] }`
- Answer: `{ ok: true }`

### GET /v2/push/older

What the older InFlite sends you each morning. `notices.older`

- Who: signed in, not a guest. At most 10 a minute
- Answer: `{ morning: { at: string, from: "today" | "weather" | "fitness", email: boolean, brought: boolean, self?: true } | null }`

### POST /v2/push/older/morning

Have your morning summary from here, and not from the older InFlite. `morning.bring`

- Who: signed in, not a guest. At most 10 a minute
- Answer: `{ at: string }`

### DELETE /v2/push/older/morning

Have it from the older InFlite again. `morning.leave`

- Who: signed in, not a guest. At most 10 a minute
- Answer: `{ ok: true }`

### GET /v2/moves

What can move here from the older InFlite, and what has. Empty for anyone with nothing to move. `moves.list`

- Who: signed in
- Answer: `{ moves: ({ id: "diary" | "files" | "photo" | "weather" | "money" | "mail" | "fitness" | "astra" | "chat", state: "offered" | "moving" | "waiting" | "moved" | "returning" | "stuck", at?: string, canGoBack: boolean, parts: ({ id: string, name: string, state: "offered" | "moving" | "waiting" | "moved" | "returning" | "stuck", there?: whole number, here?: whole number, late: whole number, at?: string, note?: string, held: whole number, needs?: "notify" | "calendars" | "resume" | "answer" | "switch" | "rule" | "quiet", about?: string, leaves?: string })[], left: string[] })[], offer?: { areas: ("diary" | "files" | "photo" | "weather" | "money" | "mail" | "fitness" | "astra" | "chat")[], show: boolean, notYet: ("diary" | "files" | "photo" | "weather" | "money" | "mail" | "fitness" | "astra" | "chat")[] }, must?: { areas: ("diary" | "files" | "photo" | "weather" | "money" | "mail" | "fitness" | "astra" | "chat")[], show: boolean, sign?: true }, unsaid?: true }`

### POST /v2/moves

Bring all of these here with one press. Each is copied and counted on both sides, and used here only if every count agrees and nothing comes out differently: if not, that one stops and asks. `moves.begin`

- Who: signed in, confirmed with a passkey in the last ten minutes. At most 10 a minute
- Sent in the body: `{ areas: ("diary" | "files" | "photo" | "weather" | "money" | "mail" | "fitness" | "astra" | "chat")[] }`
- Answer: `{ moves: ({ id: "diary" | "files" | "photo" | "weather" | "money" | "mail" | "fitness" | "astra" | "chat", state: "offered" | "moving" | "waiting" | "moved" | "returning" | "stuck", at?: string, canGoBack: boolean, parts: ({ id: string, name: string, state: "offered" | "moving" | "waiting" | "moved" | "returning" | "stuck", there?: whole number, here?: whole number, late: whole number, at?: string, note?: string, held: whole number, needs?: "notify" | "calendars" | "resume" | "answer" | "switch" | "rule" | "quiet", about?: string, leaves?: string })[], left: string[] })[] }`

### PUT /v2/moves

They’ve been told that these have to come: any that haven’t begun do, and it isn’t said again on any device. `moves.go`

- Who: signed in. At most 30 a minute
- Sent in the body: `{ areas: ("diary" | "files" | "photo" | "weather" | "money" | "mail" | "fitness" | "astra" | "chat")[] }`
- Answer: `{ moves: ({ id: "diary" | "files" | "photo" | "weather" | "money" | "mail" | "fitness" | "astra" | "chat", state: "offered" | "moving" | "waiting" | "moved" | "returning" | "stuck", at?: string, canGoBack: boolean, parts: ({ id: string, name: string, state: "offered" | "moving" | "waiting" | "moved" | "returning" | "stuck", there?: whole number, here?: whole number, late: whole number, at?: string, note?: string, held: whole number, needs?: "notify" | "calendars" | "resume" | "answer" | "switch" | "rule" | "quiet", about?: string, leaves?: string })[], left: string[] })[] }`

### PUT /v2/moves/offer

Not now: these aren’t put in front of them again, on any device. They can still be moved. `moves.later`

- Who: signed in. At most 30 a minute
- Sent in the body: `{ areas: ("diary" | "files" | "photo" | "weather" | "money" | "mail" | "fitness" | "astra" | "chat")[] }`
- Answer: `{ ok: true }`

### GET /v2/moves/{id}

How much of it there is in the older InFlite, asked of it now. It begins nothing. `moves.look`

- Who: signed in. At most 60 a minute
- Sent in the address: `{ id: "diary" | "files" | "photo" | "weather" | "money" | "mail" | "fitness" | "astra" | "chat" }`
- Answer: `{ parts: { id: string, there: whole number }[], size?: whole number }`

### POST /v2/moves/{id}

Move it here. For a guest, only their chats: a chat has two ends, so everyone’s move. `moves.start`

- Who: signed in, confirmed with a passkey in the last ten minutes. At most 10 a minute
- Sent in the address: `{ id: "diary" | "files" | "photo" | "weather" | "money" | "mail" | "fitness" | "astra" | "chat" }`
- Sent in the body: `{ quiet?: true, without?: boolean, step?: "copy" | "switch" | "again" | "spare", anyway?: true }`
- Answer: `{ move: { id: "diary" | "files" | "photo" | "weather" | "money" | "mail" | "fitness" | "astra" | "chat", state: "offered" | "moving" | "waiting" | "moved" | "returning" | "stuck", at?: string, canGoBack: boolean, parts: ({ id: string, name: string, state: "offered" | "moving" | "waiting" | "moved" | "returning" | "stuck", there?: whole number, here?: whole number, late: whole number, at?: string, note?: string, held: whole number, needs?: "notify" | "calendars" | "resume" | "answer" | "switch" | "rule" | "quiet", about?: string, leaves?: string })[], left: string[] } }`

### POST /v2/moves/{id}/{part}

What to do with those the older one says have gone. `moves.answer`

- Who: signed in, not a guest. At most 30 a minute
- Sent in the address: `{ id: "diary" | "files" | "photo" | "weather" | "money" | "mail" | "fitness" | "astra" | "chat", part: string }`
- Sent in the body: `{ gone: "keep" | "remove", about?: string }`
- Answer: `{ move: { id: "diary" | "files" | "photo" | "weather" | "money" | "mail" | "fitness" | "astra" | "chat", state: "offered" | "moving" | "waiting" | "moved" | "returning" | "stuck", at?: string, canGoBack: boolean, parts: ({ id: string, name: string, state: "offered" | "moving" | "waiting" | "moved" | "returning" | "stuck", there?: whole number, here?: whole number, late: whole number, at?: string, note?: string, held: whole number, needs?: "notify" | "calendars" | "resume" | "answer" | "switch" | "rule" | "quiet", about?: string, leaves?: string })[], left: string[] } }`

### DELETE /v2/moves/{id}

Move it back to the older InFlite. `moves.back`

- Who: signed in, confirmed with a passkey in the last ten minutes, not a guest. At most 10 a minute
- Sent in the address: `{ id: "diary" | "files" | "photo" | "weather" | "money" | "mail" | "fitness" | "astra" | "chat" }`
- Answer: `{ move: { id: "diary" | "files" | "photo" | "weather" | "money" | "mail" | "fitness" | "astra" | "chat", state: "offered" | "moving" | "waiting" | "moved" | "returning" | "stuck", at?: string, canGoBack: boolean, parts: ({ id: string, name: string, state: "offered" | "moving" | "waiting" | "moved" | "returning" | "stuck", there?: whole number, here?: whole number, late: whole number, at?: string, note?: string, held: whole number, needs?: "notify" | "calendars" | "resume" | "answer" | "switch" | "rule" | "quiet", about?: string, leaves?: string })[], left: string[] } }`

### POST /v2/left

Send what the first generation hadn’t sent from this device. `left.send`

- Who: signed in, not a guest. At most 60 a minute
- Sent in the body: `{ things: ({ as: "record", key: string, kind: "notes" | "calendar" | "people", id: string, version: whole number | null, value: anything, deleted: boolean } | { as: "action", key: string, make: boolean, action: string | null, version: whole number | null, body: { [name]: anything } })[] }`
- Answer: `{ done: ({ key: string, state: "sent" | "had" | "clash" | "refused" | "later", say?: string })[] }`

### PUT /v2/left/{device}

How it went on this device. `left.seen`

- Who: signed in, not a guest. At most 30 a minute
- Sent in the address: `{ device: string }`
- Sent in the body: `{ found: whole number, sent: whole number, kept: whole number, waiting: whole number }`
- Answer: `{ ok: true }`

### POST /v2/import

Bring in a calendar (.ics) or contacts (.vcf). `import.file`

- Who: signed in, not a guest. At most 10 a minute
- Sent in the body: `{ name: string, text: string, save?: boolean }`
- Answer: `{ kind: "event" | "person", found: whole number, skipped: whole number, sample: { title: string, detail: string }[], journal?: string }`

### POST /v2/owner/jobs/{id}/retry

Try something again that was given up on. `owner.retry`

- Who: InFlite’s owner
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

### DELETE /v2/owner/jobs/{id}

Let it go. `owner.drop`

- Who: InFlite’s owner
- Sent in the address: `{ id: string }`
- Answer: `{ ok: true }`

## Routes

### POST /v2/routes

Plan one ride. (InFlite’s own app asks routes.find instead.). `routes.plan`

- Who: signed in, or `rides:read`. At most 10 a minute
- Sent in the body: `{ points: { lat: number, lon: number }[], loop?: number, by?: "road" | "gravel" | "quiet" }`
- Answer: `{ distance: number, climb: number, minutes: number, line: anything[][], heights: number[], credit: string }`

### POST /v2/routes/find

Find ways to ride: through places, or a loop. `routes.find`

- Who: signed in. At most 30 a minute
- Sent in the body: `{ points: { lat: number, lon: number }[], loop?: whole number, by?: "road" | "quiet" | "gravel" | "mtb", rough?: boolean, again?: whole number }`
- Answer: `{ ways: { name?: string, distance: whole number, climb: whole number, line: string, heights: number[], through: whole number[], off: whole number[], ground: anything[][], busy: anything[][], turns?: anything[][] }[], credit: string }`

## The front door itself

### GET /v2/access/{id}/did

What an app or a token has opened and changed in the last thirty days, newest first. `access.did`

- Who: signed in
- Sent in the address: `{ id: string }`
- Answer: `{ did: { at: string, say: string, titles: string[], undo?: string }[] }`

### GET /v2/apps/ask

What an outside app wants. `app.ask`

- Who: signed in
- Sent in the query: `{ request: string }`
- Answer: `{ name: string, site: string | null, scopes: ("day:read" | "items:read" | "notes:read" | "items:write" | "people:read" | "mail:read" | "mail:send" | "plans:write" | "rides:read" | "rides:write" | "health:write" | "weather:read" | "money:read")[], to?: string, local?: boolean, known?: boolean }`

### GET /v2/access/{id}/sees

A day as one of your apps would be given it now, so that you can see what it sees. `access.sees`

- Who: signed in. At most 60 a minute
- Sent in the address: `{ id: string }`
- Sent in the query: `{ day: string }`
- Answer: `{ days: DayView[], now: string, missing: Missing[], open: boolean }`

### POST /v2/apps/allow

Let an outside app in, or don’t. `app.allow`

- Who: signed in, confirmed with a passkey in the last ten minutes. At most 20 a minute
- Sent in the body: `{ request: string, yes: boolean, scopes?: ("day:read" | "items:read" | "notes:read" | "items:write" | "people:read" | "mail:read" | "mail:send" | "plans:write" | "rides:read" | "rides:write" | "health:write" | "weather:read" | "money:read")[], spaces?: "all" | string[], acts?: "ask" | "chat" | "own", until?: string | null }`
- Answer: `{ url: string }`

### POST /v2/owner/people/{id}/help

Make a way back in for someone who has none. They’re told at once, and can stop it. `people.help`

- Who: InFlite’s owner. At most 10 a minute
- Sent in the address: `{ id: string }`
- Answer: `{ sent: string | null, url?: string, ready: string, expires: string, told: whole number }`

### POST /v2/owner/people/{id}/move

Bring what someone still has only in the older InFlite, for someone who hasn’t come to do it. `people.move`

- Who: InFlite’s owner. At most 10 a minute
- Sent in the address: `{ id: string }`
- Answer: `{ moves: ({ id: "diary" | "files" | "photo" | "weather" | "money" | "mail" | "fitness" | "astra" | "chat", state: "offered" | "moving" | "waiting" | "moved" | "returning" | "stuck" })[] }`

### POST /v2/contact

Write to whoever runs this InFlite. `contact.send`

- Who: anyone. At most 3 a minute
- Sent in the body: `{ name: string, email: string, words: string, sent?: string }`
- Answer: `{ ok: true }`

### GET /v2/owner/first

What still leans on the older InFlite, asked afresh. `first.look`

- Who: InFlite’s owner. At most 10 a minute
- Answer: `{ join: "on" | "shut" | "gone", since?: string, quiet?: string, can: boolean, move: boolean, left: { part: string, say: string, n: whole number, who?: { account: string, name: string }[] }[], asleep?: whole number, behind?: { part: string, n: whole number }[], moves?: boolean, waiting: { found: whole number, brought: whole number, stuck: { why: string, n: whole number }[] } }`

### PUT /v2/owner/first

Stop using the older InFlite, or use it again. `first.join`

- Who: InFlite’s owner. At most 5 a minute
- Sent in the body: `{ to: "shut" | "on" }`
- Answer: `{ join: "on" | "shut" | "gone", since?: string, quiet?: string, can: boolean, move: boolean, left: { part: string, say: string, n: whole number, who?: { account: string, name: string }[] }[], asleep?: whole number, behind?: { part: string, n: whole number }[], moves?: boolean, waiting: { found: whole number, brought: whole number, stuck: { why: string, n: whole number }[] } }`

### GET /v2/owner

How InFlite is running. `owner.look`

- Who: InFlite’s owner. At most 30 a minute
- Answer: `{ state: "fine" | "trouble", parts: { service: string, ok: boolean, ms: whole number, say?: string }[], troubles: ({ code: string, what: string, service: string, first: string, last: string, times: whole number, state: "watching" | "open" | "over" })[], gave: { id: string, what: string, why: string, at: string }[], jobs: { name: string, at: string, ok: boolean, say?: string }[], checks: ({ at: string, by: "itself" | "release" | "outside", ok: boolean, version?: string, say?: string })[], numbers: { label: string, n: whole number }[], unsure: whole number }`

### GET /v2/plans/{id}/hidden

What a plan an app put forward runs into, for the person alone: the app isn’t told. `plans.hidden`

- Who: signed in. At most 60 a minute
- Sent in the address: `{ id: string }`
- Answer: `{ clashes: { step: string, space: string, title: string, start: string, seen?: true, since?: true }[] }`

### POST /v2/jobs/{id}/give

Give a job to one of your assistants. `jobs.give`

- Who: signed in, not a guest. At most 30 a minute
- Sent in the address: `{ id: string }`
- Sent in the body: `{ access: string }`
- Answer: `{ job: { id: string, name: string, say: string, days: whole number[], at: string, zone: string, made: string, state: "waiting" | "on" | "stopped", app: { id: string, name: string, known: boolean } | null, back: boolean, by?: { name: string, known: boolean, mailed: boolean }, missed?: string, runs: ({ id: string, started: string, ended: string | null, put: whole number, kept: whole number, note?: string })[] } }`

### GET /v2/owner/mail

Who can use Mail, and what each has. `mail.people`

- Who: InFlite’s owner
- Answer: `{ people: ({ account: string, mail: boolean, address: string | null, boxes: whole number, name: string, role: "owner" | "member" | "guest" })[], domain: string, wait: string | null }`

### GET /v2/health

Whether each part of InFlite is working. No numbers, no reasons, and nothing of anyone’s. `health`

- Who: anyone. At most 30 a minute
- Answer: `{ at: string, version: string, parts: ({ id: "signin" | "day" | "mail" | "chat" | "live" | "routes" | "jobs", state: "ok" | "slow" | "down" })[], lives: string | null, home?: "settled" }`

## Between the services

Never served by the front door: only services bound to each other can call these.

| Name | Service | What it does |
| --- | --- | --- |
| `invite.whose` | identity | Who sent an invitation that can still be used |
| `actor.resolve` | identity | Who a cookie, a token or an app’s grant belongs to. Only the front door calls it, and never serves it |
| `actor.of` | identity | An account acting in the background, for a connector or a rule |
| `app.grant` | identity | An outside app was allowed: keep it in the list of access |
| `access.used` | identity | An app or a token asked for something: its name, for “What can get in”, and never what was in it |
| `access.done` | identity | What an app or a token of theirs was given in the last thirty days, newest first |
| `access.want` | identity | An app asks to see something that’s off. Which app is whoever’s asking, and never in what’s sent |
| `identity.export` | identity | Everything identity holds about an account |
| `identity.join` | identity | The same, once the front door has asked everyone |
| `identity.help` | identity | Make the way in that `people.help` was asked for |
| `identity.older` | identity | Everyone whose things may still be in the older InFlite, and what identity itself still needs it for |
| `letter.take` | identity | What the contact form was sent |
| `identity.reach` | identity | How and when an account may be reached, one that’s leaving too |
| `identity.people` | identity | Everyone who’s here, for the front door to put names to what another service knows |
| `identity.health` | identity | How identity is |
| `identity.owners` | identity | The public halves of the owner’s passkeys that work here, for the front door to give the status page |
| `identity.gone` | identity | Accounts whose fourteen days are up, for the front door to remove everywhere |
| `identity.due` | identity | Notices whose time has come: the front door passes them on |
| `identity.remove` | identity | Delete it all, last of the services |
| `journal.say` | core | Something done in another service, in the History of each it’s about |
| `fitness.wanted` | core | Recordings to fetch from a service, and ones to send it |
| `fitness.ingest` | core | A recording a connector fetched. Twice does it once |
| `fitness.passed` | core | How fetching or sending one went |
| `fitness.out` | core | One recording, for sending |
| `fitness.nights.apply` | core | Nights a connector read |
| `fitness.heart.apply` | core | Hearts through the day, as a connector read them. Twice does it once |
| `fitness.tick` | core | What’s due: the night’s plan, a reminder, sums to do again |
| `jobs.given` | core | A job was given to this app, which the front door has seen is theirs and still connected |
| `jobs.suggest` | core | An app wrote a job, which is nothing until its person says yes |
| `jobs.start` | core | An app is starting a job of its own: from here on everything it does waits |
| `jobs.finish` | core | An app has finished a job. What it does goes on waiting for an hour |
| `jobs.now` | core | Whether what an app does now has to wait, and the job it’s doing |
| `jobs.stop` | core | A connection has ended, so its jobs stop, and are kept |
| `jobs.back` | core | The same app is connected again: its jobs that stopped are offered to it, and none starts |
| `jobs.due` | core | Ends what never finished, sees which didn’t run, and says which connections to look at |
| `astra.new` | core | Where Astra and Fitness live for them |
| `astra.company` | core | Who this person rides with, and the race they’re in |
| `astra.progress` | core | How far each has got. It only ever goes forward, so twice or late changes nothing |
| `money.watch` | core | Price alerts and evening summaries someone is due now, and when to look again |
| `money.tally` | core | What someone’s investments and savings come to here, by the first InFlite’s own prices, to set beside its count |
| `item.apply` | core | What a connector read: added, changed or gone |
| `outbox.take` | core | Changes made here that a connector should make at its source |
| `outbox.done` | core | How that went |
| `source.end` | core | A connection ended: delete what it gave |
| `source.hand` | core | One source gives now what another gave: the same things, by the same names |
| `source.move` | core | A part of someone’s life lives here from now on, if both sides agree on every record of it |
| `source.back` | core | It lives where it came from again. Some at a time: asked until none are left |
| `source.homes` | core | Which parts live here |
| `source.made` | core | What was made here and given to a source, by its name there: the rest of what that has came from it |
| `source.mark` | core | InFlite changed these there itself: that’s not news |
| `source.missing` | core | What to do with those the source says have gone |
| `source.carry` | core | A calendar comes by another way now: what they’d put on its events goes with it |
| `carry.run` | core | Copy an area across from the first InFlite, as far as `to` |
| `carry.holds` | core | Whether the first InFlite holds anything of this area for them. It copies nothing, and refuses when any of it couldn’t be told |
| `rules.move` | core | Which InFlite moves rides: this one, or the older one again |
| `rules.run` | core | Look at the next two days and do, or suggest, what the rules allow |
| `day.morning` | core | The morning summary, in a sentence or two |
| `day.alerts` | core | Reminders due between two times |
| `plans.one` | core | How a change an app put forward stands: only that app’s, and as the newest made in its place has it |
| `plans.yes` | core | Do it, as the person whose app it is. Past forty steps in an hour it waits for them instead |
| `plans.shown` | core | A change that waits is about to be put to its person in the app that asked for it. It’s kept once, so it’s never put to them twice |
| `plans.no` | core | Not this one, as the person whose app it is, or the app taking back its own |
| `plans.waiting` | core | What an app has put forward that still waits, as it put it: only its own, and not one its person has changed |
| `plans.back` | core | Put back what was done at once, or by a yes in the app, and never what they approved in InFlite |
| `asks.of` | core | What’s come of a vote an app wrote, by the change that made it: how many of the others can come to each time, for thirty days. Once its title or its times aren’t what the app wrote, only that |
| `plans.keep` | core | Do it as `plans.yes` does, once its times have been checked again: what still fits is done, and the rest is put in a new plan. Whoever asks says what the app may read, in the actor’s own scopes |
| `plans.week` | core | A plan whose times InFlite chose, as the app that asked for it may show it |
| `plans.clashes` | core | What a plan runs into, for `plans.hidden`. `apps`: what each of their apps may see, by its access. One that isn’t there sees nothing |
| `day.riding` | core | Whether they’re out on a ride now, and when at the latest that ends |
| `weather.ahead` | core | Renew the forecasts for where people have been looking lately, before they ask |
| `weather.notices` | core | Rain on its way and new warnings, for the places they chose |
| `core.stands` | core | Of these people, whose things live here now, part by part. Whoever isn’t in the answer is still there |
| `core.health` | core | How core is |
| `spaces.accounts` | core | Who’s in a space |
| `spaces.enter` | core | An invitation accepted |
| `core.export` | core | Everything core holds about an account |
| `asked.due` | core | Events others were asked to by email that have changed, a couple of minutes after the last change to each |
| `asked.told` | core | Those have been seen to |
| `drive.on` | core | They’ve signed in to a Google Drive: files added from now on go there. Refused if theirs are in another account’s |
| `drive.off` | core | They’ve disconnected it. What’s there stays there |
| `drive.next` | core | What’s to be done next with their Drive |
| `drive.part` | core | A piece of a file on its way there |
| `drive.did` | core | How it went. `ok: false`: it wasn’t taken, and what was sent isn’t wanted there |
| `drive.told` | core | What their Drive says of itself, and what has changed there |
| `drive.leave` | core | They’re leaving: what others have too is brought here from their Drive first |
| `core.remove` | core | Delete it all |
| `mail.given` | mail | Everyone who has or has had Mail, for the owner’s page |
| `mail.ingest` | mail | A message a mailbox connector fetched |
| `mail.out` | mail | One message waiting to leave through a connected mailbox, whole, with any Bcc still in its headers; not_found once it’s been taken back or sent. One that asks people to something goes as a copy for each: `x-copy` says whose this is, and `x-more` that there’s another |
| `mail.moved` | mail | Events people were asked to have changed: whoever was asked is told |
| `mail.sent` | mail | How sending it went |
| `mail.export` | mail | Everything mail holds about an account, as JSON that’s written as it’s read. A very large mailbox comes in parts: `next`, at its end, is null on the last |
| `mail.remove` | mail | Delete it all |
| `mail.notice` | mail | An email from InFlite itself, in words of its own |
| `mail.still` | mail | Of the notices that have waited to be told, which aren’t so any more: read, in the Bin or gone since |
| `mail.health` | mail | How mail is |
| `mail.stands` | mail | Whose mail is still only in the older InFlite |
| `mail.box` | mail | A connected mailbox, and how to send from it |
| `mail.cross` | mail | Bring someone’s mail across from the first InFlite, a step at a time |
| `mail.crossed` | mail | What bringing Day into line with it needs |
| `mail.marks` | mail | What a connected mailbox has still to be told |
| `mail.marked` | mail | What it’s been told |
| `mail.seen` | mail | What was read or put away in a connected mailbox |
| `mail.stopping` | mail | Where to ask a sender to stop; not_found once that’s settled |
| `mail.titles` | mail | What these conversations are about: only theirs, and only what’s still here |
| `mail.stopped` | mail | What came of asking |
| `live.tell` | live | Something changed: tell the streams, webhooks and devices |
| `drive.now` | live | What a file in their Google Drive is now. Nothing: it isn’t there, or can’t be seen |
| `drive.read` | live | A file in their Google Drive, or a piece of it |
| `drive.tend` | live | There’s something to do with their Drive |
| `live.sync` | live | Someone is looking: bring their connections up to date if they’re behind |
| `live.end` | live | Close streams whose sign-in has ended |
| `moves.run` | live | Move every area for someone who hasn’t come to do it, and quieten nothing |
| `trouble.note` | live | Something went wrong with InFlite itself |
| `check.note` | live | What the front door found when it looked at the site |
| `live.older` | live | What live still needs the older InFlite for |
| `older.keep` | live | What was still only in the older InFlite when the front door last asked, for the tools to read |
| `live.health` | live | How live is, and what it’s been told of the rest |
| `live.export` | live | Everything live holds about an account |
| `live.remove` | live | Delete it all, and sign out of connected services |
| `routes.sky` | core | The wind and the weather someone would meet on each of these ways, setting off then. Never where: only how far along |
| `routes.said` | routes | Ways to ride, for an assistant: how each is, in figures, and never where it goes. With `keep`, one of them as a route to keep |
| `chat.enter` | chat | Someone’s name and Chat key, as identity has them |
| `chat.pair` | chat | These two can chat: one invited the other |
| `chat.knows` | chat | Whether this person may see that one’s photo |
| `chat.known` | chat | Everyone whose photo this person may see |
| `chat.still` | chat | Of the notices that have waited to be told, which aren’t so any more: read, taken back, left, quiet or blocked since |
| `chat.ties` | chat | Friendships and blocks that core hasn’t heard of yet |
| `chat.ties.told` | chat | Core has heard of these |
| `chat.moving` | chat | How bringing someone’s chats across is going: counts, and nothing said |
| `chat.bring` | chat | Copy a little more of someone’s from the older Chat, or what’s new there |
| `chat.home` | chat | Everyone’s chats live here now, or back in the older InFlite. The owner only |
| `chat.stands` | chat | Whose chats live here now. Whoever isn’t in the answer is still there |
| `chat.export` | chat | Everything chat holds about an account, as it’s locked, as JSON that’s written as it’s read. A lot comes in parts: `next`, at its end, is null on the last |
| `chat.remove` | chat | Delete it all |
| `chat.health` | chat | How chat is |
| `keys.chat` | identity | Someone’s Chat key, and the name they go by there |
| `people.met` | core | These two are friends now |
| `keys.parted` | identity | `account` has blocked `other`, who can’t help them back in any more |
| `people.parted` | core | These two aren’t friends any more, or one has blocked the other |
| `people.apart` | core | Whether either of these two has blocked the other |
| `titles` | core | What these things are called now, and how these plans stand: only theirs, and only what’s still here |
| `photo.some` | core | Which of these people have a photo |
| `routes.health` | routes | How the route planner is |
| `status.owners` | status | The public halves of the owner’s passkeys, so that they can sign in to the status page when nothing else answers |
| `status.out` | status | The owner has signed out of InFlite, so they’re signed out of the status page too |

## The status page

At https://status.inflite.ai. How InFlite is, asked from outside it, and open to anyone but for what only its owner may do.

| Asked | What it does | Answer |
| --- | --- | --- |
| GET /now.json | How InFlite is now. Any site may read it | `{ at: string \| null, state: "fine" \| "some" \| "down" \| "works" \| "unknown", say: string, parts: ({ id: "open" \| "signin" \| "day" \| "chat" \| "mail" \| "live" \| "routes" \| "jobs" \| "x-weather" \| "x-prices" \| "x-google" \| "x-microsoft" \| "x-icloud" \| "x-strava" \| "x-garmin" \| "x-wahoo" \| "x-push", name: string, state: "fine" \| "slow" \| "down" \| "unknown", group: "own" \| "relies" })[], incident?: { id: string, title: string, words: string, since: string, parts: ("open" \| "signin" \| "day" \| "chat" \| "mail" \| "live" \| "routes" \| "jobs" \| "x-weather" \| "x-prices" \| "x-google" \| "x-microsoft" \| "x-icloud" \| "x-strava" \| "x-garmin" \| "x-wahoo" \| "x-push")[], url: string }, works?: { title: string, from: string, to: string, parts: ("open" \| "signin" \| "day" \| "chat" \| "mail" \| "live" \| "routes" \| "jobs" \| "x-weather" \| "x-prices" \| "x-google" \| "x-microsoft" \| "x-icloud" \| "x-strava" \| "x-garmin" \| "x-wahoo" \| "x-push")[] } }` |
| GET /feed.xml | What’s happened, as a feed | bytes |
| GET /key | The key a browser needs to be told by this page | `{ key: string }` |
| PUT /sub | Tell this browser when something breaks | `{ ok: true }` |
| DELETE /sub | Stop telling it | `{ ok: true }` |
| POST /owner/start | Begin the owner’s sign-in | `{ options: { [name]: anything } }` |
| POST /owner | Finish it, with their passkey | `{ ok: true }` |
| DELETE /owner | Sign out | `{ ok: true }` |
| POST /owner/incidents | Say that something’s wrong. Its owner only | `{ id: string }` |
| POST /owner/incidents/{id} | Write an update. `over` closes it. Its owner only | `{ ok: true }` |
| PUT /owner/incidents/{id}/real | Whether it was a real problem, and counts. Its owner only | `{ ok: true }` |
| POST /owner/works | Say when work’s to be done. Its owner only | `{ id: string }` |
| DELETE /owner/works/{id} | It won’t be after all. Its owner only | `{ ok: true }` |
| PUT /owner/first | This browser is the owner’s: tell it first, and of everything. Its owner only | `{ ok: true }` |
| DELETE /owner/first | It isn’t. Its owner only | `{ ok: true }` |
| POST /owner/test | Send the owner a test. Its owner only | `{ push: whole number, email: boolean }` |

## Shapes

- **Access**: `{ id: string, kind: "device" | "app" | "token" | "connection" | "key", name: string, detail?: string, scopes?: ("day:read" | "items:read" | "notes:read" | "items:write" | "people:read" | "mail:read" | "mail:send" | "plans:write" | "rides:read" | "rides:write" | "health:write" | "weather:read" | "money:read")[], created: string, used?: string, account?: string, here: boolean, passkey?: string, off?: boolean, site?: string, lately?: { say: string, n: whole number }[], reach?: Reach, asked?: ("day:read" | "items:read" | "notes:read" | "items:write" | "people:read" | "mail:read" | "mail:send" | "plans:write" | "rides:read" | "rides:write" | "health:write" | "weather:read" | "money:read")[], known?: boolean, first?: boolean, paused?: { at: string, why: "you" | "mail" | "much", from?: string, changed?: boolean }, barred?: "off" | "checked" }`
- **Action**: `{ kind: "undo" | "move" | "done" | "pay" | "reply" | "open" | "approve" | "dismiss" | "vote", label: string, href?: string, route?: string, params?: { [name]: string }, body?: anything }`
- **Because**: `{ title: string, text?: string, by: "you" | "member" | "rule" | "ask" | "connector" | "token", at: string, journal?: string, undo: boolean, other?: boolean }`
- **Brief**: `{ id: string, type: "person" | "event" | "task" | "place" | "document" | "message" | "activity" | "money" | "trip", title: string, kind?: string, detail?: string, end?: string, space: "me" | string, sealed?: boolean, shared?: boolean, source: string, updated: string }`
- **ChatAsk**: `{ id: string, who: ChatPerson, at: string, dir: "in" | "out" }`
- **ChatMe**: `{ account: string, name: string, handle?: string, key: string | null, kem?: string, receipts: boolean, about: boolean, typing: boolean, notices: { marks: boolean, asks: boolean, names: boolean } }`
- **ChatPerson**: `{ account: string, name: string, handle?: string, key: string | null, kem?: string, seen?: string, came: boolean, gen1?: string }`
- **ChatRow**: `{ id: string, kind: "pair" | "group", name?: string, picture?: string, runs?: string, list: whole number, people: { account: string, joined: string, read?: string, readOn?: string, got?: string }[], fade?: 1 | 7 | 30, ended: boolean, left?: string, was?: string, mine: { read: string, unread: whole number, again: boolean, pinned: boolean, quiet?: string | "always", only?: "named" | "none" }, last?: string }`
- **Connection**: `{ id: string, name: string, kind: "inflite" | "calendar" | "contacts" | "mail" | "rides" | "health" | "files" | "other", gives: string, reads: ("person" | "event" | "task" | "place" | "document" | "message" | "activity" | "money" | "trip")[], writes: ("person" | "event" | "task" | "place" | "document" | "message" | "activity" | "money" | "trip")[], signIn: "none" | "oauth" | "fields" | "key" | "link", fields?: ({ id: string, label: string, type: "text" | "email" | "password" | "url", hint?: string, optional?: boolean })[], state: "off" | "on" | "paused" | "signed-out" | "failing" | "soon", note?: string, account?: string, connected?: string, lastSync?: string, nextSync?: string, read: whole number, changed: whole number, many?: boolean, takes?: ("workout" | "route")[] }`
- **DayView**: `{ date: string, zone: string, weather: { place: string, hours: Hour[], say: string, temp?: "c" | "f", day?: { sky: "sun" | "moon" | "cloud" | "part" | "rain" | "snow" | "storm" | "fog", high: number, low: number, sunrise?: string, sunset?: string }, old?: string, ground?: number } | null, moments: Moment[] }`
- **Entry**: `{ id: string, at: string, by: "you" | "member" | "rule" | "ask" | "connector" | "token", who: string, why?: string, say: string, item?: string, space: "me" | string, plan?: string, undo: "can" | "done" | "cannot", reason?: string }`
- **Hour**: `{ time: string, at: string, temp: number, rain: boolean, mm: number, chance?: number, wind: number, gust?: number, dir?: number, feels?: number, uv?: number, cloud?: number, see?: number, sky: "sun" | "moon" | "cloud" | "part" | "rain" | "snow" | "storm" | "fog", label: string }`
- **Item**: `{ id: string, title: string, space: "me" | string, owner: string, source: string, ref?: string, sealed: boolean, readonly?: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], because?: Because, version: whole number, created: string, updated: string, deleted?: string, type: "person", data: { kind: "person" | "business", emails: string[], phones: string[], birthday?: string, address?: string, notes?: string, account?: string, same?: string[] } } | { id: string, title: string, space: "me" | string, owner: string, source: string, ref?: string, sealed: boolean, readonly?: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], because?: Because, version: whole number, created: string, updated: string, deleted?: string, type: "event", data: { zone?: string, location?: string, notes?: string, repeat?: Repeat, except?: string[], series?: string, people?: string[], leave?: string, poll?: Poll | { options: { id: string, starts: string, ends?: string, yes: whole number, mine?: boolean }[], settled?: string }, alerts?: whole number[], asked?: true } } | { id: string, title: string, space: "me" | string, owner: string, source: string, ref?: string, sealed: boolean, readonly?: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], because?: Because, version: whole number, created: string, updated: string, deleted?: string, type: "task", data: { due?: string, done?: string, notes?: string, list?: string, repeat?: Repeat, alert?: string, from?: string } } | { id: string, title: string, space: "me" | string, owner: string, source: string, ref?: string, sealed: boolean, readonly?: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], because?: Because, version: whole number, created: string, updated: string, deleted?: string, type: "place", data: { lat: number, lon: number, address?: string, saved: boolean, home?: boolean } } | { id: string, title: string, space: "me" | string, owner: string, source: string, ref?: string, sealed: boolean, readonly?: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], because?: Because, version: whole number, created: string, updated: string, deleted?: string, type: "document", data: { kind: "note" | "list" | "file" | "folder" | "route", body?: string, sealed?: string, checks?: { id: string, text: string, done: boolean }[], mime?: string, size?: whole number, file?: string, folder?: string, expires?: string, distance?: number, climb?: number, line?: string, heights?: number[], by?: "road" | "quiet" | "gravel" | "mtb", through?: { lat: number, lon: number, label?: string, at?: whole number }[], ground?: anything[][], busy?: anything[][], turns?: anything[][], stops?: ({ lat: number, lon: number, kind: "cafe" | "pub" | "shop" | "water" | "toilet" | "bike" | "station" | "other", label?: string, at: whole number })[], made?: "planned" | "file" | "ridden" | "older", outside?: string } } | { id: string, title: string, space: "me" | string, owner: string, source: string, ref?: string, sealed: boolean, readonly?: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], because?: Because, version: whole number, created: string, updated: string, deleted?: string, type: "message", data: { kind: "mail" | "chat" | "pigeon", from?: string, thread: string, preview?: string, unread?: boolean, lands?: string, miles?: number } } | { id: string, title: string, space: "me" | string, owner: string, source: string, ref?: string, sealed: boolean, readonly?: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], because?: Because, version: whole number, created: string, updated: string, deleted?: string, type: "activity", data: { sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", planned: boolean, minutes?: number, distance?: number, climb?: number, effort?: string, load?: number, power?: number, heart?: number, route?: string, notes?: string, indoor?: boolean, done?: boolean, outside?: string } } | { id: string, title: string, space: "me" | string, owner: string, source: string, ref?: string, sealed: boolean, readonly?: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], because?: Because, version: whole number, created: string, updated: string, deleted?: string, type: "money", data: { kind: "bill" | "subscription" | "payment" | "income" | "holding" | "account" | "watch" | "isa", amount: whole number, currency: string, due?: string, paid?: string, payee?: string, repeat?: Repeat, from?: string, account?: string, units?: number, symbol?: string, cost?: whole number, category?: string, split?: string[], owed?: { who: string, to: string, amount: whole number, on: string }[], shares?: { id: string, amount?: whole number, parts?: number }[], pays?: { bill: string, on: string }, sort?: { as: string, all?: true, at: string }, payday?: { is: "month" | "four" | "varies" | "no", next?: string, at: string }, trades?: { id: string, on: string, units?: number, price?: number, times?: number }[], quoted?: string, each?: number, since?: string, held?: "isa" | "sipp" | "gia", order?: whole number, alerts?: { id: string, pct?: number, above?: number, below?: number }[], interest?: { rate: number, above?: { limit: whole number, rate: number }, paid?: { on: string, every: "month" | "quarter" | "year" | "once", end?: boolean } } } } | { id: string, title: string, space: "me" | string, owner: string, source: string, ref?: string, sealed: boolean, readonly?: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], because?: Because, version: whole number, created: string, updated: string, deleted?: string, type: "trip", data: { place?: string, notes?: string, parts: ({ id: string, kind: "flight" | "train" | "ferry" | "coach" | "car" | "stay" | "activity" | "other", title: string, starts: string, ends?: string, from?: string, to?: string, reference?: string, ticket?: string, notes?: string })[], packing?: string } }`
- **ItemPatch**: `{ version: whole number, title?: string, space?: "me" | string, starts?: string | null, ends?: string | null, allDay?: string | null, allDayUntil?: string | null, links?: string[], data?: { [name]: anything } }`
- **LaterRow**: `{ id: string, chat: string, due: string, key: string, body: string, wrap: string, files: string[], stuck?: "keys" | "people" | "ended" | "back" | "missed", version: whole number }`
- **MailMessage**: `{ id: string, from: { name: string, address: string }, to: { name: string, address: string }[], cc: { name: string, address: string }[], at: string, html: string | null, text: string, images: "none" | "blocked" | "shown", files: ({ id: string, name: string, mime: string, size: whole number, what?: "program" | "unlike" | "macro" | "locked" | "page" })[], state: "received" | "sending" | "sent" | "failed" | "draft", unproved?: boolean, stranger?: boolean, wary?: { is: "borrowed" | "alike" | "pressing" | "unproved" | "file" | "namesake", who?: string, links?: { says: string, to: string }[] }, problem?: string, leaves?: string, subject?: string, bcc?: { name: string, address: string }[], replyTo?: string, reply?: string, quote?: "none" | "reply" | "forward", chase?: string, sign?: boolean, plan?: { item?: string, title: string, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, zone: string, place?: string, ask: boolean, times?: { starts: string, ends?: string }[] }, older?: string, came?: string, proved?: boolean, original?: boolean }`
- **MailRow**: `{ id: string, subject: string, from: string, address: string, preview: string, at: string, unread: boolean, count: whole number, labels: string[], later?: string, binned?: string, was?: "inbox" | "later" | "archive" | "sent" | "spam", flag?: boolean, news?: boolean, waits?: string, files: whole number, found: ({ kind: "bill" | "parcel" | "booking" | "time", say: string, item?: string, ref?: string })[], stranger?: boolean, wary?: boolean }`
- **MarkRow**: `{ msg: string, chat: string, by: string, id: string, form: 1 | 2, key?: string, body: string, wrap?: string, was?: { id: string, from: string, to?: string, group?: string, key?: string, type: string, sentAt: whole number, landed?: whole number }, at: string }`
- **Me**: `{ account: string, name: string, role: "owner" | "member" | "guest", email: string | null, zone: string, home: { label: string, lat: number, lon: number } | null, theme: "auto" | "light" | "dark", morning: string | null, pinned: string[], has: { password: boolean, passkeys: whole number, recovery: boolean, trusted: whole number, gen1: boolean, older?: "here" | "gone", renew?: boolean, oldKey?: boolean, earlier?: boolean }, epoch?: whole number, fresh: boolean, created: string, units: { temp: "c" | "f", speed: "kmh" | "mph" | "ms" | "kn", rain: "mm" | "in", distance: "km" | "mi", pressure: "hpa" | "inhg" | "mmhg" } | null, quiet: string | null, off: ("reminder" | "morning" | "weather" | "mail" | "chat" | "money" | "fitness" | "space" | "account")[], ride: "all" | "apps" | "none" | null, leaves?: string, removed?: true, day?: { off: ("weather" | "birthdays" | "trips" | "training" | "money" | "pigeons")[], order: ("weather" | "whole" | "birthdays" | "trips" | "training" | "money" | "pigeons")[] }, setup: { shut: boolean }, tips?: ("mail" | "money" | "astra")[], emailProved: boolean }`
- **Member**: `{ account: string, name: string, role: "owner" | "edit" | "view", joined: string }`
- **Missing**: `{ source: string, label: string, since?: string, message: string }`
- **Moment**: `{ id: string, item?: string, type: "person" | "event" | "task" | "place" | "document" | "message" | "activity" | "money" | "trip", slot: "timed" | "all-day" | "to-do", at?: string, until?: string, title: string, detail?: string, due?: string, comes?: string, source: string, from?: string, space: "me" | string, sealed?: boolean, because?: Because, leave?: string, where?: string, with?: { id: string, name: string }[], session?: { sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", indoor: boolean }, yours?: whole number, repeats?: boolean, actions: Action[], past: boolean }`
- **NewItem**: `{ type: "person", id?: string, title: string, space: "me" | string, sealed: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], data: { kind: "person" | "business", emails: string[], phones: string[], birthday?: string, address?: string, notes?: string, account?: string, same?: string[] } } | { type: "event", id?: string, title: string, space: "me" | string, sealed: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], data: { zone?: string, location?: string, notes?: string, repeat?: Repeat, except?: string[], series?: string, people?: string[], leave?: string, poll?: Poll, alerts?: whole number[], asked?: true } } | { type: "task", id?: string, title: string, space: "me" | string, sealed: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], data: { due?: string, done?: string, notes?: string, list?: string, repeat?: Repeat, alert?: string, from?: string } } | { type: "place", id?: string, title: string, space: "me" | string, sealed: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], data: { lat: number, lon: number, address?: string, saved: boolean, home?: boolean } } | { type: "document", id?: string, title: string, space: "me" | string, sealed: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], data: { kind: "note" | "list" | "file" | "folder" | "route", body?: string, sealed?: string, checks?: { id: string, text: string, done: boolean }[], mime?: string, size?: whole number, file?: string, folder?: string, expires?: string, distance?: number, climb?: number, line?: string, heights?: number[], by?: "road" | "quiet" | "gravel" | "mtb", through?: { lat: number, lon: number, label?: string, at?: whole number }[], ground?: anything[][], busy?: anything[][], turns?: anything[][], stops?: ({ lat: number, lon: number, kind: "cafe" | "pub" | "shop" | "water" | "toilet" | "bike" | "station" | "other", label?: string, at: whole number })[], made?: "planned" | "file" | "ridden" | "older", outside?: string } } | { type: "message", id?: string, title: string, space: "me" | string, sealed: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], data: { kind: "mail" | "chat" | "pigeon", from?: string, thread: string, preview?: string, unread?: boolean, lands?: string, miles?: number } } | { type: "activity", id?: string, title: string, space: "me" | string, sealed: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], data: { sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", planned: boolean, minutes?: number, distance?: number, climb?: number, effort?: string, load?: number, power?: number, heart?: number, route?: string, notes?: string, indoor?: boolean, done?: boolean, outside?: string } } | { type: "money", id?: string, title: string, space: "me" | string, sealed: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], data: { kind: "bill" | "subscription" | "payment" | "income" | "holding" | "account" | "watch" | "isa", amount: whole number, currency: string, due?: string, paid?: string, payee?: string, repeat?: Repeat, from?: string, account?: string, units?: number, symbol?: string, cost?: whole number, category?: string, split?: string[], owed?: { who: string, to: string, amount: whole number, on: string }[], shares?: { id: string, amount?: whole number, parts?: number }[], pays?: { bill: string, on: string }, sort?: { as: string, all?: true, at: string }, payday?: { is: "month" | "four" | "varies" | "no", next?: string, at: string }, trades?: { id: string, on: string, units?: number, price?: number, times?: number }[], quoted?: string, each?: number, since?: string, held?: "isa" | "sipp" | "gia", order?: whole number, alerts?: { id: string, pct?: number, above?: number, below?: number }[], interest?: { rate: number, above?: { limit: whole number, rate: number }, paid?: { on: string, every: "month" | "quarter" | "year" | "once", end?: boolean } } } } | { type: "trip", id?: string, title: string, space: "me" | string, sealed: boolean, starts?: string, ends?: string, allDay?: string, allDayUntil?: string, links: string[], data: { place?: string, notes?: string, parts: ({ id: string, kind: "flight" | "train" | "ferry" | "coach" | "car" | "stay" | "activity" | "other", title: string, starts: string, ends?: string, from?: string, to?: string, reference?: string, ticket?: string, notes?: string })[], packing?: string } }`
- **Plan**: `{ id: string, title: string, asked?: string, said?: string, steps: Step[], state: "proposed" | "done" | "part-done" | "undone" | "dismissed" | "expired", journal: string[], results: { step: string, ok: boolean, item?: string, message?: string }[], created: string, by: "ask" | "app" | "rule", from?: { id: string, name: string }, done?: string, run?: string, was: string[], checked?: true, mark?: string }`
- **Poll**: `{ options: { id: string, starts: string, ends?: string, yes: string[] }[], settled?: string }`
- **Reach**: `{ scopes: ("day:read" | "items:read" | "notes:read" | "items:write" | "people:read" | "mail:read" | "mail:send" | "plans:write" | "rides:read" | "rides:write" | "health:write" | "weather:read" | "money:read")[], spaces: "all" | string[], acts: "ask" | "chat" | "own", until: string | null, more?: { scopes: ("day:read" | "items:read" | "notes:read" | "items:write" | "people:read" | "mail:read" | "mail:send" | "plans:write" | "rides:read" | "rides:write" | "health:write" | "weather:read" | "money:read")[], spaces: string[], until: string }, busy?: boolean }`
- **Repeat**: `{ every: "day" | "week" | "month" | "year", interval: whole number, on?: whole number[], until?: string, count?: whole number, day?: whole number }`
- **Rule**: `{ id: string, label: string, detail: string, mode: "do" | "suggest" | "quiet", last?: string }`
- **Said**: `{ id: string, chat: string, by: string, at: string, form: 1 | 2 | 3, key?: string, n: whole number, body?: string, wrap?: string, edited?: string, back?: true, fade?: 1 | 7 | 30, readOn?: string, named?: string[], was?: { id: string, from: string, to?: string, group?: string, key?: string, type: string, sentAt: whole number, landed?: whole number }, note?: { is: "joined" | "left" | "out" | "key" | "named" | "fades", who?: string[], name?: string, days?: 1 | 7 | 30 | null, n?: whole number }, files: { id: string, size: whole number, once: boolean, opened: string[], gone: boolean }[] }`
- **Sealed**: `{ name: "chat" | "ask" | "sign" | "box" | "was" | "kem", iv: string, box: string, epoch: whole number }`
- **Space**: `{ id: "me" | string, name: string, kind: "private" | "household" | "group", role: "owner" | "edit" | "view", members: Member[], version: whole number, created: string }`
- **Step**: `{ id: string, do: "create" | "change" | "remove" | "draft" | "move-session" | "rsvp" | "settle" | "training", when?: string, say: string, said?: string, item?: NewItem, target?: string, patch?: ItemPatch, draft?: { to: string[], subject?: string, text: string, via: "mail" | "chat" }, training?: { what: "session", day: string, starts?: string, workout: string | { id: string, sport: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", kind: string, name: string, about: string, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string } | { repeat: whole number, steps: ({ kind: "warmup" | "work" | "steady" | "rest" | "cooldown" | "free", secs?: whole number, metres?: number, from: number, to?: number, cad?: anything[], name?: string, note?: string })[] })[] } } | { what: "went", completion: "completed" | "reduced" | "skipped", reason: "none" | "fatigue" | "traffic" | "time" | "equipment" | "other", effort: whole number } | { what: "number", name: "ftp" | "heart" | "max" | "rest" | "weight" | "height" | "run" | "swim", value: number, day: string } | { what: "settings", days?: whole number[], aim?: "balanced" | "endurance" | "threshold" | "topend", level?: "none" | "some" | "regular" | "lots" } | { what: "goal", kind: "ftp" | "kilo" | "distance" | "time" | "count" | "climb", sport?: "ride" | "run" | "swim" | "walk" | "row" | "strength" | "other", value: number, per?: "week" | "month" | "year", by?: string } | { what: "race", name: string, kind: "sportive" | "race" | "tt" | "run" | "tri" | "other", day: string, matters?: "main" | "some" | "fun", starts?: string, time?: whole number } | { what: "let-go", of: "goal" | "race" }, args?: { [name]: anything } }`
- **Wrap**: `{ id: string, kind: "passkey" | "device" | "recovery" | "password" | "trusted", for: string, alg: string, salt?: string, iv?: string, box: string, epoch: whole number, created: string, left?: true }`
