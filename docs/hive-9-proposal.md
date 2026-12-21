# Proposal: Hive 9, an iPhone-first on-device assistant

Status: superseded by the [Hive roadmap](hive-roadmap.md), which sets the releases from 9.0 to 10.0. The constraints and principles below still hold. Hive 8.1 shipped the first part (see below). Hive runs on the device only, and most of the time that device is an iPhone running Safari. Every choice here starts from what Safari on an iPhone can do. Desktop browsers get the same features, often faster.

## What Safari on an iPhone gives us, and what it doesn't

| | iPhone Safari | Consequence for Hive |
| --- | --- | --- |
| WebGPU | Yes, from Safari 26 (iOS 26) | The main speed-up. llama.cpp's WebGPU backend runs the whole model on the GPU. |
| Threads (`SharedArrayBuffer`) | Only when the page is cross-origin isolated, which Safari allows only with COEP `require-corp`. It has no `credentialless`. | Every cross-origin image, tile and frame would need a CORP header. Threads matter less once the GPU does the work, so they wait. |
| Memory | No `navigator.deviceMemory`. iOS ends a tab that uses too much memory, with no event the page can catch. | Keep the model and its buffers well under about 1.5 GB. Detect a crash after the fact (the 8.1 crash guard) and step down. |
| Battery and heat | No `getBattery`, no thermal API | Measure speed instead: when tokens per second fall across turns, the phone is hot. |
| Background work | No Periodic Background Sync and no Background Fetch. Workers stop when the tab is hidden or the screen locks. | All generation happens while Hive is open. Web Push works only for a Home Screen web app, and can't run the model. |
| Storage | Safari can evict a site's data under pressure, and after 7 days without a visit in Safari. Home Screen web apps aren't subject to the 7-day rule. | Ask for persistent storage, and steer people to Add to Home Screen before a 731 MB download. |
| Input | Camera and photo library through `<input type=file>`. Safari's speech recognition may use Apple's servers. No Web Share Target. | Vision is practical. Speech needs a clear label or a local pack. Hive can't receive shares from other apps. |

## Shipped in Hive 8.1

- **Writing on the GPU.** When the browser offers WebGPU and the adapter can hold the model's tensors (a 128 MB storage-buffer limit or more), Writing loads with every layer on the GPU. If the GPU load fails, the engine reports it and reloads on the processor in the same request.
- **Crash guard.** A marker is written to `localStorage` before a GPU load and cleared after the first answer, or on `pagehide` or when the page is hidden. If iOS killed the tab, the marker is still there next time, so Hive uses the processor for three days. Hive Local → Downloads → **Use the graphics processor** switches it off, or back on, which clears the pause.
- **Streaming.** Chat, drafts, replies and rewrites stream their words into the conversation, marked "Writing… not checked yet". The reviewed answer replaces them, or the error does. Unchecked text never stays on screen once the run ends.
- **Keeping downloads.** Hive calls `navigator.storage.persist()` before a download. Downloads tells iPhone and iPad users who aren't using a Home Screen web app that Safari may remove the files, and how to add InFlite to the Home Screen.

## Principles

1. **Nothing leaves the device for inference.** Hive's database keeps only ciphertext it can't read.
2. **The model proposes, you approve.** Generated text and plans become typed proposals. Only a control you choose writes to an app.
3. **Facts are checked, prose is generated.** App results stay as checked evidence cards beside the generated text.
4. **Fit the phone in your hand.** Pick the model and context from measured speed and past crashes, not from a model name or a user agent, and say which one was used.
5. **Work while open, resume when reopened.** iOS can end the page at any moment, so every long job saves its place and picks up where it stopped.

## 1. Engine tiers sized for iPhones

| Tier | Model | Size | Runs on | When |
| --- | --- | --- | --- | --- |
| **Compact** | LFM2.5 350M, Q4 | about 230 MB | Processor | iOS before 26, or after a GPU crash |
| **Standard** (today) | LFM2.5 1.2B, Q4_K_M | 731 MB | GPU, processor as fallback | Most iPhones on iOS 26 |
| **Plus** | A 1.6–2B instruct model at Q4 | about 1.1 GB | GPU only | Offered after Standard runs above a measured speed without a crash |

- **Measured choice.** After the first load, time a short fixed prompt. Offer Plus only on phones fast enough to write it comfortably; drop to Compact after two crashes.
- **Longer context.** LFM2's hybrid layers keep a small attention cache, so 2k–4k tokens fit on the GPU without much memory. Whole Mail threads and notes then fit, instead of 1,200 characters.
- **Prompt caching.** Keep the system prompt's evaluated state between turns, so a follow-up starts writing at once.
- **Heat.** Track tokens per second over a session. When speed falls by a third, shorten answers and say so.
- Rank every tier on the existing local eval (`tools/hive-local-eval.mjs`, `hive/quality/local/models.json`) before shipping it.

## 2. Designed for a phone

- **One-handed composer.** Keep the composer above the keyboard with `visualViewport`, at 16 px so Safari doesn't zoom. Answers stream from the top of the turn and stay pinned only while you're at the bottom.
- **Stop, keep, resume.** Stop leaves the words written so far, marked unchecked, with **Check this** to review them. If iOS ends the page, the next visit offers to finish the turn.
- **Home Screen install.** A one-time card, shown before the first download, explains why installing helps: kept files, notifications and more screen.
- **Photos.** "Take photo" and "Choose photo" in the composer. A receipt, a whiteboard or a screenshot becomes text with a small vision pack (LFM2-VL or SmolVLM class) and then a draft: an expense note, an event or a reply.
- **Voice.** A microphone in the composer. Safari's recognition is labelled "Uses Apple speech recognition". A local speech pack (Whisper tiny or Moonshine) is the private option.
- **Share out.** Send a draft or a brief with the Web Share sheet.

## 3. Typed on-device tools

- A **tool registry** built from what the shell's workspace providers already expose: Calendar, reminders, Notes, People, Mail drafts, Fitness, Markets, Weather and Files.
- **Grammar-constrained decoding** (llama.cpp GBNF or a JSON schema), so the model can only emit `{tool, arguments}` with typed fields.
- **Multi-step plans.** "Plan Saturday around the long ride and dinner at 7" runs read-only lookups straight away, then shows each draft as a review card. **Approve all** stays a separate control.
- **Same boundary.** The app re-validates arguments, account and permission checks run again before queueing, and undo comes from the existing queues.

## 4. More generative

- **Drafting in your voice.** A few of your own sent messages, chosen on the device by meaning search, act as style examples for emails, notes and ride reports.
- **Written briefs.** The morning and evening briefs become a few sentences over checked cards, with one weather row and one calendar row (fixing today's duplication).
- **Training and trip plans** from Fitness load, the forecast and free Calendar slots, added as reviewed events.
- **Rewrite tools** on any selection in Mail, Notes or Chats: expand, condense, change tone, translate, make a checklist.

## 5. Memory that persists, privately

- **Encrypted local history** in IndexedDB with the account-scoped AES-GCM key Hive already uses, so History lists Local conversations again.
- **Optional end-to-end sync** as ciphertext through the existing D1 tables, with the key wrapped per device. iPhone and Mac then share history with no cloud model.
- **Personal index.** A MiniLM index over Notes, starred Mail, Calendar, Fitness and conversations, built a slice at a time while Hive is open and saved after each slice, so an ended tab loses nothing.
- **Memory review.** Hive proposes what to remember and you approve, edit or reject each one.

## 6. Woven into InFlite

- **Ask Hive in each app**, through one shell handoff per app: Mail (summarise, list commitments, draft a reply in Mail's composer), Notes, Calendar, Fitness, Markets and Weather. Each hands over a reference, never a body.
- **One model for every app.** `fw.hive.generate({task, input, schema})` lets apps use the shared, already-loaded model. Two apps must never load their own copies on an iPhone.
- **Shell search** gains an "Ask Hive" row that answers from the personal index with source links.
- **Notifications on the Home Screen app.** A server-scheduled Web Push says "Your morning brief is ready to prepare". Tapping it opens Hive, which writes the brief on the device. The push carries no personal content.

## Releases

| Release | Scope | Main files |
| --- | --- | --- |
| **8.1** (shipped) | GPU with crash guard, streaming, persistent storage and Home Screen advice | `hive/local/engine.js`, `roof/local-device.js`, `roof/local-tool.js`, `assets/app.js` |
| **9.0** | Measured tiers (Compact, Plus), 2k–4k context, prompt caching, Stop-and-keep, resume after an ended page, encrypted local history, brief de-duplication | `hive/local/engine.js`, `roof/local-model.js`, `roof/local-storage.js`, `roof/day-insights.js` |
| **9.1** | Typed tools with constrained decoding, multi-step plans | `roof/local-actions.js`, `roof/local-planner.js` |
| **9.2** | Photos (vision pack), voice, Share out | `hive/local/*`, `tools/hive-local-assets.mjs` |
| **9.3** | Ask Hive handoffs, `fw.hive.generate`, voice-matched drafting, written briefs | `today/public/roof/handoffs.js`, each app's roof module |
| **9.4** | Personal index, memory review, end-to-end history sync, Home Screen notifications | new `roof/local-index.js`, `today/src/hive-store.js` (ciphertext only) |

## Risks

- **Real devices.** Playwright's WebKit isn't iPhone Safari: it has no iOS memory limits and a different GPU. Check every engine change on at least an older and a current iPhone before release.
- **Memory.** Plus and the vision pack must never be loaded together. The engine unloads one before loading the other.
- **Downloads on mobile data.** Show sizes, keep large packs opt-in and pinned by SHA-256, and let people remove them.
- **Hallucinated facts.** Checked cards stay the source of truth. Generated text never states a number that isn't in a card; the eval suite gains cases for that.
- **Cross-origin isolation.** If threads are ever needed, `require-corp` means every map tile, forecast image and the Mail frame must send CORP headers first.
