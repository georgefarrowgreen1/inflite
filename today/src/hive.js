import { ask, accountCookie, setCookies } from './account.js';
import { askHiveAccount, fetchHiveAccount, hiveOwnerHeader, HIVE_OWNER_DOMAIN, HIVE_OWNER_HEADER, LEGACY_OWNER_HEADER } from './hive-compat.js';
import { bodyUpTo } from './body.js';
import { sameOriginAPI } from '../../shared/browser-origin.js';
import { mailJson, verifyMailSourceOwner } from './hive-workspace-context.js';
import { localAppData } from './hive-local-data.js';
import { hivePage } from './hive-page.js';
import * as store from './hive-store.js';
import { handleProjectBriefs } from './hive-project-briefs.js';
import { providerStatus, connectProvider, disconnectProvider, availableModels } from './hive-provider.js';
import { testProvider, summarizeConversation, preparePatch, runHivePrompt, streamHivePrompt, cancelHiveRequest, cancelOwnerRequests, executeScheduledHive, safeFailure, requestIdentifier } from './hive-chat.js';
import * as repository from './hive-repository.js';
import { previewRepositoryContext } from './hive-repository-context.js';
import { runHiveTask, stopScheduledOccurrence } from './hive-scheduler.js';
import { evolution } from './hive-evolution.js';
import * as coding from './hive-coding.js';
import { requireOpenHiveIncident } from './hive-incidents.js';
import * as environments from './hive-environments.js';
import { workspaceContextStorageStatus, getWorkspaceContext, setWorkspaceContext, clearWorkspaceContext } from './hive-workspace-context.js';
import { hiveActivity, hiveRunAlerts, hiveRuns } from './hive-activity.js';
import { enqueueHiveAnswer, resumeHiveAnswer, stopHiveAnswer } from './hive-run-coordinator.js';
import { publicAnswerRun, readHiveRunTimeline, runTimelineStorage, streamRunTimeline } from './hive-run-timeline.js';
import { readHiveThread, THREAD_SCHEMA_VERSION, threadStorageReady } from './hive-thread.js';
import { requireRideOperationId, RIDE_RECEIPT_SCHEMA_VERSION, rideReceiptStorageReady, saveThreadRideReceipt } from './hive-ride-receipts.js';
import { parallelResearchStorage } from './hive-parallel-research.js';
import { readHiveRunDraft } from './hive-run-drafts.js';
import { confirmProjectBriefAction, previewProjectBriefAction } from './hive-project-actions.js';
import { resolveProjectEvidence } from './hive-project-sources.js';

const PRIVATE = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin', 'Referrer-Policy': 'no-referrer' };
const API_CSP = "default-src 'none'; frame-ancestors 'none'";
const fail = (code, message, status = 400) => { throw Object.assign(new Error(message), { code, status }); };
const absent = () => fail('not_found', 'This Hive item could not be found.', 404);

function scheduleAvailability(env) {
  if (env.HIVE_AUTONOMY !== '1') return { available: false, reason: 'Background scheduling is paused in the deployment. You can save tasks and run them manually.' };
  if (!env.HIVE_VERIFY_KEY) return { available: false, reason: 'Background scheduling needs the account-service verification key.' };
  return { available: true };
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
  const verifyAdmin = async candidate => {
    if (String(candidate) !== owner) return false;
    try {
      if (env.HIVE_VERIFY_KEY) {
        const response = await fetchHiveAccount(env, 'https://account.inflite.ai/api/hive-admin', { method: 'POST', headers: { Authorization: 'Bearer ' + env.HIVE_VERIFY_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ owner }), redirect: 'manual', signal: AbortSignal.timeout(8000) });
        // A shared service key rejection is not evidence of owner revocation.
        if (!response.ok) { response.body?.cancel().catch(()=>{}); return null; }
        const proof = await accountData(response, 4096);
        return typeof proof?.allowed === 'boolean' ? proof.allowed : null;
      }
      const response = await account(env, request, { path: 'today/me', timeout: 8000 });
      if (!response?.ok) response?.body?.cancel().catch(()=>{});
      if ([401, 403].includes(response?.status)) { rememberCookies(response); return false; }
      if (!response?.ok) return null;
      const current = await accountData(response, 65536);
      if (current?.signedIn === false) { rememberCookies(response); return false; }
      if (current?.signedIn !== true || !current?.user?.id) return null;
      rememberCookies(response);
      return current?.signedIn === true && current?.apps?.mail === true && String(current?.user?.id) === owner;
    } catch { return null; }
  };
  const requireBackgroundAccess = async () => {
    if (!env.HIVE_VERIFY_KEY) fail('background_unavailable', 'Background runs need the InFlite account verification connection.', 503);
    const allowed = await verifyAdmin(owner);
    if (allowed === false) fail('administrator_unavailable', 'InFlite could not confirm administrator access for background work.', 403);
    if (allowed !== true) fail('background_unavailable', 'InFlite could not verify access for background work. Try again shortly.', 503);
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
    if (path === '/context/resolve' && method === 'POST') {
      if (hiveOwnerHeader(request) !== ownerMarker) fail('session_changed', 'Reopen Hive to confirm your account.', 409);
      return json({ resolution: await previewRepositoryContext(env, owner, await input(request), { send, signal: request.signal }) });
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
      const [provider, timelineReady, threadReady, receiptsReady] = await Promise.all([
        providerStatus(env, owner), runTimelineStorage(env, storage.schemaVersion),
        threadStorageReady(env, storage.schemaVersion), rideReceiptStorageReady(env, storage.schemaVersion),
      ]);
      const backgroundAvailable = timelineReady && !!env.HIVE_VERIFY_KEY;
      const parallelAvailable = backgroundAvailable && await parallelResearchStorage(env, storage.schemaVersion);
      let github = { connected: false };
      if (storage.ready) {
        try { github = await repository.githubStatus(env, owner); }
        catch (error) { const safe = safeFailure(error); github = { connected: false, error: safe.error, code: safe.code }; }
      }
      return json({ owner: ownerMarker, storage, provider, scheduling: scheduleAvailability(env), github, coding: await coding.codingHealth(env, provider), environments: await environments.environmentStorageStatus(env), workspaceContext: await workspaceContextStorageStatus(env), runs: { ready: timelineReady, backgroundAvailable, ...(parallelAvailable ? { parallelAvailable } : {}) }, thread: { ready: threadReady, receiptsReady } });
    }
    if (path === '/setup' && method === 'POST') {
      const body = await input(request);
      if (body.confirm !== true) fail('confirmation_required', 'Confirm the Hive storage upgrade.', 409);
      await fresh();
      return json(await store.upgradeStorage(env));
    }
    // Removing a saved key remains possible during a partial schema upgrade or
    // encryption configuration failure.
    if (path === '/provider' && method === 'DELETE') {
      await fresh();
      await coding.closeCodingSessions(env, owner, { send });
      if (storage.ready) await cancelOwnerRequests(env, owner);
      return json(await disconnectProvider(env, owner));
    }
    if (!storage.ready) fail(storage.code || 'storage_upgrade_required', env.HIVE_DB ? 'Finish Hive storage setup to use this feature.' : 'The Hive database is not configured.', env.HIVE_DB ? 409 : 503);
    if (path === '/project-briefs' || path.startsWith('/project-briefs/')) {
      if (hiveOwnerHeader(request) !== ownerMarker) fail('session_changed', 'Reopen Hive to confirm your account.', 409);
      if (storage.schemaVersion < 13) fail('storage_upgrade_required', 'Update Hive storage to use project briefs.', 409);
      return json(await handleProjectBriefs({ env, owner, request, account, send, path, url, method, input }));
    }
    const options = { send, signal: request.signal };
    if (path === '/activity' && method === 'GET') return json(await hiveActivity(env, owner, { limit: url.searchParams.has('limit') ? Number(url.searchParams.get('limit')) : 12, schemaVersion: storage.schemaVersion }));
    if (path === '/alerts' && method === 'GET') return json(await hiveRunAlerts(env, owner, { timeline: await runTimelineStorage(env, storage.schemaVersion) }));
    if (path === '/runs' && method === 'GET') {
      const timeline = await runTimelineStorage(env, storage.schemaVersion);
      return json(await hiveRuns(env, owner, {
        limit: url.searchParams.has('limit') ? Number(url.searchParams.get('limit')) : undefined,
        filter: url.searchParams.get('filter') ?? undefined, before: url.searchParams.get('before'), schemaVersion: storage.schemaVersion, timeline,
      }));
    }
    const runRoute = /^\/runs\/(answer|background|coding|scheduled)\/([^/]+)(?:\/(stop|resume|draft))?$/.exec(path);
    if ((path === '/runs' && method === 'POST') || runRoute) {
      if (!await runTimelineStorage(env, storage.schemaVersion)) fail('runs_storage_upgrade_required', 'Upgrade Hive storage to use run timelines and background answers.', 409);
      if (!runRoute) {
        const body = await input(request);
        if (body.mode !== undefined && storage.schemaVersion < 14) fail('storage_upgrade_required', 'Updating Hive conversation storage. Try again shortly.', 409);
        await requireBackgroundAccess();
        return json({ run: publicAnswerRun(await enqueueHiveAnswer(env, owner, body)) }, 202);
      }
      const [, kind, id, action] = runRoute;
      if (!action && method === 'GET') {
        const read = after => readHiveRunTimeline(env, owner, kind, id, { after, limit: url.searchParams.has('limit') ? Number(url.searchParams.get('limit')) : undefined });
        const initial = await read(Number(url.searchParams.get('after') ?? 0));
        if (url.searchParams.get('stream') !== '1') return json(initial);
        const allowed = async () => {
          const response = await account(env, request, { path: 'today/me', timeout: 8000 });
          if (!response?.ok) response?.body?.cancel().catch(()=>{});
          if (response?.status === 401 || response?.status === 403) return false;
          if (!response?.ok) return null;
          const current = await accountData(response, 65536);
          return current?.signedIn === true && current?.apps?.mail === true && String(current?.user?.id) === owner;
        };
        return streamRunTimeline(initial, { request, read, allowed, headers: { ...headers, 'Content-Security-Policy': API_CSP } });
      }
      if (action === 'draft' && method === 'GET') return json(await readHiveRunDraft(env, owner, kind, id, Number(url.searchParams.get('revision'))));
      if (kind === 'background' && method === 'POST') {
        if (action === 'stop') return json({ run: publicAnswerRun(await stopHiveAnswer(env, owner, id, await input(request, 1024))) });
        if (action === 'resume') {
          const body = await input(request, 1024);
          await requireBackgroundAccess();
          return json({ run: publicAnswerRun(await resumeHiveAnswer(env, owner, id, body)) }, 202);
        }
      }
      if (action === 'stop' && method === 'POST' && kind !== 'background') {
        const { revision } = await input(request, 1024);
        const { run } = await readHiveRunTimeline(env, owner, kind, id, { limit: 1 });
        if (revision !== run.revision || !run.canStop) fail('run_changed', 'The run has changed. Refresh its timeline.', 409);
        if (kind === 'coding') return json({ run: await coding.cancelCodingRun(env, owner, id, { send, revision }) });
        if (kind === 'scheduled') return json(await stopScheduledOccurrence(env, owner, id));
        return json(await cancelHiveRequest(env, owner, id));
      }
    }

    if (path === '/provider') {
      if (method === 'GET') return json(await providerStatus(env, owner));
      if (method === 'POST') { const body = await input(request, 8192); await fresh(); await coding.closeCodingSessions(env, owner, { send }); return json(await connectProvider(env, owner, body, options)); }
    }
    if (path === '/models' && method === 'GET') return json(await availableModels(env, owner, options));
    if (path === '/provider/test' && method === 'POST') return json(await testProvider(env, owner, await input(request), options));
    if (path === '/settings') {
      if (method === 'GET') return json(await store.getSettings(env, owner));
      if (method === 'PATCH') return json(await store.saveSettings(env, owner, await input(request)));
    }
    if (path === '/environments') {
      if (method === 'GET') {
        const status = await environments.environmentStorageStatus(env);
        return json({ ...status, environments: status.ready ? await environments.listEnvironments(env, owner) : [] });
      }
      if (method === 'POST') return json({ environment: await environments.createEnvironment(env, owner, await input(request)) }, 201);
    }
    const environmentMatch = /^\/environments\/([^/]+)$/.exec(path);
    if (environmentMatch) {
      const id = environmentMatch[1];
      if (method === 'GET') { const environment = await environments.getEnvironment(env, owner, id); if (!environment) absent(); return json({ environment }); }
      if (method === 'PATCH') return json({ environment: await environments.updateEnvironment(env, owner, id, await input(request)) });
      if (method === 'DELETE') return json(await environments.archiveEnvironment(env, owner, id));
    }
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
    const workspaceMatch = /^\/conversations\/([^/]+)\/workspace-context$/.exec(path);
    if (workspaceMatch) {
      const id = workspaceMatch[1];
      if (method === 'GET') return json(await getWorkspaceContext(env, owner, id));
      if (method === 'POST') return json(await setWorkspaceContext(env, owner, id, (await input(request, 4096)).source, { ...options, request }));
      if (method === 'DELETE') return json(await clearWorkspaceContext(env, owner, id));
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
    let match = /^\/conversations\/([^/]+)(?:\/(export|summary))?$/.exec(path);
    if (match) {
      const id = match[1], action = match[2];
      if (action === 'summary' && method === 'POST') return json(await summarizeConversation(env, owner, id, await input(request), options));
      if (method === 'GET') {
        const conversation = await store.getConversation(env, owner, id);
        if (!conversation) absent();
        if (action === 'export') return exportConversation(env, owner, conversation, headers);
        if (!action) return json({ conversation, ...await store.getMessagePage(env, owner, id, { limit: url.searchParams.has('limit') ? Number(url.searchParams.get('limit')) : 100, beforeId: url.searchParams.get('before') }) });
      }
      if (!action && method === 'PATCH') return json({ conversation: await store.updateConversation(env, owner, id, await input(request)) });
      if (!action && method === 'DELETE') { await coding.closeCodingSessions(env, owner, { conversationId: id, send }); return json(await store.deleteConversation(env, owner, id)); }
    }
    if (path === '/chat' && method === 'POST') {
      const body = await input(request);
      if (body.mode !== undefined && storage.schemaVersion < 14) fail('storage_upgrade_required', 'Updating Hive conversation storage. Try again shortly.', 409);
      const operation = { ...options, owner, request, account, mode: body.mode, repository: body.repository, webSearch: body.webSearch, previousMessageId: body.previousMessageId, conversationId: body.conversationId, requestId: body.requestId, prompt: body.prompt, includeFitness: body.includeFitness === true, allowConversationContext: body.allowConversationContext, weatherLocation: body.weatherLocation, context: body.context || [] };
      return body.stream === true ? await streamHivePrompt(env, operation, { headers, ctx }) : json(await runHivePrompt(env, operation));
    }
    // The browser observes these sessions; its lifetime does not own them.
    // Do not pass request.signal into the hosted execution lifecycle.
    const kickCoding = id => {
      if (ctx?.waitUntil) ctx.waitUntil(coding.progressCodingSetup(env, owner, id, { send }).catch(error => {
        console.warn(JSON.stringify({ event: 'hive_coding_observation_failed', code: safeFailure(error).code }));
      }));
    };
    if (path === '/coding/inbox' && method === 'GET') return json(await coding.getCodingInbox(env, owner, {
      filter: url.searchParams.get('filter') ?? 'all', before: url.searchParams.get('before'),
    }));
    if (path === '/coding/runs') {
      if (method === 'GET') return json({ runs: await coding.getCodingRuns(env, owner, url.searchParams.get('conversationId')) });
      if (method === 'POST') { const run = await coding.startCodingRun(env, owner, await input(request), options); kickCoding(run.id); return json({ run }, 202); }
    }
    match = /^\/coding\/runs\/([^/]+)(?:\/(cancel|continue|changes|checks|diff|publish))?$/.exec(path);
    if (match) {
      const id = match[1], action = match[2];
      if (!action && method === 'GET') return json({ run: await coding.advanceCodingRun(env, owner, id, { send }) });
      if (action === 'cancel' && method === 'POST') return json({ run: await coding.cancelCodingRun(env, owner, id, { send }) });
      if (action === 'continue' && method === 'POST') { const run = await coding.continueCodingRun(env, owner, id, await input(request), { send }); kickCoding(id); return json({ run }, 202); }
      if (action === 'changes' && method === 'GET') return json(await coding.codingReview(env, owner, id, { send }));
      if (action === 'checks' && method === 'GET') return json(await coding.codingChecks(env, owner, id, Number(url.searchParams.get('revision')), options));
      if (action === 'diff' && method === 'GET') return json(await coding.codingDiff(env, owner, id, url.searchParams.get('path'), url.searchParams.get('revision')));
      if (action === 'publish' && method === 'POST') {
        const body = await input(request);
        await fresh();
        const verifyIncident = (owner, incident, repository, services) => requireOpenHiveIncident(env, owner, incident, repository, services);
        return json(await coding.publishCodingRun(env, owner, id, body, { send, verifyIncident }));
      }
    }
    match = /^\/requests\/([^/]+)\/cancel$/.exec(path);
    if (match && method === 'POST') { await cancelHiveRequest(env, owner, match[1]); return json({ cancelled: true }); }
    if (path === '/usage' && method === 'GET') return json(await store.usageSummary(env, owner));
    if (path === '/briefs') {
      if (method === 'GET') return json({ briefs: await store.listBriefs(env, owner) });
      if (method === 'POST') return json({ brief: await store.createBrief(env, owner, await input(request)) }, 201);
    }
    match = /^\/briefs\/([^/]+)(?:\/(export))?$/.exec(path);
    if (match) {
      if (method === 'GET') {
        const brief = await store.getBrief(env, owner, match[1]);
        if (!brief) absent();
        return match[2] ? download('# ' + brief.title + '\n\n' + brief.answer + markdownSources(brief.sources) + '\n', brief.title, headers) : json({ brief });
      }
      if (!match[2] && method === 'DELETE') return json(await store.deleteBrief(env, owner, match[1]));
    }
    if (path === '/github') {
      if (method === 'GET') return json(await repository.githubStatus(env, owner));
      if (method === 'POST') { const body = await input(request, 8192); await fresh(); return json(await repository.connectGithub(env, owner, body.token, options)); }
      if (method === 'DELETE') { await fresh(); return json(await repository.disconnectGithub(env, owner)); }
    }
    if (method === 'GET') {
      const repo = url.searchParams.get('repository');
      if (path === '/repositories') return json(await repository.listRepositories(env, owner, options));
      if (path === '/repositories/tree') return json(await repository.repositoryTree(env, owner, { repository: repo, ref: url.searchParams.get('ref') || undefined }, options));
      if (path === '/repositories/pulls') return json(await repository.repositoryPulls(env, owner, repo, options));
      if (path === '/repositories/jobs') return json(await repository.repositoryJobs(env, owner, repo, options));
      if (path === '/repositories/context') return json({ context: await repository.repositoryContext(env, owner, { repository: repo, kind: url.searchParams.get('kind'), path: url.searchParams.get('path'), ref: url.searchParams.get('ref') || undefined, number: Number(url.searchParams.get('number')), id: Number(url.searchParams.get('id')) }, options) });
    }
    if (path === '/patches' && method === 'GET') return json({ patches: await repository.listPatches(env, owner) });
    if (path === '/patches/prepare' && method === 'POST') return json(await preparePatch(env, owner, await input(request), options), 201);
    match = /^\/patches\/([^/]+)(?:\/(publish))?$/.exec(path);
    if (match) {
      if (!match[2] && method === 'GET') { const patch = await repository.getPatch(env, owner, match[1]); if (!patch) absent(); return json({ patch }); }
      if (match[2] === 'publish' && method === 'POST') {
        if ((await input(request)).confirm !== true) fail('confirmation_required', 'Review the patch and confirm creation of its draft pull request.', 409);
        await fresh();
        return json(await repository.publishPatch(env, owner, match[1], options));
      }
    }
    if (path === '/tasks') {
      if (method === 'GET') return json({ tasks: await store.listTasks(env, owner), autonomous: scheduleAvailability(env).available });
      if (method === 'POST') return json({ task: await store.createTask(env, owner, await input(request)) }, 201);
      if (['PATCH', 'DELETE'].includes(method)) {
        const body = await input(request);
        if (method === 'DELETE') { await store.updateTask(env, owner, body.id, { enabled: false }); return json({ cancelled: true }); }
        if (body.enabled === true) {
          if (body.confirm !== true) fail('confirmation_required', 'Confirm recurring API usage before enabling this task.', 409);
          const availability = scheduleAvailability(env);
          if (!availability.available) fail('scheduling_unavailable', availability.reason, 503);
          const allowed = await verifyAdmin(owner);
          if (allowed === false) fail('administrator_unavailable', 'Administrator access is no longer available for scheduling.', 403);
          if (allowed !== true) fail('account_unavailable', 'InFlite could not check your account right now. Try again shortly.', 503);
          if (!(await providerStatus(env, owner)).decryptable) fail('provider_not_configured', 'Save an OpenAI connection before enabling this task.', 409);
        }
        return json({ task: await store.updateTask(env, owner, body.id, body) });
      }
    }
    match = /^\/tasks\/([^/]+)\/(runs|run)$/.exec(path);
    if (match) {
      if (match[2] === 'runs' && method === 'GET') return json({ runs: await store.taskRuns(env, owner, match[1]) });
      if (match[2] === 'run' && method === 'POST') {
        const body = await input(request);
        if (body.confirm !== true) fail('confirmation_required', 'Confirm this task run and its API usage.', 409);
        requestIdentifier(body.requestId);
        const completion = runHiveTask(env, owner, match[1], { requestId: body.requestId, verifyAdmin, execute: args => executeScheduledHive(env, args, { send }) });
        ctx?.waitUntil?.(completion);
        return json({ run: await completion });
      }
    }
    if (path === '/stop' && method === 'POST') return json(await store.stopTasks(env, owner));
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
