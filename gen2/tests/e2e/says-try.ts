// One piece of says-ways.ts, tried on the real services: a test for each way of writing, in order. After each, for all five people, every answer that's
// different has to have been spoken for. At the end it prints what was tried, and what went out when nobody's answers were any different.
import { after, before, describe, test } from 'node:test'; import assert from 'node:assert/strict';
import { household } from './says-home.ts'; import { BY_ITSELF, PIECES, WAYS, type World } from './says-ways.ts';

export const tries = (piece: keyof typeof PIECES) => describe(piece, () => {
  let x: World, stop: (() => Promise<void>) | undefined; const did: string[] = [], alarms: string[] = [], names = Object.entries(PIECES[piece]);
  before(async () => { ({ x, stop } = await household()); }, { timeout: 240_000 });
  after(async () => { console.log(`${piece}: ${did.length} ways of writing tried, and ${x?.w.reads ?? 0} answers read.\n${did.join('\n')}\n${alarms.length ? `Said when none of the trusted answers was any different (it may be about one that always asks), each a look for nothing: ${alarms.join('; ')}.` : 'Nothing was said for nothing.'}`); await stop?.(); });
  for (const [name, way] of names) if ('do' in way) test(name, { timeout: 90_000 }, async () => {
    const s = await x.w.step(name, () => way.do(x), { still: way.still }), said = s.said.map((y) => `${y.who}: ${[...new Set(y.notes)].join(', ')}`).join('; ') || 'nothing said'; did.push(`  ${name}: ${s.changed.length} different, ${said}`); if (s.alarm) alarms.push(`${name} (${said})`);
    assert.deepEqual(s.unsaid.map((u) => `${u.who} would go on being shown ${u.path} as it was: ${u.where} [${u.heard.join(', ')}]`), [], 'a change that isn’t said: touch what it’s about where it’s written, or add the kind to the table in packages/client/src/trust.ts');
    if (BY_ITSELF.includes(name)) assert.deepEqual(s.said, [], 'it does this by itself, and there was nothing to do');
  });
});
/** Every way in is a route, and every route that writes has a line. */
export const decided = (): string[] => Object.values(WAYS).flatMap((w) => 'of' in w && !(w.of in WAYS && 'do' in WAYS[w.of]!) ? [w.of] : []);
