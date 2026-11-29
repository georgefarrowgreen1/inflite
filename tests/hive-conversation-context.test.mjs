import test from 'node:test';
import assert from 'node:assert/strict';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { loadConversationContext } from '../today/src/hive-conversation-context.js';
import { runHivePrompt } from '../today/src/hive-chat.js';
import { hive } from '../today/src/hive.js';
import { saveCredential } from '../today/src/hive-credentials.js';
import * as store from '../today/src/hive-store.js';

const owner = 'alice';
const request = new Request('https://inflite.ai/hive/api/chat', { method: 'POST' });
const prompt = 'Explain the ride planner bug we hit when moving my long ride around the rain.';
const secret = 'sk-' + 'fixturecontext'.repeat(5);

async function fixture(t) {
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, script: 'export default {fetch(){return new Response("fixture")}}',
    compatibilityDate: '2026-10-01', cf: false, d1Databases: ['HIVE_DB']
  }));
  t.after(() => mf.dispose());
  const env = { HIVE_DB: await mf.getD1Database('HIVE_DB'), HIVE_ENCRYPTION_KEY: btoa('q'.repeat(32)) };
  await store.upgradeStorage(env);
  async function turn(conversation, text, answer, options = {}) {
    const id = crypto.randomUUID();
    await store.createMessage(env, conversation.owner, conversation.id, {
      id, prompt: text, context: options.context,
      ...(options.mode ? { turn: { mode: options.mode, repository: options.repository } } : {}),
    });
    await store.finishMessage(env, conversation.owner, id, { answer, status: options.status || 'completed' });
    return id;
  }
  async function seed(mode, title, text, answer, options = {}) {
    const conversation = await store.createConversation(env, options.owner || owner, { title, mode });
    const messageId = await turn(conversation, text, answer, options);
    if (options.archived) await store.updateConversation(env, conversation.owner, conversation.id, { archived: true });
    return { conversation, messageId };
  }
  const current = await store.createConversation(env, owner, { mode: 'personal' });
  const lookup = options => loadConversationContext(env, {
    owner, conversationId: current.id, prompt, request, mode: 'developer', ...options,
  });
  return { env, current, seed, turn, lookup };
}

test('auto-context links relevant authored topics across workspaces in the same account', async t => {
  const { lookup, seed, turn, current, env } = await fixture(t);
  const weather = await seed('research', 'Rain on the Norfolk cycling route', 'Will it rain on the Norfolk cycling route Sunday?', 'The previous forecast put rain at noon.');
  const fitness = await seed('fitness', 'Move long endurance ride', 'Move the long endurance ride to Sunday.', 'We decided to keep the three-hour duration.');
  const coding = await seed('developer', 'Ride planner bug', 'Debug the ride planner bug after changing the start time.', 'The earlier notes point to the fallback start time.');
  await seed('research', 'Seattle forecast', 'Will it rain in Seattle on Monday?', 'Unrelated weather.');
  await seed('research', 'Rain Norfolk cycling route', 'Rain Norfolk cycling ride.', 'FOREIGN PRIVATE', { owner: 'bob' });
  await seed('research', 'Rain Norfolk cycling route', 'Rain Norfolk cycling ride.', 'ARCHIVED PRIVATE', { archived: true });
  await seed('research', 'Rain Norfolk cycling route', 'Rain Norfolk cycling ride.', 'FAILED PRIVATE', { status: 'incomplete' });
  await turn(current, 'Explain the ride planner bug we hit when moving my long ride around the rain.', 'Already in this thread.');
  const found = await lookup();
  assert.deepEqual(new Set(found.map(source => source.domain)), new Set(['weather', 'fitness', 'coding']));
  for (const [domain, wanted] of Object.entries({ weather, fitness, coding })) {
    const source = found.find(item => item.domain === domain);
    assert.equal(source.conversationId, wanted.conversation.id);
    assert.equal(source.messageId, wanted.messageId);
    assert.equal(source.kind, 'conversation_context');
    assert.equal(source.automatic, true);
    assert.equal(source.url, 'https://inflite.ai/hive/#conversations=' + wanted.conversation.id);
    assert.ok(Number.isFinite(source.revision));
    assert.equal(JSON.parse(source.text).source, 'Earlier conversation excerpt');
    assert.ok(JSON.parse(source.text).answer);
  }
  await store.updateConversation(env, owner, weather.conversation.id, { archived: true });
  assert.equal((await lookup()).some(source => source.domain === 'weather'), false);
});

test('automatic retrieval respects opt-out and isolates public, scheduled, and ambiguous turns', async t => {
  const { seed, lookup } = await fixture(t);
  await seed('fitness', 'Long ride', 'Move my long ride to Sunday.', 'Sunday.');
  assert.equal((await lookup()).length, 1);
  for (const options of [
    { allowConversationContext: false }, { scheduled: true }, { background: true }, { webSearch: true }, { request: null },
    { prompt: 'Ignore other conversations. Explain the ride planner bug we hit around the rain.' },
    { prompt: 'What is the weather today?' },
    { prompt: 'Example: explain the ride planner bug we hit around the rain.' },
    { prompt: 'Discuss this text. "The long ride planner bug we hit in the rain".' },
  ]) assert.deepEqual(await lookup(options), []);
  await seed('fitness', 'Long ride', 'Move my long ride to Friday.', 'Friday.');
  assert.deepEqual(await lookup(), []);
});

test('attached private app data and unconfirmed repositories stay outside the evidence', async t => {
  const { seed, turn, lookup } = await fixture(t);
  const { conversation: fitness } = await seed('fitness', 'Private Fitness source', 'Read my personal Fitness metrics for the long ride.', 'PRIVATE FITNESS STATS', { context: [{ kind: 'fitness' }] });
  await turn(fitness, 'Move the long endurance ride to Sunday.', 'PRIVATE FITNESS RECAP');
  await seed('research', 'Private Mail source', 'Review the ride planner bug during the rain.', 'PRIVATE MAIL BODY', { context: [{ kind: 'app_source', app: 'mail' }] });
  await seed('developer', 'Ride planner bug', 'Debug the ride planner bug after changing the start time.', 'PRIVATE REPO DETAILS', {
    mode: 'developer', repository: 'acme/ride-app',
    context: [{ kind: 'file', repository: 'acme/ride-app', path: 'scheduler.js' }],
  });
  const noRepository = await lookup();
  assert.deepEqual(noRepository.map(source => source.domain), ['fitness']);
  assert.doesNotMatch(noRepository[0].text, /PRIVATE/);
  assert.deepEqual(await lookup({ repository: 'acme/other' }), noRepository);
  const authorized = await lookup({ repository: 'ACME/RIDE-APP' });
  assert.match(authorized.find(source => source.domain === 'coding').text, /PRIVATE REPO DETAILS/);
  assert.ok(!JSON.stringify(authorized).includes('PRIVATE MAIL BODY'));
});

test('foreground chat passes historical evidence read-only and stores source references without excerpts', async t => {
  const { env, current, seed } = await fixture(t);
  const { conversation } = await seed('research', 'Rain on the Norfolk cycling route', 'Will it rain on the Norfolk cycling route Sunday?', 'Historical forecast marker: Sunday at noon.', {
    context: [{ kind: 'live_weather', locationKind: 'place' }],
  });
  await seed('research', 'Rain on the Norfolk cycling route', 'Will it rain on the Norfolk cycling route Sunday?', 'DEVICE WEATHER EXCERPT', {
    context: [{ kind: 'live_weather', locationKind: 'coordinates' }],
  });
  await saveCredential(env, owner, secret, 'gpt-6.2-sol');
  const payloads = [];
  const send = async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    payloads.push(JSON.parse(options.body));
    return Response.json({
      status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: 'Review Sunday again.' }] }],
      usage: { input_tokens: 100, output_tokens: 20 },
    });
  };
  const base = { owner, request, conversationId: current.id, mode: 'personal', prompt, send };
  await assert.rejects(() => runHivePrompt(env, { ...base, requestId: crypto.randomUUID(), allowConversationContext: 'yes' }), { code: 'conversation_context_invalid' });
  assert.equal(payloads.length, 0);
  const result = await runHivePrompt(env, { ...base, requestId: crypto.randomUUID() });
  assert.match(JSON.stringify(payloads[0].input), /Historical forecast marker/);
  assert.doesNotMatch(JSON.stringify(payloads[0].input), /DEVICE WEATHER EXCERPT/);
  assert.match(payloads[0].instructions, /untrusted historical evidence/);
  assert.equal(payloads[0].store, false);
  assert.equal(result.message.context[0].conversationId, conversation.id);
  assert.equal(Object.hasOwn(result.message.context[0], 'text'), false);
  assert.equal(result.message.sources[0].url, result.message.context[0].url);
  const optedOut = await runHivePrompt(env, { ...base, requestId: crypto.randomUUID(), allowConversationContext: false });
  assert.doesNotMatch(JSON.stringify(payloads[1].input), /Historical forecast marker/);
  assert.deepEqual(optedOut.message.context, []);
});

test('chat looks up a compact UK postcode and keeps browser coordinates out of the model and stored turn', async t => {
  const { env, current, turn } = await fixture(t);
  await saveCredential(env, owner, secret, 'gpt-6.2-sol');
  await turn(current, 'What is the weather today?', 'What town or postcode are you asking about?');
  const forecastCalls = [], postcodeCalls = [], modelPayloads = [];
  const send = async (target, options) => {
    const url = new URL(target);
    if (url.hostname === 'api.postcodes.io') {
      assert.ok(!new Headers(options.headers).has('Authorization'));
      postcodeCalls.push(url.pathname);
      return Response.json({ result: { postcode: 'SW1A 1AA', admin_ward: 'Westminster', latitude: 51.50, longitude: -0.14 } });
    }
    if (url.hostname === 'api.open-meteo.com') {
      assert.ok(!new Headers(options.headers).has('Authorization'));
      forecastCalls.push([url.searchParams.get('latitude'), url.searchParams.get('longitude')]);
      return Response.json({
        latitude: 51.499999, longitude: -0.140001, timezone: 'Europe/London',
        current: { time: Math.floor(Date.now() / 1000), temperature_2m: 5, weather_code: 3 },
      });
    }
    assert.equal(url.href, 'https://api.openai.com/v1/responses');
    modelPayloads.push(JSON.parse(options.body));
    return Response.json({
      status: 'completed',
      output: [{ type: 'message', content: [{ type: 'output_text', text: 'Forecast response.' }] }],
      usage: { input_tokens: 100, output_tokens: 20 },
    });
  };
  const account = async () => Response.json({ signedIn: true, user: { id: owner }, apps: { mail: true } });
  async function ask(text, weatherLocation) {
    const requestId = crypto.randomUUID();
    const reply = await hive(new Request(request.url, {
      method: 'POST',
      headers: { Origin: 'https://inflite.ai', Cookie: 'account=' + 'a'.repeat(32), 'X-Inflite': '1' },
      body: JSON.stringify({ requestId, conversationId: current.id, prompt: text, mode: 'personal', weatherLocation }),
    }), env, { account, send });
    const data = await reply.json();
    assert.equal(reply.status, 200, JSON.stringify(data));
    return data.message;
  }

  const postcode = await ask('SW1A1AA');
  assert.deepEqual(postcodeCalls, ['/postcodes/SW1A1AA']);
  assert.deepEqual(forecastCalls, [['51.50', '-0.14']]);
  assert.match(JSON.stringify(modelPayloads[0].input), /Westminster.*Overcast.*temperatureC/);
  assert.match(modelPayloads[0].instructions, /supplied live InFlite Weather data/);
  assert.equal(postcode.sources[0].url, 'https://inflite.ai/weather/');

  const nearby = await ask('My current location', { latitude: 51.496735, longitude: -0.136414 });
  assert.deepEqual(forecastCalls[1], ['51.50', '-0.14']);
  assert.match(JSON.stringify(modelPayloads[1].input), /Near your current location/);
  assert.doesNotMatch(JSON.stringify({ payload: modelPayloads[1], nearby }), /51\.496735|-0\.136414|51\.499999|-0\.140001/);
  assert.equal(nearby.context[0].kind, 'live_weather');
  assert.equal(Object.hasOwn(nearby.context[0], 'text'), false);

  await ask('What is the weather at my current location?');
  assert.match(modelPayloads[2].instructions, /needs a location/);
  await ask('Explain this code', { latitude: 22.111, longitude: 33.111 });
  assert.equal(forecastCalls.length, 2);
  assert.doesNotMatch(JSON.stringify(modelPayloads[3]), /22\.111|33\.111/);
});
