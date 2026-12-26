// InFlite's side of Astra, played: what core keeps, with the same versions and refusals, and any answer lost on its way back.
import { CallFailed, type Call } from '@inflite/client'; import { validBook } from '@inflite/astra/rules/book.js'; import { validSetup, type Setup } from '@inflite/astra/rules/identity.js'; import { astraCourses } from '@inflite/astra/rules/courses.js';
import { memoryAstra, mineOf, type AstraDb } from '../src/screens/astra/db.ts'; import { keeper } from '../src/screens/astra/kept.ts';

export const NOW = Date.parse('2026-10-12T09:00:00Z'), kit = (n: number): Setup => ({ kit: [n, 0, 0, 0, 0, 0, 0, 0], style: {}, psi: 0, bike: 8, position: 'hoods', slots: [null, null, null] });
const sha = async (t: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map((x) => x.toString(16).padStart(2, '0')).join('');
export function there(since = '2026-10-01T00:00:00.000Z') {
  const kept: Record<string, { version: number; text: string }> = {}, times = new Map<string, { seconds: number; trace: [number, number][]; made: string }>(), t = { since, home: 'here' as 'here' | 'older', kept, times, road: { version: 0, text: null as string | null }, asked: [] as string[], /** the answer to this many writes is lost, though each was done */ lose: 0, away: null as null | 'offline' | 'signed_out', body: (what: string) => JSON.parse(kept[what]?.text ?? 'null') as any };
  const views: Record<string, (a: any) => unknown> = {
    'astra.home': async () => ({ home: t.home, since: t.since, kept: Object.entries(kept).map(([what, k]) => ({ what, version: k.version })), road: t.road.text ? { version: t.road.version, size: 1, hash: await sha(t.road.text) } : null, times: [...times].map(([course, x]) => ({ course, seconds: x.seconds, scope: 'me', made: x.made })), events: [] }),
    'astra.kept': ({ params }) => ({ version: kept[params.what]?.version ?? 0, body: t.body(params.what) }),
    'astra.keep': ({ params: { what }, body: { version, body } }) => { if (!(what === 'garage' ? validSetup(body) : validBook(body))) throw new CallFailed('bad_request'); const was = kept[what]?.version ?? 0; if (was !== version) throw new CallFailed('changed_elsewhere', undefined, { current: was }); kept[what] = { version: was + 1, text: JSON.stringify(body) }; return { version: was + 1 }; },
    'astra.time': ({ params: { course }, body: { trace } }) => { const seconds = trace.at(-1)[0] / 10, was = times.get(course); if (Math.abs(trace.at(-1)[1] - astraCourses[course]!) > 2) throw new CallFailed('bad_request'); if (!was || seconds < was.seconds) times.set(course, { seconds, trace, made: new Date(NOW).toISOString() }); return { best: times.get(course)!.trace === trace, seconds: times.get(course)!.seconds }; },
    'astra.ghost': ({ params: { course } }) => { const x = times.get(course); if (!x) throw new CallFailed('not_found'); return { name: 'Maya', seconds: x.seconds, trace: x.trace }; },
    'astra.road': () => new Response(new Blob([t.road.text!]).stream().pipeThrough(new CompressionStream('gzip'))),
    'astra.road.keep': async ({ query: { version }, body }) => { if (version !== t.road.version) throw new CallFailed('changed_elsewhere', undefined, { current: t.road.version }); t.road = { version: version + 1, text: await new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream('gzip'))).text() }; return { version: version + 1 }; },
    'astra.road.drop': ({ query: { version } }) => { if (version !== t.road.version) throw new CallFailed('changed_elsewhere', undefined, { current: t.road.version }); t.road = { version: version + 1, text: null }; return { version: version + 1 }; },
  };
  const call = (async (name: string, a: unknown = {}) => { t.asked.push(name); if (t.away) throw new CallFailed(t.away); const r = await views[name]!(structuredClone(a)); if (t.lose && /keep|time$|drop/.test(name)) { t.lose--; throw new CallFailed('offline'); } return r instanceof Response ? r : structuredClone(r); }) as unknown as Call;
  return Object.assign(t, { call });
}
/** One of Maya's devices. `riding`: a ride's open on it. */
export async function device(t: ReturnType<typeof there>, account = 'acc_maya', db: AstraDb = { ...memoryAstra(), lasting: true }) {
  const mine = await mineOf(db, account), d = { riding: false }, k = keeper({ mine, call: t.call, now: () => NOW, riding: async () => d.riding }); return Object.assign(d, { db, mine, k });
}
export type Device = Awaited<ReturnType<typeof device>>;
/** What the engine does to its book after a ride. */
export async function rides(d: Device, metres: number, start: number, more: object = {}): Promise<void> {
  const s = d.k.store(), key = ['astra', d.mine.account] as const, b = await s.get(key), y = b.years ??= {}, l = y[2026] ??= { metres: 0, seconds: 0, ascent: 0, longest: 0, rides: 0, days: [], regions: [], roads: [], peaks: [] };
  b.distance += metres; b.gain += 10; b.rides++; l.metres += metres; l.rides++; l.longest = Math.max(l.longest, metres); s.counts(start); await s.put(key, Object.assign(b, more));
}
