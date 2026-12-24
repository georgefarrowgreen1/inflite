// Going from the address InFlite 2 had first to the one it has now: when it's time, what's seen to before, and what's said when it can't be done yet.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { DAY, homeFor, howTo, mover, type MoverDeps, type Note } from '../src/parts/moved-on.ts'; import { placesSaid } from '../src/parts/weather/brought.ts'; import { without } from '../src/left/spots.ts';

const HOME = 'https://inflite.ai';
interface World { lives: string | null | undefined; who: 'opening' | 'in' | 'out'; online: boolean; icon: boolean; free: boolean; left: number; /** how many go at each try */ goes: number; problems: number; behind: number; /** what's half written, by name, here and of whoever's sign-in ran out */ half: string[]; halfBehind: string[]; path: string; hash: string; notifying: boolean; ask: boolean; now: number; note: Note }
function world(o: Partial<World> = {}) {
  const w: World = { lives: HOME, who: 'in', online: true, icon: false, free: true, left: 0, goes: 100, problems: 0, behind: 0, half: [], halfBehind: [], path: '/library?kind=note', hash: '', notifying: false, ask: false, now: 1e12, note: {}, ...o }, did: string[] = [], steps: string[] = [];
  const d: MoverDeps = {
    to: HOME, lives: async () => w.lives, who: () => w.who, online: () => w.online, icon: () => w.icon, free: async () => w.free, now: () => w.now, pause: async () => {}, problems: () => w.problems, behind: async () => ({ n: w.behind, half: w.halfBehind }), finishing: (x) => w.path === `/at/${x}`, onlyHere: async () => w.ask, path: () => w.path, hash: () => w.hash,
    leaving: async () => ({ left: async () => w.left + w.half.length, half: async () => w.half, send: async () => { did.push('send'); w.left = Math.max(w.problems, w.left - w.goes); } }), handOver: async () => { did.push('hand over'); return w.notifying; }, clear: async () => { did.push('clear'); },
    notes: { get: () => w.note, set: (n) => { w.note = n; } }, go: (to, icon) => { did.push(`${icon ? 'open' : 'go'} ${to}`); },
  };
  const m = mover(d); m.step.subscribe((s) => { if (s) steps.push(s.is === 'waits' ? `waits for ${s.for}` : 'n' in s ? `${s.is} ${s.n}` : s.is); }); return { w, did, steps, m, step: () => m.step.peek() };
}

test('each first address may send people to one place, and nobody anywhere else', async () => {
  assert.deepEqual(['2.inflite.ai', '2-next.inflite.ai', 'inflite.ai', '1.2-next.inflite.ai', '2.evil.example', 'constructor'].map(homeFor), [HOME, 'https://1.2-next.inflite.ai', null, null, null, null]);
  for (const lives of [null, 'https://evil.example', 'https://inflite.ai.evil.example', 'https://2.inflite.ai']) { const x = world({ lives, note: { due: true, went: 5 } }); await x.m.look(); assert.deepEqual([x.did, x.step(), x.w.note], [[], null, {}], String(lives)); }
});
test('nothing waiting: straight to the same page there, and what’s after the # goes along', async () => {
  const x = world(); await x.m.look(); assert.deepEqual(x.did, ['hand over', `go ${HOME}/library?kind=note`]); assert.deepEqual(x.w.note, { due: true, went: 1e12 }); assert.deepEqual(x.steps, []);
  const y = world({ who: 'out', path: '/join', hash: '#abcdefgh' }); await y.m.look(); assert.deepEqual(y.did, [`go ${HOME}/join#abcdefgh`]);
  const z = world({ path: '//evil.example/x' }); await z.m.look(); assert.equal(new URL(z.did.at(-1)!.slice(3)).origin, HOME);
});
test('not before it’s known who’s here', async () => { const x = world({ who: 'opening' }); await x.m.look(); assert.deepEqual([x.did, x.step()], [[], null]); x.w.who = 'in'; await x.m.look(); assert.equal(x.did.length, 2); });
test('what’s waiting goes first, however many tries it takes', async () => {
  const x = world({ left: 5, goes: 2 }); await x.m.look(); assert.deepEqual(x.did, ['send', 'send', 'send', 'hand over', `go ${HOME}/library?kind=note`]); assert.deepEqual(x.steps, ['sending 5', 'sending 3', 'sending 1']);
});
test('what can’t be sent stops it, until it’s dealt with or they go anyway', async () => {
  const x = world({ left: 2, problems: 1 }); await x.m.look(); assert.deepEqual(x.step(), { is: 'stuck', n: 1 }); assert.ok(!x.did.some((s) => s.startsWith('go'))); const sends = x.did.length; await x.m.look(); assert.equal(x.did.length, sends, 'what only a person can settle isn’t sent again and again');
  x.w.problems = x.w.left = 0; await x.m.press(); assert.equal(x.did.at(-1), `go ${HOME}/library?kind=note`);
  const y = world({ left: 3, goes: 0, note: { due: true, went: 1 } }); await y.m.look(); assert.deepEqual(y.step(), { is: 'stuck', n: 3 }); await y.m.press(true); assert.equal(y.did.at(-1), `go ${HOME}/library?kind=note`); assert.ok(!y.did.includes('clear'), 'and they’re still here to come back for');
});
test('with no connection InFlite goes on working here, and Settings says so', async () => {
  const x = world({ lives: undefined, note: { due: true } }); await x.m.look(); assert.deepEqual([x.did, x.step()], [[], { is: 'waits', for: 'connection' }]); const y = world({ lives: undefined }); await y.m.look(); assert.equal(y.step(), null, 'nobody’s said it’s time');
  const z = world({ left: 2, goes: 0 }), was = z.w; Object.defineProperty(was, 'online', { get: () => !z.did.includes('send') }); await z.m.look(); assert.deepEqual(z.step(), { is: 'waits', for: 'connection' }, 'it went as it was sending'); assert.ok(!z.did.some((s) => s.startsWith('go')));
});
test('never under someone who’s in the middle of something', async () => {
  const x = world({ free: false }); await x.m.look(); assert.deepEqual([x.did, x.step()], [[], { is: 'waits', for: 'them' }]); assert.equal(await x.m.press(), false, 'pressed too soon'); x.w.free = true; assert.equal(await x.m.press(), true); assert.equal(x.did.at(-1), `go ${HOME}/library?kind=note`);
  // (something begun while the rest was being sent)
  const y = world({ left: 1 }); let n = 0; Object.defineProperty(y.w, 'free', { get: () => ++n === 1 }); await y.m.look(); assert.deepEqual([y.did, y.step()], [['send'], { is: 'waits', for: 'them' }]);
});
test('someone who says to stay is left here until they press, or open it again', async () => {
  const x = world({ left: 1, goes: 0 }); await x.m.look(); x.m.stay(); assert.deepEqual(x.step(), { is: 'waits', for: 'them' }); x.w.left = 0; await x.m.look(); assert.ok(!x.did.some((s) => s.startsWith('go'))); await x.m.press(); assert.equal(x.did.at(-1), `go ${HOME}/library?kind=note`);
  // (said while it was still sending)
  const y = world({ left: 4, goes: 2 }), send = y.w; let tries = 0; Object.defineProperty(send, 'goes', { get: () => { if (!tries++) y.m.stay(); return 2; } }); await y.m.look(); assert.deepEqual([y.did, y.step()], [['send'], { is: 'waits', for: 'them' }]);
});
test('from an icon it’s only offered, and “Not now” is for a week', async () => {
  const x = world({ icon: true, notifying: true }); await x.m.look(); assert.deepEqual([x.did, x.step()], [[], { is: 'icon' }]); x.m.later(); assert.deepEqual(x.step(), { is: 'waits', for: 'them' });
  // (opened again: another page)
  const again = async (days: number) => { const y = world({ icon: true, note: x.w.note, now: x.w.now + days * DAY }); await y.m.look(); return y.step(); }; assert.deepEqual(await again(6), { is: 'waits', for: 'them' }); assert.deepEqual(await again(7), { is: 'icon' });
  // a phone's icon there has notifications of its own to ask for, so the ones that come to this one aren't stopped before there's another
  const z = world({ icon: true, notifying: true }); await z.m.look(); await z.m.press(); assert.deepEqual(z.did, [`open ${HOME}/library?kind=note`]); assert.deepEqual(z.step(), { is: 'waits', for: 'them' }); assert.equal(z.w.note.went, undefined);
});
test('notifications go along with them, and never stop where they can’t', async () => {
  const x = world({ notifying: true }); await x.m.look(); assert.equal(x.did.at(-1), `go ${HOME}/library?kind=note#notify=1`);
  const y = world({ notifying: true, hash: '#code' }); await y.m.look(); assert.deepEqual(y.did, [`go ${HOME}/library?kind=note#code`], 'there’s only room for one thing after the #: next time, then');
});
test('a sign-in that ran out left things here: they’re asked to come back in first, but not on their way in with a link', async () => {
  const x = world({ who: 'out', behind: 2, path: '/' }); await x.m.look(); assert.deepEqual([x.did, x.step()], [[], { is: 'sign-in', n: 2 }]); x.m.signIn(); assert.deepEqual(x.step(), { is: 'waits', for: 'them' }); x.w.who = 'in'; x.w.left = 2; await x.m.look(); assert.deepEqual(x.did, ['send', 'hand over', `go ${HOME}/`]);
  const y = world({ who: 'out', behind: 2, path: '/' }); await y.m.look(); await y.m.press(true); assert.deepEqual(y.did, [`go ${HOME}/`]);
  for (const path of ['/join', '/qr/abc', '/undo', '/recover', '/welcome/back']) { const z = world({ who: 'out', behind: 2, path }); await z.m.look(); assert.deepEqual(z.did, [`go ${HOME}${path}`]); }
});
test('an app’s let in at the address it asked for: nothing takes them from that, nor from signing in on the way to it', async () => {
  for (const who of ['in', 'out'] as const) { const x = world({ who, left: 2, behind: 2, path: '/apps/allow?client_id=x' }); await x.m.look(); await x.m.look(); assert.deepEqual([x.did, x.step()], [[], { is: 'waits', for: 'them' }], who); x.w.path = '/library'; x.w.left = x.w.behind = 0; await x.m.look(); assert.equal(x.did.at(-1), `go ${HOME}/library`, 'opening something else is'); }
  const y = world({ who: 'out', path: '/apps/allow?client_id=x' }); await y.m.look(); for (const path of ['/signin', '/recover']) { y.w.path = path; await y.m.look(); assert.deepEqual(y.did, [], path); } y.w.who = 'in'; y.w.path = '/apps/allow?client_id=x'; await y.m.look(); assert.deepEqual(y.did, []); y.w.path = '/'; await y.m.look(); assert.equal(y.did.at(-1), `go ${HOME}/`);
  const z = world({ who: 'out', path: '/signin' }); await z.m.look(); assert.deepEqual(z.did, [`go ${HOME}/signin`], 'someone who was only signing in goes');
});
test('what Ask keeps can’t go along, so they’re told once before they go', async () => {
  const x = world({ ask: true, left: 1 }); await x.m.look(); assert.deepEqual([x.did, x.step()], [['send'], { is: 'ask' }]); await x.m.look(); assert.deepEqual(x.step(), { is: 'ask' }); x.m.stay(); await x.m.look(); assert.deepEqual([x.did, x.step()], [['send'], { is: 'waits', for: 'them' }]);
  await x.m.press(); assert.deepEqual(x.step(), { is: 'ask' }); await x.m.press(); assert.equal(x.did.at(-1), `go ${HOME}/library?kind=note`); const again = world({ ask: true, note: x.w.note }); await again.m.look(); assert.equal(again.did.at(-1), `go ${HOME}/library?kind=note`, 'and not the next time');
  // (one who's there for something the address brings goes straight on, and is told another time. Nobody signed in: there's none of it)
  const y = world({ ask: true, path: '/qr/abc' }); await y.m.look(); assert.equal(y.did.at(-1), `go ${HOME}/qr/abc`); assert.ok(!y.w.note.told); const z = world({ ask: true, who: 'out' }); await z.m.look(); assert.equal(z.did.length, 1);
  const no = world({}); Object.defineProperty(no.w, 'ask', { get() { throw new Error('no'); } }); await no.m.look(); assert.deepEqual(no.step(), { is: 'ask' }, 'it may have some, when that can’t be looked at');
});
test('what’s kept here stays thirty days after they first went, and goes only when all of it’s in InFlite', async () => {
  const at = (days: number, o: Partial<World> = {}) => world({ note: { due: true, went: 1e12 }, now: 1e12 + days * DAY, ...o });
  const x = at(29); await x.m.look(); assert.ok(!x.did.includes('clear')); assert.equal(x.w.note.went, 1e12, 'counted from the first time'); const y = at(30); await y.m.look(); assert.deepEqual(y.did, ['hand over', 'clear', `go ${HOME}/library?kind=note`]);
  const kept = at(40, { ask: true, note: { due: true, went: 1e12, told: true } }); await kept.m.look(); assert.ok(!kept.did.includes('clear'), 'what only this address has isn’t cleared'); assert.deepEqual(kept.w.note, { due: true, went: 1e12, told: true });
  const z = at(40, { left: 1, goes: 0 }); await z.m.look(); await z.m.press(true); assert.ok(!z.did.includes('clear')); const out = at(40, { who: 'out' }); await out.m.look(); assert.ok(!out.did.includes('clear'));
});
test('a sign-in found to have run out while things were being sent isn’t taken for nothing left', async () => {
  // (what's here of theirs goes out of sight with the sign-in, before it's known that nobody's in)
  const x = world({ left: 2, behind: 2, path: '/' }); let looks = 0; Object.defineProperty(x.w, 'goes', { get: () => { x.w.who = 'opening'; return 2; } }); Object.defineProperty(x.w, 'who', { get: () => !x.did.includes('send') ? 'in' : ++looks < 3 ? 'opening' : 'out', set() {} });
  await x.m.look(); assert.deepEqual([x.did, x.step()], [['send'], { is: 'sign-in', n: 2 }]);
});
test('once they’re signing in here they aren’t asked again, nor taken off half way', async () => {
  const x = world({ who: 'out', behind: 2, path: '/' }); await x.m.look(); x.m.signIn(); for (const path of ['/signin', '/recover', '/welcome/back']) { x.w.path = path; await x.m.look(); assert.deepEqual([x.did, x.step()], [[], { is: 'waits', for: 'them' }], path); }
  x.w.who = 'in'; x.w.path = '/library'; x.w.left = 2; await x.m.look(); assert.equal(x.did.at(-1), `go ${HOME}/library`);
});
test('nothing’s opened over someone who’s in the middle of something either', async () => {
  const x = world({ icon: true, free: false }); await x.m.look(); assert.deepEqual(x.step(), { is: 'waits', for: 'them' }); x.w.free = true; await x.m.look(); assert.deepEqual(x.step(), { is: 'icon' }, 'and it’s offered when they’re done');
  // (begun while what's here was being tried)
  const y = world({ left: 1, goes: 0 }); Object.defineProperty(y.w, 'free', { get: () => !y.did.length }); await y.m.look(); assert.deepEqual(y.step(), { is: 'waits', for: 'them' }); const z = world({ left: 1, goes: 0 }); Object.defineProperty(z.w, 'free', { get: () => !z.did.length }); await z.m.press(); assert.deepEqual(z.step(), { is: 'stuck', n: 1 }, 'but someone who pressed is told');
});
test('something big that’s still going up is given longer than something that won’t go', async () => {
  const slow = (tries: number) => { const x = world({ left: 1 }); let n = 0; Object.defineProperty(x.w, 'goes', { get: () => { x.w.now += 5000; return ++n < tries ? 0 : 1; } }); return x; };
  const x = slow(8); await x.m.look(); assert.equal(x.did.at(-1), `go ${HOME}/library?kind=note`); const y = slow(100); await y.m.look(); assert.deepEqual(y.step(), { is: 'stuck', n: 1 });
});
test('after they’ve said to stay InFlite isn’t asked again until they press', async () => {
  let asked = 0; const count = (x: ReturnType<typeof world>) => { Object.defineProperty(x.w, 'lives', { get: () => { asked++; return HOME; } }); return x; };
  const x = count(world({ left: 1, goes: 0 })); await x.m.look(); x.m.stay(); asked = 0; await x.m.look(); await x.m.look(); assert.equal(asked, 0); await x.m.press(); assert.equal(asked, 1);
  const y = count(world({ icon: true, note: { due: true, later: 1e12 - DAY } })); asked = 0; await y.m.look(); assert.deepEqual([asked, y.step()], [1, { is: 'waits', for: 'them' }]); await y.m.look(); assert.equal(asked, 1);
});
test('they go to where they were, whatever clearing this address does to it', async () => {
  const x = world({ note: { due: true, went: 1 } }); Object.defineProperty(x.w, 'path', { get: () => x.did.includes('clear') ? '/' : '/money' }); await x.m.look(); assert.deepEqual(x.did, ['hand over', 'clear', `go ${HOME}/money`]);
});
test('two things asking at once is one going', async () => { const x = world({ left: 1 }); await Promise.all([x.m.look(), x.m.look(), x.m.look()]); assert.equal(x.did.filter((s) => s.startsWith('go')).length, 1); });
test('part of InFlite that doesn’t come leaves them where they are', async () => { const x = world(); Object.defineProperty(x.w, 'left', { get() { throw new Error('no'); } }); await x.m.look(); assert.deepEqual([x.did, x.step()], [[], { is: 'waits', for: 'connection' }]); });

test('what’s only half written isn’t tried again and again, nor said to be unsent: they go once they’ve finished it, or anyway', async () => {
  const x = world({ left: 1, half: ['route.draft'] }); await x.m.look(); assert.deepEqual([x.did, x.step()], [['send'], { is: 'half', half: ['route.draft'] }], 'what can go has gone'); await x.m.look(); assert.deepEqual(x.did, ['send'], 'and nothing’s tried for the rest');
  x.m.finish(); x.w.path = '/at/route.draft'; for (let i = 0; i < 2; i++) { await x.m.look(); assert.deepEqual([x.did, x.step()], [['send'], { is: 'waits', for: 'them' }], 'not while they finish it'); }
  x.w.half = []; x.w.left = 1; x.w.path = '/library'; await x.m.look(); assert.deepEqual(x.did, ['send', 'send', 'hand over', `go ${HOME}/library`], 'finished, it’s sent, and they go');
  const y = world({ half: ['draft:plan', 'draft:workout:new'], note: { due: true, went: 1 } }); await y.m.look(); assert.deepEqual([y.did, y.step()], [[], { is: 'half', half: ['draft:plan', 'draft:workout:new'] }]); await y.m.press(); assert.deepEqual(y.step(), { is: 'half', half: ['draft:plan', 'draft:workout:new'] }); await y.m.press(true); assert.deepEqual(y.did, ['hand over', `go ${HOME}/library?kind=note`], 'and it isn’t cleared, however long it’s been');
  const z = world({ left: 2, goes: 0, half: ['route.draft'] }); await z.m.look(); assert.deepEqual(z.step(), { is: 'stuck', n: 2, half: ['route.draft'] }, 'the two are counted apart');
});
test('someone who’s finishing it already, or came with a link, isn’t stopped for what’s half written', async () => {
  const x = world({ half: ['route.draft'], path: '/at/route.draft' }); await x.m.look(); assert.deepEqual([x.did, x.step()], [[], { is: 'waits', for: 'them' }]); await x.m.press(); assert.deepEqual(x.step(), { is: 'half', half: ['route.draft'] }, 'but someone who pressed is told');
  const y = world({ half: ['route.draft'], path: '/qr/abc', note: { due: true, went: 1 } }); await y.m.look(); assert.deepEqual(y.did, ['hand over', `go ${HOME}/qr/abc`], 'and what’s left isn’t cleared');
  const z = world({ icon: true, half: ['route.draft'] }); await z.m.look(); await z.m.press(); z.m.finish(); await z.m.look(); assert.deepEqual(z.step(), { is: 'waits', for: 'them' }, 'nor is it offered over what they’re finishing');
});
test('a sign-in that ran out with only something half written says that, and not that it’s to be sent', async () => {
  const x = world({ who: 'out', halfBehind: ['route.draft'], path: '/' }); await x.m.look(); assert.deepEqual(x.step(), { is: 'sign-in', n: 0, half: ['route.draft'] }); x.m.signIn(); x.w.who = 'in'; x.w.half = ['route.draft']; await x.m.look(); assert.deepEqual(x.step(), { is: 'half', half: ['route.draft'] });
});

test('how to have it on each kind of screen', () => {
  assert.equal(howTo('iPhone, Safari', 'inflite.ai'), 'To have it on your Home Screen, open inflite.ai in Safari, tap Share, then Add to Home Screen.'); assert.match(howTo('iPad, Safari', 'inflite.ai'), /in Safari/); assert.match(howTo('Android phone, Chrome', 'inflite.ai'), /in Chrome, then tap Install/); assert.equal(howTo('Mac, Safari', 'inflite.ai'), 'To have it as an app, open inflite.ai in your browser and choose Install.');
});
test('places are named, but not twenty of them', () => {
  assert.equal(placesSaid(['Leeds']), 'Leeds'); assert.equal(placesSaid(['Leeds', 'Lisbon', 'Girona']), 'Leeds, Lisbon and Girona'); assert.equal(placesSaid(['A', 'B', 'C', 'D', 'E', 'F']), 'A, B, C, D, E and F'); assert.equal(placesSaid(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']), 'A, B, C, D, E and 3 more');
});
test('a place they have already is left out, and one that’s only near it, or has another name, isn’t', () => {
  const leeds = { name: 'Leeds', lat: 53.8, lon: -1.55 }, lisbon = { name: 'Lisbon', lat: 38.72, lon: -9.14 }; assert.deepEqual(without([leeds, lisbon], [{ name: ' Leeds ', lat: 53.8003, lon: -1.5496 }]), [lisbon]); assert.deepEqual(without([leeds, lisbon], [{ ...leeds, lat: 53.79, lon: -1.54 }]), [leeds, lisbon], 'a mile off'); assert.deepEqual(without([leeds], [{ ...leeds, name: 'Headingley' }]), [leeds]); assert.deepEqual(without([leeds], []), [leeds]);
});
