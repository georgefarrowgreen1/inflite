# InFlite 2

One product for your day: four places (Day, People, Library, Ask), one account with a passkey, one set of records, one typed API. It runs beside the first generation, on the same data, until that's switched off.

What it is and why: [the design](../docs/superpowers/specs/2026-12-21-inflite-2-design.md). Every call it answers: [docs/api.md](docs/api.md).

## Run it

Node 22.18 or later.

```sh
npm ci
npm run dev                 # http://localhost:4321, and a link to join with
npm run dev -- --gen1       # with the first generation beside it, and two people who have data there
```

`dev` starts all six Workers as they're deployed, each with its own local database in `.state/dev`, and makes them again when code changes. `--fresh` starts empty, `--port` chooses a port, `--no-internet` keeps it from calling anything outside. The first generation needs its accounts repository beside this one (or `GF_ROOT`).

## What's where

| | |
| --- | --- |
| `packages/contract` | The API, in one table: every route, who may call it, what goes in and comes out. Everything else is made from it. |
| `packages/server` | What every service is made of: checks, errors, doing a write once, ids, sealing, the way to the first generation. |
| `packages/ui` | The design system: every colour, size and control. `node tools/gallery.mjs` draws it. |
| `packages/client` | The browser's side: calls, answers kept on the device, changes made offline, the live stream. |
| `packages/crypto` | What only your devices can open. [How the keys work](packages/crypto/docs/keys.md). |
| `app` | The app: a router, a shell, and one file for each screen. |
| `connectors` | One file for each service that can be connected. |
| `services/web` | The front door, and the only one with an address: the API, the app, outside apps and assistants. |
| `services/identity` | Accounts, passkeys, keys and permissions. |
| `services/core` | The day, items, people, the library, spaces, rules and plans. |
| `services/mail` | Mail for InFlite addresses. |
| `services/live` | Streams, connections, notifications and webhooks. |
| `services/routes` | The route planner's front. |

Calls go one way: `web` to the others, `live` to `core`, `mail` and `identity`, and some of them to the first generation. Nothing calls `web`. `tools/lint-walls.mjs` holds the code and the bindings to that.

## Write a screen

A screen is `app/src/screens/<name>.tsx`: a default export given `{ params, query, pane }` (see `app/src/router.ts` for the addresses). It's drawn only with `packages/ui`, and reads and changes everything through [`app/src/data.ts`](app/src/data.ts), which says how at the top. If a control is missing, add it to `packages/ui`: `tools/lint-design.mjs` refuses a colour, a size or a raw control anywhere else.

On a wide screen the open item is beside its list. A list with nothing open names what's worth seeing there with `useBeside(href)`, and may say what it named stays while it's still in the list. That screen is then drawn inside `OnlyShown`: it isn't an address, so it must not take the cursor, mark anything as read or listen for keys until someone uses it, when it becomes the open item.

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
npm test                    # each part by itself
npm run build               # the app; fails over 60 KB of script on a first visit
npm run test:e2e            # all six Workers and a real browser
```

The end-to-end tests with both generations need one running: `GEN1_STATE=/tmp/gen1 node tools/gen1.mjs`, then `GEN1_STATE=/tmp/gen1 npm run test:e2e`. Without it they're skipped, and say so. `tests/e2e/spine.test.ts` is the whole product in ten steps, from an invitation to a deleted account; read it first. `tests/e2e/stack.ts` starts the Workers, and `tests/e2e/people.ts` gives a person a browser with a passkey.

## Put it live

There are two of everything: the live site at `2.inflite.ai`, and staging at `2-next.inflite.ai` (`--env next`), which shares nothing with it and has no first generation.

1. Once, make the queues: `npx wrangler queues create inflite2-jobs` and `inflite2-jobs-dead` (staging: `inflite2-next-jobs` and `inflite2-next-jobs-dead`). The databases, buckets and key store are made by the first deploy, which writes their ids into `wrangler.jsonc`: commit those.
2. Deploy each service from its own folder with `npx wrangler deploy` (staging adds `--env next`), in this order, as each is bound to the ones before it: `routes`, `identity`, `core`, `mail`, `live`, `web`. `web` builds the app first.
3. After a deploy that brings a new file in `migrations`, in `identity`, `core`, `mail` and `live`: `npx wrangler d1 migrations apply DB --remote`. A migration only ever adds, so the version that's running keeps working while it's applied. For the first deploy, do this before `web`.
4. Set each secret with `npx wrangler secret put NAME`. A deploy says which are missing.
5. To let the first person in: someone with a first-generation account signs in with it. Without one (staging), `node tools/invite.mjs --env next`.
   A passkey made at the first generation's address shows it's them here only once `https://2.inflite.ai` is in the accounts repository's `HUB_ORIGINS`. Until then, someone who last signed in there more than ten minutes ago is asked to sign in there again first.
6. Send mail for `me.inflite.ai` to the `inflite2-mail` Worker with a catch-all rule in Email Routing.

| Secret | Where | What it is |
| --- | --- | --- |
| `GEN2_KEY` | web, identity, core, live | Shared with the accounts repository's Worker, which answers only to it. 32 characters or more. |
| `KEEP_KEY` | identity, mail, live | Locks sign-ins at rest. 32 characters or more, different in each. **Never change one**: what it locked can't be opened again. |
| `OWNER_GEN1` | identity | The owner's first-generation account id. |
| `HUB_KEY` | web | The first generation's own, so that its apps believe where a request came from. |
| `GOOGLE_ID`, `GOOGLE_SECRET` | live | Google Calendar, Contacts, Gmail and Drive. The same pair for `MICROSOFT_`, `STRAVA_` and `WAHOO_`. A service can be connected once its two are set; the address to give it is `https://2.inflite.ai/v2/connections/<id>/back`. |

To go back, `npx wrangler rollback` in that service's folder.

## Habits

- Words people see are plain British English: what happened and what to do, with no jargon.
- Nothing private goes in this repository, a log or an error: no keys, addresses, names or message text. The people in tests are Maya, Tom and Ada, at `.example` addresses.
- TypeScript runs as it is, so nothing that needs compiling: no enums, and imports keep their `.ts`.
- Only `src/index.ts` may import `cloudflare:workers`, so that everything else can be tested without a Worker.
- What a device keeps for someone has a numbered shape (`packages/client/src/db.ts`). To change it, add a step there that carries what hasn't been sent; what's only a copy can be fetched again.
- A route is added to the contract first. The front door, the client, the documentation and Ask's tools follow from it.
