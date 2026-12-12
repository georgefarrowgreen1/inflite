# Hive Local model comparison

We selected **LiquidAI LFM2.5 1.2B Instruct Q4_K_M** for short writing suggestions. The model is an optional 730,895,168-byte browser download. It is separate from the shell and normal Hive conversations. Inference uses one CPU thread in a dedicated worker. The model is never asked to choose an app, change data or call a tool.

## December 2026 comparison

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

The three exposed writing tasks scored 36/40 for LFM and 33/40 for Gemma. LFM missed an incomplete test, a Monday follow-up, weekend availability and an apostrophe in longer inputs. Gemma assigned a forecast time to sending a route, changed a recipient’s name and reversed availability. LFM chose Calendar every time. Use human review for suggestions and leave routing to existing Hive logic.

## Replay with local weights

The manifest in `models.json` pins the repository revision, filename and SHA-256 of every tested file. Check the corresponding model licence before use. The selected model’s [LFM Open License v1.0](../../../today/public/assets/hive-local/4.0.0/lfm-license.txt) sets a US$10 million annual revenue threshold for commercial use. Verify eligibility before commercial release.

With project dependencies and Playwright browsers installed, pass a local GGUF file and the number of cases. The default is 20. The evaluation script never downloads weights.

```sh
node tools/hive-local-eval.mjs /path/to/LFM2.5-1.2B-Instruct-Q4_K_M.gguf chromium 50
node tools/hive-local-eval.mjs /path/to/LFM2.5-1.2B-Instruct-Q4_K_M.gguf webkit 20
```

The script verifies the file, serves it over loopback, loads wllama 4.0.0 with a 768-token context and takes the browser offline before running any input. Temperature is zero and thinking is disabled. It prints JSON lines with raw answers and timings. The benchmark uses fixed caps of 20, 56, 48, 20 and 12 tokens for title, summary, proofreading, deadline and app respectively. The interactive editor reserves extra room for longer corrections and rejects unfinished output.

Give one point per usable answer. Require a specific title of at most six words, a single-sentence summary that retains central facts and commitments, or corrected spelling, capitalisation and punctuation with unchanged meaning. Deadlines and app names must match the requested value, ignoring simple surrounding punctuation. Check the unfiltered answers. Do not count editor safeguards as model successes.

## Limits

The browser needs access to InFlite to open Hive and load the worker. Once loaded, text generation works offline. Closing the sheet clears its text and stops the worker. Browser storage holds the public weights until removed or evicted. Local suggestions stay separate from cloud chat history. Verify startup time, memory pressure, interruptions and battery use on physical phones before a wider rollout.
