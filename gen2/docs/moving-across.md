# Moving across

How people and their things come from the first InFlite to this one, what each device may still be holding, and what happens to it. The commands, and the order the addresses are given in, are in [going live](going-live.md), section 10.

InFlite 2 only brings people it’s been told of. `node tools/older/accounts.mjs live` looks for who has an account in the older one, by their ids and nothing else, and prints how to tell it. Do that first, and again on the day an address moves.

**Nothing in the first InFlite is deleted by any of it**, so each step can be gone back on.

## What comes, and how

Each part is moved by itself, for one person at a time, on a page of its own: it’s copied, counted on both sides, and only then is InFlite 2 where it’s kept. If the counts don’t agree, nothing changes hands. “Go back” on the same page gives it back.

| Part | What comes |
| --- | --- |
| The account | Everyone, by the owner, whether or not they’ve opened InFlite 2. Passkeys made at `inflite.ai` go on working. One made at `georgefarrowgreen.com` can’t be used here, so they sign in there once, carry on, and make a new one |
| Diary, notes, people, reminders | All of it |
| Files and photos | Each with its folder, earlier versions, date and favourite, checked against the copy there |
| Weather | Home and saved places |
| Money | Holdings, cash, what’s followed (“How Money moves”, below). The goal is set again here |
| Mail | The owner’s mailbox (“How Mail moves”, below) |
| Chat | The same conversations with the same people, once their key is here. A passkey used with the old Chat brings it, or the old password. From 2.2 they can be brought to live here (“How Chat moves”, below) |
| Fitness and Astra | Rides, runs, plans, progress, routes, the garage (“How Fitness moves”, below) |

## What moves its home here

Reading and writing back needs the first generation for ever. So, one area at a time, InFlite 2 becomes where things are kept. Each is offered in Settings, From the older InFlite, or begins by itself, as `MOVES` says ([going live](going-live.md), section 8). Everything’s counted on both sides first, nothing in the first generation is deleted, and it can be undone.

| Area | What comes | What stays there | To go back |
| --- | --- | --- | --- |
| `diary` | People, calendar, notes and reminders, with their links to each other. Calendars from a file become their own. Followed ones are read from their own address. Reminders ring here and go quiet there | Links to chats, rides and other apps there. It says how many. Something made there later comes within the hour, and what changes here doesn’t go there | What changed here is sent there, and its reminders ring again. What it can’t hold, such as an event that repeats or a sealed note, stays here |
| `files` | Files and folders, with earlier versions, dates and favourites, each checked against its original. What changes there later comes too, unless it’s been changed here. All of it comes, even more than there’s room for here | What’s in its Trash. What’s removed there later stays here | What came goes to the Bin, unless it was changed here. The first generation still has it all |
| `photo` | Their photo, kept the same in both until Chat moves. The newer of two wins | Nothing | Each keeps the photo it has |
| `weather` | Places, home, units, favourite outings, extras and solar panels | Activities of their own, the layout, and limits they’ve changed. A place added there later comes within the hour. One removed there stays here, one removed here never comes back, and nothing goes the other way | What came is kept, and the older one tells them of rain, warnings and the sun again |

**Notes that are sealed here go from the first generation**, moved or not, as it could read them.

**People should turn notifications on here first.** Until a device can ring, reminders go on ringing there, and their move waits and says why.

**Other notices come only when somebody asks for them,** each in its own place, and stop there as they start here, so nobody’s told twice or not at all:

- The morning summary: “Bring it here”, in Settings, Notifications. It takes the place of Weather’s and Fitness’s there too.
- Rain and warnings: in Weather, once their places are here.
- The sun on their panels: in Weather, under Solar panels.

Somebody who has disconnected one of the first generation’s apps here doesn’t have it moved, and one that’s paused waits until it’s started again.

## How Chat moves

A conversation has two ends, so Chat moves for everyone at once. Until it does, Chat in InFlite 2 is the older one’s.

1. **Copied.** Each person’s chats are brought here as them, by the sign-in they already have there, a little at a time. It can stop anywhere and carry on, and doing it twice changes nothing. Messages stay locked as they were: only people’s own devices open them. Each keeps its own time, so it goes 30 days after it was sent, here as there, and one that’s past that is never brought or counted. A photo to be seen once is never asked for, since asking opens it, and nobody’s marked as having seen anything. What each has chosen to show there (when they’ve read something, when they were last there, that they’re typing) is what’s shown here until everyone moves. For someone who comes later, whatever they’d turned off there starts off here.
2. **Counted.** Friends, groups, messages, marks, files and what’s unread are counted on both sides. Each person’s says *all here* only when every number agrees, or there’s a name for why it doesn’t: still on its way, a photo that had gone, one to be seen once, faded or deleted here, more than the older Chat gives at once (its newest 300 in a chat), or from someone who isn’t in the group here. If something here and there has the same number and different words, it stops, and both are kept. `node services/chat/tools/move.mjs --next` or `--live` prints the numbers, and no names.
3. **Switched.** The owner moves everyone, in Settings. It’s refused while anyone who’s used the older Chat in the last month, or shares a chat with someone who has, isn’t all here, and it says who. The owner can go on anyway: what’s sent to someone who hasn’t come waits for them.
4. **In step for 35 days.** What’s said in the older Chat afterwards still comes, every ten minutes, and tells whoever it’s for once. What’s said here doesn’t go back to it. Blocking someone or ending a chat here does the same there, and what’s been read there is read here. What someone’s deleted here isn’t brought back.

*To go back*, the owner says so in the same place, or, if the app itself is the trouble, `node services/chat/tools/move.mjs back --live`. The older Chat has everything up to the switch, untouched. What was said since can be read here until it’s 30 days old, and each person’s own device puts it back there. Go back before putting an older version of InFlite 2 out.

What a device still has from the last 30 days that the older Chat has let go of is brought by that device. It’s there for that person alone, until the other person’s device brings the very same.

To practise all of it on staging, with invented people: `node tools/practice.mjs chat --env next`.

## How Astra moves

Astra moves by itself, after Fitness, since a ride is saved in Fitness. Until then Astra in InFlite 2 is the older one’s pages.

1. **Read.** The garage, a private road and best times are read from the older InFlite as the person, by the sign-in they already have there. It answers only the person it’s asked about. It can stop anywhere and carry on, and nothing shows until all of it is here. It takes a minute or two, as the older InFlite lets each person ask only so much a minute, and there are more courses than that.
2. **Counted.** Each is compared with the one there: the garage and the road by their contents, the times one by one. The page says how many there are on each side, and gives the reason for any difference: a time that’s faster here, or one that was taken away here.
3. **Switched.** All of it at one moment, in the same write as the last count. Each time is only the person’s own here, whoever could see it there, until they share it: their friends in InFlite 2 aren’t only the people they rode with there.
4. **Each device brings its own part**, when Astra is next opened on it: the career, the kit and settings, and a ride that’s paused. They were never on a server, so no server can count them, and Astra’s own page says what it found.

What’s there already isn’t written over. Where both sides have changed, the one here stands, and it says so. While both run, the garage is kept the same in each, as Astra for Mac uses the older one’s, and a faster time made there comes here within a day.

If something there can’t be read, it’s asked for a few times, then the page says which it is. The rest can be brought without it.

**Somebody new**, who joined by a link or whose older account has gone, has nothing to move. The first time they open Astra it’s here, and Fitness with it, once `MOVES` has opened Astra for them. If the older InFlite holds a garage or a road of theirs, or they’re in Groups there, or it doesn’t answer, they see its pages as before and are offered the move. Settings may offer it before they’ve opened Astra, too, as nothing has been asked yet. It’s never begun for them, not even with `astra:all`: opening Astra is what settles it. What’s in the older one hasn’t been read then, only that there was nothing, and Astra for Mac could have put something there since. So the page about the older InFlite goes on naming their Astra, until whoever runs InFlite presses “Bring theirs across” there. That reads all of it, brings what there is, and is what lets the older InFlite be stopped.

**Somebody with an older account of their own** has the older pages until they move, whether or not they’re signed in to it. If Astra did begin here before InFlite knew of that account, moving is still offered. The road and the times come, and each garage stays as it is until it’s next changed here: one there is never written over without having been looked at.

**If the older account goes while Astra is on its way,** what had come by then is put in place the next time they open Astra, and Settings says that it’s here. A road that hadn’t all arrived is named there.

**What stays behind:** events, which are nearly always over: whoever holds one still to come makes it again here. The cafés that clubs chose are chosen again for a space. A career or a paused ride kept at `fitness.`, `astra.inflite.ai` or `inflite.ai/fitness` can’t be read from InFlite 2’s address: finish a paused ride there first.

*To go back*, in Settings, From the older InFlite. The older pages open again at the next look, with the garage as it is now. Nothing here is removed, and nothing there was. What a career has gained here isn’t written into the older one. It’s kept, and is there on coming again. Finish or save a ride paused here before going back.

**Astra goes back before Fitness does**, as its rides are saved there: Settings says so, and doesn’t let Fitness go first. Somebody whose Astra began here has nowhere to take it back to, so their Fitness can go. Settings tells them first that a ride in Astra is then only on the device it was ridden on, and Astra’s front page lists those until Fitness is here again.

To practise it on staging, with invented people: [staging](staging.md), “Practising Astra”.

## How Mail moves

The older Mail was one mailbox, for the owner, so only the owner has this. It’s in Settings, From the older InFlite. What to do in Cloudflare, and when, is in [going live](going-live.md), section 5.

1. **Copied.** Every conversation, with its files and its original; what’s archived, starred, put off or in the Bin; drafts, addresses and signatures; who’s been written to; and the bookings, parcels and bills found in it. The older Mail is only ever read. It can stop anywhere and carry on, and be done again to bring what’s come since.
2. **Counted.** Both sides, by kind. It says “Everything matches” only when each number does. What couldn’t be brought is named, with why.
3. **Switched.** Anything that came in between is brought first. From then on this is the mailbox: it’s read, answered and tidied here, and sent from here. Day has each booking, parcel and bill once, under the same names, so notes and links on them stay. Only the dates still to come of something that repeats are put in afresh: the ones they replace are removed, with anything you’d added to them. One that was over, and that neither gives any more, becomes yours to keep.
4. **In step, until the rule moves and after.** Mail that still arrives the old way is brought here within a minute or two, or about five once the rule has moved. It’s here once, and tells you once. That goes on for 30 days after the last one, and then it looks once a day. What’s done here isn’t done there, unless you go back.
5. **One of them tells you.** The older Mail’s notices stop only when there’s a device here to tell instead.

Usual rides aren’t mail’s. Until Fitness has moved, the older InFlite goes on adding them, and they go on arriving in Day.

*To go back*, move Cloudflare’s rule back first, then press “Go back to the older InFlite”. What came straight here is handed to the older Mail, which reads it in by itself: until it has, each is still shown, once. What was sent from here goes there too, with what’s been read, archived, flagged, put off or put in the Bin, wherever nobody has changed the same message there meanwhile. Drafts changed here stay here, and it says which. Bookings, parcels and bills are the older one’s again, and so are notices: a device that signed out of the older Mail has to turn them on again there. Moving a second time brings only what’s new.

What doesn’t come: messages with files that a browser still holds unsent (below), and the older Mail’s reading settings.

To practise all of it on staging, with an invented mailbox: [staging](staging.md), “Practise moving mail”.

## How Money moves

It’s in Settings, From the older InFlite, for whoever it’s been switched on for. What to decide and do first is in [going live](going-live.md), “Money, from 2.3”.

1. **Copied and counted.** What’s owned, followed and sold, with buys, sales, cash, interest and alerts. Each holding is counted to six places and its cost to a tenth of a penny, and all of it is valued on both sides with the same prices. A difference stops it, and is named: 120 there, 100 here.
2. **Switched.** InFlite 2 prices it from then on, and buys, sales, interest and alerts are changed here. The older Markets’ alerts and evening summary stop once there’s a device here to tell instead.
3. **In step.** What’s added in the older Markets afterwards still comes. Where the same thing was changed in both, this one’s stays, and its history says what the other had.

What doesn’t come, as it was only ever on one device: the goal, the monthly amount, whether dividends are reinvested, and which news was hidden or read. Set the goal again here.

*To go back*, press “Go back to the older InFlite” in the same place in Settings. The older Markets is as it was, and holdings and cash changed here are changed there. What it has no place for (buys and sales written here, interest, alerts, ISA payments) is listed and kept. Moving again puts it back, once.

## How Fitness moves

Each person’s training moves when they say so, in Settings, From the older InFlite, or by itself where `MOVES` says so ([going live](going-live.md), section 9). Until it does, Fitness in InFlite 2 is the older one’s pages. Nothing in the older Fitness is deleted.

1. **Copied.** Every activity with its file, figures and note, and the plan, numbers, workouts, goal, races, prescriptions and checks, the last 60 nights, the route they have planned, and outings still to come. It goes a little at a time, can stop anywhere and carry on, and doing it twice changes nothing. Each file is read twice there and once here, and all three have to be the same. A ride that’s already in InFlite 2 keeps its place, its links and its notes. The figures shown are the ones it had there. The one exception is a moving time that can’t be right: faster on average than anyone goes at that sport (90 km/h riding, 28.8 running or walking, 9 swimming, 25.2 rowing), or under a hundredth of a recording of ten minutes or more. The older one has that for a recording with a reading only every half a minute, and there ours is used, if ours can be right.
2. **Counted.** Activities by sport and year, files and their sizes, distance, time, climbing and load, and everything else, on both sides. It isn’t switched unless they agree. What can’t be brought is named, and the person can choose to go on without it. If their form today, or the plan for any of the next seven days, comes out differently here, it says so, and that doesn’t stop the switch.
3. **Switched.** Theirs to press, unless `MOVES` says `all`. What’s been changed here and hasn’t reached the older one goes first. One ride that came from several places becomes one, the usual ride is added from here, and the older morning notice goes quiet once a device here can ring.
4. **Afterwards**, it looks there every hour. A ride an old phone was still holding comes, and so does a name changed there, unless it’s been changed here too. A ride removed there stays here, and one removed here stays removed. A plan changed there isn’t used, and it says so. Nothing goes from here to there.

**Begun here first.** Someone with nothing in the older InFlite has Fitness here from the first time they, or an app of theirs, use it, and has nothing to go back to. Joining InFlite 2 by a link makes an account in the older one too, for Chat, so the older Fitness is asked whether that one holds anything. If it does, or it doesn’t answer, they see its pages as before, and it’s asked again later: the next day if it held something, and after a minute if it didn’t answer. If they sign in to an older account later, its training can still be brought. What they’ve chosen here stands: a plan chosen here goes on, and they’re told that the older one isn’t used.

**The planned route.** The older Fitness keeps one for each person, for one day. It’s on its server, so it comes with the rest, and no device has to be opened for it. It becomes a saved route with the same line, hills and places, compared with the original before the switch, and it’s put on that day’s ride. Planned again there afterwards, it’s one more saved route here. One that’s only had its time changed there isn’t brought twice.

**What has to be done by hand.** Strava and Garmin are connected here once, as their sign-ins there are locked. Outings and rides agreed there go on being changed there.

**What stays there:** clubs, posts and what they’ve saved, outings that are over, and nights more than 60 days old, which are in the account download the older InFlite makes. Clubs and saved posts are said by number.

*To go back*, they say so in the same place. Every ride is there once afterwards. A ride recorded or added here stays in InFlite 2, is named, and can be downloaded to add there. **Routes made here stay here**, as the older Fitness never had them. The one that came goes to the Bin if it hasn’t been touched. A ride made since that both have takes the older one’s name for it: that’s the one thing that isn’t kept.

To practise all of it on staging, with invented people: “Practise Fitness and routes” in [staging](staging.md).

## What stays behind, and people are told

- The layout of the old desktop and its dock.
- `/tracker`, the flight log, the passport and the colour themes.
- Hive’s conversations, what it remembered, and its goals. They’re on each device, put aside, and aren’t deleted.
- Hive’s routines: the morning, inbox, training, portfolio and race reviews. They stop with the older InFlite’s timer.
- Hive’s ride watch. “Keep rides out of the rain” does most of what it did.
- Hive’s optional checks: waiting for a reply, Sunday training review, ride alternatives, ride weather, schedule clashes, replies to review, training load, portfolio movement, commitments, goals in Today, and the automatic day brief.
- Hive’s saved project briefs, if there are any, come as notes. `node tools/ready.mjs live --older` says how many there are.

Only the owner had Hive, so its lines are the owner’s to say yes to, each by its name here.

## What a device may still be holding

A browser keeps these for one address only, and another address can’t see them. **Unsent** means nobody else has it. The same app opened from the Home Screen, in Safari and in another browser has three stores, not one.

**At `inflite.ai`**, InFlite 2 is at that same address once it’s given, so it can open them itself. It looks the first time it’s opened there, sends what was waiting, once, and says what came. It deletes nothing for 30 days.

| What’s there | What happens to it |
| --- | --- |
| Changes to notes, events, people and reminders | Sent. One that was changed here as well is shown both ways, and the person chooses |
| Files waiting to go up | They go into Library |
| Something half written, or captured | A note that says where it’s from, or a reminder |
| Messages that never went | Drafts in Mail, with their files. They’re never sent by themselves: they may be months old. Each goes once, whichever InFlite sends it: see below |
| Chat’s and Fitness’s own unsent things | Chat and Fitness bring them |
| Weather’s places, for someone who never signed in there | Offered |
| Hive’s conversations | Put aside |
| Somebody else’s things, on a shared device | Left locked, and said, until that person signs in there |

**A message somebody pressed Send on in the older Mail with no connection** is a draft here, and still waits there too, in case the address is given back. Sent from here, it’s marked on that device, so the older Mail drops it before it sends anything. Sent by the older Mail, its draft here says so. Two cases can’t be reached, so think of them before giving the address back: a message sent from here on one device while it waited on another that hasn’t opened InFlite since, and a page of the older InFlite that’s been left open the whole time. Open InFlite on each device first, and close any old page.

**A page of the older InFlite that’s open when `inflite.ai` is given, with a reminder it couldn’t send,** doesn’t become InFlite 2 by itself. It keeps trying to send it, so it’s never quiet enough to change. Nothing’s lost: closed and opened again, it’s InFlite 2, which brings the reminder across.

**At the apps’ own addresses**, `chat.inflite.ai` and the rest, InFlite 2 can’t bring them, as they belong to that address. So a small page there looks on the device. With nothing waiting it goes straight on to the right place in InFlite 2. With something waiting, it says what, and opens the older app so that it can be sent.

`georgefarrowgreen.com` and its own pages aren’t touched.

## What else uses the old addresses

- **Everything under `/api/` stays with the first InFlite** at each app’s own address: Astra for Mac, Apple Health’s shortcut, Strava’s news, and the links to stop emails. It goes on working until each is replaced.
- **`inflite.ai/auth` and `inflite.ai/account` stay with it too**, for georgefarrowgreen.com’s sign-in, links in emails already sent, and Astra for Mac.
- **Links in emails, and old bookmarks**, open the right place in InFlite 2. The table is `packages/contract/src/old.ts`.
- **Icons on Home Screens** open the old address for as long as they’re there. `inflite.ai`’s becomes InFlite 2 by itself. The others’ say where to go, and to remove the icon.
- **Google, Microsoft, Strava and Wahoo** have to be told both addresses beforehand.

## How it’s known that nobody’s left behind

- `node tools/ready.mjs live --older` counts both sides: accounts, passkeys, and who the older InFlite would still be telling things. It gives numbers, and an account by its id if it has no way back in.
- `node tools/switch.mjs live --look` says how many devices have come across, and whether any still has something waiting.
- InFlite 2 looks every ten minutes for anything that’s only in the older one. `inflite.ai` isn’t given while there’s any, nor when that hasn’t been looked at in the last quarter of an hour.

A device that was in a drawer still has its things. That’s why the older InFlite goes on running behind the new address, and why the 30 quiet days begin again with each late one.

## What each person does

Nothing. InFlite is at the address it always was. Those who like to be sure can open the older app on each device first, with a connection, and leave it open until nothing says it’s waiting.

If they use an iPhone, or had notifications on, InFlite asks for anything it needs the first time it’s opened.
