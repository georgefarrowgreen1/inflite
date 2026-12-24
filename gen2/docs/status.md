# The status page

It says whether InFlite is working, at an address of its own: `status.inflite.ai`, or `status.2-next.inflite.ai` for staging. It rests on nothing else of InFlite’s, so it answers when the rest doesn’t. It’s one Worker, `services/status`, with its own database, its own keys and its own clock.

**No ordinary release sends it.** What says something’s broken mustn’t change at the moment it breaks, so it’s sent by itself, with `--only status`. It can go out while InFlite is down.

It shows ninety days, so the sooner it’s live, the more it has to show. Two weeks is the least before anything leans on it.

**Before 2.2.1 it knows less.** It can tell whether InFlite opens, whether anyone can sign in, and whether what InFlite relies on answers. The other six parts can’t say how they are until 2.2.1, so it says “We can’t tell about six things just now”, and their ninety days start then.

## Before 2.2 goes out

From 2.2.1, the front door is joined to it, to hand it the public halves of the owner’s passkeys. Cloudflare won’t take a Worker that’s joined to one that isn’t there. **So the status page has to be sent first**, to staging and then live. `npm run ready` says so, and a release stops until it’s there.

## Make it, once

**Owner**, from `gen2`, signed in to Cloudflare. For staging, use `inflite2-next-status` and `--env next` instead.

1. Its database:

   ```sh
   npx wrangler d1 create inflite2-status
   ```

2. Two secrets, in `services/status`. The first command makes a key and shows it to nobody. The second asks for the address that’s told when something breaks: one that isn’t at InFlite, since that may be what’s broken.

   ```sh
   openssl rand -base64 48 | npx wrangler secret put KEEP_KEY --env=""
   npx wrangler secret put OWNER_EMAIL --env=""
   ```

   **Never change `KEEP_KEY`.** It locks the addresses browsers are told at and the key they’re told with. Changed, everyone who asked to be told would hear nothing more.

3. See what’s missing, then send it:

   ```sh
   npm run ready -- live --only status
   npm run release -- live --only status          # says what it would do
   npm run release -- live --only status --go     # does it
   ```

   The first time can take twenty minutes: Cloudflare makes the address and its certificate, then starts the clock. After that it’s about six, since it waits until the new one has looked at InFlite.

4. Send 2.2.1 when it’s ready. Then open **How InFlite is running** in Settings once, as the owner. That tells the page whose it is. It’s told again each night, and whenever the owner’s passkeys change.

5. On the phone that should be told, open the page and choose **Sign in with your passkey**, at its foot. Choose **Tell me first**, then **Send me a test**. If the email isn’t there in five minutes, look in spam. On an iPhone, add the page to the Home Screen first.

`npm run ready -- live --only status` says which of these is still to do.

*To go back:* delete the Worker `inflite2-status` in Cloudflare. Once 2.2.1 is out that also needs its line taken out of `services/web/wrangler.jsonc`, and a release.

## Send a new one

Staging first. A release looks for anything missing, notes what was running in `.state/releases`, builds it, gives its database what’s new, sends it, then checks that:

- the page says all it has to with no script, and can read what it keeps,
- its stylesheet, script and service worker are there,
- anyone can read `/now.json`, which the app does,
- browsers can still ask to be told,
- nothing meant for the front door is answered at its address,
- it has looked at InFlite since it was sent.

If any of these isn’t so within about eight minutes, the one before is put back. Later, by hand, with the file the release named:

```sh
node tools/release.mjs live --back .state/releases/live-…-status.json
```

A file from here goes back to the status page alone, and one from an ordinary release never touches it. From GitHub it’s “Put InFlite 2 on staging or live”: choose “release the status page”, or “go back” with that run’s number.

## At `status.inflite.ai`

That was the older InFlite’s status page until it was given to this one, on 24 December 2026 ([going live](going-live.md), section 10, row 3). Three things did it, in this order:

1. The one that was out had both addresses in its `ORIGINS`, as it has from 2.5. The switch asks it, and refuses until it has: at an address it doesn’t know, nobody could ask to be told and the owner couldn’t sign in.
2. `node tools/switch.mjs live status --go`. Pages asked for there were sent on to `status2.inflite.ai` until the next step.
3. In `services/status/wrangler.jsonc`, `OWN` is `https://status.inflite.ai`. `STATUS_ORIGIN` in `services/web/wrangler.jsonc` is the same, and so is `LIVE` in `app/src/parts/known.ts`. The status page went out by itself, then an ordinary release. It can’t be before step 2: it would send everyone to the older page, and the release would fail.

Then `status2.inflite.ai`, which it had first, was taken away the same day, once 3.0.2 was out. So `status.inflite.ai` is the only address it has. It’s a route over the older InFlite’s, which `tools/switch.mjs` laid and no release touches.

The older page’s checks of the older apps, and of `georgefarrowgreen.com`, go on, and tell the owner. There’s no page that shows them.

*To go back:* give it an address of its own again first, or it has none: `status2.inflite.ai` in its `routes` and `ORIGINS`, and step 3 the other way round. Then `node tools/switch.mjs live status --back`.

## When work might stop something

Say so first, and nobody’s told that something broke. Sign in at the page and choose **Plan some work**: what it is, when, how long and which parts. What’s covered isn’t counted in the ninety days. A release never plans any by itself. When it gives a database something new and nothing’s planned, it says so.

## Who watches it

If Cloudflare itself is down, the page goes with it. “Is InFlite 2 answering?” on GitHub looks at both twice an hour, each by itself, and fails if the page doesn’t answer or hasn’t looked at InFlite for twenty minutes. GitHub then sends an email ([going live](going-live.md), section 7). By hand:

```sh
node tools/release.mjs live --only status --check
```

Until the page is first sent, that says there isn’t one yet and lets it pass. Once 2.2.1 is out, no page is a fault.

## If it isn’t right

| It says | Look at |
| --- | --- |
| “These checks stopped at …”, or `--check` says it hasn’t looked | Its clock: in Cloudflare, `inflite2-status`, Settings, Triggers. Then its logs |
| “The last ninety days can’t be shown just now” | Its database, which it can’t read. What it says of InFlite is still right, as it looks for itself |
| Everything “Couldn’t tell” | Every look failed at once, so it blames its own way out and tells nobody. If it goes on, its logs |
| “Couldn’t tell” while InFlite is fine | Something in front of InFlite is asking whether it’s a robot. Add a rule in Cloudflare that lets its checks through |
| “InFlite hasn’t told this page who you are yet” | Open How InFlite is running in Settings, as the owner |
| An outage that wasn’t one | On the incident, **It wasn’t a real problem**. Its minutes come out of the ninety days, and can be put back |

## Try it here

`npm run dev -- --status` starts it beside InFlite, two ports up, and looks every minute as it does live. In tests, `stack({ status: true })` has it at `s.status`, and `s.away(true)` stops InFlite answering it.
