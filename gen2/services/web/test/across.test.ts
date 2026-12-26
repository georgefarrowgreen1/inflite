import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { RouteName } from '@inflite/contract'; import { testActor } from '@inflite/server/testing.ts'; import { world } from '../src/router.ts'; import { sweep, ties } from '../src/across.ts';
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
  const s = stage(); assert.equal((await goes(s, { now: true })).status, 200); await s.settle(); assert.deepEqual(s.names(), ['drive.leave', 'live.remove', 'mail.remove', 'chat.remove', 'chat.ties', 'core.remove', 'jobs.stop', 'me.delete', 'live.end', 'chat.remove', 'live.remove']); assert.ok(s.asked.every((a) => a.call.actor!.account === 'acc_test1'));
});
test('a page of theirs that opens as they go leaves nobody in Chat, whom everyone’s chats would wait for, and nothing begun in Live', () => quiet(async () => {
  for (const how of ['now', 'the owner', 'the sweep'] as const) {
    const s = stage({ actor: { role: 'owner', fresh: true } }), chat = new Set(['acc_kit', 'acc_test1']), live = new Set(chat), id = how === 'now' ? 'acc_test1' : 'acc_kit'; let fails = 1;
    s.answers['people.remove'] = () => ({ leaves: null }); s.answers['identity.gone'] = () => ({ accounts: [id] });
    // (one that was let in before they went is put in Chat again, after they were taken out of it)
    s.answers['core.remove'] = () => { chat.add(id); live.add(id); return { ok: true }; }; s.answers['live.remove'] = (c) => { live.delete(c.actor!.account); return { ok: true }; }; s.answers['chat.remove'] = (c) => { if (!chat.has(id) || s.names().includes('core.remove') && fails-- > 0) return no('busy')(); chat.delete(c.actor!.account); return { ok: true }; };
    if (how === 'now') assert.equal((await goes(s, { now: true })).status, 200); else if (how === 'the sweep') assert.deepEqual(await sweep(world(s.env, { waitUntil() {} }, OWN, s.oauth)), { removed: 1, failed: 0 });
    else assert.equal((await s.go('/v2/owner/people/acc_kit', { method: 'DELETE', headers: { ...s.as('good'), origin: OWN, 'content-type': 'application/json' }, body: JSON.stringify({ sure: true, now: true }) })).status, 200);
    for (let i = 0; i < 40 && (chat.has(id) || live.has(id)); i++) { await s.settle(); await new Promise((ok) => setTimeout(ok, 50)); } assert.deepEqual([chat.has(id), live.has(id)], [false, false], how);
  }
}));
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
  const s = stage(); s.answers['me.delete'] = () => ({ ok: true }); assert.equal((await goes(s)).status, 200); await s.settle(); assert.deepEqual(s.names(), ['me.delete', 'drive.leave', 'live.remove', 'mail.remove', 'chat.remove', 'chat.ties', 'core.remove', 'jobs.stop', 'live.end']); assert.equal(s.asked.at(-1)!.call.body && 'keep' in (s.asked.at(-1)!.call.body as unknown as object), false, 'and this device is signed out with the rest');
});
test('kept, what had stopped is started again, as someone who isn’t leaving', async () => {
  const s = stage({ actor: { leaving: true } }); assert.equal((await go(s, 'me.keep')).status, 200); await s.settle(); assert.deepEqual(s.names(), ['me.keep', 'live.sync']); const { actor } = s.asked[1]!.call; assert.deepEqual([actor!.account, actor!.via, 'leaving' in actor!], ['acc_test1', 'system', false]);
  s.answers['me.keep'] = no('cannot'); s.asked.length = 0; assert.equal(await codeOf(await go(s, 'me.keep')), 'cannot'); await s.settle(); assert.deepEqual(s.names(), ['me.keep'], 'too late, nothing starts');
});
test('while they’re leaving, looking brings nothing up to date', async () => { const s = stage({ actor: { leaving: true } }); assert.equal((await go(s, 'me.get')).status, 200); await s.settle(); assert.deepEqual(s.names(), ['me.get']); });
test('an export is one file of everything, as it arrives', async () => {
  const s = stage(); for (const [n, b] of [['identity.export', { me: 'Ada “A”' }], ['core.export', { items: [1, 2] }], ['mail.export', { messages: [], next: null }], ['chat.export', { chats: [], next: null }], ['live.export', null]] as const) s.answers[n] = () => Response.json(b);
  const r = await go(s, 'me.export'); assert.match(r.headers.get('content-disposition')!, /attachment; filename="inflite-\d{4}-\d\d-\d\d\.json"/); const x = await r.json() as Record<string, unknown>; assert.deepEqual([x.account, x.items, x.mail, x.chats, x.connections], [{ me: 'Ada “A”' }, { items: [1, 2] }, [{ messages: [], next: null }], [{ chats: [], next: null }], null]);
});
test('a large mailbox, or years of chats, comes in parts, and all of them are in the file or there’s no file', () => quiet(async () => {
  const s = stage(), at: unknown[] = []; let down = false; for (const n of ['identity.export', 'core.export', 'live.export'] as const) s.answers[n] = () => Response.json({}); s.answers['chat.export'] = (c) => Response.json((c.query as { cursor?: string }).cursor === 'cht_a-9' ? { said: [2], next: null } : { said: [1], next: 'cht_a-9' });
  s.answers['mail.export'] = (c) => { const { cursor } = c.query as { cursor?: string }; at.push(cursor ?? null); return cursor && down ? new Response('no', { status: 500 }) : Response.json(cursor ? { messages: ['three'], next: null } : { messages: ['one', '"next":"msg_x"}'], next: 'msg_2' }); };
  const x = await (await go(s, 'me.export')).json() as { mail: unknown; chats: unknown }; assert.deepEqual(x.chats, [{ said: [1], next: 'cht_a-9' }, { said: [2], next: null }]); assert.deepEqual(x.mail, [{ messages: ['one', '"next":"msg_x"}'], next: 'msg_2' }, { messages: ['three'], next: null }]); assert.deepEqual(at, [null, 'msg_2']);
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
  await again([]); assert.deepEqual(s.asked.find((a) => a.name === 'spaces.enter')!.call.body, { account: 'acc_test1', name: 'Tom', role: 'edit', again: true }, 'taken twice, and not in yet: core knows if they were'); await again([{ account: 'acc_test1', name: 'Tom', role: 'view' }]); assert.ok(!s.names().includes('spaces.enter'), 'in already, and may only look since then');
  s.answers['invite.accept'] = () => ({ space: null, already: true }); await accept(); assert.ok(!s.names().includes('spaces.enter'));
});
test('across a block nobody’s let in: the invitation isn’t used, and it’s said as of one that can’t be', async () => {
  const s = stage(); s.answers['invite.whose'] = () => ({ by: 'acc_maya' }); s.answers['people.apart'] = () => ({ apart: true }); const r = await go(s, 'invite.accept'), t = await r.text(); assert.equal(r.status, 404); assert.match(t, /has been used, taken back or run out/); assert.doesNotMatch(t, /block|maya/i); assert.deepEqual(s.names(), ['invite.whose', 'people.apart']);
  const q = s.asked[1]!.call; assert.deepEqual([q.actor!.account, q.params], ['acc_test1', { account: 'acc_maya' }]);
  // (one of their own, one that's InFlite's, and one that's been used are for identity to answer)
  for (const by of ['acc_test1', null]) { s.asked.length = 0; s.answers['invite.whose'] = () => ({ by }); assert.equal((await go(s, 'invite.accept')).status, 200); assert.ok(!s.names().includes('people.apart')); }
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
test('an old address put back ends what was connected since it was changed, keeping what that brought, and nothing from before', async () => {
  const s = stage(), hook = (id: string, made?: string) => ({ id, url: 'https://hooks.example/a', events: [], state: 'on', ...(made ? { made } : {}) }); s.answers['email.undo'] = () => ({ email: 'maya@home.example', signedOut: 'acc_maya', since: '2026-12-20T09:00:00.000Z' });
  s.answers['connections.list'] = () => ({ connections: [connection({ id: 'icloud', connected: '2026-12-01T09:00:00.000Z', lastSync: '2026-12-21T09:00:00.000Z' }), connection({ id: 'google', connected: '2026-12-20T10:00:00.000Z' }), connection({ id: 'strava', connected: undefined })] }); s.answers['hooks.list'] = () => ({ hooks: [hook('hk1', '2026-12-01T09:00:00.000Z'), hook('hk2', '2026-12-20T10:00:00.000Z'), hook('hk3')] });
  const r = await s.go(requestFor('email.undo')); assert.deepEqual(await r.json(), { email: 'maya@home.example' }); await s.settle(); const of = (n: string) => s.asked.filter((a) => a.name === n).map((a) => [a.call.actor!.account, (a.call.params as unknown as { id: string }).id, a.call.query]); assert.deepEqual([of('connections.end'), of('hooks.remove')], [[['acc_maya', 'google', { keep: true }]], [['acc_maya', 'hk2', {}]]]);
});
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
  assert.deepEqual(await end('connection:google'), [['connections.end', 'google']]); assert.deepEqual(await end('hook:hk1'), [['hooks.remove', 'hk1']]); assert.deepEqual(await end('ses_2'), [['access.end', 'ses_2'], ['live.end', undefined], ['jobs.stop', undefined]]);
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
  // (one that's named for what it is says which it was)
  s.answers['connections.list'] = () => ({ connections: [connection({ id: 'imap', name: 'Another mailbox', account: 'maya@home.example', state: 'failing', note: 'This mailbox isn’t answering. InFlite will keep trying.' }), connection({ id: 'calendar-link', name: 'Calendar link', state: 'signed-out' })] });
  assert.deepEqual((await day()).map((m) => m.message), ['maya@home.example isn’t answering. InFlite will keep trying.', 'A calendar you follow needs you to sign in again.']);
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
test('the sweep leaves what somebody who never came had said with their friends, as removing them at once does, wherever that had stopped', () => quiet(async () => {
  for (const at of ['live.remove', 'mail.remove', 'chat.remove', 'core.remove', 'identity.remove', null] as const) {
    const s = stage({ actor: { role: 'owner', fresh: true } }), here = new Set(['acc_kit', 'acc_tom']), w = world(s.env, { waitUntil() {} }, OWN, s.oauth), bodies = () => s.asked.filter((a) => a.name === 'chat.remove').map((a) => [a.call.actor!.account, a.call.body]); s.answers['people.remove'] = () => ({ leaves: null }); if (at) s.answers[at] = no('cannot');
    assert.equal((await s.go('/v2/owner/people/acc_kit', { method: 'DELETE', headers: { ...s.as('good'), origin: OWN, 'content-type': 'application/json' }, body: JSON.stringify({ sure: true, now: true }) })).status, 200); await s.settle(); const hand = bodies().at(-1); if (hand) assert.deepEqual(hand, ['acc_kit', { never: true }], `${at}`);
    s.answers['identity.gone'] = () => ({ accounts: [...here], never: [...here].filter((id) => id === 'acc_kit') }); if (at) assert.deepEqual(await sweep(w), { removed: 0, failed: 2 }); if (at) delete s.answers[at]; s.asked.length = 0; s.answers['identity.remove'] = (c) => { here.delete(c.actor!.account); return { ok: true }; };
    assert.deepEqual(await sweep(w), { removed: 2, failed: 0 }); assert.deepEqual(bodies(), [['acc_kit', { never: true }], ['acc_kit', { never: true }], ['acc_tom', undefined], ['acc_tom', undefined]], `${at}`); assert.deepEqual(await sweep(w), { removed: 0, failed: 0 });
  }
}));

/* ---- chat ---- */
const K = 'K'.repeat(87), said = (s: Stage, n: RouteName) => s.asked.filter((a) => a.name === n).map((a) => ({ as: a.call.actor!.account, name: a.call.actor!.name, via: a.call.actor!.via, params: a.call.params as unknown as Record<string, string>, body: a.call.body as unknown as Record<string, unknown> }));
const from = (s: Stage, path: string, method: string, body?: unknown) => s.go(path, { method, headers: { ...s.as('good'), origin: OWN, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
/** Identity's side: everyone there is, by their account. */
const people = (s: Stage, all: Record<string, object>) => { s.answers['keys.chat'] = (c) => { const p = all[(c.params as unknown as { account: string }).account]; return p ?? no('not_found')(); }; };
/** Chat's side of who's met and who's parted: each is kept until core has heard of it as it is now. */
interface Tie { account: string; other: string; name: string; friends: boolean; blocked: boolean; at: number }
function pretend(s: Stage) {
  const owed = new Map<string, Tie>(), core: string[] = []; let n = 0; const key = (t: { account: string; other: string }) => `${t.account} ${t.other}`;
  s.answers['chat.ties'] = () => ({ ties: [...owed.values()].slice(0, 100) }); s.answers['chat.ties.told'] = (c) => { for (const t of (c.body as unknown as { told: Tie[] }).told) if (owed.get(key(t))?.at === t.at) owed.delete(key(t)); return { ok: true }; };
  for (const w of ['people.met', 'people.parted'] as const) s.answers[w] = (c) => { const b = c.body as unknown as Tie; core.push(`${w.slice(7)} ${b.account} ${b.other}${b.blocked ? ' blocked' : ''}`); return { ok: true }; };
  return { owed, core, tie: (account: string, other: string, o: Partial<Tie> = {}) => { const t = { account, other, name: other.slice(4), friends: true, blocked: false, at: ++n, ...o }; owed.set(key(t), t); } };
}
const TOM = 'acc_tom', ME = 'acc_test1';

test('opening Chat: who they are comes from identity and never from the page, and isn’t asked again each time', async () => {
  const s = stage(); people(s, { [ME]: { key: K, name: 'Ada', handle: 'ada', gen1: 'g1' } });
  assert.equal((await from(s, '/v2/chats/me', 'PUT', { key: 'E'.repeat(87), name: 'Someone else' })).status, 200); assert.deepEqual(s.names().slice(0, 2), ['keys.chat', 'chat.enter']); assert.ok(s.names().includes('chat.start'));
  assert.deepEqual(said(s, 'chat.enter'), [{ as: ME, name: 'Ada', via: 'system', params: {}, body: { key: K, name: 'Ada', handle: 'ada', gen1: 'g1' } }]); assert.equal(said(s, 'chat.start')[0]!.body, undefined, 'what a page adds is dropped');
  await s.settle(); s.asked.length = 0; assert.equal((await go(s, 'chat.start')).status, 200); assert.deepEqual(s.names(), ['chat.start']);
});
test('someone with no key yet is looked at each time, so that nobody writes to them with none', async () => {
  const s = stage(); people(s, { [ME]: { key: null, name: 'Ada' } }); for (let i = 0; i < 2; i++) assert.equal((await go(s, 'chat.start')).status, 200); assert.equal(said(s, 'chat.enter').length, 2); assert.deepEqual(said(s, 'chat.enter')[0]!.body, { key: null, name: 'Ada' });
});
test('a new Chat key reaches Chat, and so do the first one and a new name', async () => {
  const s = stage(); let key: string | null = K, name = 'Ada'; s.answers['keys.chat'] = () => ({ key, name }); s.answers['me.change'] = (c) => ({ ...answerOf('me.get') as object, name: name = (c.body as unknown as { name?: string }).name ?? name }); await go(s, 'chat.start');
  const heard = async (f: () => Promise<Response>) => { s.asked.length = 0; const r = await f(); assert.equal(r.status, 200, await r.clone().text()); return said(s, 'chat.enter').map((x) => x.body); };
  key = 'L'.repeat(87); assert.deepEqual(await heard(() => from(s, '/v2/keys/sealed/chat', 'PUT', { iv: 'AAAA', box: 'AAAA', epoch: 1, pub: 'M'.repeat(87) })), [{ key, name }], 'the one identity has, whatever the page said'); assert.deepEqual(await heard(() => from(s, '/v2/keys/sealed/ask', 'PUT', { iv: 'AAAA', box: 'AAAA', epoch: 1 })), [], 'Ask’s is none of its business');
  assert.deepEqual(await heard(() => go(s, 'keys.start')), [{ key, name }]); assert.deepEqual(await heard(() => go(s, 'me.change', { name: 'Ada Reed' })), [{ key, name: 'Ada Reed' }]); assert.deepEqual(await heard(() => go(s, 'me.change', { theme: 'dark' })), []);
});
test('a new name or key that Chat didn’t hear is given again the next time they open it, however soon', () => quiet(async () => {
  const s = stage(); let name = 'Ada'; s.answers['keys.chat'] = () => ({ key: K, name }); s.answers['me.change'] = () => ({ ...answerOf('me.get') as object, name: name = 'Ada Reed' }); await go(s, 'chat.start'); s.answers['chat.enter'] = no('busy'); assert.equal((await go(s, 'me.change', { name: 'Ada Reed' })).status, 200); await s.settle();
  s.answers['chat.enter'] = () => ({ changed: true }); s.asked.length = 0; await go(s, 'chat.start'); assert.deepEqual(said(s, 'chat.enter').map((x) => x.body.name), ['Ada Reed']);
}));
test('an invitation says it’s a friend’s, whether or not it’s to a space too', async () => {
  const s = stage(); s.answers['spaces.list'] = () => ({ spaces: [space({})] }); for (const o of [{}, { space: 'spc_home' }]) assert.equal((await go(s, 'invite.make', { role: 'member', friend: true, ...o })).status, 200); assert.deepEqual(said(s, 'invite.make').map((x) => x.body.friend), [true, true]);
});
test('a key that was refused goes nowhere', () => quiet(async () => { const s = stage(); s.answers['keys.seal'] = no('confirm'); assert.equal(await codeOf(await from(s, '/v2/keys/sealed/chat', 'PUT', { iv: 'AAAA', box: 'AAAA', epoch: 1, pub: K })), 'confirm'); await s.settle(); assert.ok(!s.names().includes('chat.enter')); }));

const joins = async (s: Stage, o: object) => { const joined = answerOf('join.finish') as { me: object }; s.answers['join.finish'] = () => ({ me: { ...joined.me, account: 'acc_maya', name: 'Maya' }, ...o }); const r = await s.go(requestFor('join.finish')); return { status: r.status, text: await r.text() }; };
test('someone invited by a friend can chat with them at once, though neither has opened Chat', async () => {
  const s = stage(), c = pretend(s); people(s, { acc_maya: { key: K, name: 'Maya' }, [TOM]: { key: null, name: 'Tom' } }); s.answers['chat.pair'] = () => { c.tie('acc_maya', TOM); c.tie(TOM, 'acc_maya'); return { chat: 'cht_1' }; };
  const r = await joins(s, { pal: TOM }); assert.equal(r.status, 200, r.text); assert.doesNotMatch(r.text, /acc_tom|pal/, 'and nothing says whose account it is'); assert.deepEqual(said(s, 'chat.enter').map((x) => [x.as, x.body.name]), [['acc_maya', 'Maya'], [TOM, 'Tom']]);
  assert.deepEqual(said(s, 'chat.pair').map((x) => [x.as, x.via, x.body]), [['acc_maya', 'system', { other: TOM }]]); assert.deepEqual(c.core.sort(), ['met acc_maya acc_tom', 'met acc_tom acc_maya']); assert.ok(s.names().indexOf('chat.pair') > s.names().lastIndexOf('chat.enter')); assert.equal(c.owed.size, 0);
});
test('invited without friendship: Chat knows them, and they’re nobody’s friend yet', async () => { const s = stage(); people(s, { acc_maya: { key: K, name: 'Maya' } }); assert.equal((await joins(s, {})).status, 200); assert.equal(said(s, 'chat.enter').length, 1); assert.ok(!s.names().includes('chat.pair')); });
test('they still join when Chat isn’t answering, and are friends once it does', () => quiet(async () => {
  const s = stage(); people(s, { acc_maya: { key: K, name: 'Maya' }, [TOM]: { key: K, name: 'Tom' } }); let down = 1; s.answers['chat.enter'] = () => down-- > 0 ? no('busy')() : { changed: true };
  assert.equal((await joins(s, { pal: TOM })).status, 200); assert.ok(!s.names().includes('chat.pair')); await s.settle(); assert.equal(said(s, 'chat.pair').length, 1);
  const slow = stage(); people(slow, { acc_maya: { key: K, name: 'Maya' } }); let free = () => {}; slow.answers['chat.enter'] = () => new Promise((ok) => { free = () => ok({ changed: true }); }); const t = Date.now(); assert.equal((await joins(slow, {})).status, 200); assert.ok(Date.now() - t < 7000, 'and not kept long by one that never says'); slow.answers['chat.enter'] = () => ({ changed: true }); free(); await slow.settle();
}));
test('invited by a friend who’s gone since, or whom Chat won’t have them chat with: they join, and nobody’s asked twice', () => quiet(async () => { const s = stage(); people(s, { acc_maya: { key: K, name: 'Maya' } }); assert.equal((await joins(s, { pal: TOM })).status, 200); await s.settle(); assert.equal(s.names().filter((n) => n === 'keys.chat').length, 2); assert.ok(!s.names().includes('chat.pair'));
  people(s, { acc_maya: { key: K, name: 'Maya' }, [TOM]: { key: K, name: 'Tom' } }); s.answers['chat.pair'] = no('cannot'); assert.equal((await joins(s, { pal: TOM })).status, 200); await s.settle(); assert.equal(said(s, 'chat.pair').length, 1); }));
test('an invitation used with the account they have lets them in to the space, and to chat, just the same', async () => {
  const s = stage(); pretend(s); people(s, { [ME]: { key: K, name: 'Ada' }, [TOM]: { key: K, name: 'Tom' } }); s.answers['invite.accept'] = () => ({ space: { name: 'Home', kind: 'household' }, already: false, enter: { space: 'spc_home', role: 'edit', by: TOM }, pal: TOM }); s.answers['spaces.list'] = () => ({ spaces: [space({})] }); s.answers['actor.of'] = () => ({ actor: testActor({ account: TOM, name: 'Tom' }) });
  const r = await go(s, 'invite.accept'); assert.deepEqual(await r.json(), { space: { name: 'Home', kind: 'household' }, already: false }); assert.deepEqual(said(s, 'spaces.enter')[0]!.body, { account: ME, name: 'Ada', role: 'edit' }); assert.deepEqual(said(s, 'chat.pair')[0]!.body, { other: TOM });
  s.asked.length = 0; s.answers['invite.accept'] = () => ({ space: null, already: true, pal: TOM }); await go(s, 'invite.accept'); assert.deepEqual(said(s, 'chat.pair')[0]!.body, { other: TOM, again: true }, 'chat knows if they’ve parted since');
  s.asked.length = 0; s.answers['invite.accept'] = () => ({ space: null, already: true }); await go(s, 'invite.accept'); assert.deepEqual(s.names(), ['invite.whose', 'people.apart', 'invite.accept']);
});

test('a block reaches core before the answer does, and lifting it makes them friends again only if they were', async () => {
  const s = stage(), c = pretend(s); s.answers['chat.block'] = () => { c.tie(ME, TOM, { blocked: true }); c.tie(TOM, ME); return { ok: true }; }; assert.equal((await from(s, `/v2/chats/blocks/${TOM}`, 'PUT')).status, 200);
  assert.deepEqual(c.core.sort(), ['met acc_tom acc_test1', 'parted acc_test1 acc_tom blocked']); assert.equal(c.owed.size, 0); const t = said(s, 'people.parted')[0]!; assert.deepEqual([t.as, t.via, t.body], [ME, 'system', { account: ME, other: TOM, blocked: true, at: 1 }]); assert.deepEqual(said(s, 'people.met')[0]!.body, { account: TOM, other: ME, name: 'test1', at: 2 }); assert.equal(said(s, 'chat.ties')[0]!.as, ME, 'asked as them, so that theirs come first');
  for (const [friends, want] of [[true, 'met acc_test1 acc_tom'], [false, 'parted acc_test1 acc_tom']] as const) { c.core.length = 0; s.answers['chat.unblock'] = () => { c.tie(ME, TOM, { friends }); return { ok: true }; }; assert.equal((await from(s, `/v2/chats/blocks/${TOM}`, 'DELETE')).status, 200); assert.deepEqual(c.core, [want]); }
});
test('so does every other way of meeting or parting, and asking someone who hasn’t answered tells nobody', async () => {
  const s = stage(), c = pretend(s), chat = answerOf('chat.change') as { chat: object }, does = async (n: RouteName, answer: object, f: () => Promise<Response>) => { s.asked.length = 0; c.core.length = 0; s.answers[n] = () => { c.tie(ME, TOM); return answer; }; const r = await f(); assert.equal(r.status, 200, await r.clone().text()); return s.names().includes('chat.ties'); };
  assert.equal(await does('chat.ask', { state: 'friends', ...chat }, () => from(s, '/v2/chats/asks', 'POST', { account: TOM })), true); assert.equal(await does('chat.ask', { state: 'asked' }, () => from(s, '/v2/chats/asks', 'POST', { handle: 'tom' })), false);
  assert.equal(await does('chat.answer', chat, () => from(s, '/v2/chats/asks/ask_1', 'POST', { yes: true })), true); assert.equal(await does('chat.answer', {}, () => from(s, '/v2/chats/asks/ask_1', 'POST', { yes: false })), false); assert.equal(await does('chat.end', { ok: true }, () => from(s, '/v2/chats/cht_1', 'DELETE')), true);
});
test('with core down, a block is still there, and goes at the next ten minutes; one changed meanwhile goes as it is now', () => quiet(async () => {
  const s = stage(), c = pretend(s), clock = () => ties(world(s.env, { waitUntil() {} }, OWN, s.oauth)), up = s.answers['people.parted']!; s.answers['chat.block'] = () => { c.tie(ME, TOM, { blocked: true }); return { ok: true }; }; s.answers['people.parted'] = no('busy');
  assert.equal((await from(s, `/v2/chats/blocks/${TOM}`, 'PUT')).status, 200, 'they’ve blocked them all the same'); await s.settle(); assert.equal(said(s, 'chat.ties').length, 3, 'tried twice more'); assert.ok(!s.names().includes('chat.ties.told')); assert.equal(c.owed.size, 1); await assert.rejects(clock());
  // (lifted while core was being told of it: what it's told of is only the block, so the rest is still owed)
  s.answers['people.parted'] = (x) => { const r = up(x); if (c.core.length === 1) c.tie(ME, TOM); return r; }; await clock(); assert.equal(c.owed.size, 1); await clock(); assert.deepEqual(c.core, ['parted acc_test1 acc_tom blocked', 'met acc_test1 acc_tom']); assert.equal(c.owed.size, 0);
}));
test('someone blocked can’t help them back in either, and it’s told again until that’s done', () => quiet(async () => {
  const s = stage(), c = pretend(s), clock = () => ties(world(s.env, { waitUntil() {} }, OWN, s.oauth)); s.answers['chat.block'] = () => { c.tie(ME, TOM, { blocked: true }); c.tie(TOM, ME, { friends: false }); return { ok: true }; }; s.answers['keys.parted'] = no('busy');
  assert.equal((await from(s, '/v2/chats/blocks/acc_tom', 'PUT')).status, 200); assert.equal([...c.owed.values()].filter((t) => t.blocked).length, 1); s.answers['keys.parted'] = () => ({ ok: true }); await clock(); assert.equal(c.owed.size, 0); assert.ok(said(s, 'keys.parted').length >= 2); assert.ok(said(s, 'keys.parted').every((x) => JSON.stringify(x.body) === JSON.stringify({ account: ME, other: TOM })), 'and nobody they only parted from');
}));
test('a great many go in one go, one core won’t have keeps none of the others, and a core that’s down isn’t asked for each', () => quiet(async () => {
  const s = stage(), c = pretend(s), clock = () => ties(world(s.env, { waitUntil() {} }, OWN, s.oauth)), met = s.answers['people.met']!; for (let i = 0; i < 250; i++) c.tie(ME, `acc_p${i}`); s.answers['people.met'] = (x) => (x.body as unknown as Tie).other === 'acc_p3' ? no('not_found')() : met(x);
  await assert.rejects(clock()); assert.equal(c.core.length, 249); assert.deepEqual([...c.owed.values()].map((t) => t.other), ['acc_p3']);
  for (let i = 0; i < 250; i++) c.tie(ME, `acc_p${i}`); s.asked.length = 0; s.answers['people.met'] = no('busy'); await assert.rejects(clock()); assert.equal(said(s, 'people.met').length, 10); assert.equal(c.owed.size, 250);
}));
test('someone deleting their account is parted from everyone while core still knows them', async () => {
  const s = stage(), c = pretend(s); s.answers['chat.remove'] = () => { c.tie(TOM, ME, { friends: false }); return { ok: true }; }; assert.equal((await goes(s, { now: true })).status, 200); assert.deepEqual(c.core, ['parted acc_tom acc_test1']); assert.ok(s.names().indexOf('people.parted') < s.names().indexOf('core.remove'));
});
test('core stumbling over that is told again before it forgets them, and not after, or it would keep someone who’s gone', () => quiet(async () => {
  const s = stage(), c = pretend(s), up = s.answers['people.parted']!; let down = 1, friends = true; s.answers['chat.remove'] = () => { if (friends) c.tie(TOM, ME, { friends: friends = false }); return { ok: true }; }; s.answers['people.parted'] = (x) => down-- > 0 ? no('busy')() : up(x);
  assert.equal((await goes(s, { now: true })).status, 200); await s.settle(); assert.deepEqual(c.core, ['parted acc_tom acc_test1']); assert.ok(s.names().lastIndexOf('people.parted') < s.names().indexOf('core.remove')); assert.equal(c.owed.size, 0);
}));
test('more chats than can be deleted in one go are gone on with, before anything after them', () => quiet(async () => {
  const s = stage(); let left = 2; s.answers['chat.remove'] = () => left-- > 0 ? no('broken')() : { ok: true }; assert.equal((await goes(s, { now: true })).status, 200); assert.deepEqual(s.names().filter((n) => ['chat.remove', 'core.remove', 'me.delete'].includes(n)), ['chat.remove', 'chat.remove', 'chat.remove', 'core.remove', 'me.delete', 'chat.remove']);
}));
test('if Chat can’t delete its part, the person is still here to try again', () => quiet(async () => { const s = stage(); s.answers['chat.remove'] = no('busy'); assert.equal(await codeOf(await goes(s, { now: true })), 'busy'); assert.ok(!s.names().includes('core.remove') && !s.names().includes('me.delete')); }));

const photo = (s: Stage, o: { who?: string; headers?: Record<string, string> } = {}) => s.go(`/v2/photos/${TOM}?v=1`, { headers: o.headers ?? s.as('good') });
/** Core's side: a photo's its owner's, and there's no space in common. */
const photos = (s: Stage) => { s.answers['photo.get'] = (c) => { if (c.actor!.account !== TOM) return Response.json({ error: { code: 'not_found', message: 'There’s no photo of them here.' } }, { status: 404 }); return new Response('jpeg', { headers: { 'content-type': 'image/jpeg', etag: '"1"', 'cache-control': 'private, max-age=86400', 'x-other': '1' } }); }; };
test('a friend’s photo is given though they share no space, and a stranger’s isn’t', async () => {
  const s = stage(); photos(s); s.answers['chat.knows'] = () => ({ yes: true }); const r = await photo(s, { headers: { ...s.as('good'), 'if-none-match': '"0"' } }); assert.equal(r.status, 200); assert.equal(await r.text(), 'jpeg'); assert.deepEqual([r.headers.get('etag'), r.headers.get('cache-control'), r.headers.get('x-other')], ['"1"', 'private, max-age=86400', null]);
  assert.deepEqual(said(s, 'chat.knows').map((x) => [x.as, x.params]), [[ME, { account: TOM }]]); const asked = s.asked.filter((a) => a.name === 'photo.get'); assert.deepEqual(asked.map((a) => [a.call.actor!.account, a.call.actor!.via, a.request!.headers.get('if-none-match')]), [[ME, 'session', '"0"'], [TOM, 'system', '"0"']], 'and a copy they have needn’t be sent again');
  s.asked.length = 0; s.answers['chat.knows'] = () => ({ yes: false }); const x = await photo(s); assert.equal(x.status, 404); assert.match(await x.text(), /no photo of them/); assert.deepEqual(s.names(), ['photo.get', 'chat.knows']);
});
test('Chat not answering, or a key asking, leaves a photo as core said', () => quiet(async () => {
  const s = stage(); photos(s); s.answers['chat.knows'] = no('busy'); assert.equal((await photo(s)).status, 404); s.people['if2_key12345'] = testActor({ via: 'token', scopes: ['people:read'], fresh: false }); s.asked.length = 0; assert.equal((await photo(s, { headers: { authorization: 'Bearer if2_key12345' } })).status, 404); assert.deepEqual(s.names(), ['photo.get']);
  s.answers['photo.get'] = () => Response.json({ error: { code: 'busy', message: 'No.' } }, { status: 503 }); s.asked.length = 0; assert.equal((await photo(s)).status, 503); assert.deepEqual(s.names(), ['photo.get'], 'a core that’s busy isn’t a photo that isn’t there');
}));
test('the list of photos has friends’ in it, each once, and is core’s alone when Chat can’t say', () => quiet(async () => {
  const s = stage(), list = async (headers = s.as('good')) => (await (await s.go('/v2/photos', { headers })).json() as { photos: { account: string }[] }).photos.map((p) => p.account); s.answers['photo.list'] = () => ({ photos: [{ account: ME, v: '1' }, { account: 'acc_home', v: '2' }] });
  s.answers['chat.known'] = () => ({ accounts: ['acc_home', TOM, ...Array.from({ length: 600 }, (_, i) => `acc_p${i}`)] }); s.answers['photo.some'] = (c) => ({ photos: (c.body as unknown as { accounts: string[] }).accounts.filter((a) => a === 'acc_home' || a === TOM).map((account) => ({ account, v: '3' })) }); assert.deepEqual(await list(), [ME, 'acc_home', TOM]); assert.deepEqual(said(s, 'photo.some').map((x) => (x.body.accounts as string[]).length), [500, 102]);
  s.people['if2_key12345'] = testActor({ via: 'token', scopes: ['people:read'], fresh: false }); assert.deepEqual(await list({ authorization: 'Bearer if2_key12345' } as never), [ME, 'acc_home'], 'a key has no way in to who chats with whom'); s.answers['chat.known'] = no('busy'); assert.deepEqual(await list(), [ME, 'acc_home']);
}));
test('what touches more people than live takes at once is told in parts, and none are dropped', async () => {
  const s = stage(); s.answers['chat.set'] = () => ({ ok: true, body: answerOf('chat.set'), touched: Array.from({ length: 120 }, (_, i) => ({ space: `acc_${i}`, kind: 'chat', seq: i })), tell: Array.from({ length: 201 }, (_, i) => ({ account: `acc_${i}`, title: 't', url: '/people', kind: 'chat' })) }); assert.equal((await go(s, 'chat.set', { about: true })).status, 200); await s.settle();
  const parts = said(s, 'live.tell').map((x) => x.body as { touched: { space: string }[]; tell: unknown[] }); assert.deepEqual(parts.map((p) => [p.touched.length, p.tell.length]), [[50, 200], [50, 1], [20, 0]]); assert.equal(new Set(parts.flatMap((p) => p.touched.map((t) => t.space))).size, 120);
});
test('a file for a chat may be 26 MB, and a group’s picture half of one', async () => {
  const s = stage(), put = (path: string, long: number) => s.go(new Request(OWN + path, { method: 'PUT', headers: { ...s.as('good'), origin: OWN, 'content-length': String(long) }, body: 'x' })); s.answers['chat.file.put'] = () => Response.json({ id: 'cfl_1', size: 1 }); s.answers['chat.picture'] = () => Response.json({ picture: 'abcdefgh' });
  assert.equal((await put('/v2/chats/cht_1/files/cfl_1', 26 << 20)).status, 200); assert.equal(await codeOf(await put('/v2/chats/cht_1/files/cfl_1', (26 << 20) + 1)), 'too_big'); assert.equal((await put('/v2/chats/cht_1/picture', 1 << 19)).status, 200); assert.equal(await codeOf(await put('/v2/chats/cht_1/picture', (1 << 19) + 1)), 'too_big');
});

/** Maya runs this InFlite; Tom has Mail and Ada hasn't; Nan is a guest, and Bea is leaving. */
const mailing = (o: Parameters<typeof stage>[0] = {}) => {
  const s = stage({ actor: { account: 'acc_maya', name: 'Maya', role: 'owner', fresh: true }, ...o }), one = (account: string, name: string, role = 'member', leaving = false) => ({ account, name, role, leaving }), tom = { account: 'acc_tom', mail: true, address: 'tom@inflite.ai', boxes: 1 };
  s.answers['identity.people'] = () => ({ people: [one('acc_maya', 'Maya', 'owner'), one('acc_tom', 'Tom'), one('acc_ada', 'Ada'), one('acc_nan', 'Nan', 'guest'), one('acc_bea', 'Bea', 'member', true)] }); s.answers['mail.given'] = () => ({ people: [tom, { ...tom, account: 'acc_gone' }], domain: 'inflite.ai', wait: null });
  s.answers['mail.give'] = (c) => ({ ...tom, account: (c.params as unknown as { id: string }).id, mail: (c.body as unknown as { mail: boolean }).mail }); const give = (id: string, mail: boolean) => s.go(new Request(`${OWN}/v2/owner/mail/${id}`, { method: 'PUT', headers: { ...s.as('good'), origin: OWN, 'content-type': 'application/json', 'x-inflite': '1' }, body: JSON.stringify({ mail }) })); return { s, give };
};
test('who can use Mail: everyone who’s here, the owner always, and nobody who has gone', async () => {
  const { s } = mailing(), r = await go(s, 'mail.people'); assert.equal(r.status, 200, await r.clone().text()); const x = await r.json() as { people: { name: string; mail: boolean; address: string | null }[]; domain: string; wait: null };
  assert.deepEqual(x.people.map((p) => [p.name, p.mail, p.address]), [['Maya', true, null], ['Tom', true, 'tom@inflite.ai'], ['Ada', false, null], ['Nan', false, null], ['Bea', false, null]]); assert.deepEqual([x.domain, x.wait], ['inflite.ai', null]);
  const m = mailing({ actor: { role: 'member' } }).s; assert.equal(await codeOf(await go(m, 'mail.people')), 'not_allowed'); assert.deepEqual(m.names(), []);
});
test('Mail’s turned on or off by the owner alone, freshly confirmed, and it’s in both people’s History', async () => {
  const { s, give } = mailing(); assert.equal((await give('acc_ada', true)).status, 200); await s.settle(); assert.ok(s.names().indexOf('mail.give') < s.names().indexOf('journal.say')); const said = () => (s.asked.find((a) => a.name === 'journal.say')?.call.body as { entries: object[] } | undefined)?.entries;
  assert.deepEqual(said(), [{ space: 'acc_maya', say: 'Turned Mail on for Ada' }, { space: 'acc_ada', say: 'Turned Mail on for you' }]); assert.deepEqual([s.asked.find((a) => a.name === 'mail.give')!.call.actor!.account, s.asked.find((a) => a.name === 'live.sync')!.call.actor!.account], ['acc_maya', 'acc_ada']);
  s.asked.length = 0; assert.equal((await give('acc_tom', false)).status, 200); await s.settle(); assert.deepEqual(said(), [{ space: 'acc_maya', say: 'Turned Mail off for Tom' }, { space: 'acc_tom', say: 'Turned Mail off for you' }]); assert.ok(!s.names().includes('live.sync')); s.asked.length = 0; await give('acc_tom', true); await s.settle(); assert.equal(said(), undefined, 'nothing changed');
  for (const [id, code] of [['acc_nan', 'cannot'], ['acc_bea', 'cannot'], ['acc_gone', 'not_found']] as const) { s.asked.length = 0; assert.equal(await codeOf(await give(id, true)), code, id); assert.ok(!s.names().includes('mail.give')); }
  for (const [actor, code] of [[{ role: 'owner', fresh: false }, 'confirm'], [{ role: 'member', fresh: true }, 'not_allowed']] as const) { const x = mailing({ actor }); assert.equal(await codeOf(await x.give('acc_tom', false)), code); assert.ok(!x.s.names().includes('mail.give')); }
});
