# What Ask runs on

Hive's own modules: its sums, its ear for what to remember, the vault and the history it keeps on the device, and the engine that runs a model there. The app never imports them. It loads them by address, when Ask is used ([`app/src/screens/ask/hive.ts`](../../app/src/screens/ask/hive.ts)), and does without if they can't be had.

| | |
| --- | --- |
| `roof` | The modules, at `/hive/roof/`. |
| `local` | The two workers, at `/hive/local/`: `download.js` fetches a model, `engine.js` runs it. Each has a policy of its own in [`services/web/src/headers.ts`](../../services/web/src/headers.ts): the first may fetch from where models are and can't compile, the second may compile and can't fetch from outside. |
| `build.mjs` | Makes `/assets/hive-local/4.0.0/` from the packages in `package.json`, which are needed only then: the library and its two builds, a hash, the spelling and tone packs with what reads them, and the licences. |
| `assets` | Licences that no package brings. |
| `test` | The first generation's own tests of these files. |

`tools/build.mjs` puts it all in the app. Nothing here reads outside `gen2`, which `tools/test/hive.test.ts` holds it to, with every address and what must be the same bytes. `tests/e2e/hive.test.ts` runs the workers in a browser.

## Changing it

- **The addresses stay.** They're written inside the workers, in the names of what's kept on people's devices, and in what `services/web` and `app/public/sw.js` allow and keep. Move one, and a model somebody has fetched has to be fetched again.
- `/assets/hive-local/4.0.0/` is kept by browsers for a year. A new version of the library goes at a new address (`runtime` in `roof/local-model.js`, and where the workers import from it), never over the old one.
- A pack is checked on the device against the size and hash in `roof/local-model.js`. If a package's new version changes those, the build stops.
- A module may ask only for others here, and for `/assets/hive-local/`. `tools/lint-walls.mjs` holds it to that.

## Where it came from

The first generation's Hive 10.1.1, at commit `7ec3e9c` of this repository, byte for byte. It has a copy of its own until it's switched off.

| Here | There |
| --- | --- |
| `roof`, `local` | `today/public/hive/roof`, `today/public/hive/local`. Eighteen of its thirty-nine modules and both workers: what Ask asks for by name, and what those ask for. The rest are its own screens, and stay |
| `assets/lfm-license.txt` | `today/public/assets/hive-local/4.0.0/lfm-license.txt` |
| `assets/llama.cpp-LICENSE.txt` | `tools/llama.cpp-LICENSE.txt` |
| `build.mjs` | `tools/hive-local-assets.mjs`, finding its packages from here. What it makes is the same, byte for byte |
| `test/{device,history,voice,sync-keys}.test.mjs` | `tests/hive-{local-device,history,voice,sync-keys}.test.mjs`, whole |
| `test/tools.test.mjs` | `tests/hive-local.test.mjs`: every case that uses only what's here |

The comments in `roof` name some tools (`hive-local-eval.mjs`, `hive-engine-probe.mjs`, `hive-vision-probe.mjs`) that are in the first generation's `tools`.
