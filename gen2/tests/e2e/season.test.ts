// The season in a real browser, with InFlite's answers pretended: the year at every size, trying things on it, and being ill, hurt or away.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import type { Browser } from 'playwright'; import type { Fitness, Stretch } from '@inflite/contract'; import { launch } from '../../tools/browser.mjs'; import { look } from '../../tools/shots.mjs';
import { TODAY, fitness, made, never, no, on, open, today, usual, type Made, type Says, type Seen } from './fit-pretend.ts'; import { season } from '../../app/test/fit-answers.ts';

let b: Browser, m: Made; const out = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'season-'));
before(async () => { [b, m] = await Promise.all([launch(), made()]); }, { timeout: 60_000 }); after(async () => { await b?.close(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });
const main = (x: Seen) => x.p.getByRole('main'), sheet = (x: Seen) => x.p.getByRole('dialog'), sent = (x: Seen, name: string) => x.asked.filter((a) => a.name === name).map((a) => a.body as Record<string, unknown>), says = (t: object, over: object = {}): Says => { const f = usual()['fitness.get'] as Fitness; return { 'fitness.get': { ...f, ...over, today: { ...f.today, ...t } } }; };
async function until<T>(f: () => T, good: (x: T) => boolean): Promise<T> { for (const end = Date.now() + 6000; Date.now() < end && !good(f());) await new Promise((r) => setTimeout(r, 60)); const x = f(); assert.ok(good(x), JSON.stringify(x)?.slice(0, 400)); return x; }
const knee: Stretch = { id: 'brk_knee', revision: 4, kind: 'hurt', from: on(-2), asks: TODAY, name: 'Knee', sports: ['run'] };

const STATES: [name: string, path: string, says: Says, words: (string | RegExp)[]][] = [
  ['year', '/fitness/season', {}, ['You’re on time, and still building.', 'Lisbon, for a week', 'The big one. Twelve lighter days first', '6 h 44 this week', 'What if?']],
  ['nothing-yet', '/fitness/season', { 'season.get': { season: { ...season, races: [], breaks: [], past: [], guessed: true } } }, ['Nothing yet', 'fitness, as a first guess']],
  ['late', '/fitness/season', { 'season.get': never }, []], ['broken', '/fitness/season', { 'season.get': no(500, 'broken') }, ['Your season couldn’t be opened', 'Try again']],
  ['what-if', '/fitness/season/what-if', {}, ['You’d still make it', 'Your season as it is now', 'How much does it matter?', 'Then four easy days, and back into it from there']],
  ['one-more', '/fitness/season/what-if?do=day', {}, ['You’d still make it', 'Make it real']], ['cant-try', '/fitness/season/what-if?do=break', { 'season.try': no(500, 'broken') }, ['Something went wrong here.']],
  ['eased', '/fitness', says({ session: { ...today, is: { ...today.is, hard: false }, eased: { was: 'Threshold, 3 by 10', say: 'Threshold is an easy hour today: you slept badly.' } } }), ['Go easy', 'Do the hard one', /^Threshold, 3 by 10 moves to /]],
  ['ill', '/fitness', says({ session: null, off: { id: 'brk_ill', revision: 1, kind: 'ill', from: on(-1), worse: true } }), ['Rest', 'Get better first. Your plan waits for you.', 'You’re ill, since Monday', 'I’m better']],
  ['cold', '/fitness', says({ session: null, off: { id: 'brk_ill', revision: 1, kind: 'ill', from: on(-3), asks: on(-1) } }), ['How are you now?', 'I’m better', 'Still ill', 'It’s got worse']],
  ['race-ill', '/fitness', says({ session: null, off: { id: 'brk_ill', revision: 1, kind: 'ill', from: on(-1), worse: true } }, { race: { id: 'rac_1', name: 'Hills of the south', day: TODAY, days: 0 } }), ['Rest', 'Don’t race while you’re ill. There’ll be another one.', 'Not Hills of the south, this time']],
  ['race-day', '/fitness', says({ session: null }, { race: { id: 'rac_1', name: 'Hills of the south', day: TODAY, days: 0 } }), ['Race day', 'Record it']],
];
for (const [name, path, over, words] of STATES) test(`${name}: what it says, and how it looks`, { timeout: 60_000 }, async () => {
  const x = await open(b, m, path, over); try { for (const w of words) await x.p.getByText(w).first().waitFor(); if (!words.length) await x.p.waitForTimeout(400); assert.deepEqual((await look(x.p, `season-${name}`, out, { big: true })).filter((w: string) => words.length || !/still loading/.test(w)), []); assert.deepEqual(x.errors, []); } finally { await x.close(); }
});
test('what’s tried is asked once they’ve stopped, changes nothing, and is made real as it was asked', { timeout: 60_000 }, async () => {
  const x = await open(b, m, '/fitness/season/what-if', { 'races.set': (_: URL, body: object) => ({ race: { id: 'rac_new', item: null, revision: 1, when: { state: 'ahead', days: 90 }, ...body }, journal: 'jrn_race' }) }, { phone: true }); try {
    await x.p.getByRole('heading', { name: 'You’d still make it' }).waitFor(); const n = sent(x, 'season.try').length; await main(x).getByLabel('What’s it called?').pressSequentially('Coast 100', { delay: 25 }); await until(() => sent(x, 'season.try').at(-1)?.name, (v) => v === 'Coast 100'); assert.ok(sent(x, 'season.try').length <= n + 3, `asked ${sent(x, 'season.try').length - n} times for nine letters`);
    await main(x).getByRole('radio', { name: 'For fun' }).click(); await until(() => sent(x, 'season.try').at(-1)?.matters, (v) => v === 'fun'); assert.equal(sent(x, 'races.set').length, 0); await main(x).getByLabel('Day', { exact: true }).fill('2026-12-01'); await main(x).getByText('Choose a day that’s still to come.').waitFor(); assert.equal(await main(x).getByRole('button', { name: 'Make it real' }).isDisabled(), true); await main(x).getByLabel('Day', { exact: true }).fill('2027-04-17');
    const real = main(x).getByRole('button', { name: 'Make it real' }); await x.p.waitForFunction(() => ![...document.querySelectorAll('button')].find((e) => e.textContent === 'Make it real')?.disabled); await real.click(); await x.p.waitForURL('**/fitness/season'); const [body] = sent(x, 'races.set'); assert.deepEqual([body!.name, body!.day, body!.matters, body!.kind], ['Coast 100', '2027-04-17', 'fun', 'sportive']); await x.p.getByText('Your season’s changed. “Coast 100” is in it').first().waitFor(); await x.p.getByRole('button', { name: 'Undo', exact: true }).first().waitFor(); assert.deepEqual(x.errors, []);
  } finally { await x.close(); }
});
test('losing a week and a day more are tried too, each with only what it needs', { timeout: 60_000 }, async () => {
  const x = await open(b, m, '/fitness/season/what-if'); try {
    await main(x).getByRole('radio', { name: 'Lose a week' }).click(); await until(() => sent(x, 'season.try').at(-1), (v) => v?.do === 'break' && v.share === 0); await main(x).getByLabel('Until', { exact: true }).fill('2026-12-30'); await main(x).getByText('It ends before it begins. Choose a later day.').waitFor(); await main(x).getByRole('radio', { name: 'One more day' }).click(); await until(() => sent(x, 'season.try').at(-1), (v) => JSON.stringify(v) === '{"do":"day"}'); assert.equal(await main(x).getByRole('textbox').count(), 0); await main(x).getByRole('link', { name: 'Leave it' }).click(); await x.p.waitForURL('**/fitness/season'); assert.equal(x.asked.filter((a) => ['breaks.set', 'races.set', 'fitness.set'].includes(a.name)).length, 0); assert.deepEqual(x.errors, []);
  } finally { await x.close(); }
});
test('what hurts and how bad it is are said, with what it does and who to see', { timeout: 60_000 }, async () => {
  const x = await open(b, m, '/fitness', says({}, { settings: { ...fitness.settings, run: true } })); try {
    await main(x).getByRole('button', { name: 'Something hurts' }).click(); const go = sheet(x).getByRole('button', { name: /my plan$/ }); assert.equal(await go.isDisabled(), true); await sheet(x).getByRole('radio', { name: 'Knee' }).click(); await sheet(x).getByRole('radio', { name: 'I notice it' }).click(); await sheet(x).getByText('Short, easy runs until Friday').waitFor(); await sheet(x).getByRole('radio', { name: 'I can’t put weight on it' }).click(); await sheet(x).getByText('NHS 111 can tell you where to go.', { exact: false }).waitFor(); assert.equal(await sheet(x).getByText('is still on time.', { exact: false }).count(), 0, 'nobody knows yet what it costs'); assert.deepEqual(await look(x.p, 'season-hurt', out), []);
    await sheet(x).getByRole('button', { name: 'Hold my plan' }).click(); await sheet(x).waitFor({ state: 'detached' }); assert.deepEqual(sent(x, 'breaks.set')[0], { revision: 0, kind: 'hurt', from: TODAY, name: 'Knee', worse: true }); await x.p.getByText('Three sessions moved.').first().waitFor(); assert.deepEqual(x.errors, []);
  } finally { await x.close(); }
});
test('being ill since longer ago is from that day, and the picture shows it', { timeout: 60_000 }, async () => {
  const x = await open(b, m, '/fitness', {}, { phone: true }); try {
    await main(x).getByRole('button', { name: 'I’m ill' }).click(); await sheet(x).getByRole('radio', { name: 'Longer' }).click(); await sheet(x).getByLabel('Which day did it start?').fill(on(-4)); await sheet(x).getByRole('radio', { name: 'Chest, or a fever' }).click(); await sheet(x).getByText('No training until it’s gone').waitFor(); await sheet(x).getByRole('img', { name: /^Your season with this in it/ }).waitFor(); assert.deepEqual(await look(x.p, 'season-ill-sheet', out), []); await sheet(x).getByRole('button', { name: 'Change my plan' }).click(); await sheet(x).waitFor({ state: 'detached' }); assert.deepEqual(sent(x, 'breaks.set')[0], { revision: 0, kind: 'ill', from: on(-4), worse: true }); assert.deepEqual(x.errors, []);
  } finally { await x.close(); }
});
test('on its last day they’re asked how it is, and either answer is kept', { timeout: 60_000 }, async () => {
  for (const [press, body] of [['It’s better', { to: on(-1), asks: undefined }], ['Still hurts', { to: undefined, asks: on(2) }]] as const) { const x = await open(b, m, '/fitness', says({ off: knee })); try { await main(x).getByText('How’s your knee now?').waitFor(); await main(x).getByRole('button', { name: press }).click(); const [s] = await until(() => sent(x, 'breaks.set'), (v) => v.length > 0); assert.deepEqual([s!.revision, s!.from, s!.to, s!.asks], [4, knee.from, body.to, body.asks]); assert.deepEqual(x.errors, []); } finally { await x.close(); } }
});
test('time away is added from what’s coming, changed and taken out', { timeout: 60_000 }, async () => {
  const x = await open(b, m, '/fitness/season'); try {
    await main(x).getByRole('button', { name: 'I’ll be away' }).click(); await sheet(x).getByLabel('Where to?').fill('Oban'); await sheet(x).getByRole('radio', { name: 'A little' }).click(); assert.deepEqual(await look(x.p, 'season-away', out), []); await sheet(x).getByRole('button', { name: 'Add it' }).click(); await sheet(x).waitFor({ state: 'detached' }); assert.deepEqual(sent(x, 'breaks.set')[0], { revision: 0, kind: 'away', from: on(7), to: on(13), name: 'Oban', share: .4 });
    await main(x).getByRole('button', { name: /Lisbon, for a week/ }).click(); assert.equal(await sheet(x).getByLabel('Where to?').inputValue(), 'Lisbon'); await sheet(x).getByRole('button', { name: 'Take it out' }).click(); await sheet(x).waitFor({ state: 'detached' }); assert.equal(x.asked.filter((a) => a.name === 'breaks.remove').length, 1); assert.deepEqual(x.errors, []);
  } finally { await x.close(); }
});
test('with no connection the year’s still there, and nothing that would change it can be pressed', { timeout: 60_000 }, async () => {
  const x = await open(b, m, '/fitness/season'); try { await x.p.getByText('Lisbon, for a week').waitFor(); await x.offline(true); await x.p.getByText('Changing your season needs a connection.').waitFor(); assert.equal(await main(x).getByRole('button', { name: 'Add a race' }).isDisabled(), true); await main(x).getByRole('link', { name: 'What if?' }).click(); await x.p.getByText('Trying things needs a connection.').waitFor(); assert.equal(await main(x).getByRole('button', { name: 'Make it real' }).isDisabled(), true); assert.deepEqual(x.errors, []); } finally { await x.close(); }
});
test('a cold that’s got worse is the same one, from the day it began', { timeout: 60_000 }, async () => {
  const x = await open(b, m, '/fitness', says({ session: null, off: { id: 'brk_ill', revision: 2, kind: 'ill', from: on(-2), asks: TODAY } })); try {
    await main(x).getByRole('button', { name: 'It’s got worse' }).click(); await sheet(x).waitFor(); assert.equal(await sheet(x).getByText('Since when?').count(), 0); await sheet(x).getByRole('radio', { name: 'Chest, or a fever' }).click(); await sheet(x).getByRole('button', { name: 'Change my plan' }).click(); await sheet(x).waitFor({ state: 'detached' }); assert.deepEqual(sent(x, 'breaks.set')[0], { revision: 2, kind: 'ill', from: on(-2), worse: true }); assert.deepEqual(x.errors, []);
  } finally { await x.close(); }
});
