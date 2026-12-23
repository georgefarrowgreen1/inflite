# Going live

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
for d in identity core mail chat live; do npx wrangler d1 create inflite2-$d; done
```

Where InFlite 2 was put live before 2.2, only `chat` is new: `npx wrangler d1 create inflite2-chat`, before 2.2 is sent.

Before 2.2 is sent, [the status page](status.md) has to be there too. It goes out by itself, on a yes of its own, and the earlier the better.

Then the secrets, each with `npx wrangler secret put NAME --env=""` in the service’s folder. A Worker can’t first be sent without the ones it needs, and the command offers to make the Worker: say yes.

| Secret | In | What to give it |
| --- | --- | --- |
| `GEN2_KEY` | identity, core, live, web | The key from section 1, the same in all four |
| `KEEP_KEY` | identity, mail, live | A new one in each. **Never change one**: what it locked can’t be opened again. Keep them in your password manager |
| `OWNER_GEN1` | identity | Your account id in the first generation (below) |
| `GOOGLE_ID`, `GOOGLE_SECRET`, and the same for `MICROSOFT_`, `STRAVA_`, `WAHOO_` | live | Optional, and can come later. Give each service the address `https://2.inflite.ai/v2/connections/<id>/back` |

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
3. Gives each database its new migrations: identity, core, mail, chat, live. A migration only ever adds, so the version that’s running keeps working.
4. Sends them in order: `routes`, `identity`, `core`, `mail`, `chat`, `live`, `web`. Each is bound only to the ones before it. `web` goes last, so nobody reaches a half-finished release. Each is marked with the release’s number.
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
| 4 or 5 | `node tools/release.mjs live --back FILE`, with the file it named at the start. It puts `web` back first and `routes` last, checks the site, and refuses if that’s too far back (below). |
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

- **What can’t be checked counts.** If Cloudflare doesn’t answer the question, try again before anything else.
- **When a release fails and can’t go back,** what was sent stays and the rest is as it was. It says which. Put right what stopped it, and release again: nothing in between is lost.
- **For one service alone,** `npx wrangler rollback` in its folder asks none of this. Don’t, unless this has said that release is safe.
- **`--anyway`** goes back all the same, and first says what will go wrong. It’s the **owner’s** decision, by hand, and there’s no way to it from GitHub.
- **A release that brings such a thing** adds its line to that file in the same change. So does one that changes how `live` keeps its accounts (`migrations` in its `wrangler.jsonc`), since Cloudflare itself won’t go back past that.

**One address of the first generation’s.** The iPhone app needs `inflite.ai/.well-known/apple-app-site-association` to come from `web`: iPhones read it to let the app use passkeys that belong to `inflite.ai`. The web app doesn’t need it, so it isn’t taken until step 6 of the iPhone app’s, below.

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

1. **Builder.** Join the live site to the older Mail’s own database and storage, which it isn’t until then. In `services/mail/wrangler.jsonc`, after `DB`, add `{ "binding": "OLD_DB", "database_name": "inflite-email-db", "database_id": "…" }`, and after `MAIL`, add `{ "binding": "OLD_MAIL", "bucket_name": "inflite-email-mail" }`. `npx wrangler d1 list` shows the id, which isn’t a secret. A release stops without it, since a new and empty database of that name would look like a mailbox with nothing to bring. Check that the storage is called `inflite-email-mail` there too.
2. **Owner.** In Email Sending, see that `inflite.ai` is there and verified, and that its DMARC record is.

**Then, each with a yes of its own:**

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

No Mac is needed, though any computer is, once, to read the iPhone’s id. Everything Apple asks for is the **owner’s**.

There are two apps, and each needs steps 3 and 4 to itself: `ai.inflite.app.next`, InFlite Next, which is for staging, and `ai.inflite.app`, the live one. Do both at once, or InFlite Next first.

1. Join the Apple Developer Program. Your team id is under Membership details.
2. Settle the bundle id: `ai.inflite.app` is suggested, in `ios/Config/Live.xcconfig`, and `ai.inflite.app.next` for staging. It can’t change after the first upload.
3. For each app, at developer.apple.com, under Identifiers, add:
   - the app group `group.<bundle id>`
   - the bundle id, with App Groups, Associated Domains, HealthKit and Push Notifications
   - `<bundle id>.widgets`, `<bundle id>.share` and `<bundle id>.notices`, each with App Groups

   Then put the app group in each one.

   Once for both, under Devices, add your iPhone: Apple won’t sign a first build for a team with none. It asks for the phone’s UDID. Connect the phone to any computer with a cable, and open it in Finder on a Mac, or in Apple Devices on Windows. Click the line under the phone’s name until it shows the UDID, and copy it.
4. For each app, in App Store Connect, add an app with that bundle id. Then, once for both, under Users and Access, Integrations, make a team key with the Admin role. It can be downloaded once.
5. On GitHub, make the environment `inflite2-app-store` with yourself as a required reviewer. Give it the variables `INFLITE_TEAM_ID`, `APP_STORE_KEY_ID` and `APP_STORE_ISSUER`, and the secret `APP_STORE_KEY`, the text of the `.p8` file.
6. Set `APPLE_APP` to `<team id>.<bundle id>` in both `services/web/wrangler.jsonc` and `services/live/wrangler.jsonc` (**builder**: the two must match, and staging has its own), and release. A team id isn’t a secret. In the same change, add the route for `inflite.ai/.well-known/apple-app-site-association` that’s written out in `services/web/wrangler.jsonc`: it takes that one address of the first generation’s and nothing else there. To give it back, delete the route from `inflite2-web` and from the file.
7. Optional, for notifications: under Keys, make a key for Apple Push Notifications, and set `APNS_KEY_ID` and `APNS_KEY` (the text of its `.p8` file) on `live`.
8. Run “Send InFlite for iPhone to TestFlight” on GitHub, for InFlite Next first. It sets the build number itself.
9. App Store Connect then asks about encryption. InFlite locks sealed notes and chats with standard methods of its own, beyond what iOS does for it. How to answer is the owner’s to decide, and Apple’s page on export compliance explains it. The app doesn’t answer it for you.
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

From 2.1, what people have in the first generation can move its home here, one area at a time ([moving across](moving-across.md) says what comes and what stays). Nothing there is deleted, and it can be undone.

`MOVES`, in `services/live/wrangler.jsonc`, is the one switch. It’s empty on the live site until the owner says otherwise. Each part is an area and who it’s for:

| Say | And |
| --- | --- |
| `diary:owner` | It’s offered to the owner, and to nobody else |
| `diary:ask` | It’s offered to everyone, and moves when they press Move |
| `diary:all` | It begins by itself, the next time each person opens InFlite |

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
6. **Owner.** Say yes to everyone. **Builder.** Release with `diary:all`, or with `diary:ask` if people should choose.
7. **Builder.** Look at `live`’s errors for a day, and at How InFlite is running. Anyone whose move has stopped is told in their own Settings, with what to do.

| Area | During the week |
| --- | --- |
| `diary` | Connect any calendar it asks for. A reminder rings once and not twice, a repeating one comes round, and something added in the older InFlite arrives. Then press “Bring it here” for the morning summary, in Settings, Notifications |
| `files` | Open a few in both: the biggest, the oldest, and one with earlier versions. Replace one in the older InFlite, and see it replaced here |
| `photo` | Change it in one, and see it change in the other |
| `weather` | Home and every place are right, and so are the units. Have InFlite tell you of rain and warnings, when Weather offers, and see one notice and not two |

Files that come count towards the room each person has here, which is 1 GB (`ROOM_GB`), but the move doesn’t stop at it: all of them come. Settings says so where it offers the move, though with `files:all` it has mostly begun before anybody reads that. Somebody with more than that sees it in Storage and in Library, and can’t add another file until they’ve cleared some.

*To go back:*

| Who | Do |
| --- | --- |
| One person | They press “Go back to the older InFlite” in Settings, From the older InFlite. What they’ve changed in their diary here is sent there first. Files and places they’ve added or changed here stay here |
| Nobody new | Take the area out of `MOVES` and release. What hadn’t finished moving goes back by itself, and what had moved stays moved. Changes made in the older InFlite still come to a diary, but no longer to files, places or a photo |
| The release itself | Section 3. First take everything out of `MOVES` and release, or somebody could begin as it goes back. What had moved stays moved. It never goes back past 2.1.1, even once everyone has gone back |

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
| The next | `fitness:owner` | The owner’s is copied, counted and looked at beside the older one, then switched |
| A fortnight later | `fitness:ask` | Everyone else is offered it, and it moves when they say so |
| Later in 2.4 | | Astra’s own pages |
| The last of 2.4 | | The older pages come out. Only once everyone has switched, nobody has gone back for a fortnight, and Astra has been open to all for a month |

**What’s in 2.4.2.** In Fitness, a recording with a reading only now and then has its moving time, and a speed nobody goes at isn’t shown. Whoever’s Fitness is still in the older InFlite has its own menu on Routes. A recovery key is taken out of what’s sent in a report, however it’s written. A page opened in the first minute after a release waits for its files, and opens by itself. In Chat, a message that hasn’t gone after 30 days stops, and is kept until it’s sent again or deleted. Company news is looked for by the company’s name too. *Known:* a recording with power only now and then has a low average, because InFlite doesn’t make up what wasn’t read.

**Before 2.4.1**

1. **Builder.** Practise it on staging, to the end ([staging](staging.md), “Practise Fitness and routes”).
2. **Owner.** Say yes to one character in the accounts repository, so that ways say where to turn: `turnInstructionMode` from `1` to `3`, line 61 of `workers/routing/profiles/road.brf`. It’s ready, on a branch that hasn’t been sent anywhere. **It goes live by itself from `main`**, for the older Fitness as well, so it’s sent there on a quiet day and not before that yes. Without it everything works, but nothing says a turn.
3. **Builder.** Before it’s sent, time one loop of 120 km in the older Fitness. Send it. Once “UK routing service” is green, time the same loop again: each calculation has 18 seconds, and turns are more to work out. Then plan a ride there, as the owner, and see that it still comes. *To go back:* put the `1` back, the same way.

**Once 2.4.1 is live**

1. **Builder.** Plan a loop and a way through three places at once, somewhere real. Staging’s roads are made up, so this is the first time the new planner has met the real router. The first of the day can take 45 seconds, while it wakes.
2. Look at both on a map. “Send to a bike computer” says when a way has no turns. If it has them, save it there as a TCX, and check three or four in the file against the map, one of them a roundabout.
3. **Owner.** Send one to a cycling computer, and see that it opens there with its turns.
4. Look at `inflite2-routes` and `inflite-routing` for errors for a day. They share two machines with the older Fitness: InFlite 2 asks them for at most 60 things a minute in all, and 30 for each person.

**Then the owner’s own**, with `fitness:owner`:

1. **Owner.** Connect Strava and Garmin in InFlite 2, if they aren’t: their sign-ins can’t be brought. Turn notifications on, on every device that should ring.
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

## Releasing from GitHub

“Put InFlite 2 on staging or live” is started by hand. It runs every check, then does the release in section 3. It does nothing without a token, and GitHub shows it only once the file is on the repository’s default branch (section 3).

**Owner**, once:

1. In Cloudflare, make two API tokens, one for staging and one for live, each from the template “Edit Cloudflare Workers”, for this account and the zone `inflite.ai`. Add D1 edit and Queues edit. To have it check mail too, add read for Email Routing rules. Give each an end date.
2. On GitHub, make the environments `inflite2-staging` and `inflite2-live`. Give **both** yourself as a required reviewer. Let the live one be used only from the branch `claude/inflite`, and staging only from that and the branch being worked on.
3. In each, set `INFLITE2_CLOUDFLARE_TOKEN`, with its own token, and `INFLITE2_CLOUDFLARE_ACCOUNT`.

Staging is separate in its data, but not in what its token can do. Cloudflare’s tokens cover the whole account, so staging’s could change the live site and the first generation too. That’s why it asks for you as well. Having two means either can be ended by itself.

It never sets InFlite’s own secrets: those are put in by hand, once. Each release keeps a note of what was running before it for 90 days. To go back, start it again, choose “go back”, and give it the number of the run to undo. It’s held to how far back it can go, as it is by hand (section 3).

*To take it away:* delete both tokens in Cloudflare.

## Turning the first generation off

A later decision, and the owner’s alone. Nothing here does it. Two things come first.

**Its people have moved.** Everything in [moving across](moving-across.md) is done, and each old address has sent people on for a month with nobody left behind.

**InFlite 2 no longer needs it.** It still does, for:

| What | Needed for | Before it can go |
| --- | --- | --- |
| The Worker `inflite-apps` | Carrying on with an account; calendar, notes, people and reminders, for anyone who hasn’t moved (section 8); Weather’s data; Fitness, routes and Astra; Markets; chats; Status | Each has a home of its own in `gen2`, and its data has been copied and checked |
| The Worker `inflite-email` | The owner’s mailbox at `inflite.ai`, and the rule that sends mail there. Once both have moved (section 5): whatever still arrives the old way, and going back | Mail has come straight here, 30 days have passed with nothing by the old way, and 2.5 is live. `npm run ready -- live` counts the days |
| The Worker `inflite-routing` | The route planner | It may stay: `services/routes` is only its front |
| `today/public` in this repository | Fitness’s frame, at build time | Moved into `gen2` |
| `email/src` | Reading mail, bookings, bills and parcels | Done: in `services/mail/reader`. Two tests still run the old one beside it (`same` and `gen1box`), and go with it |
| `tools/hive-local-assets.mjs`, and Hive’s packages at the root | Nothing here: only the first generation’s own build | Done: in `gen2/packages/hive` |
| `pigeon` and `weather` in the accounts repository | Chat’s client and the rain map | Moved into `gen2` |
| `functions/_gen2.js` and `GEN2_KEY` | Everything above that asks as a person | Last of all |

Then, in order: a full copy of its databases and files, kept somewhere else; each address only sending people on, for a month; its scheduled jobs stopped; its Workers deleted, one a week, with the databases left alone for another month; and last the databases. georgefarrowgreen.com’s home page and Fit Studio share the accounts repository and aren’t part of this.
