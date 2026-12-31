# Going live

> **To give `inflite.ai` back to the older InFlite, now:** from `gen2`, `node tools/switch.mjs live home --back`. It takes seconds, and needs no build and no checks. The same is on GitHub, as “switch back” with the step `home`. If there’s time, open InFlite on each of your devices first, and close any page of the older one: a message that waited in the older Mail on one device and was sent from InFlite 2 on another could go twice otherwise ([moving across](moving-across.md)).
>
> If `2.inflite.ai` was already sending people on (row 8 of section 10), it sees within a minute that `inflite.ai` has gone back, and stops. So InFlite 2 can be used there, with no release.
>
> **If that can’t run at all:** in the Cloudflare dashboard, open `inflite.ai`, then Workers Routes, and delete `inflite.ai/*`. That one is enough. Leave `inflite.ai/v2/*`, and leave everything under Domains & Routes in each Worker. Once the command works again, run it all the same: it takes off what’s left and writes down that the address went back. Until then InFlite 2 goes on counting its days there.

> **`2.inflite.ai` was taken away on 24 December 2026, with 3.0.3,** as the owner asked. InFlite 2 is at `inflite.ai` and `weather.inflite.ai` only, and its `ORIGIN` is `https://inflite.ai`. What’s below about `2.inflite.ai` is how it was until then. **Before `inflite.ai` is ever given back** (`--back` with `home`), InFlite 2 needs an address again, or it’s at none: `2.inflite.ai` in web’s `routes`, and as `ORIGIN` and in `ALSO` or `ORIGINS` everywhere it was before 3.0.3, released first.

What to do, in order, to put InFlite 2 at `2.inflite.ai` beside the first generation. Nothing here replaces or removes anything of the first generation’s: people can use either, on the same data, until the owner decides otherwise.

**Owner** steps need an account, a key or a decision only the owner has. **Builder** steps are work in a repository. `npm run ready` says at any point what’s still missing, in words, and only ever reads.

## Before you start

| | Whose | What |
| --- | --- | --- |
| 1 | Builder | The checks pass (`npm run check`, or the InFlite 2 checks on GitHub). |
| 2 | Owner | [Staging](staging.md) is made, has been used, and going back has been tried on it. |
| 3 | Owner | Decide who’s let in first. One person, for two weeks, is a good start. **Anyone with a first-generation account can sign in as soon as it’s live**, invited or not, so give the address only to those you want to start. |
| 4 | Owner | Decide who else can use Mail. Nobody can but you until you turn it on for them (below), so it can wait. |

## 1. The first generation’s side

InFlite 2 reads the first generation’s data through one small file there, `functions/_gen2.js`. It does nothing until its key is set.

1. **Builder.** In the accounts repository, on a branch, make one change with these two in it, and run that repository’s own checks. **Don’t merge it yet.**
   - `functions/_gen2.js`, and the lines that call it.
   - `https://2.inflite.ai` added to `HUB_ORIGINS` in both `wrangler.worker.jsonc` and `wrangler.gfg.jsonc`. Browsers ask the second whether a passkey made at `georgefarrowgreen.com` may be used at this address, to confirm it’s someone or to open their key.
2. **Owner.** Say yes to that change. Merging it to `main` puts the first generation live with it, at once.
3. **Builder.** Merge it, and watch the deployment until it’s green. Check that people can still sign in there.
4. **Owner.** Make one key of 32 characters or more (`openssl rand -base64 48`) and keep it in your password manager. From `gen2`, signed in to Cloudflare, give it to the first generation when this asks for it:

   ```sh
   npx wrangler secret put GEN2_KEY --name inflite-apps
   ```

*To go back:* `npx wrangler secret delete GEN2_KEY --name inflite-apps`. The way in is shut at once, and everything else there goes on as before.

## 2. Make the live site’s parts

**Owner**, from `gen2`, signed in to Cloudflare. As for staging, in this order:

```sh
npx wrangler queues create inflite2-jobs
npx wrangler queues create inflite2-jobs-dead
for d in identity core mail chat live doors; do npx wrangler d1 create inflite2-$d; done
```

Where InFlite 2 was put live earlier, only these are new: `chat`, made before 2.2 is sent, and `doors`, made before 2.5 is (`npx wrangler d1 create inflite2-doors`).

Before 2.2 is sent, [the status page](status.md) has to be there too. It goes out by itself, on a yes of its own, and the earlier the better.

Then the secrets, each with `npx wrangler secret put NAME --env=""` in the service’s folder. A Worker can’t first be sent without the ones it needs, and the command offers to make the Worker: say yes.

| Secret | In | What to give it |
| --- | --- | --- |
| `GEN2_KEY` | identity, core, live, web | The key from section 1, the same in all four |
| `KEEP_KEY` | identity, mail, live | A new one in each. **Never change one**: what it locked can’t be opened again. Keep them in your password manager |
| `OWNER_GEN1` | identity | Your account id in the first generation (below) |
| `GOOGLE_ID`, `GOOGLE_SECRET`, and the same for `MICROSOFT_`, `STRAVA_`, `WAHOO_` | live | Optional, and can come later. Give each service the address `https://inflite.ai/v2/connections/<id>/back`. Google’s two are for Drive, where `<id>` is `google-drive`; its Calendar, Contacts and Gmail wait for `GOOGLE_WIDE` too, set once Google has reviewed those permissions. Strava takes one callback domain: `inflite.ai` |
| `WAHOO_WORD` | live | Optional. The word Wahoo says when someone has a new ride, so that it’s read within seconds: any long random text, the same here and in the app’s settings at Wahoo, whose webhook address is `https://inflite.ai/v2/in/wahoo`. Without it, Wahoo is looked at every half hour |

**Finding your account id.** This only reads. It lists the first generation’s oldest accounts: copy the `id` beside your own name, exactly.

```sh
npx wrangler d1 execute bio-db --remote --command "SELECT id, handle, name FROM pg_users ORDER BY created_at LIMIT 20"
```

If it turns out to be wrong, you’re let in as an ordinary member. Set `OWNER_GEN1` again, sign out of InFlite 2, and carry on with your first-generation account once more: that makes you the owner. Signing in with a passkey doesn’t.

*To go back:* delete what was made, the parts named `inflite2-…` and never `inflite2-next-…`. Nobody uses them yet.

## 3. Release

**First, to release from GitHub**, the code has to be on `claude/inflite`, the repository’s default branch. That branch also puts Today and Mail live each time it changes, so it needs a yes of its own.

1. **Builder.** Bring the InFlite 2 branch up to date with `claude/inflite`, and run the checks again.
2. **Builder.** From the top of the repository, see that nothing of Today’s or Mail’s would change. This should list nothing:

   ```sh
   git fetch origin
   git diff --stat origin/claude/inflite -- ':!gen2' ':!docs' ':!.github'
   ```

3. **Owner.** Say yes, knowing that Today and Mail are sent again, as they are now.
4. **Builder.** Merge it, and watch both deployments until they’re green.

To release by hand, none of that is needed.

**Then the release.** The **owner** says yes. By hand:

```sh
npm run ready -- live
npm run ready -- live --count    # how many there are of what mustn’t change: keep it
npm run release -- live          # says what it would do
npm run release -- live --go     # does it
npm run ready -- live --count    # the same numbers again
```

Do it outside 03:00 to 04:00 UTC, when the nightly tidying runs. The counts are of real people, and both repositories and GitHub’s logs are public, so they’re only ever made by hand and kept somewhere else.

or on GitHub, with “Put InFlite 2 on staging or live” (see below). Either way it does the same things, and stops at the first that fails:

1. Looks for anything missing, and notes which release is there and which version of each service is running. If it couldn’t go back by itself should this fail, it says so now, before anything’s changed.
2. Builds them all without sending any.
3. Gives each database its new migrations: identity, core, mail, chat, live, doors. A migration only ever adds, so the version that’s running keeps working.
4. Sends them in order: `routes`, `identity`, `core`, `mail`, `chat`, `live`, `web`, `doors`. Each is bound only to the ones before it, but for `core`, which is bound to `live` for files in someone’s Google Drive (where there’s never been a `live`, send `core` that once without its `LIVE` binding, and again after). `web` comes after all it asks, so nobody reaches a half-finished release. Nobody reaches `doors` until an address is given to it (section 10). Each is marked with the release’s number.
5. Checks that the site sends the app, its rules and its icon, that it’s this build and says it’s this release, that someone can begin to sign in, and that `live` and `core` answer from behind the front door. If not, it goes back.
6. Notes how it went, for the owner’s own page in Settings (How InFlite is running, from 2.1.2).

**2.2.1 and 2.3.1 go out together, one straight after the other.** 2.2.1 already knows every way 2.3.1 has of keeping money, and writes none of them itself, so 2.3.1 can always go back to it with nothing lost.

1. **Builder.** Have ready what both need: Chat’s database and the status page (section 2), and the older mailbox’s `database_id` (section 5).
2. **Builder.** On staging: 2.2.1, then 2.3.1. Write some buys, a price alert and an uneven share, go back to 2.2.1, see them there, and send 2.3.1 again.
3. **Owner.** One yes, for both.
4. **Builder.** Send 2.2.1 and count. If all’s well, send 2.3.1 and count again. If 2.2.1 has to go back, 2.3.1 waits.

Neither moves anyone’s chats, mail or investments: `MOVES` does, later, each with a yes of its own.

*To go back at each step:*

| After | Do |
| --- | --- |
| 1 or 2 | Nothing. Nothing was changed. |
| 3 | Nothing. The databases keep what they were given, and the older version works with it. |
| 4 or 5 | `node tools/release.mjs live --back 2.9.0`, with the release that was there before, or `--back FILE` with the file it named at the start. It puts them back the other way round, `routes` last, checks the site, and refuses if that’s too far back (below). |
| The very first release | There’s no older version. Take the address away: in the Cloudflare dashboard, `inflite2-web`, Settings, Domains & Routes. |

Going back changes code only. It doesn’t undo a migration, a secret or an address. If a database itself is wrong, Cloudflare can put it back to any minute of the last 30 days (7 on the free plan) with `npx wrangler d1 time-travel restore`. That loses everything saved since, so it’s a last resort, and the owner’s decision.

**How far back it can go.** Once people’s things live here in a way an older version doesn’t know, that version would spoil them. `tools/floor.mjs` lists the oldest release each site may be put back to, and why. It’s asked before `--back`, before a failed release puts itself back, and before anything older than what’s there is sent. Staging and live each have their own answer. Below it, nothing’s changed and it says why. A copy of the code knows only its own releases, so one that’s older than the site refuses too: go back with the newest copy, and only then send an older one.

| Can’t go back past | While |
| --- | --- |
| 2.1.1 | Anyone’s notes, calendar, people or reminders live here. It lifts once everyone has gone back, in Settings, From the older InFlite |
| 2.1.1 | From 2.1.2 on, for good: files can share what’s stored |
| 2.2.1 | Chats live here. It lifts once they’ve gone back to the older Chat |
| 2.2.1 | Money has anything in it that came with 2.3: buys, sales, interest, price alerts, uneven shares, or something that’s followed. 2.2.1 shows them, and keeps them as they are |
| 2.3.1 | Someone’s investments live here. It lifts once they’ve gone back, in the same place |
| 2.3.1 | The first InFlite’s mail lives here, or has gone back while its domain is still answered for here |
| 2.4.1 | Anyone’s training lives here. It lifts once they’ve gone back to the older Fitness, in Settings. Someone whose training began here has nowhere to go back to, so with them it’s for good |
| 2.4.1 | Anyone’s training is part of the way here, or part of the way back. It’s soon over: when they next open Fitness, it finishes |
| 2.4.1 | Anyone’s Astra lives here. It lifts once they’ve gone back, in Settings, but someone whose Astra began here has nowhere to go back to. Astra’s rooms are there by then, and the next line holds further |
| 2.5.1 | Anyone has started with a new key and their earlier one is put aside. It lifts when it’s been opened, or the night after the last one’s 30 days are up, when what others locked to it to help them back in goes too |
| 2.5.1 | Any of the older InFlite’s addresses is given to InFlite 2 (section 10). It lifts once they’re given back |
| The release that makes Astra’s rooms | For good, from that release on: `live` has them, and Cloudflare itself won’t put back a version from before ([below](#the-release-that-makes-astras-rooms)) |

- **What can’t be checked counts.** If Cloudflare doesn’t answer the question, try again before anything else.
- **When a release fails and can’t go back,** what was sent stays and the rest is as it was. It says which. Put right what stopped it, and release again: nothing in between is lost.
- **For one service alone,** `npx wrangler rollback` in its folder asks none of this. Don’t, unless this has said that release is safe.
- **`--anyway`** goes back all the same, and first says what will go wrong. It’s the **owner’s** decision, by hand, and there’s no way to it from GitHub.
- **A release that brings such a thing** adds its line to that file in the same change. So does one with a new kind of object (a new `tag` under `migrations` in `live`’s `wrangler.jsonc`), since Cloudflare itself won’t go back past that. The tests hold it to both.

### 2.5.1, while `inflite.ai` is still the older InFlite’s

It goes out after 2.4.2, to `2.inflite.ai` alone, and has to be right there for months. It gives no address to anyone, moves nobody’s things and changes nothing of the older InFlite’s. Those are section 8 and section 10, each on a yes of its own.

**What’s in it**, for the people who use it:

- **If you can’t get in.** With neither a passkey nor a recovery key, and nobody you’ve chosen to help, you can have a code sent to your email address, if it’s one you’ve shown is yours. Whoever runs InFlite can also give you a link. If that doesn’t work straight away, it says when it will. You make a passkey as you come in. If you didn’t ask for it, a notification says so on your devices, with a way to stop it, and so does the email about a link.
- **If nothing opens your locked things.** Once you’re back in, you can start with a new key, after a day’s wait if the account’s been used in the last month. The earlier one is put aside for 30 days, so if you find your recovery key or an old device in that time, what it locked can be opened again.
- **Get in touch.** There’s a page to write to whoever runs InFlite, whether you’re signed in or not. The answer comes to your email.
- **Privacy** says more plainly what whoever runs InFlite can see, and what they can’t.
- **How InFlite is.** It’s a page in InFlite now, which still has an answer when InFlite itself is what’s wrong.
- **Assistants and tools**, in Settings, says what each one you’ve let in has done lately, and when.
- **For whoever runs InFlite:** People, in Settings, says who’s here and how each would get back in, and is where to help someone back, change what they are, remove them, and read what the contact page brings.

**What has to be there first**

| What | Staging | Live | If it isn’t |
| --- | --- | --- | --- |
| The database for `doors`, which 2.5.1 is the first to send | `npx wrangler d1 create inflite2-next-doors` | `npx wrangler d1 create inflite2-doors` | The release stops before anything’s changed, and says so |
| The older InFlite’s Workers that `doors` is joined to | The stand-in, as it is in 2.5 | `inflite-apps`, `inflite-email`, `inflite` and `inflite-next`, which are all the older InFlite’s | The same. Don’t make one |
| 2.4.2, running | Yes | Yes | There’s nothing known to be good to go back to |

**By hand, that’s one command for each site**, from `gen2`, signed in to Cloudflare. It offers to add the database to a file: say no. Its id goes nowhere, as every database of InFlite 2’s own is found by its name. There are no new secrets, queues, file stores or addresses.

The release does the rest itself, every database before any Worker: `0009_people` and `0010_back_again` for `identity`, `0010_light` for `core`, `0004_older_key` for `mail`, and `0001_doors` for `doors`. They only add, so 2.4.2 works with all of them. The order matters for `core`: what 2.5.1 asks about training names an index that `0010_light` makes, and fails without it. Any that joined 2.5.1 since this was written only add too: `ls services/*/migrations` beside 2.4.2’s says which.

**Where a build trigger in Cloudflare does the release**, it’s the trigger of one Worker, `inflite2-web`, and it has to run the whole release as its command, not that Worker’s own deploy. Cloudflare gives a build the name of the trigger’s Worker, and wrangler would send all nine under it. So the command takes that name away first:

```sh
cd gen2 && env -u WRANGLER_CI_OVERRIDE_NAME -u WRANGLER_CI_MATCH_TAG node tools/release.mjs live --go
```

A Worker that isn’t there yet, as `inflite2-doors` isn’t, is made as it’s sent, under its own name. It needs no trigger of its own, and none should be made. It has no address, so wrangler says that nothing leads to it, which is right. The database has to be made first all the same: nothing in the release makes one.

**In this order**

1. **Builder.** On staging: make the database, then send the stand-in again, since it has changed ([staging](staging.md)), and only then the release. The first lines of the release say whether the sign-in it uses can read what’s laid over the older addresses. If they say it can’t, give that sign-in **Zone: Read** and **Workers Routes: Edit** for `inflite.ai`, for live too, before going on. Without them a release that fails still puts itself back, but `--back` to 2.4.2 refuses.
2. **Builder.** Practise it there: 2.4.2 to 2.5.1, back to 2.4.2, and up again ([staging](staging.md), “Practise 2.5”).
3. **Builder.** See that `MOVES` in `services/live/wrangler.jsonc` is empty for live at the first release, and `SEND_ON` in `services/web/wrangler.jsonc` too.
4. **Owner.** Say yes, if that hasn’t been said.
5. **Builder.** Make live’s database. `npm run ready -- live` then has nothing left that stops a release. Count: `npm run ready -- live --count`.
6. **Builder.** Release (above), outside 03:00 to 04:00 UTC. **Keep the first file it names**, as going back needs it. In a build trigger the file goes when the build ends, so copy the line of the log under it, which is all that’s in it.
7. **Builder.** Check it (below), and count again: the numbers are the same.

**The status page isn’t part of it.** The one that’s out goes on working with 2.5.1, so leave it alone that night. 2.5’s has to be out before `status.inflite.ai` can be given (section 10, row 3). Send it on any later day, staging first, by itself: `node tools/release.mjs live --only status --go`.

**How it’s checked.** The release does its own looking (above). Then, by hand:

- `https://2.inflite.ai/v2/health` says it’s well, and `https://2.inflite.ai/v2/openapi.json` says 2.5.1.
- `node tools/switch.mjs live --look` says no address is given.
- `inflite.ai`, and the older Weather, Mail, Chat and Fitness, open as they did.
- Signed out, in a private window: `/contact`, `/privacy` and `/status` open, and “I can’t get in” offers a code by email. Don’t send yourself one: it’s a real way in.
- Signed in, on a phone that was open through the release: it becomes 2.5.1 by itself or when asked, and what waited with no connection has gone.
- **Owner.** Settings, People has everyone in it, with the same number as before.
- `inflite2-identity`, `inflite2-web` and `inflite2-mail` have no new errors an hour later.

**Until `inflite.ai` moves**, leave these alone:

- Looking for people with `tools/older/accounts.mjs live`, “Bring people across” and “Bring theirs across”. The first makes accounts for people who haven’t come. The last isn’t offered while `MOVES` is empty, and the page says that moving things across hasn’t been opened yet.
- `tools/switch.mjs` with `--go`, for any step.
- “Stop using it”, on the page about the older InFlite. It can’t be pressed before then.
- The return addresses at Google and the rest. People who use `2.inflite.ai` are sent back there, as now.

**Going back to 2.4.2**

If the release fails, or its own check does, it puts back everything it sent, by itself. `doors` has nothing before it, so it stays: nobody can reach it, and nothing asks it. By hand, **from the copy of 2.5.1** (one of 2.4.2 refuses, as it’s older than the site):

```sh
node tools/release.mjs live --back .state/releases/live-….json
```

If a build trigger did the release, name the release to go back to: Cloudflare says which versions that was. Where nobody’s signed in to Cloudflare on a computer, the trigger can go back too. Its command, for that one time:

```sh
cd gen2 && env -u WRANGLER_CI_OVERRIDE_NAME -u WRANGLER_CI_MATCH_TAG node tools/release.mjs live --back 2.9.0
```

(A trigger’s command hasn’t room for the line in the log, which names every version. That’s for a file, where the release is too long ago for Cloudflare to list: `--back FILE`.)

Put the trigger’s own command back afterwards. Going back with Cloudflare’s dashboard or `npx wrangler rollback` asks none of what follows, so don’t.

It refuses, and changes nothing, in two cases:

- Somebody has started with a new key. 2.4.2 doesn’t know of the earlier one, so couldn’t open it for them, or put it away when its time is up. It lifts by itself (the table above). To know beforehand: `npx wrangler d1 execute inflite2-identity --remote --env="" --command "SELECT count(*) AS n FROM (SELECT 1 FROM old_keys UNION ALL SELECT 1 FROM wraps WHERE shut IS NOT NULL)"` in `services/identity`.
- An older address is given to InFlite 2, or that can’t be read.

What holds it at an earlier release (the table above) never stops it going back to 2.4.2.

**Decide on the first day.** Whoever has come back by a code or a link can start with a new key, and from then it’s 30 days. If their account was used in the last month they wait a day for it. Anyone else can at once.

**What can’t be gone back from**

- The new tables and columns stay. 2.4.2 doesn’t look at them, and 2.5.1 finds them as they were.
- A code or a link that was sent stops working in 2.4.2, and it has no page for either. Someone who was in the middle of getting back in has to wait, or use a recovery key.
- Someone who came back by a code or a link and hasn’t made a new passkey yet stays signed in, but can’t make one in 2.4.2, which asks for a passkey first. So look before going back, in `services/identity`, and ask whoever it is to make one: `npx wrangler d1 execute inflite2-identity --remote --env="" --command "SELECT count(DISTINCT b.account) AS n FROM backs b JOIN sessions s ON s.id = b.session WHERE NOT EXISTS (SELECT 1 FROM passkeys p WHERE p.account = b.account AND p.by = s.id)"`. Settings, People says how each person would get back in.
- An email that says somebody has asked to start with a new key goes up to ten minutes after they ask. One that hasn’t gone by then never does: 2.4.2 tells their devices again instead.
- What was written on the contact page is kept, but nobody can read it until 2.5.1 is back.
- Someone whoever runs InFlite has removed still goes when their fourteen days are up. 2.4.2 doesn’t know who asked, and takes it as their own doing, so it lets them keep their account. If they do, remove them again in 2.5.1. If they then ask to go themselves in 2.4.2, only the owner can keep them in 2.5.1.
- Someone who was brought and first signs in while it’s 2.4.2 isn’t noted as having come. 2.5.1 sees that they have the next time they open it, or that night.
- An email that has gone out has gone.

**One address of the first generation’s.** The iPhone app needs `inflite.ai/.well-known/apple-app-site-association` to come from `web`: iPhones read it to let the app use passkeys that belong to `inflite.ai`. The web app doesn’t need it. It comes with the rest of `inflite.ai`, when that address is given to InFlite 2 (the step called `home` in `tools/doors.mjs`), and until then the iPhone app can’t use anyone’s passkeys.

### The release that makes Astra’s rooms

This release makes two new kinds of object in `live`: `World`, where people see each other ride, and `Pair`, where someone’s phone meets their ride. **Nothing else is in it, and nobody sees any difference.** Until someone’s Astra is here (`astra` in `MOVES`, later, with a yes of its own), every way in to the rooms goes on telling them that it isn’t yet. It goes out by itself because Cloudflare won’t put back a version of a Worker from before it had a new kind of object, whatever anyone wants, so nothing else should be waiting on it. Everything up to 3.0.0 went out before it, without the rooms.

**What whoever releases it must set.** It has no number yet, and until it has one `npm run ready` and the release itself both stop, on staging too. Give it the next number after what’s live then, which is always later than 3.0.0, in these places:

1. `ROOMS` in `tools/floor.mjs`: `'3.1.1'`, say, in place of `null`. That’s what keeps anything older from being put back. Once it’s been sent anywhere, staging included, it never changes again: a mend after it has a later number, and leaves `ROOMS` alone.
2. `version` in `package.json`, and in `package-lock.json` (twice, at the top).
3. `RELEASE` in `services/web/src/openapi.ts`.

Then `npm run docs`, and `npm run check`.

**Before it**

1. **Builder.** Try everything about going back to the release before it, or to anything earlier, on staging **first**. The same is true there: once staging has the rooms, only starting it again from nothing ([staging](staging.md)) brings an older one back.
2. **Owner.** Be content with the release that’s live. This is the last day it, or anything before it, can be gone back to. Then say yes to this release by itself.
3. Release it as any other. Before it changes anything it says that it won’t go back by itself, and why. That’s expected.

**If something goes wrong,** nobody’s things are at risk: no database changes, and the rooms keep only which sign-ins have just ended.

| What happened | What’s there now | Do |
| --- | --- | --- |
| It stopped before anything was sent | The release before, whole | Put right what it says, and release again |
| `routes`, `identity`, `core`, `mail` or `chat` couldn’t be sent | Those before it are the new release, the rest the one before. They’re the same but for their number, so everything works | Release again. It doesn’t put them back by itself, and needn’t |
| `live`, `web` or `doors` couldn’t be sent | The same, but `live` may have its rooms already: it does if `web` or `doors` was the one, or if Cloudflare took it and the answer was lost. Either way everything works | Release again. What’s already made isn’t made twice |
| It was all sent, and the site doesn’t answer as it should | The new release | Read the errors. Put it right in a newer one |
| The rooms themselves turn out to be the trouble | The new release | Turn them off (below), in a newer one |

**What “going back” means from here on.** `--back` works as before between this release and what comes after it. For anything earlier it refuses, and so does Cloudflare, by hand or in its dashboard. To have what an older version did, make a new release that does it, from the newest code. That release must still have:

- `World`, `Pair` and `Account` in `services/live/src/index.ts`;
- every `tag` under `migrations` in `services/live/wrangler.jsonc`, unchanged.

**To turn the rooms off,** take `WORLD` and `PAIR` out of `durable_objects` in that file, for live and for staging, and leave the rest. Take out the tests that ride in them for as long (`astra-rooms.test.ts` in `tests/e2e`, `world.worker.test.ts` and `astra-rooms.worker.test.ts` in `services/live/test`, and any of Astra’s own pages’ that do), or the checks stop the release. Each way in then says InFlite can’t do that yet, everything else goes on, and putting them back turns the rooms on again with what they had.

- **Never delete or rename a kind of object** (`deleted_classes`, `renamed_classes`) to get round this. Deleting one deletes everything in it, at once and for good. In `Account`, that’s everyone’s timers and connections.
- **`--anyway` doesn’t help** once `live` has been sent. Everything but `live` would go back, `live` would be refused, and it would say so. If that’s been done, send the newest release again.

### Astra, when its turn comes

> On 24 December 2026 the owner said to open it for everyone at once: 3.1.1 had the rooms and Astra’s pages, and 3.1.2 `astra:all`. What’s below is how it was planned.

Four releases, each quiet before the next. **None of them is sent without the owner’s yes.**

1. **The new Fitness**, moved and settled. Astra waits for it, person by person.
2. **Astra’s rooms, in a release of their own**, with nothing using them yet ([above](#the-release-that-makes-astras-rooms)). From then on nothing older can be put back, only something newer sent.
3. **Astra itself.** `MOVES` in `services/live/wrangler.jsonc` doesn’t name it, so everyone still has the older pages. `ROOMS` in `tools/floor.mjs` keeps the number the second was given.
4. **`MOVES` gains `astra:owner`**, a release of `live` with nothing else in it. The owner moves theirs, rides it on a real trainer, goes back, and moves again. Then, on their yes, `astra:ask`, which offers it to everyone, or `astra:all`, which moves them by itself. Each word also opens Astra, the first time they go to it, for whoever it names and who has nothing in the older one: `astra:owner` for the owner alone, `astra:ask` and `astra:all` for everyone new, and without `astra` for nobody.

**Before the fourth**, see that the first generation’s database has had all its migrations: a road is kept in a table that one of them makes. Without it a road can’t be read there, and the page asks each person whether to bring the rest without it.

**Afterwards**, look at Settings, How InFlite is running, for anything stuck.

*To go back:* each person who moved can, in Settings, From the older InFlite. Whoever began here has nothing to go back to. InFlite itself goes back as far as the second of these releases and no further. Taking `astra` out of `MOVES` stops new moves, opens it for nobody else, and leaves those who’ve moved or begun here where they are. The older pages stay until everyone’s Fitness has moved, nobody has gone back for a fortnight and Astra has been open to all for a month. After that there’s nothing to go back to.

## 4. Let people in

1. **Owner.** In the browser where you’re signed in to the first generation, open `https://2.inflite.ai` and carry on with that account. Make a passkey, and write the recovery key down.
2. **Owner.** Look at your day, people, a note, a chat, your mail, weather, fitness and money. Change one thing here and see it there, and the other way round.
3. **Owner.** End a session in Settings on one device, and see the other signed out.
4. **Owner.** Invite the next person from the app, when you’re ready. Nothing holds back someone who already has a first-generation account: they can sign in as soon as they know the address. So share it only with those you want to start.

*To go back:* stop using `2.inflite.ai`. What was made in a private space for an app the first generation has is there too. Sealed notes, shared spaces and anything it has no idea of are only here: Settings can give you a copy of all of it first.

## 5. Mail from InFlite

Mail is the owner’s, and whoever they give it to. Everyone’s address is at `inflite.ai`, which has one rule for all of them, so nobody needs a rule of their own. Until the owner’s mail has moved, that rule belongs to the first generation’s Mail. **Leave it alone until InFlite says to move it.** InFlite’s own messages go from `noreply@inflite.ai`, whichever has the rule.

### What InFlite sends itself

Codes, invitations, and word of what’s happened to an account. `inflite.ai` is already set up to send, so there’s nothing to add.

1. **Builder.** `npm run ready -- live` says that mail can be sent from `inflite.ai`, and names any one address that’s sent here before the owner’s mail has moved. Take that rule away: the first generation’s Mail never gets what it catches.
2. **Owner.** In Settings, under You, open Email, have a code sent to an address of yours, and see that it comes from `noreply@inflite.ai`.

*To go back:* there’s nothing to undo. Going back to an earlier version takes the name it sent from with it.

### The owner’s mail at inflite.ai

[Moving across](moving-across.md), “How Mail moves”, says what each step does. Here is who does it, in order. **Leave the catch-all rule alone until step 7.** Moved before step 4, mail would come to a Worker that can’t take it yet, and wait with whoever sent it. Moved before step 6, it would be here and not in the older Mail.

**Once, before step 4:**

1. **Builder.** Done from 3.0.0. Join the live site to the older Mail’s own database and storage. In `services/mail/wrangler.jsonc`, after `DB`, that’s `{ "binding": "OLD_DB", "database_name": "inflite-email-db", "database_id": "…" }`, and after `MAIL`, `{ "binding": "OLD_MAIL", "bucket_name": "inflite-email-mail" }`. `npx wrangler d1 list` shows the id, which isn’t a secret. A release stops without it, since a new and empty database of that name would look like a mailbox with nothing to bring. Check that the storage is called `inflite-email-mail` there too.
2. **Owner.** In Email Sending, see that `inflite.ai` is there and verified, and that its DMARC record is.

**Then, each with a yes of its own:**

From 3.0.0 `MOVES` has `mail:must` in it. Then 4 to 6 are done by themselves once the older Mail is joined, and only 7 to 9 are left.

3. **Release 2.3 without Mail in `MOVES`.** Nothing about mail changes for anyone.
4. **Release again with that, and with `mail:owner` in `MOVES`**, for `live` in `services/live/wrangler.jsonc`. The owner then finds “Copy my mail” in Settings, From the older InFlite. Copying only reads there, and can be done as often as you like.
5. **Compare.** The page counts both sides. Go on only when it says “Everything matches”.
6. **Switch.** Choose a day when you can do step 7 as well. Press “Switch to this InFlite”. Then look through your mail in both: each conversation, a draft, the Bin, something with a file.
7. **Move the rule**, the same day. In Cloudflare, for `inflite.ai`: Email, Email Routing, Routing rules. By Catch-all address, press Edit, choose Send to a Worker, then `inflite2-mail`, and save. Nothing’s lost while it waits: what arrives the old way is brought here within a minute or two. InFlite reminds you each week until it’s done.
8. **Try it from outside.**
   - Send yourself a message at `inflite.ai` from an account somewhere else. The page then says that mail comes straight here.
   - Answer it from `hello@inflite.ai`. In the message that arrives there, see that SPF, DKIM and DMARC all say pass.
9. **Sign out of the older Mail** on each device it still tells, or those may tell you twice. Turn on notifications in InFlite 2 first: until it can tell you, the older one goes on doing it.

**To go back,** at each step:

| After | Do |
| --- | --- |
| 3 | Nothing. |
| 4 or 5 | Take `mail:owner` out of `MOVES` and release, or leave it. The older Mail was only read. |
| 6 | Press “Go back” in the same place. |
| 7, 8 or 9 | If anyone else has Mail, see “An address for someone else”, below. Then **the rule first:** send the catch-all back to `inflite-email`. Then press “Go back to the older InFlite”. The other way round, what arrives in between still comes here first, and reaches the older Mail some minutes later. |

What came and what was sent since the switch goes back too. The older Mail reads in what came by itself, 25 messages every five minutes. Half-written drafts stay here. Turn its notifications on again on each device you signed out. If a message is still being sent it says so, and to try again in a minute. You can move again whenever you like, and nothing’s there twice.

**Go back before putting an older version of InFlite 2 out.** One from before 2.3 doesn’t know this mailbox, and `tools/floor.mjs` refuses it (section 3).

**`inflite-email` keeps running.** It’s what brings anything that still arrives the old way, and what going back needs. `npm run ready -- live` says when 30 days have passed with nothing by the old way.

### An address for someone else

From the first message that comes straight here (step 8 above), others can choose an address too. Mail can be turned on for someone before then, but they can only connect a mailbox they have.

1. **Owner.** In Settings, under Mail, in Who can use Mail, turn it on for whoever you like. They choose their own address, once, and you’re told which.
2. Send a message each way, with a file. It should come to them, and not to you.

An address someone has chosen is theirs. Anything else at `inflite.ai` is still the owner’s, or turned away, as the owner has it in Settings. An address is never given to anyone else, though its owner leaves or has Mail turned off. Anyone who chose one at the name used before, `me.inflite.ai`, keeps the record of it and isn’t shown it, as no mail ever reached it.

*To go back:* the first generation knows nothing of anyone’s address but the owner’s, so what’s sent to the others would come to the owner there. Moving back is refused until Mail is turned off for each of them, in Who can use Mail. Nothing they have is lost, but from then on, what’s sent to those addresses comes to the owner there, so tell them first.

## 6. The iPhone app

No Mac is needed. Everything Apple asks for is the **owner’s**.

There are two apps, and each needs steps 3 and 4 to itself: `ai.inflite.app.next`, InFlite Next, which is for staging, and `ai.inflite.app`, the live one. Do both at once, or InFlite Next first.

1. Join the Apple Developer Program. Your team id is under Membership details.
2. Settle the bundle id: `ai.inflite.app` is suggested, in `ios/Config/Live.xcconfig`, and `ai.inflite.app.next` for staging. It can’t change after the first upload.
3. For each app, at developer.apple.com, under Identifiers, add:
   - the app group `group.<bundle id>`
   - the bundle id, with App Groups, Associated Domains, HealthKit and Push Notifications
   - `<bundle id>.widgets`, `<bundle id>.share` and `<bundle id>.notices`, each with App Groups

   Then put the app group in each one.

   Optional: under Devices, add your iPhone. The release workflow signs the app for TestFlight alone, so it isn’t needed for that. It asks for the phone’s UDID. Connect the phone to any computer with a cable, and open it in Finder on a Mac, or in Apple Devices on Windows. Click the line under the phone’s name until it shows the UDID, and copy it.
4. For each app, in App Store Connect, add an app with that bundle id. Then, once for both, under Users and Access, Integrations, make a team key with the Admin role. It can be downloaded once.
5. On GitHub, make the environment `inflite2-app-store` with yourself as a required reviewer. Give it the variables `INFLITE_TEAM_ID`, `APP_STORE_KEY_ID` and `APP_STORE_ISSUER`, and the secret `APP_STORE_KEY`, the text of the `.p8` file.
6. Set `APPLE_APP` to `<team id>.<bundle id>` in both `services/web/wrangler.jsonc` and `services/live/wrangler.jsonc` (**builder**: the two must match, and staging has its own), and release. A team id isn’t a secret. Never add a route to a `wrangler.jsonc`: the checks refuse it. InFlite Next needs nothing more, as staging already answers at its own address.
7. Optional, for notifications: under Keys, make a key for Apple Push Notifications, and set `APNS_KEY_ID` and `APNS_KEY` (the text of its `.p8` file) on `live`.
8. A release that changes the app starts “Send InFlite for iPhone to TestFlight” on GitHub, which goes straight on, unless the owner’s asked GitHub to have them approve each one. It can be run by hand too, once it’s on the default branch. It sets the build number itself.
9. App Store Connect then asks about encryption. InFlite locks sealed notes and chats with standard methods of its own, beyond what iOS does for it. How to answer is the owner’s to decide, and Apple’s page on export compliance explains it. The owner’s answers are in the app now (`ITSAppUsesNonExemptEncryption`), so it isn’t asked for each build. Being available in France would change them.
10. In App Store Connect, open the app, then TestFlight. Make an internal testing group, add yourself, and add the build to it. On the iPhone, get TestFlight from the App Store, sign in with the same Apple Account, and install InFlite from there. Do the same for the second app.

**Reaching people.** TestFlight is enough for a household. For the App Store, Apple’s reviewers need a way in: an account of their own, invited, with nothing real in it. If that isn’t wanted, ask Apple for an unlisted app, which still needs review, or stay with TestFlight, where each build lasts 90 days.

**Try on a real iPhone.** The simulator can’t show any of these:

- signing in with a passkey made on the web
- a sealed note
- Health in your day
- sharing a picture and a link from another app
- a notification, and what it opens
- signing the phone out from another device, and its widgets emptying

*To go back:* in TestFlight, stop testing the build and choose the one before. The web goes on without it. Clear `APPLE_APP` and release to end its passkeys and notifications.

### From the Home Screen app to this one

Each person, in this order:

1. Open InFlite from the Home Screen with a connection, and leave it open until nothing says it’s waiting.
2. Install the app, and sign in with the same passkey.
3. Check that your day is there, then remove the Home Screen icon.

A passkey made at the first generation’s older address, `georgefarrowgreen.com`, can’t be used in the app. Sign in with another device or your recovery key, and make a new passkey when it’s offered.

## 7. What to watch

**From outside, always.** “Is InFlite 2 answering?” on GitHub looks at the live site twice an hour, as anyone could, and fails if two looks a minute apart both find something wrong. GitHub then emails whoever last changed its schedule, if their own settings on GitHub say to email them when a workflow fails. It has no secrets and changes nothing. By hand, it’s `node tools/release.mjs live --check`.

- **Owner.** It only runs from the repository’s default branch, so it starts once `.github/workflows/gen2-watch.yml` is there, which needs the same yes as anything else put on that branch (section 3). Then press “Run workflow” once, and see it pass.
- GitHub runs it late when it’s busy, and turns it off after sixty days with no change to the repository. It emails before it does: press “Enable workflow” to go on.
- It says that something’s wrong, and which part. What to do is what follows: read the errors, then go back or put it right.

It looks at [the status page](status.md) too, in a job of its own, once there is one.

**From inside.** From 2.1.2, InFlite looks at itself every ten minutes, and tells the owner in Settings, How InFlite is running. It can’t say that it’s down, which is what the watch is for.

**After each release**, compare the two counts. There should be as many accounts as before, but for anyone who’s joined since, or who asked to go and has gone. “Being removed without having asked” has to be 0 once 2.1 has been there for a night, which is after 04:00 UTC. If it isn’t, put it right with a new release before the next night. Don’t go back to 2.0: that version would finish removing them.

**For the first two weeks**, in the Cloudflare dashboard:

- **Errors** in each Worker, above all `inflite2-web`. More than a few in an hour is worth reading.
- **The queue `inflite2-jobs-dead`.** It should be empty. Anything there is work that was given up on.
- **`inflite-apps` and `inflite-email`.** InFlite 2 asks them for things, so a rise in their errors or use may be ours.
- **Mail**: one message each way every few days, by a connected mailbox, and at `inflite.ai` once it’s here.
- **Each person**, once a week: is anything missing here that they go back to the old one for?

Go back if people can’t sign in, if anything’s missing that was there before, or if the first generation gets slower. Write down what happened before trying again.

## 8. Moving people across

From 2.1, what people have in the first generation can move its home here, one area at a time ([moving across](moving-across.md) says what comes and what stays). Nothing there is deleted, and it can be undone, but not what has moved with `must`.

`MOVES`, in `services/live/wrangler.jsonc`, is the one switch. On the live site it says only what the owner has said yes to. From 2.6.1 that was the diary, files, a photo, places and training, for the owner alone. From 3.0.0 it’s `must` for everything that moves, on staging too: `diary:must,files:must,photo:must,weather:must,fitness:must,money:must,mail:must,chat:must`. So the steps below, and those for mail, money and training in sections 5, 8 and 9, are from before 3.0.0. With it nobody presses Move, Switch or Go back, and all that’s left to do by hand is what “When it has to come” ([moving across](moving-across.md)) says is somebody’s own. Each part is an area and who it’s for:

| Say | And |
| --- | --- |
| `diary:owner` | It’s offered to the owner, and to nobody else |
| `diary:ask` | It’s offered to everyone who has something there, and moves when they press Move |
| `diary:all` | It begins by itself, the next time each person opens InFlite |
| `diary:must` | The same, and it goes on to the end by itself. They’re told on one page, with nothing to refuse, and nobody can take it back, the owner included ([moving across](moving-across.md), “When it has to come”). `astra:must` may be said, but Astra is opened a step at a time (section 3, “Astra, when its turn comes”), so it isn’t: it’s `astra:all` |

Whoever has something that may move is offered all of it in one press: as they come in for the first time, or at the top of their Day ([moving across](moving-across.md), “All of it at once”). That goes with `ask`. With `all` or `must`, it begins before they’ve said anything. While `MOVES` is empty nobody’s offered anything, and an area added later is offered to people who said “Not now” to the others.

Somebody who joined here, and has nothing in the older InFlite, is offered nothing with `ask`, so nothing of theirs has moved, and they’re counted among those who haven’t come across. Before the older one can be stopped, press “Bring theirs across” beside each of them in Settings, People, or have a release that says `all` or `must`. It moves nothing, and from then on their things are kept here.

Each step below is a release of its own, one minor number up, with a yes of its own. Put a week between them.

**First, the calendars people follow.**

1. **Owner.** Say yes to one small change in the accounts repository: `functions/_gen2.js` gives InFlite 2 the address of each calendar someone follows (`POST gen2/calendars`, with the key from section 1).
2. **Builder.** Merge it before `MOVES` has `diary` in it, and watch the deployment until it’s green.

Without it, each person pastes each calendar’s address once, and until then those calendars still arrive through the older InFlite. If it goes live later, InFlite 2 asks again within a day and goes on by itself. *To go back:* take the change out. Calendars already connected carry on.

**Then each area,** in this order: `diary`, `files`, `photo` on another day, then `weather`.

1. **Builder.** Practise it on staging, to the end ([staging](staging.md), “Practise moving across”).
2. **Owner.** Turn notifications on in InFlite 2, on every device that should ring. Reminders wait for that.
3. **Builder.** Release with `diary:owner`, and count before and after as in section 3.
4. **Owner.** In Settings, From the older InFlite, press Move. A full diary takes about five minutes, and files take as long as they’re big. It goes on if InFlite’s closed.
5. **Owner.** Look at both numbers of each part, and at what’s under “Still in the older InFlite”. Then live with it for a week, and look for what’s in the table below.
6. **Owner.** Say yes to everyone. **Builder.** Release with `diary:ask`, so that it’s theirs to say. `diary:all` begins it without asking.
7. **Builder.** Look at `live`’s errors for a day, and at How InFlite is running. Anyone whose move has stopped is told in their own Settings, with what to do.

| Area | During the week |
| --- | --- |
| `diary` | Connect any calendar it asks for. A reminder rings once and not twice, a repeating one comes round, and something added in the older InFlite arrives. With notifications on, the morning summary has come by itself, at the time it had: Settings, Notifications says so, and the next morning there’s one and not two |
| `files` | Open a few in both: the biggest, the oldest, and one with earlier versions. Replace one in the older InFlite, and see it replaced here |
| `photo` | Change it in one, and see it change in the other |
| `weather` | Home and every place are right, and so are the units. With notifications on, rain and warnings are on here by themselves, at the places they were (“Rain and warnings”, in Weather), and there’s one notice and not two |

Files that come count towards the room each person has here, which is 1 GB (`ROOM_GB`), but the move doesn’t stop at it: all of them come. Settings says so where it offers the move, though with `files:all` it has mostly begun before anybody reads that. Somebody with more than that sees it in Storage and in Library, and can’t add another file until they’ve cleared some.

*To go back:*

| Who | Do |
| --- | --- |
| One person | They press “Go back to the older InFlite” in Settings, From the older InFlite. What they’ve changed in their diary here is sent there first. Files and places they’ve added or changed here stay here |
| Somebody’s that moved with `must` | There’s no going back: while `MOVES` says `must`, it’s refused, and there’s no button |
| Nobody new | Take the area out of `MOVES` and release. What hadn’t finished moving goes back by itself, and what had moved stays moved. Changes made in the older InFlite still come to a diary, but no longer to files, places or a photo |
| The release itself | Section 3. First take everything out of `MOVES` and release, or somebody could begin as it goes back. What had moved stays moved. It never goes back past 2.1.1, even once everyone has gone back. 2.9.0 and before don’t know `must`, and take it for nobody: the same, so what had moved stays, and what hadn’t goes back by itself. Going back to 2.5.2 is done with 2.5.2’s own `MOVES`, which is empty: don’t fill it in. With training in it, 2.5.2 could switch somebody’s without looking again at what comes out differently |

## Money, from 2.3

From 2.3, InFlite 2 can price holdings by itself, and what the owner has in the first generation’s Markets can move here. [Moving across](moving-across.md), “How Money moves”, says what each step does. Until it’s moved, Markets goes on being where it’s kept.

**The owner decides first:**

| What | Until you say |
| --- | --- |
| **Where prices come from.** The one built in is free and needs no key, but it comes with no promise that it goes on, and no right to pass its prices on. That’s fair for a household to try. Before Money is offered more widely, choose one that’s licensed for it | The built-in one |
| **This year’s ISA and tax allowances.** Check them against gov.uk each April | As they’re written in the code |

Two things are settled. **News** of a company is shown on its page, and comes from the same place as prices, on the same terms. **No amounts on a locked phone**: the evening summary says only that it’s ready, until each person turns on “Amounts in notifications” for themselves, in Settings, Notifications. Nobody can turn it on for anyone else.

Three settings go with that. They’re `vars` in `services/core/wrangler.jsonc`, the live site’s and staging’s each their own, and take a release. None has to be there.

| Setting | What it does | Without it |
| --- | --- | --- |
| `PRICES_URL` | Asks another address for prices, searches and news. It must answer in the same way as the built-in one: a service with answers of its own needs a small file beside `services/core/src/prices/source.ts` first (**builder**) | The built-in one |
| `RATES_URL` | Asks another address for exchange rates, in the form the European Central Bank publishes them | The bank’s own page |
| `PRICES_NEWS` | `yes` shows news, and is what both have. Anything else doesn’t | No news |

Only symbols, a trust’s or a fund’s listed name (to find its news), and what’s typed in a search are ever sent to them: no name, no account and no amount.

**Then the move:**

1. On staging, move it, go back, and move it again, comparing both each time ([staging](staging.md)).
2. **Owner.** Say yes. **Builder.** Add `money:owner` to `MOVES` for `live` in `services/live/wrangler.jsonc`, and release.
3. **Owner.** In Settings, From the older InFlite, press “Move my investments”. It counts both sides first, and stops if anything differs, saying what.
4. **Owner.** Open both, and compare what each holding is worth and what it’s all worth. A few pence can differ: each asks for its prices at its own moment.
5. Markets’ alerts and evening summary stop by themselves once this one can tell you instead.
6. Set your goal and monthly amount again. They were only ever on your old phone.

*To go back:* press “Go back to the older InFlite” in the same place. Markets has everything it had, and its alerts and summary come back as they were. Buys, sales, interest and alerts it has no place for are listed there and kept, and are put back if you move again. Do it before putting a version from before 2.3 out (section 3).

**In the first week,** look for `prices` in `inflite2-core`’s errors. If the source often refuses, people see the last price it gave and when that was. Nothing else is held up.

## 9. Fitness and routes

From 2.4.1, Fitness and planning a route are InFlite 2’s own. [Moving across](moving-across.md), “How Fitness moves”, says what comes and what stays. Each step below waits for the owner’s yes to it.

| Release | `MOVES` gains | Then |
| --- | --- | --- |
| 2.4.1 | Nothing | Nobody has moved. People with training in the older Fitness see its pages, as now. Anyone without has the new one |
| 2.4.2 | Nothing | As 2.4.1, with what’s below the table |
| 2.5.1 | Nothing | As 2.4.2: nobody’s training moves with it (section 3, “2.5.1”) |
| 2.5.2 | Nothing | As 2.5.1. A page whose live connection hangs as it opens gives up on it after ten seconds, looks for what it missed, and tries again. No database changes, so it can go back to 2.5.1 |
| 2.6.1 | `fitness:owner`, and with it `diary`, `files`, `photo` and `weather` for the owner | The owner is offered everything from the older InFlite in one press. Training is copied, counted, and used here with no second press only if it all agrees. Nobody else is offered anything. No database changes, so it can go back to 2.5.2, whose own `MOVES` is empty: what was still on its way goes back by itself, and what had moved stays moved |
| 2.7.1 | Nothing | Fitness’s pages are laid out again: a row of six on a phone, with Ride, You and Explore, how ready somebody is, and their limits against the time before. It only reads. No database changes, so it can go back to 2.6.1. Do that for all of it at once: a page left open on 2.7.1 can’t show You’s totals or Explore from an older core, and says so |
| 2.8.1 | Nothing | Everybody’s Weather changes: a commute, a page arranged as they like it and more places a search away, and whoever’s own weather moves here brings the commute and the page with it. The forecast is put right by what the nearest airport has reported, in Weather, on Day and in what people are told. Weather by itself is in it, at an address nobody’s given yet (section 10, “Weather, by itself”). `live` has a database change that only adds, so it can go back to 2.7.1 for as long as that address isn’t given and no device is told only of the weather |
| 2.8.2 | Nothing | As 2.8.1, and what `weather.inflite.ai` waited for. Somebody signing in there keeps every place that was only on the device, however near another it is: each goes from the device only once InFlite says the account has it. Places an older account left in a browser show there with nobody signed in, and are offered to nobody else. What the older one still tells a device can be turned off there. Nothing else ends it but its owner asking for it here instead, which is about that device alone. Rain that couldn’t be told of the first time is told of once, by one app on each device, and by both where the names can’t say which device is which. Weather’s tips are put right. “Take an umbrella” and “Maybe an umbrella” name the likeliest hour with that hour’s own chance, and say so if it’s raining now. “Heavy rain” names the heaviest hour. “Snow” is only for 3 degrees or less. “Icy patches” and “What to wear” read better. No database changes, so it can go back to 2.8.1 for as long as that address isn’t given |
| 2.8.3 | Nothing | As 2.8.2, but for Weather at an address of its own: being told of rain and warnings from there is for that one device. The older Weather’s list is left as it is, so it goes on telling anybody’s other devices, and tells them all again if the address is given back. |
| 2.8.4 | Nothing | As 2.8.3, and only the app changes: the orb that means Ask is alive, and still where there’s no graphics chip or somebody would rather nothing moved. (2.5.3 had it for a few minutes, and 2.6.1 to 2.8.3 were made without it.) No database changes, so it can go back to 2.8.3 |
| 2.8.6 | Nothing | An iPhone is no longer asked to make the page shorter for its keyboard: from iOS 27.3 it could stay short once the keyboard had gone, with the places halfway up the screen. No database changes, so it can go back to 2.8.4. |
| 2.9.0 | Nothing | As 2.8.6, and nobody new here is offered a move of nothing: live asks the older InFlite whether it holds anything of theirs, and says nothing until that’s known. The move’s page never says more is here than live knows. Ask reads every hour of the day it’s asked about before it calls it dry. Fitness has five small mends, pacing goes again when InFlite was too busy for it, and a tab is named for what’s open. No database changes, so it can go back to 2.8.6. |
| 3.0.0 | `must`, for everybody and everything that moves (section 8): diary, files, photo, weather, fitness, money, mail and chat | What anybody kept in the older InFlite comes here by itself from the moment they sign in, and can’t be refused or sent back. They’re told once, on a page with one button, and go on while it comes. Everyone’s training is used here once it all agrees; what comes out differently is said, and used. What couldn’t be brought is named, and tried again once a day. The owner’s mailbox moves by itself, as the live site is joined to the older Mail now, and Cloudflare’s rule for it is still moved by hand (section 5, step 7). Everyone’s chats change over together once nobody’s missing. It can be given `inflite.ai` (section 10). What one person hasn’t sent is never sent as another who’s come in since on the same browser. An open page hears at once that its account has gone, and whoever’s helping somebody back in, that it’s over. Alerts of the weather and Ask have small mends. No database changes, so it can go back to 2.9.0, which leaves what has moved where it is (section 10, “If something’s wrong”) |
| Later in 2.4 | | Astra’s own pages |
| The last of 2.4 | | The older pages come out. Only once everyone has switched, nobody has gone back for a fortnight, and Astra has been open to all for a month |

**What’s in 2.4.2.** In Fitness, a recording with a reading only now and then has its moving time, and a speed nobody goes at isn’t shown. Whoever’s Fitness is still in the older InFlite has its own menu on Routes. A recovery key is taken out of what’s sent in a report, however it’s written. A page opened in the first minute after a release waits for its files, and opens by itself. In Chat, a message that hasn’t gone after 30 days stops, and is kept until it’s sent again or deleted. Company news is looked for by the company’s name too. *Known:* a recording with power only now and then has a low average, because InFlite doesn’t make up what wasn’t read.

**Before 2.4.1**

1. **Builder.** Practise it on staging, to the end ([staging](staging.md), “Practise Fitness and routes”).
2. Ways say where to turn from 3.6.0, by InFlite’s own planner. Before that, one character in the older one had to be changed for it. Nothing needs that now.

**Once 2.4.1 is live**

1. **Builder.** Plan a loop and a way through three places at once, somewhere real.
2. Look at both on a map. “Send to a bike computer” says when a way has no turns. If it has them, save it there as a TCX, and check three or four in the file against the map, one of them a roundabout.
3. **Owner.** Send one to a cycling computer, and see that it opens there with its turns.
4. Look at `inflite2-routes` for errors for a day.

**Then the owner’s own**, with `fitness:owner`:

1. **Owner.** Nothing has to be connected first: rides go on coming through the older InFlite. If Garmin or Strava has been set up for InFlite 2, connect it here before the older one is ever stopped, as their sign-ins can’t be brought. Turn notifications on, on every device that should ring.
2. **Owner.** In Settings, From the older InFlite, press “Bring it here” for your training. Six years of rides may take up to an hour. It goes on if InFlite’s closed.
3. **Owner.** Look at both numbers of each part, at anything it names, and at a few old rides beside the older app. It may say that your form or your plan comes out differently here: that doesn’t stop the switch, but have the builder find out why first. Then press “Use Fitness here”, which is the switch.
4. **Owner.** Live with it, and with the plan, for a fortnight. See a ride arrive once, the usual ride appear once, one morning notice and not two, and the planned route on its day.
5. **Builder.** Release with `fitness:ask`. Whoever has the fewest rides goes first, if they agree, and does the switch and the way back once each, before anybody else with years of them.

*To go back:*

| Who | Do |
| --- | --- |
| One person | They press “Go back to the older InFlite” in the same place. Every ride is there once. What was recorded here stays here, and can be downloaded. Routes made here stay here |
| Nobody new | Take `fitness` out of `MOVES` and release. What hadn’t switched is undone by itself, and what had stays |
| The release itself | Section 3. It can’t go back past 2.4.1 while anyone’s training lives here |

**Decide in the first minutes.** From the moment somebody new opens Fitness, InFlite can’t be put back past 2.4.1, and since they’ve nothing to go back to in the older Fitness, that doesn’t lift. Only opening Fitness does it: Settings and pages with a map don’t. A route planned in 2.4.1 and then changed on 2.3.1 loses its turns and the places on its way, even once 2.4.1 is back; one that isn’t changed there keeps them. After going back to 2.3.1, a rowing activity from Garmin, Strava or Apple Health may not open there. It’s kept, and opens again on 2.4.1. If a Garmin was still bringing its first years of activities, the rest wait until 2.4.1 is back.

## 10. Give InFlite 2 the older addresses

Each of the older InFlite’s addresses can be given to InFlite 2. It’s done by laying a route over the address in Cloudflare. Nothing of the older InFlite’s is moved, changed or deleted by that, and it goes on running behind the address, as that’s where everybody’s things are brought from. The addresses and their steps are in `tools/doors.mjs`, and only `tools/switch.mjs` lays one.

```sh
node tools/switch.mjs live home          # says what it would do, and what’s still in the way
node tools/switch.mjs live home --go     # does it
node tools/switch.mjs live money --back  # gives one of the apps’ own back
node tools/switch.mjs live --look        # what’s given now, and who has come across
```

With `--go` it looks at what has to be so first, tries one path nobody uses, lays the rest, and watches from outside for two minutes. Anything wrong for twenty seconds, and it puts back what was there by itself. Stopped halfway, it can be run again.

No step is about georgefarrowgreen.com, Fit Studio or Kitchen Diary, but they share things with the older InFlite. On the live site it looks at the first two before and after every step: their front pages, and what they say to somebody who isn’t signed in. **Owner.** Before each step and after it, open all three and sign in to each. It can’t do that part, and it doesn’t look at Kitchen Diary at all.

### 3.0.0: `inflite.ai`, in order

From 3.0.0 InFlite 2 is at `inflite.ai`, and whoever signs in there has their things moved. There’s no going back to the older InFlite. **One release does it all**: before the address is given it goes by `2.inflite.ai`, and from the minute it is, what InFlite sends people leads to `inflite.ai`. So nothing has to be released on the day once it’s out.

| | Whose | What | How long it’s good for | If it’s wrong |
| --- | --- | --- | --- | --- |
| 1 | Builder | 3.0.0 on staging, with `must` for each area in `MOVES`, and the practice there: `node tools/practice.mjs home --env next`, and `home done` once it’s all been seen | A fortnight from when the address was given there, and only for this release (below, “The practice”) | Put staging back a release: `node tools/release.mjs next --back 2.9.0` |
| 2 | Builder, once the owner says yes | 3.0.0 on live (section 3), with `must` in live’s `MOVES` too, as it’s kept: `diary:must,files:must,photo:must,weather:must,fitness:must,money:must,mail:must,chat:must`. The older Mail is joined in it (section 5, “Once, before step 4”), its database by its id: a release stops without it. Whoever signs in at `2.inflite.ai` is moved from now | Until the next release | `node tools/release.mjs live --back FILE`. If a build trigger did it, FILE is the line kept from its log (section 3) |
| 3 | Builder | Look for who’s in the older InFlite: `node tools/older/accounts.mjs live`. Run the command it prints, which tells InFlite of them. It reads ids alone | A day, so do it on the day | Look again |
| 4 | **Owner** | Settings, People, the page about the older InFlite: press **Bring people across** until nobody’s left. It asks for a passkey. No release can do this | For good. Somebody who joins the older one later needs 3 and 4 again | Whoever couldn’t be brought is shown there. Press again |
| 5 | Builder | Ten minutes later, look without changing anything: `node tools/switch.mjs live home`. It says everything still in the way, and how many people have things only in the older InFlite. Astra’s are named by themselves: they come by themselves but may be taken back, so they aren’t waited for | A quarter of an hour | It names what to do for each |
| 6 | **Owner** | Say yes to that number of people being moved as they sign in, and to there being no backup | Both until the end of 31 January 2027 (`OWNER_SAID`, in `tools/across.mjs`) | |
| 7 | Builder | `node tools/switch.mjs live home --go --no-backup --without N`, with that number, from any computer or by a build trigger | It watches for two minutes, and takes the address off again by itself if InFlite 2 doesn’t answer there | “If something’s wrong”, below |
| 8 | **Owner** | Open `inflite.ai` on a computer and a phone, and sign in. Open georgefarrowgreen.com, Fit Studio and Kitchen Diary, and sign in to each | | The same |
| 9 | Builder | Stop the check on GitHub called `signin-check`: it starts at `inflite.ai`, and would say that sign-in is broken | For good | Start it again |

**Before 7, while `status.inflite.ai` is still the older one’s.** Its check called “Today API” asks `inflite.ai` for something only the older InFlite answers. Once the address is InFlite 2’s it would say, for good, that Today needs attention, and tell the owner and whoever asked to be told. **Owner.** Say yes to that line being taken out of `functions/_monitorlist.js` in the accounts repository, and put that live. Its other checks have addresses of their own, or go on working.

Not on the list, as there’s nothing to do: return addresses, while InFlite isn’t set up at Google, Microsoft, Strava or Wahoo (the switch looks, and asks if it is); telling the others, who know; and a second release. `2.inflite.ai` was taken away the same day (3.0.3).

**If something’s wrong.** The address stays InFlite 2’s. Put the release before back out, `node tools/release.mjs live --back 2.9.0`, which a trigger can do too (section 3): 2.9.0 answers at `inflite.ai` too, whoever was signed in still is, and everyone else gets in with the same passkey, or as they did. What 3.0.0 has moved stays moved. What it was in the middle of waits or is undone, for everyone whose move 2.9.0’s own `MOVES` doesn’t allow, and begins again by itself once 3.0.0 is out again. Or mend it, and release that.

**The older InFlite isn’t touched.** It goes on running behind the address until everybody’s things are here, and nothing of it is closed, emptied or deleted before there’s a backup, less than a week old: without one it’s the only other copy.

### How each person gets in, on the first day

| Who | What they do at `inflite.ai` |
| --- | --- |
| Has a passkey made at `inflite.ai`, in either InFlite | Signs in with it |
| Is signed in to the older InFlite in that browser | Presses “Continue”, the only button there is. With a passkey that works here, it’s asked for. With none, it knows them all the same, and they make one |
| Has only a password, or a passkey for `georgefarrowgreen.com` | Presses “Carry on from the older InFlite”, or “Sign in as I did before”. That opens the older sign-in at `inflite.ai/auth`, which takes either, and brings them back. Then they make a passkey |
| Was signed in at `2.inflite.ai` | Signs in once more, as a browser keeps each address apart. The same passkey works |
| Has an icon, an open tab or something unsent from the older one | It becomes InFlite 2 the next time it’s opened with a connection, and sends what was waiting ([moving across](moving-across.md), “What a device may still be holding”) |
| Has no connection | Sees the older one, as the device kept it, until there’s a connection |

### The order

Each is a yes of its own from the **owner**.

| | What | How | Before it can |
| --- | --- | --- | --- |
| 1 | Everyone brought | `node tools/older/accounts.mjs live` looks for who’s there, and prints how to tell InFlite. Then Settings, People, the page about the older InFlite: “Bring people across”. From 3.0.0 their things move as each signs in ([moving across](moving-across.md)) | Nothing |
| 2 | InFlite 2 answers at both addresses | 2.5.1, an ordinary release (section 3). It can go out before 1 | Nothing. But before 5, whichever of Google, Microsoft, Strava and Wahoo InFlite is set up at is given both addresses as somewhere people may come back to |
| 3 | The spare names, then the status page | `spare`, then `status`, then a release of the status page that calls itself `status.inflite.ai` ([the status page](status.md), “At `status.inflite.ai`”) | The new status page has run for a fortnight, or, until the end of 6 January 2027, the owner has said to go on without (`OWNER_SAID`, in `tools/across.mjs`). And the one that’s out has both addresses in its `ORIGINS`, as it does from 2.5 |
| 4 | Money, Weather and Mail’s own addresses | `money`, `weather`, `mail`, one at a time | Nobody’s things of that part are only in the older one, and it’s been quiet for a week. For Weather, 2.8.2 or later is out (below, “Weather, by itself”) |
| 5 | **`inflite.ai`** | `home` | “3.0.0”, above. It doesn’t wait for 3 or 4 |
| 6 | InFlite 2 calls itself `inflite.ai` | By itself, within a minute of 5, and ten for its emails (`HOME` in `web`). From 3.0.3 `ORIGIN` is `inflite.ai` too | 3.0.0 |
| 7 | Chat and Fitness’s own addresses | `chat`, `fitness` | `inflite.ai` has been here a fortnight, and what’s out has had it as its `HOME` for a week, by the dates Cloudflare has of its releases. For Chat, everyone’s chats have also lived here for the 35 days it’s kept in step with the older one, and everyone who uses it can open their old messages here |
| 8 | `2.inflite.ai` is taken away | 3.0.3, then its domain is deleted in Cloudflare. Done on 24 December 2026 | 3.0.0 |
| 9 | After 30 quiet days, “Stop using it” | The owner’s page in Settings | `node tools/ready.mjs live --older` agrees on every line, and there’s a backup less than a week old |
| 10 | 30 days after that, InFlite 2 without its ways to the older one | A release | Everybody’s things are here |
| 11 | The older InFlite closed, a piece at a time | Below, “Turning the first generation off” | 10, and a new backup |

**Without the waits, as the owner said on 31 December 2026.** They chose to close the older InFlite now and to delete nothing of it: its Workers, databases, files and secrets all stay. So until the end of 7 January 2027 rows 4 and 7 don’t wait for their days (`OWNER_SAID`), and until the end of 31 January row 9 doesn’t wait for its 30 (`NO_MONTH`, in web’s settings). Everything else still has to be so: nobody’s things may be only in the older one. A copy of its three databases and `BIO_KV` was made that day in the private store `inflite-older-backup`, and each database was put back from it and counted. It’s in the same Cloudflare account and has no files or secrets in it, so it isn’t the backup below, and nothing may be deleted on the strength of it.

`astra` waits for a release of Astra for Mac that doesn’t name the old address, and for `inflite.ai` (5), as it leads to `inflite.ai/astra`, which the older InFlite doesn’t have. It holds nothing else up. When both are so: `node tools/switch.mjs live astra --go --mac-done`. On GitHub, tick the box about Astra for Mac.

### Weather, by itself

`weather.inflite.ai` doesn’t send people to InFlite, as the others do. InFlite 2 answers there as Weather alone: the same forecast from the same place, with its own name, its own icon and its own copy on the device. Anything there that isn’t the weather opens InFlite.

1. **Builder.** 2.8.2 or later is out: 2.8.1 answers there too, but can lose a place kept only on a device as its owner signs in. On staging first: `node tools/switch.mjs next weather --go`, then everything in [staging](staging.md), “Weather, by itself”.
2. **Owner.** In the accounts repository, add `https://weather.inflite.ai` to `HUB_ORIGINS` in `wrangler.worker.jsonc` and `wrangler.gfg.jsonc`, and put that live. Until then the checks say No to it, and Mail and Chat there can’t ask for a passkey made at `georgefarrowgreen.com` as proof of who someone is. It isn’t about signing in: such a passkey never signs anyone in to InFlite 2, with the setting or without it. It only confirms that it’s them, or opens their key. Someone who has no other gets in as they do at InFlite itself.
3. **Owner.** Say yes, and then: `node tools/switch.mjs live weather --go`. It stops while anybody’s places or notices are only in the older Weather, and says how many people that is and how many of them have an account here. That’s everyone who has any there, by its own tables, less those whose account here has moved them, by core’s: somebody brought here a minute ago is still counted, so is somebody whose account here is being removed, and somebody here who never had any there isn’t. If either can’t be read, it stops. `MOVES` lets Weather’s things come for the owner alone, so signing in here wouldn’t bring theirs. Going on without them, or before it’s been here for a week, is the owner’s to say, each by itself, and `OWNER_SAID` in `tools/across.mjs` has until when each holds: 31 December 2026, for both. How many people that is isn’t written there, as anybody can read it. It’s typed on the day: add `--without N` to the command, with the number the owner has said yes to, which is for all of them, here or not. If there are more than that by then, it stops. If not, it goes on, and says how many are left as it does. Staging takes a number too, to practise with, but counts by another rule ([staging](staging.md), “Weather, by itself”). The count is of accounts. Devices the older Weather tells with nobody signed in aren’t in it, and are said beside it, only so that it’s known: they go on being told until somebody presses “Turn them off” there. It’s given from the owner’s machine and not from GitHub, whose logs are public. It tries signing in there before anybody’s page changes, watches for two minutes, and goes back by itself if anything’s wrong.
4. Afterwards, on a phone that had the older Weather: it opens as the new one with a connection, has the places that were kept on it, and asks them to sign in once. Rain is told of once, by this InFlite. The older InFlite’s own notifications go to a device by its address at `inflite.ai`, which Weather can’t see from its own, so somebody who has those on too would be told twice: “Rain and warnings” says what the older one is still set to tell their devices and, once their places have come across, that it’s stopped in InFlite itself, by “Tell me about rain and warnings” there. It goes on after `inflite.ai` is this InFlite’s too, until InFlite is opened there on that device and signed in to. All that says two notifications are for one phone is what it’s called, so somebody with Weather on one iPhone and only InFlite on another chooses “Tell it too” for the second, in InFlite’s Settings, Notifications.
5. Somebody with an account in the older Weather and none here sees the places it left in that browser, though what they change there isn’t sent to that account. A device it tells goes on being told, and pressing one of those opens its place, until they press “Turn them off” there: the older one then forgets the device the next time it tries it, and its own page doesn’t turn them on again. At this address a browser can only be told by one of the two, and signing in moves nothing: the older one goes on telling that device, and Weather says so, for the owner as for everybody else. “Tell me about rain and warnings” says what would stop, and what’s chosen here that the older one doesn’t tell of, and “Tell me here instead” begins with the same places, on that device alone. The older account’s own list isn’t touched, so each other device of theirs goes on being told by the older one until it’s pressed there too. If this one can’t start once the older one has stopped, it says that neither tells the device, and to press again. Closed before that, this one starts by itself the next time Weather opens there. Signed out before that, Weather says once that the older one has stopped. Otherwise only one thing happens by itself: where the older account has nothing left to tell of, as when it was moved in InFlite itself, and rain or warnings are chosen here, the device is told from here. An older account that isn’t linked to theirs has “Turn them off” in the same place. Signing in takes a passkey for `inflite.ai`. Without one, “Carry on from the older InFlite” there leads to InFlite, where they carry on as themselves, make one, and are brought back. Weather inside the older InFlite is as it was for them.

The older InFlite’s own Worker has a route over `weather.inflite.ai/*` already, from before it was a domain of its own, and over Finance’s, Fitness’s and Chat’s. It’s in none of its settings. The switch knows them (`THEIRS` in `tools/doors.mjs`): it makes that route this InFlite’s in one go, and going back makes it the older one’s again. If that can’t be done, the route is taken off, and the same Worker answers without it. Any other route there still stops it, and one laid by hand since is left, and said.

What the older Weather’s own `/api` answered there goes on being answered by it, as the older InFlite’s pages ask it for the weather. So does this InFlite, for whoever hasn’t moved. `inflite-apps` has to stay until neither does. The browser sends it whoever’s signed in at that address, so nothing it answers under `/api` there may be a page.

*To go back:* `node tools/switch.mjs live weather --back`. The older Weather opens there again with what it had. Places added since stay in InFlite 2. Whatever was told from here, the older account still has its own list, so each device is told by the older one again: at once if it never stopped, and otherwise once its page is opened there. A device somebody pressed “Turn them off” on stays off until they turn it on. What was moved in InFlite itself stays with InFlite 2, unless they press “Go back” for Weather there. A device that had notifications from the new one is in InFlite’s Settings, Notifications, as “Weather on” and its name: remove it there, and InFlite tells them of the rain itself.

*If what’s laid can’t be read,* going back to a release from before 2.8.2 is refused, unless `weather.inflite.ai` answers as the older InFlite’s at both `/version` and `/v2/health`. **That’s unproven:** nobody has yet seen what the older one answers there, only its code. Before relying on it, look from a machine that can reach it: `/version` should say `"app":"weather"` with a build, and `/v2/health` anything but InFlite 2’s own version. Otherwise make the routes readable, or give the address back first.

### Before `inflite.ai`

It’s refused until all of this is so, and says which isn’t. To look without trying: `node tools/ready.mjs live --switch home`.

1. **Owner. A backup**, less than a week old. For `inflite.ai` the owner has said it can go on without one, until the end of 31 January 2027: add `--no-backup`. That’s for giving the address alone. Closing any of the older InFlite still needs one:

   ```sh
   node tools/backup.mjs live --to ~/inflite-backup
   ```

   It copies every database and file, puts the databases back on your computer, counts them, starts the older InFlite on them, and locks it all in one file with words you type. The words aren’t kept anywhere, so put them in your password manager. It needs a folder outside any repository, room for twice what’s kept, and the accounts repository beside this one with its packages (`npm ci`, in its `.tools/tests`), as it’s that InFlite it starts. Keep the file in two places that aren’t Cloudflare. If there are many files, make a read-only key for R2 first and set `R2_KEY_ID` and `R2_KEY_SECRET`. End the key when it’s done.

   To open it again: `node tools/backup.mjs open FILE --to FOLDER`.
2. **Builder. The practice on staging**, less than a fortnight old, and by the release that’s out: `node tools/practice.mjs home --env next` is the list.
3. **Owner. Everyone brought.** Someone who has never opened InFlite 2 stops it too, until they’ve been brought: nobody may meet a closed door. Their things may still be only in the older one, but no more people’s than the owner has said (`--without N`), only until the end of 31 January 2027, and only where what’s out moves them as they sign in (`must` in `MOVES`) and can read the older InFlite from behind the new address. The switch looks at each of those itself. On the day, look for who’s there once more (`node tools/older/accounts.mjs live`), as somebody may have joined it since, and bring them. A look is good for a day. Then `node tools/ready.mjs live --older` has to say Yes as well to the accounts, the names and Chat keys, the passkeys, the ways back in and the owner. The switch doesn’t look at that itself. The lines under those are for later, before the older one is stopped.
4. **Builder.** The release that’s out knows both addresses, nothing’s in the middle of moving, and nothing’s wrong on the status page.
5. **Owner.** Whichever of Google, Microsoft, Strava and Wahoo InFlite is set up at has both addresses. The switch sees by name which those are. With none, it says so and goes on. With any, only you can see that it’s done, so say it: add `--returns-done`.

The backup is noted on the computer it was made on. Without `--no-backup`, `inflite.ai` is given from that computer, and not from GitHub.

**The practice** is written down on staging itself, and nowhere else, so any computer or build can see it. While staging’s database can’t be read, the live address isn’t given. The switch writes there that the address was given and held for its two minutes, and `home done` that it was all seen, once it has looked again itself. Giving the address back, or giving it again, takes that off. Then the live address is given only if what’s out on the live site is what was practised with: the same number, and the same services. Each release says in Cloudflare which commit it was sent from, with a mark of what its services were made of, so a later commit that only changes a tool, a test or these pages needs no new practice. A change to a service does, and so does one to live’s own settings. So release from a copy with everything committed: one that isn’t can go out, and nothing can be practised with it, or given.

A page of the older InFlite that’s open on the day, with a reminder it couldn’t send, doesn’t become InFlite 2 by itself. It has to be closed and opened again ([moving across](moving-across.md), “What a device may still be holding”). A small change to the older InFlite would mend that. It’s live, so it’s a yes of the **owner’s**, before this.

### Going back

| From | How | Afterwards |
| --- | --- | --- |
| One of the apps’ own addresses | `--back` with its step | The older app opens there again. What it kept on each device was never touched |
| The status page’s | Give it `status2.inflite.ai` again first, in its `routes`, `ORIGINS` and `OWN`, and release it ([the status page](status.md)). Then `--back` with `status` | The older status page is there again. Whoever asked the new one to tell them, at that address, has to ask again at `status2.inflite.ai` |
| Chat’s, Fitness’s and Astra’s | `--back` with its step | The same. Astra’s older page signs in at `inflite.ai/auth`, which goes on |
| `2.inflite.ai` taken away | A release with it in web’s `routes`, and in `ALSO` and each `ORIGINS` | `2.inflite.ai` can be used again, within minutes |
| After 9 | “Use it again”, on the owner’s page | Everyone can, at once |
| After 10 | The release before | The same. Its secrets were left where they were |
| After 11 | The backup | This is the only slow one, which is why it’s last |

`inflite.ai` isn’t given back: “If something’s wrong”, above, is what’s done instead. To give one of the others again, it’s the same command.

A release never touches these routes, and says so if one changed while it ran. It won’t go back to a version from before both addresses were known while any is laid, as that version would answer nobody there. 2.5.1 and later know both.

## Releasing from GitHub

“Put InFlite 2 on staging or live” is started by hand. It runs every check, then does the release in section 3. It does nothing without a token, and GitHub shows it only once the file is on the repository’s default branch (section 3).

**Owner**, once:

1. In Cloudflare, make two API tokens, one for staging and one for live, each from the template “Edit Cloudflare Workers”, for this account and the zone `inflite.ai`. It has Workers Routes edit in it, which giving an address needs. Add Zone read, D1 edit and Queues edit. To have it check mail too, add read for Email Routing rules. Give each an end date.
2. On GitHub, make the environments `inflite2-staging` and `inflite2-live`. Give **both** yourself as a required reviewer. Let the live one be used only from the branch `claude/inflite`, and staging only from that and the branch being worked on.
3. In each, set `INFLITE2_CLOUDFLARE_TOKEN`, with its own token, and `INFLITE2_CLOUDFLARE_ACCOUNT`.

Staging is separate in its data, but not in what its token can do. Cloudflare’s tokens cover the whole account, so staging’s could change the live site and the first generation too. That’s why it asks for you as well. Having two means either can be ended by itself.

It never sets InFlite’s own secrets: those are put in by hand, once. Each release keeps a note of what was running before it for 90 days. To go back, start it again, choose “go back”, and give it the number of the run to undo. It’s held to how far back it can go, as it is by hand (section 3).

“Switch” and “switch back” are there too, with the step to choose, and a box to tick for `astra` (section 10). Live’s `weather` and `home` can’t be given from there, only given back: what’s said of them has counts of people in it, and the logs are public. They don’t run the checks first, and “switch back” waits for nothing that’s already running, so going back is quick. If a switch is still running, cancel it first.

*To take it away:* delete both tokens in Cloudflare.

## Turning the first generation off

A later decision, and the owner’s alone. Nothing here does it. Two things come first.

**Its people have moved.** Everything in section 10 is done as far as line 10, and `node tools/ready.mjs live --older` agrees on every line.

**InFlite 2 no longer needs it.** It still does, for:

| What | Needed for | Before it can go |
| --- | --- | --- |
| The Worker `inflite-apps` | Carrying on with an account; calendar, notes, people and reminders, for anyone who hasn’t moved (section 8); Weather’s data; Fitness, routes and Astra; Markets; chats; Status | Each has a home of its own in `gen2`, and its data has been copied and checked |
| The Worker `inflite-email` | The owner’s mailbox at `inflite.ai`, and the rule that sends mail there. Once both have moved (section 5): whatever still arrives the old way, and going back | Mail has come straight here, 30 days have passed with nothing by the old way, and 2.5 is live. `npm run ready -- live` counts the days |
| The Worker `inflite-routing` | The older Fitness’s route planner | Once nobody plans rides in the older Fitness. InFlite has its own from 3.6.0 ([roads](roads.md)) |
| `today/public` in this repository | Fitness’s frame, at build time | Moved into `gen2` |
| `email/src` | Reading mail, bookings, bills and parcels | Done: in `services/mail/reader`. Two tests still run the old one beside it (`same` and `gen1box`), and go with it |
| `tools/hive-local-assets.mjs`, and Hive’s packages at the root | Nothing here: only the first generation’s own build | Done: in `gen2/packages/hive` |
| `pigeon` and `weather` in the accounts repository | Chat’s client and the rain map | Moved into `gen2` |
| `functions/_gen2.js` and `GEN2_KEY` | Everything above that asks as a person | Last of all |

Then, in this order, a week apart, each a yes from the owner. **Make a new backup first, and see it open.** `inflite.ai` may have been given without one, and from here on something of the older InFlite is closed or deleted.

1. **What it sends by itself**: its timer, `workers/ticker`, and its schedules on GitHub. Before that, `node tools/ready.mjs live --older` shows who would stop being told something, and each line is 0, or the owner has said yes to it.
2. **Strava**: end the older one’s subscription and start InFlite 2’s, in the same hour. Change Apple Health’s address on the phone.
3. **Its addresses become InFlite 2’s own.** A release of `web` with `inflite.ai` as its own custom domain, then one of `doors` with the others. This comes before any Worker is deleted: the record that makes `inflite.ai` an address at all belongs to the Worker `inflite`, and would go with it.
4. **The Workers** `inflite`, `inflite-next`, then `inflite-email`. Leave the databases a month longer.
5. **`inflite-apps`, last, and perhaps not at all.** Emails already sent show pictures from it, georgefarrowgreen.com signs in with it, and so does Astra for Mac until its next release. When `/auth` and `/account` aren’t wanted either: `node tools/switch.mjs live settle --go`.
6. **The last release: every device lets go of what the older InFlite left on it.** In `services/web/src/health.ts`, have `/v2/health` say `home: 'settled'` as well, with `home` added to its answer in `packages/contract/src/routes.ts`. From then on, when InFlite is opened on a device, it clears what the older one kept there once all of it was brought or answered 30 days before, and whatever’s left after a year (`app/src/left/aside.ts`). Without this release it stays for good. What’s cleared can’t be had back, so this comes after everything above, when `inflite.ai` will never be given back.

**These stay for good**: `gfg`, with georgefarrowgreen.com, Fit Studio and Kitchen Diary, and what they share with the older InFlite: the database `bio-db`, the store `BIO_KV` and the files `bio-media`. So `bio-db` is never deleted. 
