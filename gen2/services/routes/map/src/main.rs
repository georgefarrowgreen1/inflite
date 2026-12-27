//! InFlite's own road map of the UK, made from OpenStreetMap's. `road-map MAP.osm.pbf OUT [--heights DIR] [--traffic AADF.csv]`
//! OUT gets a file for each square of the map (roads.ts, beside the planner, reads them, and says what's in one), `kinds.json`, and `map.json`, which says what was made.
//! © OpenStreetMap contributors, ODbL: what this makes is a derived database, and is offered under the same licence.
mod heights; mod tags; mod traffic;
use osmpbf::{Element, ElementReader, RelMemberType}; use rayon::prelude::*;
use std::{collections::{BTreeMap, HashMap, HashSet}, fs, path::PathBuf, time::Instant};
use tags::{Spot, Tags};

/// The squares: a quarter of a degree wide and an eighth high, from here, in rows of so many.
const WEST: f64 = -9.0; const SOUTH: f64 = 49.5; const ACROSS: i32 = 46; const UP: i32 = 96;
const WIDE: f64 = 0.25; const HIGH: f64 = 0.125;
const VERSION: u32 = 1; const NODES: u32 = 19;
/// Roads that join nothing else are left out when there's less than this of them, in metres: a way there could never be a way on.
const ISLAND: f64 = 6000.0; /// how far apart heights are taken along a straight road
const STEP: f64 = 120.0;

type P = (i32, i32); // lon, lat, in millionths of a degree
fn square(p: P) -> i32 { let x = ((p.0 as f64 / 1e6 - WEST) / WIDE).floor() as i32; let y = ((p.1 as f64 / 1e6 - SOUTH) / HIGH).floor() as i32; if x < 0 || y < 0 || x >= ACROSS || y >= UP { -1 } else { y * ACROSS + x } }
fn metres(a: P, b: P) -> f64 { let k = ((a.1 as f64 + b.1 as f64) / 2e6).to_radians().cos(); let (x, y) = ((b.0 - a.0) as f64 * k, (b.1 - a.1) as f64); x.hypot(y) * 0.1112_f64 }
fn bearing(a: P, b: P) -> u8 { let k = (a.1 as f64 / 1e6).to_radians().cos(); let d = (((b.0 - a.0) as f64 * k).atan2((b.1 - a.1) as f64)).to_degrees(); (((d + 360.0) % 360.0) / 360.0 * 256.0).round() as u32 as u8 }
/// Roughly where Scotland is, for the right to ride there: north of the border, from the Solway to Berwick.
fn scotland(p: P) -> bool {
    let (x, y) = (p.0 as f64 / 1e6, p.1 as f64 / 1e6); if y > 55.82 { return true; } if x < -5.25 { return y > 55.35 && !(x < -6.0 && y < 55.45); } if y < 54.6 { return false; }
    const EDGE: [(f64, f64); 9] = [(-5.25, 54.6), (-3.6, 54.88), (-3.05, 54.985), (-2.69, 55.18), (-2.33, 55.42), (-2.18, 55.46), (-2.34, 55.63), (-2.03, 55.81), (-1.5, 55.82)]; EDGE.windows(2).any(|w| x >= w[0].0.min(w[1].0) && x < w[0].0.max(w[1].0) && y > w[0].1 + (w[1].1 - w[0].1) * (x - w[0].0) / (w[1].0 - w[0].0))
}

struct Road { refs: Vec<i64>, id: i64, raw: Vec<(String, String)> }
struct Edge { a: u32, b: u32, line: Vec<(P, i16)>, kind: u32, len: f64, up: f64, down: f64, forwards: bool, backwards: bool, flags: u8, way: u32 }
#[derive(Clone, Copy, PartialEq)] enum Ban { No, Only }
struct Turn { from: i64, via: i64, to: i64, is: Ban }

fn varint(out: &mut Vec<u8>, v: i32) { let mut z = ((v << 1) ^ (v >> 31)) as u32; while z >= 128 { out.push(z as u8 | 128); z >>= 7; } out.push(z as u8); }
fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect(); let named = |n: &str| args.iter().position(|a| a == n).map(|i| PathBuf::from(&args[i + 1])); if args.len() < 2 { eprintln!("road-map MAP.osm.pbf OUT [--heights DIR] [--traffic AADF.csv]"); std::process::exit(2); }
    let (pbf, out) = (PathBuf::from(&args[0]), PathBuf::from(&args[1])); let began = Instant::now(); let say = |s: String| eprintln!("{:>4}s  {s}", began.elapsed().as_secs()); let open = || ElementReader::from_path(&pbf).expect("the map");
    fs::create_dir_all(&out).unwrap(); for f in fs::read_dir(&out).unwrap().flatten() { let n = f.file_name().into_string().unwrap(); if n.ends_with(".bin") { fs::remove_file(f.path()).unwrap(); } }

    // 1. What's said about roads together: signed cycle routes, and turns that aren't allowed.
    let (routes, turns) = open().par_map_reduce(|e| {
        let mut routes: Vec<i64> = vec![]; let mut turns: Vec<Turn> = vec![];
        if let Element::Relation(r) = e {
            let t: Tags = r.tags().collect(); let get = |k: &str| t.get(k).copied().unwrap_or("");
            if get("route") == "bicycle" && get("state") != "proposed" { routes.extend(r.members().filter(|m| m.member_type == RelMemberType::Way).map(|m| m.member_id)); }
            else if get("type") == "restriction" && !get("except").split(';').any(|x| x.trim() == "bicycle") {
                let is = match get("restriction:bicycle") { "" => get("restriction"), x => x }; let ban = if is.starts_with("no_") && is != "no_u_turn" { Some(Ban::No) } else if is.starts_with("only_") { Some(Ban::Only) } else { None };
                if let Some(is) = ban { let (mut from, mut to, mut via) = (vec![], vec![], None); for m in r.members() { match (m.role().unwrap_or(""), m.member_type) { ("from", RelMemberType::Way) => from.push(m.member_id), ("to", RelMemberType::Way) => to.push(m.member_id), ("via", RelMemberType::Node) => via = Some(m.member_id), _ => {} } } if let Some(via) = via { for &from in &from { for &to in &to { turns.push(Turn { from, via, to, is }); } } } }
            }
        } (routes, turns)
    }, || (vec![], vec![]), |mut a, b| { a.0.extend(b.0); a.1.extend(b.1); a }).unwrap();
    let routes: HashSet<i64> = routes.into_iter().collect(); say(format!("{} roads on signed cycle routes, {} turns that aren't allowed", routes.len(), turns.len()));

    // 2. Every road or path a bike may be on. (read as if in Scotland, where the most is allowed, until it's known where it is)
    let mut roads: Vec<Road> = open().par_map_reduce(|e| match e { Element::Way(w) => { let t: Tags = w.tags().collect(); if t.contains_key("highway") && tags::read(&t, routes.contains(&w.id()), true).is_some() && w.raw_refs().len() > 1 {
        vec![Road { refs: w.refs().collect(), id: w.id(), raw: t.iter().filter(|(k, _)| !["name", "source", "note", "created_by", "description", "wikidata", "wikipedia"].contains(k)).map(|(k, v)| (k.to_string(), v.to_string())).collect() }] } else { vec![] } } _ => vec![] }, Vec::new, |mut a, mut b| { if a.len() < b.len() { std::mem::swap(&mut a, &mut b); } a.extend(b); a }).unwrap();
    roads.sort_unstable_by_key(|r| r.id); say(format!("{} roads and paths", roads.len()));
    let mut ids: Vec<i64> = roads.par_iter().flat_map_iter(|r| r.refs.iter().copied()).collect(); ids.par_sort_unstable(); ids.dedup(); let at = |id: i64| ids.binary_search(&id).unwrap();

    // 3. Where their points are, and what's in the way at any.
    let (places, spots) = open().par_map_reduce(|e| {
        let mut p: Vec<(u32, P)> = vec![]; let mut s: Vec<(u32, Spot)> = vec![]; let mut add = |id: i64, lon: i32, lat: i32, t: Tags| if let Ok(i) = ids.binary_search(&id) { p.push((i as u32, (lon, lat))); if !t.is_empty() { let is = tags::spot(&t); if is != Spot::Clear { s.push((i as u32, is)); } } };
        let near = |d: i64| ((d + if d < 0 { -50 } else { 50 }) / 100) as i32;
        match e { Element::DenseNode(n) => add(n.id(), near(n.nano_lon()/10), near(n.nano_lat()/10), n.tags().collect()), Element::Node(n) => add(n.id(), near(n.nano_lon()/10), near(n.nano_lat()/10), n.tags().collect()), _ => {} } (p, s)
    }, || (vec![], vec![]), |mut a, mut b| { if a.0.len() < b.0.len() { std::mem::swap(&mut a, &mut b); } a.0.extend(b.0); a.1.extend(b.1); a }).unwrap();
    const NONE: P = (i32::MAX, i32::MAX); let mut place = vec![NONE; ids.len()]; for (i, p) in places { place[i as usize] = p; } let spots: HashMap<u32, Spot> = spots.into_iter().collect(); say(format!("{} points, {} with something in the way", ids.len(), spots.len()));

    // 4. What each road is, now it's known where it is, and which points are junctions.
    let counts = traffic::Counts::read(named("--traffic").as_deref()); say(format!("{} traffic counts", counts.len()));
    let read: Vec<Option<(tags::Way, String)>> = roads.par_iter().map(|r| {
        let line: Vec<P> = r.refs.iter().map(|&i| place[at(i)]).filter(|&p| p != NONE).collect(); let mid = *line.get(line.len() / 2)?; let t: Tags = r.raw.iter().map(|(k, v)| (k.as_str(), v.as_str())).collect(); let route = routes.contains(&r.id); let w = tags::read(&t, route, scotland(mid))?;
        let motor = ["trunk", "primary", "secondary", "tertiary", "unclassified", "residential"].iter().any(|h| w.said.starts_with(&format!("highway={h}"))); let mut busy = w.usual;
        if motor && !w.link { let some: Vec<(f64, f64)> = line.iter().map(|p| (p.0 as f64 / 1e6, p.1 as f64 / 1e6)).collect(); if let Some(n) = counts.of(&w.number, &some) { busy = traffic::class(n); } }
        let mut said = w.said.clone(); if busy > 0 { said.push_str(&format!(" estimated_traffic_class={busy}")); } if route { said.push_str(" route_bicycle_ncn=yes"); } Some((w, said))
    }).collect();
    let mut used = vec![0u8; ids.len()]; for (r, w) in roads.iter().zip(&read) { if w.is_none() { continue; } let n = r.refs.len(); for (i, &id) in r.refs.iter().enumerate() { let k = at(id); used[k] = used[k].saturating_add(if i == 0 || i == n - 1 { 2 } else { 1 }); } }
    let mut kinds: BTreeMap<&str, u32> = BTreeMap::new(); for (_, s) in read.iter().flatten() { *kinds.entry(s).or_default() += 1; } let kinds: Vec<&str> = kinds.into_keys().collect(); let kind_of: HashMap<&str, u32> = kinds.iter().enumerate().map(|(i, k)| (*k, i as u32)).collect(); assert!(kinds.len() < 65536, "{} kinds of road is more than there's room for", kinds.len());

    // 5. The roads between junctions, each with its line and how high it is.
    let squares: HashSet<(i32, i32)> = place.iter().filter(|p| **p != NONE).map(|p| ((p.1 as f64 / 1e6).floor() as i32, (p.0 as f64 / 1e6).floor() as i32)).collect(); let heights = heights::Heights::read(named("--heights").as_deref(), &squares.into_iter().collect::<Vec<_>>()); say(format!("{} squares of heights, {} kinds of road", heights.len(), kinds.len()));
    struct Node { at: P, lights: bool, id: i64 } let mut nodes: Vec<Node> = vec![]; let mut node_of: HashMap<u32, u32> = HashMap::new(); let mut pieces: Vec<(u32, u32, Vec<P>, u32)> = vec![]; // a, b, line, road
    for (ri, (r, w)) in roads.iter().zip(&read).enumerate() {
        if w.is_none() { continue; } let mut line: Vec<P> = vec![]; let mut from: Option<u32> = None; let n = r.refs.len();
        for (i, &id) in r.refs.iter().enumerate() {
            let k = at(id) as u32; let p = place[k as usize]; let gone = p == NONE || square(p) < 0; if gone { from = None; line.clear(); continue; } let spot = spots.get(&k).copied().unwrap_or(Spot::Clear);
            // (a road that's cut by a stile ends on each side of it. The two ends are in the same place, and aren't joined)
            let shut = spot == Spot::Shut; let crosses = line.last().is_some_and(|&q| square(q) != square(p)); let is_node = shut || i == 0 || i == n - 1 || used[k as usize] >= 2 || crosses || spot == Spot::Lights || from.is_none();
            line.push(p); if !is_node { continue; }
            let mut fresh = |joined: bool| { if joined { if let Some(&x) = node_of.get(&k) { return x; } } nodes.push(Node { at: p, lights: spot == Spot::Lights, id }); let x = nodes.len() as u32 - 1; if joined { node_of.insert(k, x); } x };
            let here = fresh(!shut); if let Some(a) = from { line.dedup(); if line.len() > 1 { pieces.push((a, here, std::mem::take(&mut line), ri as u32)); } } line = vec![p]; from = Some(if shut { fresh(false) } else { here });
        }
    }
    say(format!("{} junctions, {} roads between them", nodes.len(), pieces.len()));
    let edges: Vec<Edge> = pieces.into_par_iter().map(|(a, b, line, ri)| {
        let (w, said) = read[ri as usize].as_ref().unwrap(); let mut pts: Vec<P> = vec![line[0]]; for s in line.windows(2) { let n = (metres(s[0], s[1]) / STEP).ceil().max(1.0) as i32; for i in 1..=n { pts.push(if i == n { s[1] } else { (s[0].0 + ((s[1].0 - s[0].0) as i64 * i as i64 / n as i64) as i32, s[0].1 + ((s[1].1 - s[0].1) as i64 * i as i64 / n as i64) as i32) }); } }
        let mut far = vec![0.0]; for s in pts.windows(2) { far.push(far.last().unwrap() + metres(s[0], s[1])); } let len = *far.last().unwrap();
        // (heights are of whatever's on top, a tree or a barn too: the lowest of a few steps to each side is nearer the road)
        let mut h: Vec<f64> = pts.iter().map(|p| heights.at(p.0 as f64 / 1e6, p.1 as f64 / 1e6).unwrap_or(0.0)).collect();
        if w.level { let (x, y) = (h[0], h[h.len() - 1]); for i in 0..h.len() { h[i] = x + (y - x) * far[i] / len.max(1.0); } }
        else if h.len() > 2 { let was = h.clone(); for i in 1..h.len() - 1 { let (mut sum, mut all) = (0.0, 0.0); for j in 0..was.len() { let d = (far[j] - far[i]).abs(); if d < 90.0 { let k = 1.0 - d / 90.0; sum += was[j] * k; all += k; } } h[i] = sum / all; } }
        let (mut up, mut down) = (0.0, 0.0); for s in h.windows(2) { if s[1] > s[0] { up += s[1] - s[0]; } else { down += s[0] - s[1]; } }
        Edge { a, b, line: pts.iter().zip(&h).map(|(p, h)| (*p, (h * 10.0).round().clamp(-1000.0, 32000.0) as i16)).collect(), kind: kind_of[said.as_str()], len, up, down, forwards: w.forwards, backwards: w.backwards, flags: (w.roundabout as u8) << 2 | (w.link as u8) << 3, way: ri }
    }).collect();

    // 6. Leave out what joins nothing.
    let mut root: Vec<u32> = (0..nodes.len() as u32).collect(); fn find(r: &mut [u32], mut x: u32) -> u32 { while r[x as usize] != x { r[x as usize] = r[r[x as usize] as usize]; x = r[x as usize]; } x }
    for e in &edges { let (a, b) = (find(&mut root, e.a), find(&mut root, e.b)); if a != b { root[a as usize] = b; } } let mut size: HashMap<u32, f64> = HashMap::new(); for e in &edges { *size.entry(find(&mut root, e.a)).or_default() += e.len; }
    let whole = size.values().cloned().fold(0.0, f64::max); let island = if whole < 4.0 * ISLAND { 0.0 } else { ISLAND }; let kept: Vec<Edge> = edges.into_iter().filter(|e| size[&find(&mut root, e.a)] >= island).collect(); let total: f64 = kept.iter().map(|e| e.len).sum(); say(format!("{} kept, {:.0} km", kept.len(), total / 1000.0));

    // 7. A place for each junction in its square, then the roads out of it, each way.
    let mut live = vec![false; nodes.len()]; for e in &kept { live[e.a as usize] = true; live[e.b as usize] = true; }
    let mut by_square: BTreeMap<i32, Vec<u32>> = BTreeMap::new(); for (i, n) in nodes.iter().enumerate() { if live[i] { by_square.entry(square(n.at)).or_default().push(i as u32); } }
    let mut name = vec![0u32; nodes.len()]; for (sq, all) in by_square.iter_mut() { all.sort_unstable_by_key(|&i| { let p = nodes[i as usize].at; (p.1 / 4000, p.0, p.1, i) }); assert!(all.len() < 1 << NODES, "too many junctions in one square"); for (k, &i) in all.iter().enumerate() { name[i as usize] = (*sq as u32) << NODES | k as u32; } }
    let mut outs: Vec<Vec<(u32, bool)>> = vec![vec![]; nodes.len()]; for (i, e) in kept.iter().enumerate() { outs[e.a as usize].push((i as u32, true)); outs[e.b as usize].push((i as u32, false)); }
    for o in &outs { assert!(o.len() < 256); } let turn = |e: &Edge, ahead: bool| -> (u8, u8) { let l = &e.line; let look = |it: Vec<P>| { let mut d = 0.0; let mut i = 1; while i < it.len() - 1 && d < 15.0 { d += metres(it[i - 1], it[i]); i += 1; } if d >= 15.0 && i > 1 { i -= 1; } bearing(it[0], it[i]) }; let f: Vec<P> = l.iter().map(|x| x.0).collect(); let r: Vec<P> = l.iter().rev().map(|x| x.0).collect(); if ahead { (look(f), look(r).wrapping_add(128)) } else { (look(r), look(f).wrapping_add(128)) } };
    // which roads out of a junction belong to a road that a ban names
    let mut bans: HashMap<u32, Vec<(i64, i64, Ban)>> = HashMap::new(); for t in &turns { if let Ok(k) = ids.binary_search(&t.via) { if let Some(&n) = node_of.get(&(k as u32)) { if live[n as usize] { bans.entry(n).or_default().push((t.from, t.to, t.is)); } } } }
    let banned = std::sync::atomic::AtomicUsize::new(0); let sizes: Vec<(i32, usize)> = by_square.par_iter().map(|(sq, all)| {
        let (mut lon, mut lat, mut first, mut high, mut flag): (Vec<i32>, Vec<i32>, Vec<u32>, Vec<i16>, Vec<u8>) = Default::default(); let (mut to, mut len, mut geo): (Vec<u32>, Vec<u32>, Vec<u32>) = Default::default(); let (mut kind, mut up, mut down): (Vec<u16>, Vec<u16>, Vec<u16>) = Default::default(); let (mut twin, mut leave, mut arrive, mut flags): (Vec<u8>, Vec<u8>, Vec<u8>, Vec<u8>) = Default::default(); let mut lines: Vec<u8> = vec![]; let mut no: Vec<u32> = vec![]; let mut put: HashMap<u32, u32> = HashMap::new();
        for &i in all {
            let n = &nodes[i as usize]; let start = to.len() as u32; lon.push(n.at.0); lat.push(n.at.1); first.push(start); flag.push(n.lights as u8); let mut h = 0;
            for &(ei, ahead) in &outs[i as usize] {
                let e = &kept[ei as usize]; let other = if ahead { e.b } else { e.a }; h = if ahead { e.line[0].1 } else { e.line[e.line.len() - 1].1 };
                to.push(name[other as usize]); len.push((e.len * 100.0).round().max(1.0) as u32); kind.push(e.kind as u16); let (u, d) = if ahead { (e.up, e.down) } else { (e.down, e.up) }; up.push((u * 10.0).min(65535.0) as u16); down.push((d * 10.0).min(65535.0) as u16);
                twin.push(outs[other as usize].iter().position(|&(x, way)| x == ei && way != ahead).unwrap() as u8); let (l, a) = turn(e, ahead); leave.push(l); arrive.push(a); flags.push(!(if ahead { e.forwards } else { e.backwards }) as u8 | (!ahead as u8) << 1 | e.flags);
                geo.push(*put.entry(ei).or_insert_with(|| { let o = lines.len() as u32; let l = &e.line; varint(&mut lines, l.len() as i32 - 2); let mut was = l[0]; for x in &l[1..l.len() - 1] { varint(&mut lines, x.0.0 - was.0.0); varint(&mut lines, x.0.1 - was.0.1); varint(&mut lines, x.1 as i32 - was.1 as i32); was = *x; } o }));
            }
            high.push(h);
            // a pair for each: the road it came by, as the way back along it, and the one it may not take
            for &(f, t, is) in bans.get(&i).into_iter().flatten() { let of = |id: i64| -> Vec<u32> { (0u32..).zip(&outs[i as usize]).filter(|(_, x)| roads[kept[x.0 as usize].way as usize].id == id).map(|(k, _)| k).collect() }; let (from, onto) = (of(f), of(t)); if from.is_empty() || onto.is_empty() { continue; }
                for &a in &from { for b in 0..outs[i as usize].len() as u32 { if a == b { continue; } let bad = match is { Ban::No => onto.contains(&b), Ban::Only => !onto.contains(&b) }; if bad { no.push(start + a); no.push(start + b); } } } }
        }
        first.push(to.len() as u32); banned.fetch_add(no.len() / 2, std::sync::atomic::Ordering::Relaxed); while lines.len() % 4 != 0 { lines.push(0); }
        let mut b: Vec<u8> = vec![]; let head = [0x4d525249u32, VERSION, *sq as u32, lon.len() as u32, to.len() as u32, lines.len() as u32, no.len() as u32, 0]; for x in head { b.extend(x.to_le_bytes()); }
        macro_rules! all { ($($v:ident),*) => { $( for x in &$v { b.extend(x.to_le_bytes()); } while b.len() % 4 != 0 { b.push(0); } )* } } all!(lon, lat, first, to, len, geo, no, high, kind, up, down, flag, twin, leave, arrive, flags); b.extend(&lines);
        assert!(b.len() < 24 << 20, "a square is {} bytes, more than can be sent", b.len()); fs::write(out.join(format!("{sq}.bin")), &b).unwrap(); (*sq, b.len())
    }).collect();
    let quote = |s: &str| format!("\"{s}\""); fs::write(out.join("kinds.json"), format!("[{}]", kinds.iter().map(|k| quote(k)).collect::<Vec<_>>().join(",\n"))).unwrap();
    let bytes: usize = sizes.iter().map(|x| x.1).sum(); let most = sizes.iter().max_by_key(|x| x.1).copied().unwrap_or((0, 0));
    fs::write(out.join("map.json"), format!("{{\"version\":{VERSION},\"junctions\":{},\"roads\":{},\"metres\":{total:.0},\"kinds\":{},\"heights\":{},\"counts\":{},\"squares\":[{}]}}\n", live.iter().filter(|x| **x).count(), kept.len(), kinds.len(), heights.len(), counts.len(), sizes.iter().map(|x| x.0.to_string()).collect::<Vec<_>>().join(","))).unwrap();
    say(format!("{} squares, {:.1} MB, the largest {:.2} MB (square {}), {} turns left out", sizes.len(), bytes as f64 / 1e6, most.1 as f64 / 1e6, most.0, banned.load(std::sync::atomic::Ordering::Relaxed)));
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn where_scotland_is() { for (n, lon, lat, is) in [("Carlisle", -2.93, 54.89, false), ("Gretna", -3.07, 55.0, true), ("Berwick", -2.0, 55.77, false), ("Edinburgh", -3.19, 55.95, true), ("Newcastle", -1.61, 54.97, false), ("Belfast", -5.93, 54.6, false), ("Derry", -7.31, 55.0, false), ("Stranraer", -5.02, 54.9, true), ("Skye", -6.2, 57.3, true), ("Islay", -6.2, 55.75, true), ("Kelso", -2.43, 55.6, true), ("Norwich", 1.29, 52.63, false), ("Ballycastle", -6.25, 55.2, false), ("Lerwick", -1.15, 60.15, true), ("Kintyre", -5.6, 55.45, true)] { assert_eq!(scotland(((lon * 1e6) as i32, (lat * 1e6) as i32)), is, "{n}"); } }
    #[test] fn sums() { assert!((metres((0, 52_000_000), (0, 52_010_000)) - 1112.0).abs() < 2.0); assert_eq!(bearing((0, 52_000_000), (0, 52_001_000)), 0); assert_eq!(bearing((0, 52_000_000), (1000, 52_000_000)), 64); assert_eq!(square((-9_000_000, 49_500_000)), 0); assert_eq!(square((-20_000_000, 52_000_000)), -1); let mut v = vec![]; varint(&mut v, -1); varint(&mut v, 64); assert_eq!(v, [1, 128, 1]); }
}
