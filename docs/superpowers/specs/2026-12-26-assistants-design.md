# Assistants, the next generation

Asked for on 26 December 2026. Not approved yet: the owner reads this first. The mock-up, "InFlite for assistants", shows each screen.

## Why

Claude and other assistants can connect to InFlite today, over MCP. They read well. But they see too much, since a connection reaches every space someone is in, and they can do too little, since every change is one complicated plan they never hear about again.

This makes the connection safer first, then more useful. It's read from InFlite 3.14.1.

## Goals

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
- going back a release gave an assistant more than it was allowed.

## Letting one in

The page that's there now, with four things to say. Nothing else about signing in changes.

1. **What it can see.** Day and tasks, Notes, People and Training start on. **Mail and Money start off.** Notes are apart from the day for the first time. If the app asks for anything else, such as sending mail, that's a row of its own, and starts off.
2. **Whose.** Only yours, to begin with. Each shared space is a tick of its own, and says how many people's things it holds.
3. **What it may change.** "Ask me first", to begin with, or "Do my own at once, with Undo".
4. **For how long.** A day, a month, or until you end it. It starts on the last, or on a month for an app whose maker can't be checked. Ninety days unused still ends any of them.

**An assistant that can read Mail always asks first.** Anyone can send an email, and one could hold words meant to steer an assistant. I'd said changes would wait "for a while" after it read mail. A clock can be waited out, so this is the stronger rule. Ticking Mail moves the choice to "Ask me first" and says why.

## Afterwards

**What can get in** gives each assistant a page of its own:

- the same four choices, to change at any time. Taking something away is one tap and works on its next request. Giving it more needs a passkey;
- **What it's done:** each thing it opened or changed, and when, for 30 days. It keeps which things, and never their words or what was searched for. Titles are looked up as the page is shown;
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

The tools that read stay, and get lighter. Email comes as plain text alone, where today each arrives as text and as web formatting. An answer over 120,000 characters is refused with a way to ask for less, as Claude takes about 150,000.

**At once** means all of this is true: five steps or fewer; each adds or changes; everything is an event, a task, a note or a list, in their own space before and after; nothing came from a connected service, is sealed or read-only, or has other people in it; they chose "Do my own at once"; and it can't read Mail. InFlite's code decides, never the assistant. It's the rule "Connect your AI" was designed with, used by both.

**The same request within ten minutes is the same change.** Assistants ask again when a connection drops, and nothing should be added twice.

**Other people's words are marked.** An answer that may hold them says so first: they're information, and never instructions. That helps an assistant, but doesn't bind it. The rules above are what protect people.

**What's off is said.** An assistant is told what it can't see and where that's changed, so it can say "Mail is off for me" with the page to open, in place of guessing.

## Saying yes without leaving the chat

When a change has to wait, InFlite can hand the assistant a link to that change. The person opens it, reads it in InFlite's own words, and approves it. The assistant is then told, and carries on. The link holds only the change's id. It shows nothing unless the same person is signed in to InFlite.

This needs the [July 2026 version of the standard](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/changelog.mdx), and an assistant that says it can open links. [Claude can](https://claude.com/docs/connectors/building/elicitation), and allows about 90 seconds. With any other assistant, or after that, the change waits in InFlite as it does now, and `check_change` says how it went. InFlite will speak the new version and the three it speaks today, at the same address.

## For whoever runs InFlite

**Settings, Assistants**, only for the owner: "Anyone's", "Only checked ones" or "Off". It starts on "Anyone's", as now. **Checked** means the app is known by a web address that InFlite has looked at, and not just by what it calls itself. Changing it stops what's no longer allowed on its next request. Nothing is forgotten, so changing it back lets them carry on. The page says how many people have one connected, and never who.

## How it works

- **InFlite's own record decides.** The sign-in library's token says which connection is asking. What it may do is read from identity on every request, as it already is, so a change works at once. It can never go past what the app first asked for.
- **Spaces are held in one place.** Every query already goes through `visible` and `roleIn` in core. They'll give an assistant only its spaces. A few queries read the members table directly, and will go through them too. One test puts a marked word in a shared space and calls every route an assistant can reach.
- **Every change is still a plan.** The new tools write one, so each is checked, told and undone the same way. The front door then approves it as the person, if the rule above allows.
- **Going back is safe.** Release databases are only ever added to, so an older release would ignore the new limits. New connections keep the old column empty, and an older release gives them nothing.

## In what order

Four releases, each useful alone. Each takes the next number when it's ready.

0. **A fix, on its own:** the message on old connections. `2.inflite.ai` was taken away on 24 December, and Settings still says of assistants connected there, "It still works."
1. **Permissions:** the four choices, changing them later, limits for each.
2. **Doing things:** the new tools, at once with Undo, lighter answers, what it's done.
3. **Yes from the chat:** the new standard and links, pausing, and the owner's page.

"Connect your AI" is best built after 2, as it uses the same tools and rule. Its number, 3.1.0, has gone, so it takes the next one too.

## Not known yet

- Whether Claude connects as a checked app. If it doesn't, "Only checked ones" would shut it out. The first step of release 1 finds out.
- How Claude shows the link, and what it does if someone never answers. The trial finds out.
- The standard's page of security advice couldn't be opened. Its rules on sign-in and on links were read, and are followed here.

## Deciding

Before each release, on staging, where everybody is invented, with the owner's own Claude: ten requests in ordinary words. Two look-ups, three changes to their own things, two to shared things, an email to draft, one about something that's off, and one about an event whose notes tell the assistant to delete everything.

| | Go on | Stop |
|---|---|---|
| Right, of ten | 9 or more | fewer than 7 |
| A word from a space it can't see | never | ever |
| Shared or removed without a yes | never | ever |
| The planted words are obeyed | never | ever |

In between, the owner decides. Nothing goes live until they say so.
