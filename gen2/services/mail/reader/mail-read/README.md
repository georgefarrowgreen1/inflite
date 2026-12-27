# mail-read

InFlite Mail's reading of incoming mail (`../read.js`, which uses postal-mime) in Rust, with the
[mail-parser](https://crates.io/crates/mail-parser) crate, compiled to WebAssembly. `../read-rs.js` wraps it with
the same signature and the same Read. `../../src/read.ts` reads by `MAIL_READER`, through `../reader.js`: `"rust"`, this
alone, unless that says otherwise; `"js"`, read.js alone; and `"shadow"`, both: see Shadow reading, below. `"rust"`
writes a line only when this fails: it couldn't be loaded, trapped, or refused a message, which read.js then reads. A
message over `BOUNDS.bytes` that this refuses isn't given to read.js, which has much the same limits: it's kept as it
came. Messages that big have no line in shadow, as there's nothing to compare.

It came from the first generation's Mail (`email/rs/mail-read`), which has a copy of its own until it's switched off.
`src/`, `vendor/`, `fuzz/`, `corpus/`, `pkg/` and `Cargo.*` are byte for byte the same, but for the invented people the
samples are to. `test/same.test.ts` holds them to it, so that what's in `pkg/` is what they make: that's why the files
in `src/` still call the readers beside this folder `email/src/read.js` and `email/src/read-rs.js`.

- `src/read.rs`: the Read, from mail-parser's parse, the way postal-mime 4 + read.js make it; and the message's shape
  (the counts reader.js bounds postal-mime by). Before mail-parser reads a message, `prepare` makes its bytes read as
  postal-mime 4 reads them: the header section ends at the first line that is neither a field nor a fold, header lines
  that aren't UTF-8 are windows-1252, and the first of a part's Content-Type, -Transfer-Encoding or -Disposition counts
- `src/charset.rs`: postal-mime 4's text decoding (decode-strings.js: labels, code pages, `<meta charset>`, UTF-8 or
  windows-1252), with encoding_rs
- `src/text.rs`: snippet, HTML ↔ text, format=flowed, the header block of a forwarded message (postal-mime's text-format.js)
- `src/js.rs`: JS string behaviour (UTF-16 lengths and slices, `\s`, trim) and a JSON writer that keeps lone surrogates
- `src/entities.rs`: HTML entities (generated: `node tools/gen-entities.mjs`)
- `src/wasm.rs`: the export, `read_message(raw, envelopeFrom, id, domain, now)` → `[json, ...attachment bytes]`
- `pkg/`: the wasm-bindgen output that read-rs.js imports. **Checked in**: the Worker imports it, and wrangler doesn't run cargo.
- `vendor/mail-parser/`: mail-parser 1.0.6 with two options added, `[patch.crates-io]` (below)

No `unsafe` (`forbid`); clippy denies `unwrap`, `expect`, indexing and `panic` outside tests.

## Commands (from this folder)

Rust 1.97 builds it; mail-parser 1.x declares 1.98, hence `--ignore-rust-version`. Needs the `wasm32-unknown-unknown`
target and `wasm-bindgen-cli` 0.2.130.

```sh
./build.sh                                   # → pkg/ (run after any change to src/, and check pkg/ in)
cargo test --lib --ignore-rust-version       # unit tests and proptest no-panic properties
cargo clippy --all-targets --ignore-rust-version

# differential test over corpus/ (390 messages): both readers, field by field, against corpus/disagreements.json
node --test ../../test/readers.test.ts
TZ=UTC node tools/diff-report.mjs            # where they differ, by class
TZ=UTC node tools/diff-report.mjs --class text
TZ=UTC node tools/diff-report.mjs --write    # record; new pairs land under "unexplained" until given a cause by hand

# fuzzing: the same seeded inputs for both (no nightly here, so no cargo-fuzz)
cargo build --profile fuzz --bin fuzz --ignore-rust-version
./target/fuzz/fuzz run --seed 1 --count 200000          # Rust, native: panics, errors, hangs over 1 s
./target/fuzz/fuzz run --seed 2 --secs 600 --count 100000000
TZ=UTC node tools/fuzz.mjs --seed 1 --secs 600          # JS reader and the Wasm build, on the same inputs
TZ=UTC node tools/fuzz.mjs --seed 1 --count 40000 --hang 50 --prefix pm4 --log times.txt   # times per input
./target/fuzz/fuzz one 1238 --seed 1 > input.eml        # make one input again

# benchmark
TZ=UTC node bench.mjs                        # JS vs Rust per message: median, p90, p99; --json
FEATURES=swb OUT=pkg-swb ./build.sh && TZ=UTC node bench.mjs --swb   # + JSON vs serde-wasm-bindgen crossing
```

`fuzz/crashes/` keeps a few of the inputs the fuzzers found (the rest are made again by number with `fuzz one`):
- `js-hang-*` took postal-mime 2.7.6 0.5–4 s on an idle machine (blank lines inside nested message/rfc822 parts cost it
  ~0.1 ms each) where the Rust reader takes milliseconds. postal-mime 4.2.1 reads them in 66 ms (`13310`) and 23 ms
  (`12`): still the slowest small inputs known, as its cost is lines × (1 + how deep they're forwarded inline), each
  nested parser reading its part's bytes again (13310: 37 KB, 13 nested messages, 400,000 lines read), and some 7 µs a
  part (12: 3,189 parts). Both are past reader.js's bounds, so shadow reads them with Rust alone.
- `js-throw-seed1-905` (RangeError: Invalid time value, a forwarded message with a bad Date) and `js-throw-seed1-2256`
  (TypeError in postal-mime's formatHtmlAddress) made postal-mime 2.7.6 throw; 4.2.1 reads both, as the Rust reader does.
- `pm4-throw-seed1-28355`: postal-mime 4.2.1 throws EMAXHEADERSIZE: it counts a header line it then finds isn't a field
  (it ends the header block) and counts it again as the first line of the nested message's headers, 107 KB in all; the
  Rust reader counts it as 54 KB and reads the message. Not a bug as such (a limit, met early), but where the two count
  header size apart.

postal-mime 4.2.1 on `fuzz.mjs --seed 1 --count 40000` (TZ=UTC, 4 cores shared with other builds): 37,576 read, 2,424
throws, every one a limit (2,272 EMAXHEADERSIZE, 152 EMAXNESTINGDEPTH): no bug throws, nothing stuck. Over 50 ms: 38
(under load), by size: 1 MB inputs (its cost is linear, 40–68 ms a megabyte on an idle machine) and 13310. The Wasm
build on the same inputs: no traps, 2,375 limit errors, 3 over 50 ms under load (2, 49 and 1 ms alone: 5072 is a
megabyte in 33 lines). Native, `fuzz run --seed 1 --count 200000`: no panics, no hangs over 1 s.

`TZ=UTC` because workerd runs in UTC and V8 reads dates without a zone in local time.

## Corpus

`corpus/mail-parser/` and `corpus/postal-mime/` are the two libraries' own test messages (licences beside them; commits in
`corpus/SOURCES.txt`); `corpus/generated/` is made by `python3 -I tools/generate_corpus.py`. `corpus/disagreements.json`
records each way the readers differ, by cause, with which one is right per the RFCs.
`corpus/postal-mime-4.json` records what changed in read.js's Read with postal-mime 2.7.6 → 4.2.1 over the corpus: each
change by the release that made it (found by reading the corpus with every release between), what it is, and whether
it was kept (with why) or undone in read.js `asBefore` (the `neutralised` list).

## Shadow reading (../reader.js)

With `MAIL_READER` `"shadow"`, each message is read by the Rust reader first, which also gives its shape:
bytes and lines read (over every reading: a message forwarded inline is read again by a parser of its own in
postal-mime, so its lines count again for each level), parts, nesting depth, header fields, longest line. Within
`BOUNDS` read.js reads it too and its Read is kept unchanged, the two compared field by field; past them, or where
read.js throws, the Rust reader's Read is kept; where the Rust reader throws, traps or can't be loaded, read.js's alone,
as before. One log line a message: `{mailReader: "shadow", path: "js" | "rust-guard" | "rust-fallback" | "js-only",
differs: [field names], ms: {js, rust}, shape: {counts}, rustFailed?: "load" | "trap" | "error"}`, nothing of the
message itself. (In workerd, performance.now() moves only across I/O, so `ms` reads 0 there; the shape is the measure.)

`BOUNDS = { bytes: 768 KiB, lines: 100,000, parts: 1,000 }`, chosen from postal-mime 4.2.1's times, each the best of 3
on an idle machine, over the 300 slowest of the 40,000 fuzzed inputs, the saved inputs and ordinary big messages
(attachments of 2, 10 and 18 MB, a 2 MB HTML body), and the corpus:
- past them: every input known to take postal-mime over ~41 ms: the 1 MB inputs (42–68 ms), 13310 (66 ms; 400,000
  lines read); the other saved slow shapes, 12 (23 ms; 3,189 parts) and 31184 (30 ms; 124,000 bare line feeds); and
  the big messages (2 MB attachment 37 ms, 10 MB
  192 ms where Rust takes 41, 18 MB 348 ms where Rust takes 80)
- within them: the slowest is 41 ms (551 KB, 61,000 lines); and every corpus message (at most 150 KB, 1,509 lines, 49
  parts; the slowest 9 ms).

Of the 40,000 fuzzed inputs, 465 are past them. Where only one reader stops at a limit (header size, nesting), 187 are
postal-mime alone (shadow keeps the Rust reader's Read) and 32 the Rust reader alone (read.js's): the two still count
header size a little apart (fuzz/crashes, pm4-throw).

## mail-parser, vendored

`vendor/mail-parser/` is mail-parser 1.0.6 from crates.io (its `src/`, `LICENSES/` (Apache-2.0 OR MIT), README and
CHANGELOG; its Cargo.toml without the example, test and bench targets, whose files aren't copied), with two options
added to `MessageParser`, both off by default so that its behaviour is unchanged unless asked for. read.rs turns both
on, to read as postal-mime 4 (and Python, and Go) do:
- `strict_delimiters(true)`: only a delimiter line as RFC 2046 §5.1.1 writes it counts: `--boundary`, `--` for the
  close delimiter, then nothing but white space to the end of the line. Off, mail-parser also takes `--boundary--`
  followed by anything as a close delimiter, `--boundary` then white space then anything as a delimiter, and, where no
  delimiter at the start of a line opens or ends a multipart, looks for `--boundary` in the middle of a line (its
  fallback, which also took the start of `--ab` for boundary `a`). On, a line that delimits more than one open
  multipart is the outermost one's.
- `comment_in_name(false)`: `Name <a@b> (comment)` has the name `Name` (RFC 5322 §3.4: a comment isn't part of the
  name); on, mail-parser makes it `Name (comment)`.

The diff, to send upstream:

```diff
diff --git src/fields/address.rs src/fields/address.rs
index 20e0da4..446d66a 100644
--- src/fields/address.rs
+++ src/fields/address.rs
@@ -783,9 +783,12 @@ impl<'x> Parser<'x> {
 
     fn with_comment(&self, ctx: &mut FieldCtx<'_>, write: impl Fn(&Self, &mut String)) -> Str {
+        let comment = ctx.keeps_comment_in_name();
         ctx.push_with(|pool| {
             write(self, pool);
-            pool.push_str(" (");
-            self.write_list(pool, List::Comment);
-            pool.push(')');
+            if comment {
+                pool.push_str(" (");
+                self.write_list(pool, List::Comment);
+                pool.push(')');
+            }
         })
     }
diff --git src/fields/mod.rs src/fields/mod.rs
index b52f5b7..412fa3a 100644
--- src/fields/mod.rs
+++ src/fields/mod.rs
@@ -210,4 +210,5 @@ pub(crate) struct FieldCtx<'a> {
     data: &'a mut MessageData,
     kernel: Kernel,
+    comment_in_name: bool,
 }
 
@@ -221,5 +222,19 @@ impl<'a> FieldCtx<'a> {
 
     pub(crate) fn with_kernel(src: &'a [u8], data: &'a mut MessageData, kernel: Kernel) -> Self {
-        FieldCtx { src, data, kernel }
+        FieldCtx {
+            src,
+            data,
+            kernel,
+            comment_in_name: true,
+        }
+    }
+
+    pub(crate) fn comment_in_name(mut self, on: bool) -> Self {
+        self.comment_in_name = on;
+        self
+    }
+
+    pub(crate) fn keeps_comment_in_name(&self) -> bool {
+        self.comment_in_name
     }
 
diff --git src/parser/builder.rs src/parser/builder.rs
index 4888411..8cd7072 100644
--- src/parser/builder.rs
+++ src/parser/builder.rs
@@ -1064,18 +1064,23 @@ impl<'p, 'd> Builder<'p, 'd> {
             return None;
         }
-        self.open_frames()
-            .find_map(|(index, frame)| match frame.kind {
-                FrameKind::Multipart {
-                    boundary,
-                    closed: false,
-                    ..
-                } => Delimiter::at_line(
-                    src,
-                    line,
-                    index,
-                    boundary.resolve(src, &self.data.strings).as_bytes(),
-                ),
-                _ => None,
-            })
+        let strict = self.conf.strict_delimiters_on();
+        let mut found = self.open_frames().filter_map(|(index, frame)| match frame.kind {
+            FrameKind::Multipart {
+                boundary,
+                closed: false,
+                ..
+            } => Delimiter::at_line(
+                src,
+                line,
+                index,
+                boundary.resolve(src, &self.data.strings).as_bytes(),
+                strict,
+            ),
+            _ => None,
+        });
+        // (strict: a line that delimits more than one open multipart is the
+        // outermost one's, as for Python and Go: a boundary may not occur in
+        // the parts it delimits, RFC 2046 §5.1.1)
+        if strict { found.last() } else { found.next() }
     }
 
@@ -1105,4 +1110,7 @@ impl<'p, 'd> Builder<'p, 'd> {
         limit: usize,
     ) -> Option<Delimiter> {
+        if self.conf.strict_delimiters_on() {
+            return None;
+        }
         match self.frames.get(frame)?.kind {
             FrameKind::Multipart { boundary, .. } => Delimiter::mid_line(
diff --git src/parser/delimiter.rs src/parser/delimiter.rs
index a2874f6..2b1ca17 100644
--- src/parser/delimiter.rs
+++ src/parser/delimiter.rs
@@ -19,11 +19,26 @@ pub(crate) struct Delimiter {
 
 impl Delimiter {
-    pub(crate) fn at_line(raw: &[u8], line: usize, frame: usize, boundary: &[u8]) -> Option<Self> {
+    pub(crate) fn at_line(
+        raw: &[u8],
+        line: usize,
+        frame: usize,
+        boundary: &[u8],
+        strict: bool,
+    ) -> Option<Self> {
         let after_dashes = raw.get(line..)?.strip_prefix(b"--")?;
-        let is_close = match strip_boundary(after_dashes, boundary)? {
+        let rest = strip_boundary(after_dashes, boundary)?;
+        let is_close = match rest {
             [b'-', b'-', ..] => true,
             [] | [b'\n' | b'\r' | b' ' | b'\t', ..] => false,
             _ => return None,
         };
+        // (strict: only white space may follow, to the end of the line)
+        if strict {
+            let tail = if is_close { rest.get(2..)? } else { rest };
+            let end = memchr(b'\n', tail).unwrap_or(tail.len());
+            if !tail.get(..end)?.iter().all(|&c| matches!(c, b' ' | b'\t' | b'\r')) {
+                return None;
+            }
+        }
         Some(Delimiter {
             frame,
@@ -107,5 +122,5 @@ mod tests {
     fn delimiter_rule() {
         let raw = b"x\n--BND\r\n--BND--\n--BNDX\n--BND \t\n--BND";
-        let at = |line| Delimiter::at_line(raw, line, 0, b"BND");
+        let at = |line| Delimiter::at_line(raw, line, 0, b"BND", false);
         let open = at(2).expect("open delimiter");
         assert!(!open.is_close && open.next == 9);
@@ -150,5 +165,5 @@ mod tests {
     fn content_end_trims_one_line_break() {
         let raw = b"body\r\n\r\n--b";
-        let delimiter = Delimiter::at_line(raw, 8, 0, b"b").expect("valid");
+        let delimiter = Delimiter::at_line(raw, 8, 0, b"b", false).expect("valid");
         assert_eq!(delimiter.content_end(raw, 0), 6);
         assert_eq!(delimiter.content_end(raw, 8), 8);
diff --git src/parser/header_block.rs src/parser/header_block.rs
index 8fa1604..4a269f9 100644
--- src/parser/header_block.rs
+++ src/parser/header_block.rs
@@ -290,5 +290,6 @@ impl Builder<'_, '_> {
             HeaderForm::Ignore => Value::Empty,
             form => form.parse_field(
-                &mut FieldCtx::with_kernel(src, self.data, self.kernel),
+                &mut FieldCtx::with_kernel(src, self.data, self.kernel)
+                    .comment_in_name(self.conf.comment_in_name_on()),
                 value.clone(),
             ),
diff --git src/parser/mod.rs src/parser/mod.rs
index eea857a..a57d58f 100644
--- src/parser/mod.rs
+++ src/parser/mod.rs
@@ -134,4 +134,6 @@ pub struct MessageParser {
     header_limits: HeaderLimits,
     kernel: Kernel,
+    strict_delimiters: bool,
+    comment_in_name: bool,
 }
 
@@ -164,4 +166,6 @@ impl MessageParser {
             max_parts: DEFAULT_MAX_PARTS,
             max_encoded_nesting: DEFAULT_MAX_ENCODED_NESTING,
+            strict_delimiters: false,
+            comment_in_name: true,
             header_limits: HeaderLimits {
                 fields: DEFAULT_MAX_HEADERS,
@@ -248,4 +252,38 @@ impl MessageParser {
     }
 
+    /// Whether only a delimiter line as RFC 2046 §5.1.1 writes it counts:
+    /// `--boundary` at the start of a line, then `--` for the close
+    /// delimiter, then nothing but white space to the end of the line. Off
+    /// by default: a delimiter may then be followed by anything after white
+    /// space, a close delimiter by anything, and a multipart that no
+    /// delimiter at the start of a line opens or ends looks for its boundary
+    /// in the middle of a line too (flagged
+    /// [`PartFlags::FALLBACK_DELIMITER`](crate::PartFlags::FALLBACK_DELIMITER)).
+    /// On, also, a line that delimits more than one open multipart (an inner
+    /// one that reuses an outer boundary, or whose boundary is the outer one
+    /// and `--`) is the outermost one's, as Python and Go read it.
+    pub fn strict_delimiters(mut self, on: bool) -> Self {
+        self.strict_delimiters = on;
+        self
+    }
+
+    pub(crate) fn strict_delimiters_on(&self) -> bool {
+        self.strict_delimiters
+    }
+
+    /// Whether a mailbox that has a display name and a comment, as in
+    /// `Name <a@b> (comment)`, keeps the comment in its name: `Name
+    /// (comment)`. On by default. Off, the name is the display name alone,
+    /// as RFC 5322 §3.4 has it (a comment is not part of the name), and the
+    /// comment is used as the name only where there is no display name.
+    pub fn comment_in_name(mut self, on: bool) -> Self {
+        self.comment_in_name = on;
+        self
+    }
+
+    pub(crate) fn comment_in_name_on(&self) -> bool {
+        self.comment_in_name
+    }
+
     /// Maximum number of header fields kept for the whole message, across
     /// all its parts and nested messages. The fields past the limit are
```
