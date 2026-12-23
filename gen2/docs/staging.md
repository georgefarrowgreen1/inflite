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
   for d in identity core mail chat live doors; do npx wrangler d1 create inflite2-next-$d; done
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

## Practise giving it the older addresses

Staging has names that stand in for the older InFlite’s: `1.2-next.inflite.ai` for `inflite.ai`, and `1-weather`, `1-mail`, `1-chat` and `1-fitness`, each before `.2-next.inflite.ai`, for the apps’ own. The stand-in answers at them, with pages that update themselves as the first InFlite’s do, until one is given to InFlite 2. The certificate for each can take ten minutes the first time it’s sent.

```sh
node tools/practice.mjs home --env next    # the whole of it, as a list to tick
node tools/practice.mjs pages --env next   # a way in to those pages, good for a day
node tools/older/accounts.mjs next         # who’s in the stand-in, and how to tell InFlite, good for a day
node tools/switch.mjs next home --go       # gives inflite.ai’s stand-in to staging
node tools/switch.mjs next home --back     # and back
node tools/switch.mjs next --look          # what’s given now
node tools/practice.mjs home done --env next
```

The way in is a link. Open it in each browser and choose who to be: Maya, Tom or Ada, who are all invented. **Fill this browser** puts in it what people’s have, unsent notes and files among it, kept by the first InFlite’s own code. Then switch, and see where each thing goes. Use a browser that isn’t signed in to the real InFlite, or sign out there first: its sign-in is sent to every name under `inflite.ai`, and with two InFlite takes neither. The page says so if that’s what has happened.

The last command notes that it was practised, once it has gone there, back and there again. The live address isn’t given without that, or a fortnight after it.

If staging’s passkeys don’t work at `1.2-next.inflite.ai`, look at `RP_ID` in `services/identity/wrangler.jsonc`: that name has to be under it.

## Practise bringing people across

The stand-in has people of its own to bring, each a different kind: one with a password, one with a passkey for the older address alone, one made from here, one who’s being deleted, and one who joins once you’ve looked.

```sh
node tools/practice.mjs accounts --env next        # puts them there
node tools/older/accounts.mjs next                 # finds them, and prints the command that tells InFlite
node tools/practice.mjs accounts late --env next   # what happens there afterwards, a step at a time
node tools/older/accounts.mjs list                 # what to try with each, as a list to tick
```

`accounts.mjs` reads ids and nothing else, and changes nothing itself. Whoever has joined staging with one of their names is left as they are.

## Go back

Every release first notes what was running, in `.state/releases`, and goes back by itself if the site doesn’t answer afterwards. Once someone’s things have moved on staging it won’t go back past 2.1.1: have them go back first, in Settings, or add `--anyway`, which says what goes wrong. Go back with the newest copy of the code: one older than the site refuses. By hand:

```sh
node tools/release.mjs next --back .state/releases/next-….json
```

## Start again

Staging can be emptied whenever you like. In the Cloudflare dashboard, delete what’s named `inflite2-next-…`, **and only that**, once any address is given back (`node tools/switch.mjs next home --back --all`): the Workers, `web` first, then the stand-in, then the databases, file stores, queues and key store. Then make it again from step 2. Passkeys made there stop working, and can be deleted from your devices.
