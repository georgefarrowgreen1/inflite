//! How many motor vehicles use a road in a day: the Department for Transport's own counts, by road number and place, for every A road and many smaller ones.
use std::{collections::HashMap, fs::File, io::{BufRead, BufReader}, path::Path};
const NEAR: f64 = 0.35;
pub struct Counts { numbered: HashMap<String, Vec<(f64, f64, u32)>>, small: HashMap<(i32, i32), Vec<(f64, f64, u32)>> }
fn cells(line: &str) -> Vec<String> { let (mut out, mut s, mut quoted) = (vec![], String::new(), false); for c in line.chars() { match c { '"' => quoted = !quoted, ',' if !quoted => out.push(std::mem::take(&mut s)), _ => s.push(c) } } out.push(s); out }
fn square(lon: f64, lat: f64) -> (i32, i32) { ((lon * 200.0).floor() as i32, (lat * 200.0).floor() as i32) }
impl Counts {
    pub fn read(path: Option<&Path>) -> Counts {
        let mut last: HashMap<u32, (u32, String, f64, f64, u32)> = HashMap::new();
        if let Some(p) = path {
            let mut lines = BufReader::new(File::open(p).expect("the traffic counts")).lines(); let names = cells(&lines.next().unwrap().unwrap()); let col = |n: &str| names.iter().position(|x| x == n).unwrap_or_else(|| panic!("the traffic counts have no {n}"));
            let (id, year, road, lat, lon, all) = (col("count_point_id"), col("year"), col("road_name"), col("latitude"), col("longitude"), col("all_motor_vehicles"));
            for l in lines { let c = cells(&l.unwrap()); let (Ok(i), Ok(y), Ok(a), Ok(o), Ok(n)) = (c[id].parse::<u32>(), c[year].parse::<u32>(), c[lat].parse::<f64>(), c[lon].parse::<f64>(), c[all].parse::<u32>()) else { continue }; if y < 2012 || y == 2020 || y == 2021 { continue; } if last.get(&i).is_none_or(|x| x.0 < y) { last.insert(i, (y, c[road].replace(' ', ""), o, a, n)); } }
        }
        let (mut numbered, mut small): (HashMap<String, Vec<_>>, HashMap<_, Vec<_>>) = Default::default();
        for (_, road, lon, lat, n) in last.into_values() { if road.len() > 1 && road.as_bytes()[1].is_ascii_digit() { numbered.entry(road).or_default().push((lon, lat, n)); } else { small.entry(square(lon, lat)).or_default().push((lon, lat, n)); } }
        Counts { numbered, small }
    }
    pub fn len(&self) -> usize { self.numbered.values().map(|v| v.len()).sum::<usize>() + self.small.values().map(|v| v.len()).sum::<usize>() }
    /// The nearest count on the same numbered road (within about 25 km of it), or on this very road when it's a small one. `line` is some of its points.
    pub fn of(&self, number: &str, line: &[(f64, f64)]) -> Option<u32> {
        let &(lon, lat) = line.get(line.len() / 2)?; let k = lat.to_radians().cos(); let far = |a: f64, b: f64, x: f64, y: f64| ((a - x) * k).hypot(b - y);
        if !number.is_empty() { if let Some(all) = self.numbered.get(number) { let (d, n) = all.iter().map(|&(x, y, n)| (far(lon, lat, x, y), n)).min_by(|a, b| a.0.total_cmp(&b.0))?; if d < NEAR { return Some(n); } } return None; }
        let mut best: Option<(f64, u32)> = None; let (cx, cy) = square(lon, lat);
        for x in cx - 2..=cx + 2 { for y in cy - 2..=cy + 2 { for &(a, b, n) in self.small.get(&(x, y)).into_iter().flatten() { for &(p, q) in line { let d = far(p, q, a, b); if d < 0.00025 && best.is_none_or(|(e, _)| d < e) { best = Some((d, n)); } } } } }
        best.map(|x| x.1)
    }
}
/// In eight steps, as the planner reads them: 0 is none, 5 is busy, 7 is a road to keep off.
pub fn class(vehicles: u32) -> u8 { match vehicles { 0..=99 => 0, 100..=499 => 1, 500..=1499 => 2, 1500..=2999 => 3, 3000..=4999 => 4, 5000..=8999 => 5, 9000..=14999 => 6, _ => 7 } }
