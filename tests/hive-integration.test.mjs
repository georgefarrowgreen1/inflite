import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import * as store from '../today/src/hive-store.js';
import { hive } from '../today/src/hive.js';
import { createMessage, finishMessage, seedAnswer, seedBrief } from './helpers/hive-history.mjs';

const COOKIE = 'account=abcdefghijklmnopqrstuvwxyz';
const request = (path = '/hive/api/session', { method = 'GET', body } = {}) => new Request('https://inflite.ai' + path, { method, headers: { Cookie: COOKIE + '; unrelated=must-not-leave-hub', ...(method === 'GET' ? {} : { Origin: 'https://inflite.ai', 'X-Inflite': '1', 'Content-Type': 'application/json' }) }, ...(body ? { body: JSON.stringify(body) } : {}) });
const account = async () => Response.json({ signedIn: true, user: { id: 'alice' }, apps: { mail: true } });

async function fixture(t, { version = store.SCHEMA_VERSION } = {}) {
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: 'export default {fetch(){return new Response("fixture")}}', compatibilityDate: '2026-10-01', cf: false, d1Databases: ['HIVE_DB'] }));
  t.after(() => mf.dispose());
  const env = { HIVE_DB: await mf.getD1Database('HIVE_DB'), HIVE_ENCRYPTION_KEY: btoa('w'.repeat(32)), MAIL_ORIGIN: 'https://email.inflite.ai' };
  if (version === store.SCHEMA_VERSION) await store.upgradeStorage(env);
  else {
    const sql = (await Promise.all(Array.from({ length: version }, (_, i) => readFile(new URL('../hive/migrations/' + String(i + 1).padStart(4, '0') + '.sql', import.meta.url), 'utf8')))).join('\n');
    await env.HIVE_DB.batch(sql.split(';').map(s => s.trim()).filter(Boolean).map(s => env.HIVE_DB.prepare(s)));
  }
  const conversation = await store.createConversation(env, 'alice', { title: 'Selected Mail conversation', mode: 'personal' });
  return { env, conversation };
}

// Rows an earlier release wrote for coding tasks; Hive no longer creates them.
const legacyCodingRun = (env, { id, conversationId, prompt = 'Review the tests' }) => env.HIVE_DB.prepare(`INSERT INTO atlas_coding_runs
  (owner,id,conversation_id,request_id,prompt,model,credential_updated_at,repository,input_key,created_at,updated_at)
  VALUES ('alice',?,?,?,?,'fixture',1,'owner/project',?,20,20)`).bind(id, conversationId, id + '-request', prompt, id + '-input').run();

test('private conversation index and search exclude long summaries and honor the active account',async t=>{
  const {env,conversation}=await fixture(t);
  await store.createConversation(env,'bob',{title:'Selected Mail conversation'});
  const list=await hive(request('/hive/api/conversations?view=index'),env,{account});
  const index=await list.json();
  assert.equal(index.conversations.length,1);
  assert.equal('summary' in index.conversations[0],false);
  const search=async body=>hive(request('/hive/api/conversations/search',{method:'POST',body}),env,{account});
  const found=await search({query:'mail selected',archived:false});
  assert.equal(found.status,200);
  assert.deepEqual((await found.json()).conversations.map(c=>c.id),[conversation.id]);
  assert.deepEqual((await (await search({query:'absent',archived:false})).json()).conversations,[]);
  assert.equal((await search({query:[],archived:false})).status,400);
});

test('a conversation resumes saved answers from its own durable cursor and skips retired run records', async t => {
  const { env, conversation } = await fixture(t);
  const db = env.HIVE_DB, id = conversation.id;
  const path = '/hive/api/conversations/' + id + '/thread';
  const send = async () => assert.fail('The thread read must not make network calls.');
  const load = async (suffix = '') => {
    const response = await hive(request(path + suffix), env, { account, send });
    assert.equal(response.status, 200);
    return response.json();
  };
  const base = await load();
  assert.equal(base.version, 1);
  assert.deepEqual(base.entries, []);
  const newMessage = { id: 'turn-one', prompt: 'Check the forecast', turn: { mode: 'fitness' } };
  await createMessage(env, 'alice', id, newMessage);
  await finishMessage(env, 'alice', newMessage.id, { answer: 'Weather checked.', status: 'completed' });
  await db.prepare(`INSERT INTO atlas_answer_runs
    (owner,id,conversation_id,request_id,input_json,connection_version,status,checkpoint,available_at,created_at,updated_at)
    VALUES ('alice','ride-check',?,'background-turn','{}',1,'queued','queued',0,10,10)`).bind(id).run();
  await db.prepare("UPDATE atlas_answer_runs SET status='running',checkpoint='checking' WHERE owner='alice' AND id='ride-check'").run();
  await legacyCodingRun(env, { id: 'coding-check', conversationId: id });
  await db.prepare("UPDATE atlas_coding_runs SET status='running' WHERE owner='alice' AND id='coding-check'").run();
  const other = await store.createConversation(env, 'alice', { title: 'Different topic' });
  await createMessage(env, 'alice', other.id, { id: 'other-turn', prompt: 'Not this thread' });
  await createMessage(env, 'alice', id, { id: 'turn-two', prompt: 'What changed?' });
  const since = cursor => '?after=' + encodeURIComponent(cursor);
  const first = await load(since(base.cursor) + '&limit=2');
  assert.equal(first.hasMore, true);
  assert.deepEqual(first.changes.map(item => [item.kind, item.id, item.operation]), [['answer', 'turn-one', 'upsert']]);
  assert.equal(first.changes[0].entry.message.answer, 'Weather checked.');
  assert.equal(first.changes[0].entry.message.mode, 'fitness');
  const remainder = await load(since(first.cursor));
  assert.equal(remainder.hasMore, false);
  // Background and coding events from earlier releases advance the cursor but are not entries.
  assert.deepEqual(remainder.changes.map(item => [item.kind, item.id]), [['answer', 'turn-two']]);
  assert.ok((await db.prepare("SELECT COUNT(*) AS count FROM hive_conversation_events WHERE owner='alice' AND conversation_id=? AND kind IN ('background','coding')").bind(id).first()).count > 0);
  assert.deepEqual((await load(since(remainder.cursor))).changes, []);
  const snapshot = await load('?limit=1');
  assert.equal(snapshot.hasEarlier, true);
  assert.equal(snapshot.nextBeforeId, 'turn-two');
  assert.equal(snapshot.cursor, remainder.cursor);
  assert.deepEqual(snapshot.entries.map(item => [item.kind, item.id]), [['answer', 'turn-two']]);
  assert.deepEqual((await load()).entries.map(item => item.id), ['turn-one', 'turn-two']);
  assert.deepEqual(Object.keys(await db.prepare('SELECT * FROM hive_conversation_events LIMIT 1').first()).sort(),
    ['conversation_id', 'entry_id', 'kind', 'owner', 'seq']);

  const foreign = async () => Response.json({ signedIn: true, user: { id: 'bob' }, apps: { mail: true } });
  const standard = async () => Response.json({ signedIn: true, user: { id: 'alice' }, apps: { mail: false } });
  assert.equal((await hive(request(path + since(base.cursor)), env, { account: foreign, send })).status, 404);
  assert.equal((await hive(request(path), env, { account: standard, send })).status, 403);
  assert.equal((await hive(request('/hive/api/conversations/' + other.id + '/thread' + since(base.cursor)), env, { account, send })).status, 400);
  await store.deleteConversation(env, 'alice', id);
  assert.equal((await db.prepare('SELECT COUNT(*) AS count FROM hive_conversation_events WHERE owner=? AND conversation_id=?').bind('alice', id).first()).count, 0);
});

test('verified ride confirmations publish an owner-scoped, replayable receipt in the conversation', async t => {
  const { env, conversation } = await fixture(t);
  const path = '/hive/api/ride-watch/confirm';
  const thread = '/hive/api/conversations/' + conversation.id + '/thread';
  const start = Date.parse('2026-12-06T10:00:00Z');
  const id = '123e4567-e89b-12d3-a456-426614174000';
  const input = {
    operationId: id, conversationId: conversation.id, day: '2026-12-06', minutes: 180, start,
    expectedRevision: 0, calendarVersion: 0, routeVersion: 'reviewed-version',
    reviewKey: 'f'.repeat(64), mode: 'suggest', maxEarlier: 0,
  };
  const watch = {
    id: 'a'.repeat(32), routeName: 'Long \u202eride', routeVersion: 'confirmed-version', status: 'watching',
    calendarId: 'b'.repeat(32), calendarVersion: 1, day: input.day, timezone: 'Europe/London',
    start, end: start + 180 * 60000, revision: 1,
    forecastBaseline: { rainChance: 10 }, routeGeometry: 'private and unrelated',
  };

  let attempts = 0;
  let disconnected;
  const successfulOperations = new Set();
  const upstream = async (_env, _request, opts) => {
    if (opts.path === 'today/me') return account();
    assert.equal(opts.path, 'today/hive-ride/confirm');
    assert.equal(opts.headers['X-Inflite-Ride-Owner'], 'alice');
    const { conversationId, ...expected } = input;
    const actual = JSON.parse(opts.body);
    assert.equal(Object.hasOwn(actual, 'conversationId'), false);
    assert.deepEqual({ ...actual, reviewKey: expected.reviewKey }, expected);
    attempts++;
    if (actual.reviewKey !== expected.reviewKey) return Response.json({ error: 'Forecast changed.' }, { status: 409 });
    if (disconnected) {
      disconnected.pending.resolve(_request.signal);
      await disconnected.complete.promise;
    }
    successfulOperations.add(actual.operationId);
    return Response.json({ watch });
  };
  const signIn = await (await hive(request('/hive/api/session'), env, { account })).json();
  const confirm = (body, bindings = env, { signal, ctx } = {}) => {
    const base = request(path, { method: 'POST', body });
    const headers = new Headers(base.headers);
    headers.set('X-Hive-Owner', signIn.owner);
    return hive(new Request(base, { headers, signal }), bindings, { account: upstream, ctx });
  };
  const read = suffix => hive(request(thread + (suffix || '')), env, { account }).then(result => result.json());
  const initial = await read();
  const stale = await confirm({ ...input, reviewKey: '0'.repeat(64) });
  assert.equal(stale.status, 409);
  assert.equal(successfulOperations.size, 0);

  const foreign = await store.createConversation(env, 'bob', { title: 'Other owner' });
  assert.equal((await confirm({ ...input, conversationId: foreign.id })).status, 404);
  await store.updateConversation(env, 'alice', conversation.id, { archived: true });
  assert.equal((await confirm(input)).status, 409);
  await store.updateConversation(env, 'alice', conversation.id, { archived: false });
  assert.equal(attempts, 1);

  const interrupted = { ...env, HIVE_DB: {
    prepare(sql) {
      if (/^INSERT INTO hive_ride_receipts\b/.test(sql)) throw new Error('Unavailable during receipt save');
      return env.HIVE_DB.prepare(sql);
    },
  } };
  const partial = await confirm(input, interrupted);
  assert.equal(partial.status, 503);
  assert.equal((await partial.json()).code, 'ride_receipt_unsaved');
  assert.equal(successfulOperations.size, 1);
  assert.deepEqual((await read()).entries, []);

  const client = new AbortController(), work = [];
  disconnected = { pending: Promise.withResolvers(), complete: Promise.withResolvers() };
  const reply = confirm(input, env, { signal: client.signal, ctx: { waitUntil: promise => work.push(promise) } });
  const accountSignal = await disconnected.pending.promise;
  assert.equal(work.length, 1);
  client.abort();
  assert.equal(accountSignal.aborted, false);
  disconnected.complete.resolve();
  await Promise.all(work);
  const saved = await reply;
  disconnected = null;
  assert.equal(saved.status, 200);
  const { entry, watch: savedWatch } = await saved.json();
  assert.equal(savedWatch.revision, 1);
  assert.equal(entry.kind, 'ride_receipt');
  assert.equal(entry.id, id);
  assert.deepEqual(entry.receipt, {
    operationId: id, rideId: watch.id, revision: 1, calendarVersion: 1, day: watch.day,
    start, end: watch.end, timezone: watch.timezone, routeName: 'Long  ride',
    fitnessUrl: '/fitness/#routes', calendarUrl: '/calendar/#item=' + watch.calendarId,
  });
  const replay = await confirm(input);
  assert.equal(replay.status, 200);
  assert.deepEqual((await replay.json()).entry, entry);
  const delta = await read('?after=' + encodeURIComponent(initial.cursor));
  assert.deepEqual(delta.changes.map(({ kind, id: entryId, operation, entry: changed }) => ({ kind, entryId, operation, changed })),
    [{ kind: 'ride_receipt', entryId: id, operation: 'upsert', changed: entry }]);
  assert.deepEqual((await read()).entries, [entry]);
  assert.deepEqual((await store.getMessagePage(env, 'alice', conversation.id)).messages, []);
  assert.equal(successfulOperations.size, 1);
  await store.deleteConversation(env, 'alice', conversation.id);
  assert.equal((await env.HIVE_DB.prepare('SELECT COUNT(*) AS count FROM hive_ride_receipts').first()).count, 0);
});

test('thread-linked ride confirmation checks storage before the account write', async t => {
  const { env, conversation } = await fixture(t, { version: 9 });
  const initial = request('/hive/api/ride-watch/confirm', { method:'POST', body: {
    operationId: '123e4567-e89b-12d3-a456-426614174000', conversationId: conversation.id,
  } });
  const signedIn = await (await hive(request('/hive/api/session'), env, { account })).json();
  const headers = new Headers(initial.headers);
  headers.set('X-Hive-Owner', signedIn.owner);
  const result = await hive(new Request(initial, { headers }), env, { account: async (_env, _request, opts) => {
    assert.equal(opts.path, 'today/me', 'The app write must wait for receipt storage.');
    return account();
  } });
  assert.equal(result.status, 409);
  assert.equal((await result.json()).code, 'ride_receipt_storage_upgrade_required');
});

test('activity is an owner-scoped bounded projection of conversations and briefs only, with no network call', async t => {
  const { env, conversation } = await fixture(t);
  const developer = await store.createConversation(env, 'alice', { title: 'Review this change', mode: 'developer', repository: 'owner/project' });
  await legacyCodingRun(env, { id: crypto.randomUUID(), conversationId: developer.id, prompt: 'Private coding instruction must not reach activity' });
  const messageId = await seedAnswer(env, 'alice', conversation.id, { prompt: 'Private prompt', answer: 'Private saved answer' });
  const brief = await seedBrief(env, 'alice', conversation.id, messageId, { title: 'Saved reply' });
  await store.createConversation(env, 'bob', { title: 'Foreign private title', mode: 'personal' });
  const response = await hive(request('/hive/api/activity?limit=9999'), env, { account, send: async () => assert.fail('activity never calls the network') });
  assert.equal(response.status, 200);
  const activity = await response.json(); assert.equal(activity.ready, true); assert.ok(activity.items.length <= 20);
  assert.deepEqual(activity.items.map(item => item.kind).sort(), ['brief', 'conversation']);
  const saved = activity.items.find(item => item.kind === 'brief'), thread = activity.items.find(item => item.kind === 'conversation');
  assert.equal(saved.briefId, brief); assert.equal(saved.href, '/hive/#briefs=' + brief); assert.equal(saved.conversationId, conversation.id);
  assert.equal(thread.conversationId, developer.id); assert.equal(thread.href, '/hive/#conversations=' + developer.id);
  assert.doesNotMatch(JSON.stringify(activity), /Foreign|Private coding|Private saved answer|Private prompt/);
  assert.equal((await (await hive(request('/hive/api/activity?limit=1'), env, { account })).json()).items.length, 1);
});

test('saved conversations and briefs stay readable, exportable, renameable and deletable through the routes', async t => {
  const { env, conversation } = await fixture(t);
  const send = async () => assert.fail('history routes never call the network');
  const session = await (await hive(request('/hive/api/session'), env, { account })).json();
  const call = (path, { method = 'GET', body } = {}) => {
    const base = request(path, { method, body });
    const headers = new Headers(base.headers); headers.set('X-Hive-Owner', session.owner);
    return hive(new Request(base, { headers }), env, { account, send });
  };
  const messageId = await seedAnswer(env, 'alice', conversation.id, { prompt: 'An earlier Web question', answer: 'An earlier Web answer', sources: [{ url: 'https://example.org/evidence', title: 'Evidence' }] });
  const opened = await (await call('/hive/api/conversations/' + conversation.id)).json();
  assert.equal(opened.conversation.id, conversation.id);
  assert.deepEqual(opened.messages.map(m => [m.prompt, m.answer, m.status]), [['An earlier Web question', 'An earlier Web answer', 'completed']]);
  const exported = await call('/hive/api/conversations/' + conversation.id + '/export');
  assert.equal(exported.status, 200); assert.match(exported.headers.get('Content-Disposition'), /attachment; filename="Selected-Mail-conversation\.md"/);
  const markdown = await exported.text();
  assert.match(markdown, /^# Selected Mail conversation\n/); assert.match(markdown, /## You\n\nAn earlier Web question/); assert.match(markdown, /1\. Evidence — https:\/\/example\.org\/evidence/);
  const created = await call('/hive/api/conversations', { method: 'POST', body: { title: 'A ride plan', mode: 'fitness' } });
  assert.equal(created.status, 201); const ride = (await created.json()).conversation;
  assert.equal((await (await call('/hive/api/conversations/' + ride.id, { method: 'PATCH', body: { title: 'Saturday ride', archived: true } })).json()).conversation.title, 'Saturday ride');
  assert.deepEqual((await (await call('/hive/api/conversations?archived=1')).json()).conversations.map(c => c.id), [ride.id]);
  const briefId = await seedBrief(env, 'alice', conversation.id, messageId, { title: 'Earlier brief' });
  assert.deepEqual((await (await call('/hive/api/briefs')).json()).briefs.map(b => b.id), [briefId]);
  assert.equal((await (await call('/hive/api/briefs/' + briefId)).json()).brief.answer, 'An earlier Web answer');
  assert.match(await (await call('/hive/api/briefs/' + briefId + '/export')).text(), /^# Earlier brief\n\nAn earlier Web answer/);
  const post = await call('/hive/api/briefs', { method: 'POST', body: { conversationId: conversation.id, messageId } });
  assert.equal(post.status, 404); assert.equal((await post.json()).code, 'route_not_found');
  assert.deepEqual(await (await call('/hive/api/briefs/' + briefId, { method: 'DELETE' })).json(), { deleted: true });
  assert.equal((await call('/hive/api/briefs/' + briefId)).status, 404);
  assert.deepEqual(await (await call('/hive/api/conversations/' + conversation.id, { method: 'DELETE' })).json(), { deleted: true });
  assert.equal((await call('/hive/api/conversations/' + conversation.id)).status, 404);
});

test('Hive 7 routine proxy binds both account identities, rejects stale sessions and keeps schedule responses private',async()=>{
  const env={},path='/hive/api/local/routines',body={op:'list'};
  const session=await (await hive(request('/hive/api/session'),env,{account})).json();
  let forwarded=0;
  const upstream=async(_env,_request,opts)=>{
    if(opts.path==='today/me')return account();
    assert.equal(opts.path,'today/hive-routines');
    assert.equal(opts.headers['X-Inflite-Ride-Owner'],'alice');
    assert.deepEqual(JSON.parse(opts.body),body);
    forwarded++;
    return Response.json({items:[]});
  };
  const run=marker=>{
    const req=request(path,{method:'POST',body});
    if(marker)req.headers.set('X-Hive-Owner',marker);
    return hive(req,env,{account:upstream});
  };
  assert.equal((await run()).status,409);
  assert.equal((await run('other')).status,409);
  assert.equal(forwarded,0);
  const result=await run(session.owner);
  assert.equal(result.status,200);
  assert.match(result.headers.get('cache-control'),/no-store/);
  assert.deepEqual(await result.json(),{items:[]});
  assert.equal(forwarded,1);
});
