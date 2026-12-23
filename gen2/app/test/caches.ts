// A browser's caches, pretend: enough of them for the worker and for what's kept in one.
export const had = new Map<string, Map<string, Response>>();
const at = (r: string | { url: string }) => new URL(typeof r === 'string' ? r : r.url, 'https://2.inflite.ai').href;
const cache = (m: Map<string, Response>) => ({ match: async (r: string) => m.get(at(r))?.clone(), put: async (r: string, a: Response) => { m.set(at(r), a.clone()); }, delete: async (r: string | { url: string }) => m.delete(at(r)), keys: async () => [...m.keys()].map((url) => ({ url })) });
export const caches = {
  open: async (n: string) => { let m = had.get(n); if (!m) had.set(n, m = new Map()); return cache(m); }, has: async (n: string) => had.has(n), delete: async (n: string) => had.delete(n), keys: async () => [...had.keys()],
  match: async (r: string, o: { cacheName?: string } = {}) => { for (const [n, m] of had) if (!o.cacheName || o.cacheName === n) { const a = m.get(at(r)); if (a) return a.clone(); } return undefined; },
};
