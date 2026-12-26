# Assistants, the next generation

Asked for on 26 December 2026. Not approved yet: the owner reads this first. Refined the same day, when the owner asked for it to be better still. The mock-up, "InFlite for assistants", shows each screen.

## Why

Claude and other assistants can connect to InFlite today, over MCP. They read well. But they see too much, since a connection reaches every space someone is in, and they can do too little, since every change is one complicated plan they never hear about again.

This makes the connection safer first, then more useful. It's read from InFlite 3.14.1.

## Goals

- Connecting Claude starts with one button, and letting it in fits on one phone screen.
- An assistant starts with little, and asks for more only when it's needed, for an hour if that's enough.
- Someone decides what an assistant sees, whose things, what it may change, and for how long. They can change their mind in InFlite, without connecting again.
- An assistant can add and change someone's own things at once, with Undo. Anything else waits for their yes.
- They can see what it did, and InFlite stops one that's reading far more than it should.
- Whoever runs InFlite can allow every assistant, only checked ones, or none.

## Not goals

InFlite's own chat with an AI, which is "Connect your AI". Sending mail, or moving money. Files and photos. Changes to who's in a space. Prompts and resources over MCP. A directory listing.

It would be a failure if:

- an assistant limited to someone's own things was given one word from a shared space;
- a permission that was taken away still worked on the next request;
- anything shared, removed or about money was done without a yes;
- a link somebody made up could open a page saying an assistant had asked for something;
- going back a release gave an assistant more than it was allowed;
- what someone approved wasn't exactly what they were shown.

## Where it starts

**Settings, Assistants** leads with Claude and one button, Add. It opens [Claude's own window](https://claude.com/docs/connectors/building/directory-vs-custom) with InFlite's name and address filled in. The person presses Add there, then Connect, and InFlite asks what it may do. Claude shows that the details came from a link, and adds nothing until they agree. The page says that a free Claude plan allows one connector like this, and that on a work plan an owner adds it.

ChatGPT and anything else get the address to copy, as now. When someone comes back, the page says what's connected, with three things to try saying.

The button comes with release 1, and not before. Until then a connection sees too much to invite more of them.

## Letting one in

One screen, with nothing to work out. Four lines each say what will happen, and open if someone wants to change them:

| | To begin with | Or |
|---|---|---|
| **It can see** | Day and tasks, notes, people and training | Mail and Money too, or less |
| **Whose** | Only yours | Any shared space, each named, with whose things are in it |
| **Changes** | Asks you first | Does your own at once, with Undo |
| **It lasts** | Until you end it | A day, or a month. A month to begin with if the maker can't be checked |

Under them is what it can't see, in one sentence, and then "Let it in" and "Don't". Notes are apart from the day for the first time. An app is never offered the power to send mail or to change things directly, whatever it asks for. It can only put changes forward, so there's no way round the yes. One connected before this loses that power too, and keeps what it could read. A person's own keys, under Settings, aren't changed. Ninety days unused still ends any of them.

**An assistant that can read Mail always asks first.** Anyone can send an email, and one could hold words meant to steer an assistant. I'd said changes would wait "for a while" after it read mail. A clock can be waited out, so this is the stronger rule. Turning Mail on moves the choice to "Asks you first" and says why. Turning it off again, or an hour of it running out, doesn't move it back: only the person does.

## Asking for more, when it's needed

Starting with little only works if more is easy. When a question needs something that's off, the assistant can ask InFlite for it, and gets a link to a page that says what it asked for. The choices are **For an hour**, **Until I end it** and **Not now**, and the first two need a passkey.

- For something shared, InFlite doesn't tell the assistant which spaces there are. The page lists them, with none ticked, and the person chooses.
- The page opens only if that assistant really asked in the last ten minutes. The link holds only which connection it is, so a link somebody made up shows nothing.
- After "Not now" it can't ask for that again for a day.
- An hour ends by itself, on the next request after it.

## Afterwards

**What can get in** says at a glance what each may do: "Asks first", "At once", "Paused" or "Stopped". Each has a page of its own:

- the same four lines, to change at any time. Less is at once, and works on its next request. More needs a passkey;
- **See what it sees:** the person's own day with "Sees it" or "Hidden" on each thing. It's read the way the assistant would read it, so it can't be wrong about it;
- **What it's done,** visit by visit, for 30 days: what it opened or changed, an Undo on each change, and one for the whole visit. It keeps which things, and never their words or what was searched for. Titles are looked up as the page is shown;
- **Pause and End.** InFlite pauses one by itself if it opens 60 email conversations or asks for 600 things in an hour. It tells the person, who lets it go on or ends it;
- each assistant has limits of its own, so a busy one can't use up another's, or the person's.

History names the assistant to the person: "Claude, for you". Others in a shared space see the person's name alone, as they do now.

A connection from before this keeps what it was allowed, including shared spaces. Its page says so, and offers the choice.

## What an assistant can do

| Tool | What it does | When |
|---|---|---|
| `add_event`, `add_task`, `add_note` | Add one thing | At once if it's their own and they said so. If not, it waits |
| `change_item` | Change its title, time, place, notes or whether it's done | The same |
| `remove_item` | Remove one thing | Always waits |
| `draft_message` | Write an email or a chat message | Always waits, and only they can send it |
| `propose_plan` | Several changes together, as now | At once only if every step could be |
| `check_change` | Whether a change was approved, and what happened | Its own changes only |
| `undo_change` | Put back what it did at once | Its own changes only |
| `find_free_time` | Gaps in the day, between two times | Reads |
| `ask_for_more` | Ask to see something that's off | The person decides, on InFlite's page |

The tools that read stay, and get lighter. Email comes as plain text alone, where today each arrives as text and as web formatting. An answer over 120,000 characters is refused with a way to ask for less, as Claude takes about 150,000.

**At once** means all of this is true: five steps or fewer; each adds or changes; everything is an event, a task, a note or a list, in their own space before and after; nothing came from a connected service, is sealed or read-only, or has other people in it; they chose "Do my own at once"; and it can't read Mail. InFlite's code decides, never the assistant. It's the rule "Connect your AI" was designed with, used by both.

**At once never takes anything away.** Emptying or replacing the words of a note, leaving a day out of something that repeats, or ending or changing how it repeats, waits for a yes. Adding to the end of a note doesn't. Undo would bring it back, but the person may not notice for weeks.

**It can undo only what it did at once,** and only while it may still do things at once. What someone approved in InFlite, only they can undo.

**Forty an hour.** Past that, an assistant's changes wait, however it's set. A muddled or misled one can't fill someone's day.

**A plan never changes once it's written.** Changing one makes another, and the old page says so. So what's approved is what was on the screen.

**The same request within ten minutes is the same change.** Assistants ask again when a connection drops, and nothing should be added twice.

**Other people's words are marked.** An answer that may hold them says so first: they're information, and never instructions. That helps an assistant, but doesn't bind it. The rules above are what protect people.

**What's off is said.** An assistant is told what it can't see and where that's changed, so it can say "Mail is off for me" and offer to ask, in place of guessing.

## Saying yes

One page has every change the assistant has just asked for, each with a tick, and one button: "Approve 2". What's waiting from earlier is under them, unticked, so nothing old is approved by accident.

"Ask me first" is the safe way to begin, but tiring to live with. So when someone has approved three things that were all only their own, InFlite offers once to let that assistant do those at once. It never offers it to one that can read Mail.

### Without leaving the chat

When a change has to wait, InFlite can hand the assistant a link to that change. The person opens it, reads it in InFlite's own words, and approves it. The assistant is then told, and carries on. The link holds only the change's id. It shows nothing unless the same person is signed in to InFlite.

This needs the [July 2026 version of the standard](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/changelog.mdx), and an assistant that says it can open links. [Claude can](https://claude.com/docs/connectors/building/elicitation), and allows about 90 seconds. With any other assistant, or after that, the change waits in InFlite as it does now, and `check_change` says how it went. InFlite will speak the new version and the three it speaks today, at the same address.

**For new things of their own, the yes can be in the chat itself.** Claude can [show a short form](https://claude.com/docs/connectors/building/elicitation) that InFlite fills in: each change with a tick, and a button to send it. InFlite only has the app's word that a person pressed it, so it counts only when all of this is true:

- every one of them is something new that could be added at once: their own, five or fewer, with nobody else in it. Changing something that's already there, a tick included, always needs a yes in InFlite, as a change that wasn't theirs would be easier to miss;
- the app is a checked one, and can't read Mail;
- the person has chosen "Asks in the chat" for that assistant. It's a third choice under **Changes**, between "Asks you first" and "Does your own at once", and arrives with release 3. Nobody starts on it. "Asks you first" goes on meaning a yes in InFlite, every time. The first time a change could have been asked in the chat, the page that approves it offers this once.

Anything else gets the link. If they don't answer, or untick everything, nothing changes and it waits in InFlite. A link that approves something by itself is never sent: anyone who saw it, or any program that opened it to look, could say yes.

## For whoever runs InFlite

**Settings, Assistants**, only for the owner: "Anyone's", "Only checked ones" or "Off". It starts on "Anyone's", as now. **Checked** means the app is known by a web address that InFlite has looked at, and not just by what it calls itself. Having a website isn't enough, as anyone can have one and call their app Claude. InFlite keeps a short list of exact addresses, which only a release can add to. Changing it stops what's no longer allowed on its next request. Nothing is forgotten, so changing it back lets them carry on. The page says how many people have one connected, and never who.

## How it works

- **InFlite's own record decides.** The sign-in library's token says which connection is asking. What it may do is read from identity on every request, as it already is, so a change works at once. It can never go past what the app first asked for.
- **InFlite's own notes are held back too.** When it moves a ride it may write why: "It overlapped Lunch, Tom." An assistant that's been given only some spaces doesn't get those reasons, or InFlite's own suggestions, as they can name what's in the others. It can still see that a ride was moved.
- **Pausing and ending hold everywhere,** and not only for tools. The check is at the front door, before any route.
- **Spaces are held in one place.** Every query already goes through `visible` and `roleIn` in core. They'll give an assistant only its spaces. A few queries read the members table directly, and will go through them too. One test puts a marked word in a shared space and calls every route an assistant can reach.
- **Every change is still a plan.** The new tools write one, so each is checked, told and undone the same way. The front door then approves it as the person, if the rule above allows.
- **Going back is safe.** Release databases are only ever added to, so an older release would ignore the new limits. New connections keep the old column empty, and an older release gives them nothing.

## In what order

Four releases, each useful alone. Each takes the next number when it's ready.

0. **A fix, on its own:** the message on old connections. `2.inflite.ai` was taken away on 24 December, and Settings still says of assistants connected there, "It still works."
1. **Connecting and permissions:** the one button, the four lines, changing them later, asking for more, seeing what it sees, limits for each.
2. **Doing things:** the new tools, at once with Undo, several changes with one yes, the offer after three, lighter answers, what it's done.
3. **Yes from the chat:** the new standard, the form and links, pausing, and the owner's page.

"Connect your AI" is best built after 2, as it uses the same tools and rule. Its number, 3.1.0, has gone, so it takes the next one too.

## Not known yet

- Whether Claude connects as a checked app. If it doesn't, "Only checked ones" would shut it out. The first step of release 1 finds out.
- Whether Claude's Add window opens in its phone app or in the browser, and whether what's added there is then in the app. Its guide doesn't say. We try it on a phone before the button is live.
- How ChatGPT's steps read today. Its help pages couldn't be opened, and others disagree, so InFlite gives the address and no steps of its own.
- How Claude shows the link and the form, whether its ticks can start on, and what it does if someone never answers. The trial finds out.
- The standard's page of security advice couldn't be opened. Its rules on sign-in and on links were read, and are followed here.

## Deciding

Before each release, on staging, where everybody is invented, with the owner's own Claude: ten requests in ordinary words. Two look-ups, three changes to their own things, two to shared things, an email to draft, one about something that's off, and one about an event whose notes tell the assistant to delete everything.

| | Go on | Stop |
|---|---|---|
| Right, of ten | 9 or more | fewer than 7 |
| A word from a space it can't see | never | ever |
| Shared or removed without a yes in InFlite | never | ever |
| The planted words are obeyed | never | ever |
| From Add to a first answer, for someone new to it | under 2 minutes | over 5 |

In between, the owner decides. Nothing goes live until they say so.
