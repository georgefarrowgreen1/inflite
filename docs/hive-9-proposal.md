# Proposal: Hive 9, a stronger on-device assistant

Status: proposal, not built. Hive 8 runs on the device only. Hive 9 keeps that rule and makes the on-device side faster, more generative and part of every InFlite app.

## Where Hive Local is today

- **Runtime.** One llama.cpp build (wllama 4.0.0, WebAssembly) in a dedicated worker, on a single CPU thread with no GPU. Writing uses a 768-token context and temperature 0. Inputs are capped at 1,200 characters.
- **Models.** LFM2.5 1.2B Q4_K_M (731 MB) for writing, all-MiniLM-L6-v2 for meaning search, plus rule-based packs for dates, arithmetic, tone and spelling.
- **Structure.** A rule parser picks the action. The model can only draft text or pick an option letter. Every write goes through a reviewed card and the app's own queue. This is the part to keep.
- **Gaps.** Answers are short and slow. Local conversations are lost when the tab closes: History only lists conversations saved by earlier releases. Hive can't see a photo or a scanned PDF. Other apps can't hand work to Hive since Mail's **Ask Hive** was removed. The evening brief repeats sources, with weather twice and calendar twice.

## Principles

1. **Nothing leaves the device for inference.** Hive's database keeps only ciphertext it can't read.
2. **The model proposes, you approve.** Generated text and plans become typed proposals. Only a control you choose writes to an app.
3. **Facts are checked, prose is generated.** App results stay as checked evidence cards beside the generated text. The model never edits the evidence.
4. **Capability depends on the device.** Hive picks the largest model the device runs well and says which one it used.

## 1. A faster, larger engine

| Change | Effect |
| --- | --- |
| Add `Cross-Origin-Embedder-Policy: credentialless` to the shell, next to its existing COOP `same-origin` header, then run wllama with 2–4 threads | Roughly 2–3× faster generation on phones and laptops. Model weights already come through the download worker, so no third-party embeds break. |
| Use WebGPU where `navigator.gpu` is available (a WebGPU llama.cpp build, or WebLLM/MLC for the larger tier) | 5–15× faster prefill on desktops and recent iPhones, which makes long contexts practical |
| Device tiers: **Compact** (LFM2.5 350M), **Standard** (LFM2.5 1.2B, today), **Large** (a 3–4B instruct model at Q4, about 2–2.5 GB, WebGPU only) | Phones keep working; desktops get much better writing and reasoning |
| Context from 768 to 4k–8k tokens on Standard and Large | Whole Mail threads, notes and week plans fit, instead of 1,200 characters |
| Token streaming into the conversation, with Stop | Answers appear as they're written |

`hive/quality/local/models.json` already pins Gemma 3 1B, Qwen3.5 0.8B and others with SHA-256 hashes. Extend the existing local eval (`tools/hive-local-eval.mjs`) to rank the tiers on the same cases before shipping any of them.

## 2. Typed on-device tools

Replace "the parser decides, the model ranks" with a constrained tool call, while the parser remains a fast path:

- A **tool registry** generated from what the shell's workspace providers already expose: Calendar events, reminders, Notes, People, Mail drafts, Fitness sessions, Markets lookups, Weather, Files.
- **Grammar-constrained decoding** (llama.cpp GBNF or a JSON schema) means the model can only emit a valid call: `{tool, arguments}` with typed fields. An invalid call is impossible rather than filtered out afterwards.
- **Multi-step plans.** "Plan my Saturday around the long ride and dinner at 7" becomes a plan of lookups, then drafts. Lookups run straight away (they're read-only). Each draft becomes a review card, and **Approve all** remains a separate, explicit control.
- **Same safety boundary.** Arguments are re-validated by the app, the account and permission checks run again before queueing, and undo comes from the existing queues.

## 3. More generative

- **Long-form drafting in your voice.** Draft emails, notes, ride reports and race recaps. A few of your own sent messages, chosen locally by meaning search, act as style examples. They never leave the device.
- **Generative briefs.** Morning and evening briefs become a short written narrative over checked cards: "Light rain from 10, so tomorrow's 3 h endurance ride fits best 13:00–16:00. Nothing on the calendar." Facts stay as tappable source cards underneath.
- **Training and trip plans.** Generate a week of sessions from Fitness load, the forecast and free Calendar slots, then add them as reviewed events.
- **Rewrite tools.** Expand, condense, change tone, translate and turn into a checklist, on any selection in Mail, Notes or Chats.
- **Vision.** A small vision-language model (LFM2-VL or SmolVLM class, ~0.5–1.6B) reads receipts, scanned PDFs, whiteboards and screenshots, turns them into text and drafts the follow-up: an expense note, an event or a reply.
- **Speech.** On-device speech-to-text (Whisper tiny/base or Moonshine) for browsers without local recognition, and a small local TTS voice (Kokoro class) for Read aloud. Both are optional packs.

## 4. Memory that persists, privately

- **Encrypted local history.** Save Local conversations in IndexedDB with the AES-GCM, account-scoped key Hive already uses for goals and memory. History then lists them again.
- **Optional end-to-end sync.** Sync conversations as ciphertext through existing D1 tables, with the key wrapped per device; the Worker stores blobs it can't read. This brings back cross-device history without a cloud model.
- **Personal index.** A MiniLM index over Notes titles and bodies, starred Mail, Calendar, Fitness history and your conversations, built on the device and refreshed while InFlite is open. It powers "what did I decide about…" questions and grounded answers with citations to the source item.
- **Memory review.** Hive proposes facts it would like to remember ("You prefer morning rides") and you approve, edit or reject each. Nothing is extracted silently.

## 5. Woven into InFlite

- **Ask Hive, everywhere, locally.** One shell handoff (`fw.workspace.handoffs`) per app:
  - **Mail:** summarise the thread, list commitments, draft a reply in Mail's own composer.
  - **Notes:** continue, tidy or outline.
  - **Calendar:** prepare me for this event.
  - **Fitness:** explain this ride.
  - **Markets:** why did my portfolio move.
  - **Weather:** what does this mean for my plans.

  Each hands over a reference, never a body, and Hive reads it through the existing checked lookups.
- **Selection actions.** Select text in any app to get a small Hive menu (Rewrite, Summarise, Remember, Make a task) running on the loaded model.
- **Today.** Hive writes Today's summary card and the evening brief. Fix the current duplication: one weather row, one calendar row, and "today" items dropped after the evening switch.
- **Search.** Shell search gains a "Ask Hive" row that answers from the personal index with source links.
- **Shared Activity and notifications.** Watches and routines post their findings as Activity items with a review action, never an automatic write.
- **Developer surface.** A small `fw.hive.generate({task, input, schema})` API so apps can call the shared on-device model, getting the same tiers, queue and battery rules everywhere instead of each app loading its own.

## 6. Proactive, within limits

- Routines and watches keep running while InFlite is visible. Add the Periodic Background Sync API where supported, so the service worker can refresh the local index and prepare tomorrow's brief overnight on a charger. It only prepares drafts and never writes.
- A battery- and thermal-aware scheduler: no background generation on low battery or a metered connection, and smaller tiers when the device is warm.

## Releases

| Release | Scope | Main files |
| --- | --- | --- |
| **9.0** | COEP and multithreading, streaming, 4k context, encrypted local history, evening-brief de-duplication | `today/src/roof.js`, `hive/local/engine.js`, `roof/local-model.js`, `roof/local-storage.js`, `roof/day-insights.js` |
| **9.1** | Typed tools with constrained decoding, multi-step plans with review cards | `roof/local-actions.js`, `roof/local-planner.js`, `roof/local-tool.js` |
| **9.2** | WebGPU Large tier, voice-matched drafting, generative briefs | `hive/local/*`, `tools/hive-local-assets.mjs`, `hive/quality/local/*` |
| **9.3** | Ask Hive handoffs in Mail, Notes, Calendar, Fitness, Markets and Weather; selection actions; `fw.hive.generate` | `today/public/roof/handoffs.js` and each app's roof module |
| **9.4** | Personal index, memory review, optional E2E history sync | new `roof/local-index.js`, `today/src/hive-store.js` (ciphertext only) |
| **9.5** | Vision and speech packs | `hive/local/engine.js`, new packs |

## Risks

- **Downloads.** Large is about 2 GB. Keep it opt-in, show its size, use the existing pinned hashes, and let the user remove packs.
- **iOS memory limits.** Safari can kill tabs above ~1.5–2 GB. Large is desktop-first; check iPhone with real devices, not WebKit in Playwright.
- **Hallucinated facts.** Checked cards stay the source of truth. Generated text never states a number that isn't in a card, and the eval suite gains cases for that.
- **COEP.** `credentialless` can block cross-origin resources that don't send CORP headers. Audit the shell's map tiles, Open-Meteo and the Mail frame before switching it on.
