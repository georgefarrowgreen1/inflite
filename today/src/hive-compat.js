import { appFetch } from './apps.js';

// The existing owner marker stays valid for tabs opened before the rename.
export const HIVE_OWNER_DOMAIN = 'atlas-owner:';
export const HIVE_OWNER_HEADER = 'X-Hive-Owner';
export const LEGACY_OWNER_HEADER = 'X-Atlas-Owner';
export const hiveOwnerHeader = request => request.headers.get(HIVE_OWNER_HEADER) ?? request.headers.get(LEGACY_OWNER_HEADER);
export const hiveSourceKind = kind => kind === 'atlas' ? 'hive' : kind;
export const hiveSourcePath = path => typeof path === 'string' ? path.replace(/^\/atlas(?=\/|$)/, '/hive') : path;
export const legacyHiveOperation = key => typeof key === 'string' && key.startsWith('atlas-');
export const hivePublicationPrefix = legacy => legacy ? { branch: 'atlas/', name: 'Atlas' } : { branch: 'hive/', name: 'Hive' };

export function hiveEnvironment(env) {
  if (!env) return env;
  const verify = env.HIVE_VERIFY_KEY ?? env.ATLAS_VERIFY_KEY;
  const encryption = env.HIVE_ENCRYPTION_KEY ?? env.ATLAS_ENCRYPTION_KEY;
  const database = env.HIVE_DB ?? env.ATLAS_DB;
  if (verify === env.HIVE_VERIFY_KEY && encryption === env.HIVE_ENCRYPTION_KEY && database === env.HIVE_DB) return env;
  return { ...env, HIVE_VERIFY_KEY: verify, HIVE_ENCRYPTION_KEY: encryption, HIVE_DB: database };
}

export function canonicalHiveRequest(request) {
  const url = new URL(request.url);
  if (url.pathname === '/atlas.svg') {
    url.pathname = '/hive.svg';
  } else if (/^\/atlas(?:\/|$)/.test(url.pathname)) {
    url.pathname = '/hive' + url.pathname.slice('/atlas'.length);
  } else {
    return request;
  }
  return new Request(url, request);
}

async function accountRollover(send, path, legacy) {
  const response = await send(path);
  if (response?.status !== 404 || !legacy) return response;
  await response.body?.cancel().catch(() => {});
  return send(legacy);
}

export function askHiveAccount(account, env, request, options) {
  const { path } = options;
  const legacy = path === 'hive/fresh' ? 'atlas/fresh'
    : /^today\/hive-ride(?:\/|$)/.test(path) ? path.replace('today/hive-ride', 'today/atlas-ride') : null;
  return accountRollover(value => account(env, request, { ...options, path: value }), path, legacy);
}

export function fetchHiveAccount(env, url, options) {
  const endpoint = new URL(url);
  let legacy;
  if (endpoint.hostname === 'account.inflite.ai' && /^\/api\/hive-(?:admin|context|incidents)$/.test(endpoint.pathname)) {
    legacy = new URL(endpoint);
    legacy.pathname = legacy.pathname.replace('/api/hive-', '/api/atlas-');
  }
  return accountRollover(value => appFetch(env, value, options), endpoint, legacy);
}
