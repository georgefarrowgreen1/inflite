import { ask, accountCookie, setCookies } from './account.js';
import { askHiveAccount, hiveOwnerHeader, HIVE_OWNER_DOMAIN, HIVE_OWNER_HEADER, LEGACY_OWNER_HEADER } from './hive-compat.js';
import { bodyUpTo } from './body.js';
import { sameOriginAPI } from '../../shared/browser-origin.js';
import { mailJson, verifyMailSourceOwner } from './hive-workspace-context.js';
import { localAppData } from './hive-local-data.js';
import { hivePage } from './hive-page.js';
import * as store from './hive-store.js';
import { handleProjectBriefs } from './hive-project-briefs.js';
import { evolution } from './hive-evolution.js';
import { hiveActivity } from './hive-activity.js';
import { readHiveThread, THREAD_SCHEMA_VERSION, threadStorageReady } from './hive-thread.js';
import { requireRideOperationId, RIDE_RECEIPT_SCHEMA_VERSION, rideReceiptStorageReady, saveThreadRideReceipt } from './hive-ride-receipts.js';
import { confirmProjectBriefAction, previewProjectBriefAction } from './hive-project-actions.js';
import { resolveProjectEvidence } from './hive-project-sources.js';
import { handleSync, syncStorageReady } from './hive-sync.js';

const PRIVATE = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin', 'Referrer-Policy': 'no-referrer' };
const API_CSP = "default-src 'none'; frame-ancestors 'none'";
const fail = (code, message, status = 400) => { throw Object.assign(new Error(message), { code, status }); };
const absent = () => fail('not_found', 'This Hive item could not be found.', 404);

// Only a deliberate Hive error reaches the client; anything else is generic.
function safeFailure(error, requestId) {
  const known = typeof error?.code === 'string' && /^[a-z][a-z0-9_]{0,95}$/.test(error.code) && Number.isInteger(error.status);
  const value = { error: known ? error.message : 'Hive could not complete this request. Try again.', code: known ? error.code : 'hive_request_failed', requestId };
  if (Number.isFinite(error?.retryAfter)) value.retryAfter = Math.min(3600, Math.max(0, error.retryAfter));
  return value;
}

async function input(request, limit = 65536) {
  const raw = await bodyUpTo(request, limit);
  if (raw === null) fail('request_too_large', 'This request is too large.', 413);
  let body;
  try { body = JSON.parse(raw); } catch { fail('request_invalid', 'Hive could not read this request.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail('request_invalid', 'Hive could not read this request.');
  return body;
}

function markdownSources(sources) {
  return sources?.length ? '\n\n### Sources\n\n' + sources.map((s, i) => `${i + 1}. ${String(s.title || s.url).replace(/[\r\n]/g, ' ')} — ${s.url}`).join('\n') : '';
}

function download(text, title, headers) {
  const filename = String(title || 'hive').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 80) || 'hive';
  return new Response(text, { headers: { ...headers, 'Content-Type': 'text/markdown; charset=utf-8', 'Content-Disposition': `attachment; filename="${filename}.md"`, 'Content-Security-Policy': API_CSP } });
}

function exportConversation(env, owner, conversation, headers) {
  const encoder = new TextEncoder(), turns = store.iterateMessages(env, owner, conversation.id);
  let first = true;
  const stream = new ReadableStream({
    async pull(controller) {
      try {
        if (first) {
          first = false;
          controller.enqueue(encoder.encode('# ' + conversation.title + '\n\nWorkspace: ' + conversation.mode + (conversation.repository ? '\nRepository: ' + conversation.repository : '') + '\n'));
          return;
        }
        const next = await turns.next();
        if (next.done) { controller.close(); return; }
        const m = next.value;
        controller.enqueue(encoder.encode('\n---\n\n## You\n\n' + m.prompt + '\n\n## Hive\n\nStatus: ' + m.status + '\n\n' + m.answer + markdownSources(m.sources) + '\n'));
      } catch (error) { controller.error(error); }
    },
    async cancel() { await turns.return(); }
  });
  return download(stream, conversation.title, headers);
}

// The account service remains authoritative for every page, asset and API call.
// An opaque identity marker lets the client discard late responses after an
// account switch without exposing an email or raw account identifier.
export async function hive(request, env, { account: upstreamAccount = ask, send = fetch, ctx } = {}) {
  const account = (bindings, req, options) => askHiveAccount(upstreamAccount, bindings, req, options);
  const renewals = new Map();
  const rememberCookies = response => {
    for (const cookie of setCookies(response)) {
      const match = /^((?:__Secure-)?account|ifl_rw)=/.exec(cookie);
      if (match) renewals.set(match[1], cookie);
    }
  };
  const response = await handleHive(request, env, { account, send, ctx, rememberCookies });
  for (const cookie of renewals.values()) response.headers.append('Set-Cookie', cookie);
  return response;
}

async function handleHive(request, env, { account, send, ctx, rememberCookies }) {
  const url = new URL(request.url), started = Date.now(), diagnosticId = crypto.randomUUID();
  let headers = { ...PRIVATE };
  const json = (data, status = 200) => Response.json(data, { status, headers: { ...headers, 'Content-Security-Policy': API_CSP } });
  const accountUnavailable = () => json({ error: 'InFlite could not check your account right now. Your work is still saved. Try again shortly.', code: 'account_unavailable' }, 503);
  const accountData = async (response, limit, signal = request.signal) => JSON.parse(await bodyUpTo(response, limit, { signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]) }));
  if (!accountCookie(request)) return json({ error: 'Sign in to InFlite to open Hive.', code: 'sign_in_required' }, 401);
  if (url.pathname.startsWith('/hive/api/')) {
    const writing=!['GET','HEAD'].includes(request.method);
    if (!sameOriginAPI(request,url.origin) || (writing && request.headers.get('X-Inflite')!=='1')) return json({error:'Open Hive on InFlite to continue.',code:'invalid_origin'},403);
  }
  let view, identityResponse;
  try {
    const result = identityResponse = await account(env, request, { path: 'today/me', timeout: 8000 });
    if (!result?.ok) result?.body?.cancel().catch(()=>{});
    if (result?.status === 401) { rememberCookies(result); return json({ error: 'Sign in to InFlite to open Hive.', code: 'sign_in_required' }, 401); }
    if (result?.status === 403) { rememberCookies(result); return json({ error: 'Hive is available to InFlite administrators.', code: 'access_denied' }, 403); }
    if (!result?.ok) return accountUnavailable();
    view = await accountData(result, 65536);
  } catch { return accountUnavailable(); }
  if (view?.signedIn === false) { rememberCookies(identityResponse); return json({ error: 'Sign in to InFlite to open Hive.', code: 'sign_in_required' }, 401); }
  if (view?.signedIn !== true || !view?.user?.id || !['string', 'number'].includes(typeof view.user.id)) return accountUnavailable();
  rememberCookies(identityResponse);
  if (view?.apps?.mail !== true) return json({ error: 'Hive is available to InFlite administrators.', code: 'access_denied' }, 403);
  const owner = String(view.user.id);
  const ownerMarker = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(HIVE_OWNER_DOMAIN + owner))), b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
  headers[HIVE_OWNER_HEADER] = ownerMarker;
  headers[LEGACY_OWNER_HEADER] = ownerMarker;
  // For a device forecast the shell also identifies the account that
  // supplied the snapshot. Never validate a stale shell against a new login.
  const shellOwner = url.pathname === '/hive/api/session' ? request.headers.get('X-Inflite-Owner') : null;
  if ((shellOwner !== null && shellOwner !== owner) ||
      [HIVE_OWNER_HEADER, LEGACY_OWNER_HEADER].some(name => request.headers.has(name) && request.headers.get(name) !== ownerMarker)) {
    return json({ error: 'The signed-in account changed. Reload Hive before continuing.', code: 'session_changed' }, 409);
  }
  const fresh = async () => {
    let proof, response;
    try {
      response = await account(env, request, { path: 'hive/fresh', timeout: 8000 });
      if (response?.ok) proof = await accountData(response, 4096);
      else response?.body?.cancel().catch(()=>{});
    } catch {}
    if ([401, 403].includes(response?.status) || proof?.fresh === false) { rememberCookies(response); fail('identity_confirmation_required', 'Confirm your identity in InFlite, then try again.', 403); }
    if (!response?.ok || proof?.fresh !== true || !proof.owner) fail('account_unavailable', 'InFlite could not confirm your identity right now. Try again shortly.', 503);
    rememberCookies(response);
    if (String(proof.owner) !== owner) fail('session_changed', 'The signed-in account changed. Reload Hive before continuing.', 409);
  };
  try {
    if (['GET', 'HEAD'].includes(request.method) && ['/hive', '/hive/'].includes(url.pathname)) {
      const nonce = crypto.randomUUID();
      return new Response(request.method === 'HEAD' ? null : hivePage(nonce), { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': `default-src 'none'; script-src 'self' 'nonce-${nonce}'; style-src 'self' 'nonce-${nonce}'; font-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'` } });
    }
    // Keep the document policy unchanged. Only the downloader can reach the
    // weight host, and only the local engine can compile WASM. Both worker
    // entry points go through the same administrator check as Hive itself.
    if (['GET', 'HEAD'].includes(request.method) && ['/hive/local/download.js', '/hive/local/engine.js'].includes(url.pathname)) {
      const asset = await env.ASSETS.fetch(request);
      if (asset.status !== 200) {
        asset.body?.cancel().catch(() => {});
        return json({ error: 'Hive Local is unavailable.' }, 503);
      }
      const engine = url.pathname.endsWith('/engine.js');
      const policy = engine
        ? "script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self'"
        : "script-src 'self'; worker-src 'self'; connect-src 'self' https://huggingface.co https://*.hf.co";
      return new Response(request.method === 'HEAD' ? null : asset.body, { headers: {
        ...headers, 'Content-Type': 'text/javascript; charset=utf-8',
        'Content-Security-Policy': API_CSP + '; ' + policy,
      } });
    }
    if (['GET', 'HEAD'].includes(request.method) && ['/hive/assets/app.js', '/hive/assets/style.css'].includes(url.pathname)) {
      const response = await env.ASSETS.fetch(request);
      if (request.method==='HEAD') response.body?.cancel().catch(()=>{});
      return new Response(request.method === 'HEAD' ? null : response.body, { status: response.status, headers: { ...headers, 'Content-Type': url.pathname.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/css; charset=utf-8' } });
    }
    if (!url.pathname.startsWith('/hive/api/')) return json({ error: 'Hive route not found.', code: 'not_found' }, 404);
    const path = url.pathname.slice('/hive/api'.length), method = request.method;
    if (path === '/session' && method === 'GET') return json({ owner: ownerMarker, signedIn: true, available: true });
    if (path === '/local/routines' && method === 'POST') {
      if (hiveOwnerHeader(request) !== ownerMarker) fail('session_changed','Reopen Hive to confirm your account.',409);
      const result=await account(env,request,{path:'today/hive-routines',method:'POST',
        headers:{'X-Inflite-Ride-Owner':owner},body:JSON.stringify(await input(request,2048)),timeout:8000});
      if(result) rememberCookies(result);
      if(!result?.ok) {
        result?.body?.cancel().catch(()=>{});
        if(result?.status===409) fail('changed','Review your routines again.',409);
        fail('unavailable','Could not verify the routine. Refresh your schedules.',503);
      }
      return json(await accountData(result,16384));
    }
    if (path === '/local/data' && method === 'POST') {
      if (hiveOwnerHeader(request) !== ownerMarker) fail('session_changed', 'Reopen Hive to confirm your account.', 409);
      const read = async (options, limit) => {
        const result = await account(env, request, { ...options, headers: { 'X-Inflite-Owner': owner }, timeout: 8000 });
        if (result) rememberCookies(result);
        if (!result?.ok) {
          result?.body?.cancel().catch(() => {});
          if (result?.status === 401) fail('session_changed', 'Reopen Hive to confirm your account.', 409);
          return null;
        }
        return accountData(result, limit);
      };
      const signal = request.signal;
      const mailbox = async () => {
        await verifyMailSourceOwner(env, owner, request, { send, signal });
        return (path,threadSearch) => mailJson(env, request, path, { send, signal, max:262144,threadSearch });
      };
      const performance = async () => {
        const result=await account(env, request, {path:"today/hive-ride/performance",query:new URLSearchParams({race:"1",week:"1"}),
          headers:{"X-Inflite-Ride-Owner":owner},timeout:6000});
        if (result) rememberCookies(result);
        if (!result?.ok) {
          await result?.body?.cancel().catch(()=>{});
          if ([401,403,409].includes(result?.status)) fail("session_changed","Reopen Hive to confirm your account.",409);
          return null;
        }
        return accountData(result,16384);
      };
      return json(await localAppData(await input(request, 1024), { read, send, signal, mailbox, performance }));
    }
    if (path === '/identity' && method === 'GET') { await fresh(); return json({ confirmed: true, owner: ownerMarker }); }
    if (method === 'POST' && ['/project-briefs/preview', '/project-briefs/confirm'].includes(path)) {
      if (hiveOwnerHeader(request) !== ownerMarker) fail('session_changed', 'Reopen the project brief to confirm your account.', 409);
      const body = await input(request, 16384);
      if (path.endsWith('/preview')) return json(await previewProjectBriefAction(env, owner, body));
      const readEvidence = ref => resolveProjectEvidence(env, owner, ref, { request, account, send, signal: request.signal });
      const callAccount = async options => {
        const response = await account(env, request, { ...options, timeout: 15000 });
        if (response) rememberCookies(response);
        if (!response?.ok) response?.body?.cancel().catch(()=>{});
        if (response?.status === 401) fail('session_changed', 'Your account changed. Reopen Hive to continue.', 409);
        if (response?.status === 403) fail('access_denied', 'You no longer have access to save this draft.', 403);
        if (response?.status === 409 || response?.status === 410) fail('draft_save_conflict', 'The item or its destination changed. Check the destination before reviewing it again.', response.status);
        if (response?.status === 429) fail('draft_busy', 'Too many requests. Retry this review shortly.', 429);
        if (!response?.ok) fail('draft_save_unverified', 'Hive could not verify the save. Retry the same review to check it.', 503);
        return accountData(response, 16384);
      };
      return json(await confirmProjectBriefAction(env, owner, body, { readEvidence, callAccount }));
    }
    if (path === '/ride-watch' || path.startsWith('/ride-watch/')) {
      const action = path.slice('/ride-watch'.length);
      const writing = method === 'POST' && ['/preview', '/confirm', '/stop', '/keep', '/review'].includes(action);
      if (!(method === 'GET' && !action) && !writing) return json({error: 'Ride watch action unavailable.'}, 404);
      if (writing && hiveOwnerHeader(request) !== ownerMarker) return json({error: 'Reopen the ride in Hive to confirm your account.', code: 'session_changed'}, 409);
      const posted = writing ? await input(request, 4096) : null;
      let conversationId = null;
      if (action === '/confirm' && Object.hasOwn(posted, 'conversationId')) {
        conversationId = posted.conversationId;
        delete posted.conversationId;
        requireRideOperationId(posted);
        const { schemaVersion } = await store.storageStatus(env);
        if (!await rideReceiptStorageReady(env, schemaVersion)) fail('ride_receipt_storage_upgrade_required', 'Updating conversation storage. Try your ride confirmation again shortly.', 409);
        const conversation = await store.getConversation(env, owner, conversationId);
        if (!conversation) absent();
        if (conversation.archived) fail('conversation_archived', 'Restore this conversation before confirming a ride in it.', 409);
      }
      // Once submitted, a thread-linked confirmation can finish if the rider
      // closes the tab. Account still rechecks current access and the review.
      const detached = !!conversationId && typeof ctx?.waitUntil === 'function';
      const proxyRequest = detached ? new Request(request.url, { method, headers: request.headers, cf: request.cf }) : request;
      const complete = async () => {
        const upstream = await account(env, proxyRequest, { path: 'today/hive-ride' + action, method, body: posted && JSON.stringify(posted),
          headers: { 'X-Inflite-Ride-Owner': owner }, timeout: detached ? 25000 : 30000 });
        if (!upstream || upstream.status >= 500) {
          upstream?.body?.cancel().catch(()=>{});
          return json({ error: 'The ride planner is temporarily unavailable. Reopen the watch to check your saved plan.', code: 'ride_unavailable' }, 503);
        }
        const result = await accountData(upstream, 256 * 1024, proxyRequest.signal);
        if (!result || typeof result !== 'object' || Array.isArray(result)) return accountUnavailable();
        rememberCookies(upstream);
        if (!upstream.ok || !conversationId) return json(result, upstream.status);
        const entry = await saveThreadRideReceipt(env, owner, conversationId, posted, result.watch);
        return json({ ...result, entry }, upstream.status);
      };
      const completion = complete();
      if (detached) ctx.waitUntil(completion.catch(() => {}));
      return await completion;
    }
    const storage = await store.storageStatus(env);
    if (path === '/health' && method === 'GET') {
      const [threadReady, receiptsReady] = await Promise.all([
        threadStorageReady(env, storage.schemaVersion), rideReceiptStorageReady(env, storage.schemaVersion),
      ]);
      return json({ owner: ownerMarker, storage, thread: { ready: threadReady, receiptsReady } });
    }
    if (path === '/setup' && method === 'POST') {
      const body = await input(request);
      if (body.confirm !== true) fail('confirmation_required', 'Confirm the Hive storage upgrade.', 409);
      await fresh();
      return json(await store.upgradeStorage(env));
    }
    if (!storage.ready) fail(storage.code || 'storage_upgrade_required', env.HIVE_DB ? 'Finish Hive storage setup to use this feature.' : 'The Hive database is not configured.', env.HIVE_DB ? 409 : 503);
    if (path === '/project-briefs' || path.startsWith('/project-briefs/')) {
      if (hiveOwnerHeader(request) !== ownerMarker) fail('session_changed', 'Reopen Hive to confirm your account.', 409);
      if (storage.schemaVersion < 13) fail('storage_upgrade_required', 'Update Hive storage to use project briefs.', 409);
      return json(await handleProjectBriefs({ env, owner, request, account, send, path, url, method, input }));
    }
    if (path === '/sync' || path.startsWith('/sync/')) {
      if (hiveOwnerHeader(request) !== ownerMarker) fail('session_changed', 'Reopen Hive to confirm your account.', 409);
      if (!await syncStorageReady(env, storage.schemaVersion)) fail('sync_storage_upgrade_required', 'Update Hive storage to turn on sync.', 409);
      const result = await handleSync({ env, owner, marker: ownerMarker, path, method, input: limit => input(request, limit), fresh, url, schemaVersion: storage.schemaVersion });
      if (result) return json(result);
    }
    if (path === '/activity' && method === 'GET') return json(await hiveActivity(env, owner, { limit: url.searchParams.has('limit') ? Number(url.searchParams.get('limit')) : 12 }));
    if (path === '/conversations') {
      if (method === 'GET') {
        const archived = url.searchParams.get('archived') === '1';
        if (url.searchParams.get('view') === 'index') return json(await store.listConversationIndex(env, owner, { archived, before: url.searchParams.get('before') }));
        return json({ conversations: await store.listConversations(env, owner, { archived }) });
      }
      if (method === 'POST') return json({ conversation: await store.createConversation(env, owner, await input(request)) }, 201);
    }
    if (path === '/conversations/search' && method === 'POST') {
      const body=await input(request,4096);
      if(typeof body.query!=='string'||typeof body.archived!=='boolean'||(body.before!=null&&typeof body.before!=='string'))fail('invalid_request','Invalid conversation search.');
      return json(await store.listConversationIndex(env,owner,{archived:body.archived,before:body.before??null,query:body.query}));
    }
    const threadMatch = /^\/conversations\/([^/]+)\/thread$/.exec(path);
    if (threadMatch && method === 'GET') {
      if (storage.schemaVersion < THREAD_SCHEMA_VERSION) fail('thread_storage_upgrade_required', 'Updating conversation storage. Try again shortly.', 409);
      return json(await readHiveThread(env, owner, threadMatch[1], {
        cursor: url.searchParams.get('after'),
        limit: url.searchParams.has('limit') ? Number(url.searchParams.get('limit')) : undefined,
        withRideReceipts: storage.schemaVersion >= RIDE_RECEIPT_SCHEMA_VERSION,
      }));
    }
    let match = /^\/conversations\/([^/]+)(?:\/(export))?$/.exec(path);
    if (match) {
      const id = match[1], action = match[2];
      if (method === 'GET') {
        const conversation = await store.getConversation(env, owner, id);
        if (!conversation) absent();
        if (action === 'export') return exportConversation(env, owner, conversation, headers);
        return json({ conversation, ...await store.getMessagePage(env, owner, id, { limit: url.searchParams.has('limit') ? Number(url.searchParams.get('limit')) : 100, beforeId: url.searchParams.get('before') }) });
      }
      if (!action && method === 'PATCH') return json({ conversation: await store.updateConversation(env, owner, id, await input(request)) });
      if (!action && method === 'DELETE') return json(await store.deleteConversation(env, owner, id));
    }
    if (path === '/briefs' && method === 'GET') return json({ briefs: await store.listBriefs(env, owner) });
    match = /^\/briefs\/([^/]+)(?:\/(export))?$/.exec(path);
    if (match) {
      if (method === 'GET') {
        const brief = await store.getBrief(env, owner, match[1]);
        if (!brief) absent();
        return match[2] ? download('# ' + brief.title + '\n\n' + brief.answer + markdownSources(brief.sources) + '\n', brief.title, headers) : json({ brief });
      }
      if (!match[2] && method === 'DELETE') return json(await store.deleteBrief(env, owner, match[1]));
    }
    if (path === '/evolution') return evolution(request, env, owner, json);
    return json({ error: 'This Hive route or method is unavailable.', code: 'route_not_found' }, 404);
  } catch (error) {
    const safe = safeFailure(error, diagnosticId);
    const supplied = Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599 ? error.status : 503;
    // An upstream credential rejection must never look like an InFlite sign-out.
    const status = supplied === 401 && safe.code !== 'sign_in_required' ? 422 : supplied;
    console.warn(JSON.stringify({ event: 'hive_request_failed', requestId: diagnosticId, code: safe.code, status, durationMs: Date.now() - started }));
    return json(safe, status);
  }
}
