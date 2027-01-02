// What the iPhone app's given where a page can't be (../src/native/stand-in.ts, less.ts), and that it's never told there's none for somebody who's signed in (cover.ts), with an app that only writes down what it's told.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import type { Paper, Part, Row } from '../src/native/paper.ts'; import { MOST } from '../src/native/paper.ts'; import { isPaper } from './native-good.ts';
import { ways } from '../src/router.ts';
const { AGAIN, BEFORE, REST, missed, named, nameOf, patternOf, standIn, standSheet, stands, unnamed } = await import('../src/native/stand-in.ts'), { plainer, smaller } = await import('../src/native/less.ts'), { coverOf, sheetOf } = await import('../src/native/cover.ts');

type Page = Omit<Paper, 'at'>;
/** One address of each sort there is, with something private in every place that has one. */
const ALL = ways.map((w) => w.at.split('/').map((x) => x[0] === ':' ? x === ':date' || w.at.startsWith('/day/') ? '2031-05-06' : 'Ada-Lind-secret' : x[0] === '*' ? 'Ada-Lind-secret/more' : x).join('/') || '/'), size = (p: unknown) => new TextEncoder().encode(JSON.stringify(p)).length, turns = () => new Promise((r) => setTimeout(r, 2)), texts = (p: Page) => JSON.stringify(p);
const rows = (n: number, long = 0): Row[] => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, title: `Row ${i} ${'x'.repeat(long)}` })), page = (parts: Part[], title = 'Lists'): Page => ({ title, look: 'plain', parts });

test('every address there is has something to say for itself, in each way it can’t be shown, with nothing of what’s in the address on it', () => {
  assert.ok(ALL.length > 60); for (const at of ALL) for (const why of ['waits', 'late', 'lost', 'cannot'] as const) {
    const p = standIn(at, why); isPaper({ at, ...p }); assert.ok(p.title.trim(), at); assert.doesNotMatch(texts(p), /secret|Ada|2031|undefined/, at); assert.equal(!!p.waiting, why === 'waits' || why === 'late', at); assert.ok(stands(p), at); if (why === 'waits') continue;
    const acts = p.parts.flatMap((x) => x.k === 'acts' ? x.acts : []); assert.ok(acts.some((a) => a.id === AGAIN && a.label === 'Try again'), `${at} can’t be tried again`); const back = acts.find((a) => a.href); if (back) { assert.notEqual(back.href, at); assert.ok(back.href!.startsWith('/') && nameOf(back.href!) !== 'Page not found', `${at} goes back to ${back.href}`); } else assert.ok(at.split('/').length <= 2, `${at} has no way back`);
  }
});
test('a letter goes back to Mail, somebody’s page to People, and a day that isn’t today isn’t called Today', () => {
  const back = (at: string) => standIn(at, 'lost').parts.flatMap((x) => x.k === 'acts' ? x.acts : []).find((a) => a.href); assert.deepEqual([back('/mail/thr_1')?.href, back('/people/per_1')?.href, back('/')?.href], ['/mail', '/people', undefined]); assert.equal(nameOf('/day/2031-05-06'), 'Day'); assert.equal(standIn('/mail/thr_1', 'waits', 'Your letters').title, 'Your letters');
});
test('what’s counted is only which sort of address it was, and why', () => { for (const at of ALL) assert.doesNotMatch(patternOf(at), /secret|2031/, at); assert.equal(patternOf('/mail/thr_1?q=Ada'), '/mail/:thread'); });
test('an address the app wouldn’t take has another name there, which is always the same one and leads back to it', () => {
  for (const at of ['/', '/mail/thr_1', '/week/2031-05-04', '/people/chat/cht_1']) assert.equal(named(at), at); for (const at of ['/library/it’s here', "/library/Sam's", '/library/(1)', `/go/${'é'.repeat(400)}`, '//two']) { const as = named(at); assert.match(as, /^\/(?!\/)[A-Za-z0-9_.:~%@+/-]*$/); assert.ok(as.length <= 512); assert.equal(unnamed(as), at); assert.equal(named(at), as); } assert.notEqual(named(`/go/${'é'.repeat(400)}a`), named(`/go/${'é'.repeat(400)}b`));
});

test('the address where somebody finishes signing in isn’t what the app calls the way in', () => { assert.notEqual(named('/signin'), '/signin'); assert.equal(unnamed(named('/signin')), '/signin'); });

test('a page that’s too big loses its drawings first, and says so', () => {
  const big = page([{ id: 'c', k: 'drawn', svg: 'x'.repeat(5000) } as unknown as Part, { id: 'l', k: 'list', rows: rows(3) }]), p = smaller(big, 1000)!; assert.deepEqual(p.parts.map((x) => x.id), ['l', 'less:drawn']); assert.ok(size(p) <= 1000); assert.deepEqual(smaller(page(big.parts.slice(1)), 1000), page(big.parts.slice(1)), 'and one that fits is as it was');
});
test('and then it goes in pieces, with nothing missed out and a way on to the rest and back', () => {
  const big = page([{ id: 'a', k: 'list', title: 'Yours', rows: rows(900, 20) }, { id: 'say', k: 'say', text: 'word '.repeat(9000) }, { id: 'f', k: 'field', hint: 'Write', send: 'send' } as Part]), room = 12_000, seen: string[] = []; let heard = '';
  for (let n = 0; ; n++) { const p = smaller(big, room, n)!; assert.ok(size(p) <= room, `${n}: ${size(p)}`); isPaper({ at: '/library', ...p }); for (const x of p.parts) { if (x.k === 'list') seen.push(...x.rows.map((r) => r.id)); if (x.k === 'say') heard += `${x.text} `; } const acts = p.parts.flatMap((x) => x.k === 'acts' ? x.acts.map((a) => a.id) : []); assert.ok(p.parts.some((x) => x.k === 'field')); assert.equal(acts.includes(BEFORE), n > 0); if (!acts.includes(REST)) break; assert.ok(n < 60); }
  assert.deepEqual(seen, big.parts[0]!.k === 'list' ? big.parts[0]!.rows.map((r) => r.id) : []); assert.equal(heard.split(/\s+/).filter((w) => w === 'word').length, 9000); assert.deepEqual(smaller(big, room, 999), smaller(big, room, 59), 'past the end is the end');
});
test('a long conversation opens on what’s newest, and what’s being written is never cut short to be changed', () => {
  const items = Array.from({ length: 300 }, (_, i) => ({ id: `m${i}`, me: i % 2 === 0, time: '9:00', text: `Said ${i} ${'x'.repeat(60)}` })), talk = (n: number) => { const p = smaller(page([{ id: 't', k: 'talk', items } as Part]), 9000, n)!, t = p.parts.find((x) => x.k === 'talk'); assert.ok(size(p) <= 9000); return t?.k === 'talk' ? t.items.map((x) => x.id) : []; }; assert.equal(talk(0).at(-1), 'm299'); assert.equal(Number(talk(1).at(-1)!.slice(1)), Number(talk(0)[0]!.slice(1)) - 1);
  const p = smaller(page([{ id: 'w', k: 'write', lines: Array.from({ length: 2000 }, (_, i) => ({ k: 'text', runs: [{ t: `Line ${i} of it` }] })) } as unknown as Part]), 12_000)!; assert.ok(!p.parts.some((x) => x.k === 'write')); assert.match(texts(p), /too long to change here/); assert.match(texts(p), /Line 0 of it/);
});
test('a page the app won’t have is said again with what any app can draw, and without what was wrong', () => {
  const odd = page([{ id: 'x', k: 'never heard of' } as unknown as Part, { id: 'n', k: 'note', text: 'Ben Nolan’s coming' } as Part, { id: 'l', k: 'list', rows: [{ id: 'a', title: 'Good', tick: { id: 'tick:a', on: false }, glyph: 7 } as unknown as Row, { id: 'b' } as unknown as Row] }, { id: 'pw', k: 'input', label: 'Password', value: 'hunter2', secret: true } as unknown as Part, { id: 'acts', k: 'acts', acts: [{ id: 'rid', label: 'Delete', sure: { title: 'Delete it?', label: 'Delete' } }, { id: 'odd', label: 'Delete', sure: { title: 3 } } as never] }]), p = plainer(odd)!;
  isPaper({ at: '/library', ...p }); assert.doesNotMatch(texts(p), /hunter2|never heard|glyph/); assert.match(texts(p), /Ben Nolan’s coming/); assert.match(texts(p), /Some of this couldn’t be shown here\./); assert.match(texts(p), /tick:a/); assert.deepEqual(p.parts.flatMap((x) => x.k === 'acts' ? x.acts.map((a) => [a.id, !!a.sure]) : []), [['rid', true]], 'one that asked first asks first, or isn’t there'); assert.equal(plainer(page([{ id: 'x', k: 'never heard of' } as unknown as Part])), null);
});

/** An app that draws every page, and is signed in to. `no`: what it won't have. */
function world(no: (p: Paper) => boolean = () => false) {
  const w = { here: '/people', heard: [] as string[], in: true, papers: {} as Record<string, Paper | null>, no }, to = { paper: async (p: Paper) => { w.heard.push(`paper ${p.at}`); if (w.no(p)) throw new Error('wrong'); w.papers[p.at] = p; }, none: async (p: string) => { w.heard.push(`none ${p}`); w.papers[p] = null; } };
  return { w, c: coverOf({ ...to, said: () => {} }, () => w.here, () => false, () => {}, () => {}, () => w.in), s: sheetOf(to, '/~over', () => { w.heard.push('changed'); }, () => w.in, () => w.here), nones: () => w.heard.filter((x) => x.startsWith('none')) };
}
const lots = page([{ id: 'l', k: 'list', rows: rows(3000, 100) }], 'Everybody'), one = page([{ id: 'n', k: 'note', text: 'Two to answer' } as Part], 'People');
test('a page that’s too big is shown a piece at a time, and the app’s never told there’s none', async () => {
  const { w, c, nones } = world(); c.put('/people', lots); await turns(); assert.ok(c.on() && !c.stood('/people')); const first = w.papers['/people']!; assert.ok(size(first) < MOST); assert.match(texts(first), /Row 0 /); c.turn('/people', 1); await turns(); assert.doesNotMatch(texts(w.papers['/people']!), /Row 0 /); c.put('/people', { ...lots, title: 'Everybody else' }); await turns(); assert.equal(w.papers['/people']!.title, 'Everybody else'); assert.doesNotMatch(texts(w.papers['/people']!), /Row 0 /, 'it stays at the piece they’re on'); c.turn('/people', -1); await turns(); assert.match(texts(w.papers['/people']!), /Row 0 /); assert.deepEqual(nones(), []);
});
test('one the app won’t have is said more plainly, and then that it couldn’t be shown, and each only once', async () => {
  const { w, c, nones } = world((p) => JSON.stringify(p).includes('"note"')); c.put('/people', one); await turns(); assert.match(texts(w.papers['/people']!), /Two to answer/); assert.equal(w.heard.length, 2); c.put('/people', one); await turns(); assert.equal(w.heard.length, 2, 'the same again isn’t tried again');
  const x = world((p) => !p.parts.some((y) => y.id === 'stand')); x.c.put('/people', one); await turns(); assert.match(texts(x.w.papers['/people']!), /couldn’t be shown here/); assert.ok(x.c.stood('/people')); assert.equal(x.w.heard.length, 3);
  const y = world(() => true); for (let i = 0; i < 9; i++) { y.c.put('/people', { ...one, title: `People ${i}` }); await turns(); } assert.ok(y.w.heard.length <= 27, `it was asked ${y.w.heard.length} times`); assert.deepEqual([...nones(), ...x.nones(), ...y.nones()], []); assert.ok(missed()['/people refused']! >= 1);
});
test('nothing to say of the page they’re at is said to be so, and one they aren’t at isn’t spoken of', () => { const { w, c, nones } = world(); c.put('/people', one); c.put('/people', null); assert.match(texts(w.papers['/people']!), /couldn’t be shown here/); c.put('/mail', null); assert.ok(!('/mail' in w.papers)); assert.deepEqual(nones(), []); });
test('a passkey is still asked for on the web’s own page, and the page is back, or on its way, as that’s done', async () => {
  const { w, c, nones } = world(); c.put('/people', one); await c.open(true); assert.deepEqual(nones(), ['none /people']); await c.open(false); assert.equal(w.papers['/people']!.title, 'People'); w.here = '/fitness'; c.moved(); await c.open(true); await c.open(false); assert.equal(w.papers['/fitness']!.waiting, true); assert.equal(nones().length, 2);
});
test('where they were as a passkey was asked for is there again as soon as that’s done, though they’ve gone on', async () => {
  const { w, c } = world(); c.put('/people', one); await c.open(true); w.here = '/mail'; c.moved(); await turns(); assert.equal(w.papers['/people'], null); await c.open(false); await turns(); assert.equal(w.papers['/people']!.title, 'People'); assert.equal(w.papers['/mail']!.waiting, true);
});
test('nobody signed in: it’s told there’s none, as it always was', () => { const { w, c, nones } = world(); w.in = false; c.put('/people', null); c.put('/people', one); c.put('/people', null); assert.deepEqual(nones(), ['none /people', 'none /people']); });
test('a sheet that’s too big or won’t be had is said again too, and there’s none only once it’s shut', async () => {
  const { w, s, nones } = world((p) => JSON.stringify(p).includes('"note"')); s.put(one); await turns(); assert.match(texts(w.papers['/~over']!), /Two to answer/); assert.equal(s.refused(), false); s.put(lots); await turns(); assert.match(texts(w.papers['/~over']!), /Row 0 /); s.turn('/~over', 1); await turns(); assert.doesNotMatch(texts(w.papers['/~over']!), /Row 0 /); assert.deepEqual(nones(), []); s.put(null); assert.deepEqual(nones(), ['none /~over']);
  const x = world((p) => !p.parts.some((y) => y.id === 'stand')); x.s.put(one); await turns(); assert.deepEqual(texts(x.w.papers['/~over']!), texts({ at: '/~over', ...standSheet('People') } as Page)); assert.ok(!x.w.heard.includes('changed')); assert.match(texts(standSheet('A recovery key', true)), /nothing’s changed/);
});
