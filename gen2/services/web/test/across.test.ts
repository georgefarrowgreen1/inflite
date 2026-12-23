import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { RouteName } from '@inflite/contract'; import { testActor } from '@inflite/server/testing.ts'; import { world } from '../src/router.ts'; import { sweep } from '../src/across.ts';
import { OWN, answerOf, codeOf, requestFor, stage, type Stage } from './fake.ts';
const no = (code: string) => () => ({ ok: false, error: { code, message: 'No.' } }), at = '2026-12-20T10:00:00Z';
const go = (s: Stage, n: RouteName, body?: unknown) => s.go(requestFor(n, { headers: s.as('good'), body }));
const space = (o: object) => ({ ...(answerOf('spaces.make') as { space: object }).space, id: 'spc_home', name: 'Home', kind: 'household', role: 'owner', ...o });
const connection = (o: object) => ({ ...(answerOf('connections.set') as { connection: object }).connection, id: 'google', name: 'Google', kind: 'calendar', state: 'on', signIn: 'oauth', ...o });
const maya = (account: string) => testActor({ account, name: 'Maya' });
const quiet = async (f: () => Promise<void>) => { const old = console.error; console.error = () => {}; try { await f(); } finally { console.error = old; } };

/** Deleting it, as the page asks: now, or in a fortnight. */
const SURE = 'delete my account', leaves = '2027-01-05T10:00:00Z', goes = (s: Stage, more: object = {}) => go(s, 'me.delete', { sure: SURE, ...more });
const letters = (s: Stage) => s.asked.filter((a) => a.name === 'mail.notice').map((a) => a.call.body as unknown as { to: string; kind: string; values: object });
test('deleting an account now: everywhere else first, the account last, then its streams', async () => {
  const s = stage(); assert.equal((await goes(s, { now: true })).status, 200); await s.settle(); assert.deepEqual(s.names(), ['live.remove', 'mail.remove', 'core.remove', 'me.delete', 'live.end']); assert.ok(s.asked.every((a) => a.call.actor!.account === 'acc_test1'));
});
test('if one part can’t be deleted, the person is still here to try again', () => quiet(async () => {
  const s = stage(); s.answers['mail.remove'] = no('busy'); assert.equal(await codeOf(await goes(s, { now: true })), 'busy'); await s.settle(); assert.ok(!s.names().includes('me.delete')); assert.ok(!s.names().includes('core.remove'));
}));
test('asked to delete it, nothing goes yet: the other streams and apps end, this device stays in, and a letter says when', async () => {
  const s = stage(), post = { to: 'maya@home.example', kind: 'leaving', values: { leaves, zone: 'Europe/London' } }; let ended: string[] = []; const api = s.oauth.api.bind(s.oauth);
  s.oauth.api = (env) => ({ ...api(env), listUserGrants: async () => ({ items: [{ id: 'g1', clientId: 'c', metadata: { access: 'app_1' } }] }), revokeGrant: async (id: string) => { ended.push(id); } }) as never;
  s.answers['me.delete'] = () => ({ ok: true, leaves, post }); const r = await goes(s); assert.deepEqual(await r.json(), { ok: true, leaves }); await s.settle();
  assert.deepEqual(s.names().filter((n) => n.endsWith('.remove')), []); assert.deepEqual(s.asked.find((a) => a.name === 'live.end')!.call.body, { keep: 'ses_1' }); assert.deepEqual(ended, ['g1']); assert.deepEqual(letters(s), [post]); assert.equal(s.asked.find((a) => a.name === 'mail.notice')!.call.actor!.via, 'system');
});
test('an identity from before there was a date has deleted it by the time it answers, so nothing of theirs is left behind', async () => {
  const s = stage(); s.answers['me.delete'] = () => ({ ok: true }); assert.equal((await goes(s)).status, 200); await s.settle(); assert.deepEqual(s.names(), ['me.delete', 'live.remove', 'mail.remove', 'core.remove', 'live.end']); assert.equal(s.asked.at(-1)!.call.body && 'keep' in (s.asked.at(-1)!.call.body as unknown as object), false, 'and this device is signed out with the rest');
});
test('kept, what had stopped is started again, as someone who isn’t leaving', async () => {
  const s = stage({ actor: { leaving: true } }); assert.equal((await go(s, 'me.keep')).status, 200); await s.settle(); assert.deepEqual(s.names(), ['me.keep', 'live.sync']); const { actor } = s.asked[1]!.call; assert.deepEqual([actor!.account, actor!.via, 'leaving' in actor!], ['acc_test1', 'system', false]);
  s.answers['me.keep'] = no('cannot'); s.asked.length = 0; assert.equal(await codeOf(await go(s, 'me.keep')), 'cannot'); await s.settle(); assert.deepEqual(s.names(), ['me.keep'], 'too late, nothing starts');
});
test('while they’re leaving, looking brings nothing up to date', async () => { const s = stage({ actor: { leaving: true } }); assert.equal((await go(s, 'me.get')).status, 200); await s.settle(); assert.deepEqual(s.names(), ['me.get']); });
test('an export is one file of everything, as it arrives', async () => {
  const s = stage(); for (const [n, b] of [['identity.export', { me: 'Ada “A”' }], ['core.export', { items: [1, 2] }], ['mail.export', { messages: [], next: null }], ['live.export', null]] as const) s.answers[n] = () => Response.json(b);
  const r = await go(s, 'me.export'); assert.match(r.headers.get('content-disposition')!, /attachment; filename="inflite-\d{4}-\d\d-\d\d\.json"/); const x = await r.json() as Record<string, unknown>; assert.deepEqual([x.account, x.items, x.mail, x.connections], [{ me: 'Ada “A”' }, { items: [1, 2] }, [{ messages: [], next: null }], null]);
});
test('a large mailbox comes in parts, and all of them are in the file or there’s no file', () => quiet(async () => {
  const s = stage(), at: unknown[] = []; let down = false; for (const n of ['identity.export', 'core.export', 'live.export'] as const) s.answers[n] = () => Response.json({});
  s.answers['mail.export'] = (c) => { const { cursor } = c.query as { cursor?: string }; at.push(cursor ?? null); return cursor && down ? new Response('no', { status: 500 }) : Response.json(cursor ? { messages: ['three'], next: null } : { messages: ['one', '"next":"msg_x"}'], next: 'msg_2' }); };
  const x = await (await go(s, 'me.export')).json() as { mail: unknown }; assert.deepEqual(x.mail, [{ messages: ['one', '"next":"msg_x"}'], next: 'msg_2' }, { messages: ['three'], next: null }]); assert.deepEqual(at, [null, 'msg_2']);
  down = true; await assert.rejects(go(s, 'me.export').then((r) => r.text()), 'the file breaks off, so a browser says it failed');
}));
test('signed out is answered though the notifications’ service isn’t answering, and that’s still told', async () => {
  const s = stage(); let done = () => {}; s.answers['live.end'] = () => new Promise((y) => { done = () => y({ ok: true }); }); const r = await Promise.race([go(s, 'signout'), new Promise<null>((ok) => { setTimeout(() => ok(null), 3000); })]); const names = s.names(); done(); await s.settle();
  assert.equal(r?.status, 200); assert.deepEqual(names, ['signout', 'live.end']); assert.deepEqual(s.asked[1]!.call.body, { access: ['ses_1'] });
});
test('half an export is no export', () => quiet(async () => { const s = stage(); s.answers['mail.export'] = () => new Response('no', { status: 500 }); const r = await go(s, 'me.export'); assert.equal(await codeOf(r), 'source_down'); assert.match(await r.text(), /your mail/); }));
test('someone who joins is put in the space they were invited to, by whoever runs it, and isn’t told how', async () => {
  const s = stage(), joined = answerOf('join.finish') as { me: { account: string; name: string } }; s.answers['join.finish'] = () => ({ ...joined, enter: { space: 'spc_home', role: 'view', by: 'acc_maya' } }); s.answers['spaces.list'] = () => ({ spaces: [space({})] }); s.answers['actor.of'] = (c) => ({ actor: maya(c.actor!.account) });
  const r = await s.go(requestFor('join.finish')); assert.equal(r.status, 200, await r.clone().text()); assert.equal('enter' in (await r.json() as object), false); await s.settle();
  const e = s.asked.find((a) => a.name === 'spaces.enter')!.call; assert.equal(e.actor!.account, 'acc_maya'); assert.equal(e.actor!.via, 'system'); assert.ok(s.asked.filter((a) => a.name.startsWith('spaces.')).every((a) => a.call.actor!.name === 'Maya'), 'core keeps the name it’s given'); assert.deepEqual(e.params, { id: 'spc_home' }); assert.deepEqual(e.body, { account: joined.me.account, name: joined.me.name, role: 'view' });
});
test('an invitation from someone who no longer runs the space gets them in to InFlite, not to it', async () => {
  const s = stage(); s.answers['join.finish'] = () => ({ ...answerOf('join.finish') as object, enter: { space: 'spc_home', role: 'edit', by: 'acc_maya' } }); s.answers['spaces.list'] = () => ({ spaces: [space({ role: 'edit' })] }); s.answers['actor.of'] = () => ({ actor: maya('acc_maya') });
  const joins = async () => { assert.equal((await s.go(requestFor('join.finish'))).status, 200); await s.settle(); assert.ok(!s.names().includes('spaces.enter')); };
  await joins(); assert.ok(s.names().includes('spaces.list')); s.answers['actor.of'] = () => ({ actor: null }); s.asked.length = 0; await joins(); assert.ok(!s.names().includes('spaces.list'), 'or who has gone');
});
test('an invitation taken by someone already here puts them in the space as themselves, and one with nothing in it for them asks nobody', async () => {
  const s = stage({ actor: { name: 'Tom' } }), accept = async () => { s.asked.length = 0; const r = await go(s, 'invite.accept'); assert.equal(r.status, 200, await r.clone().text()); await s.settle(); return r.json(); }; s.answers['spaces.list'] = () => ({ spaces: [space({})] }); s.answers['actor.of'] = (c) => ({ actor: maya(c.actor!.account) });
  s.answers['invite.accept'] = () => ({ space: { name: 'Home', kind: 'household' }, already: false, enter: { space: 'spc_home', role: 'edit', by: 'acc_maya' } }); assert.deepEqual(await accept(), { space: { name: 'Home', kind: 'household' }, already: false });
  const e = s.asked.find((a) => a.name === 'spaces.enter')!.call; assert.equal(e.actor!.account, 'acc_maya'); assert.deepEqual([e.params, e.body], [{ id: 'spc_home' }, { account: 'acc_test1', name: 'Tom', role: 'edit' }]);
  // (identity asks for it again for a few minutes, in case the first time stopped before they were let in)
  const again = (members: object[]) => { s.answers['spaces.list'] = () => ({ spaces: [space({ members })] }); s.answers['invite.accept'] = () => ({ space: { name: 'Home', kind: 'household' }, already: true, enter: { space: 'spc_home', role: 'edit', by: 'acc_maya' } }); return accept(); };
  await again([]); assert.ok(s.names().includes('spaces.enter'), 'taken twice, and not in yet'); await again([{ account: 'acc_test1', name: 'Tom', role: 'view' }]); assert.ok(!s.names().includes('spaces.enter'), 'in already, and may only look since then');
  s.answers['invite.accept'] = () => ({ space: null, already: true }); await accept(); assert.deepEqual(s.names(), ['invite.accept']);
});
test('opening an invitation answers the same, and as soon, when a letter goes to whoever it was for', () => quiet(async () => {
  const s = stage(), plain = answerOf('join.start') as object, start = async (o: object) => { s.asked.length = 0; s.answers['join.start'] = () => ({ ...plain, ...o }); const r = await s.go(requestFor('join.start')); return [r.status, await r.text(), [...r.headers.keys()]]; }, post = { to: 'maya@home.example', kind: 'invited', values: {} };
  const without = await start({}); await s.settle(); assert.deepEqual(letters(s), []); let done = () => {}; s.answers['mail.notice'] = () => new Promise((y) => { done = () => y({ ok: true }); });
  assert.deepEqual(await start({ post }), without, 'answered while the letter’s still going'); assert.deepEqual(letters(s), [post]); done(); await s.settle(); s.answers['mail.notice'] = no('source_down'); assert.deepEqual(await start({ post }), without, 'and when it can’t go'); await s.settle();
}));
test('any letter identity gives goes, though the contract doesn’t mention it', async () => {
  const s = stage(), post = { to: 'maya@home.example', kind: 'security', values: { title: 'A passkey was added' } }; s.answers['passkey.finish'] = () => ({ id: 'pk1', post }); assert.deepEqual(await (await go(s, 'passkey.finish')).json(), { id: 'pk1' }); await s.settle(); assert.deepEqual(letters(s), [post]);
  s.answers['email.confirm'] = () => ({ ...answerOf('me.get') as object, post: { ...post, kind: 'email-changed' } }); assert.equal((await go(s, 'email.confirm')).status, 200); await s.settle(); assert.deepEqual(letters(s).map((l) => l.kind), ['security', 'email-changed']);
});
test('a new address waits for its code to go, and says so when it can’t', () => quiet(async () => {
  const s = stage(), to = 'maya@new.example', post = { to, kind: 'email-code', values: { code: '123456' } }; s.answers['email.change'] = () => ({ to, expires: at, post }); const change = async () => { const r = await go(s, 'email.change', { email: to }), t = await r.text(); assert.doesNotMatch(t, /123456/); return [r.status, JSON.parse(t)] as [number, { error?: { code: string; message: string; field?: string } }]; };
  assert.deepEqual(await change(), [200, { to, expires: at }]); await s.settle(); assert.equal(letters(s).length, 1, 'once'); const refuse = async (code: string, message: string, field?: string) => { s.answers['mail.notice'] = () => ({ ok: false, error: { code, message, field } }); const [, { error }] = await change(); await s.settle(); return [error!.code, error!.message, error!.field]; };
  assert.deepEqual(await refuse('source_down', 'InFlite can’t send email yet.'), ['source_down', 'InFlite can’t send email yet, so your address can’t be changed.', undefined]); assert.deepEqual(await refuse('cannot', 'Email can’t reach that address.', 'to'), ['cannot', 'Email can’t reach that address.', 'email']); assert.deepEqual(await refuse('slow_down', 'InFlite can’t send any more email today.'), ['slow_down', 'InFlite can’t send any more email today.', undefined]);
}));
test('an old address put back signs every device and app out, for whoever’s it was, and nobody’s told who', async () => {
  const s = stage(); s.answers['email.undo'] = () => ({ email: 'maya@home.example', signedOut: 'acc_maya' }); const r = await s.go(requestFor('email.undo')); assert.deepEqual(await r.json(), { email: 'maya@home.example' }); await s.settle(); const e = s.asked.find((a) => a.name === 'live.end')!.call; assert.deepEqual([e.actor!.account, e.body], ['acc_maya', {}]);
  s.asked.length = 0; s.answers['email.undo'] = () => ({ email: null }); await s.go(requestFor('email.undo')); await s.settle(); assert.deepEqual(s.names(), ['email.undo'], 'a link that’s been used ends nothing');
});
test('only whoever runs a space can invite people to it, and its name comes from core', async () => {
  const s = stage(), invite = (o: object) => go(s, 'invite.make', { role: 'guest', space: 'spc_home', spaceName: 'Bank', ...o }); s.answers['spaces.list'] = () => ({ spaces: [space({})] });
  assert.equal((await invite({})).status, 200); assert.deepEqual([(s.asked.at(-1)!.call.body as unknown as { spaceName: string }).spaceName, (s.asked.at(-1)!.call.body as unknown as { spaceKind: string }).spaceKind], ['Home', 'household']);
  s.asked.length = 0; assert.equal(await codeOf(await invite({ space: 'spc_other' })), 'not_found'); assert.equal(await codeOf(await invite({ space: 'me' })), 'bad_request'); s.answers['spaces.list'] = () => ({ spaces: [space({ role: 'edit' })] }); assert.equal(await codeOf(await invite({})), 'not_allowed'); assert.ok(!s.names().includes('invite.make'));
  await invite({ space: undefined }); assert.equal((s.asked.at(-1)!.call.body as unknown as { spaceName?: string }).spaceName, undefined, 'a name nobody checked is dropped');
});
test('the list of access has connections and webhooks in it, and each ends where it lives', async () => {
  const s = stage(); s.answers['connections.list'] = () => ({ connections: [connection({ connected: at }), connection({ id: 'garmin', state: 'off' }), connection({ id: 'health', name: 'Health', signIn: 'key' })] }); s.answers['hooks.list'] = () => ({ hooks: [{ id: 'hk1', url: 'https://hooks.example/a?key=private', events: [], state: 'on', made: at }] }); s.answers['access.list'] = () => ({ access: [], recent: [] });
  const t = await (await go(s, 'access.list')).text(), { access } = JSON.parse(t) as { access: { id: string; kind: string; name: string }[] }; assert.deepEqual(access.map((a) => [a.id, a.kind, a.name]), [['connection:google', 'connection', 'Google'], ['connection:health', 'key', 'Health'], ['hook:hk1', 'connection', 'hooks.example']]); assert.doesNotMatch(t, /private/);
  const end = async (id: string) => { s.asked.length = 0; const r = await s.go(`/v2/access/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { ...s.as('good'), origin: OWN } }); assert.equal(r.status, 200); await s.settle(); return s.asked.map((a) => [a.name, (a.call.params as { id?: string }).id]); };
  assert.deepEqual(await end('connection:google'), [['connections.end', 'google']]); assert.deepEqual(await end('hook:hk1'), [['hooks.remove', 'hk1']]); assert.deepEqual(await end('ses_2'), [['access.end', 'ses_2'], ['live.end', undefined]]);
  s.answers['hooks.list'] = no('busy'); assert.match(await (await go(s, 'access.list')).text(), /couldn’t be checked/, 'a list that’s short says so');
});
test('"this wasn’t me" also ends connections, keys, webhooks and streams, and keeps what they brought', async () => {
  const s = stage(); s.answers['access.notme'] = () => ({ ended: 3 }); let left = [connection({}), connection({ id: 'health', signIn: 'key' }), connection({ id: 'garmin', state: 'off' }), connection({ id: 'gen1-notes', kind: 'inflite' })]; s.answers['connections.list'] = () => ({ connections: left }); s.answers['hooks.list'] = () => ({ hooks: [{ id: 'hk1', url: 'https://hooks.example/a', events: [], state: 'on' }] });
  const said = async () => (await (await go(s, 'access.notme')).json() as { ended: number }).ended, ended = () => s.asked.filter((a) => a.name === 'connections.end').map((a) => [(a.call.params as unknown as { id: string }).id, a.call.query]); assert.equal(await said(), 6); assert.deepEqual(ended(), [['google', { keep: true }], ['health', { keep: true }]]); assert.ok(s.names().includes('hooks.remove') && s.names().includes('live.end'));
  await quiet(async () => { s.asked.length = 0; s.answers['connections.end'] = (c) => { const { id } = c.params as unknown as { id: string }; if (id === 'google') return no('busy')(); left = left.filter((x) => (x as { id?: string }).id !== id); return { ok: true }; }; assert.equal(await said(), 5, 'one that isn’t answering doesn’t keep the rest'); assert.ok(ended().some(([id]) => id === 'health')); });
});
test('someone let back in is told which spaces the account is in, as whoever it is, and still gets in when that can’t be read', () => quiet(async () => {
  const s = stage(), whose = { account: 'acc_maya', name: 'Maya', email: null, joined: at }; s.answers['spaces.list'] = () => ({ spaces: [space({ id: 'me', kind: 'private', name: 'Only me' }), space({}), space({ id: 'spc_club', kind: 'group', name: 'Ride club' })] }); const wait = async (o: object) => { s.asked.length = 0; s.answers['recover.wait'] = () => o; const r = await s.go(requestFor('recover.wait')); assert.equal(r.status, 200, await r.clone().text()); return await r.json() as { whose?: object }; };
  assert.deepEqual((await wait({ state: 'ready', by: 'Tom', whose })).whose, { ...whose, spaces: ['Home', 'Ride club'] }); const { actor } = s.asked.find((a) => a.name === 'spaces.list')!.call; assert.deepEqual([actor!.account, actor!.name, actor!.via], ['acc_maya', 'Maya', 'system']); s.answers['spaces.list'] = no('busy'); assert.deepEqual((await wait({ state: 'ready', by: 'Tom', whose })).whose, whose);
  assert.equal((await wait({ state: 'held', by: 'Tom', from: at })).whose, undefined); assert.equal(s.asked.some((a) => a.name === 'spaces.list'), false, 'and nothing’s looked up before then');
}));
test('a new name reaches the spaces they’re in', async () => {
  const s = stage(), me = answerOf('me.get') as object; s.answers['me.change'] = (c) => ({ ...me, name: (c.body as unknown as { name?: string }).name ?? 'Maya' }); const change = async (body: object) => { s.asked.length = 0; assert.equal((await s.go(requestFor('me.change', { headers: s.as('good'), body }))).status, 200); return s.asked.filter((a) => a.name === 'spaces.list').map((a) => a.call.actor!.name); };
  assert.deepEqual(await change({ name: 'Maya Okafor' }), ['Maya Okafor']); assert.deepEqual(await change({ theme: 'dark' }), []);
});
test('ending the others, or one of them, says which streams go on', async () => {
  for (const n of ['signout.others', 'access.notme'] as const) { const s = stage(); s.answers['connections.list'] = () => ({ connections: [] }); s.answers['hooks.list'] = () => ({ hooks: [] }); assert.equal((await go(s, n)).status, 200); assert.deepEqual(s.asked.find((a) => a.name === 'live.end')!.call.body, { keep: 'ses_1' }, n); }
  const s = stage(); assert.equal((await s.go('/v2/access/ses_2', { method: 'DELETE', headers: { ...s.as('good'), origin: OWN } })).status, 200); assert.deepEqual(s.asked.find((a) => a.name === 'live.end')!.call.body, { access: ['ses_2'] });
});
test('signing out closes that device’s stream', async () => { const s = stage(); assert.equal((await go(s, 'signout')).status, 200); assert.deepEqual(s.asked.find((a) => a.name === 'live.end')!.call.body, { access: ['ses_1'] }); });
test('the day says which sources couldn’t be read, and never waits long to find out', async () => {
  const s = stage(); s.answers['connections.list'] = () => ({ connections: [connection({ state: 'signed-out', lastSync: at }), connection({ id: 'x' })] }); const day = async () => (await (await go(s, 'day.get')).json() as { missing: { source: string; message: string }[] }).missing;
  assert.deepEqual((await day()).map((m) => [m.source, m.message]), [['google', 'Google needs you to sign in again.']]);
  s.answers['connections.list'] = () => new Promise(() => {}); const t = Date.now(); assert.deepEqual(await day(), []); assert.ok(Date.now() - t < 1500);
});
test('looking brings connections up to date once a minute, not on every request', async () => { const s = stage(); for (let i = 0; i < 3; i++) await go(s, 'day.get'); await s.settle(); assert.equal(s.names().filter((n) => n === 'live.sync').length, 1); });
test('the sweep removes who has gone, account last, and one failing doesn’t stop the next', () => quiet(async () => {
  const s = stage(); s.answers['identity.gone'] = () => ({ accounts: ['acc_a', 'acc_b'] }); s.answers['core.remove'] = (c) => c.actor!.account === 'acc_a' ? no('busy')() : { ok: true };
  assert.deepEqual(await sweep(world(s.env, { waitUntil() {} }, OWN, s.oauth)), { removed: 1, failed: 1 }); assert.deepEqual(s.asked.filter((a) => a.name === 'identity.remove').map((a) => a.call.actor!.account), ['acc_b']);
}));
test('the sweep: only those whose time is up, told by a letter once they’ve gone, and stopping halfway is finished next day', () => quiet(async () => {
  const s = stage(), here = new Map([['acc_a', 'maya@home.example'], ['acc_b', null], ['acc_c', 'tom@home.example']]); let stuck = true; const night = async () => { s.asked.length = 0; const r = await sweep(world(s.env, { waitUntil(p: Promise<unknown>) { waits.push(p); } }, OWN, s.oauth)); await Promise.all(waits.splice(0)); return r; }, waits: Promise<unknown>[] = [];
  s.answers['identity.gone'] = () => ({ accounts: [...here.keys()].filter((id) => id !== 'acc_c') }); s.answers['identity.reach'] = (c) => ({ name: 'Maya', email: here.get(c.actor!.account), owner: null, zone: 'UTC', quiet: null, off: [], ride: null }); s.answers['identity.remove'] = (c) => { here.delete(c.actor!.account); return { ok: true }; };
  s.answers['core.remove'] = (c) => stuck && c.actor!.account === 'acc_a' ? no('busy')() : { ok: true }; assert.deepEqual(await night(), { removed: 1, failed: 1 }); assert.deepEqual([...here.keys()], ['acc_a', 'acc_c']); assert.deepEqual(letters(s), [], 'nothing’s said of one that isn’t finished, or that has no address');
  stuck = false; assert.deepEqual(await night(), { removed: 1, failed: 0 }); assert.deepEqual([...here.keys()], ['acc_c']); assert.deepEqual(letters(s), [{ to: 'maya@home.example', kind: 'left', values: {} }]); const n = s.names(); assert.ok(n.indexOf('identity.reach') < n.indexOf('live.remove') && n.indexOf('mail.notice') > n.indexOf('identity.remove')); assert.ok(!s.asked.some((a) => a.call.actor!.account === 'acc_c'));
  here.set('acc_a', 'maya@home.example'); s.answers['identity.reach'] = no('cannot'); assert.deepEqual(await night(), { removed: 1, failed: 0 }, 'an address that can’t be read keeps nobody');
}));
