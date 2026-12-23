// Shared calculations for generated routes. No sample catalog, network or account state.
const MAX_POINTS = 12e3;
const pointOK = (p) => Array.isArray(p) && p.length >= 2 && typeof p[0] === "number" && typeof p[1] === "number" && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) < 85;
function metresBetween(a, b) {
  const r = Math.PI / 180, dlat = (b[1] - a[1]) * r, dlon = (b[0] - a[0]) * r;
  const q = Math.sin(dlat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dlon / 2) ** 2;
  return 12742e3 * Math.atan2(Math.sqrt(q), Math.sqrt(Math.max(0, 1 - q)));
}
const shapes = /* @__PURE__ */ new WeakMap();
function geometry(route) {
  if (shapes.has(route)) return shapes.get(route);
  const coords = route.coords, distances = [0];
  for (let i = 1; i < coords.length; i++) distances.push(distances.at(-1) + metresBetween(coords[i - 1], coords[i]));
  const lat = coords.reduce((s, c) => s + c[1], 0) / coords.length * Math.PI / 180;
  const xs = coords.map((c) => ((c[0] - route.start[0] + 540) % 360 - 180) * Math.cos(lat)), ys = coords.map((c) => -c[1]);
  const minX = Math.min(...xs), minY = Math.min(...ys), dx = Math.max(...xs) - minX, dy = Math.max(...ys) - minY, scale = 264 / Math.max(dx, dy, 1e-9), ox = (300 - dx * scale) / 2, oy = (300 - dy * scale) / 2;
  const positions = xs.map((x, i) => [ox + (x - minX) * scale, oy + (ys[i] - minY) * scale]);
  const out = { coords, distances, positions, path: positions.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join(""), metres: distances.at(-1) };
  shapes.set(route, out);
  return out;
}
export { MAX_POINTS, geometry, metresBetween, pointOK };

// A point at a fraction of travelled distance, including courses that cross the date line.
export function routePoint(track, fraction) {
  const { coords, distances, metres } = track;
  if (fraction === 0) return coords[0];
  if (fraction === 1) return coords.at(-1);
  const target = metres * fraction;
  const index = distances.findIndex(distance => distance >= target);
  const [fromLon, fromLat] = coords[index - 1], [toLon, toLat] = coords[index];
  const step = (target - distances[index - 1]) / (distances[index] - distances[index - 1]);
  const deltaLon = (toLon - fromLon + 540) % 360 - 180;
  return [(fromLon + deltaLon * step + 540) % 360 - 180, fromLat + (toLat - fromLat) * step];
}

// Split the least representative stretch first. Send only coarse forecast cells.
export function forecastLocations(track) {
  const fractions = [0, 0.5, 1];
  const point = (f) => routePoint(track, f);
  const distance = (p, q) => {
    const x = (((p[0] - q[0] + 540) % 360) - 180) * Math.cos(((p[1] + q[1]) * Math.PI) / 360);
    return 111195 * Math.hypot(x, p[1] - q[1]);
  };
  while (fractions.length < 9) {
    let best = 1,
      insert = 0,
      at = 0;
    for (let i = 1; i < fractions.length; i++) {
      const lo = fractions[i - 1],
        hi = fractions[i],
        a = point(lo),
        b = point(hi);
      for (const part of [0.25, 0.5, 0.75]) {
        const f = lo + part * (hi - lo);
        const chord = [a[0] + (((b[0] - a[0] + 540) % 360) - 180) * part, a[1] + (b[1] - a[1]) * part];
        const score = Math.max(distance(point(f), chord) / 1200, part === 0.5 ? ((hi - lo) * track.metres) / 12000 : 0);
        if (score > best) {
          best = score;
          insert = i;
          at = f;
        }
      }
    }
    if (!insert) break;
    fractions.splice(insert, 0, at);
  }
  const points = fractions.map((f) =>
    point(f)
      .slice(0, 2)
      .map((n) => Number(n.toFixed(2))),
  );
  return fractions.length === 3 ? { points } : { points, fractions };
}
