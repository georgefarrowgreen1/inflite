// Every address the first generation had goes somewhere real here, and nothing in one can lead anywhere else.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { FINDS, oldPlace, type Old, type OldApp } from '../src/old.ts';
import { MOVED, look, ways } from '../../../app/src/router.ts';

interface Module { path: string; sections: readonly (readonly [string, string])[]; aliases?: Record<string, string> }
/** The first generation's own router: what it says it has is what's asked for here. */
const theirs = await import(new URL('../../../../today/public/roof/router.js', import.meta.url).href) as { REGISTRY: Record<string, Module>; TABS: Record<string, readonly [string, string, string]> };
const APPS: OldApp[] = ['today', 'chat', 'weather', 'money', 'fitness', 'mail', 'astra'], ID = '0b9f2c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e', KEY = 'k'.repeat(43);
/** What an address on inflite.ai, as it was, is now. */
const now = (at: string, app: OldApp = 'today') => { const u = new URL(at, 'https://old.example'); return oldPlace(app, u.pathname, u.hash, u.search); };
const to = (at: string, app?: OldApp) => { const x = now(at, app); return x && 'to' in x ? x.to : x; };
const found = (part: (typeof FINDS)[number], ref: string, or: string): Old => ({ find: { part, ref }, else: or });

/** Where an answer puts someone: a screen this app has, or one of the few places outside it. */
function lands(x: Old | null, asked: string) {
  assert.ok(x, `${asked}: goes nowhere`);
  if ('away' in x) return assert.match(x.away, /^\/auth\/(#(reset|verify|invite)=[\w-]+)?$/, asked); if ('left' in x) return assert.ok(['pigeons', 'hive', 'desktop'].includes(x.left), asked);
  const at = 'to' in x ? x.to : x.else, w = look(at), path = at.split('?')[0]!, shown = w.pane ?? w.list; assert.notEqual(shown.screen, 'not-found', `${asked} → ${at}`); assert.ok(!Object.hasOwn(MOVED, path), `${asked} → ${at}, which moved`);
  assert.ok(ways.some((y) => y.screen === shown.screen)); if (shown.screen === 'settings' && shown.params.section) assert.ok(sections.has(shown.params.section), `${asked} → ${at}: no such setting`);
}
const sections = new Set([...readFileSync(new URL('../../../app/src/screens/settings.tsx', import.meta.url), 'utf8').matchAll(/(\w+): \{ title: '/g)].map((m) => m[1]!));

test('every section 1.0’s router knows goes somewhere', () => {
  assert.ok(Object.keys(theirs.REGISTRY).length >= 9); assert.ok(sections.size > 12);
  for (const [name, m] of Object.entries(theirs.REGISTRY)) {
    lands(now(m.path), m.path); lands(now(m.path.slice(0, -1)), m.path.slice(0, -1));
    for (const s of [...m.sections.map(([x]) => x), ...Object.keys(m.aliases ?? {})]) for (const more of ['', '=', `=${ID}`, '=2026-12-26', '=no%20such', `=${'x'.repeat(400)}`]) lands(now(`${m.path}#${s}${more}`), `${name} #${s}${more.slice(0, 40)}`);
  }
  for (const [, at] of Object.values(theirs.TABS)) if (at !== '/') lands(now(at), at);
  for (const at of ['/#you=weather', '/#workspace=week', '/#morning', '/#files', '/#files=abc', '/#notify', '/#signin', '/#signin-today', '/today/', '/settings/account', '/atlas', '/hive/', '/tracker', '/storage', '/mail/standalone/', '/roof/x/y', '/os', '/os/', '/chats/in/']) lands(now(at), at);
});
test('each goes where its screen is now', () => {
  for (const [was, is] of Object.entries({
    '/': '/', '/#apps': '/', '/#workspace=week': '/', '/#morning': '/', '/today/': '/', '/#settings': '/settings', '/settings/account': '/settings', '/#settings=account-security': '/settings/access', '/#settings=weather-arrange': '/settings/look', '/#settings=fitness': '/settings/fitness', '/#settings=chats-location': '/settings/chats',
    '/#settings=about-contact': '/contact', '/#settings=mail-signature': '/settings/mail', '/#settings=markets': '/settings', '/#settings=files': '/settings/storage', '/#settings=../../x': '/settings', '/#settings=notifications': '/settings/notifications', '/#settings=notify-weather': '/settings/notifications', '/#settings=account-notify-inflight': '/settings/notifications', '/#settings=account-units': '/settings/look', '/#settings=account': '/settings', '/#settings=about-privacy': '/privacy', '/#settings=about-apps': '/about', '/#notify': '/settings/notifications', '/weather/#notify': '/settings/notifications', '/#files': '/library?kind=file', '/#signin-today': '/signin', [`/chats/#signin=${KEY}`]: '/signin',
    '/calendar/': '/day', '/calendar/#week': '/week', '/calendar/#agenda': '/month', '/calendar/#day=2026-12-26': '/day/2026-12-26', '/calendar/#date=2026-12-26': '/day/2026-12-26', '/calendar/#day=2026-02-30': '/day', '/calendar/#day=tomorrow': '/day', '/calendar/#new': '/new', '/notes/': '/library?kind=note', '/notes/#new': '/new/note', '/people/': '/people', '/people/#contacts': '/people',
    '/weather/#now': '/weather', '/weather/#days': '/weather', '/weather/#day=2026-12-26': '/weather/day/2026-12-26', '/weather/#radar': '/weather/map', '/weather/#warnings': '/weather', '/weather/#settings': '/settings/look',
    '/markets/#today': '/money', '/markets/#holdings': '/money/held', '/markets/#news': '/money', '/markets/#s=BRK.B': '/money/company?symbol=BRK.B', '/markets/#s=GBPUSD%3DX': '/money/company?symbol=GBPUSD%3DX', '/markets/#s=%5EFTSE': '/money/company?symbol=%5EFTSE', '/markets/#s=': '/money', '/markets/#income': '/money/income', '/markets/#isa': '/money/isa', '/markets/#vs': '/money',
    '/fitness/': '/fitness', '/fitness/#routes': '/fitness/routes', '/fitness/#plan': '/fitness/plan', '/fitness/#training': '/fitness/plan', '/fitness/#progress': '/fitness/progress', '/fitness/#activities': '/fitness/activities', '/fitness/#day=2026-12-26': '/fitness/plan?from=2026-12-26', '/fitness/#companion': '/astra', '/fitness/#lab': '/fitness/progress', '/fitness/#feed': '/fitness/friends', '/fitness/#you': '/fitness/you', '/fitness/#today': '/fitness', '/fitness/#social': '/fitness/friends', '/fitness/#strava=on': '/settings/connections', '/fitness/#strava=taken': '/settings/connections',
    '/mail/': '/mail', '/mail/#later': '/mail/box/later', '/mail/#done': '/mail/box/archive', '/mail/#sent': '/mail/box/sent', '/mail/#trash': '/bin?kind=mail', '/mail/#drafts': '/mail/box/drafts', '/mail/#settings': '/settings/mail', '/mail/standalone/': '/mail',
    '/chats/': '/people', [`/chats/#open=${ID}`]: `/people/chat/${ID}`, '/chats/#open=../../settings': '/people', '/chats/#requests': '/people', '/chats/#friends': '/people', '/chats/#add=ada_example': '/people', '/chats/#settings': '/settings/chats', [`/pigeon/#open=${ID}`]: `/people/chat/${ID}`, '/pigeon/#requests': '/people', '/pigeon': '/people',
    '/hive/': '/ask', '/hive/#conversations': '/ask', '/hive/#new': '/ask', '/hive/#ride-watch': '/fitness/plan', '/atlas': '/ask', '/storage': '/settings/storage', '/os': '/', '/roof/life/x': '/',
  })) assert.equal(to(was), is, was);
  assert.deepEqual(now('/#files=abc'), found('folders', 'abc', '/library?kind=file')); assert.deepEqual(now('/calendar/#item=ev%201'), found('calendar', 'ev 1', '/day')); assert.deepEqual(now(`/notes/#item=${ID}`), found('notes', ID, '/library?kind=note')); assert.deepEqual(now('/people/#item=x'), found('people', 'x', '/people')); assert.deepEqual(now('/fitness/#act=s_12'), found('activities', 's_12', '/fitness/activities'));
  assert.deepEqual(now(`/#you=action-${'0a'.repeat(16)}`), found('reminders', '0a'.repeat(16), '/day'), 'a reminder’s notice opens that reminder'); for (const [at, is] of [['/#you', '/settings'], ['/#you=phone', '/settings'], ['/#you=weather', '/settings/look'], ['/#you=action-short', '/settings'], [`/#you=action-${'0a'.repeat(16)}x`, '/settings']] as const) assert.equal(to(at), is, at);
  for (const at of ['/tracker', '/tracker/', '/chats/#flightlog', '/pigeon/#flightlog']) assert.deepEqual(now(at), { left: 'pigeons' }, at); for (const at of [`/hive/#conversations=${ID}`, '/hive/#routine-morning']) assert.deepEqual(now(at), { left: 'hive' }, at);
  for (const what of ['reset', 'verify', 'invite']) assert.deepEqual(now(`/chats/in/#${what}=${KEY}`), { away: `/auth/#${what}=${KEY}` }, 'the older InFlite still answers those'); assert.deepEqual(now(`/chats/in/#reset=${KEY}/../x`), { away: '/auth/' });
});
test('somewhere’s weather is still that somewhere', () => {
  assert.equal(to('/weather/?lat=50.87&lon=0.01&name=Lewes'), '/weather?lat=50.87&lon=0.01&label=Lewes'); assert.equal(to('/weather/?lat=50.87&lon=0.01#day=2026-12-26'), '/weather/day/2026-12-26?lat=50.87&lon=0.01'); assert.equal(to('/?lat=50.87&lon=0.01#radar', 'weather'), '/weather/map?lat=50.87&lon=0.01');
  assert.equal(to('/weather?lat=50.87&lon=0.01&label=Lewes#day=2026-12-26'), '/weather/day/2026-12-26?lat=50.87&lon=0.01&label=Lewes', 'ours, with an old name after it'); assert.equal(to('/weather/?lat=1&lon=2&name=&label=Lewes'), '/weather?lat=1&lon=2&label=Lewes');
  for (const bad of ['?lat=91&lon=0', '?lat=x&lon=0', '?lat=&lon=', '?lat=1', '?name=Lewes']) assert.equal(to(`/weather/${bad}`), '/weather', bad);
});
test('each app’s own address opens that app, and its hashes are the same there', () => {
  assert.deepEqual(APPS.map((a) => to('/', a)), ['/', '/people', '/weather', '/money', '/fitness', '/mail', '/astra']);
  assert.equal(to('/#s=VOD.L', 'money'), '/money/company?symbol=VOD.L'); assert.equal(to('/#later', 'mail'), '/mail/box/later'); assert.equal(to(`/#open=${ID}`, 'chat'), `/people/chat/${ID}`); assert.deepEqual(now(`/in/#verify=${KEY}`, 'chat'), { away: `/auth/#verify=${KEY}` }); assert.equal(to('/#routes', 'fitness'), '/fitness/routes');
  assert.equal(to('/markets/#isa', 'weather'), '/money/isa', 'one app’s address under another’s'); assert.equal(to('/anything/at/all', 'mail'), '/mail'); assert.equal(to('/anything', 'astra'), '/astra');
});
test('`/mail/#thread=abc_1-2` is `/mail/g1_abc_1-2`, and so is `/#thread=…` at the email address', () => {
  assert.equal(to('/mail/#thread=abc_1-2'), '/mail/g1_abc_1-2'); assert.equal(to('/#thread=abc_1-2', 'mail'), '/mail/g1_abc_1-2'); assert.equal(to('/mail/#thread=abc_1-2&reply=1'), '/mail/g1_abc_1-2'); assert.equal(to(`/mail/#thread=${'a'.repeat(64)}`), `/mail/g1_${'a'.repeat(64)}`);
});
test('a thread id that’s too long or has anything else in it is the list', () => { for (const id of ['', 'a'.repeat(65), 'a/b', 'a%2Fb', '..', 'a b', 'a.b', 'é', '%', 'a%0A']) assert.equal(to(`/mail/#thread=${id}`), '/mail', id); });
test('`#go=` is that address, once, and `#go=` inside `#go=` stops', () => {
  const go = (x: string) => `/#go=${encodeURIComponent(x)}`;
  assert.equal(to(go('/weather/#radar')), '/weather/map'); assert.equal(to('/#go=/weather/'), '/weather'); assert.equal(to(go(`/mail/#thread=abc`)), '/mail/g1_abc'); assert.deepEqual(now(go('/notes/#item=n1')), found('notes', 'n1', '/library?kind=note')); assert.equal(to(go('/weather/?lat=1&lon=2&name=A%26B')), '/weather?lat=1&lon=2&label=A%26B');
  assert.equal(to(go(go('/weather/#radar'))), '/'); assert.equal(to(go('/nothing/here')), '/');
});
test('nothing in a hash can lead off this site', () => {
  for (const bad of ['//elsewhere.example/weather/', 'https://elsewhere.example/weather/', '/\\elsewhere.example/weather/', '\\\\elsewhere.example', 'javascript:alert(1)', ' //elsewhere.example', '/\t/elsewhere.example', 'weather/']) assert.equal(to(`/#go=${encodeURIComponent(bad)}`), '/', bad);
  const nasty = ['//elsewhere.example', '/../..//elsewhere.example', 'https://elsewhere.example', 'a?b=c&d#e', '"><script>', '\u0000', '%', '%E0%A4%A', 'x'.repeat(201), 'constructor', '__proto__'];
  for (const app of APPS) for (const path of ['/', ...Object.values(theirs.REGISTRY).map((m) => m.path), '/chats/in/']) for (const key of ['item', 'day', 'date', 's', 'act', 'thread', 'open', 'files', 'settings', 'go', 'conversations', 'reset', 'constructor', '__proto__', 'toString']) for (const v of nasty) for (const raw of [v, encodeURIComponent(v)]) {
    const x = oldPlace(app, path, `#${key}=${raw}`); lands(x, `${app} ${path}#${key}=${raw}`); const s = 'to' in x! ? x.to : 'find' in x! ? x.else : 'away' in x! ? x.away : '/'; assert.equal(new URL(s, 'https://in.example').origin, 'https://in.example'); assert.match(s, /^\/(?!\/)[\w\-./?=%&#!'()*~]*$/); if ('find' in x!) assert.ok(x.find.ref.length <= 200 && FINDS.includes(x.find.part));
  }
});
test('an unknown hash is the app’s first page, and an address that was never 1.0’s isn’t one', () => {
  for (const [path, is] of [['/', '/'], ['/weather/', '/weather'], ['/markets/', '/money'], ['/fitness/', '/fitness'], ['/mail/', '/mail'], ['/chats/', '/people'], ['/notes/', '/library?kind=note'], ['/calendar/', '/day'], ['/hive/', '/ask']]) assert.equal(to(`${path}#who-knows=1`), is, path);
  for (const at of ['/item/itm_1', '/settings/people', '/settings', '/join', '/weather/map', '/fitness/plan', '/fitness/routes/rt_1', '/mail/box/later', '/mail/g1_abc', '/people/per_1', '/library', '/ask', '/astra', '/privacy', '/auth/', '/account/x', '/v2/me', '/weather/sw.js', '/app.js']) assert.equal(now(at), null, at);
});
