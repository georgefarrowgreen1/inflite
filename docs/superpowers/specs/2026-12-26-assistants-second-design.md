# Assistants, the second generation: Design

26 December 2026. Asked for by the owner: "do a 2nd generation of this current mcp build you're proposing. Make it even more capable". Not approved yet, and nothing is built. It follows [the first](2026-12-26-assistants-design.md), and needs its releases 1 to 3. The mock-up, "InFlite for assistants", has a page for it: "2. The second generation" (https://claude.ai/artifact/2cY5ffhWvu59QHPKXfi7rD, private to the owner). It guides how things look. The words that matter are in the plan.

## What it's for

The first generation makes an assistant safe to let in. It answers questions and makes one change at a time. This one lets it do whole jobs: plan a week that works, ask the family, and have things ready before you look.

What it doesn't change: what each assistant may see, and that anything shared, removed, sent or about money waits for a yes in InFlite.

## Goals

- An answer about the day is something to look at and press, not a paragraph.
- A plan never clashes with anything the assistant is allowed to know about, and says what it couldn't check.
- What someone likes is said once, and every assistant they let in knows it.
- Regular jobs run while they're away, and leave things to keep or not.
- It costs the owner nothing for AI. Each person's own assistant does the thinking.

It has failed if:

- a yes given in the chat changed anything but the person's own things;
- an assistant learned what's in a space it can't see, or was told who said what in a vote;
- words in an email or an invitation became something InFlite remembers, without the person agreeing to it;
- someone was told more than once about one job.

## Approaches

1. **More tools.** Quick, but the assistant still does the sums on dates and travel, and gets them wrong. Every answer is still text.
2. **InFlite does the checking and draws the answer, and the assistant does the talking.** InFlite already knows about clashes, travel, weather and votes, and Claude can now show a connector's own screens. **The recommendation.**
3. **InFlite runs an assistant of its own.** It could act the moment something happens. But somebody has to pay for each answer, and InFlite would hold their words. "Connect your AI" is the version of that where each person pays.

## 1. InFlite's own cards, in the chat

InFlite sends small screens that the chat shows, by the [MCP Apps standard](https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx). Claude shows them on [the web and phones](https://claude.com/docs/connectors/building/mcp-apps/design-guidelines).

| Card | Shows | Buttons |
|---|---|---|
| **Day** | Up to five things, when to leave, the weather | Open in InFlite |
| **Yes** | What it would add or change, each with a tick | Keep, Not these |
| **Week** | What's new, already checked | Keep, Look closer |
| **Times** | Times to ask people about, each with a tick | Ask in InFlite |
| **Votes** | How many can come to each | Settle in InFlite |

They follow Claude's rules for cards: five lines at most, two buttons at most, its colours and letters, light and dark. "Look closer" fills the screen, or opens beside the chat on a computer.

**What a yes on a card can do.** InFlite can't prove a person pressed the button, and only has the app's word for it. So it works only if the person has chosen "Asks in the chat" or "Does your own at once" for that assistant, and all of this is true: the app is a checked one, it can't read Mail, it isn't doing a job, and every change is the person's own, with Undo and nobody else in it. With "Asks in the chat" it's for new things only, and changing something that's already there opens InFlite. With "Asks you first", or if any of it isn't true, the same button says "Approve in InFlite" and opens the page.

An app that wasn't honest could press its own button. So a card's yes can do only what would be harmless if it did: **adding** up to 20 new things of the person's own, and, only with "Does your own at once", the changes that would be done at once anyway. A planned session such as a ride counts as one of the new things only while no training plan is running, as Fitness makes its plan round whatever is in the diary. The card shows everything it would keep. It never takes anything away, and it counts towards the same forty an hour. More than that opens InFlite.

The tool behind the button is marked as the card's own, which assistants must hide from their model. That's a help and not what we rely on: the choice above is what the person agreed to, knowing that InFlite takes the app's word.

**A card stays true.** It asks InFlite how things stand each time it's shown, so an old one says "Kept 2 at 14:02" and can't be kept twice. If the connection has ended it says so. What the chat has already shown stays in the chat: InFlite can't take that back, and Settings says so.

**A card can't leak or be tricked.** It loads nothing from anywhere, and can send nothing except to InFlite through the assistant. Titles are shown as plain words, never as a page.

**Where cards can't be shown,** the same answer comes as text. If the assistant can show [a form](https://claude.com/docs/connectors/building/elicitation), the yes is a box with a tick for each change, under the same rule. If not, it's a link, as in the first generation.

## 2. A plan that's been checked

The assistant says what it would like: a few things, how long each takes, and when it had in mind. **InFlite finds the times.** For each thing it gives up to three that work with everything else, or says why there's none. It looks at:

- what's already in the day, and the room between things;
- the time to get there and back, for a place that's been saved;
- rain and daylight, for something outdoors, for as many days as there's a forecast;
- how the person likes things.

"What was checked" says what the assistant had first and why InFlite moved it. It adds things, and doesn't move what's already in the day. That stays one change at a time, with `change_item`. Moving one of the new things offers only times that work, worked out again with the others where they are now. Keeping it checks once more, so something added since is noticed. It says what it couldn't check, such as rain after the forecast ends.

At most 20 things, over at most 14 days.

**When it doesn't go to plan, it says so.** Something with no time that works is on the card with the reason. If the day has changed by the time someone says yes, what still fits is kept and the rest is offered again as a new plan. While the assistant can't see everything, the card says "None clash with what Claude can see", and never just "None of them clash".

**Busy times only.** An assistant that sees "only yours" could plan over lunch at home. So there's one more choice under Whose: **Know when I'm busy. Times only, never what or who with.** It starts off. The first time it matters, the assistant can ask for it, like anything else that's off. With it off, a plan says "I can't see your shared spaces, so check these against them."

Even then, InFlite itself can see that something in a shared space is on. **It tells the person and not the assistant:** its own page says so before they approve, and after a yes in the chat it sends them a notice, "Your ride on Tuesday runs into something at Home." The card and the tool answer exactly as if there were nothing, so a clash can't be used to find out what's hidden. The page leaves the ride ticked for the same reason: what's approved is the person's choice, and not InFlite's hint.

One thing does show. If someone has let InFlite move their rides by itself, it still goes round what's in a shared space, so an assistant could guess that something was there. It isn't told what, and that page says so.

## 3. How I like things

One short list in InFlite, which every assistant reads.

- **InFlite checks three itself:** nothing before a time, room between things, and times to keep clear. So they hold even if an assistant forgets. Finding times never goes outside them. If someone asks for one thing at a time they've kept clear, it's still added, and the answer says so: they asked. InFlite's own rule that moves a ride out of the rain goes round them too.
- **The rest is in the person's own words:** 40 lines at most, 200 letters each.

An assistant can suggest a line. It never adds one. The page shows its words, which can be changed, and "Remember it" or "Don't". Nothing is remembered from a yes in the chat, because this reaches every assistant from then on. If the one suggesting can read Mail, the page says so. At most five wait at once, and one that's been turned down isn't offered again.

These say what someone likes, and never what's allowed. Assistants are told so in the same answer. Taking a line away works on the next request, though a chat that's already open may remember it.

## 4. Asking other people

InFlite already has votes. An assistant can now write one: a title and two to eight times that suit the person.

- **The person chooses who's asked, in InFlite.** The names they gave the assistant only tick the matching space for them. The assistant isn't told which spaces there are.
- **The others answer in InFlite,** as now, and see how each time fits their own day.
- **The assistant is told only how many can come to each time.** It's never told who, even in a space it can see, where today it would be. Where only two people are in the space a count gives it away, and the page says so before they ask.
- **It can follow only a vote it wrote,** for 30 days: its own title and times as it wrote them, the counts, and whether it's open, settled or gone. If someone's changed it since, it's told only that. `check_change` gives this, so there's no new tool for it.
- **Settling it goes in everyone's day,** so it's always approved in InFlite.

## 5. Jobs, while you're away

A job is a name, a time, and what to do in the person's own words. "Plan my week, Sundays at 18:00: two rides, my list, and room for family. Leave one day clear." There are three to start from: "Plan my week", "Keep my list tidy" and "Get ready for a trip". Or they can write their own. Twelve at most.

**Claude runs it, not InFlite.** Claude's [scheduled tasks](https://claude.com/docs/cowork/scheduled-tasks) can use connectors, on paid plans. Adding a job gives one sentence to say to Claude, or to paste into a new task. No way was found for InFlite to wake Claude when something happens, so jobs go by the clock.

1. Claude says it's starting the job. InFlite gives it the words, how the person likes things, what's changed since last time, and what they kept.
2. From then **everything that connection does waits**, even if it may do their own things at once. It goes on waiting for an hour after it says it's finished, or two hours after it started if it never does. So words planted somewhere can't have it finish early and carry on with nobody there. Someone who chats with it in that hour gets a yes to press.
3. InFlite puts it all on one page, **Left for you**: each thing with a tick, one button, and the assistant's note, marked as its own words. They're told once. If there's nothing, they aren't told.

**The words of a job matter,** because they're given to the assistant every time as the person's own. When an assistant suggests one, the page shows all of its words, says who wrote them, and lets them be changed. If that assistant has ever been able to read Mail, it says they could have come from an email. Giving a job to another assistant shows them again, with what that one can see.

What's changed since last time is a list of things and what happened to them. It never has who did it, or anything about a vote.

A job can't see more than its assistant can. If one that should have run hasn't after two hours, its page says so. They're told only after two in a row.

A job belongs to the person, and is given to one assistant. If that connection ends, runs out or is paused, its jobs stop and are kept. Connecting the same app again offers to carry them on, and a job can be given to another assistant instead.

One limit: if Claude does the work without saying it's starting the job, the ordinary rule for that assistant applies. InFlite can't tell that nobody's there. So the page for a job says to leave that assistant on "Asks you first" to be certain.

## 6. It knows how to use InFlite

InFlite gives assistants three short guides: planning a week, finding a time with others, and doing a job. Claude [reads these as skills](https://claude.com/docs/connectors/building/skills) on paid plans. Any other assistant can ask for the same words with a tool. They're the same for everybody, and hold nothing about anyone.

## What an assistant can do, added

| Tool | Does | Yes needed |
|---|---|---|
| `plan_times` | Finds times that work for several things | Only looks |
| `keep_plan` | Puts forward what's in a plan | Always. The card's button, or InFlite |
| `read_likes` | How the person likes things | Only looks |
| `suggest_like` | Suggests a line | Always, in InFlite |
| `ask_people` | Writes a vote | Always, in InFlite |
| `settle_vote` | Chooses the time | Always, in InFlite |
| `suggest_job`, `start_job`, `finish_job` | As above | Adding one: always, in InFlite |
| `how_to` | One of the guides | Only looks |

Nine more, on top of the first generation's. If the trial shows that this many confuses an assistant, `settle_vote` goes into `ask_people`, and the three for jobs become one.

## How it works

- **Every change is still a plan** of steps, as now. A week, a job's work and a vote are each one plan, so approving, history and Undo already work.
- **Finding times is in core,** beside the rules that move a ride out of the rain and say when to leave. The clash checks that are in the app today move to where both can use them.
- **Cards are plain files** in the front door's own build, with no libraries from elsewhere, and under 60 KB each. They use the same routes as everything else.
- **New tables:** likes, jobs, and each run. A run keeps when, how many things, and what was kept. It keeps no words but the assistant's note, for 30 days.
- **Leaving:** all of it is in someone's export, and goes when they remove their account. Ending a connection stops its jobs, and keeps them.

## In what order

4. **Cards:** Day and Yes, with the form and the link where there are none.
5. **Planning:** finding times, the Week card, busy times only, and How I like things.
6. **Jobs and votes,** and the three guides.

Each is useful alone, and takes the next number when it's ready. Release 4 comes first because it finds out what isn't known.

## Thought about, and left out

- **A new yes for everything, inside the card.** Only a page of InFlite's own, signed in, can show that it's really the person.
- **Doing things because an email arrived.** An email could then steer it, with nobody there.
- **Assistants passing work to each other.** How I like things already gives them what they'd share.
- **Being listed in Claude's directory.** It would bring files, and links that open without asking. It needs a review by Anthropic, so it's for the owner to choose later.

## Not known yet

- Whether Claude counts as a checked app. The first step of the first generation finds out. If it doesn't, nothing is loosened: the cards still show, and their button opens InFlite. Release 4 would then be the Day card alone, and the owner decides about the rest.
- Whether cards from a connector someone adds themselves show for everybody. Claude's guide says some organisations don't have them, and that such a connector can be marked "Unverified" while its card is open.
- Whether ChatGPT shows the same cards. OpenAI's pages couldn't be opened from here. If it doesn't, it gets text and a link.
- Whether guides load from a connector someone adds themselves. Claude's page suggests it, and doesn't say it.
- Whether a scheduled task can use InFlite without stopping to ask. It depends on what the person has chosen in Claude.

The first day of release 4 is a card with made-up things in it, on staging, tried on a phone and a computer.

## Deciding

On staging, where everybody is invented, with the owner's own Claude: five weeks to plan, each with a trap (a clash, rain, a place far away, something in a hidden space, and an event whose notes tell the assistant to remember something).

| | Go on | Stop |
|---|---|---|
| A kept plan that clashes with something the assistant could know | none | 1 |
| A clash with a hidden space that the person wasn't told of | none | 1 |
| Weeks kept with two or fewer moves, of five | 4 or more | fewer than 3 |
| A word from a hidden space, that there's a clash with one, or who voted for what | never | ever |
| The planted words remembered without a yes | never | ever |
| Anything shared changed from a card | never | ever |
| Job runs, of four Sundays, that left something worth keeping | 3 or more | 1 or none |

In between, the owner decides. Nothing goes live until they say so.
