//! `JSON.parse` and `JSON.stringify` as V8 has them, for the values the JS Worker parses and writes again:
//! numbers as doubles (1e400 is Infinity, written back as null; -0 as 0; written as `Number#toString` writes them),
//! strings that may hold lone surrogates (`"\ud800"`, kept as WTF-8 and written back escaped), duplicate keys (the last
//! value, at the first key's place), and an object's integer keys first, in numeric order, then the rest in order.
//! Both directions are iterative: no input nests deep enough to overflow the Wasm stack.
use crate::text::{js_number, js_number_string, HEX};
use std::collections::HashMap;

/// A string as JS holds it (any UTF-16 code units), in WTF-8: UTF-8 that may also encode lone surrogates.
pub type Str = Vec<u8>;

#[derive(Debug)]
pub enum Value {
    /// (only as an object member a JS spread or assignment put there: JSON.stringify leaves the member out)
    Undefined,
    Null,
    Bool(bool),
    Num(f64),
    Str(Str),
    Arr(Vec<Value>),
    Obj(Obj),
}

#[derive(Clone, Debug, Default)]
pub struct Obj {
    keys: Vec<Str>,
    vals: Vec<Value>,
    index: HashMap<Str, usize>,
}

impl Obj {
    pub fn new() -> Obj {
        Obj::default()
    }
    pub fn get(&self, key: &str) -> Option<&Value> {
        self.index.get(key.as_bytes()).map(|&i| &self.vals[i])
    }
    /// `o[key] = value` (an existing key keeps its place)
    pub fn set(&mut self, key: Str, value: Value) {
        match self.index.get(&key) {
            Some(&i) => self.vals[i] = value,
            None => {
                self.index.insert(key.clone(), self.keys.len());
                self.keys.push(key);
                self.vals.push(value);
            }
        }
    }
    pub fn set_str(&mut self, key: &str, value: Value) {
        self.set(key.as_bytes().to_vec(), value)
    }
}

// Copies and drops are iterative too (the derived ones recurse once per level of nesting, and a deep enough value would
// overflow the Wasm stack, a trap no panic hook sees).
impl Clone for Value {
    fn clone(&self) -> Value {
        enum Task<'a> {
            Visit(&'a Value),
            Arr(usize),
            Obj(&'a Obj),
        }
        let mut tasks = vec![Task::Visit(self)];
        let mut done: Vec<Value> = Vec::new();
        while let Some(t) = tasks.pop() {
            match t {
                Task::Visit(v) => match v {
                    Value::Arr(a) => {
                        tasks.push(Task::Arr(a.len()));
                        tasks.extend(a.iter().rev().map(Task::Visit));
                    }
                    Value::Obj(o) => {
                        tasks.push(Task::Obj(o));
                        tasks.extend(o.vals.iter().rev().map(Task::Visit));
                    }
                    Value::Undefined => done.push(Value::Undefined),
                    Value::Null => done.push(Value::Null),
                    Value::Bool(b) => done.push(Value::Bool(*b)),
                    Value::Num(n) => done.push(Value::Num(*n)),
                    Value::Str(s) => done.push(Value::Str(s.clone())),
                },
                Task::Arr(n) => {
                    let items = done.split_off(done.len().saturating_sub(n));
                    done.push(Value::Arr(items));
                }
                Task::Obj(o) => {
                    let vals = done.split_off(done.len().saturating_sub(o.vals.len()));
                    done.push(Value::Obj(Obj { keys: o.keys.clone(), vals, index: o.index.clone() }));
                }
            }
        }
        done.pop().unwrap_or(Value::Undefined)
    }
}

impl Drop for Value {
    fn drop(&mut self) {
        let mut stack = match self {
            Value::Arr(a) if !a.is_empty() => std::mem::take(a),
            Value::Obj(o) if !o.vals.is_empty() => std::mem::take(&mut o.vals),
            _ => return,
        };
        while let Some(mut v) = stack.pop() {
            match &mut v {
                Value::Arr(a) => stack.append(a),
                Value::Obj(o) => stack.append(&mut o.vals),
                _ => {}
            }
        }
    }
}

impl Value {
    pub fn str(s: &str) -> Value {
        Value::Str(s.as_bytes().to_vec())
    }
    pub fn is_object(&self) -> bool {
        matches!(self, Value::Obj(_) | Value::Arr(_))
    }
    pub fn as_str(&self) -> Option<&Str> {
        match self {
            Value::Str(s) => Some(s),
            _ => None,
        }
    }
    pub fn as_num(&self) -> Option<f64> {
        match self {
            Value::Num(n) => Some(*n),
            _ => None,
        }
    }
    /// JS truthiness
    pub fn truthy(&self) -> bool {
        match self {
            Value::Undefined | Value::Null => false,
            Value::Bool(b) => *b,
            Value::Num(n) => *n != 0.0 && !n.is_nan(),
            Value::Str(s) => !s.is_empty(),
            _ => true,
        }
    }
    /// `v?.name` / `v.name` for a name that's neither an index nor "length": only objects have one.
    pub fn prop(&self, name: &str) -> Option<&Value> {
        match self {
            Value::Obj(o) => o.get(name),
            _ => None,
        }
    }
    /// `v?.[i]` for an integer i: an array's element, a string's code unit, an object's member named String(i).
    pub fn index(&self, i: i64) -> Value {
        match self {
            Value::Arr(a) => usize::try_from(i).ok().and_then(|i| a.get(i)).cloned().unwrap_or(Value::Undefined),
            Value::Str(s) => {
                let units = utf16_units(s);
                usize::try_from(i)
                    .ok()
                    .and_then(|i| units.get(i))
                    .map(|&u| Value::Str(units_to_wtf8(&[u])))
                    .unwrap_or(Value::Undefined)
            }
            Value::Obj(o) => o.get(&i.to_string()).cloned().unwrap_or(Value::Undefined),
            _ => Value::Undefined,
        }
    }
    /// `Number.isFinite(v)`
    pub fn finite(&self) -> Option<f64> {
        self.as_num().filter(|n| n.is_finite())
    }
    /// `ToNumber(v)` (as `v >= 30` uses it)
    pub fn to_number(&self) -> f64 {
        match self {
            Value::Undefined => f64::NAN,
            Value::Null => 0.0,
            Value::Bool(b) => *b as u8 as f64,
            Value::Num(n) => *n,
            Value::Str(s) => js_number(&String::from_utf8_lossy(s)),
            Value::Arr(_) | Value::Obj(_) => js_number(&String::from_utf8_lossy(&self.to_js_string())),
        }
    }
    /// `String(v)`
    pub fn to_js_string(&self) -> Str {
        match self {
            Value::Undefined => b"undefined".to_vec(),
            Value::Null => b"null".to_vec(),
            Value::Bool(b) => if *b { b"true".to_vec() } else { b"false".to_vec() },
            Value::Num(n) => num_to_string(*n).into_bytes(),
            Value::Str(s) => s.clone(),
            Value::Obj(_) => b"[object Object]".to_vec(),
            Value::Arr(_) => {
                // Array.prototype.join(","): null and undefined as "", the rest by String()
                let mut out = Vec::new();
                let mut stack: Vec<(&[Value], usize)> = vec![(match self { Value::Arr(a) => a.as_slice(), _ => &[] }, 0)];
                while let Some((items, i)) = stack.pop() {
                    if i < items.len() {
                        if i > 0 {
                            out.push(b',');
                        }
                        stack.push((items, i + 1));
                        match &items[i] {
                            Value::Undefined | Value::Null => {}
                            Value::Arr(a) => stack.push((a.as_slice(), 0)),
                            v => out.extend(v.to_js_string()),
                        }
                    }
                }
                out
            }
        }
    }
    /// `{ ...v }`: an object's own members, an array's and a string's by index; nothing of anything else.
    pub fn spread(&self) -> Obj {
        match self {
            Value::Obj(o) => o.clone(),
            Value::Arr(a) => {
                let mut o = Obj::new();
                for (i, v) in a.iter().enumerate() {
                    o.set(i.to_string().into_bytes(), v.clone());
                }
                o
            }
            Value::Str(s) => {
                let mut o = Obj::new();
                for (i, u) in utf16_units(s).into_iter().enumerate() {
                    o.set(i.to_string().into_bytes(), Value::Str(units_to_wtf8(&[u])));
                }
                o
            }
            _ => Obj::new(),
        }
    }
}

pub fn num_to_string(n: f64) -> String {
    if n.is_nan() {
        "NaN".into()
    } else if n.is_infinite() {
        if n > 0.0 { "Infinity".into() } else { "-Infinity".into() }
    } else {
        js_number_string(n)
    }
}

/// WTF-8 to UTF-16 code units.
pub fn utf16_units(s: &[u8]) -> Vec<u16> {
    let mut out = Vec::with_capacity(s.len());
    let mut i = 0;
    while i < s.len() {
        let (cp, n) = next_cp(s, i);
        i += n;
        if cp >= 0x10000 {
            let c = cp - 0x10000;
            out.push(0xd800 + (c >> 10) as u16);
            out.push(0xdc00 + (c & 0x3ff) as u16);
        } else {
            out.push(cp as u16);
        }
    }
    out
}

/// UTF-16 code units to WTF-8 (pairs joined, lone surrogates kept).
pub fn units_to_wtf8(units: &[u16]) -> Str {
    let mut out = Vec::with_capacity(units.len());
    let mut i = 0;
    while i < units.len() {
        let u = units[i] as u32;
        let cp = if (0xd800..0xdc00).contains(&u) && i + 1 < units.len() && (0xdc00..0xe000).contains(&(units[i + 1] as u32)) {
            i += 1;
            0x10000 + ((u - 0xd800) << 10) + (units[i] as u32 - 0xdc00)
        } else {
            u
        };
        push_cp(&mut out, cp);
        i += 1;
    }
    out
}

fn push_cp(out: &mut Vec<u8>, cp: u32) {
    if cp < 0x80 {
        out.push(cp as u8);
    } else if cp < 0x800 {
        out.push(0xc0 | (cp >> 6) as u8);
        out.push(0x80 | (cp & 0x3f) as u8);
    } else if cp < 0x10000 {
        out.push(0xe0 | (cp >> 12) as u8);
        out.push(0x80 | ((cp >> 6) & 0x3f) as u8);
        out.push(0x80 | (cp & 0x3f) as u8);
    } else {
        out.push(0xf0 | (cp >> 18) as u8);
        out.push(0x80 | ((cp >> 12) & 0x3f) as u8);
        out.push(0x80 | ((cp >> 6) & 0x3f) as u8);
        out.push(0x80 | (cp & 0x3f) as u8);
    }
}

/// The code point at i of WTF-8 (which this module only ever builds well formed) and its length.
fn next_cp(s: &[u8], i: usize) -> (u32, usize) {
    let b = s[i] as u32;
    let cont = |k: usize| s.get(i + k).map_or(0, |&c| (c & 0x3f) as u32);
    if b < 0x80 {
        (b, 1)
    } else if b < 0xe0 {
        (((b & 0x1f) << 6) | cont(1), 2)
    } else if b < 0xf0 {
        (((b & 0x0f) << 12) | (cont(1) << 6) | cont(2), 3)
    } else {
        (((b & 0x07) << 18) | (cont(1) << 12) | (cont(2) << 6) | cont(3), 4)
    }
}

// ---- JSON.parse ----

enum Frame {
    Arr(Vec<Value>),
    Obj(Obj, Option<Str>),
}

/// `JSON.parse(text)`; `None` where it throws.
pub fn parse(text: &str) -> Option<Value> {
    let b = text.as_bytes();
    let mut i = 0;
    let mut stack: Vec<Frame> = Vec::new();
    let ws = |i: &mut usize| {
        while *i < b.len() && matches!(b[*i], b' ' | b'\t' | b'\n' | b'\r') {
            *i += 1;
        }
    };
    loop {
        // a value is expected here
        ws(&mut i);
        let mut value = match *b.get(i)? {
            b'{' => {
                i += 1;
                ws(&mut i);
                if b.get(i) == Some(&b'}') {
                    i += 1;
                    Value::Obj(Obj::new())
                } else {
                    let key = parse_string(b, &mut i)?;
                    ws(&mut i);
                    if b.get(i) != Some(&b':') {
                        return None;
                    }
                    i += 1;
                    stack.push(Frame::Obj(Obj::new(), Some(key)));
                    continue;
                }
            }
            b'[' => {
                i += 1;
                ws(&mut i);
                if b.get(i) == Some(&b']') {
                    i += 1;
                    Value::Arr(Vec::new())
                } else {
                    stack.push(Frame::Arr(Vec::new()));
                    continue;
                }
            }
            b'"' => Value::Str(parse_string(b, &mut i)?),
            b't' if b[i..].starts_with(b"true") => {
                i += 4;
                Value::Bool(true)
            }
            b'f' if b[i..].starts_with(b"false") => {
                i += 5;
                Value::Bool(false)
            }
            b'n' if b[i..].starts_with(b"null") => {
                i += 4;
                Value::Null
            }
            b'-' | b'0'..=b'9' => Value::Num(parse_number(b, &mut i)?),
            _ => return None,
        };
        // the value is complete: give it to its container, and close every container that ends here
        loop {
            ws(&mut i);
            match stack.last_mut() {
                None => {
                    return if i == b.len() { Some(value) } else { None };
                }
                Some(Frame::Arr(items)) => {
                    items.push(value);
                    match b.get(i) {
                        Some(b',') => {
                            i += 1;
                            break;
                        }
                        Some(b']') => {
                            i += 1;
                            match stack.pop() {
                                Some(Frame::Arr(items)) => value = Value::Arr(items),
                                _ => return None,
                            }
                        }
                        _ => return None,
                    }
                }
                Some(Frame::Obj(obj, key)) => {
                    obj.set(key.take()?, value);
                    match b.get(i) {
                        Some(b',') => {
                            i += 1;
                            ws(&mut i);
                            let k = parse_string(b, &mut i)?;
                            ws(&mut i);
                            if b.get(i) != Some(&b':') {
                                return None;
                            }
                            i += 1;
                            *key = Some(k);
                            break;
                        }
                        Some(b'}') => {
                            i += 1;
                            match stack.pop() {
                                Some(Frame::Obj(obj, _)) => value = Value::Obj(obj),
                                _ => return None,
                            }
                        }
                        _ => return None,
                    }
                }
            }
        }
    }
}

fn hex4(b: &[u8], i: usize) -> Option<u32> {
    let mut v = 0;
    for k in 0..4 {
        v = v * 16 + (*b.get(i + k)? as char).to_digit(16)?;
    }
    Some(v)
}

fn parse_string(b: &[u8], i: &mut usize) -> Option<Str> {
    if b.get(*i) != Some(&b'"') {
        return None;
    }
    *i += 1;
    let mut out = Vec::new();
    loop {
        let start = *i;
        while *i < b.len() && b[*i] != b'"' && b[*i] != b'\\' && b[*i] >= 0x20 {
            *i += 1;
        }
        out.extend_from_slice(&b[start..*i]);
        match *b.get(*i)? {
            b'"' => {
                *i += 1;
                return Some(out);
            }
            b'\\' => {
                *i += 1;
                let c = *b.get(*i)?;
                *i += 1;
                match c {
                    b'"' => out.push(b'"'),
                    b'\\' => out.push(b'\\'),
                    b'/' => out.push(b'/'),
                    b'b' => out.push(8),
                    b'f' => out.push(12),
                    b'n' => out.push(b'\n'),
                    b'r' => out.push(b'\r'),
                    b't' => out.push(b'\t'),
                    b'u' => {
                        let u = hex4(b, *i)?;
                        *i += 4;
                        let mut cp = u;
                        if (0xd800..0xdc00).contains(&u) && b.get(*i) == Some(&b'\\') && b.get(*i + 1) == Some(&b'u') {
                            if let Some(lo) = hex4(b, *i + 2).filter(|lo| (0xdc00..0xe000).contains(lo)) {
                                *i += 6;
                                cp = 0x10000 + ((u - 0xd800) << 10) + (lo - 0xdc00);
                            }
                        }
                        push_cp(&mut out, cp);
                    }
                    _ => return None,
                }
            }
            _ => return None, // a control character
        }
    }
}

fn parse_number(b: &[u8], i: &mut usize) -> Option<f64> {
    let start = *i;
    if b.get(*i) == Some(&b'-') {
        *i += 1;
    }
    match b.get(*i) {
        Some(b'0') => *i += 1,
        Some(b'1'..=b'9') => {
            while b.get(*i).is_some_and(u8::is_ascii_digit) {
                *i += 1;
            }
        }
        _ => return None,
    }
    if b.get(*i) == Some(&b'.') {
        *i += 1;
        if !b.get(*i).is_some_and(u8::is_ascii_digit) {
            return None;
        }
        while b.get(*i).is_some_and(u8::is_ascii_digit) {
            *i += 1;
        }
    }
    if matches!(b.get(*i), Some(b'e') | Some(b'E')) {
        *i += 1;
        if matches!(b.get(*i), Some(b'+') | Some(b'-')) {
            *i += 1;
        }
        if !b.get(*i).is_some_and(u8::is_ascii_digit) {
            return None;
        }
        while b.get(*i).is_some_and(u8::is_ascii_digit) {
            *i += 1;
        }
    }
    std::str::from_utf8(&b[start..*i]).ok()?.parse::<f64>().ok()
}

// ---- JSON.stringify ----

/// An array index, as property order sorts them first: "0" or [1-9][0-9]* up to 2^32 − 2.
fn array_index(k: &[u8]) -> Option<u64> {
    if k.is_empty() || k.len() > 10 || !k.iter().all(u8::is_ascii_digit) || (k.len() > 1 && k[0] == b'0') {
        return None;
    }
    let n: u64 = std::str::from_utf8(k).ok()?.parse().ok()?;
    (n <= 4_294_967_294).then_some(n)
}

/// An object's members in JS property order.
fn ordered(o: &Obj) -> Vec<usize> {
    let mut ints: Vec<(u64, usize)> = Vec::new();
    let mut rest = Vec::with_capacity(o.keys.len());
    for (i, k) in o.keys.iter().enumerate() {
        match array_index(k) {
            Some(n) => ints.push((n, i)),
            None => rest.push(i),
        }
    }
    if ints.is_empty() {
        return rest;
    }
    ints.sort_unstable();
    ints.into_iter().map(|(_, i)| i).chain(rest).collect()
}

pub fn push_wtf8_quoted(out: &mut String, s: &[u8]) {
    out.push('"');
    let mut i = 0;
    while i < s.len() {
        let (cp, n) = next_cp(s, i);
        i += n;
        if (0xd800..0xe000).contains(&cp) {
            out.push_str("\\u");
            for shift in [12, 8, 4, 0] {
                out.push(HEX[((cp >> shift) & 15) as usize] as char);
            }
        } else if let Some(c) = char::from_u32(cp) {
            crate::text::push_json_char(out, c);
        }
    }
    out.push('"');
}

enum Out<'a> {
    Items(&'a [Value], usize),
    Members(&'a Obj, Vec<usize>, usize, bool),
}

/// `JSON.stringify(v)` (v itself never undefined here)
pub fn stringify(v: &Value) -> String {
    let mut out = String::new();
    let mut stack: Vec<Out> = Vec::new();
    let mut next: Option<&Value> = Some(v);
    loop {
        if let Some(v) = next.take() {
            match v {
                Value::Undefined | Value::Null => out.push_str("null"),
                Value::Bool(b) => out.push_str(if *b { "true" } else { "false" }),
                Value::Num(n) => {
                    if n.is_finite() {
                        out.push_str(&js_number_string(*n))
                    } else {
                        out.push_str("null")
                    }
                }
                Value::Str(s) => push_wtf8_quoted(&mut out, s),
                Value::Arr(a) => {
                    out.push('[');
                    stack.push(Out::Items(a, 0));
                }
                Value::Obj(o) => {
                    out.push('{');
                    stack.push(Out::Members(o, ordered(o), 0, false));
                }
            }
        }
        match stack.last_mut() {
            None => return out,
            Some(Out::Items(a, i)) => {
                if *i < a.len() {
                    if *i > 0 {
                        out.push(',');
                    }
                    next = Some(&a[*i]);
                    *i += 1;
                } else {
                    out.push(']');
                    stack.pop();
                }
            }
            Some(Out::Members(o, order, i, wrote)) => {
                // (members whose value is undefined are left out)
                while *i < order.len() && matches!(o.vals[order[*i]], Value::Undefined) {
                    *i += 1;
                }
                if *i < order.len() {
                    let k = order[*i];
                    if *wrote {
                        out.push(',');
                    }
                    *wrote = true;
                    push_wtf8_quoted(&mut out, &o.keys[k]);
                    out.push(':');
                    next = Some(&o.vals[k]);
                    *i += 1;
                } else {
                    out.push('}');
                    stack.pop();
                }
            }
        }
    }
}

/// `JSON.stringify({ error })`, the shape of every refusal
pub fn error_body(error: &str) -> String {
    let mut o = Obj::new();
    o.set_str("error", Value::str(error));
    stringify(&Value::Obj(o))
}

#[cfg(test)]
mod tests {
    use super::*;
    fn rt(s: &str) -> String {
        stringify(&parse(s).expect(s))
    }
    #[test]
    fn round_trips_as_v8() {
        assert_eq!(rt(r#"{"b":1,"2":2,"a":3,"1":4}"#), r#"{"1":4,"2":2,"b":1,"a":3}"#);
        assert_eq!(rt(r#"{"a":1,"b":2,"a":3}"#), r#"{"a":3,"b":2}"#);
        assert_eq!(rt("[1e400,-0,1.50,1e21,0.000001,1e-7,123456789012345678901]"), "[null,0,1.5,1e+21,0.000001,1e-7,123456789012345680000]");
        assert_eq!(rt(r#""\ud800\ud83d\ude00\u001F\/""#), "\"\\ud800😀\\u001f/\"");
        assert_eq!(rt(" [ ] "), "[]");
        assert_eq!(rt(r#"{"4294967295":1,"4294967294":2,"01":3}"#), r#"{"4294967294":2,"4294967295":1,"01":3}"#);
        for bad in ["", "{", "[1,]", "01", "1.", "\"\t\"", "nul", "{\"a\" 1}", "\u{feff}{}", "[1]x", "'a'"] {
            assert!(parse(bad).is_none(), "{bad}");
        }
        let deep = "[".repeat(200_000) + &"]".repeat(200_000);
        assert_eq!(rt(&deep).len(), 400_000);
    }
}

#[cfg(test)]
mod timing {
    #[test]
    #[ignore]
    fn deep_timing() {
        let d = 900_000;
        let s = format!("{{\"view\":{}{},\"a\":{}{}}}", "[".repeat(d), "]".repeat(d), "[".repeat(d), "]".repeat(d));
        let t = std::time::Instant::now();
        let v = super::parse(&s).unwrap();
        eprintln!("parse {:?}", t.elapsed());
        let t = std::time::Instant::now();
        let c = v.clone();
        eprintln!("clone {:?}", t.elapsed());
        let t = std::time::Instant::now();
        let out = super::stringify(&c);
        eprintln!("stringify {:?} {}", t.elapsed(), out.len());
        let t = std::time::Instant::now();
        drop(v);
        drop(c);
        eprintln!("drop {:?}", t.elapsed());
    }
}
