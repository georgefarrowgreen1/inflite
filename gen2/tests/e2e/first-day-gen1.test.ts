// The first day of inflite.ai being this InFlite's, with the real older InFlite beside it: how each kind of person gets in, from its own pages where they
// have to go there first. Nobody's locked out, and nobody's sent in a circle. (Signed in there already, open at the time, with no connection, or with things it
// hadn't sent: switch-gen1.test.ts. A passkey made at 2., and what's at the first address: switch.test.ts)
//   GEN1_STATE=/tmp/gen1 node tools/gen1.mjs     and then     GEN1_STATE=/tmp/gen1 node --test tests/e2e/first-day-gen1.test.ts
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { generateKeyPairSync } from 'node:crypto';
import { Response as Said } from 'miniflare'; import type { BrowserContext, BrowserContextOptions, Page } from 'playwright'; import { siteOf } from '../../tools/cloud.mjs'; import { addresses, asItWas, firstAs, until, type Addresses } from './addresses.ts'; import { PHONE, device, join } from './people.ts'; import { gen1Of, signInThere, stack, type Gen1Person, type Stack } from './stack.ts';
const folder = process.env.GEN1_STATE, skip = folder ? false : 'GEN1_STATE isn’t set', g = folder ? gen1Of(folder) as ReturnType<typeof gen1Of> & { maya: Gen1Person } : null; let s: Stack, a: Addresses;
before(async () => {
  if (!g) return; s = await stack({ as: 'live', entry: 'tests/e2e/hands.ts', gen1: folder,
    // (its front door asks inflite.ai itself whose it is, as it does live)
    outside: async (u) => { if (!a || u.origin !== a.home) return new Said('', { status: 404 }); const r = await a.cloudflare.ask(u.href); return new Said(await r.text(), { status: r.status, headers: { 'content-type': r.headers.get('content-type') ?? 'text/plain' } }); },
    // (everything has to come, as it does live. But training is kept back, so that its pages can be seen as they are until it's here: it comes within a minute otherwise)
    vars: asItWas({ identity: { OWNER_GEN1: g.admin.id }, live: { MOVES: siteOf('live').services.live!.vars.MOVES!.split(',').filter((m) => !m.startsWith('fitness:')).join() } }) }); a = await addresses(s, 'live', firstAs(g));
  // everyone's account is here beforehand, as it's done on the day: found by the tool, and brought by the owner
  const o = await device(a.browser, a.at(a.own), { ignoreHTTPSErrors: true }); try {
    await o.context.addCookies([jar(await signInThere(g))]); await o.page.evaluate(async () => { await hands.session.carryOn(); await hands.session.addPasskey(); });
    const db = await s.db('identity'), now = Date.now(); await db.batch([...[g.member, g.maya].map((p) => db.prepare('INSERT INTO found (gen1, at) VALUES (?, ?)').bind(p.id, now)), db.prepare("INSERT INTO settings (k, v, at) VALUES ('found_at', '', ?)").bind(now)]);
    assert.equal((await o.page.evaluate(() => hands.data.confirmThen(() => hands.data.call('first.bring')))).brought, 2);
  } finally { await o.close(); }
}, { timeout: 180_000 });
after(async () => { await a?.stop(); await s?.stop(); });

const jar = (value: string) => ({ name: '__Secure-account', value, domain: '.inflite.ai', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' as const }), button = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: true }).filter({ visible: true }).first(), title = (p: Page, name: string | RegExp) => p.getByRole('heading', { level: 1, name }).waitFor();
const says = (p: Page, text: string | RegExp) => p.getByText(text).filter({ visible: true }).first().waitFor(), theirs = (p: Page) => p.getByRole('navigation', { name: 'Apps' }).waitFor(), ours = (p: Page) => p.locator('meta[name="inflite"][content="2"]').waitFor({ state: 'attached', timeout: 60_000 });
const key = async (p: Page) => { const cdp = await p.context().newCDPSession(p); await cdp.send('WebAuthn.enable'); const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true, hasPrf: true } }); return { cdp, authenticatorId }; };
async function someone(o: BrowserContextOptions = PHONE): Promise<BrowserContext> { const c = await a.browser.newContext({ ignoreHTTPSErrors: true, locale: 'en-GB', timezoneId: 'Europe/London', ...o }); c.setDefaultTimeout(30_000); return c; }
/** At the older one's own sign-in, by hand: their email address and password, and no to a passkey there. */
async function signs(p: Page, who: Gen1Person) {
  await until('its sign-in opens', async () => new URL(p.url()).pathname === '/auth/'); const email = p.getByRole('textbox', { name: 'Email' }), password = p.locator('input[type=password]').first(); await until('it asks for a password', async () => { if (await email.isVisible()) return true; await p.getByRole('button', { name: /password/i }).filter({ visible: true }).first().click({ timeout: 2000 }).catch(() => {}); return email.isVisible(); });
  await email.fill(who.email); await password.fill(who.password); await p.locator('form button[type=submit]').filter({ visible: true }).click(); const no = p.getByRole('button', { name: 'Not now' }).filter({ visible: true });
  await until('it’s done with them', async () => { if (new URL(p.url()).pathname !== '/auth/') return true; if (await no.isVisible()) await no.click({ timeout: 2000 }).catch(() => {}); return false; });
}
/** From where they've just carried on, to a passkey of their own at inflite.ai, and in. `was`: who they were there. */
async function settles(p: Page, was: Gen1Person) {
  await title(p, new RegExp(`^Welcome( back)?, ${was.name}`)); assert.equal(new URL(p.url()).origin, a.home); await button(p, /^(Make a passkey|Replace my passkey)$/).click();
  await until('they’re past it', async () => !!await p.evaluate(() => hands.data.me.value?.has.passkeys)); const me = await p.evaluate(() => hands.data.me.value!.account); assert.equal(await (await s.db('identity')).prepare('SELECT gen1 FROM accounts WHERE id = ?').bind(me).first('gen1'), was.id, 'and it’s the account that was theirs'); return me;
}
/** Which it says rests on whether InFlite's been used in that browser before. */
const ON = /^(Continue|Carry on from the older InFlite)$/;
const again = async (p: Page) => { await p.evaluate(() => hands.session.signOut()); await p.goto(`${a.home}/signin`); await button(p, /^(Continue|(Sign in|Continue) with a passkey)$/).click(); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); };

test('a password and nothing else, on a phone that’s never had InFlite: to the older sign-in, back by itself, and in', { skip, timeout: 170_000 }, async () => {
  a.lay('home'); const c = await someone(); try {
    const p = await c.newPage(); await key(p); await p.goto(a.home); await title(p, 'Sign in to InFlite'); await button(p, 'Carry on from the older InFlite').click(); await says(p, 'Sign in to the older InFlite once, then come back, and you’ll carry on here.');
    const other = c.waitForEvent('page'); await button(p, 'Sign in to the older InFlite').click(); const q = await other; await signs(q, g!.maya);
    // it brings them back to this one, and not to a page of the older one's that they'd have to leave
    await until('it brought them back', async () => new URL(q.url()).pathname === '/signin'); await ours(q); await button(q, ON).waitFor();
    // and the page they set out from has noticed, as they come back to it
    await p.bringToFront(); await p.evaluate(() => { dispatchEvent(new Event('focus')); }); await settles(p, g!.maya); await again(p);
  } finally { a.back('home'); await c.close(); }
});
test('where the older InFlite was, and signed out of it since, with a passkey from its first address or only a password', { skip, timeout: 170_000 }, async () => {
  const c = await someone(); try {
    // (it's been used there, so this one offers the way in they had)
    await c.addCookies([jar(await signInThere(g!, g!.member))]); const p = await c.newPage(); await p.goto(a.home); await theirs(p); await p.waitForFunction(() => !!navigator.serviceWorker.controller); await p.goto(`${a.home}/notes/`); await theirs(p); await p.waitForLoadState('networkidle'); await c.clearCookies(); await p.close(); a.lay('home');
    const q = await c.newPage(), { cdp, authenticatorId } = await key(q); await cdp.send('WebAuthn.addCredential', { authenticatorId, credential: { credentialId: Buffer.from('made-at-the-first-address').toString('base64'), isResidentCredential: true, rpId: 'georgefarrowgreen.com', privateKey: generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'), userHandle: Buffer.from(g!.member.id).toString('base64'), signCount: 1 } });
    await until('it’s this one', async () => { await q.goto(a.home); await ours(q); return true; }); await title(q, 'Sign in to InFlite');
    // the passkey they have isn't one that signs anybody in here, and there's a way on
    await q.getByRole('link', { name: 'Sign in as I did before' }).click(); await signs(q, g!.member); await until('it brought them back', async () => new URL(q.url()).pathname === '/signin'); await ours(q); await button(q, ON).click(); await settles(q, g!.member); await again(q);
  } finally { a.back('home'); await c.close(); }
});
test('sent on from 2. with no passkey: they carry on at inflite.ai as they did there, and it’s the same account', { skip, timeout: 170_000 }, async () => {
  a.lay('home'); const c = await someone(), db = await s.db('identity'); try {
    await c.addCookies([jar(await signInThere(g!, g!.maya))]); const p = await c.newPage(); await key(p); await p.goto(a.own); await p.waitForFunction(() => !!globalThis.hands && hands.data.state.value !== 'opening'); await p.evaluate(() => hands.session.carryOn()); await p.waitForFunction(() => hands.data.state.value === 'in'); const n = await db.prepare('SELECT count(*) AS n FROM accounts').first('n');
    a.sendsOn = true; await p.goto(a.own); await until('they’re sent on', async () => p.url().startsWith(a.home)); await button(p, ON).click(); await p.waitForFunction(() => globalThis.hands?.data.me.value?.name === 'Maya Rider'); assert.equal(await db.prepare('SELECT count(*) AS n FROM accounts').first('n'), n);
  } finally { a.sendsOn = false; a.back('home'); await c.close(); }
});
test('while their training is still in the older one, its pages open at inflite.ai as they did at 2.', { skip, timeout: 170_000 }, async () => {
  a.lay('home'); const c = await someone({ viewport: { width: 1366, height: 900 } }); try {
    await c.addCookies([jar(await signInThere(g!, g!.maya))]); const p = await c.newPage(); await key(p); await p.goto(a.home); await p.waitForFunction(() => !!globalThis.hands && hands.data.state.value !== 'opening'); await p.evaluate(() => hands.session.carryOn()); await p.waitForFunction(() => hands.data.me.value?.has.gen1);
    assert.equal(await p.evaluate(async () => (await hands.data.call('fitness.get')).home), 'older'); a.asked = []; await p.goto(`${a.home}/fitness/today`); /* (they're told what's on its way first, wherever they come in) */ await button(p, 'Go on').click(); const inside = p.frameLocator('iframe[title="Fitness"]'); await inside.locator('#stage > .view:not([hidden])').first().waitFor(); await until('it has what’s hers', async () => /\S/.test(await inside.locator('#stage').innerText()));
    const its = a.asked.filter((x) => x.path.startsWith('/api/fitness/')); assert.ok(its.some((x) => x.path.startsWith('/api/fitness/me'))); assert.deepEqual(its.filter((x) => x.status >= 500), []); assert.equal(new URL(p.url()).origin, a.home);
  } finally { a.back('home'); await c.close(); }
});
test('one release, before and after: what it sends people leads to inflite.ai from when it’s this one’s, and a week later 2. sends people there by itself', { skip, timeout: 170_000 }, async () => {
  const o = await device(a.browser, a.at(a.own), { ignoreHTTPSErrors: true }), { page: p } = o; try {
    await o.context.addCookies([jar(await signInThere(g!))]); await p.evaluate(async () => { await hands.session.carryOn(); await hands.session.addPasskey(); }); const link = () => p.evaluate(async () => new URL((await hands.data.confirmThen(() => hands.data.call('invite.make', { body: { role: 'member' } }))).url).origin), lives = async () => (await (await a.cloudflare.ask(`${a.own}/v2/health`)).json() as { lives: string | null }).lives, db = await s.db('identity'), moved = (days: number) => db.prepare("INSERT INTO settings (k, v, at) VALUES ('moved_at', '', ?1) ON CONFLICT (k) DO UPDATE SET at = ?1").bind(Date.now() - days * 864e5).run();
    // (it believes what it heard for a minute, and the test before this one may have had the address given)
    a.back('home'); await until('it leads to 2. while inflite.ai is the older one’s', async () => await link() === a.own, 80_000); assert.equal(await lives(), null);
    a.lay('home'); await moved(1); await until('and to inflite.ai once it’s this one’s', async () => { await new Promise((ok) => setTimeout(ok, 5000)); return await link() === a.home; }, 80_000); assert.equal(await lives(), null, 'nobody’s sent on in the first week'); await moved(8); await until('they are after it', async () => await lives() === a.home, 80_000);
  } finally { a.back('home'); await (await s.db('identity')).prepare("DELETE FROM settings WHERE k = 'moved_at'").run(); await o.close(); }
});
test('what else is at those addresses goes on: Weather’s, the older sign-in and account, its own names, and links from before', { skip, timeout: 110_000 }, async () => {
  a.lay('weather'); a.lay('home'); const get = async (url: string, o: { method?: string; headers?: Record<string, string>; body?: string } = {}) => { const r = await a.cloudflare.ask(url, { ...o, headers: { accept: 'text/html', ...o.headers } }); return { status: r.status, text: await r.text() }; }, two = /<meta name="inflite" content="2">/;
  try {
    const w = await get('https://weather.inflite.ai/'); assert.equal(w.status, 200); assert.match(w.text, /name="inflite-alone" content="weather" data-home="https:\/\/(2\.)?inflite\.ai"/);
    for (const path of ['/auth/', '/account/', '/identity-recovery.js']) { const r = await get(a.home + path); assert.equal(r.status, 200, path); assert.doesNotMatch(r.text, two, path); }
    // (what georgefarrowgreen.com and Astra for Mac ask, at the names it has of its own)
    for (const at of ['https://account.inflite.ai/api/account/me', 'https://auth.inflite.ai/']) { const r = await get(at); assert.ok(r.status < 500 && !two.test(r.text), `${at} ${r.status}`); } assert.equal((await get('https://account.inflite.ai/api/account/gen2/adopt', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 401);
    // links from an email or a notice of the older one's open where they lead now, and this one's own open at both of its addresses
    const d = await device(a.browser, a.at(a.home), { ignoreHTTPSErrors: true, path: '/#signin-today' }); try {
      const p = d.page; for (const [was, is] of [['/chats/#share=x', null], ['/notes/', '/library'], ['/calendar/#week', '/week']] as const) { await p.goto('about:blank'); await p.goto(a.home + was); await ours(p); if (is) await until(`${was} is ${is} now`, async () => new URL(p.url()).pathname === is); await button(p, 'Sign in with a passkey').waitFor(); }
      const code = (await s.invite()).split('#')[1]!; for (const at of [a.own, a.home]) { await p.goto(`${at}/join#${code}`); await button(p, /^I’m new here/).waitFor(); } await join(d, `${a.home}/join#${code}`, 'Uma'); assert.equal(await p.evaluate(() => hands.data.me.value?.name), 'Uma');
    } finally { await d.close(); }
  } finally { a.back('home'); a.back('weather'); }
});
