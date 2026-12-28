/** Round numbers from under the lowest to over the highest, for the side of a chart: two to six of them. With `zero`, nought is always among them. */
export function scaleOf(values: number[], o: { zero?: boolean; least?: number } = {}): number[] {
  const lo = o.zero ? Math.min(0, ...values) : Math.min(...values), hi = Math.max(...values, ...(o.zero ? [0] : []), lo + (o.least ?? 1)), rough = (hi - lo) / 3, ten = 10 ** Math.floor(Math.log10(rough)), step = [1, 2, 5, 10].map((n) => n * ten).find((n) => n >= rough - 1e-9)!, out: number[] = [];
  // (counted in steps, not added up: a tenth at a time never quite comes back to nought)
  if (!(step > 0 && Number.isFinite(lo) && Number.isFinite(hi))) return [lo, hi];
  for (let k = Math.floor(lo / step + 1e-9); ; k++) { const v = Number((k * step).toPrecision(10)) || 0; out.push(v); if (v >= hi - 1e-9 || out.length > 200) return out; }
}
