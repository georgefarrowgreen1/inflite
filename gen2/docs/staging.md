# Staging

A whole second InFlite 2 at `2-next.inflite.ai`, to try a release on before anyone meets it. It has its own Workers, databases, files, keys and passkeys, all named `inflite2-next-…`, and shares no data with the live site. It’s in the same Cloudflare account, though, so whoever or whatever can release to staging could change the live site and the first generation too. From GitHub, it asks for the owner first, as the live one does ([going live](going-live.md), “Releasing from GitHub”). The first generation isn’t in it either: a stand-in with invented people, `inflite2-next-gen1`, takes its place there and nowhere else, so nobody’s real data is ever there. `npm run dev -- --gen1` tries it with the real thing’s code, on your own computer; add `--diary --files --moves=diary:ask,files:ask` to move a whole diary and its files from it.

## Make it, once

From `gen2`, signed in to Cloudflare (`npx wrangler login`). The order matters: a Worker can’t first be sent while a secret it needs is missing.

1. Packages, and the accounts repository beside this one, from which Chat’s client is built in:

   ```sh
   (cd .. && npm ci) && npm ci
   ```

2. Two queues and six databases (one more, for practising with, is step 8):

   ```sh
   npx wrangler queues create inflite2-next-jobs
   npx wrangler queues create inflite2-next-jobs-dead
   for d in identity core mail chat live doors; do npx wrangler d1 create inflite2-next-$d; done
   ```

   They’re found by name, so nothing it offers to add to a file is needed. The file stores and the key store make themselves. Where staging was made earlier, only these are new: `chat`, made before 2.2 is sent, and `doors`, made before 2.5 is (`npx wrangler d1 create inflite2-next-doors`).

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

   From 2.4 it sends the practice router too, which the route planner is joined to.

5. See what’s missing, then release:

   ```sh
   npm run ready -- next
   npm run release -- next          # says what it would do
   npm run release -- next --go     # does it
   ```

6. Let the first person in: `node tools/invite.mjs --env next` prints a command and a link.

7. For mail, add the subdomain `home-next.inflite.ai` in Email Routing’s settings and in Email Sending. A subdomain can’t have one rule for every address, so each address there needs a rule of its own, sent to the Worker `inflite2-next-mail`. “Practise moving mail”, below, says when to make them.

8. From 2.3, an older mailbox to practise moving mail from, which Mail can’t be sent without:

   ```sh
   npx wrangler d1 create inflite2-next-old-mail
   npx wrangler r2 bucket create inflite2-next-old-mail
   node tools/older/seed-mail.mjs --env next        # says what it would do
   node tools/older/seed-mail.mjs --env next --go   # fills it: about sixty messages, everyone in them made up
   ```

   Where staging was made before 2.3, make these two before 2.3 is sent there.

## Use it

Release each change here first. Staging is strict: an answer the contract doesn’t describe is an error there, and only written down on the live site. Then, on a computer and a phone:

- Join from an invitation with a passkey, write the recovery key down, and sign in on a second device.
- Lock yourself out, and come back with the recovery key, then by asking someone you trust.
- Seal a note, and open it on the other device. Change something with no connection, and see it arrive.
- Connect a calendar. Share a space with a second person. Ask for something that makes a plan, and undo it.
- Invite someone as a friend, and chat with them as soon as they’ve joined. See each other’s photos. Block them, see the photo go, and lift it.
- Look someone up by the name they go by in Chat, and open a link that asks to chat. Then read what `inflite2-next-chat` and `inflite2-next-web` wrote in their logs, and see that neither the name, the link’s code nor an address is there.
- Turn notifications on, and get one. Have an email code sent to you, and see that it’s from `noreply@home-next.inflite.ai`. Connect a mailbox, and write from it.
- At [the status page](status.md): ask to be told, plan some work over a release, then see an outage open, be told once and close. To make one, delete the address `2-next.inflite.ai` from `inflite2-next-web` in Cloudflare for ten minutes, then release again.
- Undo the release (below), see that it all still works, and release again.

The iPhone app for staging is InFlite Next. It can be on a phone beside the live one.

## Practise moving across

Before anything of anyone’s moves on the live site, it’s moved here first, by hand, against the stand-in. `tests/e2e/practice.test.ts` does the same with every change, so what’s left to look for is how it reads, how long it takes, and what a phone does.

`MOVES` in `services/live/wrangler.jsonc`, under `next`, says what may move on staging. It has to name an area before that one can be practised. From 3.0.0 it says what the live site’s does, `diary:must,files:must,photo:must,weather:must,fitness:must,money:must,mail:must,chat:must`: everything begins as somebody comes in, goes to the end by itself, and can’t be sent back. So fill what they have before they first come in, and take “press”, “go back” and “move again” below as being from before: they’re for staging with `ask` in place of `must`. Send the stand-in again whenever `tools/older` has changed, before the release:

```sh
node tools/practice.mjs send --env next --go
npm run release -- next --go
```

Whoever accepts an invitation as a member (nothing of a guest’s moves) with the name Maya, Tom or Ada has that one’s things there. Maya’s are as many as anybody’s, Tom’s are few, and Ada’s are for leaving some out. Nobody else can join as one of them until that account has gone, which is fourteen days after it’s deleted in Settings. So go back, fill it again and carry on with the same account. Or sign in as them, and within ten minutes have the account go at once, from the browser’s console:

```js
await (await fetch('/v2/me', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sure: 'delete my account', now: true }) })).json()
```

Where it says `ask`, nothing begins until they press: for everything at once (“Everything at once”, below), or Move beside one area in Settings, From the older InFlite. With `all` it begins by itself as InFlite’s opened, except for someone who has gone back.

### Everything at once

1. Fill `diary`, `files`, `photo`, `weather` and `fitness` for Tom, as each says below, and come in as him for the first time.
2. His account there was made as he joined, so it’s offered a moment later, at the top of his Day, once it’s been found that there’s something in it. Somebody who joins with any other name has nothing there, and hears nothing of it. Say “Not now”: it isn’t offered again on any device, and it’s still in Settings, From the older InFlite. Then press for all of it there, and close InFlite.
3. Files wait until training has come, and say so. What agrees is used with no second press. Training that comes out differently, and reminders while no device can ring, wait for him, and the rest carries on.
4. Open it on another device: it says the same. Compare both sides of each area, as below, then have one go back in Settings: it isn’t offered as he opens InFlite any more, and can be brought again.

### The diary

1. Fill it. It says what’s there: write the numbers down.

   ```sh
   node tools/practice.mjs diary --env next
   ```

2. Join as Maya, on a computer and a phone. Press Move for the diary in Settings, From the older InFlite, which says how it’s going. It takes about five minutes, as 1.0 only answers someone 240 times in a minute. People come first, and reminders last.
3. It stops before the reminders, as nothing here can ring yet. Turn notifications on, on the phone.
4. Compare. People, events, notes and reminders are as many here as there. The one called “New reminder” isn’t counted: it’s only just been begun.
5. Look at the calendars. The two of bank holidays are read from their own address. One “Club fixtures” can’t be, and it says so: that one still arrives through the stand-in. The other, and “The old job”, came from files, and are Maya’s own now.
6. Look at a few awkward ones: “Everything about the kitchen” (30 KB), “The whole move, room by room” (200 ticks), “Pay the rent” (the 31st, or a month’s last day), the night shift over the clocks changing, and the two Rowan Ashes.
7. Change something there, as a phone that was asleep would, and see it here within the hour, or on opening InFlite half an hour later. What’s removed there goes an hour after that.

   ```sh
   node tools/practice.mjs diary late --env next
   ```

8. Rename a note here and seal another. Then go back, in Settings, and look at the stand-in. It has the new name, not the sealed note, and as many reminders still to ring as are to come.

   ```sh
   node tools/practice.mjs diary back --env next
   ```

9. Move again. Everything’s there once, the calendars from files too.

**Stopped halfway.** Have it stop, then join as Tom. Some of his diary comes, and nothing’s lost or said to be. Then have it answer again: it goes on by itself, within a few minutes, or about as long again as it was stopped for. (What Maya’s asks for counts too. If nothing of his comes, let it answer more first.) Do it once each with `503`, `429`, `half` and `lost`, going back in between. The diary has ways of its own too: `change` (something changes just after it’s listed), `empty` (it says there’s nothing there), `short` (it leaves out a reminder it has counted) and `links` (it can’t say where a calendar is kept, so each is connected by hand).

```sh
node tools/practice.mjs diary stop --as 503 --after 12 --env next
node tools/practice.mjs diary back --env next
```

`empty` says most once there’s something here: go back first, then have it be empty and move again. It has to stop and ask, and take nothing away.

**Leaving some out.** Join as Ada, let it all move, and go back. In Connections, disconnect Notes and pause People. Move again: her calendar and reminders come, People waits until it’s started again, and nothing comes of Notes.

### Files and the photo

The same four commands, with `files`. A photo each is filled with them. Files, folders and earlier versions are as many here as the command says, and nothing from Maya’s Trash comes.

1. Open each of Maya’s, in its folder. “Lease.pdf” has an earlier version. “Empty.txt” is empty, and is meant to be.
2. Tom’s film is 25 MB, the biggest there can be: it comes whole. Ada’s are 240, a few at a time.
3. After `files late`, open InFlite again. Within a minute or two there’s a new folder with a file in it, one replaced with the old one under Earlier versions, one renamed and moved, and another photo. What was removed there is still here, so Files says one more here than there.
4. Go back. What came is in the Bin, but for what you’ve changed here, and each InFlite keeps the photo it has. Move again: everything’s there once.

Its own ways to go wrong are `spoil` (a byte is wrong), `short` (one’s missing) and `change` (a file’s replaced as it’s read). None may leave a file here that isn’t the same as there. With `--times 1` it’s put right in about five minutes. Always use `--times 1` with `spoil`: without it the stand-in spoils every reading alike, which no comparing can tell. Left `short`, a file is tried for a day, then named, with a way to bring the rest without it. After that it’s tried again once a day.

A photo left `short` is tried as often, and meanwhile Settings says your photo isn’t the same in both. Have the stand-in answer again and it comes by itself at the next try, five minutes after the first and then an hour. After a day it isn’t asked for again, and Settings says to choose another.

### Weather

The same again, with `weather`.

1. Maya has six places. The first becomes her home, unless she has one here. Two in Whitby are close together, one is by the date line in Fiji, one has no name and goes by where it is, and one has a very long one. Her units come as well: °F with miles an hour.
2. Turn notifications on. With `weather:must`, rain and warnings then come here by themselves within a minute or two. Otherwise have InFlite tell her when Weather offers. The stand-in then has none to tell of: `node tools/practice.mjs weather back --env next` says so.
3. Remove a place here, then add one there with `weather late`. The new one comes, and the one you removed doesn’t.
4. Go back. The places stay here, and the stand-in tells her of rain and warnings again.

Tom has never opened Weather there, so his move is done at once, with nothing in it. Ada’s can’t be read, so hers stops and says it stays there for now. Its own ways to go wrong are `list` (what it gives isn’t a list of places) and `none` (it says there are none, where there were some). Neither may change anything here.

### All of it

Do each area by itself before all of them at once. Going back past 2.1.1 is refused while anything has moved, which is right: try that as well.

## Practise moving mail

Do all of this before asking for `mail:owner` on the live site. It needs you to be staging’s owner. What each step should do is in [moving across](moving-across.md), “How Mail moves”.

1. See that `home-next.inflite.ai` is in Email Routing and in Email Sending in Cloudflare. Don’t send any address there to a Worker yet.
2. See that `MOVES` has mail in it for staging, in `services/live/wrangler.jsonc`, and release. With `mail:must` the copy and the switch in step 3 are done by themselves.
3. In Settings, From the older InFlite: copy, and see that everything matches. Have one more arrive the old way, and switch:

   ```sh
   node tools/older/seed-mail.mjs late --env next --go
   ```

   Do that again after the switch. It should be in Mail within a minute or two, once, and tell you once.
4. In Email Routing, send `hello@home-next.inflite.ai` to the Worker `inflite2-next-mail`. Write to it from an account somewhere else, and answer. See that the answer’s SPF, DKIM and DMARC all pass.
5. Finish the draft that was copied, archive something, and look at Day: each booking, parcel and bill is there once.
6. Turn that address’s rule off, and press “Go back to the older InFlite”. The older Mail isn’t on staging, only what it keeps, so this reads in what was handed to it, as that would within five minutes:

   ```sh
   node tools/older/seed-mail.mjs read --env next --go
   ```

   It says what it read. Each should be in Mail once.
7. Move it again. Nothing should be there twice.

The older Mail itself isn’t here, so nothing tells you twice: the stand-in only says whether its notices are on, and turns them off when it’s asked. `npm run dev -- --gen1` has the real one, on your own computer, and `tests/e2e/mail-crossing.test.ts` does all of the above against it.

To begin again, go back first, then fill it afresh with the command in step 8 above.

## Practise moving money

With money in `MOVES` for staging, as it is from 3.0.0, fill what the stand-in has with `node tools/practice.mjs money --env next`. Then move it, compare the two, write a few buys here, go back, and move it again, twice over. Prices come from the real source there too, unless `PRICES_URL` is set for staging ([going live](going-live.md), “Money, from 2.3”). Watch there whether that source answers Cloudflare at all, and how often it refuses.

## Practise Fitness and routes

`MOVES` in `services/live/wrangler.jsonc`, under `next`, has `fitness:must`, as on the live site, so it’s used here by itself once every number agrees. Send the stand-in and the practice router again (step 4 above) whenever `tools/older` has changed.

### Moving

Maya has six years of rides, Tom has one, and Ada has none. Maya and Tom each have a route planned: hers for the day after tomorrow, by eight places, and his for Saturday.

1. Fill it, and write the numbers down. Join as Maya, on a computer and a phone, and see the older Fitness’s pages.

   ```sh
   node tools/practice.mjs fitness --env next
   ```

2. Turn notifications on, on the phone. In Settings, From the older InFlite, press “Bring it here” for her training. Close InFlite while it copies, and see that it has gone on.
3. Compare the numbers. Some are odd on purpose, and none of them should hold it up: one recording is cut short, two are very large, one is packed, and one ride is there twice, from Garmin and from Strava. If it says that her form or her plan comes out differently here, find out why before the same is done live. Then press “Use Fitness here”, which is the switch.
4. Look at her planned route: “Café <b>ride</b>”, spelt just so, with ten places on the way, on that day’s ride. Look at the week, the race on day five, and the rest day.
5. Change things there, as an old phone would, and see them here within the hour, or on opening InFlite once five minutes have gone since it last looked. A ride comes, and one is renamed. The one that’s removed there stays. Her route was only saved for a later time, so she still has one. Tom’s went another way round, so if he’s moved, he has two.

   ```sh
   node tools/practice.mjs fitness late --env next
   ```

6. Plan a route here, and go back. Every ride is there once, the route made here is still here, and `node tools/practice.mjs fitness back --env next` says what’s there beside what there was. Then move again: nothing is there twice.

**Stopped halfway.** Have it stop, then move as Tom. Nothing’s switched and nothing’s said to be lost, and it goes on by itself once it answers. Do it with `503`, `429`, `half` and `401`, and with its own: `first` and `second` (a file with a byte wrong, the first or second time it’s read), `moves` (a ride renamed while the list is read), `someone` (it answers as somebody else, and nothing may come) and `gap` (a planned route with a stretch missing: it says so, and the rest can come without it).

```sh
node tools/practice.mjs fitness stop --as gap --after 0 --env next
node tools/practice.mjs fitness back --env next
```

### Planning a route

The roads are made up. They’re the same each time, but they don’t match the map: what’s to be seen is how planning works, not where it goes. There are main roads, lanes, tracks, hills, roundabouts, and enough for a loop of any length anywhere in the United Kingdom.

- A loop from home, of each kind of riding. There are usually three to choose from. Keep one, and find it in the list, in search and in the Library.
- A way by three places. Drag one, drag the line, undo and redo. Then do it with only the keyboard.
- A place in Lough Neagh, Morecambe Bay or the Wash: that place says there’s no road near, and the rest stays as it was. One in France says that only the United Kingdom can be planned. There’s no way from Belfast to Bath.
- Send it to a cycling computer, bring the file back in, and use it for a planned ride.

The real router is slower, sleeps, and does two things at once. Send the practice one as it really is, then look for a loop from two accounts together. Nobody should wait more than a minute and a half for an answer. Asleep, one of them may be told that it took too long, and to try again in a minute. Awake, both should have a loop:

```sh
(cd tools/older && npx wrangler deploy --config wrangler-router.jsonc --message "The practice router" --var SLOW:6 --var WAKE:45)
```

`--var TURNS:0` is the real one before its own change ([going live](going-live.md), section 9): the ways are the same, and nothing says a turn. Send it again with none of these to put it back.

## Practise 2.5

2.5.1 goes live while `inflite.ai` is still the older InFlite’s ([going live](going-live.md), section 3, “2.5.1”), so it’s practised like that: no address is given, and nobody’s brought. From 2.4.2 on staging, in this order:

```sh
npx wrangler d1 create inflite2-next-doors     # once
node tools/practice.mjs send --env next --go   # the stand-in and the practice router: 2.5’s are different
npm run release -- next --go
```

The stand-in has addresses of its own from 2.5, and their certificates can take ten minutes. Nothing in this practice waits for them.

1. **Before**, on 2.4.2, as somebody with something of every kind, on a computer and a phone: write down how many there are of each. Change a few things with no connection, and leave them waiting. Leave a tab open on Day, one on a note, and one with something half typed.
2. **Up to 2.5.1.** Everything’s there, and as many. Each open tab goes over by itself or asks, and what was half typed isn’t lost. What waited arrives, once.
3. As somebody new: accept an invitation, and make a passkey. Then sign out, and in with it. Sign in on another device by its code and number.
4. As somebody with an address that’s been shown to be theirs, and no other way in, come in with a code by email. Nobody can take away their own last way in, so it’s taken from an invented person in staging’s database, `inflite2-next-identity`: their rows in `passkeys` and `wraps`. Before that, have whoever runs staging make a way in for them, and stop it from the email that says so.
5. Each page that’s new: `/contact`, signed in and out; `/privacy`; `/status`; “I can’t get in” and all it offers; Settings, Assistants and tools, once a token has been used; and, as whoever runs staging, Settings, People, a person there, a message from the contact page, and the page about the older InFlite. “Stop using it” can’t be pressed.
6. **Back to 2.4.2.** `node tools/release.mjs next --back FILE`, from the copy of 2.5.1. Everything from step 1 is there, a change can be made, and nothing breaks. Of the pages in step 5, `/privacy`, `/status` and Settings, Assistants and tools go back to how they were in 2.4.2. The others are gone, and a tab that was open on one of those says it isn’t there.
7. **Up again.** What was changed in between is there, once, and what the contact page brought is there to read.
8. **Last, as it can hold staging at 2.5.1 for 30 days:** as whoever runs staging, make a link for somebody with a sealed note and a recovery key, and use it a day later on a device that’s never been theirs. Say you’ve neither, and start with a new key: there’s another day’s wait, as they’ve been here lately. See that the note is still locked, and that `--back` says no and why. Then use the earlier key with the recovery key: the note opens, and `--back` would go again.

## Practise giving it the older addresses

Staging has names that stand in for the older InFlite’s: `1.2-next.inflite.ai` for `inflite.ai`, and `1-weather`, `1-mail`, `1-chat` and `1-fitness`, each before `.2-next.inflite.ai`, for the apps’ own. The stand-in answers at them, with pages that update themselves as the first InFlite’s do, until one is given to InFlite 2. The certificate for each can take ten minutes the first time it’s sent.

```sh
node tools/practice.mjs home --env next    # the whole of it, as a list to tick
node tools/practice.mjs pages --env next   # a way in to those pages, good for a day
node tools/older/accounts.mjs next         # who’s in the stand-in, and how to tell InFlite, good for a day
node tools/switch.mjs next home            # says what’s in the way, and how many have things only in the stand-in
node tools/switch.mjs next home --go --without N   # gives inflite.ai’s stand-in to staging, with that number
node tools/switch.mjs next --look          # what’s given now
node tools/practice.mjs home done --env next
```

The way in is a link. Open it in each browser and choose who to be: Maya, Tom or Ada, who are all invented. **Fill this browser** puts in it what people’s have, unsent notes and files among it, kept by the first InFlite’s own code. Then switch, and see where each thing goes. Use a browser that isn’t signed in to the real InFlite, or sign out there first: its sign-in is sent to every name under `inflite.ai`, and with two InFlite takes neither. The page says so if that’s what has happened.

`--without` is only taken where staging’s `MOVES` says `must` for whatever’s left, as live’s has to.

Practise what’s done if something’s wrong too: with the address given, put the release before back out (`node tools/release.mjs next --back 2.9.0`), sign in there, and send this one again.

The last command writes down on staging that it was practised, once the address was given there and held, is there still and answers as it should, and staging’s release is the one it was given with. It can be run on another computer, or by a build. The live address isn’t given without that, while it can’t be read, a fortnight after staging’s was given, or while another release than that one is out ([going live](going-live.md), “The practice”).

If staging’s passkeys don’t work at `1.2-next.inflite.ai`, look at `RP_ID` in `services/identity/wrangler.jsonc`: that name has to be under it.

### Weather, by itself

**Before 2.8.1 is sent to staging**, with the release that’s there now: `node tools/switch.mjs next --look`. If `1-weather.2-next.inflite.ai` has been given, it’s sent on by `doors`, which 2.8.1 doesn’t do for Weather and so wouldn’t know as its own. Give it back first: `node tools/switch.mjs next weather --back`.

Live’s address has a route of the older InFlite’s own over it already, so staging’s needs one to practise with: Cloudflare, `inflite.ai`, Workers Routes, `1-weather.2-next.inflite.ai/*` to `inflite2-next-gen1`. It’s laid once, and is there again after giving the address back.

`1-weather.2-next.inflite.ai` is Weather alone once it’s given: `node tools/switch.mjs next weather --go`. The stand-in can’t be asked from here who has weather in it. So on staging it stops for anybody who’s here and hasn’t moved theirs, whether or not they had any, and goes on with `--without N` if there are no more than that. Before that, open it in a browser, be Tom, and press **Leave something here**. Then:

1. It opens as Weather, with the three places that were left, and nobody signed in. The forecast, a day and the rain map all open. Add a place, make one home, and arrange the page. Close it and open it again: it’s as it was left.
2. **Open InFlite** goes to staging’s own address, and so does a link to anything that isn’t the weather.
3. Sign in. It offers to put the device’s places in the account, once. They’re in InFlite too.
4. Add it to a phone’s Home Screen: it’s called Weather, and has its own icon. With no connection it opens with the last forecast.
5. Turn notifications on there and in InFlite, on one phone, and send a test from Settings: both arrive. When rain’s coming, only Weather says so. A message or a reminder comes only from InFlite.
6. **An older account’s places.** Given back, in a browser that’s new to it, be Tom and leave something again. Then, in the browser’s console, make it an account’s: `localStorage.setItem('wx:acct', '{"id":"practice","ver":1}')`. Give the address. With nobody signed in, the three places show, with no way to take them off. Now sign in as somebody else: none of them is offered, and none is in their places. Sign out, and they show again.
7. **The older one’s alerts, signed out.** The stand-in sends none, so make what the older Weather leaves behind. With nobody signed in, in the console there, and say yes when it asks:

   ```js
   const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
   await (await navigator.serviceWorker.ready).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: await crypto.subtle.exportKey('raw', k.publicKey) });
   ```

   Open it again: it says the older Weather may still tell this device. **Turn them off**, and open it once more: it doesn’t say so, and `await (await navigator.serviceWorker.ready).pushManager.getSubscription()` is `null`.
8. **And signed in.** Make them again as in 7, and sign in. Nothing moves: it still says the older Weather may tell this device. In “Tell me about rain and warnings”, press **Tell me here instead**. It doesn’t say so any more, and a test arrives, once. (The stand-in tells nobody anything. A device with the older InFlite’s own notifications on as well would be told by both, as that one tells it by its address at InFlite’s, until they’re turned off there.) Sign out: it still doesn’t.
9. **Nobody loses a place.** Sign in, and have two places in the account: keep one, take the other off, and remove it for good from the bin. Sign out. Add a place about a mile from the one that’s kept, and the one that was removed. Sign in and press **Add them**: all three are in the account’s places, there and in InFlite.
10. `node tools/switch.mjs next weather --back`: the older one’s page opens there again, and **Count what’s here** says 3, in the browser from 6 as well. The route to `inflite2-next-gen1` is there again (`node tools/switch.mjs next --look` says nothing of any other). Then give it once more, and what was added there is there.

## Practise bringing people across

The stand-in has people of its own to bring, each a different kind: one with a password, one with a passkey for the older address alone, one made from here, one who’s being deleted, and one who joins once you’ve looked.

```sh
node tools/practice.mjs accounts --env next        # puts them there
node tools/older/accounts.mjs next                 # finds them, and prints the command that tells InFlite
node tools/practice.mjs accounts late --env next   # what happens there afterwards, a step at a time
node tools/older/accounts.mjs list                 # what to try with each, as a list to tick
```

`accounts.mjs` reads ids and nothing else, and changes nothing itself. Whoever has joined staging with one of their names is left as they are.

## Practising Astra

Staging has no first generation, so this is against the stand-in and its invented people. Astra waits for Fitness, so move Maya’s Fitness first. `MOVES` in `services/live/wrangler.jsonc`, under `next`, has to name `astra:all` or `astra:ask`.

```sh
node tools/practice.mjs astra --env next          # a garage, a road and four times for Maya; one time for Tom; a garage nobody can read for Ada
node tools/practice.mjs astra page --env next     # prints what a device keeps for itself: paste it in a page, as Maya, before moving
```

1. As Maya, move Astra at `/settings/moved`. It says 1, 1 and 4 on both sides.
2. Open Astra: the career, the bike and the paused ride that were pasted are there, and nothing of anyone else’s.
3. `node tools/practice.mjs astra late --env next`: her Mac makes the bike lighter and a time faster. The bike comes within ten minutes of opening Astra, the time within a day.
4. Go back, see the older pages, and move again: nothing is there twice.
5. As Ada, see it say that her garage couldn’t be read, and bring the rest without it.
6. Have it stop halfway: `node tools/practice.mjs astra stop --as 503 --after 9 --env next`, move, see it wait, then `astra back`. Besides the usual ways there’s `someone` (answers as somebody else), `torn` (a time with its end missing), `crowded` (fifty faster on every board) and `roadless` (nowhere to keep a road).
7. Join by a link with a name the stand-in doesn’t know, and open Astra: the new one’s there at once, and Settings doesn’t offer to move it, or say that it moved, with `astra:all` either. With `astra` taken out of `MOVES` it’s the older one.
8. As Maya, with Astra moved, look for a way to take Fitness back: there’s none while `MOVES` says `fitness:must`. (With `fitness:ask` there is, and it says to take Astra back first.) Then ride in the older Astra for two minutes with InFlite 2 open, turn the connection off and on, and see that the ride goes on.

## Go back

Every release first notes what was running, in `.state/releases`, and goes back by itself if the site doesn’t answer afterwards. Once someone’s things have moved on staging it won’t go back past 2.1.1: have them go back first, in Settings, or add `--anyway`, which says what goes wrong. Go back with the newest copy of the code: one older than the site refuses.

Once staging has had the release that makes Astra’s rooms, nothing older can be put back there at all, not even with `--anyway` ([going live](going-live.md), “The release that makes Astra’s rooms”). So practise going back past it first. To see an older one there after that, start again.

By hand:

```sh
node tools/release.mjs next --back .state/releases/next-….json
```

## Start again

Staging can be emptied whenever you like. In the Cloudflare dashboard, delete what’s named `inflite2-next-…`, **and only that**, once any address is given back (`node tools/switch.mjs next home --back --all`): the Workers, `web` first, then the stand-in and the practice router, then the databases, file stores (`inflite2-next-old-mail` is one of each), queues and key store. The stand-in’s route `1-weather.2-next.inflite.ai/*` is laid by hand (above, “Weather, by itself”), so it’s taken off by hand, and laid again afterwards. Then make it again from step 2. Passkeys made there stop working, and can be deleted from your devices.
