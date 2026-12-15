# Hive Local 7.6.0

Use **Auto**, **Local** or **Web** beside Suggestions or the conversation title. The browser remembers the selected mode.

- **Auto** keeps day planning and supported Mail, Notes, People, Chats, Files, notification and reminder checks local. It also recognises simple requests for new reminders, events, notes, checklists and contacts when local tools are enabled and no additional context is attached. Under the same conditions, Auto recognises explicit memory requests and supported multi-step drafts. It uses installed Writing for eligible short edits when automatic use is on. Other ordinary chat messages use the configured provider.
- **Local** runs short conversations, writing and follow-ups directly in the conversation. Set up Writing if prompted. Ordinary chat can use one short preceding exchange. For questions about InFlite data, Hive can also use checked results from the current chat. Calculations, extracting dates from text and direct InFlite lookups work without Writing. Only the local Writing model receives excerpts for these explanations. Local ignores Web attachments. Choose files separately in the document review card. Review and confirm a change before Hive sends it to the relevant app. A failure stays on the device. Check important details.
- **Web** uses the configured provider for ordinary messages, including short edits. Earlier local turns are excluded from web requests, exports and synced history.

## Conversations with InFlite data

With **Check InFlite data** enabled, try these in the same Local chat.

| Ask Hive | What to expect |
| --- | --- |
| “What’s the weather like in Norwich tomorrow?” | A forecast with the date and location. |
| “How does that fit with my calendar?” | Hive keeps the Norwich forecast, checks Calendar for tomorrow and weighs both together. Expand the app names to see the results. |
| “I only have 45 minutes.” | The local writer can adapt its suggestion to the time limit. This step reuses the checked results. |
| “What about today instead?” | Hive checks the new date and keeps Norwich as the location. |
| “Look at my inbox and reminders. What should I prioritise?” | A new question with its own sources. Mail uses the leading request to reduce the chance of mixing up senders and deadlines. |

“Put those together” combines the two most recent distinct app results. “Factor in my reminders” includes the named app. Hive looks back through at most eight consecutive checked turns in the current chat, with up to five apps per answer. A new topic, draft, failed check or Web turn breaks that sequence. An explicit date change refreshes date-specific checks. Ask an app directly for a fresh result if its contents have changed.

App lookups can use the network. The model runs on the device and receives short excerpts, the current question and up to two earlier requests. Generated answers never serve as evidence for later answers. If Writing is unavailable, a check fails or a suggestion fails validation, the results remain available for review. Always check the source before relying on a suggestion.

## Try Hive Local 6

| Ask Hive | What to expect |
| --- | --- |
| “Set a goal: Finish my portfolio” or “Start a project: Spring series” | Review a title, save it, set progress, undo the last edit or review a reminder. |
| “I want to complete a 10-mile time trial in under 22 minutes” | Adjust power, total mass and CdA. Save the goal, then choose **Review training and power** to compare recorded rides, matching time trials and the estimated finish. **Log estimate** keeps a dated snapshot. |
| “Plan my training week” | Review up to four suggestions for the next seven days. Fitness provides training load and recent rides. Hive checks Calendar, projected workouts and the daily Weather forecast. Review an individual event and press **Add event** to queue it. |
| “Show my route forecast tomorrow” | Review the saved Fitness route, available departure times and route weather. Continue in Ride Watch to manage a plan. |
| “Find free time tomorrow” | Edit the proposed Calendar title, time or duration. Hive checks availability again before saving. A partial calendar or an all-day event blocks a suggestion. |
| “Project note: Entries close on Friday” or “Correction: Entries close on Thursday” | Check the excerpt and any suggested project link before saving. Edit or remove an outdated entry from **Show my knowledge**. |
| “Search my knowledge for entries” or “Using my goals, what should I prepare for the time trial?” | Review matches from approved, encrypted excerpts. Installed Meaning can rank them. Installed Writing can draft an answer to an explicit question with the sources shown. On low battery Hive can show the evidence directly. |
| “What changed since last week?” | See goals and saved excerpts updated on this device in the last seven days. |
| “Follow up with Alex” | Review matches across People, Calendar, Notes and Mail, then prepare a reminder. Check identities before acting. |
| “Explain my portfolio” or “Review my cycling performance” | Change a hypothetical movement in the largest holding or compare the last 30, 60 or 90 days with the preceding period. Scenarios leave recorded values unchanged. |
| “Show overdue replies” | Up to six starred threads whose latest visible message is incoming, in the inbox and at least 48 hours old. |

**Settings → Hive** includes Goals in Today, Ride alternatives, Waiting for a reply and Sunday training review. Each is optional. Checks use permitted InFlite data while the app is open and visible. Today can show an alert or prefill a question when tapped. Opening a suggestion never submits a message. There is no closed-browser scheduler. A missing source can prevent a check.

Each browser keeps up to 12 goals and 40 approved excerpts, subject to a storage limit, encrypted separately for the signed-in account. Entries expire a year after editing and are pruned on access. Only the latest 12 progress entries are kept per goal. Removing a goal removes its linked excerpts. Clearing site data removes local storage. These records do not sync. Local app queries use the signed-in InFlite services. Local inference uses the browser. **Review in Web** copies only the current question to an unsent draft for review.

The time trial estimate assumes steady power on a flat course in still air. Use Race Centre for course-specific pacing. Fitness projects at most six days ahead. Provisional days need manual checking. Data coverage counts available inputs, including daily Calendar, Weather and Fitness checks, ride history and training load. It does not predict the likelihood of hitting a target.

## Conversation recovery

If the previous exchange leaves too little space, Hive keeps your new question intact and tells you it left out the earlier turn. A reply that reaches the generation limit is labelled **Partial** and excluded from follow-ups. Incomplete writing edits are discarded. If a previously loaded model fails, Hive tries one fresh worker on the same device. Stop cancels the current attempt.

Hive waits for local generation before applying page updates. If the browser reloads the page, Hive can restore your local draft, the last pending request and text in the local editor for up to 30 minutes in the same tab, account and conversation. If you already started a second message, the pending one appears above it with **Retry locally**. Hive waits for you to resend it. The latest completed on-device reply can also be restored when it used only local messages. Copy anything you want to keep longer.

The tab stores one encrypted checkpoint. Its non-extractable encryption key stays in this browser. Web drafts, attachments, app results and retrieved context stay out of the checkpoint. Starting another conversation, changing accounts, disabling local tools or signing out clears it. Recovery depends on browser storage being available.

To use a specific standalone tool, open **Hive tools → Hive Local** or start a composer request with `/local`. For example, try `/local Find dates: The ride is now Friday at 09:00.` Explicit local commands never fall back to the provider.

The browser chooses the relevant tools for each request. Each downloadable capability is a complete resource, shared by every task that uses it. No model files are included in the initial app load.

| Capability | On-device implementation | Optional data |
| --- | --- | ---: |
| Arithmetic, date and time extraction, app shortcuts | Built-in rules | None |
| Tone | VADER English sentiment lexicon | 118,665 bytes |
| Spelling and basic grammar | British English dictionary, nspell and rules | 605,018 bytes |
| Search and highlights | all-MiniLM-L6-v2 Q4_0 | 19,699,648 bytes |
| Short conversations, drafts, titles, proofreading, tone rewrites, bullet points, shortening and summaries | LiquidAI LFM2.5 1.2B Instruct Q4_K_M | 730,895,168 bytes |

The last two tools share a WebAssembly runtime. The browser fetches the appropriate build on demand, roughly 11–18 MB plus loader code. Model weights come directly from Hugging Face. InFlite serves the runtime, lexicon and dictionary. No inference server is needed. Each model runs on a single CPU thread in a dedicated worker. Only the download worker can contact the model host, and its only input is a capability ID.

Automatic summaries pull out original sentences when Writing is absent. Choose **Summarise** for a rewritten version. Search uses just the supplied passage, up to 24 sentences. All local tools have a 1,200 character input limit and some inputs can exceed the token limit sooner. The writing model has no access to app controls. Opening a suggested app requires a separate tap.

## Try Hive Local 5

Select **Local** and ask “What can you do?” to browse editable examples. Live app reads need your signed-in InFlite account and the relevant permissions. A model can rank a short list or draft text. Only a reviewed action can write to an app.

| Try this | What happens |
| --- | --- |
| “Remember that I prefer morning rides” | Choose 1, 7, 30 or 90 days and tap **Save memory**. Ask “Show my memories” to remove a preference or clear them all. |
| “Using my preferences, suggest a training routine” | Writing uses at most four recent preferences, up to 90 characters each. Check the result against your current plan. |
| “Find the best ride window tomorrow and add it to Calendar” | Hive checks the planned ride, weather windows and Calendar. A saved time preference can reorder available slots. Pick a time, review the event and confirm. Hive checks the slot again before saving. |
| “Create a note about race kit then remind me to pack tonight” | Review up to four drafts separately. Saving one never approves the others. An unsent reminder can be removed from the queue until syncing starts. |
| “Find items related to travel in Notes and Mail” | The installed Search and highlights pack can match recent titles by meaning. Keyword matches are available without the pack. Open a result to check the source. |
| “Review my commitments” | Select a starred thread. Hive checks the latest incoming message for possible promises, questions and requests. You can also paste text after “Review commitments”. Unclear dates and owners need your review. |
| “Review a document” or “Compare two PDFs” | Pick text PDFs, TXT, Markdown or CSV files from this device. Check invoice details, action items and exact line differences against the originals. Scanned images need a text layer. |
| “Review my 60 day cycling performance” | Compare 30, 60 or 90 days with the preceding period. Power and efficiency need recorded measurements. An actual race time is compared only with a prediction saved before the race. |
| “Explain my portfolio” | Review changes, movers and the largest holding as a share of the portfolio including cash. Stale or missing prices suppress the single-holding weight. |
| “Show automations” | Manage suggested checks, including ride alternatives. Each setting is optional. No watch sends messages or changes your schedule. |

Approved preferences stay in this browser under an account-specific name, encrypted with AES-GCM using the browser key. They persist across visits until removed or expired. Expired rows are filtered and cleared on access. You can keep up to 24 preferences. Forgetting a preference leaves the original conversation text visible for this session.

Voice entry requires a browser with installed on-device British English recognition. It fills the composer for review. Read aloud needs a local English voice. Hive does not select a remote speech service. Your keyboard's own voice feature has separate privacy settings.

File review reads up to 30,000 characters per file. The usual limits are 15 MiB and 20 pages. Smaller devices or a low battery reduce that to 5 MiB and six pages, shorten the model idle timer and reduce the number of titles ranked. A low battery also pauses optional similarity ranking. Files stay in the browser and a partial review is labelled.

## Actions in Local chat

In the signed-in InFlite app, choose **Local** and ask “What can you do?” or “What can you do in Fitness?” Search the list by app or action. Selecting an example puts editable text in the composer. If Writing is installed, it can use your help question to rank groups of suggestions. Core actions work without that download.

| Try this | What happens |
| --- | --- |
| “Remind me to buy milk tomorrow” → “Yes set reminder” → “6pm” | Check the title and local date and time. Tap **Add reminder** or **Review reminder** to edit it first. |
| “Reschedule my reminder buy milk to Friday at 5” | Reply “pm”, then tap the specific reminder to move it. |
| “Complete my reminder buy milk” | Select the matching open reminder to mark it done. |
| “Schedule team lunch tomorrow at noon for 45 minutes” | Review the start time and duration, then tap **Add event**. The default duration is 30 minutes. Recurring events need separate setup in Calendar. |
| “Create a shopping list with bread, milk and pears” → “Add apples” | Check the items and save a checklist in Notes. |
| “Add contact Alex Smith” | Supply a phone number or email address and tap **Add contact**. |
| “Find invoices in Mail and Files” | Check matches in both apps. Open a result to review it. |
| “Show my weather and calendar tomorrow” | See a separate summary for each source. |
| “Draft an email saying I can meet at noon” | Check the text, choose the recipient and send in Mail. |

Hive shows the proposed change first. Reply “never mind” to dismiss a pending draft. A **Queued** message means the app has accepted the change on this device. Check the destination app for sync status. If you lose connectivity while Hive is open, you can still queue a reminder. Notification delivery also depends on your reminder and device settings.

App searches share your search terms with the named apps and may need a connection. Confirmed changes sync through your account. Local chat stays out of Web. Access to each app and its actions depends on your permissions. Some operations, including sending messages and managing holdings, still need you to finish in the app.

## InFlite data

**Settings → Hive → Hive Local → Check InFlite data** is on by default. Turn it off to prevent Local chat from starting online lookups. When a direct question matches, the composer shows the app and any location before you send. These examples work without downloading a model.

| Ask in Local | What Hive reads |
| --- | --- |
| “Brief me on today” | Upcoming Calendar events, the Weather forecast and the Fitness plan, with a warning if a suggested workout time overlaps a timed event. |
| “What’s the weather like tomorrow?” | The forecast for the place selected in InFlite Weather, including local adjustments. If it’s unavailable, Hive checks the first synced place online. You can specify a town, a UK postcode or your current location. |
| “What’s my workout today?” | The current Fitness summary, including a suggested time when available. Tomorrow uses a separate, date-specific Fitness read. |
| “What’s on my calendar tomorrow?” | Event titles and times from Calendar and subscriptions for one day on this device. An incomplete schedule is labelled. |
| “Can I fit my training in tomorrow?” | The planned duration, daylight, rain and wind at the Fitness location, and Calendar coverage. Compare departures opens the ride planner for review. |
| “Do I have any emails that need attention?” | The latest 30 active inbox previews. Questions, requests, possible deadlines, stars and unread status help rank the results. |
| “Which emails need a reply?” | Questions and requests in recent previews. The reason, sender and excerpt appear together. Use **Show more** to continue through the results, six at a time. |
| “Show my starred emails” | Up to six starred inbox conversations where the latest message was incoming. |
| “Any emails from Alex?” or “Find emails about club rides” | Searches sender names and addresses, or subjects and preview text. Mail receives the search terms. |
| “Check my unread chats” or “Show my recent files” | Unread direct chat counts by sender or the names and modification dates of up to eight recent Drive files. To check a document’s contents, ask to review a document and choose the file. |
| “What needs my attention today?” | Available Mail, Calendar, reminder and notification summaries from the sources you allow. |
| “Show my notes” or “Show my contacts” | Recent note titles or contact names. Choose **Read here** for the saved details. |
| “Show my reminders” | Open reminders due within two days and undated reminders. |
| “My notifications” | Unread counts per app on this device. |
| “How’s my portfolio doing?” | The Markets summary in GBP. The answer flags holdings without prices. |

Try “What have you found?” to see the checked results again. “Read the first one” opens a selected message, note or contact in chat. “What did Alex say?” asks for a message by sender. When two results match, choose a number. Hive rechecks the latest incoming message before reading it. It leaves read status unchanged. A message is limited to 6,000 characters of plain text. HTML-only messages are marked partial. Choose **Draft locally** for a short, complete message and review the proposed reply before sending in Mail.

Inbox priority is an estimate from subjects and short previews. It can miss an important request. Hive skips snoozed threads and conversations whose latest visible message was sent or archived. A general Local chat response cannot run an app action. Changes still require approval. The current chat keeps checked records in memory and clears them when app permissions change.

Choose **Today’s brief** or **Tomorrow’s brief** from Suggestions in Local chat, or ask “What does my day look like?” Then try “And tomorrow?” Tap any row to see the date in that app. Tap **Refresh brief** to check the same question again. If Fitness has no workout details for a date, Hive says so. If Calendar is incomplete, Hive marks it as partial. The day brief leaves your schedule unchanged.

Ask “Will it rain?” straight after a forecast to keep that day and place, or “What about tomorrow?” after a Calendar, Fitness or Weather answer. If Weather needs a location, a town name on its own stays on this device until you tap **Check Weather**. An explicit request such as “Weather in York” goes directly to Weather.

Hive checks your signed-in administrator account online on each read. When Hive uses Weather’s forecast on this device, it sends only the account check. A **Saved** label and time identify older forecasts. Hive skips forecasts over an hour old.

For an online data lookup, the request carries the app name and only the needed lookup details, such as a one-day range or a place. Weather uses Open-Meteo for forecasts and place searches, and postcodes.io for UK postcodes. Browser location requires a direct request and permission. Coordinates are rounded to two decimal places. The browser formats verified facts. If Writing is installed, the local model prioritises available choices on this device. A local draft includes only the selected plain-text message. No prompt, chat history or attachments are included in the lookup. Hive retries a dropped connection or temporary gateway failure once within the same time limit. After that, **Retry locally** checks again in the same chat turn. Web stays separate.

## Today and watches

Tap **Brief me** in Today for a single check. In **Settings → Hive**, turn on **Automatic day brief** for regular checks while Today is visible. Configure each source and each watch separately. While you use InFlite, the seven watches can suggest an alternative ride window for today or tomorrow and flag a worsening forecast before a ride, schedule clashes, starred mail, high and rising training load, daily portfolio moves of 3% or more, and reminders due within 24 hours. Short-term training load is an estimate from recorded workouts.

Only local inference is used for ranking and drafting. Checks still need a connection to confirm the account and read app data. If you close InFlite or put it in the background, the checks pause.

## Downloads and storage

**Settings → Hive → Hive Local** opens Downloads. **Download Writing in the background** is off by default. Turn it on to fetch the 731 MB model over mobile data or Wi-Fi while using any InFlite app. Leaving the sheet keeps the transfer running. The browser can suspend transfers when InFlite is in the background. Turning the switch off stops the transfer and keeps completed chunks. An interrupted download can resume when back online or when the Hive administrator next opens InFlite. Removing Writing also switches off its automatic download.

**Use Writing automatically** is on by default. Once installed, Writing recognises short, self-contained requests such as “Make this friendlier: Please send the report.” and “Draft a thank-you note for Jo.” Follow-ups like “Turn that into bullet points” can use the last completed answer in the open conversation. Look for **Local** on the send button. Review the proposed text before using it. Turn automatic use off to keep the installed tool for explicit local requests.

You can also tap Get and confirm a manual download. Pausing or closing a manual download keeps complete chunks. Resuming requests the missing range and restarts from the beginning if the host returns the full file. Hive verifies each file against a pinned SHA-256 before installation and again when loading it. The previous writing cache remains usable.

Tools can be removed independently. Optional cleanup removes installed tools unused for 30 days when Hive Local next opens. The browser can also evict cached files. Browser preferences and public data files are shared within the browser profile. Closing the standalone tool clears its text and stops its inference worker. The original conversation draft stays in the composer.

## Search and highlights evaluation

On Linux Chromium and Playwright WebKit, MiniLM and GTE-small Q8_0 both ranked the intended sentence first in three English examples about bicycle training, bad weather and budget approval. MiniLM needed 19.7 MB compared with GTE-small’s 36.7 MB. These are smoke tests. They do not establish general search accuracy.

## December 2026 writing model comparison


Each model ran cases 1–20 on Linux Chromium 156.0.8078.79 and Playwright WebKit 26.5. Each finalist also ran cases 21–50 on Chromium. That gives 300 raw responses across 50 distinct English inputs. The extra cases were added in rounds to probe errors with dates, commitments, cancellations and longer passages. This is a small manual evaluation. Neither browser run represents performance on a physical iPhone.

| Q4_K_M model | Weights | Chromium writing | WebKit writing | Chromium all | WebKit all |
| --- | ---: | ---: | ---: | ---: | ---: |
| LFM2.5 1.2B Instruct | 731 MB | 12/12 | 12/12 | 17/20 | 17/20 |
| Gemma 3 1B IT | 806 MB | 12/12 | 9/12 | 20/20 | 17/20 |
| Qwen3.5 0.8B | 533 MB | 7/12 | 8/12 | 14/20 | 15/20 |
| Qwen3 0.6B | 397 MB | 8/12 | 8/12 | 13/20 | 12/20 |
| LFM2.5 350M | 229 MB | 3/12 | 3/12 | 9/20 | 9/20 |
| Gemma 3 270M IT | 253 MB | 4/12 | 5/12 | 8/20 | 9/20 |

| Finalists in Chromium, cases 1–50 | Title | Summary | Proofread | Deadline | App | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| LFM2.5 1.2B Instruct | 8/8 | 14/17 | 14/15 | 6/6 | 1/4 | 43/50 |
| Gemma 3 1B IT | 8/8 | 11/17 | 14/15 | 6/6 | 4/4 | 43/50 |

The three scored writing tasks scored 36/40 for LFM and 33/40 for Gemma. LFM missed an incomplete test, a Monday follow-up, weekend availability and an apostrophe in longer inputs. Gemma assigned a forecast time to sending a route, changed a recipient’s name and reversed availability. LFM chose Calendar every time. Use human review for suggestions and leave routing to existing Hive logic.

## Replay with local weights

The manifest in `models.json` pins the repository revision, filename and SHA-256 of every tested file. Check the corresponding model licence before use. The selected model’s [LFM Open License v1.0](../../../today/public/assets/hive-local/4.0.0/lfm-license.txt) sets a US$10 million annual revenue threshold for commercial use. Verify eligibility before commercial release.

With project dependencies and Playwright browsers installed, pass a local GGUF file and the number of cases. The default is 20. The evaluation script never downloads weights.

```sh
node tools/hive-local-eval.mjs /path/to/LFM2.5-1.2B-Instruct-Q4_K_M.gguf chromium 50
node tools/hive-local-eval.mjs /path/to/LFM2.5-1.2B-Instruct-Q4_K_M.gguf webkit 20
node tools/hive-local-eval.mjs /path/to/LFM2.5-1.2B-Instruct-Q4_K_M.gguf chromium insights hive
```

The script verifies the file, serves it over loopback, loads wllama 4.0.0 with a 768-token context and takes the browser offline before running any input. Temperature is zero and thinking is disabled. It prints JSON lines with raw answers and timings. The benchmark uses fixed caps of 20, 56, 48, 20 and 12 tokens for title, summary, proofreading, deadline and app respectively. The interactive editor reserves extra room for longer corrections and rejects unfinished output.

Give one point per usable answer. Require a specific title of at most six words, a single-sentence summary that retains central facts and commitments, or corrected spelling, capitalisation and punctuation with unchanged meaning. Deadlines and app names must match the requested value, ignoring simple surrounding punctuation. Check the unfiltered answers. Do not count editor safeguards as model successes.

## Limits

The browser needs access to InFlite to open Hive and load the worker. Once loaded, the current tool can run offline. Starting a different tool or reloading an idle worker may require connectivity. Draft generation was outside the scored comparison. Check generated text before using it. Verify memory pressure, interruptions and battery use on physical phones before a wider rollout.
