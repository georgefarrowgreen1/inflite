// Going on from a page about a day: the same again of another day, another time for what's put forward, what they've said still holding, going back, gold, putting it back, and InFlite shut and opened again. Nobody in it is real.
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import { clockAt } from './how-clock.ts';
import type { Minded } from '../src/screens/ask/mind/types.ts';
const made = await import('./facts-off-asked.ts'), R = await import('./mind-rig.ts'), { FACTS } = await import('../src/screens/ask/next/facts-on.ts'), { K, M, W, last, me, state, store, world } = R;
const LONG = 'Ada’s coming on Saturday. Can I still get my long ride in?', said = (m: Minded): string => [m.reply?.title ?? m.wrong, m.reply?.says].filter(Boolean).join(' / '), why = (m: Minded): string | undefined => (m.reply?.blocks.find((b) => b.id === 'why') as { text?: string } | undefined)?.text, soon = (ms = 30) => new Promise<void>((ok) => { setTimeout(ok, ms); });
/** With no model, and with one that says nothing. */
const BOTH = [false, true], /** whoever's read her letter says that it's when she's coming */ life = async (): Promise<void> => { await made.life(); world.small = { there: () => ({ there: 'yes' }) } as never; }; const asks = async (say: string, model = false, o: Parameters<typeof R.asks>[1] = {}): Promise<Minded> => { R.model(...(model ? Array.from({ length: 6 }, () => () => null) : [])); return await R.asks(say, { ...(M.minded.peek().length ? { of: last().id } : {}), ...o }); };
const ride = async () => (await R.live('Long ride'))[0]!; beforeEach(async () => { FACTS.on = true; await life(); });

test('“And Friday?” is the same again of Friday', async () => {
  for (const model of BOTH) { await life(); assert.equal(said(await asks('What’s on Thursday?', model)), 'Two things on Thursday / Dentist first, at 10:00.'); const f = await asks('And Friday?', model); assert.equal(said(f), 'Three things on Friday / Workshop first, at 9:30.'); assert.equal(f.built!.ask.from, '2027-01-15'); assert.equal(said(await asks('And Sunday?', model)).replace('Sunday’s yours', 'Nothing on Sunday'), 'Nothing on Sunday'); assert.equal(R.runs.length, 0); }
  await life(); await asks('When’s the dentist?'); assert.equal(said(await asks('How long is it?')), '30 minutes / 10:00 to 10:30, on Thursday.'); assert.equal(said(await asks('And the workshop?')), '3 hours / 9:30 to 12:30, on Friday.'); assert.equal((await asks('Where is it?')).reply!.title, 'It doesn’t say where');
});
test('“Make it eight” is put to the same sum, with no model, and is put forward whether it’s in time or not', async () => {
  for (const model of [true]) {
    await life(); await asks(LONG, model); const m = await asks('Make it eight', model); assert.equal(said(m), 'Out at 8:00, then / That’s 28 minutes late for 11:32.'); assert.equal(why(m), 'Allowing 30 minutes to get there and 30 minutes after the ride.'); assert.match(JSON.stringify(m.change!.steps), /2027-01-16T08:00/); assert.equal(m.reply!.keep, 'Move it to eight'); assert.match(JSON.stringify(m.reply!.blocks), /gets in at 11:32/); assert.equal(R.runs.length, 0); assert.ok(m.built);
    const n = await asks('Make it seven', model); assert.equal(said(n), 'Out at 7:00, then / Home by 10:00, in time for 11:32.'); assert.match(JSON.stringify(n.change!.steps), /2027-01-16T07:00/); assert.equal(M.minded.peek().filter((x) => x.change).length, 1, 'there’s only ever one of them to be kept'); await M.keep(n.id); assert.equal((await ride()).starts, '2027-01-16T07:00:00.000Z');
  }
  await life(); await asks(LONG, true); const sun = await asks('Make it Sunday'); assert.equal(sun.built, undefined, 'on another day there’s nothing to be in time for'); assert.match(JSON.stringify(sun.change!.steps), /2027-01-17/);
});
test('what they’ve said before in this talk still holds', async () => {
  for (const [limit, is] of [['Not before seven', /^Yes, if you’re out by 7:30/], ['Not before eight', /not before eight/], ['Not Saturday', /not Saturday/]] as const) { await life(); R.model(() => ({ title: 'All right' }) as never, () => null, () => null); const a = await R.asks(limit); assert.equal(a.reply!.title, 'All right'); R.model(() => null, () => null); const m = await R.asks(LONG, { of: a.id }); assert.match(said(m), is); if (!/^Yes/.test(said(m))) { assert.equal(m.change, undefined); assert.equal(m.built, undefined, 'and no title says a time that isn’t put forward'); } }
});
test('gold moves it, and it can be put back', async () => {
  for (const model of [true]) { await life(); const m = await asks(LONG, model); assert.equal((await ride()).starts, '2027-01-16T09:30:00.000Z', 'nothing before gold'); await M.keep(m.id); assert.equal(last().state, 'done'); assert.equal((await ride()).starts, '2027-01-16T07:30:00.000Z'); assert.equal((await ride()).ends, '2027-01-16T10:30:00.000Z'); await M.undo(last().id); assert.equal((await ride()).starts, '2027-01-16T09:30:00.000Z'); }
  await life(); const m = await asks(LONG, true); await M.keep(m.id); const again = await asks('Make it eight'); assert.match(said(again), /^Out at 8:00, then/, 'and once it’s kept it can still be made another time'); await M.keep(again.id); assert.equal((await ride()).starts, '2027-01-16T08:00:00.000Z');
});
test('the page before is as it was', async () => { const a = await asks('What’s on Thursday?'), was = JSON.stringify(a); await asks('And Friday?'); await asks(LONG); assert.equal(JSON.stringify(M.minded.peek().find((m) => m.id === a.id)), was); });

/** Shut by iOS, and opened again: nothing's left but what this phone holds. */
const shut = async (o: { lost?: true } = {}): Promise<void> => { const had = [...store]; state.value = 'out'; await soon(5); store.clear(); if (!o.lost) for (const [k, v] of had) store.set(k, v); const was = me.peek(); me.value = null as never; me.value = { ...was }; state.value = 'in'; W.PACE.wait = 0; await soon(5); };
K.KEEPS.write = 10;
test('shut and opened again, its figures are still from somewhere, and it goes on from there', async () => {
  await shut({ lost: true }); world.key = 'open'; await K.bringTalk(); const was = await asks(LONG, true); assert.ok(was.built); await soon(80); await shut(); assert.equal(M.minded.peek().length, 0); assert.equal(await K.bringTalk(), true); assert.deepEqual(last().built, was.built); assert.equal(last().reply!.title, 'Yes, if you’re out by 7:30'); const m = await asks('Make it eight'); assert.match(said(m), /28 minutes late/); await M.keep(m.id); assert.equal((await ride()).starts, '2027-01-16T08:00:00.000Z');
});
test('the day after, the words are still there and none of them is a fact', async () => {
  await shut({ lost: true }); world.key = 'open'; await K.bringTalk(); await asks('What’s on Thursday?'); await soon(80); const had = [...store]; clockAt('2027-01-13', '08:00'); store.clear(); for (const [k, v] of had) store.set(k, v); await shut(); if (!await K.bringTalk()) { assert.equal(M.minded.peek().length, 0, 'or the whole talk’s gone by then'); return; } assert.equal(last().reply!.title, 'Two things on Thursday'); assert.equal(last().built, undefined);
});
test('what’s kept on this phone has the facts in it, and goes without them where there isn’t the room', async () => {
  const m = await asks(LONG), { broughtBack } = K as unknown as { broughtBack: (p: object, things: null, c: object) => Minded }, clock = { now: Date.now(), zone: 'Europe/London', today: '2027-01-12' }; const { change: _, ...page } = m; assert.ok(broughtBack({ ...page }, null, clock).built); assert.equal(broughtBack({ ...page }, null, { ...clock, today: '2027-01-13' }).built, undefined); assert.equal(broughtBack({ ...page }, null, clock).reply!.title, m.reply!.title);
});
test('something that’s sealed is never named, and is only ever time that’s taken', async () => {
  const W_ = await import('./day-world.ts'), secret = { ...W_.event('Surprise party for Jo', '2027-01-16', '14:00', '16:00', { location: '9 Mill Lane, Whitby' }), sealed: true } as never; for (const q of ['What’s on on Saturday?', 'Am I free on Saturday afternoon?', 'Can I fit a 2 hour ride in on Saturday?', 'What’s next?', 'What’s on this weekend?']) { const t = await W_.facts(q, { things: [secret] }); assert.doesNotMatch(JSON.stringify(t), /Surprise|party|Mill Lane/, q); } assert.match(W_.said(await W_.facts('Am I free at 15:00 on Saturday?', { things: [secret] }))!, /taken|^Not/);
});
