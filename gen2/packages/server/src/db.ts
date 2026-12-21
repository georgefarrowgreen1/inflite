export const ms = (t: string | Date) => +new Date(t);
export const iso = (t: number) => new Date(t).toISOString();
export const isoOr = (t: number | null | undefined) => t === null || t === undefined ? undefined : iso(t);
/** D1 takes 100 bound values in a statement: lists longer than this go in turns. */
export function* chunks<T>(all: T[], n = 90) { for (let i = 0; i < all.length; i += n) yield all.slice(i, i + n); }
export const marks = (n: number, from = 1) => Array.from({ length: n }, (_, i) => `?${i + from}`).join(', ');
/** Several statements as one: all of them happen or none do. */
export const together = (db: D1Database, all: (D1PreparedStatement | null | undefined | false)[]) => db.batch(all.filter((x): x is D1PreparedStatement => !!x));
/** A cursor for paging: opaque to callers. */
export const cursorOf = (...v: (string | number)[]) => btoa(encodeURIComponent(JSON.stringify(v))).replaceAll('=', '');
export function readCursor(c: string | undefined): (string | number)[] | null { if (!c) return null; try { const v = JSON.parse(decodeURIComponent(atob(c))); return Array.isArray(v) ? v : null; } catch { return null; } }
