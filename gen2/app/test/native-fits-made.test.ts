// The ten made-up papers of the new Fitness, which the app's own tests draw (ios/Fixtures/papers/paper-fits*.json): each is what a page here may say, and says nothing its own figures don't.
import assert from 'node:assert/strict'; import { readFileSync, writeFileSync } from 'node:fs'; import { after, test } from 'node:test';
import { FITS_MADE, isFits, madeUp } from './native-good.ts'; import { quit } from './fit-made.ts'; import { madeSeven } from './native-seven-made.ts'; import { WORKOUTS, askedIn } from '@inflite/fit'; import type { Fitness, Season, Workout } from '@inflite/contract'; import { minutesShort } from '@inflite/ui/more/written.ts'; import { openOf, opens } from '../src/native/fits-paper.ts'; import { agreed } from '../src/native/fits-shape.ts'; import { fitBits } from '../src/native/fits-week.ts'; import type { Paper } from '../src/native/paper.ts'; import type { FitsLong, FitsParts } from '../src/native/parts-fits.ts';
const page = <K extends FitsParts['k']>(p: Paper, k: K) => p.parts.find((x) => x.k === k) as Extract<FitsParts, { k: K }>;

// (written with WRITE=1, and as they're written otherwise.)
test('each is what the makers make of somebody made up', async () => {
  const all = await madeSeven(); assert.deepEqual(Object.keys(all), FITS_MADE); for (const name of FITS_MADE) { isFits(all[name]!); const file = new URL(`../../ios/Fixtures/papers/paper-${name}.json`, import.meta.url), text = `${JSON.stringify(all[name], null, 1)}\n`; if (process.env.WRITE) writeFileSync(file, text); assert.equal(readFileSync(file, 'utf8'), text, name); }
}); after(quit);
for (const name of FITS_MADE) test(`${name} is what a page may say`, () => { isFits(madeUp(name)); });
test('its strips and its days come to the same, and so do the figures over them on All', () => {
  for (const name of FITS_MADE) { const p = madeUp(name), w = page(p, 'fitsWeek').got; if (!w) continue; const sum = (of: 'was' | 'ahead', n: 0 | 1 | 2) => w.days.reduce((t, d) => t + ((d[of] as FitsLong | undefined)?.[n] ?? 0), 0), strip = (id: string) => w.strips.find((s) => s.id === id)?.value;
    assert.equal(strip('easy'), minutesShort(sum('was', 0)), name); assert.equal(strip('hard'), sum('was', 1) ? minutesShort(sum('was', 1)) : '0 min', name); for (const d of w.days) assert.equal(d.time, d.was || d.ahead ? minutesShort((d.was ?? d.ahead)!.reduce((n, x) => n + x, 0)) : undefined, d.id); assert.ok(page(p, 'fitsAll').got!.week!.end!.startsWith(minutesShort(sum('was', 0) + sum('was', 1) + sum('was', 2))), name); }
});
test('and what each of them is for is on it', () => {
  const is = (name: string) => FITS_MADE.includes(name) ? madeUp(name) : assert.fail(name), ids = (p: Paper, k: FitsParts['k']) => [...page(p, k).now ?? [], ...page(p, k).parts ?? []].map((x) => x.id);
  assert.ok(ids(is('fits-done'), 'fitsAll').includes('did')); assert.equal(page(is('fits-done'), 'fitsAll').got!.next, undefined); assert.equal(page(is('fits-rest'), 'fitsAll').got!.next!.over, 'Tomorrow'); assert.ok(ids(is('fits-ill'), 'fitsAll').includes('off') && ids(is('fits-ill'), 'fitsReady').includes('off:ready'));
  const heart = page(is('fits-noheart'), 'fitsReady'); assert.ok(!heart.got!.nights && !heart.got!.made); assert.deepEqual(heart.now!.map((x) => x.id), ['ask', 'sleep', 'legs', 'mood', 'told']); assert.ok(page(is('fits-nopower'), 'fitsPower').got!.petals.some((x) => x.value === '4:03:15')); assert.equal(page(is('fits-norace'), 'fitsRace').got!.days, undefined);
  // (with no plan, nothing's drawn that's still to come)
  const plain = is('fits-noplan'); for (const x of page(plain, 'fitsShape').got!.spans) { assert.equal(x.now, x.x.length - 1, x.id); if (x.id === '8w') assert.equal(Math.max(...x.tired as number[]), x.tired[0], 'the line that’s highest as it begins'); } const r = page(plain, 'fitsRace').got!; assert.equal(r.now, r.weeks.length - 1); assert.ok(page(plain, 'fitsWeek').got!.days.every((d) => !d.ahead)); assert.ok(!page(plain, 'fitsRide').got!.way);
  assert.ok((is('fits-new').parts as FitsParts[]).every((x) => x.id === 'all' || x.none)); assert.ok((is('fits-half').parts as FitsParts[]).some((x) => x.waits)); assert.equal(is('fits-half').parts[0]!.id, 'offline');
});
test('they say one thing of one day, and draw nothing to come where it can’t be known', () => {
  // (only as far as today: a plan's days and the season's weeks are reckoned differently)
  const each = FITS_MADE.map((name) => [name, madeUp(name)] as const); for (const [name, p] of each) { const days = new Map<string, string>(); for (const s of page(p, 'fitsShape').got?.spans ?? []) s.at.slice(0, s.now + 1).forEach((day, i) => { const is = JSON.stringify([s.fit[i], s.tired[i], s.said[i]]), was = days.get(day); assert.ok(was === undefined || was === is, `${name} ${s.id}, ${day}: ${was} and ${is}`); days.set(day, is); });
    // (what's asked is the whole week's, whatever's been done of it: strength is in neither strip)
    const w = page(p, 'fitsWeek').got, ends = w?.strips.flatMap((s) => s.end ? [s.end.slice(3)] : []) ?? [], mins = (t: string) => Number(/(\d+) h/.exec(t)?.[1] ?? 0) * 60 + Number(/(\d+) min/.exec(t)?.[1] ?? /h (\d+)/.exec(t)?.[1] ?? 0); if (ends.length) assert.equal(ends.reduce((n, t) => n + mins(t), 0) + (name === 'fits-nopower' ? 20 : 0), mins(page(p, 'fitsAll').got!.week!.end!.split(' of ')[1]!), `${name}: ${ends.join(' and ')}`);
    // (a race with no weeks is one whose season isn't in)
    const r = page(p, 'fitsRace').got; if (r?.days && !r.weeks.length) for (const s of page(p, 'fitsShape').got?.spans ?? []) assert.equal(s.now, s.x.length - 1, `${name} ${s.id}`);
    const o = page(p, 'fitsRide').got; if (o && /quickest|quicker/.test(o.text)) for (const s of o.stops ?? []) if (s.gap) assert.match(s.says, /your best before this\./, `${name}: ${s.text}`); }
});
test('and what isn’t so of a page is seen, wherever in it that is', () => {
  const wrong = (what: string, how: (p: Paper) => void) => { const p = madeUp('fits'); how(p); assert.throws(() => isFits(p), { name: 'AssertionError' }, what); };
  wrong('one of them gone', (p) => { p.parts.splice(3, 1); }); wrong('out of order', (p) => { p.parts.reverse(); }); wrong('two things at once', (p) => { page(p, 'fitsPower').waits = true; }); wrong('neither', (p) => { delete page(p, 'fitsRace').got; }); wrong('two buttons that stand out', (p) => { page(p, 'fitsAll').now = [{ id: 'more', k: 'acts', acts: [{ id: 'other', label: 'Go', kind: 'go' }] }]; });
  wrong('a kind there isn’t, inside', (p) => { page(p, 'fitsWeek').parts = [{ id: 'odd', k: 'odd' } as never]; }); wrong('two parts of one name', (p) => { page(p, 'fitsWeek').now = [{ id: 'lately', k: 'say', text: 'Again' }]; }); wrong('two presses of one name', (p) => { page(p, 'fitsWeek').now = [{ id: 'to:it', k: 'acts', acts: [{ id: 'add', label: 'Again' }] }]; }); wrong('and a row’s', (p) => { page(p, 'fitsReady').now = [{ id: 'rows', k: 'list', rows: [{ id: 'x', title: 'Ill', press: 'ill' }] }]; }); wrong('nowhere', (p) => { page(p, 'fitsRide').got!.href = 'https://example.com'; });
  wrong('82 of something else', (p) => { page(p, 'fitsReady').got!.made!.items[2]!.got--; }); wrong('a day too few', (p) => { page(p, 'fitsWeek').got!.days.pop(); }); wrong('lists that don’t run together', (p) => { page(p, 'fitsShape').got!.spans[1]!.tired.pop(); }); wrong('a tenth too fine', (p) => { page(p, 'fitsShape').got!.spans[0]!.fit[3] = 34.912; }); wrong('past the most it could be', (p) => { page(p, 'fitsPower').got!.petals[0]!.at = 1.02; }); wrong('a week left out', (p) => { page(p, 'fitsRace').got!.weeks.splice(4, 1); }); wrong('off the road', (p) => { page(p, 'fitsRide').got!.stops!.at(-1)!.at = 240; }); wrong('too much of it', (p) => { page(p, 'fitsRide').got!.text = 'x'.repeat(20_000); });
});
test('a session’s bars are coloured as its minutes are counted', () => {
  const n = { ftp: 250, run: 300, swim: 100 }; for (const w of WORKOUTS as Workout[]) { const bits = fitBits(w, n, 200), is = askedIn(w, n), of = (some: (zone: number) => boolean) => bits.filter((b) => some(b[2])).reduce((t, b) => t + b[0], 0), near = (a: number, b: number) => assert.ok(Math.abs(a - b) < .2, `${w.id}: ${a} and ${b}`);
    if (w.sport === 'strength') { assert.deepEqual(bits, []); continue; } near(of((z) => z >= 4), is.hard); near(of((z) => z > 0 && z < 4), is.easy); near(of((z) => z === 0), is.plain); }
});
test('nothing that’s still to come is drawn without a plan they made, or from a guess', () => {
  const f = (is: string) => ({ settings: { plan: { is } } }) as Fitness, s = (guessed: boolean) => ({ guessed }) as Season; assert.deepEqual([agreed(f('rhythm'), s(false)), agreed(f('rhythm'), s(true)), agreed(f('none'), s(false)), agreed(f('rhythm'), null)], [true, false, false, false]);
});
test('which page is open is kept for the one whose it is', () => { assert.equal(openOf('ada'), 'all'); opens('ada', 'ride'); assert.equal(openOf('ada'), 'ride'); assert.equal(openOf('jo'), 'all'); });
