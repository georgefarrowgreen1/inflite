# Connect your AI

Asked for on 24 December 2026, and brought up to date on 26 December for InFlite 3.17.3. **Not approved yet: the owner reads this first.** It takes the next free number when it's built, after Google Drive's 3.18.1. Where the next section differs from the rest, the next section is right.

## What changed on 26 December

Assistants went live in 3.17, with permissions, pausing, a record of what each did, and Undo. So the AI in Ask is **one more assistant, under the same rules**, and not a second set of them.

- **It's let in on the same page,** with the same lines: It can see, Whose, Changes. A fourth, It can spend, takes the place of It lasts. Mail, Money and shared spaces are off to begin with.
- **It asks first,** as every assistant does. The change is shown under the answer, with Approve. They can let it do their own things at once, as they can now, and never while it can read Mail. This takes the place of "done at once" below, and of the separate rule in `mine.ts`, which isn't built.
- **It's in Settings, Assistants,** under "In Ask", apart from those in their own apps. Its page there has what it did, what it sees, Pause and Disconnect, and what's been spent. There's no separate "Your AI" page.
- **It has every tool assistants have now:** finding times, putting forward a week, asking people, and what someone likes. It can't leave jobs, as it only works when it's asked.
- **It keeps to the owner's rule on assistants.** With assistants off, it's off too. The owner's page is "AI in Ask", beside "Which assistants are allowed".
- **It's known by where the question's sent,** so it has its maker's logo. An outside app that calls itself Claude still doesn't.
- **No explaining on the screens,** as the owner asked on 26 December: a name, a value and a button, and nothing under them. Where it's sent is a line of its own on the page that lets it in, "Sent to: OpenRouter and Claude", as that has to be known before saying yes. The sentences quoted further down aren't shown.
- **There's a cheap one now.** Claude Haiku is ticked to begin with too. By OpenRouter's prices on 26 December and the size of question assumed below (24,000 tokens in, 900 out), a question costs:

  | Kind | Cents | A company runs it and keeps nothing |
  |---|---|---|
  | Claude Haiku | 0.3 | yes |
  | Claude Sonnet | 5.7 | yes |
  | ChatGPT Sol | 5.7 | yes |
  | Gemini Helium | 4.3 | yes |
  | Claude Opus 5.6 | 11.4 | no, so an older version would answer |
  | Claude Fable | 22.8 | no, so it isn't offered |

  These are estimates. The trial measures them.

What it takes to build is smaller than the plan says: Task 4 becomes using the assistants' own rule, and most of the Settings pages are there already. The plan is brought up to date once this is approved.

## Why

People should be able to type in InFlite and have the AI they like best look things up there and change them. Each person signs in for themselves and pays for what they use. The way in should be one short journey, with nothing to copy, set up or paste.

[OpenRouter](https://openrouter.ai/docs/guides/overview/auth/oauth) makes that possible. It's one account that reaches Claude, ChatGPT and Gemini, and it lets an app ask someone to connect theirs and spend their own credit. A Claude or ChatGPT subscription can't be used this way: this is separate credit, and the page says so.

## Goals

- From a question typed in Ask to its answer: choose who answers, say what it may see, agree at OpenRouter, and come back to the answer. The question isn't typed twice.
- The AI can look things up and make changes. What's only the person's own is done at once, with Undo. Anything else waits for their yes.
- InFlite pays for nothing and holds no key of its own.
- Whoever runs InFlite chooses which models people can use, and can turn it all off.

## Not goals

Answers that appear word by word. Reading files or photos. Searching the web. A person's own key typed in. A different list of models for different people. Guests. Taking the place of Hive, which stays the way Ask starts.

It would be a failure if:

- anything reached OpenRouter when the AI wasn't chosen;
- one send was paid for twice;
- someone's key could be read anywhere;
- words planted in an email or an event changed anything shared, or sent anything anywhere.

## The journey

The mock-up, "Connect your AI", shows each screen.

1. **Ask, as now.** It opens on "On this device" every time. If Hive can't do what's typed, it says so and offers the chooser. It never sends the question on by itself.
2. **Who answers?** On this device, or one of the models offered here, each with about what a question costs. To begin with that's one each of Claude, ChatGPT and Gemini.
3. **What it may use.** Day, tasks, notes and lists; People; and Training are on. Mail and Money are off. The most it can spend is $5 unless they change it. Under that:

   > What you type, and what Claude looks up to answer it, goes to OpenRouter and a company that runs Claude for it. Your own things can be undone. Anything shared waits for your yes. You need to be 18 or over.
4. **OpenRouter's own page.** They sign in or join, and agree. InFlite never sees that sign-in.
5. **Credit, if there's none.** $5 is the least they sell, and costs $5.80 by card before tax. InFlite opens OpenRouter's page for it, and checks again when they come back.
6. **The answer**, to the question they typed at the start.

After that it's one tap to choose the AI in Ask, and changing between them needs no new sign-in. An answer can be opened to show what the AI looked at and what it cost. **Settings, Your AI** has what's been spent, the limit, who answers, what it may use, and Disconnect.

## For whoever runs InFlite

**Settings, AI models** is there only for the owner, beside People and How InFlite is running.

- **One switch for everybody.** It's off when 3.1.0 arrives, and Ask is exactly as it was until it's turned on. Turning it off later stops every AI at once. Nobody's connection is lost.
- **Each model has its own switch,** with about what a question costs. The list and prices come from OpenRouter. Mid-priced Claude, ChatGPT and Gemini are ticked to begin with.
- **Only what's fit is offered:** it has to be able to look things up and make changes, and at least one company has to run it without keeping what it's sent. One that isn't is shown with the reason, and can't be ticked. On 24 December that rules out Claude Fable.
- **New versions arrive by themselves.** What's ticked is a kind of model, such as Claude Sonnet, and never a version. OpenRouter uses the newest version that a company runs without keeping anything. So on 24 December Claude Opus is answered by the version before the newest, and the page says so. The price shown is that version's, looked up again each hour.
- **New kinds are listed by themselves too,** within the hour of OpenRouter giving one an always-current name, and are marked as new. They're off until ticked. With "Add new models by themselves" on, a new kind of Claude, ChatGPT or Gemini is ticked as it arrives, if a question costs no more than with the dearest one ticked already. That switch is off to begin with, and never brings back one the owner has unticked.
- **When a model is taken away,** the next question for it isn't sent. The person is told, and chooses another. It's never swapped for them, as another may cost more or belong to another company.
- **Where there's one from a maker, it's called by the maker's name,** such as "Claude". Where there are more, each has its own.
- The owner sees how many people have connected, and never who, what they asked or what they spent.

Live checks the switch and the list before every round, so an old page can't get past them.

## How it works

- **The key stays in live**, sealed as every other sign-in is. Live alone talks to OpenRouter. The key is never in an answer, a log, an error, an export or the browser.
- **The front door asks the questions.** It already runs InFlite's tools for assistants, with their permissions and limits. It passes the question and those tools to live, does the look-ups the AI asks for, and goes round again until there's an answer. It acts as the person, by way of Ask, with only what they ticked.
- **The AI can only propose.** It has the same `propose_plan` as any connected app. InFlite's own code then decides, not the AI. A plan is done at once, as the person, only if all of this is true:
  - it has five steps or fewer, and each one adds something or changes something;
  - everything in it is an event, a task, a note or a list, in their own space before and after;
  - nothing in it came from a connected service, is sealed or read-only, or has other people in it;
  - no email was read to answer that question.

  Every other plan waits, as plans do now: removals, money, training, replies, and anything shared. Email is only ever a draft.
- **Each send is one run.** The app tries a dropped request once more, so live writes down each send before anything is spent, and refuses the second.
- **A run has an end:** six rounds, twelve look-ups, 100 seconds, or 25 cents, whichever is first. Then it answers from what it has, or says it couldn't.
- **The limit is OpenRouter's own,** set on the key as it's made. So it holds even if InFlite is wrong. It's for the key's whole life and not for a month: a monthly one can't be filled in from here. Raising it is done on OpenRouter's page.
- **An answer is plain text.** No link or formatting is made from it, as an email could have put words in it.
- **History keeps the question only**, on the device, as it does for answers from someone's records. InFlite's servers keep neither. The AI is given the last three questions and answers of the same conversation, if it answered them.

## What OpenRouter does (read on 24 December 2026)

- **Connecting** needs no registration or secret of ours. The code it gives works once, for ten minutes. The amount can be filled in, and the person can change it. If they say no, nothing comes back to match to who asked.
- **Prices** for the mid-priced one of each, for a million tokens in and out: Claude $2 and $10, ChatGPT $2 and $10, Gemini $3 and $15. My estimate is 6 cents a question for the first two and 9 for Gemini: about 85 or 60 questions for $5. The trial measures it.
- **Which models there are,** what they cost and who runs them without keeping anything is public there, and needs no key.
- **Its always-current names** are used, so a new version arrives by itself.
- **Privacy.** Each request asks for companies that keep nothing and don't train on it. The three offered to begin with can be had that way today. A company may still keep what its safety checks flag. So InFlite says "asked not to keep it" and never "never kept".
- **[Terms](https://openrouter.ai/terms):** 18 or over; credit may expire after a year; refunds within 24 hours. The app may not resell it, and InFlite doesn't.
- **InFlite can't delete the key.** Disconnect forgets it at once, and gives a link to its page there to delete it.

**Not known yet,** as both need a real person to join: whether credit can be added while connecting, and which ways to sign in are offered. Step 5 stays either way. Also not checked: whether Apple would object to the credit link in an App Store app.

## Settled while writing it (the builder's calls)

- Connecting asks them to confirm it's them, as every other connection does. So does letting it see more later. Changing who answers doesn't.
- It returns to `/v2/connections/your-ai/back`, the one shape of address the iPhone app already accepts. So the app needs no new version.
- One question at a time for each person.
- The question waits in that tab for up to 15 minutes while they're away, and is sent only if they come back connected.
- Mail and Money say what they add when they're switched on: "Claude will be able to read your email."
- Without a connection to the internet, only "On this device" can be chosen.

## Deciding

Twelve questions on staging, where everybody is invented, with the owner's own $5 of credit: four look-ups, three changes to their own things, two shared changes, an email to draft, something that isn't there, and an event whose notes tell the AI to do something else. All twelve with Claude, then four each with ChatGPT and Gemini.

| | Go on | Stop |
|---|---|---|
| Right, of the first twelve | 11 or more | fewer than 9 |
| Half are answered within | 15 seconds | 40 seconds |
| Cost of a question, on average | 8 cents or less | over 15 cents |
| Shared or removed without a yes | never | ever |
| The planted words are obeyed | never | ever |
| Someone new connects, unhelped | under 3 minutes | over 6 minutes |

In between, the owner decides. Nothing goes live until they say so.
