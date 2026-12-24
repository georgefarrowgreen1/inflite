# Moving across

Before an old address may send people on to InFlite 2, everything they had there must be here, and nothing they did may be left behind on a device. This says what comes across by itself, what a device may still be holding, and exactly what must be built or done first.

**No address may redirect yet.** Until the work below is done, both run side by side, which loses nothing.

## What comes across by itself

It’s on the first generation’s servers, and InFlite 2 reads it there and writes it back:

- Calendar, notes, people and reminders, until they move (below); what Today changed by itself, and its rules
- Fitness: rides, runs, plans and progress. Fitness’s own screens and Astra open inside InFlite 2. From 2.4 it can be brought to live here (“How Fitness moves”, below)
- Weather: home and saved places, once they’re saved to an account, until they move
- Money: holdings and cash. From 2.3 they can be brought to live here (“How Money moves”, below)
- Chats: the same conversations with the same people, once their key is here. A passkey used with the old Chat brings it, or the old password. From 2.2 they can be brought to live here (“How Chat moves”, below)
- The owner’s mailbox. From 2.3 it can be brought to live here (“How Mail moves”, below)
- The account, and passkeys made at `inflite.ai`. One made at `georgefarrowgreen.com` can’t be used here: people sign in there once and carry on, then make a new one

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

## What doesn’t, though it’s on a server

| What | Now | What must be done |
| --- | --- | --- |
| Files, private and in Google Drive | InFlite 2 has files of its own, and can connect Google Drive. Private files move as above, but only for those `MOVES` names, which is nobody yet | Turning `files` on in `MOVES` |
| Hive’s conversations and memory, for those who turned its sync on | Locked with keys only their devices have. InFlite 2 can’t open them | The old page opens them and hands them over (below), or people are told plainly that they stay behind |
| The layout of the old desktop and its dock | InFlite 2 has no such thing | Nothing. Say so |
| Notifications | Allowed for one address at a time | InFlite 2 asks again. The old address must stop sending first, or people get two |

## What a device may still be holding

A browser keeps these for one address only, and another address can’t see them. A redirect would hide them for good, with no warning. **Unsent** means nobody else has it: losing it loses someone’s work.

| Address | Unsent | Only on that device, though not unsent |
| --- | --- | --- |
| `inflite.ai`, `os.inflite.ai`, `next.inflite.ai`: Today, Calendar, Notes, People, Files, Hive | Changes to notes, events and people made offline; half-written forms; things captured; files waiting to go up; settings. All in the store `ifl:offline:v1:…`, locked for one account | Hive’s conversations, memory and index, unless its sync is on; its downloaded model, which can be fetched again |
| `inflite.ai/chats`, `chat.inflite.ai`, `georgefarrowgreen.com/pigeon` | Messages waiting to go, drafts, pins, in the store `inflight` | The key that opens every conversation. **Without it or another way in, old messages can’t be read** |
| `inflite.ai/mail`, `email.inflite.ai` | Messages with files that haven’t gone, in `mail-outbox`; the copy of a message that was neither sent nor saved | Reading settings |
| `inflite.ai/fitness`, `fitness.inflite.ai`, `astra.inflite.ai`, `fitness.georgefarrowgreen.com` | Changes to the plan, how a session felt, workouts and rides not yet saved, in the store `fitness`; a ride being recorded | Copies of the last files; Astra’s camera, buttons, sound and measurements |
| `inflite.ai/weather`, `weather.inflite.ai`, `weather.georgefarrowgreen.com` | Signed in: a change to places made offline. **Signed out: every place and setting**, as there’s nowhere else for them | Units and layout |
| `inflite.ai/markets`, `finance.inflite.ai` | Nothing: each change is saved at once | The goal and monthly amount used for looking ahead; news hidden or read |
| `account.`, `auth.` and `status.inflite.ai` | Nothing | Nothing that matters |

The same app opened from the Home Screen, in Safari and in another browser has three stores, not one. Each must be emptied by itself, and only when it’s opened.

Today’s part of this is good news: `today/public/app.js` can already tell that work is waiting, without unlocking it, and sends it when the app’s next opened with a connection. Chat has a way to hand over what it holds, `pigeon/handover.html`, made when it last moved address.

## What must be built first

In the first generation, one address at a time, each change small. None of it is done, as nothing there may change without the owner’s word.

1. **Say what’s waiting.** One function for each address, answering “is anything unsent here?” from the stores above, never by sending a private word anywhere. Today has one. Chat, Mail, Fitness and Weather need one.
2. **Send it.** On opening, each sends what’s waiting, as it does now, and doesn’t move until that’s answered. What can’t be sent, such as a half-written form or an unsent message, is kept as a draft on the server or shown to the person to copy.
3. **Hand over what’s only there.** A page with nothing to see at each old address, which gives what it holds to InFlite 2 and nobody else, after checking that it’s the same person, and forgets it only once InFlite 2 says it has it. Chat’s is the pattern. It carries: Chat’s key, for anyone with no other way in; Hive’s conversations and memory; the goal in Money; Weather’s places, for anyone signed out.
4. **Count.** Each address notes, with no names, how many devices opened it this week and how many still had something waiting. An address may move when that’s been none for a month.
5. **Move.** The service worker at each old address keeps answering with the old app even after the address changes, so the last release there must replace it with one that clears its files, leaves people’s stores alone, and lets the redirect through. Keep it up for a year: a device may not be opened until then.
6. **Send each page to its own place**, not to the front page, with links to a note, chat, day or shared thing still opening it. Only pages move. **Calls from apps and other services stay where they are** until each is replaced.

In InFlite 2: the other end of that hand-over, once the first exists. It isn’t built: with nothing to talk to it couldn’t be tried, and it would be a way in that nobody uses. What came across, and what’s still in the older one, is in Settings, From the older InFlite.

## What else uses the old addresses

Check each before its address changes. These aren’t pages, and don’t follow a redirect well, or at all:

- Astra for Mac, and Apple Health’s shortcut, which send to `fitness.inflite.ai`
- Strava, Garmin and Google: the addresses people are sent back to, and the ones they send news to
- Live tracking links and shared pages already given to someone
- Links in emails already sent
- Status’s checks from outside, and the jobs that run on a timer
- Icons on Home Screens, which open the old address for as long as they’re there

## The order

Each address is moved only when the one before has been quiet for a month.

1. `next.inflite.ai` and `os.inflite.ai`: nobody relies on them.
2. `status.inflite.ai`: holds nothing.
3. `finance.inflite.ai` and Markets: nothing unsent.
4. Weather, once signed-out places can be handed over.
5. Fitness, with Astra last, as Astra for Mac needs a release of its own.
6. Mail.
7. Chat, only when everyone’s chats have lived here for the 35 days, and everyone who uses it can open their old messages here.
8. `inflite.ai` itself, last. InFlite 2 could then have that address. Passkeys already belong to it, so they’d go on working.

*To go back* from any of these, put the old pages back at that address. Nothing on the device was deleted by moving, only by a hand-over that was answered.

## What each person does

Nothing, until their address moves. Those who’d rather move now can:

1. Open the old app on each device they use, with a connection, and leave it open until nothing says it’s waiting. Send or copy any half-written message.
2. If it’s Weather and they aren’t signed in, sign in, so that its places are saved.
3. Sign in at `2.inflite.ai`, make a passkey, write the recovery key down, and see that old chats open.
4. Turn notifications off in the old one and on in the new one.
5. Only then, remove the old icon.
