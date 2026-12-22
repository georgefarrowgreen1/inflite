/** Round numbers from under the lowest to over the highest, for the side of a chart: two to six of them. */
export function scaleOf(values: number[], o: { zero?: boolean; least?: number } = {}): number[] {
  const lo = o.zero ? 0 : Math.min(...values), hi = Math.max(...values, lo + (o.least ?? 1)), rough = (hi - lo) / 3, ten = 10 ** Math.floor(Math.log10(rough)), step = [1, 2, 5, 10].map((n) => n * ten).find((n) => n >= rough - 1e-9)!, out: number[] = [];
  for (let v = Math.floor(lo / step + 1e-9) * step; ; v += step) { out.push(Number(v.toPrecision(10))); if (v >= hi - 1e-9) return out; }
}
