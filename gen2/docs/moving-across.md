# Moving across

How people and their things come from the first InFlite to this one, what each device may still be holding, and what happens to it. The commands, and the order the addresses are given in, are in [going live](going-live.md), section 8.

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
| Money | Holdings, cash, what’s followed, the goal |
| Mail | The owner’s mailbox |
| Chat | The same conversations with the same people, once their key is here. A passkey used with the old Chat brings it, or the old password. From 2.2 they can be brought to live here (“How Chat moves”, below) |
| Fitness and Astra | Rides, runs, plans, progress, routes, the garage |

## How Chat moves

A conversation has two ends, so Chat moves for everyone at once. Until it does, Chat in InFlite 2 is the older one’s.

1. **Copied.** Each person’s chats are brought here as them, by the sign-in they already have there, a little at a time. It can stop anywhere and carry on, and doing it twice changes nothing. Messages stay locked as they were: only people’s own devices open them. A photo to be seen once is never asked for, since asking opens it, and nobody’s marked as having seen anything. What each has chosen to show there (when they’ve read something, when they were last there, that they’re typing) is what’s shown here until everyone moves. For someone who comes later, whatever they’d turned off there starts off here.
2. **Counted.** Friends, groups, messages, marks, files and what’s unread are counted on both sides. Each person’s says *all here* only when every number agrees, or there’s a name for why it doesn’t: still on its way, a photo that had gone, one to be seen once, faded or deleted here, more than the older Chat gives at once (its newest 300 in a chat), or from someone who isn’t in the group here. If something here and there has the same number and different words, it stops, and both are kept. `node services/chat/tools/move.mjs --next` or `--live` prints the numbers, and no names.
3. **Switched.** The owner moves everyone, in Settings. It’s refused while anyone who’s used the older Chat in the last month, or shares a chat with someone who has, isn’t all here, and it says who. The owner can go on anyway: what’s sent to someone who hasn’t come waits for them.
4. **In step for 35 days.** What’s said in the older Chat afterwards still comes, every ten minutes, and tells whoever it’s for once. What’s said here doesn’t go back to it. Blocking someone or ending a chat here does the same there, and what’s been read there is read here. What someone’s deleted here isn’t brought back.

*To go back*, the owner says so in the same place, or, if the app itself is the trouble, `node services/chat/tools/move.mjs back --live`. The older Chat has everything up to the switch, untouched. What was said since stays here to be read, and each person’s own device puts it back there. Go back before putting an older version of InFlite 2 out.

What a device still has that the older Chat has let go of is brought by that device. It’s there for that person alone, until the other person’s device brings the very same.

To practise all of it on staging, with invented people: `node tools/practice.mjs chat --env next`.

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
| Messages that never went | Drafts in Mail, with their files. They’re never sent by themselves: they may be months old |
| Chat’s and Fitness’s own unsent things | Chat and Fitness bring them |
| Weather’s places, for someone who never signed in there | Offered |
| Hive’s conversations | Put aside |
| Somebody else’s things, on a shared device | Left locked, and said, until that person signs in there |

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
