//! The reader's fuzzer: seeded, deterministic mutation of the corpus (cargo-fuzz needs a nightly toolchain, which isn't
//! here). Input number i of seed s is always the same bytes, so tools/fuzz.mjs runs the JS reader (and the Wasm build)
//! on exactly the inputs this runs natively, and any one input can be made again on its own.
//!
//!   fuzz run [--seed S] [--count N] [--secs T]   read N inputs (or for T seconds) natively; count panics, errors, hangs
//!   fuzz gen [--seed S] [--count N] [--from I]   write inputs to stdout, each as a 4-byte little-endian length + bytes
//!   fuzz one <index> [--seed S]                  write input <index> to stdout
//!
//! (--corpus DIR, default corpus/; --out DIR, default fuzz/crashes/, where inputs that panic or hang are saved.)
//! Built with the `fuzz` profile: release, with panics unwinding (so each is caught and counted) and overflow checks on.

use std::fs;
use std::io::Write;
use std::panic::{self, AssertUnwindSafe};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};

use mail_read::{Input, read};

const MAX_LEN: usize = 1 << 20;
const HANG: Duration = Duration::from_secs(1);
const STUCK: Duration = Duration::from_secs(60);
const NOW: f64 = 1_797_724_800_000.0; // 2026-12-20, as tools/compare.mjs

const TOKENS: &[&[u8]] = &[
    b"\r\n", b"\n", b"\r\n\r\n", b"\n\n", b"--", b"--b", b"--b--", b"--BND", b"=", b"=\r\n", b"= \r\n", b"=?", b"?=",
    b"=?utf-8?q?", b"=?utf-8?b?", b"=?iso-8859-1?Q?", b"=?utf-16?b?", b"=?x-unknown?q?", b"?q?", b"?b?", b";", b":", b"\"",
    b"\\", b"<", b">", b"(", b")", b",", b"@", b" ", b"\t", b"\r\n ", b"\r\n\t", b"*0*=", b"*1=", b"''",
    b"Content-Type: ", b"Content-Type: multipart/mixed; boundary=b\r\n", b"Content-Type: multipart/alternative; boundary=\"BND\"\r\n",
    b"Content-Type: message/rfc822\r\n", b"Content-Type: text/html; charset=utf-16\r\n", b"Content-Type: text/plain; charset=utf-7\r\n",
    b"Content-Type: text/plain; format=flowed; delsp=yes\r\n", b"Content-Type: text/calendar; method=REQUEST\r\n",
    b"Content-Type: message/delivery-status\r\n", b"Content-Transfer-Encoding: base64\r\n",
    b"Content-Transfer-Encoding: quoted-printable\r\n", b"Content-Disposition: attachment; filename*=utf-8''%E2%98%83.txt\r\n",
    b"Content-ID: <x@y>\r\n", b"Date: ", b"Date: Mon, 1 Jan 2024 00:00:00 +0000\r\n", b"Date: 99999999999\r\n",
    b"From: ", b"From: \"A\" <a@b>\r\n", b"To: ", b"Subject: ", b"Message-ID: <", b"References: <a@b> <c@d>\r\n",
    b"List-Unsubscribe: <https://x>, <mailto:u@x>\r\n", b"Precedence: bulk\r\n", b"Authentication-Results: x\r\n",
    b"<html>", b"</html>", b"<br>", b"<p>", b"<blockquote>", b"<style>", b"<!--", b"-->", b"&amp;", b"&#x1F600;", b"&#0;",
    b"&#xD800;", b"&", b"\xef\xbb\xbf", b"\xff\xfe", b"\xd8\x00", b"\xc3", b"\xe2\x98", b"\x00", b"\x80", b"\xff", b"+APw-", b"+",
    b"BEGIN:VCALENDAR\r\n", b"> ", b"On Mon, Bob wrote:\r\n",
];
const INTERESTING: &[u8] = b"\x00\x01\x7f\x80\xff\r\n\t -=;:\"<>?@\\";

struct Rng(u64);

impl Rng {
    fn new(seed: u64, index: u64) -> Self {
        let mut r = Rng(seed ^ index.wrapping_mul(0x9E37_79B9_7F4A_7C15));
        r.next();
        r
    }
    fn next(&mut self) -> u64 {
        // splitmix64
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }
    fn below(&mut self, n: usize) -> usize {
        if n == 0 { 0 } else { (self.next() % n as u64) as usize }
    }
    fn pick<'a, T>(&mut self, xs: &'a [T]) -> Option<&'a T> {
        xs.get(self.below(xs.len()))
    }
}

fn corpus(dir: &Path, out: &mut Vec<(String, Vec<u8>)>) {
    let Ok(rd) = fs::read_dir(dir) else { return };
    let mut entries: Vec<PathBuf> = rd.filter_map(|e| e.ok().map(|e| e.path())).collect();
    entries.sort();
    for p in entries {
        if p.is_dir() {
            corpus(&p, out);
        } else if p.extension().is_some_and(|x| x == "eml")
            && let Ok(bytes) = fs::read(&p)
        {
            out.push((p.display().to_string(), bytes));
        }
    }
}

fn range(rng: &mut Rng, len: usize, max: usize) -> (usize, usize) {
    let start = rng.below(len + 1);
    let n = rng.below(max.min(len - start) + 1);
    (start, start + n)
}

fn mutate(rng: &mut Rng, data: &mut Vec<u8>, seeds: &[(String, Vec<u8>)]) {
    match rng.below(12) {
        0 => {
            if !data.is_empty() {
                let i = rng.below(data.len());
                if let Some(b) = data.get_mut(i) {
                    *b ^= 1 << rng.below(8);
                }
            }
        }
        1 => {
            if !data.is_empty() {
                let i = rng.below(data.len());
                let v = rng.pick(INTERESTING).copied().unwrap_or(0);
                if let Some(b) = data.get_mut(i) {
                    *b = v;
                }
            }
        }
        2 => {
            let (a, b) = range(rng, data.len(), 64.max(data.len() / 4));
            data.drain(a..b);
        }
        3 => {
            let (a, b) = range(rng, data.len(), 256);
            let piece = data.get(a..b).map(<[u8]>::to_vec).unwrap_or_default();
            let at = rng.below(data.len() + 1);
            data.splice(at..at, piece);
        }
        4 => {
            let t = rng.pick(TOKENS).copied().unwrap_or(b"");
            let at = rng.below(data.len() + 1);
            data.splice(at..at, t.iter().copied());
        }
        5 => {
            // a token at the start of a line
            let t = rng.pick(TOKENS).copied().unwrap_or(b"");
            let lines: Vec<usize> = data.iter().enumerate().filter(|(_, b)| **b == b'\n').map(|(i, _)| i + 1).collect();
            let at = rng.pick(&lines).copied().unwrap_or(0);
            data.splice(at..at, t.iter().copied());
        }
        6 => {
            if let Some((_, other)) = rng.pick(seeds) {
                let cut = rng.below(data.len() + 1);
                let from = rng.below(other.len() + 1);
                data.truncate(cut);
                data.extend_from_slice(other.get(from..).unwrap_or_default());
            }
        }
        7 => {
            let cut = rng.below(data.len() + 1);
            data.truncate(cut);
        }
        8 => {
            let n = 1 + rng.below(32);
            let at = rng.below(data.len() + 1);
            let bytes: Vec<u8> = (0..n).map(|_| rng.next() as u8).collect();
            data.splice(at..at, bytes);
        }
        9 => {
            *data = if rng.below(2) == 0 {
                data.iter().copied().filter(|b| *b != b'\r').collect()
            } else {
                data.iter().flat_map(|b| if *b == b'\n' { vec![b'\r', b'\n'] } else { vec![*b] }).collect()
            };
        }
        10 => {
            // a line, many times over (anything quadratic shows as a hang)
            let lines: Vec<usize> = data.iter().enumerate().filter(|(_, b)| **b == b'\n').map(|(i, _)| i + 1).collect();
            let a = rng.pick(&lines).copied().unwrap_or(0);
            let end = data.get(a..).and_then(|r| r.iter().position(|b| *b == b'\n')).map_or(data.len(), |p| a + p + 1);
            let line = data.get(a..end).map(<[u8]>::to_vec).unwrap_or_default();
            let times = 1 + rng.below(2000);
            let more: Vec<u8> = line.iter().copied().cycle().take((line.len() * times).min(MAX_LEN)).collect();
            data.splice(end..end, more);
        }
        _ => {
            // a run of one byte
            let v = rng.pick(INTERESTING).copied().unwrap_or(b'a');
            let shift = 6 + rng.below(12);
            let n = 1 + rng.below(1 << shift);
            let at = rng.below(data.len() + 1);
            data.splice(at..at, std::iter::repeat_n(v, n));
        }
    }
}

// Inputs made to a shape the mutations rarely reach: deep nesting, many parts, very long headers and lines
fn shaped(rng: &mut Rng) -> Vec<u8> {
    let mut m = b"From: a@b\r\nTo: c@d\r\nSubject: s\r\n".to_vec();
    let n = 1 + rng.below(3000);
    match rng.below(7) {
        0 => {
            for i in 0..n {
                m.extend_from_slice(format!("Content-Type: multipart/mixed; boundary=\"b{i}\"\r\n\r\n--b{i}\r\n").as_bytes());
            }
            m.extend_from_slice(b"Content-Type: text/plain\r\n\r\ndeep\r\n");
        }
        1 => {
            for _ in 0..n {
                m.extend_from_slice(b"Content-Type: message/rfc822\r\n\r\nSubject: inner\r\n");
            }
            m.extend_from_slice(b"\r\ndeep\r\n");
        }
        2 => {
            m.extend_from_slice(b"Content-Type: multipart/mixed; boundary=b\r\n\r\n");
            for i in 0..n {
                m.extend_from_slice(format!("--b\r\nContent-Type: application/x-{i}; name=\"f{i}\"\r\n\r\nx\r\n").as_bytes());
            }
            m.extend_from_slice(b"--b--\r\n");
        }
        3 => {
            m.extend_from_slice(b"X-Long: ");
            for _ in 0..n * 20 {
                m.extend_from_slice(b"word \r\n ");
            }
            m.extend_from_slice(b"\r\n\r\nbody\r\n");
        }
        4 => {
            m.extend_from_slice(b"Subject: ");
            for _ in 0..n {
                m.extend_from_slice(b"=?utf-8?b?4piD?= ");
            }
            m.extend_from_slice(b"\r\nTo: ");
            for i in 0..n {
                m.extend_from_slice(format!("\"n{i}\" <u{i}@x>, ").as_bytes());
            }
            m.extend_from_slice(b"\r\n\r\nbody\r\n");
        }
        5 => {
            m.extend_from_slice(b"Content-Type: text/html\r\n\r\n");
            let tag: &[&[u8]] = &[b"<blockquote>", b"<div>", b"<!--", b"<style>", b"&#x", b"<br>", b"<p>", b"<a href=\""];
            for _ in 0..n * 10 {
                m.extend_from_slice(rng.pick(tag).copied().unwrap_or(b""));
            }
        }
        _ => {
            m.extend_from_slice(b"Content-Type: text/plain; format=flowed\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n");
            for _ in 0..n * 100 {
                m.extend_from_slice(if rng.below(2) == 0 { b"> =\r\n" } else { b"=3D " });
            }
        }
    }
    m
}

fn input(seed: u64, index: u64, seeds: &[(String, Vec<u8>)]) -> Vec<u8> {
    let mut rng = Rng::new(seed, index);
    let kind = rng.below(100);
    let mut data = if kind < 3 {
        shaped(&mut rng)
    } else if kind < 5 {
        let n = rng.below(4096);
        (0..n).map(|_| rng.next() as u8).collect()
    } else {
        rng.pick(seeds).map(|(_, b)| b.clone()).unwrap_or_default()
    };
    if kind >= 3 {
        for _ in 0..1 + rng.below(8) {
            mutate(&mut rng, &mut data, seeds);
            data.truncate(MAX_LEN);
        }
    }
    data.truncate(MAX_LEN);
    data
}

struct Opts {
    seed: u64,
    count: u64,
    from: u64,
    secs: Option<u64>,
    corpus: PathBuf,
    out: PathBuf,
    rest: Vec<String>,
}

fn opts(args: &[String]) -> Opts {
    let root = Path::new(env!("CARGO_MANIFEST_DIR"));
    let mut o = Opts { seed: 1, count: 200_000, from: 0, secs: None, corpus: root.join("corpus"), out: root.join("fuzz/crashes"), rest: vec![] };
    let mut it = args.iter();
    while let Some(a) = it.next() {
        let mut val = || it.next().cloned().unwrap_or_default();
        match a.as_str() {
            "--seed" => o.seed = val().parse().unwrap_or(1),
            "--count" => o.count = val().parse().unwrap_or(0),
            "--from" => o.from = val().parse().unwrap_or(0),
            "--secs" => o.secs = val().parse().ok(),
            "--corpus" => o.corpus = PathBuf::from(val()),
            "--out" => o.out = PathBuf::from(val()),
            _ => o.rest.push(a.clone()),
        }
    }
    o
}

fn save(o: &Opts, what: &str, index: u64, data: &[u8]) -> String {
    let _ = fs::create_dir_all(&o.out);
    let p = o.out.join(format!("rust-{what}-seed{}-{index}.eml", o.seed));
    let _ = fs::write(&p, data);
    p.display().to_string()
}

fn run(o: &Opts, seeds: Arc<Vec<(String, Vec<u8>)>>) {
    panic::set_hook(Box::new(|_| {})); // (counted and shown below, not printed as they happen)
    let started = Instant::now();
    // a watchdog for an input that never finishes: saves it (made again from its number) and stops the run
    let current = Arc::new(AtomicU64::new(u64::MAX));
    let since = Arc::new(AtomicU64::new(0));
    {
        let (current, since, seeds) = (current.clone(), since.clone(), seeds.clone());
        let (seed, out) = (o.seed, o.out.clone());
        std::thread::spawn(move || {
            loop {
                std::thread::sleep(Duration::from_secs(1));
                let i = current.load(Ordering::SeqCst);
                let t = since.load(Ordering::SeqCst);
                if i != u64::MAX && (started.elapsed().as_millis() as u64).saturating_sub(t) > STUCK.as_millis() as u64 {
                    let _ = fs::create_dir_all(&out);
                    let p = out.join(format!("rust-stuck-seed{seed}-{i}.eml"));
                    let _ = fs::write(&p, input(seed, i, &seeds));
                    eprintln!("input {i} has run for over {}s: saved {}", STUCK.as_secs(), p.display());
                    std::process::exit(3);
                }
            }
        });
    }
    let (mut n, mut ok, mut errors, mut panics, mut hangs, mut bytes) = (0u64, 0u64, 0u64, 0u64, 0u64, 0u64);
    let mut slowest = (Duration::ZERO, 0u64);
    let mut kinds: std::collections::BTreeMap<String, u64> = Default::default();
    let mut saved = vec![];
    for i in o.from..o.from + o.count {
        if o.secs.is_some_and(|s| started.elapsed().as_secs() >= s) {
            break;
        }
        let data = input(o.seed, i, &seeds);
        bytes += data.len() as u64;
        since.store(started.elapsed().as_millis() as u64, Ordering::SeqCst);
        current.store(i, Ordering::SeqCst);
        let t = Instant::now();
        let res = panic::catch_unwind(AssertUnwindSafe(|| {
            read(&Input { raw: &data, envelope_from: "envelope@sender.example", id: "MSGID", domain: "inflite.ai", now: NOW })
        }));
        let took = t.elapsed();
        current.store(u64::MAX, Ordering::SeqCst);
        n += 1;
        if took > slowest.0 {
            slowest = (took, i);
        }
        match res {
            Ok(Ok(r)) => {
                ok += 1;
                let _ = r.to_json();
            }
            Ok(Err(e)) => {
                errors += 1;
                *kinds.entry(e.to_string()).or_default() += 1;
            }
            Err(p) => {
                panics += 1;
                let msg = p.downcast_ref::<&str>().map(|s| s.to_string()).or_else(|| p.downcast_ref::<String>().cloned()).unwrap_or_default();
                saved.push(format!("panic: {msg}: {}", save(o, "panic", i, &data)));
            }
        }
        if took > HANG {
            hangs += 1;
            saved.push(format!("hang ({} ms): {}", took.as_millis(), save(o, "hang", i, &data)));
        }
        if n % 20_000 == 0 {
            eprintln!("{n} inputs, {}s", started.elapsed().as_secs());
        }
    }
    let secs = started.elapsed().as_secs_f64();
    println!("seed {} inputs {}..{}: {n} read in {secs:.1}s ({:.0}/s, {:.1} MB)", o.seed, o.from, o.from + n, n as f64 / secs, bytes as f64 / 1e6);
    println!("ok {ok}, errors {errors}, panics {panics}, hangs (>{}s) {hangs}", HANG.as_secs());
    println!("slowest: input {} in {} ms", slowest.1, slowest.0.as_millis());
    for (k, v) in &kinds {
        println!("  error {v}× {k}");
    }
    for s in &saved {
        println!("  {s}");
    }
    if panics > 0 || hangs > 0 {
        std::process::exit(1);
    }
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let Some((cmd, rest)) = args.split_first() else {
        eprintln!("usage: fuzz run|gen|one … (see fuzz/main.rs)");
        std::process::exit(2);
    };
    let o = opts(rest);
    let mut seeds = vec![];
    corpus(&o.corpus, &mut seeds);
    if seeds.is_empty() {
        eprintln!("no .eml files under {}", o.corpus.display());
        std::process::exit(2);
    }
    let seeds = Arc::new(seeds);
    let mut out = std::io::BufWriter::new(std::io::stdout().lock());
    match cmd.as_str() {
        "run" => run(&o, seeds),
        "gen" => {
            for i in o.from..o.from + o.count {
                let data = input(o.seed, i, &seeds);
                let len = u32::try_from(data.len()).unwrap_or(u32::MAX).to_le_bytes();
                if out.write_all(&len).and_then(|_| out.write_all(&data)).is_err() {
                    break; // (the reader went away)
                }
            }
        }
        "one" => {
            let i = o.rest.first().and_then(|s| s.parse().ok()).unwrap_or(0);
            let _ = out.write_all(&input(o.seed, i, &seeds));
        }
        _ => {
            eprintln!("usage: fuzz run|gen|one … (see fuzz/main.rs)");
            std::process::exit(2);
        }
    }
    let _ = out.flush();
}
