# InFlite 2

One product for your day: four places (Day, People, Library, Ask), one account with a passkey, one set of records, one typed API. It runs beside the first generation, on the same data, until that's switched off.

What it is and why: [the design](../docs/superpowers/specs/2026-12-21-inflite-2-design.md). Every call it answers: [docs/api.md](docs/api.md).

## Run it

Node 22.18 or later.

```sh
(cd .. && npm ci && npm ci --prefix email)   # for the first generation beside it, and two of Mail's tests that run its Mail
npm ci
npm run dev                 # http://localhost:4321, and a link to join with
npm run dev -- --gen1       # with the first generation beside it, and two people who have data there
```

`dev` starts the Workers as they're deployed, with the status page's too if you add `--status`, each with its own local database in `.state/dev`, and makes them again when code changes. `--fresh` starts empty, `--port` chooses a port, `--no-internet` keeps it from calling anything outside. The first generation needs its accounts repository beside this one (or `GF_ROOT`).

## What's where

| | |
| --- | --- |
| `packages/contract` | The API, in one table: every route, who may call it, what goes in and comes out. Everything else is made from it. |
| `packages/server` | What every service is made of: checks, errors, doing a write once, ids, sealing, the way to the first generation; and, for the few that need them, checking a passkey and sending a browser a notification. |
| `packages/ui` | The design system: every colour, size and control. `node tools/gallery.mjs` draws it. |
| `packages/client` | The browser's side: calls, answers kept on the device, changes made offline, the live stream. |
| `packages/crypto` | What only your devices can open. [How the keys work](packages/crypto/docs/keys.md). |
| `packages/hive` | What Ask runs on, on the device: its modules, its two workers, and what its engine is made from. |
| `packages/fit` | Training's sums: files read and written, load, zones, records and plans. The first generation's own, and it imports nothing. [How it's used](packages/fit/README.md). |
| `packages/purse` | Money's sums: when you're paid, what's left a day, what it went on and the year. Worked out on the device from what's there already, and core shares some of them. Nothing in it asks for anything or knows what day it is. |
| `packages/radar` | The rain map, moved from the first generation as it was, and the sums core shares with it (`src/point.ts`). |
| `app` | The app: a router, a shell, and one file for each screen. |
| `connectors` | One file for each service that can be connected. |
| `services/web` | The front door, and but for the status page the only one with an address: the API, the app, outside apps and assistants. |
| `services/identity` | Accounts, passkeys, keys and permissions. |
| `services/core` | The day, items, people, the library, spaces, rules and plans. |
| `services/mail` | Mail, for the owner and whoever they give it to. What takes a message apart and finds what's in it is in `services/mail/reader`. |
| `services/chat` | Chats: who’s in each, and what’s said, locked so that it can’t read a word. |
| `services/live` | Streams, connections, notifications and webhooks. |
| `services/routes` | The route planner: InFlite's own map of the roads, and the engine that finds ways along it ([docs/roads.md](docs/roads.md)). |
| `services/status` | The status page. It stands by itself: it has its own address, and an ordinary release [doesn’t send it](docs/status.md). |
| `services/doors` | The first generation's old addresses, once each is opened here. |
| `ios` | The iPhone app, which shows this one and adds what only an app can. [How it's made](ios/README.md). |

Calls go one way: `web` to the others, `live` to `core`, `mail`, `chat` and `identity`, and some of them to the first generation. `core` calls `live` for one thing: a file kept in someone’s own Google Drive, as only `live` holds a sign-in to anywhere. Nothing calls `web`. `tools/lint-walls.mjs` holds the code and the bindings to that.

## Write a screen

A screen is `app/src/screens/<name>.tsx`: a default export given `{ params, query, pane }` (see `app/src/router.ts` for the addresses). It's drawn only with `packages/ui`, and reads and changes everything through [`app/src/data.ts`](app/src/data.ts), which says how at the top. If a control is missing, add it to `packages/ui`: `tools/lint-design.mjs` refuses a colour, a size or a raw control anywhere else.

On a wide screen the open item is beside its list. A list with nothing open names what's worth seeing there with `useBeside(href)`, and may say what it named stays while it's still in the list. That screen is then drawn inside `OnlyShown`: it isn't an address, so it must not take the cursor, mark anything as read or listen for keys until someone uses it, when it becomes the open item.

How one screen gives way to the next is in [`app/src/motion.ts`](app/src/motion.ts), and a screen does nothing for it: on a phone what's opened grows out of the line that was pressed, wherever a link in `#main` leads to its address, and goes back into it. Nothing waits for a movement, and `go` and `closePane` have done all they do by the time anything moves. A new place, page of Settings or thing to add is a line in [`app/src/parts/palette-list.ts`](app/src/parts/palette-list.ts) as well, so that Ctrl+K offers it.

What moves inside a screen is in [`packages/ui/src/more/fluid.ts`](packages/ui/src/more/fluid.ts), and a screen does nothing for that either: a list closes up over what’s left it and makes room for what’s come, as long as its rows have keys. What’s thrown or caught with a finger goes by [`spring.ts`](packages/ui/src/more/spring.ts) beside it. The same file takes the light behind what’s chosen along to the next one, rolls a figure over and reshapes a chart. What a finger can take sideways is said in [`app/src/parts/aside.ts`](app/src/parts/aside.ts), and anything there has a button or a menu that does the same.

A part of the app that isn't in the first load is fetched with `load(() => import('./x.ts'))`, from `data.ts`, never with a bare `import()`: some browsers never ask twice for a file that didn't come, and this gives whoever's waiting a way on. In the first minute after a release some of the new files may answer 404: a screen's then opens the page again by itself, a few times at most, and `packages/ui/src/opening.ts`, which is written into the page, does the same for the first files. `data.ts` says when it's `load.quietly` or `load.later` instead, and `tools/lint-walls.mjs` holds the app to it. If leaving the page would lose something that's being done, say so with `useInHand(on)` (`app/src/parts/in-hand.ts`).

What several screens share, such as dates in words, an item as a row, the sheet that adds things, and what to show when there's nothing to show, is in [`app/src/parts`](app/src/parts/README.md). A control only one screen needs is two files of its own in `packages/ui/src/more`. To see a screen with something in it:

```sh
node tools/shots.mjs --port 4400 --out /tmp/shots --as maya / '/item/{dinner}'
```

It signs in to an invented household (`tests/e2e/scene.ts`), photographs each address at three widths in light and dark (`--twice` for double resolution), and says what's wrong: errors, sideways scrolling, accessibility, and controls too small to touch.

## Check it

```sh
npm run check               # everything below, in order
npm run types               # TypeScript
npm run lint                # the design system and the walls
npm run docs -- --check     # docs/ says what the contract does (without --check, writes it)
npm run cards               # makes the cards an assistant shows (services/web/cards) into services/web/src/cards-made.ts; a test says when it’s needed
npm test                    # each part by itself
npm run build               # the app; fails over 60 KB of script on a first visit
npm run test:e2e            # the Workers together, and a real browser
```

The end-to-end tests with both generations need one running: `GEN1_STATE=/tmp/gen1 node tools/gen1.mjs`, then `GEN1_STATE=/tmp/gen1 npm run test:e2e`. Without it they're skipped, and say so. `tests/e2e/spine.test.ts` is the whole product in ten steps, from an invitation to a deleted account; read it first. `tests/e2e/stack.ts` starts the Workers, and `tests/e2e/people.ts` gives a person a browser with a passkey.

GitHub does all of it on every change here, or to what's used of the first generation, in parts at once: `.github/workflows/gen2.yml`. It uses the accounts repository's branch of the same name if there is one, and the tests with both generations wait for one that has the bridge. `gen2-ios.yml` makes the iPhone app for the simulator when `ios` changes, runs its Swift tests, opens it and takes its picture.

## Put it live

There are two of everything: the live site at `inflite.ai`, and staging at `2-next.inflite.ai` (`--env next`; its addresses are taken away while nobody’s using it, and a release of it makes them again), which has its own data, keys and passkeys, and [a stand-in](docs/staging.md) for the first generation. Both are in one Cloudflare account. Nothing goes live without the owner’s word.

```sh
npm run ready -- next         # what's still missing, in words; it only reads (or: live)
npm run release -- next       # what a release would do
npm run release -- next --go  # does it
npm run ready -- live --count # how many accounts and devices there are, to compare before and after a release; keep it somewhere private
```

A release builds them all first, then gives the databases what’s new, then sends `routes`, `identity`, `core`, `mail`, `chat`, `live`, `web` and `doors`, checks that the site answers, and goes back by itself if it doesn’t. `--back 2.9.0`, or `--back FILE` with what a release wrote first, goes back later. Neither goes back past what `tools/floor.mjs` allows, once people’s things are kept in a way an older version would spoil. “Put InFlite 2 on staging or live” does the same from GitHub, after the checks.

- [Staging](docs/staging.md): making it, using it, starting again.
- [Going live](docs/going-live.md): every step in order, whose it is, and how to go back from it. The iPhone app too.
- [Assistants](docs/assistants.md): what one may do, whose it is, and how to shut it off.
- [The status page](docs/status.md): sending it, which nothing else does, and whose it is.
- [Moving across](docs/moving-across.md): what must be true before an old address may send people here.

The first time, queues, databases and secrets come before the first release: a Worker can’t first be sent without the secrets it needs. A migration only ever adds, which a test holds it to, so that the version that’s running keeps working. To let the first person in, someone with a first-generation account signs in with it; without one, `node tools/invite.mjs --env next`.

| Secret | Where | What it is |
| --- | --- | --- |
| `GEN2_KEY` | web, identity, core, live | Shared with the accounts repository’s Worker, which answers only to it. 32 characters or more. |
| `KEEP_KEY` | identity, mail, live | Locks sign-ins at rest. 32 characters or more, different in each. **Never change one**: what it locked can’t be opened again. |
| `OWNER_GEN1` | identity | The owner’s first-generation account id. [Going live](docs/going-live.md) says how to find it. |
| `HUB_KEY` | web | Optional. With it the first generation’s apps believe where a request came from, but only while their own Workers hold the same one. Today they hold none. |
| `GOOGLE_ID`, `GOOGLE_SECRET` | live | Keeping files in someone’s own Google Drive. With `GOOGLE_WIDE` set to anything as well, Google Calendar, Contacts and Gmail, whose permissions Google has to review first. The same pair for `MICROSOFT_`, `STRAVA_` and `WAHOO_`. A service can be connected once its two are set; the address to give it is `https://inflite.ai/v2/connections/<id>/back`. |
| `WAHOO_WORD` | live | What Wahoo says to be believed when it tells InFlite, at `/v2/in/wahoo`, that someone has a new ride. Without it, rides are looked for every half hour. |
| `APNS_KEY_ID`, `APNS_KEY` | live | Notifications in the iPhone app. |

Staging needs `KEEP_KEY`, in the same three, and a `GEN2_KEY` of its own, shared with what stands in for the first generation there (below), not with the real one. The iPhone app’s name, `APPLE_APP`, isn’t a secret: it’s in web’s and live’s `wrangler.jsonc`.

## Practise moving across

Staging has no first generation, so there's a stand-in for one: `tools/older`, a Worker of staging's own with invented people in it, Maya, Tom and Ada. Someone who joins staging with one of those names is them. Each area is a file there, found by itself, and the services' tests use the same ones. [`index.mjs`](tools/older/index.mjs) says how one is written.

```sh
node tools/practice.mjs send --env next          # how it's put there: before staging itself is released (--go does it)
node tools/practice.mjs diary --env next         # fills its diary, and says what's in it
node tools/practice.mjs diary late --env next    # someone changes a few things there afterwards
node tools/practice.mjs diary stop --env next    # it stops answering halfway
node tools/practice.mjs diary back --env next    # it answers again, and what's there now is beside what there was
```

## Habits

- Words people see are plain British English: what happened and what to do, with no jargon.
- Nothing private goes in this repository, a log or an error: no keys, addresses, names or message text. The people in tests are Maya, Tom and Ada, at `.example` addresses.
- TypeScript runs as it is, so nothing that needs compiling: no enums, and imports keep their `.ts`.
- Only `src/index.ts` may import `cloudflare:workers`, so that everything else can be tested without a Worker.
- What a device keeps for someone has a numbered shape (`packages/client/src/db.ts`). To change it, add a step there that carries what hasn't been sent; what's only a copy can be fetched again.
- A route is added to the contract first. The front door, the client, the documentation and Ask's tools follow from it.
