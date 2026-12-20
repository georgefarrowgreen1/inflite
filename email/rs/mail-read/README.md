# mail-read

InFlite Mail's reading of incoming mail (`email/src/read.js`, which uses postal-mime) in Rust, with the
[mail-parser](https://crates.io/crates/mail-parser) crate, compiled to WebAssembly. `email/src/read-rs.js` wraps it with
the same signature and the same Read; `store()` (`email/src/receive.js`) uses it only where `MAIL_READER = "rust"`.

- `src/read.rs`: the Read, from mail-parser's parse, the way postal-mime + read.js make it
- `src/text.rs`: snippet, HTML ↔ text, format=flowed, the header block of a forwarded message (postal-mime's text-format.js)
- `src/js.rs`: JS string behaviour (UTF-16 lengths and slices, `\s`, trim) and a JSON writer that keeps lone surrogates
- `src/entities.rs`: HTML entities (generated: `node tools/gen-entities.mjs`)
- `src/wasm.rs`: the export, `read_message(raw, envelopeFrom, id, domain, now)` → `[json, ...attachment bytes]`
- `pkg/`: the wasm-bindgen output that read-rs.js imports. **Checked in**: the Worker imports it, and wrangler doesn't run cargo.

No `unsafe` (`forbid`); clippy denies `unwrap`, `expect`, indexing and `panic` outside tests.

## Commands (from email/rs/mail-read)

Rust 1.97 builds it; mail-parser 1.x declares 1.98, hence `--ignore-rust-version`. Needs the `wasm32-unknown-unknown`
target and `wasm-bindgen-cli` 0.2.130.

```sh
./build.sh                                   # → pkg/ (run after any change to src/, and check pkg/ in)
cargo test --lib --ignore-rust-version       # unit tests and proptest no-panic properties
cargo clippy --all-targets --ignore-rust-version

# differential test over corpus/ (390 messages): both readers, field by field, against corpus/disagreements.json
cd ../../.. && node --test tests/mail-read-diff.test.cjs && cd -
TZ=UTC node tools/diff-report.mjs            # where they differ, by class
TZ=UTC node tools/diff-report.mjs --class text
TZ=UTC node tools/diff-report.mjs --write    # record; new pairs land under "unexplained" until given a cause by hand

# fuzzing: the same seeded inputs for both (no nightly here, so no cargo-fuzz)
cargo build --profile fuzz --bin fuzz --ignore-rust-version
./target/fuzz/fuzz run --seed 1 --count 200000          # Rust, native: panics, errors, hangs over 1 s
./target/fuzz/fuzz run --seed 2 --secs 600 --count 100000000
TZ=UTC node tools/fuzz.mjs --seed 1 --secs 600          # JS reader and the Wasm build, on the same inputs
./target/fuzz/fuzz one 1238 --seed 1 > input.eml        # make one input again

# benchmark
TZ=UTC node bench.mjs                        # JS vs Rust per message: median, p90, p99; --json
FEATURES=swb OUT=pkg-swb ./build.sh && TZ=UTC node bench.mjs --swb   # + JSON vs serde-wasm-bindgen crossing
```

`fuzz/crashes/` keeps a few of the inputs the fuzzers found (the rest are made again by number with `fuzz one`):
`js-hang-*` take postal-mime 0.5–4 s on an idle machine (blank lines inside nested message/rfc822 parts cost it ~0.1 ms each) where the
Rust reader takes milliseconds; `js-throw-seed1-905` (RangeError: Invalid time value, a forwarded message with a bad
Date) and `js-throw-seed1-2256` (TypeError in postal-mime's formatHtmlAddress) make postal-mime throw, so the message
goes to the couldn't-read path; the Rust reader reads both.

`TZ=UTC` because workerd runs in UTC and V8 reads dates without a zone in local time.

## Corpus

`corpus/mail-parser/` and `corpus/postal-mime/` are the two libraries' own test messages (licences beside them; commits in
`corpus/SOURCES.txt`); `corpus/generated/` is made by `python3 -I tools/generate_corpus.py`. `corpus/disagreements.json`
records each way the readers differ, by cause, with which one is right per the RFCs.
