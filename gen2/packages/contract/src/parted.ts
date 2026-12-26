// What's left of a plan's steps when some are left out of it. Core and the app's own page go by the same. Pure.
type Ties = { links?: readonly string[] | null; data?: object | null };
/** What a plan would have added, were it not for the steps left out of it. */
export const unmade = (steps: readonly { id: string; do: string; item?: { id?: string } }[], off: readonly string[]): string[] => steps.flatMap((s) => s.do === 'create' && s.item?.id && off.includes(s.id) ? [s.item.id] : []);
/** A step with nothing in it pointing at things that won't be there: a ride is still a ride without the route that was left out. The same step when nothing did. */
export function parted<S extends { do: string; say: string; item?: object; patch?: object }>(s: S, ids: readonly string[]): S {
  const on = (s.do === 'create' ? s.item : s.do === 'change' ? s.patch : undefined) as Ties | undefined; if (!on || !ids.length) return s; let cut = false;
  const less = (v: unknown): unknown => { if (typeof v === 'string' && ids.includes(v)) { cut = true; return undefined; } if (!Array.isArray(v) || !v.some((x) => ids.includes(x as string))) return v; cut = true; return v.filter((x) => !ids.includes(x as string)); };
  const links = less(on.links), data = on.data && Object.fromEntries(Object.entries(on.data).flatMap(([k, v]) => { const x = less(v); return x === undefined && v !== undefined ? [] : [[k, x]]; })); if (!cut) return s;
  // (nor does its sentence name the route)
  const say = 'route' in (on.data ?? {}) && !('route' in (data ?? {})) ? s.say.replace(/ With: route “[^“”]*”\.|route “[^“”]*”, |, route “[^“”]*”/, '') : s.say;
  return { ...s, say, [s.do === 'create' ? 'item' : 'patch']: { ...on, ...(on.links ? { links } : {}), ...(on.data ? { data } : {}) } };
}
