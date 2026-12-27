//! How high the ground is, from the open height tiles (a height every 30 m or so): `N52E001.hgt.gz` and its like, in one folder.
use rayon::prelude::*; use std::{collections::HashMap, fs::File, io::Read, path::Path};
const SIDE: usize = 3601;
pub struct Heights(HashMap<(i32, i32), Vec<i16>>);
impl Heights {
    pub fn read(dir: Option<&Path>, squares: &[(i32, i32)]) -> Heights {
        let Some(dir) = dir else { return Heights(HashMap::new()) };
        Heights(squares.par_iter().filter_map(|&(lat, lon)| {
            let name = format!("{}{:02}{}{:03}.hgt.gz", if lat < 0 { 'S' } else { 'N' }, lat.abs(), if lon < 0 { 'W' } else { 'E' }, lon.abs()); let f = File::open(dir.join(&name)).ok()?;
            let mut b = Vec::with_capacity(SIDE * SIDE * 2); flate2::read::GzDecoder::new(f).read_to_end(&mut b).ok()?; assert_eq!(b.len(), SIDE * SIDE * 2, "{name} isn't the size it should be");
            Some(((lat, lon), b.chunks_exact(2).map(|c| i16::from_be_bytes([c[0], c[1]])).collect()))
        }).collect())
    }
    pub fn len(&self) -> usize { self.0.len() }
    /// Metres, or None where nobody's said.
    pub fn at(&self, lon: f64, lat: f64) -> Option<f64> {
        let (a, o) = (lat.floor(), lon.floor()); let t = self.0.get(&(a as i32, o as i32))?; let (y, x) = ((1.0 - (lat - a)) * (SIDE - 1) as f64, (lon - o) * (SIDE - 1) as f64);
        let (r, c) = ((y as usize).min(SIDE - 2), (x as usize).min(SIDE - 2)); let (fy, fx) = (y - r as f64, x - c as f64); let mut sum = 0.0; let mut all = 0.0;
        for (dr, dc, w) in [(0, 0, (1.0 - fy) * (1.0 - fx)), (0, 1, (1.0 - fy) * fx), (1, 0, fy * (1.0 - fx)), (1, 1, fy * fx)] { let h = t[(r + dr) * SIDE + c + dc]; if h > -100 { sum += h as f64 * w; all += w; } }
        if all > 0.01 { Some(sum / all) } else { None }
    }
}
