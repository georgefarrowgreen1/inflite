import assert from 'node:assert/strict';
import test from 'node:test';
import {
  confirmProjectBriefAction, previewProjectBriefAction, signProjectBriefActions
} from '../today/src/atlas-project-actions.js';

const now = Date.UTC(2026, 10, 29);
const env = { ATLAS_ENCRYPTION_KEY: btoa('0123456789abcdef0123456789abcdef') };
const owner = 'first-owner';
const source = {
  kind: 'notes', id: 'd'.repeat(32), title: 'Launch meeting', updatedAt: now,
  entries: [{ messageId: 'm1', role: 'self', text: 'I will prepare the demo.' }]
};
const item = {
  text: 'Prepare the demo', evidence: {
    app: source.kind, sourceId: source.id, messageId: 'm1', title: source.title, excerpt: source.entries[0].text
  }
};
const result = { commitments: [item], decisions: [item], asks: [item] };
const readEvidence = async ref => {
  assert.deepEqual(ref, { kind: source.kind, id: source.id, messageId: 'm1' });
  return source.entries[0];
};
const task = { destination: 'task', title: 'Prepare the demo', dueAt: null };
const calendar = { destination: 'calendar', title: 'Prepare the demo', start: now + 86400000, end: now + 88200000, timezone: 'Europe/London' };

async function selected(group = 'commitments') {
  const signed = await signProjectBriefActions(env, owner, result, [source], now);
  return signed[group][0].itemToken;
}

async function draft(input = task, itemToken) {
  return previewProjectBriefAction(env, owner, { itemToken: itemToken || await selected(), ...input }, now);
}

test('only source-backed commitments and decisions receive private action proofs', async () => {
  const signed = await signProjectBriefActions(env, owner, result, [source], now);
  assert.ok(signed.commitments[0].itemToken);
  assert.ok(signed.decisions[0].itemToken);
  assert.equal(signed.asks[0].itemToken, undefined);
  assert.equal((await signProjectBriefActions(env, owner, result, [], now)).commitments[0].itemToken, undefined);
  assert.deepEqual(await signProjectBriefActions({}, owner, result, [source], now), { ...result, draftsAvailable: false });
  assert.equal(result.commitments[0].itemToken, undefined);
});

test('preview is an exact, ephemeral review with no destination access', async () => {
  const itemToken = await selected();
  const { preview, previewToken } = await draft(calendar, itemToken);
  assert.deepEqual(preview, { ...calendar, expiresAt: now + 600000 });
  assert.ok(previewToken);
  for (const changes of [
    { title: '' }, { title: 'a'.repeat(161) }, { title: 'a\nb' }, { dueAt: -1 }, { dueAt: 'Friday' },
    { start: 0 }, { destination: 'mail' }, { invitees: ['guest@example.com'] }
  ]) {
    await assert.rejects(previewProjectBriefAction(env, owner, { itemToken, ...task, ...changes }, now), { status: 400 });
  }
  for (const changes of [{ start: null }, { end: calendar.start }, { timezone: 'wrong/zone' }, { dueAt: 0 }]) {
    await assert.rejects(previewProjectBriefAction(env, owner, { itemToken, ...calendar, ...changes }, now), { status: 400 });
  }
  await assert.rejects(previewProjectBriefAction(env, 'second-owner', { itemToken, ...task }, now), { code: 'draft_review_invalid' });
  await assert.rejects(previewProjectBriefAction(env, owner, { itemToken, ...task }, now + 1800000), { code: 'draft_review_expired' });
});

test('confirm rejects changed accounts, changed sources, expired/tampered reviews, and unreviewed fields before writes', async () => {
  const itemToken = await selected();
  const { previewToken } = await draft(task, itemToken);
  let writes = 0;
  const services = { readEvidence, callAccount: () => { writes++; } };
  const commit = (body, options = {}) => confirmProjectBriefAction(env, options.owner || owner, body, { ...services, ...options.services }, options.now || now);
  for (const body of [{ previewToken }, { previewToken, confirm: false }, { previewToken, confirm: 'true' }]) {
    await assert.rejects(commit(body), { code: 'confirmation_required' });
  }
  await assert.rejects(commit({ confirm: true, previewToken, title: 'Changed during review' }), { code: 'draft_fields_invalid' });
  await assert.rejects(commit({ confirm: true, previewToken, attendees: ['guest@example.com'] }), { code: 'draft_fields_invalid' });
  for (const token of [itemToken, 'fake', previewToken.replace(/\.[A-Za-z0-9+/]/, m => m === '.A' ? '.B' : '.A')]) {
    await assert.rejects(commit({ confirm: true, previewToken: token }), { code: 'draft_review_invalid' });
  }
  await assert.rejects(commit({ confirm: true, previewToken }, { owner: 'second-owner' }), { code: 'draft_review_invalid' });
  await assert.rejects(commit({ confirm: true, previewToken }, { now: now + 600000 }), { code: 'draft_review_expired' });
  await assert.rejects(commit({ confirm: true, previewToken }, { services: {
    readEvidence: async () => ({ ...source.entries[0], text: 'The demo was cancelled.' })
  } }), { code: 'draft_source_changed' });
  assert.equal(writes, 0);
});

for (const input of [task, calendar]) {
  test(input.destination + ' writes only the captured owner’s private destination and repeats the same operation on retry', async () => {
    const calls = [];
    const isTask = input.destination === 'task';
    const callAccount = async options => {
      const payload = JSON.parse(options.body);
      calls.push({ ...options, payload });
      if (calls.length === 1) throw new Error('Lost response after successful save');
      return isTask ? { action: { id: 'R'.repeat(32), title: payload.title, dueAt: payload.dueAt, notify: false, status: 'open' } }
        : { record: { id: payload.id, kind: 'calendar', deleted: false, ...payload.value } };
    };
    const commit = async previewToken => confirmProjectBriefAction(env, owner, { previewToken, confirm: true }, { callAccount, readEvidence }, now);
    const { previewToken } = await draft(input);
    await assert.rejects(commit(previewToken), /Lost response/);
    const { receipt } = await commit(previewToken);
    const reopened = await draft(input);
    assert.notEqual(reopened.previewToken, previewToken);
    assert.deepEqual(await commit(reopened.previewToken), { receipt });
    assert.deepEqual(calls[2], calls[0]);
    assert.deepEqual(calls[1], calls[0]);
    const [{ headers, method, path, payload }] = calls;
    assert.deepEqual(headers, { 'X-Inflite-Owner': owner });
    assert.equal(receipt.destination, input.destination);
    assert.equal(receipt.title, input.title);
    const { operationId } = payload;
    assert.match(operationId, /^[0-9a-f]{32}$/);
    if (isTask) {
      assert.deepEqual([method, path], ['POST', 'today/system/actions']);
      assert.deepEqual(payload, { title: input.title, dueAt: null, notify: false, operationId });
      assert.equal(receipt.url, '/#you=action-' + receipt.id);
    } else {
      assert.deepEqual([method, path], ['PUT', 'today/organise/record']);
      assert.deepEqual(payload, { kind: 'calendar', version: 0, deleted: false, id: operationId, operationId,
        value: { title: input.title, allDay: false, start: input.start, end: input.end, timezone: input.timezone } });
      assert.equal(receipt.url, '/calendar/#item=' + receipt.id);
    }
  });
}

test('Atlas HTTP routes require same-origin administrator confirmation and verify the live source and destination owner', async t => {
  const diagnostics = [];
  t.mock.method(console, 'warn', line => diagnostics.push(JSON.parse(line)));
  const { atlas } = await import('../today/src/atlas.js');
  const { resolveProjectSource } = await import('../today/src/atlas-project-sources.js');
  const { analyzeCommitments } = await import('../today/src/atlas-follow-through-analysis.js');
  const record = { kind: 'notes', id: source.id, title: source.title, updatedAt: now, text: 'Decision: use Friday for launch.' };
  const request = (action, body, headers = {}) => new Request('https://inflite.ai/atlas/api/' + action, {
    method: body ? 'POST' : 'GET',
    headers: { Cookie: 'account=abcdefghijklmnopqrstuvwxyz', Origin: 'https://inflite.ai',
      'Content-Type': 'application/json', 'X-Inflite': '1', ...headers },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  let admin = true, noteAvailable = true, destinationStatus = 200, writes = 0;
  const account = async (_env, _request, opts) => {
    if (opts.path === 'today/me') return Response.json({ signedIn: true, user: { id: owner }, apps: { mail: admin } });
    assert.equal(opts.headers['X-Inflite-Owner'], owner);
    if (opts.path === 'today/organise/record') {
      assert.equal(opts.query.get('id'), record.id);
      return noteAvailable ? Response.json({ record }) : new Response(null, { status: 404 });
    }
    assert.equal(opts.path, 'today/system/actions');
    assert.equal(opts.method, 'POST');
    writes++;
    if (destinationStatus === 503) return null;
    return Response.json({ action: { id: 'a'.repeat(32), title: task.title, dueAt: null, notify: false, status: 'open' } }, { status: destinationStatus });
  };
  const session = request('session');
  const marker = (await atlas(session, env, { account })).headers.get('X-Atlas-Owner');
  const ref = { kind: record.kind, id: record.id };
  const owned = await resolveProjectSource(env, owner, ref, { request: session, account });
  const analyzed = await signProjectBriefActions(env, owner, analyzeCommitments([owned]), [owned]);
  const body = { ...task, itemToken: analyzed.decisions[0].itemToken };
  const run = (name, body, headers = {}) => atlas(request('project-briefs/' + name, body, { 'X-Atlas-Owner': marker, ...headers }), env, { account });
  assert.equal((await run('preview', body, { Origin: 'https://other.test' })).status, 403);
  assert.equal((await run('preview', body, { 'X-Atlas-Owner': '' })).status, 409);
  const preview = await run('preview', body);
  assert.equal(preview.status, 200);
  const approval = { confirm: true, previewToken: (await preview.json()).previewToken };
  admin = false;
  assert.equal((await run('confirm', approval)).status, 403);
  admin = true;
  assert.equal((await run('confirm', approval, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.equal((await run('confirm', approval, { 'X-Atlas-Owner': 'different-owner' })).status, 409);
  noteAvailable = false;
  assert.equal((await run('confirm', approval)).status, 404);
  assert.equal(writes, 0);
  noteAvailable = true;
  destinationStatus = 401;
  assert.equal((await run('confirm', approval)).status, 409);
  destinationStatus = 503;
  assert.equal((await run('confirm', approval)).status, 503);
  destinationStatus = 200;
  const receipt = await run('confirm', approval);
  assert.equal(receipt.status, 200);
  assert.match(receipt.headers.get('Cache-Control'), /no-store/);
  assert.equal((await receipt.json()).receipt.url, '/#you=action-' + 'a'.repeat(32));
  assert.ok(diagnostics.length >= 3);
  for (const diagnostic of diagnostics) {
    assert.deepEqual(Object.keys(diagnostic).sort(), ['code','durationMs','event','requestId','status']);
    assert.match(diagnostic.code, /^[a-z_]+$/);
  }
});


test('different approved titles and times create distinct operations for the same source while identical approvals replay', async () => {
  const itemToken = await selected();
  let sequence = 0;
  const actions = new Map(), events = new Map();
  const callAccount = async options => {
    const payload = JSON.parse(options.body);
    if (payload.kind === 'calendar') {
      if (!events.has(payload.operationId)) events.set(payload.operationId, { id: payload.id, kind: payload.kind, deleted: false, ...payload.value });
      return { record: events.get(payload.operationId) };
    }
    if (!actions.has(payload.operationId)) actions.set(payload.operationId, {
      id: String(++sequence).padStart(32, '0'), title: payload.title, dueAt: payload.dueAt, notify: false, status: 'open'
    });
    return { action: actions.get(payload.operationId) };
  };
  const confirm = async input => {
    const { previewToken } = await draft(input, itemToken);
    const { receipt } = await confirmProjectBriefAction(env, owner, { previewToken, confirm: true }, { readEvidence, callAccount }, now);
    return receipt;
  };
  const first = await confirm(task), second = await confirm({ ...task, title: 'Prepare a second demo' });
  assert.notEqual(first.id, second.id);
  assert.equal(second.title, 'Prepare a second demo');
  const hold = await confirm(calendar);
  const later = { ...calendar, start: calendar.start + 86400000, end: calendar.end + 86400000 };
  assert.notEqual(hold.id, (await confirm(later)).id);
  assert.deepEqual(await confirm(calendar), hold);
  assert.deepEqual(await confirm(task), first);
  assert.equal(actions.size, 2);
  assert.equal(events.size, 2);
  actions.values().next().value.title = 'Changed in Today';
  await assert.rejects(confirm(task), { code: 'draft_save_changed' });
  events.values().next().value.timezone = 'America/New_York';
  await assert.rejects(confirm(calendar), { code: 'draft_save_changed' });
});

test('confirmation reads only the cited Mail body and verifies the owner before reading it', async () => {
  const { resolveProjectEvidence } = await import('../today/src/atlas-project-sources.js');
  const mailRef = { kind: 'mail', id: 'launch', messageId: 'note-1' };
  const request = new Request('https://inflite.ai/atlas/api/project-briefs/confirm', { headers: { Cookie: 'account=abcdefghijklmnopqrstuvwxyz' } });
  const paths = [];
  let mailOwner = owner, folder = 'inbox';
  const send = async url => {
    const { pathname } = new URL(url);
    paths.push(pathname);
    if (pathname === '/api/session') return Response.json({ access: 'ok', user: { id: mailOwner } });
    assert.equal(pathname, '/api/messages/note-1');
    return Response.json({ id: 'note-1', threadId: 'launch', folder, from: { name: 'Sam' }, text: 'I will prepare the demo.', date: now });
  };
  const resolve = () => resolveProjectEvidence({}, owner, mailRef, { request, send });
  assert.equal((await resolve()).text, 'I will prepare the demo.');
  assert.deepEqual(paths.splice(0), ['/api/session', '/api/messages/note-1']);
  folder = 'trash';
  await assert.rejects(resolve(), { code: 'source_not_found' });
  assert.deepEqual(paths.splice(0), ['/api/session', '/api/messages/note-1']);
  mailOwner = 'different';
  await assert.rejects(resolve(), { code: 'session_changed' });
  assert.deepEqual(paths, ['/api/session']);
});

test('Atlas confirmation reads one owned completed prompt and excludes assistant-generated evidence', async () => {
  const { resolveProjectEvidence } = await import('../today/src/atlas-project-sources.js');
  const ref = { kind: 'atlas', id: 'work', messageId: 'turn-1' };
  const db = { prepare(statement) {
    assert.match(statement, /substr\(t\.prompt/);
    assert.doesNotMatch(statement, /answer/);
    assert.match(statement, /t\.owner=\? AND t\.conversation_id=\? AND t\.id=\? AND t\.status='completed'/);
    return { bind(...params) {
      assert.deepEqual(params, [owner,ref.id,ref.messageId]);
      return { first: async () => ({ id: ref.messageId, prompt: 'I will prepare the demo.', created_at: now }) };
    } };
  } };
  const entry = await resolveProjectEvidence({ ATLAS_DB: db }, owner, ref, {});
  assert.equal(entry.role, 'self');
  assert.equal(entry.text, 'I will prepare the demo.');
  const source = { ...ref, entries: [{ ...entry, role: 'assistant' }] };
  const synthetic = { commitments: [{ text: entry.text, evidence: { app: ref.kind, sourceId: ref.id, messageId: ref.messageId } }] };
  assert.equal((await signProjectBriefActions(env, owner, synthetic, [source])).commitments[0].itemToken, undefined);
});
