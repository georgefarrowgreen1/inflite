# Hive roadmap: 9.0 to 10.0

Status: in progress. 9.0 to 9.3 have shipped (Hive 9.0.1, 9.2.1 and 9.3.1). Hive 9.0 is the first release on this roadmap. It replaces the release table in [hive-9-proposal.md](hive-9-proposal.md), whose principles and iPhone constraints still hold.

Hive runs on the device only, and most of the time that device is an iPhone in Safari. Each release below says what it adds, how we know it works, and what has to be true first. Hive 10.0 brings the line together: Hive remembers, acts across every app, sees and hears, and stays yours on every device you own, with no cloud model.

## Principles (unchanged)

1. **Nothing leaves the device for inference.** Anything Hive stores off the device is ciphertext it can't read.
2. **The model proposes, you approve.** Only a control you choose writes to an app.
3. **Facts are checked, prose is generated.** No generated number, time or name that isn't in checked evidence.
4. **Fit the phone in your hand.** Choose by measured speed and past crashes, never by user agent.
5. **Work while open, resume when reopened.** iOS can end the page at any moment.

## At a glance

| Release | Name | Headline |
| --- | --- | --- |
| **9.0** | Hive remembers | Conversations kept on the device, encrypted; Stop keeps checked words; longer conversations; answers that fit a hot phone |
| **9.1** | Fits your phone | Measured model tiers (Compact, Standard, Plus), prompt caching between turns, step-down after a crash |
| **9.2** | Hive acts | Typed tools with constrained decoding, multi-step plans as review cards, Approve all |
| **9.3** | Sees and hears | Photos to drafts with a vision pack, a local voice pack, Share out |
| **9.4** | In every app | Ask Hive in Mail, Notes, Calendar, Fitness, Markets and Weather; one shared model (`fw.hive.generate`); rewrite any selection; drafts in your voice |
| **9.5** | Knows your world | A personal index over Notes, starred Mail, Calendar, Fitness and conversations; memory you review; Ask Hive in shell search |
| **10.0** | Yours, everywhere | End-to-end encrypted sync, plans that act across apps, a proactive morning, Hive as InFlite's command layer |

## 9.0: Hive remembers

- **History on this device.** Local conversations are saved in IndexedDB, encrypted with AES-GCM under the browser's non-extractable device key and bound to the account (`roof/local-history.js`). History lists them under **On this device**; you can open one, carry on, and delete it or all of them. Answers that came from an app lookup keep the question and which app was checked, not the app's data, so an old answer never passes for a current one.
- **Stop keeps checked words.** Stopping a written answer runs the same review as a finished one on the words so far. If they pass, they stay, marked "Stopped early"; if not, they go, as before.
- **Longer conversations.** Writing gets a 2,048-token context on the processor and 4,096 on the graphics processor (LFM2's hybrid layers keep the attention cache small), up to 4,000 characters of input, and as many earlier exchanges as fit, newest first.
- **Answers that fit a hot phone.** Hive measures words per second on every streamed answer. When speed falls by a third from the session's best, answers get shorter and Hive says so.

Done when: History round-trips across reloads and refuses another account's rows; Stop keeps only reviewed text; chat carries several earlier exchanges within the context; the unit and browser suites cover each.

## 9.1: Fits your phone

- **Tiers.** Compact (LFM2.5 350M, about 230 MB, processor), Standard (today's 1.2B), Plus (a 1.6–2B model, about 1.1 GB, GPU only). Each is pinned by URL revision and SHA-256 and ranked on `tools/hive-local-eval.mjs` before it ships.
- **Measured choice.** A fixed prompt is timed after the first load. Plus is offered only above a measured speed with no crash in 14 days; two crashes step down to Compact.
- **Prompt caching.** The system prompt's state is saved after load (`saveSlotState`) and restored before each turn, so a follow-up starts writing at once.

First: real-device runs on an older and a current iPhone for every tier.

Shipped in Hive 9.2.1. Compact is LFM2.5 350M, Plus is LFM3 1.7B. Automatic keeps Standard and steps down one size, not straight to Compact, after two crashes; Plus is offered on a measured GPU speed, not chosen. Speed comes from every answer rather than a fixed timing prompt. Still to do: the real-iPhone runs.

## 9.2: Hive acts

- **Tool registry** from the shell's workspace providers: Calendar, Reminders, Notes, People, Mail drafts, Fitness, Markets, Weather, Files.
- **Constrained decoding** (GBNF or JSON schema): the model can emit only `{tool, arguments}` with typed fields.
- **Plans.** "Plan Saturday around the long ride and dinner at 7" runs the reads at once and shows each write as a review card. Approve all is a separate control; every write is rechecked and undoable through the existing queues.

Done when: no plan can write without a control, and the eval suite has plan cases with zero unsupported facts.

Shipped in Hive 9.2.1, narrower than planned, because measurement said so. Asked for whole plans or `{type, title}` per step, the Writing models invented times and titles; the rules read the same requests correctly. So the owner's request is split and read by Hive's action rules, and the model, under a one-field JSON schema, only says what kind a leftover step is. Still to do: a tool registry from the workspace providers (People, Mail drafts, Files), and plan cases in the eval suite.

## 9.3: Sees and hears

- **Photos.** Take or choose a photo; a small vision pack (LFM2-VL class) reads a receipt, a whiteboard or a screenshot into a draft: an expense note, an event or a reply. The vision pack and Plus never load together.
- **Voice.** A local speech pack (Moonshine or Whisper tiny) for private dictation; Safari's recogniser stays opt-in and labelled.
- **Share out** through the Web Share sheet.

Shipped in Hive 9.3.1. Photos is LFM2.5-VL 450M with its projector (332 MB), and it reads text rather than writing drafts itself: the text is shown to correct, and notes and events come from the corrected text through the usual rules and review cards. Measured first with `tools/hive-vision-probe.mjs`. Written dates came with it, because a poster's date was booked as today. Voice: dictation stays on Safari's on-device recogniser; a local speech pack (about 0.9 GB) waits until it fits beside Writing.

## 9.4: In every app

Ask Hive shipped in Hive 9.4.1, from Search, which every app's header has, rather than a button in each app: the header has room for Search and two of an app's own actions, and Search needs no change in the apps. Search suggests questions for the app you're in, and a typed question opens Hive with it in the composer, not sent. The rest shipped in Hive 9.4.2: Rewrite with Hive for text selected in any app, again from Search; one shared Writing engine (`fw.hive.generate`); and your voice, which Hive reads for style on the device and describes to the model rather than quoting, because the small model copied quoted examples.

- **Ask Hive** in Mail, Notes, Calendar, Fitness, Markets and Weather, through one shell handoff each. Apps hand over a reference, never a body.
- **One model.** `fw.hive.generate({task, input, schema})` lets every app use the already-loaded model; two copies never load on an iPhone.
- **Rewrite any selection**: expand, condense, tone, translate, checklist.
- **Your voice.** A few of your own sent messages, chosen by meaning search on the device, guide drafts.

## 9.5: Knows your world

- **Personal index.** A MiniLM index over Notes, starred Mail, Calendar, Fitness and History, built a slice at a time while Hive is open and saved after each slice.
- **Memory you review.** Hive proposes what to remember; you approve, edit or reject each item.
- **Ask Hive in shell search**, answering from the index with links to each source.

Shipped in Hive 9.5.1 ([release notes](hive.md)). The index covers Notes, People, Calendar and History; People came in place of starred Mail and Fitness, which read from other services and move to 10.0. Search shows the index's matches in **From your index**, and Ask Hive answers from them.

## 10.0: Yours, everywhere

The biggest release yet. Everything above becomes one assistant that follows you between devices and acts across InFlite.

- **End-to-end encrypted sync.** History, memory and the personal index sync between your iPhone, iPad and Mac as ciphertext through Hive's existing D1 tables. Each device wraps the account key with its own; a recovery key you keep restores it. The server never holds a key.
- **Plans that act across apps.** One request becomes a reviewed plan across Calendar, Fitness, Reminders, Notes and Mail drafts, approved once, with a journal that undoes the whole plan or any step.
- **A proactive morning.** On the Home Screen app, a content-free Web Push says the brief is ready to prepare; opening it writes the brief on the device, with one-tap actions from each watch.
- **The command layer.** Hive is in shell search, in every app's selection menu and in a voice-first mode: say what you want, see the plan, approve it.
- **The best engine each device can run.** Plus where measured, vision with text, 8k context on capable devices, and prompt caching throughout.
- **A quality bar.** The local eval has at least 500 cases across chat, insight, plans, vision and drafts, with zero unsupported facts allowed; every engine change runs on a matrix of real iPhones before release.

First: 9.1 to 9.5 shipped, a sync key design reviewed on its own, and the recovery flow tested before any data syncs.

Hive 10.0.1 ([release notes](hive.md)) shipped that first step: the [sync key design](hive-sync-keys.md), reviewed twice on its own, its keys, log and server routes, the recovery flow tested end to end through the routes, and **Check this device for sync** in settings, which runs the whole flow on the device. Data sync waits for that check to pass in Safari on a real iPhone.

Hive 10.1.1 ([release notes](hive.md)) syncs History and memories: the sync screens in settings, sealed and signed records with a digest in each device's signed head, and removal sealing everything again. The personal index is rebuilt on each device rather than synced. Safari on a real iPhone still needs **Check this device for sync** to pass before anyone relies on it.

## Risks

- **Real devices.** Playwright's WebKit isn't iPhone Safari. Engine, tier and context changes need real-device runs.
- **Memory.** Plus, vision and a long context must fit together under about 1.5 GB; the engine unloads one pack before loading another.
- **Local data loss.** Safari can evict site data. History is a convenience until 10.0's sync; Hive says so and suggests Add to Home Screen.
- **Sync keys.** A lost recovery key loses synced history. The design must make that plain before anyone turns sync on.
- **Hallucinated facts.** Checked cards stay the source of truth; every release adds eval cases.
