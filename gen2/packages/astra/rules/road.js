// A private road of someone's own, before it's kept: a shape from where it starts, and nothing that says where that is.
export const maxRoadBytes = 4 * 1024 * 1024;
export function valid(road) {
  if (!road || !Array.isArray(road.line) || typeof road.flat !== "boolean" ||
      Object.keys(road).some(k => !["line", "flat", "surface"].includes(k)) ||
      (Object.hasOwn(road, "surface") && !["Gravel", "Asphalt"].includes(road.surface))) return false;
  const points = road.line;
  if (points.length < 2 || points.length > 100102 || points[0]?.[0] !== 0 || points[0]?.[2] !== 0) return false;
  // x and z are offsets in metres from the start. y is elevation. Preserve
  // the original precision so importing the backup yields the same course id.
  return points.every(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)
    && Math.abs(p[0]) <= 501000 && Math.abs(p[2]) <= 501000 && p[1] >= -500 && p[1] <= 10000);
}
