import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../today/src/index.js';
import * as compat from '../today/src/hive-compat.js';

const { askHiveAccount, hiveEnvironment } = compat;
import { format, parse } from '../today/public/roof/router.js';
import { resumeTarget } from '../today/public/roof/restore.js';
import { restoreWorkspaceState } from '../today/public/roof/workspace-state.js';
import { normaliseFavourites } from '../today/public/roof/launcher-model.js';

const base = 'https://inflite.ai';
const cookie = 'account=example-cookie-identifier';

test('existing Hive links and workspaces resume against the renamed app', () => {
  const path = '/atlas/#conversations=conversation-one';
  const target = '/hive/#conversations=conversation-one';
  assert.equal(format(parse(path, { roof: { hive: true } })), target);
  assert.equal(parse(path, { roof: { hive: false } }), null);
  assert.deepEqual(resumeTarget({ path, y: 600 }), { path: target, y: 600 });
  assert.deepEqual(normaliseFavourites(['atlas', 'hive', 'calendar']), ['hive', 'calendar']);
  const workspace = restoreWorkspaceState({
    version: 2, userId: 'owner', activeId: 'main',
    workspaces: [{
      id: 'main', name: 'Main',
      panes: [{ app: 'calendar' }, { app: 'atlas', route: path }], activePane: 'atlas',
      layout: { mode: 'float', windows: { atlas: { x: .25 } }, order: ['atlas', 'calendar'] },
    }],
  }, 'owner').workspaces[0];
  assert.equal(workspace.activePane, 'hive');
  assert.equal(workspace.layout.windows.hive.x, .25);
  assert.deepEqual(workspace.layout.order, ['hive', 'calendar']);
  assert.equal(workspace.panes[1].route, target);
});

test('Hive aliases preserve the admin and identity checks', async () => {
  const api = '/atlas/api/session';
  const ask = allowed => ({
    ACCOUNT_ORIGIN: 'https://account.inflite.ai',
    APPS: { fetch: async () => Response.json({ signedIn: true, user: { id: 'owner' }, apps: { mail: allowed } }) },
  });
  const request = (path, headers = {}) => new Request(base + path, { headers: { Cookie: cookie, ...headers } });
  const redirect = await worker.fetch(request('/atlas/?conversation=old'), {});
  assert.equal(redirect.status, 308);
  assert.equal(redirect.headers.get('location'), '/hive/?conversation=old');
  assert.equal((await worker.fetch(request(api), ask(false))).status, 403);
  assert.equal((await worker.fetch(request(api), { ...ask(true), HIVE_ENABLED: '0' })).status, 404);
  const session = await worker.fetch(request(api), ask(true));
  assert.equal(session.status, 200);
  const marker = session.headers.get('x-hive-owner');
  assert.match(marker, /^[a-f0-9]{32}$/);
  assert.equal(session.headers.get('x-atlas-owner'), marker);
  assert.equal((await worker.fetch(request('/hive/api/session', { 'X-Atlas-Owner': marker }), ask(true))).status, 200);
  assert.equal((await worker.fetch(request(api, { 'X-Hive-Owner': marker, 'X-Atlas-Owner': 'different' }), ask(true))).status, 409);
});

test('Account rollover accepts a missing route without falling back on denial', async () => {
  const env = hiveEnvironment({ HIVE_ENCRYPTION_KEY: 'current', ATLAS_ENCRYPTION_KEY: 'previous', ATLAS_DB: 'legacy binding' });
  assert.equal(env.HIVE_ENCRYPTION_KEY, 'current');
  assert.equal(env.HIVE_DB, 'legacy binding');
  assert.equal(hiveEnvironment({ ATLAS_ENCRYPTION_KEY: 'previous' }).HIVE_ENCRYPTION_KEY, 'previous');
  const routes = [];
  const account = async (_env, _request, options) => {
    routes.push(options.path);
    return new Response(null, { status: options.path === 'hive/fresh' ? 404 : 204 });
  };
  assert.equal((await askHiveAccount(account, env, new Request(base), { path: 'hive/fresh' })).status, 204);
  assert.deepEqual(routes, ['hive/fresh', 'atlas/fresh']);
  const denied = async (_env, _request, options) => { routes.push(options.path); return new Response(null, { status: 403 }); };
  assert.equal((await askHiveAccount(denied, env, new Request(base), { path: 'today/hive-ride/confirm' })).status, 403);
  assert.deepEqual(routes.slice(2), ['today/hive-ride/confirm']);
  // The administrator, background-context and incident service calls left with the Web connection.
  assert.equal('fetchHiveAccount' in compat, false);
});

test('the scheduled tick only upgrades released storage and never calls the account service', async () => {
  let calls = 0;
  const env = { HIVE_VERIFY_KEY: 'retired', HIVE_AUTONOMY: '1', HIVE_INCIDENT_REPAIR: '1', APPS: { fetch: async () => { calls++; return new Response(null, { status: 500 }); } } };
  const pending = [];
  await worker.scheduled({}, env, { waitUntil: promise => pending.push(promise) });
  await Promise.all(pending);
  assert.equal(calls, 0); assert.equal(pending.length, 0);
});

test('the incident desk route is gone and falls through to Hive authentication', async () => {
  const response = await worker.fetch(new Request(base + '/hive/api/internal/incidents', { method: 'POST', headers: { Authorization: 'Bearer anything' } }), {});
  assert.equal(response.status, 401);
  assert.equal((await response.json()).code, 'sign_in_required');
});
