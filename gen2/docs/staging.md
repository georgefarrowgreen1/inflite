# Staging

A whole second InFlite 2 at `2-next.inflite.ai`, to try a release on before anyone meets it. It has its own Workers, databases, files, keys and passkeys, all named `inflite2-next-…`, and shares no data with the live site. It’s in the same Cloudflare account, though, so whoever or whatever can release to staging could change the live site and the first generation too. From GitHub, it asks for the owner first, as the live one does ([going live](going-live.md), “Releasing from GitHub”). The first generation isn’t in it either: a stand-in with invented people, `inflite2-next-gen1`, takes its place there and nowhere else, so nobody’s real data is ever there. `npm run dev -- --gen1` tries it with the real thing’s code, on your own computer.

## Make it, once

From `gen2`, signed in to Cloudflare (`npx wrangler login`). The order matters: a Worker can’t first be sent while a secret it needs is missing.

1. Packages, and the accounts repository beside this one, from which Chat’s client is built in:

   ```sh
   (cd .. && npm ci) && npm ci
   ```

2. Two queues and five databases:

   ```sh
   npx wrangler queues create inflite2-next-jobs
   npx wrangler queues create inflite2-next-jobs-dead
   for d in identity core mail chat live; do npx wrangler d1 create inflite2-next-$d; done
   ```

   They’re found by name, so nothing it offers to add to a file is needed. The file stores and the key store make themselves. Where staging was made before 2.2, only `chat` is new: make that one before 2.2 is sent.

   The status page has a database and secrets of its own, and is sent by itself. From 2.2.1 the front door is joined to it, so send it before step 5: [the status page](status.md).

3. Three secrets, each different. This makes them and stores them, with an empty Worker to keep each in, and shows none.

   ```sh
   for s in identity mail live; do (cd services/$s && openssl rand -base64 48 | npx wrangler secret put KEEP_KEY --env next); done
   ```

   Never change one: what it locked can’t be opened again.

4. Send the stand-in for the first generation. The Workers are joined to it, so none of them can be sent until it’s there. The first line also says how to make its database, and `GEN2_KEY`, the key it shares with four of them, which they can’t be sent without either:

   ```sh
   node tools/practice.mjs send --env next        # says what it would do
   node tools/practice.mjs send --env next --go   # does it
   ```

5. See what’s missing, then release:

   ```sh
   npm run ready -- next
   npm run release -- next          # says what it would do
   npm run release -- next --go     # does it
   ```

6. Let the first person in: `node tools/invite.mjs --env next` prints a command and a link.

7. For mail, follow “Mail for InFlite addresses” in [going live](going-live.md), with `me-next.inflite.ai` and `inflite2-next-mail`.

## Use it

Release each change here first. Staging is strict: an answer the contract doesn’t describe is an error there, and only written down on the live site. Then, on a computer and a phone:

- Join from an invitation with a passkey, write the recovery key down, and sign in on a second device.
- Lock yourself out, and come back with the recovery key, then by asking someone you trust.
- Seal a note, and open it on the other device. Change something with no connection, and see it arrive.
- Connect a calendar. Share a space with a second person. Ask for something that makes a plan, and undo it.
- Invite someone as a friend, and chat with them as soon as they’ve joined. See each other’s photos. Block them, see the photo go, and lift it.
- Look someone up by the name they go by in Chat, and open a link that asks to chat. Then read what `inflite2-next-chat` and `inflite2-next-web` wrote in their logs, and see that neither the name, the link’s code nor an address is there.
- Turn notifications on, and get one. Send a message to an InFlite address, and from one.
- At [the status page](status.md): ask to be told, plan some work over a release, then see an outage open, be told once and close. To make one, delete the address `2-next.inflite.ai` from `inflite2-next-web` in Cloudflare for ten minutes, then release again.
- Undo the release (below), see that it all still works, and release again.

The iPhone app for staging is InFlite Next. It can be on a phone beside the live one.

## Practising Astra

Staging has no first generation, so this is against the stand-in and its invented people. Astra waits for Fitness, so move Maya’s Fitness first. `MOVES` in `services/live/wrangler.jsonc`, under `next`, has to name `astra:all` or `astra:ask`.

```sh
node tools/practice.mjs astra --env next          # a garage, a road and four times for Maya; nothing to speak of for Tom; a garage nobody can read for Ada
node tools/practice.mjs astra page --env next     # prints what a device keeps for itself: paste it in a page, as Maya, before moving
```

1. As Maya, move Astra at `/settings/moved`. It says 1, 1 and 4 on both sides.
2. Open Astra: the career, the bike and the paused ride that were pasted are there, and nothing of anyone else’s.
3. `node tools/practice.mjs astra late --env next`: her Mac makes the bike lighter and a time faster. The bike comes within ten minutes of opening Astra, the time within a day.
4. Go back, see the older pages, and move again: nothing is there twice.
5. As Ada, see it say that her garage couldn’t be read, and bring the rest without it.
6. Have it stop halfway: `node tools/practice.mjs astra stop --as 503 --after 9 --env next`, move, see it wait, then `astra back`. Besides the usual ways there’s `someone` (answers as somebody else), `torn` (a time with its end missing), `crowded` (fifty faster on every board) and `roadless` (nowhere to keep a road).

## Go back

Every release first notes what was running, in `.state/releases`, and goes back by itself if the site doesn’t answer afterwards. Once someone’s things have moved on staging it won’t go back past 2.1.1: have them go back first, in Settings, or add `--anyway`, which says what goes wrong. Go back with the newest copy of the code: one older than the site refuses. By hand:

```sh
node tools/release.mjs next --back .state/releases/next-….json
```

## Start again

Staging can be emptied whenever you like. In the Cloudflare dashboard, delete what’s named `inflite2-next-…`, **and only that**: the Workers, `web` first, then the stand-in, then the databases, file stores, queues and key store. Then make it again from step 2. Passkeys made there stop working, and can be deleted from your devices.
