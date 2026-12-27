# Moving across

How people and their things come from the first InFlite to this one, what each device may still be holding, and what happens to it. The commands, and the order the addresses are given in, are in [going live](going-live.md), section 10.

InFlite 2 only brings people it’s been told of. `node tools/older/accounts.mjs live` looks for who has an account in the older one, by their ids and nothing else, and prints how to tell it. Do that first, and again on the day an address moves.

**Nothing in the first InFlite is deleted by any of it.** `inflite.ai` may be given with no backup of it, so it’s then the only other copy, and it goes on running until everybody’s things are here.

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
| Fitness | Rides, runs, plans, progress and routes (“How Fitness moves”, below) |
| Astra | The garage, their own road and their best times, by itself once their training is here (“How Astra moves”, below) |

## What moves its home here

Reading and writing back needs the first generation for ever. So, one area at a time, InFlite 2 becomes where things are kept. Each is offered in Settings, From the older InFlite, and all of them together in one press (“All of it at once”, below), or begins by itself, as `MOVES` says ([going live](going-live.md), section 8). Everything’s counted on both sides first, nothing in the first generation is deleted, and it can be undone, but not where `MOVES` says `must` (“When it has to come”, below).

| Area | What comes | What stays there | To go back |
| --- | --- | --- | --- |
| `diary` | People, calendar, notes and reminders, with their links to each other. Calendars from a file become their own. Followed ones are read from their own address. Reminders ring here and go quiet there | Links to chats, rides and other apps there. It says how many. Something made there later comes within the hour, and what changes here doesn’t go there | What changed here is sent there, and its reminders ring again. What it can’t hold, such as an event that repeats or a sealed note, stays here |
| `files` | Files and folders, with earlier versions, dates and favourites, each checked against its original. What changes there later comes too, unless it’s been changed here. All of it comes, even more than there’s room for here | What’s in its Trash. What’s removed there later stays here | What came goes to the Bin, unless it was changed here. The first generation still has it all |
| `photo` | Their photo, kept the same in both until Chat moves. The newer of two wins | Nothing | Each keeps the photo it has |
| `weather` | Places, home, units, favourite outings, extras, solar panels, when they travel to work, and how the page is arranged | Activities of their own, which days they travel, and limits they’ve changed. A place added there later comes within the hour. One removed there stays here, one removed here never comes back, and nothing goes the other way | What came is kept, and the older one tells them of rain, warnings and the sun again |

**Notes that are sealed here go from the first generation**, moved or not, as it could read them.

**People should turn notifications on here first.** Until a device can ring, reminders go on ringing there, and their move waits and says why.

**Other notices come only when somebody asks for them,** each in its own place, and stop there as they start here, so nobody’s told twice or not at all. Under `must` they come by themselves, as below:

- The morning summary: “Bring it here”, in Settings, Notifications. It takes the place of Weather’s and Fitness’s there too.
- Rain and warnings: in Weather, once their places are here.
- The sun on their panels: in Weather, under Solar panels.

Somebody who has disconnected one of the first generation’s apps here doesn’t have it moved, and is told that it stays there. One that’s paused waits until it’s started again.

### All of it at once

Somebody who comes in with the passkey they have in the older InFlite, and has never been here, is offered everything that may move for them, and so is anybody else who has something there. One press brings it. Signing in alone never does.

**Nobody’s offered a move of nothing.** Whoever joins InFlite 2 is made an account in the older one too, so having one says nothing. Live asks it, an area at a time, as far as the first that holds something (`services/live/src/moves/nothing.ts`):

- It’s asked after they’ve opened InFlite, never while they wait, and what it said is kept with their “Not now”. Nothing there is asked about again another day, when they next open InFlite; something, a week later. So whatever’s put there since is offered then.
- It’s nothing only when every area that may move has said so, whole: the diary’s calendars followed by a link or brought from a file count too. One thing found anywhere is enough, whatever else didn’t answer. If it doesn’t answer, they’re signed out there, or it answers for only some of it, nothing’s decided: it’s asked again, less often each time. One that’s slow is asked for about twenty seconds at a time, each look going on from the last.
- What somebody new makes here is given to the older one as well while both run, and that’s nothing of theirs to bring: whatever it holds of the diary or of investments is held against what core says was made here (`source.made`), and only something else counts.
- Until it’s known, somebody whose account there was made for them is told nothing, and somebody who came from there is offered it as ever. `moves.list` says when it isn’t known (`unsaid`), so that a page with nothing on it doesn’t claim there’s nothing.
- Whoever has begun, moved or sent back anything, or has said “Not now”, sees what they always did, and it isn’t asked for them.
- With `all`, everything still moves by itself, for somebody with nothing there too, as that’s what makes InFlite 2 where their things are kept. If their account there was made for them, they’re told of it only once something has come, or if some of it waits, has stopped or needs them. It’s all of it or none: with any one area theirs to know of, they see every area, as anybody does. Training always counts one plan and its numbers, so whether there’s anything of it is asked of core (`carry.holds`) and kept with its row.

- **What’s asked for is what they were shown.** Areas that may move for them, haven’t yet, and wouldn’t stop at once. An area opened since is offered, and never begun by an earlier press. Before they press, it says how much there is where the older one can say in an ask or two, and nothing where it can’t.
- **It’s the same move.** Every area’s begun in one write, so stopping there leaves all of them begun or none, and pressing twice, or on two devices, is one move. The server carries on by itself with InFlite closed. Each area’s counted by itself, and one that stops holds up none of the others.
- **One press stands for the second only where everything agrees.** Training’s used here once every number is the same on both sides and nothing they’d want to see comes out differently. A plan whose days there haven’t been read here yet can’t be compared, so that asks too. It’s counted again in the very step that switches it. The mailbox is, once its counts are the same and nothing’s stuck or still to come. Otherwise it waits, says why, and nothing has changed. Chats are copied, and wait for everyone’s as ever, whoever pressed.
- **Files wait while training’s coming**, as both read a great deal through the older one. They start as soon as training is here, has stopped for anything or is trying something again, and after three hours whatever it’s doing.
- **“Not now”** is kept with the account, so it’s so on every device. It’s offered again only when another area may move, and it’s always in Settings. An area somebody has sent back isn’t put in front of them again either. One that went back by itself, all of it or a part, because `MOVES` was taken away, is offered again once it may move.
- **Trying again** what stopped is still that one press. A button beside an area in Settings means only what it says.

Some of it is theirs to do by hand: connect any calendar that has no address of its own, and turn notifications on, so that reminders can come. Garmin and Strava can be connected here too, where InFlite has been set up with them. One that hasn’t been is never asked for: rides from it go on coming through the older one. What isn’t open to them yet is said to stay in the older InFlite, and so is whatever went back if `MOVES` is emptied.

A passkey made at the older InFlite’s first address, before `inflite.ai`, can’t sign anybody in here. They carry on from the older InFlite, and make a new one.

### When it has to come

With `must`, what somebody has in the older InFlite comes here whether or not they’d have asked for it. It’s `all`, and then to the end (`services/live/src/moves/must.ts`):

- **One page says so**, before anything else, the first time they open InFlite or sign in: what’s coming, and one button, “Go on”. There’s no “Not now”, and nowhere that takes any of it back, for the owner either. It’s kept with the account, so no other device says it again. Somebody new never sees it.
- **It locks nobody out.** It has begun by the time they read it, and is written down, so it carries on with InFlite closed. The page isn’t waited for longer than four seconds, and isn’t shown with no connection: they’re in, and meet it the next time.
- **What waited for a yes doesn’t.** Whoever said “Not now”, had begun, had stopped or had sent something back is taken through what’s left. What can’t be read there is left there, by name, and the rest comes.
- **What goes from the older one while it moves.** From the diary it’s kept here, and they’re told how many. An activity is taken as removed by them once it’s been gone for an hour, and doesn’t come; but if more than three have gone, and more than a fifth of them, or all of them, what had been copied is kept here and named. A file that goes before the switch doesn’t come. Nothing that’s been put in place here is taken away for it.
- **What’s left behind is tried again by itself, once a day,** for as long as the older one answers: files, their photo, activities and a planned route. Until it comes it’s still named, and it holds up nothing else. What comes is put in place once, and its line goes. If they’ve put the same thing in here themselves since, it’s that one, as they left it. Before anything has moved, one that can’t be had while the older one answers for the rest holds up nothing either: a file or an activity has its five or six tries over a day, a photo or a planned route a few minutes, and then it stays behind and is named. Three things no other try would change, so they’re only said: a photo that’s too big, a file whose place somebody else’s has, and earlier versions of a file they’ve shared here.
- **While the older one’s only away or busy, it’s asked again within ten minutes every time,** in every area, a little apart so that everyone doesn’t come back at once. If it asks for longer itself, it has that. An outage uses up none of a file’s, an activity’s or a photo’s own tries: only what fails while the older one still answers counts against it. Signed out there, it’s asked less and less often, as that’s for them to do, and goes on as soon as they open InFlite signed in. (`AWAY`, in `services/core/src/carry/ledger.ts` and `services/live/src/types.ts`)
- **Nothing’s used here that doesn’t count the same.** It says so, stays where it was, and is tried again every six hours by itself.
- **Whoever joined InFlite 2 by a link hears nothing of it, whatever’s there.** What they make here is given to the account that was made for them in the older one, until it’s kept here. It’s moved as anybody’s is, each thing compared and here once, and without a word: no page, no list, nothing to do. Their reminders don’t wait for notifications, as the older one has no device of theirs to ring. If something stops, it’s tried again, and what they made is here all the while. (`unheard`, in `services/live/src/moves/must.ts`)
- **Until it’s here, a place with nothing in it says it’s on its way.** What only they can do is at the top of Day, by name, until it’s done.

| Area | By itself, to the end | What may be left, and whose it is |
| --- | --- | --- |
| Diary | Yes | Reminders wait for a device that can ring, or for “Move without them”, which is said once: “Go on” doesn’t ask it again. A calendar with no address of its own is connected again by them, and arrives through the older one until then. One of the four they had disconnected here stays there |
| Files, photo, places | Yes | Nothing |
| Money | Yes, once every number agrees | A difference is tried again, and said. Two numbers that can’t both be right are theirs to choose between |
| Training | Yes, once every ride and file agrees. A form or plan that comes out differently is said, and used | Nothing. Rides go on coming through the older one |
| Mail | Yes, for the owner, once everything matches. What stops the switch for a while, such as a message still being sent there, only holds it up: it’s asked for again within ten minutes | The rule at Cloudflare is the owner’s. So is switching where something couldn’t be brought, which is named. It’s looked at again each hour, and goes by itself if that has come after all |
| Chat | Copied by itself. Everyone’s move at one moment, soon after the last person’s are here | While somebody’s missing, only the owner can go on without them, in Settings, which says who. Somebody quiet for a month who still shares a chat with someone who isn’t is waited for as well |
| Astra | Yes, once their training has: the garage, their own road and their best times (“How Astra moves”, below) | It doesn’t have to stay: `MOVES` has `astra:all`, so each of them can take it back, in Settings |

**The morning summary, rain, warnings and the sun come by themselves too.** The first goes with `diary`, and the rest with `weather`, once its places are here. (`services/live/src/moves/notices.ts`)

- They wait for the same thing as reminders do: a device that notifications really reach. Until then the older one goes on sending them. A device that’s only on for Weather’s own address doesn’t count, as the older one may be telling their others.
- Theirs is turned off in the older one first, and read back. Nothing’s sent from here for any of them until it’s known to be off, and it’s tried again by itself, after a minute at first, and within ten while the older one’s only away. For anything else it’s never more than an hour.
- Their time and places are kept. Somewhere the older one tells them of that isn’t a place here is made one. What’s off there is off here.
- The morning isn’t changed over in the five minutes before it’s due there or the ten after, nor while Today says that day’s hasn’t gone yet. So there’s one that day, from one or the other. If it had stopped there and couldn’t say so until after its time, that day’s comes from here, late, for up to three hours.
- What they’ve said already stands: brought, sent back, or “Leave it”. So does a morning time they’ve chosen here, which is the one that’s used.
- Some stays in the older one, and it says so in Weather: a place they’ve removed here, more than twelve for rain or for warnings, or all of it while Weather’s notices are off here.
- The older one’s emails of them stop. InFlite sends notifications only.
- “Go back to the older one” isn’t there any more. Only leaving InFlite has the older one tell them again.

## How Chat moves

A conversation has two ends, so Chat moves for everyone at once. Until it does, Chat in InFlite 2 is the older one’s.

1. **Copied.** Each person’s chats are brought here as them, by the sign-in they already have there, a little at a time. It can stop anywhere and carry on, and doing it twice changes nothing. Messages stay locked as they were: only people’s own devices open them. Each keeps its own time, so it goes 30 days after it was sent, here as there, and one that’s past that is never brought or counted. A photo to be seen once is never asked for, since asking opens it, and nobody’s marked as having seen anything. What each has chosen to show there (when they’ve read something, when they were last there, that they’re typing) is what’s shown here until everyone moves. For someone who comes later, whatever they’d turned off there starts off here.
2. **Counted.** Friends, groups, messages, marks, files and what’s unread are counted on both sides. Each person’s says *all here* only when every number agrees, or there’s a name for why it doesn’t: still on its way, a photo that had gone, one to be seen once, faded or deleted here, more than the older Chat gives at once (its newest 300 in a chat), or from someone who isn’t in the group here. If something here and there has the same number and different words, it stops, and both are kept. `node services/chat/tools/move.mjs --next` or `--live` prints the numbers, and no names.
3. **Switched.** The owner moves everyone, in Settings; with `chat:must` it’s done by itself once nobody’s missing. It’s refused while anyone who’s used the older Chat in the last month, or shares a chat with someone who has, isn’t all here, or hasn’t opened InFlite 2 yet, and it says who. The owner can go on anyway: what’s sent to someone who hasn’t come is there for them if they come within 30 days of it, as every message goes then. Whoever writes to them is told so, in the chat.
4. **In step for 35 days, and longer for whoever talks with somebody who hasn’t come.** What’s said in the older Chat afterwards still comes, every ten minutes, and tells whoever it’s for once. After the 35 days it’s looked at each hour, for as long as somebody they share a chat with hasn’t come. What’s said here doesn’t go back to it. Blocking someone or ending a chat here does the same there, and what’s been read there is read here. What someone’s deleted here isn’t brought back.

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

**Somebody new**, who joined by a link or whose older account has gone, has nothing to move. The first time they open Astra it’s here, and Fitness with it, once `MOVES` has opened Astra for them. If the older InFlite holds a garage or a road of theirs, or they’re in Groups there, or it doesn’t answer, they see its pages as before and are offered the move. Before they’ve opened Astra it’s offered too, but only once the older InFlite has said that it holds something of theirs. It’s never begun for them, not even with `astra:all`: opening Astra is what settles it. What’s in the older one hasn’t been read then, only that there was nothing, and Astra for Mac could have put something there since. So the page about the older InFlite goes on naming their Astra, until whoever runs InFlite presses “Bring theirs across” there. That reads all of it, brings what there is, and is what lets the older InFlite be stopped.

**Somebody with an older account of their own** has the older pages until they move, whether or not they’re signed in to it. If Astra did begin here before InFlite knew of that account, moving is still offered. The road and the times come, and each garage stays as it is until it’s next changed here: one there is never written over without having been looked at.

**If the older account goes while Astra is on its way,** what had come by then is put in place the next time they open Astra, and Settings says that it’s here. A road that hadn’t all arrived is named there.

**What stays behind:** events, which are nearly always over: whoever holds one still to come makes it again here. The cafés that clubs chose are chosen again for a space. A career or a paused ride kept at `fitness.`, `astra.inflite.ai` or `inflite.ai/fitness` can’t be read from InFlite 2’s address: finish a paused ride there first.

*To go back*, in Settings, From the older InFlite. The older pages open again at the next look, with the garage as it is now. Nothing here is removed, and nothing there was. What a career has gained here isn’t written into the older one. It’s kept, and is there on coming again. Finish or save a ride paused here before going back.

**Astra goes back before Fitness does**, as its rides are saved there: Settings says so, and doesn’t let Fitness go first. (Where Fitness has to be here, `fitness:must`, it never goes, and none of this comes up.) Somebody whose Astra began here has nowhere to take it back to, so their Fitness can go. Settings tells them first that a ride in Astra is then only on the device it was ridden on, and Astra’s front page lists those until Fitness is here again.

To practise it on staging, with invented people: [staging](staging.md), “Practising Astra”.

## How Mail moves

The older Mail was one mailbox, for the owner, so only the owner has this. It’s in Settings, From the older InFlite. What to do in Cloudflare, and when, is in [going live](going-live.md), section 5.

1. **Copied.** Every conversation, with its files and its original; what’s archived, starred, put off or in the Bin; drafts, addresses and signatures; who’s been written to; and the bookings, parcels and bills found in it. The older Mail is only ever read. It can stop anywhere and carry on, and be done again to bring what’s come since.
2. **Counted.** Both sides, by kind. It says “Everything matches” only when each number does. What couldn’t be brought is named, with why. Up to twenty messages that still can’t be copied after a day of trying are set aside, so that they hold up nothing else: they stay in the older Mail, it goes on saying so, and each is put in when it can be. More than that is something else gone wrong, and nothing’s switched.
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
2. **Counted.** Activities by sport and year, files and their sizes, distance, time, climbing and load, and everything else, on both sides. It isn’t switched unless they agree. What can’t be brought is named, and the person can choose to go on without it; it’s still named once the rest is here, and is tried again once a day. What had come and has since gone from the older one’s list is kept, and named too. If their form today, or the plan for any of the next seven days, comes out differently here, it says so, and that doesn’t stop the switch.
3. **Switched.** Theirs to press, unless `MOVES` says `all` or `must`, or they’ve asked for everything at once and nothing comes out differently. What’s been changed here and hasn’t reached the older one goes first. One ride that came from several places becomes one, the usual ride is added from here, and the older morning notice goes quiet once a device here can ring.
4. **Afterwards**, it looks there every hour. A ride an old phone was still holding comes, and so does a name changed there, unless it’s been changed here too. A ride removed there stays here, and one removed here stays removed. A plan changed there isn’t used, and it says so. Nothing made here goes there.

**Rides still come through the older one**, for as long as Garmin, Strava or Apple Health is connected only there. It fetches each ride’s file by itself, but only a page of its own reads them, so InFlite 2 reads what’s waiting there when it looks, with the last fortnight’s nights, and nobody has to open the older one again. What’s waiting stays there as it is. The older one names only fifty from each service at a time, so when there are fifty, those that are here already are put in its own list, as its page would have done, and the next are named. A service connected here as well brings each ride once. (`services/core/src/carry/fit-wait.ts`)

**Begun here first.** Someone with nothing in the older InFlite has Fitness here from the first time they, or an app of theirs, use it, and has nothing to go back to. Joining InFlite 2 by a link makes an account in the older one too, for Chat, so the older Fitness is asked whether that one holds anything. If it does, or it doesn’t answer, they see its pages as before, and it’s asked again later: the next day if it held something, and after a minute if it didn’t answer. If they sign in to an older account later, its training can still be brought. What they’ve chosen here stands: a plan chosen here goes on, and they’re told that the older one isn’t used.

**The planned route.** The older Fitness keeps one for each person, for one day. It’s on its server, so it comes with the rest, and no device has to be opened for it. It becomes a saved route with the same line, hills and places, compared with the original before the switch, and it’s put on that day’s ride. Planned again there afterwards, it’s one more saved route here. One that’s only had its time changed there isn’t brought twice.

**What has to be done by hand.** Nothing, for rides to go on coming. For them to come straight here, Garmin is connected here once, and Strava too once it’s been set up, as their sign-ins there are locked: do it before the older InFlite is ever stopped. Outings and rides agreed there go on being changed there.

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
| Weather’s places, for someone who never signed in there | Offered. At Weather’s own address, with nobody signed in, they and the units are that device’s, and offered once somebody does. Each stays on the device until the account has it, and all of them if they say they aren’t theirs |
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
- **Google, Microsoft, Strava and Wahoo**, where InFlite is set up at them, have to be told both addresses beforehand.

## How it’s known that nobody’s left behind

- `node tools/ready.mjs live --older` counts both sides: accounts, passkeys, and who the older InFlite would still be telling things. It gives numbers, and an account by its id if it has no way back in.
- `node tools/switch.mjs live --look` says how many devices have come across, and whether any still has something waiting.
- InFlite 2 looks every ten minutes for anything that’s only in the older one. `inflite.ai` isn’t given while there’s any, unless the owner has said how many people may be left and what’s out moves them as they sign in (`must` in `MOVES`). Nor is it given when that hasn’t been looked at in the last quarter of an hour.

A device that was in a drawer still has its things. That’s why the older InFlite goes on running behind the new address, and why the 30 quiet days begin again with each late one.

## What each person does

They sign in once, at the address it always was, and their things move. With a passkey made at `inflite.ai` that’s all. Whoever has only a password, or a passkey from `georgefarrowgreen.com`, presses “Carry on from the older InFlite” there, signs in as they did before, and is brought back to make one. Those who like to be sure can open the older app on each device first, with a connection, and leave it open until nothing says it’s waiting.

If they use an iPhone, or had notifications on, InFlite asks for anything it needs the first time it’s opened.
