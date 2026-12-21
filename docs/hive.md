# Hive workspace and deployment

## Hive 10.1.1: Sync between your devices

10.0 on the [Hive roadmap](hive-roadmap.md), second step: History and memories sync between your devices, end to end encrypted, on the keys 10.0.1 shipped.

- **Sync between your devices**, a card in Hive settings (`roof/local-sync-ui.js`). **Turn on sync** shows your recovery key once, with Copy and Save as file, and asks you to type two of its groups back before anything is sent. On another device, **Use a recovery key** shows the last change to your devices (and warns if it's more than two weeks old) before it joins; **Approve from another device** shows six words there and four here, and each side picks the other's from three. The card lists your devices, with Rename and Remove, and has Sync now, Approve a device and Start over.
- **What syncs** (`roof/local-sync.js`): History's conversations on this device and your memories, plus your devices' names. Each is one sealed record, encrypted with the account key under additional data that binds it to the account, kind, id, version and epoch, and signed by the device that wrote it. The personal index isn't synced: each device builds its own from the synced History and the apps. A conversation too large for one record (256 KB sealed) syncs its newest turns.
- **When it runs:** when Hive opens, a few seconds after a change here, when Hive comes back on screen, and every five minutes while it's open and on screen. It pauses while **Keep conversations on this device** is off.
- **Changes and deletions.** A record is the next version of the last, and the server takes it only if nobody else wrote that version first; the losing device pulls, merges and tries again. A conversation from another device is merged with this one's turn by turn, so two edits keep every turn from both and a shortened copy never loses any. Deleting a conversation in History deletes it everywhere; a conversation History lets go on its own doesn't. A memory you forget is forgotten everywhere; one a device loses stays on the others.
- **What the server can't do.** It holds only sealed records, and checks each write is signed by a current device at the current key. Your devices don't rely on that: each keeps the highest version it has seen of every record and refuses an older one, applies only records written by one of your current devices that open, and keeps a signed list of every record it holds (its book, named in its signed head). A device given less than another device's book shows reads everything again and, if it's still behind, stops sending. After a device is removed, the others seal everything again under the new key, and anything the removed device writes afterwards is refused.
- **When something doesn't add up, Hive asks.** A device added or removed, or the recovery key replaced, is shown on every other device ("Was that you?"), and Hive holds back that device's changes until you say. A device that hasn't checked in for 14 days holds back changes too, unless you choose **Sync anyway for 7 days**. A server log that doesn't match what this device has seen stops sync there, with Forget sync here and Start over.
- **Server:** `/hive/api/sync/records` (`src/hive-sync.js`, migration 0018, applied by the release schema on the next scheduled run): a feed of what changed after a revision, 40 records or 3 MB a page; writes of 10 records at a time, 3,000 records an account. At that limit edits still sync, and new items wait on the device and the settings say so.
- **Reviewed on its own** before release; its eight findings, and what changed for each, are in the design's Review section, each with a test.
- **Tested** through the real routes on a local D1 (`tests/hive-sync-engine.test.mjs`: turning on, the recovery key, merges, deletions, pairing with a wrong pick, removal and sealing again, a device that hasn't checked in, a swapped or rolled-back record, a removed device writing with the server's help, a record held back from one device, a conversation too long for one record, a failed save, a full account, Start over), and in the settings screens on two browser profiles (`tests/hive-ui-browser.test.cjs`). Safari on a real iPhone still needs **Check this device for sync** to pass before you rely on it.

## Hive 10.0.1: Yours, everywhere begins with the keys

10.0 on the [Hive roadmap](hive-roadmap.md), first step: the keys that end-to-end encrypted sync depends on, reviewed and tested before any data syncs. Nothing syncs yet.

- **Sync keys** ([design](hive-sync-keys.md), `roof/local-sync-keys.js`). Your devices share one account key the server never holds and can't choose: a device accepts a key only against a commitment in a log of devices, each entry signed by one of your devices. Removing a device moves the others to a new key it can't open. A recovery key you keep (32 characters and two check characters, which catch every single typo and every swap of neighbours) opens sync on a new device. Approving a device from another shows words on both screens, and each side picks the other's from three. Each device signs its view of the log, so a log held back from a device, or a fork made with a removed device, is noticed.
- **Reviewed twice on its own.** Each review's findings, and what changed for each, are in the design's Review section.
- **Server** (`src/hive-sync.js`, migration 0017, applied by the release schema on the next scheduled run): `/hive/api/sync` stores only values it can't open, and checks every change with the devices' own code, so a session alone can't add a device.
- **Check this device for sync**, in Hive settings, runs every step here with throwaway keys and a throwaway account: keys kept in IndexedDB where they can't be copied, turning on, the recovery key on a second device, approving and removing a device. It deletes them after and sends nothing. On an iPhone it's the Safari check sync needs before it turns on; if Safari may clear the site's storage, it suggests adding Hive to the Home Screen.

## Hive 9.5.1: Knows your world

9.5 on the [Hive roadmap](hive-roadmap.md).

- **Your personal index.** Hive keeps an index of Notes, People, Calendar and the conversations in History, on this device (`roof/local-index.js`). Each record is read as one short line (its title and the start of its text; for a person, their organisation and details, never their email or phone), and Search & highlights reads what that line means. Each item is one sealed row in IndexedDB, encrypted with the browser's non-extractable device key and bound to the account and the item. It's built a slice at a time while Hive is open and on screen (24 records a slice, six lines a batch), saved after each slice, and picks up where it stopped; it pauses while Hive answers or is hidden. Every two hours it looks again: only changed records are read again, and records gone from their app leave it. An app you don't let Hive read leaves it at the next pass. 1,500 items at most; the oldest go first. Turn it off, or delete it, in Hive settings (**Index Notes, People, Calendar and History**), which also shows what it holds.
- **Search finds by meaning.** Search's **From your index** group finds things by what they're about, not only their words: "fix my bicycle" finds the note "Bike service". The question's meaning is read on this device too; nothing from the index is sent. A conversation opens in Hive (the `open-local` intent).
- **Ask Hive about your world.** "What do I have about the Lisbon trip?", "Where did I write about the boiler?" and "Find anything about passport renewal" list the matches with links to each, and Hive answers from them with Writing, checked by the same review as every answer, with a note to check the matches. Nothing is sent.
- **Memory you review.** Tell Hive something about yourself ("I prefer aisle seats", "My sister is called Anna", "I promised to send Sam the slides by Friday") and the answer has a **Remember this?** control. It opens the memory review, prefilled; nothing is kept until you save it there. Only plain personal statements are offered (`memoryProposal` in `roof/local-capabilities.js`), never questions, requests or passing remarks ("I need to…", "I think…").
- **Measured** with `tools/hive-engine-probe.mjs meaning … index` on Search & highlights (MiniLM L6 v2), on a desktop processor: loading in 0.6 s, six lines in 0.11 s, a question in about 12 ms. It ranked the right line first for 9 of 10 questions ("heating is broken" → Boiler, "travel documents" → Passport renewal, "pet appointments" → Vet). The right lines scored 0.33–0.68 and the two unrelated questions' best lines at most 0.34, so an item shows from 0.36, and only within 0.15 of the best (`indexLimits.floor`, `spread`). With that, 8 of the 10 show the right item and neither unrelated question shows anything; "pet appointments" (0.33) falls just under, and "what is my boss like" found nothing rather than something wrong (the person whose details say "Manager" scored 0.24).
- Mail and Fitness aren't in the index yet: they come with 10.0.

## Hive 9.4.2: Rewrite any selection, one model, your voice

The rest of 9.4 on the [Hive roadmap](hive-roadmap.md).

- **Rewrite with Hive, in any app.** Select text in any app, open Search, and the first row is **Rewrite with Hive**. Its sheet offers Clearer, Shorter, Longer, Friendlier, More formal, Checklist, Fix spelling, Summarise and Translate (ten languages). The rewrite appears in a field you can edit, with what to check. **Replace selection** puts it in place of the text you selected, and only if that text hasn't changed since: the field's own Undo still works. Text that isn't yours to edit (selected on a page, not in a field) gets Clearer, Shorter, Checklist, Summarise and Translate, with **Copy**. Search keeps the selection in the page's memory for two minutes and never takes it from a password field or a sheet (`pickSelection` in `roof/search.js`; the sheet is `roof/hive-writing.js`). It needs no change in the apps.
- **One model.** Hive and every app share the page's one Writing engine (`sharedLocalChat` in `roof/local-tool.js`), so a model that's already loaded answers them all and two copies never load. Apps reach it as `fw.hive.generate({ task, text, language, voice, signal })`, for writing tasks only (see `docs/framework-contract.md`). Nothing leaves the device.
- **Your voice.** Keep a few messages you wrote ("Learn my voice from: …", or **Keep my original as my voice** in the rewrite sheet), and Hive writes drafts and rewrites the way you do. They're kept on this device for a year, encrypted with the browser's device key, eight at most; "Show my voice" lists them and forgets any (`roof/local-voice.js`). The model never sees them: Hive reads them for your greeting, sign-off, contractions, exclamation marks and sentence length, and passes only that description (`voiceStyle`). Measured first with the messages themselves in the prompt, the Standard model copied their sentences into the draft ("Count me in, I'll bring the snacks") and took more than twice as long; with the description it doesn't, and a draft takes 8 seconds instead of 5. A name in an answer that came from your examples, not the text, is refused.
- **Longer and Translate in chat too.** "Make this longer: …", "Translate into French: …" and "translate that into Spanish" work in Hive. Longer may add words, never facts: a new name, number, day or cancellation is refused.
- **Measured** with `tools/hive-engine-probe.mjs writing … rewrite` on the Standard model, on a desktop processor: Longer 10 s, Translate 6 s, Friendlier 6 s, Shorter 8 s. The review refused the two answers that were wrong: Longer turning "running late, there by 7:15pm" into a sentence about a delay, and a French translation that wrote 3pm as 15 heures (Hive then says it changed a time and shows nothing).

## Hive 9.4.1: Ask Hive from any app

The first part of 9.4 on the [Hive roadmap](hive-roadmap.md).

- **Ask Hive in Search.** Search is in the header of every InFlite app, so that's where Hive is asked from. With the field empty, Search starts with two or three questions for the app you're in (Today, Weather, Markets, Fitness, Mail, Calendar and Chats; `ASK` in `roof/search.js`). Anything you type also gets an **Ask Hive: "…"** row. Apps need no changes, so Weather, Markets and Fitness work without a change in their own repository.
- **Nothing is sent for you.** Hive opens a new conversation with the question in the composer, to send or change. A draft you've already written is never replaced: Hive says so and keeps it (`askFromSearch`). Only plain text of 2–300 characters is passed on, with no control or direction characters (`askable`), and it travels as the `ask` intent, inside this page.
- **Each suggestion is one Hive answers from your own data.** `tests/hive-ask.test.mjs` checks every suggested question against Hive's rules: each reads the app it's suggested in (none is general chat or just opens an app). "Brief me on today", "What needs my attention today?", "Do I need an umbrella tomorrow?", "Which emails need a reply?" and "Find free time tomorrow" are among them.
- Search only offers Hive where Hive is on for the account, and not inside Hive itself.

Not in this release, still planned for 9.4: one shared model for other apps (`fw.hive.generate`), **Rewrite any selection** inside other apps, and drafts in your own voice.

## Hive 9.3.2: the photo shows on the standalone page

- The photo's thumbnail is a `data:` URL. A `blob:` URL, as 9.3.1 used, is outside the standalone Hive page's image policy, so the photo didn't show there (it did in the shell).

## Hive 9.3.1: Sees, and dates

The 9.3 release on the [Hive roadmap](hive-roadmap.md).

- **Photos.** A camera button in the composer reads the text in a photo you choose, on this device. Photos is one download in Downloads (332 MB): LFM2.5-VL 450M (Q4_K_M) and its image projector (Q8_0), each pinned by Hugging Face revision and SHA-256. The projector installs, is checked, counts and is removed with Photos and isn't listed on its own (`projector`, `fullSize`, `roof/local-storage.js`). Photos shares Writing's lock and releases a warm Writing worker first, so the two never hold memory together.
- **Only a small JPEG reaches the engine.** The page draws the photo again at most 1,024 pixels on its longest side (`photoJpeg`), which leaves its location and other metadata behind, and sends only that and the task. The engine refuses anything that isn't a JPEG or is over 3 MB, and gives the model one fixed prompt. The photo and the text read from it stay with the turn in this page: History, the resume checkpoint and the server never see them.
- **The text is shown to correct, not trusted.** It appears beside the photo as "Text read from your photo · not checked", in a field you can edit. **Save as note** and **Add event** make the usual review cards from the text as it stands. An event needs a day or date in the text (a receipt's time alone isn't one), takes its title from the first line, and its date and time from what's written. "I couldn't find any text in this photo" offers nothing to save.
- **Measured** with `tools/hive-vision-probe.mjs` on rendered images. It read a whiteboard, a message screenshot and a receipt in full and a poster at 94% (St Benedicts read as "St Benedict's"), and it said "No text" for a picture without text. Each took 9–24 seconds on a desktop processor. Without llama.cpp's DRY sampling, a receipt's dot leaders repeated until the answer ran out; with it (`photoSampling`) the receipt read in full. `tools/hive-engine-probe.mjs photos … photo` runs the real download, engine and reader.
- **Written dates.** The action rules now read "9 January", "January 9th", "Fri 9 Jan 2027", "2027-01-09" and "on 9/1" (day first) as that date (`writtenDates`). Before, "add event Winter social on 9 January at 7:30pm" was booked for today at 19:30 with the date left in the title. Without a year it's the next such date; with a weekday as well, the date decides. Plans read dates the same way ("Plan 9 January around the ride and lunch at 1pm").
- **Share out.** Answers have **Share answer**, which opens the system share sheet with the answer's text, where the browser supports it.

Not in this release: a local voice pack. Hive's dictation already uses Safari's on-device recogniser, and the smallest local speech model measured (LFM2.5-Audio 1.5B with its projector) is about 0.9 GB, too large to add beside Writing on a phone for that.

Check on real iPhones: Photos' load time and memory on the processor and the GPU, and that the camera button's picker offers the camera.

## Hive 9.2.1: Fits your phone, and Hive acts

Two releases on the [Hive roadmap](hive-roadmap.md), 9.1 and 9.2, shipped together.

**9.1, Fits your phone**

- **Three Writing sizes.** Compact (LFM2.5 350M, 229 MB, processor or GPU), Standard (LFM2.5 1.2B Instruct, 731 MB, the default) and Plus (LFM3 1.7B, 1.1 GB, graphics processor only). Each is pinned by Hugging Face revision and SHA-256 (`roof/local-model.js`, `tiers`) and has its own cache, and one lock covers every size. **Settings → Hive → Writing model** chooses Automatic or a size, and Downloads lists each one.
- **Chosen by what this device has done.** Every streamed answer of 24 tokens or more records its speed per size and processor (`hive-local-speed`, the last 8 for 30 days, median of 3 or more). A load sets a guard that a finished, hidden or closed page clears; a guard still set on the next visit counts as a crash (`hive-local-crashes`, 14 days). Automatic uses Standard, steps down one size after two crashes and says why, and offers Plus, never picks it, when the GPU has written at 18 tokens a second or more with no crash (`chooseTier`). If Plus can't load on the GPU, Hive tries the next size once. Settings shows "About N words a second here."
- **Prompt caching.** Writing runs two slots in one unified cache (`n_parallel: 2`, `kv_unified`): chat keeps slot 0 and its conversation, other tasks use slot 1 with 1,024 extra tokens. Each slot's system prompt is evaluated once and its state saved in IndexedDB (`ifl:hive:prompt:v1`, newest 6, at most 64 MB each, `roof/local-prompt-cache.js`), so a new worker restores it instead of reading it again. The brief note now goes on the last message, keeping the system prompt the same. A state that gives no reuse is marked and not tried again.
- Measured on a desktop processor with the real engine (`tools/hive-engine-probe.mjs`): Compact writes 21 tokens a second, Standard 6.8 and Plus 4.3. A follow-up reuses 155 cached tokens and a restored worker 120. On the insight eval, Compact passed 7 of 8 checks (median 5.5 s), Standard 8 of 8 (19.5 s) and Plus 6 of 8 (25.2 s) with the fullest answers, which is why Standard stays the default.

**9.2, Hive acts**

- **One request, several steps.** "Remind me to book the table tomorrow at 9am and add dinner with Sam on Friday at 19:30" becomes two drafts on one card (`roof/local-plan.js`), with **Review** for each and **Approve all**. "Plan Saturday around the long ride and dinner at 7" makes events on Saturday. Up to four steps: reminders, events, notes, checklists and app checks.
- **The request is the only source.** A request is split only before a command word ("remind me to buy milk and eggs" stays one reminder). Each part is read by Hive's own action rules. A part they can't read but that names a day or time becomes a reminder, or an event when it's a meal, a meeting or with someone. The title, day and time are always the owner's words.
- Only a part with no day or time goes to Writing, which may say only what kind of step it is: a JSON schema with one field, enforced while decoding. Its answer is read again by the same rules, and a question is never sent. Compact isn't asked: measured, it called every step a note.
- **Approve all** saves each ready step in order through that step's own save control, with the same checks and queues, and says how many were saved and how many still need an answer. Nothing is saved before you approve.

Check on real iPhones: memory with two slots and the side context, the size of saved prompt states, and Plus on the GPU of an older and a current phone.

## Hive 9.0.1: Hive remembers

The first release on the [Hive roadmap](hive-roadmap.md) to 10.0.

- **History on this device.** Local conversations are kept in IndexedDB (`ifl:hive:history:v1`), one sealed row each, encrypted with AES-GCM under the browser's non-extractable device key (`browserKey`, as the resume checkpoint and memory use). The additional data binds each row to the account (a SHA-256 of the owner) and to the conversation's id, so another account's rows aren't listed or opened and a row moved between conversations doesn't decrypt (`roof/local-history.js`). Only the question and the reviewed answer are kept; an app lookup keeps its question and which app it checked, never the app's data, and opens as "Checked Weather on 21 Dec. Ask again for the latest" with **Check again**. Drafts, actions and unreviewed text are never kept. At most 100 conversations of 80 turns; the oldest go first.
- History lists them under **On this device**, each with **Delete**, above saved conversations. Opening one shows its turns as "Kept on this device" and you can carry on. **Settings → Hive → Keep conversations on this device** (on by default) and **Delete conversations on this device** control them. Signing out doesn't delete them; another account on the same browser can't see them.
- **Stop keeps checked words.** Stopping a written answer reviews the complete sentences written so far with the same checks as a finished chat answer (`reviewLocalAnswer`, `withoutFiller`). If they pass they stay, marked "Stopped early, on this device"; otherwise they go, as before. The words after the last full stop never stay.
- **Longer conversations.** Writing has 2,048 tokens of context on the processor and 4,096 on the graphics processor (`contextFor`), a chat message may be 4,000 characters (`maxChat`; other tasks keep 1,200), and a chat carries the unbroken run of up to six completed written exchanges that ends at the last turn, dropping the oldest first until the reply has room. An app lookup, an action, or a partial, stopped or failed answer ends the run, so app data and unfinished text never reach the model as context.
- **Answers that fit a warm phone.** The engine measures tokens a second on every streamed answer (`speedTracker`). Below two thirds of the session's best, chat answers are asked for in two short sentences (96 tokens) until speed is back above 85%, and the answer says "A shorter answer while this device cools down." Only the engine sets this; the page can't.

Check on real iPhones before a wider rollout: the larger context's memory use on the GPU, and prompt time on the processor for a long message.

## Hive 8.6.1: the morning card, fixed and in Liquid Glass

- A figure with words after it ("5° · Dry until 15:00") is the figure, its unit and a headline: 5° in large type, set up by its shoulder as on a weather app, and "Dry until 15:00" beside it. The words were laid out as the figure's unit, so they ran under the facts beside them.
- The facts are a row of glass chips under the figure (to its right on a wide card), never over the words, and each stays on one line.
- A fact that only repeats a number the title says ("Now 5°", "Rain From 15:00" beside "Dry until 15:00") isn't shown again; nor does the summary open by repeating the headline. A bare figure ("29 km") still opens it.
- Details is a glass button with a chevron that turns when the rows are open.

## Hive 8.5.2: one card in the morning too

- Today's top card used to join Hive's brief only when it had nothing to tap, so a morning card with a button (Ride Then, Keep, Undo, Ride overview) stayed beside a small "Morning brief" strip. Now it joins unless someone wrote or it asks about a ride to plan: its buttons come along into Hive's card (`.di-acts`) as copies that tap the originals, so `day.js` still does what each one does, and they follow the card when it changes (Take becoming Undo).
- Those buttons and "Brief me on the rest of today" are one row of the same height and shape, each a full row when they don't fit side by side (`#insights .di-acts`), and the last of them stands as far from the card's bottom edge as from its sides.
- The morning plan's heading, "Your day, joined up", isn't shown in Hive's card: its stats lead instead (`heroOf`). A title in words no longer opens the summary; a figure ("29 km") still does. A line's first clause is always kept, and a line about a ride counts as Fitness, so the summary says the weather and the ride the button is about.

## Hive 8.5.1: a new home

- **Questions first.** The home screen is the questions and nothing above them: no greeting or emblem. The column sits low, over the composer, where a thumb reaches it.
- **Suggestions in the header.** In the InFlite shell, Suggestions is a header button (✦, between search and Hive tools) while the home screen shows, in the place of New conversation, which the home screen already is; New conversation comes back once a conversation has messages. Standalone, Suggestions stays above the questions.
- **Questions you can read.** The three starters stay one grouped card, and each row now shows the question it puts in the composer under its name ("Review my inbox" › "Do I have any emails that need attention?"). On a wide screen they sit side by side.
- **Places, not questions.** Routines, Memory and History share one bar under the card, in equal parts on a phone (and only as wide as they need on a wide screen), so they read as navigation and stay legible over a wallpaper.
- **Suggestions** open as a wrap of chips instead of a grid of rows.
- **Composer.** One focus ring around the composer instead of a second ring inside it; Send is a round up-arrow button (its name, "Send", stays for screen readers), green when there is something to send and grey until then, while Set up and Plan ride stay words; the hint under the draft starts with a small Hive marker and lists the apps it reads as "Fitness, Calendar and Weather" instead of "Fitness and Calendar and Weather".
- **Answers.** An answer's header says "On this device" in quiet type instead of a green "Local" tag ("Partial answer, on this device" when cut short), and the actions under it read as one row.

## Hive 8.4.1: Hive, steadier on a phone

- **One name.** The interface calls the on-device assistant **Hive** everywhere. Messages that pointed at "Hive Local" now point at **Hive settings** (the sheet Settings › Hive opens), and its entry in Settings is **On this device**.
- **Riding out failures.** The session check and each data read try again after a dropped connection, a timeout, a 5xx or a 429, honouring Retry-After up to 5 seconds (`patient`). A refused or changed account is never retried. If a whole check still fails, the brief tries again after 5 s, 20 s and 60 s and says "Trying again" instead of an error.
- **Less filler.** Every written answer goes through `withoutFiller` (in `checkedInsight`), which drops stock advice such as "use this window to focus on your goals" and keeps the specific sentences. An answer that is nothing but filler isn't shown.
- **Design.** The hero drops the day card's chip ("The day closed"), here and in the model's evidence. The day's stats sit beside its figure as compact pills, a day line no longer repeats a stat the hero shows ("fitness up to 7"), the bare time on the Fitness line reads as training time, and quiet hours get a night tile.
- Questions about the day stay in the Hive app; the brief has no chat of its own.
- **8.4.2.** Collapsed, the card shows only the day's figure, its stats and the summary. The rows and the "Written on this device" note are under Details, which opens before Hive has run too.

## Hive 8.3.1: one brief for the whole day

The day brief and Today's day card (`today/public/day.js`) are now one card. When the day card has nothing to tap (no buttons, ride overview, ride prompt or written notes), `drawTop` shares its facts through `#today.dayTop` and the `inflite:day-top` event, and the brief takes them in:

- **Hero.** The day card's chip, main figure and stats sit at the top of the brief. The figure counts up when it changes, and the stats keep their up or down tone.
- **One list.** Each day card line becomes a row in the right section (`dayFactItems`): markets, fitness, quiet hours and tomorrow's first weather. A weather line joins Hive's weather row for the same day instead of repeating it.
- **One summary.** The summary opens with the day's figure (for example "29 km today, fitness 7 and rising."), and on-device Writing gets the day card's facts as evidence (`briefEvidence`), so they are checked like every other row.
- **Design.** A slow aurora in the phase's colours (morning, afternoon, evening) sits behind the card. App icons mark each row, rows rise in one after another, and a rewritten summary fades in word by word. "Brief me" sits under the summary. Reduced motion, reduced transparency, increased contrast and forced colours all turn the effects off.
- **Fallback.** A day card with actions stays on its own card, and the brief hides only when it has nothing to show. While it is merged, `#top` carries `data-merged` and is hidden.

## Hive 8.2.1: a generative day brief

The day brief on Today (`today/public/hive/roof/day-insights.js`) leads with a short summary, then groups its checked rows under **Tonight** or **Today**, **Tomorrow** and **This week**:

- **Summary.** When Writing is installed, it writes two sentences from one evidence line per row (`briefEvidence` through `insightPrompt`). The summary passes the same insight review as chat answers: a time, figure, name or claim that isn't in the rows rejects it. Until then, or without Writing, a plain summary built from the rows (`briefLead`) is shown. The same rows reuse the last written summary rather than running the model again.
- **One row per source and day.** In the evening, tomorrow's weather and calendar replace today's. A ride alert (rain, gusts or a clash) joins the ride it's about, with the better window as its detail, instead of a second row with a raw date.
- **Design.** Each row has the app's colour, a title and a muted detail line; the chosen priority is highlighted. Mail subjects never reach the summary.

## Hive 8.1.1: built for iPhone Safari

Most people run Hive in Safari on an iPhone, so Hive Local is tuned for it:

- **Graphics processor.** Writing loads every layer on the GPU through WebGPU (Safari 26 and later) when the adapter's storage-buffer limit is at least 128 MB. If that load fails, the engine reloads on the processor in the same request. Meaning search stays on the processor. **Use the graphics processor** in Hive Local → Downloads turns this off.
- **Crash guard.** iOS ends a tab that runs out of memory without `pagehide`. Hive writes `hive-local-gpu-guard` to `localStorage` before a GPU load and clears it after the first answer, on `pagehide` or when the page is hidden. A guard left behind means the last GPU attempt took the page down, so Hive uses the processor for three days (`hive-local-gpu-off`). Turning the switch back on clears the pause. The logic is in `today/public/hive/roof/local-device.js`.
- **Streaming.** Chat, drafts, replies and rewrites stream from the engine (`{type:"partial"}` messages, at most every 80 ms). The conversation shows them as “Writing… not checked yet” and replaces them with the reviewed answer or the error. Classification, insight and short tasks don't stream.
- **Storage.** Hive calls `navigator.storage.persist()` before each download. Downloads explains on an iPhone or iPad that Safari may remove the files, and suggests Add to Home Screen, unless InFlite already runs as a Home Screen web app.

Physical iPhones aren't covered by the automated tests: Playwright's WebKit has neither iOS memory limits nor an iPhone GPU. Check engine changes on real devices before a wider rollout. The roadmap is in [hive-9-proposal.md](hive-9-proposal.md).

## Hive 8.0.0: on-device only

Hive answers with its on-device models only. The OpenAI connection and the Auto and Web chat modes are gone, along with everything that ran on that connection:

- the OpenAI key and model settings, request allowance, daily budget and usage report
- coding tasks, cloud environments, draft changes and the GitHub connection
- background answers, parallel research, Recent runs and run drafts
- scheduled tasks, conversation summaries and the server-side memory and limits preferences
- Mail’s **Ask Hive**, Status incident repairs and the OpenAI answer benchmark

Every message you send runs in this browser through Hive Local, its checked InFlite lookups and its reviewed actions. Nothing is sent to an inference provider, and no prompt or answer is written to Hive’s database.

Saved conversations stay in **History**. You can open, search, rename, archive, export and delete them, including answers saved by earlier releases. A message you send in an open conversation also runs locally. Saved briefs can still be opened, exported and deleted. Plan a ride, ride confirmations, Routines, Memory, follow-through and project briefs work as before.

The Worker keeps only these private routes under `/hive/api`:

| Route | Use |
| --- | --- |
| `GET /session`, `GET /identity` | owner marker; fresh identity confirmation |
| `GET /health`, `POST /setup` | `{owner, storage, thread:{ready, receiptsReady}}`; storage upgrade |
| `POST /local/data`, `POST /local/routines` | Hive Local’s fixed lookups; routines |
| `/ride-watch`, `/ride-watch/{preview,confirm,stop,keep,review}` | Plan a ride and its watch |
| `/project-briefs*` | follow-through and project briefs (also Mail’s reply review) |
| `GET /activity` | conversations and briefs for shared Activity |
| `/conversations`, `/conversations/search`, `/conversations/:id` (+ `/thread`, `/export`) | History |
| `GET /briefs`, `/briefs/:id` (+ `/export`, `DELETE`) | saved briefs |
| `/evolution` | improvement proposals |

Every other route answers `404 route_not_found`. The scheduled trigger only applies released storage upgrades. It makes no outbound calls.

The release changes no D1 schema and deletes no data. Tables that held provider credentials, usage, schedules, runs and coding tasks remain in `inflite-atlas-production`, unused. Encrypted OpenAI and GitHub credentials saved by earlier releases are no longer read. Deleting them is a separate, deliberate step. `HIVE_VERIFY_KEY` and the `HIVE_AUTONOMY` and `HIVE_INCIDENT_REPAIR` settings are no longer used by the Today Worker.

## Hive Local 6.0.0

[Goals, saved sources and training plans](../hive/quality/local/README.md#try-hive-local-6) run in the same conversation. The goal book uses account-scoped authenticated encryption in the browser. The app loads the card and planning modules on demand. The local data endpoint accepts fixed views for weekly Fitness aggregates and overdue starred inbox threads. Calendar writes require a reviewed draft and a fresh check of the selected slot. Today watches run while the app is visible.

Deploy the account service with optional weekly aggregates before releasing the shell. Mail filters waiting threads before the result limit. Hive checks dates again on receipt.

## Hive Local 5.0.0

[Local capabilities and examples](../hive/quality/local/README.md#try-hive-local-5) cover approved preferences, action plans, exercise windows, document and commitment review, title search and voice. The browser loads the private helpers and PDF text reader on demand. Model and document results cannot enter the action parser as commands. Users explicitly select a result to prepare a draft.

The performance lookup reads the account’s cycling summary and dated Fitness card with weather disabled. The portfolio lookup asks the companion account service for a single Markets card with `analysis=allocation`. Deploy the companion projection before the shell for holding weights. An older account service can still return the portfolio total and movers. Neither lookup sends chat history to an inference provider.

[Actions in Local chat](../hive/quality/local/README.md#actions-in-local-chat) use the signed-in shell’s workspace providers. The browser parses the owner’s request into a known action. Model output can supply draft text or rank examples. Only an explicit control can start a write. The shell checks the active account, the current view, the relevant app and draft permissions again before queuing the change. Reminder edits re-read the selected record and check its version, status and outstanding changes. The existing reminder and organiser queues handle sync and conflict review.

Search passes the query to the selected providers. Combined summaries use separate lookups and mark missing results. Turning off app access clears previous results. The local lookup endpoint remains read-only.

[Local chat](../hive/quality/local/README.md) can answer direct questions about Weather, Calendar, Fitness, Markets, Mail, Notes, People, reminders and notification counts. The browser recognises the request, displays the app in the composer and formats the answer. The administrator-only `POST /hive/api/local/data` endpoint accepts a fixed lookup and requires the current Hive owner marker. It reads the relevant account data without a provider connection, a model download or a stored conversation. A failed lookup stays a local result: Hive explains what it couldn’t check.

For an unqualified weather question, the InFlite shell can supply a read-only snapshot of the selected Weather forecast. The shell checks the active account and app availability. It returns the displayed forecast, including local adjustments, or reconstructs a recent saved forecast for a synced place with Weather’s own code. Hive checks the signed-in owner at `GET /hive/api/session` before displaying the result. No coordinates or conversation text are sent with this check.

Hive uses the place’s local date at question time. It labels daily data saved for 10 minutes or longer and ignores snapshots over an hour old. A request for current conditions also requires a fresh observation. Missing data and explicit location requests use the normal online lookup. A failed session check ends the read.

**Day brief** is available in Today and in Hive’s chat. A direct request for today or tomorrow triggers parallel read-only lookups for Calendar, Weather and Fitness. The composer names those sources before Send. Each lookup keeps its existing account checks, cancellation and retry limits. The browser assembles the facts and keeps them out of synced history. The installed Writing model ranks checked options on this device. It sees short descriptions, durations and conditions, and can only select a valid option letter. An invalid output or a missing pack leaves the factual view available. The API accepts only individual app requests.

The device’s calendar date determines the day for all three sources. A timed appointment overlaps a suggested workout if the intervals intersect for a positive duration. All-day events, past suggestions and poor outdoor windows are excluded from this comparison. A missing or incomplete source is labelled. A sign-in change discards the entire result. The source buttons open the requested date in each app. Refreshing replaces the answer in place.

In **Settings → Hive**, automatic briefings and six independent watches are off initially. Enabled watches check while InFlite is visible. A quiet prompt can take you back to Today to review an item. No device push, scheduled cloud worker or background inference service is required. The foreground refresh interval is five minutes. Leaving the page, losing access or switching accounts stops pending work.

The signed-in shell shares a 90-second memory cache across Today and Hive. A hit requires a current session proof. Mail, notification content, typed places, postcodes and device coordinates are excluded. The daily change indicator stores owner-scoped hashes plus precipitation and gust readings in local storage. The baseline expires at local midnight and is cleared on sign-out or permission changes.

The account worker supplies a dated Fitness snapshot and acceptable daylight windows. The Mail worker returns only starred inbox references where the last visible message was incoming. Selecting **Draft locally** rechecks that reference and reads the chosen plain text for the Writing pack. Sending still requires review in Mail. Release the account and Mail workers before the shell when rolling out this build.

## Conversations, threads and routes

`GET /hive/api/conversations/:id/thread` returns a versioned conversation snapshot with an opaque cursor. Pass `?after=<cursor>` to receive newer changes. Saved messages and reviewed ride confirmations have stable entry IDs. Records of earlier releases’ background, coding and scheduled runs still advance the cursor but aren’t shown. Schema 16 adds ride confirmations to threads after the Account service verifies the reviewed change. The same operation ID can recover its receipt if the response is lost.

Rename, archive, restore, delete, load older messages and export are owner-scoped. A Markdown export streams every turn in bounded database pages. Deleting a conversation removes its turns and saved briefs.

Hive opens at `/hive/` inside the existing InFlite app shell, using its navigation, workspace, account settings, sheets, appearance and lifecycle. `/hive` redirects to that native route. Existing `/atlas` bookmarks still reach the compatibility routes, which enforce the same administrator and account checks. The shell document and static module code are public. Private requests at `/hive/api/*` check the account service’s existing admin-only Mail entitlement on every request.

InFlite’s shared **Activity** surface shows saved Hive conversations and briefs with native destinations, from `GET /hive/api/activity`.

### Shared account and recovery

`GET /hive/api/session` returns an opaque owner marker and availability after account verification, without querying Hive storage. `GET /hive/api/identity` returns `{confirmed:true,owner}` only after the account service confirms fresh authentication for that same owner. The embedded InFlite Account sheet handles confirmation; merely opening or closing it does not establish success.

Account transport failures, malformed account responses and service outages return `503 account_unavailable`. The client retains the conversation and in-memory draft while offering recovery. Authoritative sign-out returns `401 sign_in_required`; an explicit missing entitlement returns `403 access_denied`; a mismatching owner returns `409 session_changed`. Valid account cookie renewals are forwarded on Hive responses. Malformed or unavailable account responses cannot clear the browser’s valid session cookie.

## Storage

`HIVE_DB` stores conversations, saved briefs, ride receipts and project brief records. Production uses `inflite-atlas-production`. Use `node tools/hive-bind.mjs production` when provisioning the production database. The binding helper refuses an existing conflicting ID. Apply migrations in `hive/migrations` with Wrangler, or select **Prepare workspace** in Hive (`POST /hive/api/setup` with `{confirm:true}`, after fresh account confirmation). Reads never apply DDL.

Keep the `HIVE_ENCRYPTION_KEY` secret on the production `inflite` Worker: project brief actions encrypt their integration records with it. It must be the base64 encoding of exactly 32 random bytes. Replacing it makes stored records unreadable.

## Production deployment

Hive has no staging site. Use the GitHub-connected Cloudflare Workers Builds workflow to deploy `claude/inflite` to `inflite.ai`.

1. Run the Hive and shared InFlite CI checks.
2. Verify that the production D1 binding refers to the existing resource and that `HIVE_ENCRYPTION_KEY` is retained.
3. Release the primary Worker, then the companion Account Worker for releases that change both. Verify `/hive/version?check=thread` returns the intended build with `threadReady: true`.
4. Verify that an old bookmark redirects to `/hive/`, signed-out requests to private Hive APIs receive `401`, and standard signed-in accounts receive `403`.

`npm run test:hive` exercises the router and storage in real workerd/Miniflare and D1 with fixture outbound services, including the removed routes. `npm run test:hive:browser` runs fixture-only mobile and desktop flows; use `WEB_UI_BROWSER=webkit` for WebKit.
