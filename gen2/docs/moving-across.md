# Moving across

Before an old address may send people on to InFlite 2, everything they had there must be here, and nothing they did may be left behind on a device. This says what comes across by itself, what a device may still be holding, and exactly what must be built or done first.

**No address may redirect yet.** Until the work below is done, both run side by side, which loses nothing.

## What comes across by itself

It’s on the first generation’s servers, and InFlite 2 reads it there and writes it back:

- Calendar, notes, people and reminders; what Today changed by itself, and its rules
- Fitness: rides, runs, plans and progress. Fitness’s own screens and Astra open inside InFlite 2
- Weather: home and saved places, once they’re saved to an account
- Money: holdings and cash
- Chats: the same conversations with the same people, once their key is here. A passkey used with the old Chat brings it, or the old password. From 2.2 they can be brought to live here (“How Chat moves”, below)
- The owner’s mailbox
- The account, and passkeys made at `inflite.ai`. One made at `georgefarrowgreen.com` can’t be used here: people sign in there once and carry on, then make a new one

## How Chat moves

A conversation has two ends, so Chat moves for everyone at once. Until it does, Chat in InFlite 2 is the older one’s.

1. **Copied.** Each person’s chats are brought here as them, by the sign-in they already have there, a little at a time. It can stop anywhere and carry on, and doing it twice changes nothing. Messages stay locked as they were: only people’s own devices open them. A photo to be seen once is never asked for, since asking opens it, and nobody’s marked as having seen anything. What each has chosen to show there (when they’ve read something, when they were last there, that they’re typing) is what’s shown here until everyone moves. For someone who comes later, whatever they’d turned off there starts off here.
2. **Counted.** Friends, groups, messages, marks, files and what’s unread are counted on both sides. Each person’s says *all here* only when every number agrees, or there’s a name for why it doesn’t: still on its way, a photo that had gone, one to be seen once, faded or deleted here, more than the older Chat gives at once (its newest 300 in a chat), or from someone who isn’t in the group here. If something here and there has the same number and different words, it stops, and both are kept. `node services/chat/tools/move.mjs --next` or `--live` prints the numbers, and no names.
3. **Switched.** The owner moves everyone, in Settings. It’s refused while anyone who’s used the older Chat in the last month, or shares a chat with someone who has, isn’t all here, and it says who. The owner can go on anyway: what’s sent to someone who hasn’t come waits for them.
4. **In step for 35 days.** What’s said in the older Chat afterwards still comes, every ten minutes, and tells whoever it’s for once. What’s said here doesn’t go back to it. Blocking someone or ending a chat here does the same there, and what’s been read there is read here. What someone’s deleted here isn’t brought back.

*To go back*, the owner says so in the same place, or, if the app itself is the trouble, `node services/chat/tools/move.mjs back --live`. The older Chat has everything up to the switch, untouched. What was said since stays here to be read, and each person’s own device puts it back there. Go back before putting an older version of InFlite 2 out.

What a device still has that the older Chat has let go of is brought by that device. It’s there for that person alone, until the other person’s device brings the very same.

To practise all of it on staging, with invented people: `node tools/practice.mjs chat --env next`.

## How Astra moves

Astra moves by itself, after Fitness, since a ride is saved in Fitness. Until then Astra in InFlite 2 is the older one’s pages.

1. **Read.** The garage, a private road and best times are read from the older InFlite as the person, by the sign-in they already have there. It answers only the person it’s asked about. It can stop anywhere and carry on, and nothing shows until all of it is here. It takes a minute or two, as the older InFlite lets each person ask only so much a minute, and there are more courses than that.
2. **Counted.** Each is compared with the one there: the garage and the road by their contents, the times one by one. The page says how many there are on each side, and gives the reason for any difference: a time that’s faster here, or one that was taken away here.
3. **Switched.** All of it at one moment, in the same write as the last count. A time that anyone could see there is only the person’s own here, until they share it.
4. **Each device brings its own part**, when Astra is next opened on it: the career, the kit and settings, and a ride that’s paused. They were never on a server, so no server can count them, and Astra’s own page says what it found.

What’s there already isn’t written over. Where both sides have changed, the one here stands, and it says so. While both run, the garage is kept the same in each, as Astra for Mac uses the older one’s, and a faster time made there comes here within a day.

If something there can’t be read, it’s asked for a few times, then the page says which it is. The rest can be brought without it.

**What stays behind:** events, which are nearly always over: whoever holds one still to come makes it again here. The cafés that clubs chose are chosen again for a space. A career or a paused ride kept at `fitness.`, `astra.inflite.ai` or `inflite.ai/fitness` can’t be read from InFlite 2’s address: finish a paused ride there first.

*To go back*, in Settings, From the older InFlite. The older pages open again at the next look, with the garage as it is now. Nothing here is removed, and nothing there was. What a career has gained here isn’t written into the older one. It’s kept, and is there on coming again. Finish or save a ride paused here before going back.

To practise it on staging, with invented people: [staging](staging.md), “Practising Astra”.

## What doesn’t, though it’s on a server

| What | Now | What must be done |
| --- | --- | --- |
| Files, private and in Google Drive | InFlite 2 has files of its own, and can connect Google Drive. Private files are copied with their folders, earlier versions, dates and favourites, and each copy is checked against the one there, but only for those `MOVES` names, which is nobody yet | Turning `files` on in `MOVES` |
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
| `inflite.ai/fitness`, `fitness.inflite.ai`, `astra.inflite.ai`, `fitness.georgefarrowgreen.com` | Changes to the plan, how a session felt, workouts and rides not yet saved, in the store `fitness`; a ride being recorded; a planned route | Copies of the last files; Astra’s camera, buttons, sound and measurements |
| `inflite.ai/weather`, `weather.inflite.ai`, `weather.georgefarrowgreen.com` | Signed in: a change to places made offline. **Signed out: every place and setting**, as there’s nowhere else for them | Units and layout |
| `inflite.ai/markets`, `finance.inflite.ai` | Nothing: each change is saved at once | The goal and monthly amount used for looking ahead; news hidden or read |
| `account.`, `auth.` and `status.inflite.ai` | Nothing | Nothing that matters |

The same app opened from the Home Screen, in Safari and in another browser has three stores, not one. Each must be emptied by itself, and only when it’s opened.

Today’s part of this is good news: `today/public/app.js` can already tell that work is waiting, without unlocking it, and sends it when the app’s next opened with a connection. Chat has a way to hand over what it holds, `pigeon/handover.html`, made when it last moved address.

## What must be built first

In the first generation, one address at a time, each change small. None of it is done, as nothing there may change without the owner’s word.

1. **Say what’s waiting.** One function for each address, answering “is anything unsent here?” from the stores above, never by sending a private word anywhere. Today has one. Chat, Mail, Fitness and Weather need one.
2. **Send it.** On opening, each sends what’s waiting, as it does now, and doesn’t move until that’s answered. What can’t be sent, such as a half-written form or an unsent message, is kept as a draft on the server or shown to the person to copy.
3. **Hand over what’s only there.** A page with nothing to see at each old address, which gives what it holds to InFlite 2 and nobody else, after checking that it’s the same person, and forgets it only once InFlite 2 says it has it. Chat’s is the pattern. It carries: Chat’s key, for anyone with no other way in; Hive’s conversations and memory; a planned route; the goal in Money; Weather’s places, for anyone signed out.
4. **Count.** Each address notes, with no names, how many devices opened it this week and how many still had something waiting. An address may move when that’s been none for a month.
5. **Move.** The service worker at each old address keeps answering with the old app even after the address changes, so the last release there must replace it with one that clears its files, leaves people’s stores alone, and lets the redirect through. Keep it up for a year: a device may not be opened until then.
6. **Send each page to its own place**, not to the front page, with links to a note, chat, day or shared thing still opening it. Only pages move. **Calls from apps and other services stay where they are** until each is replaced.

In InFlite 2:

1. The other end of that hand-over, once the first exists. It isn’t built: with nothing to talk to it couldn’t be tried, and it would be a way in that nobody uses.
2. A line in Settings that says what came across, and what’s still on the older one.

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
