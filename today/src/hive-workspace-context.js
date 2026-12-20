// Authorized server reads of the owner's Mail, for Hive Local lookups and project
// briefs. Mail content is untrusted source material; only plain text is kept.
import { accountCookie } from './account.js';
import { bodyUpTo } from './body.js';
import { fetchUpstream } from './upstream.js';

const MAX_MESSAGE_TEXT = 6000;
const fail = (code, message, status = 400) => { throw Object.assign(new Error(message), { code, status }); };
const unavailable = () => fail('mail_context_unavailable', 'Mail could not load the selected conversation. Your Hive conversation is still saved. Try again shortly.', 503);
const clean = (value, length) => typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, length) : '';

function mailOrigin(env) {
  let url;
  try { url = new URL(env.MAIL_ORIGIN || 'https://email.inflite.ai'); } catch { unavailable(); }
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) unavailable();
  return url.origin;
}

export async function mailJson(env, request, path, { send = fetch, signal, max = 131072, threadSearch } = {}) {
  const cookie = request && accountCookie(request);
  if (!cookie) fail('sign_in_required', 'Sign in to InFlite to use the selected Mail conversation.', 401);
  const origin = mailOrigin(env), timeout = AbortSignal.timeout(8000);
  const abort = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const headers = new Headers({ Cookie: cookie, Accept: 'application/json', Origin: origin });
  const init = { headers, redirect: 'manual', signal: abort };
  if (threadSearch !== undefined) {
    if (path !== '/api/threads/search') unavailable();
    init.method = 'POST';
    init.body = JSON.stringify(threadSearch);
    headers.set('Content-Type', 'application/json');
    headers.set('X-Inflite', '1');
  }
  // This is an authorized server read, not a body route added to the Mail hub.
  const url = origin + path;
  let response;
  try {
    response = await fetchUpstream((address, init) => typeof env.MAIL?.fetch === 'function' ? env.MAIL.fetch(new Request(address, init)) : send(address, init), url, init, { signal: abort, timeout: 8000 });
    if (response?.status === 401) fail('sign_in_required', 'Sign in to InFlite to use the selected Mail conversation.', 401);
    if (response?.status === 403) fail('identity_confirmation_required', 'Confirm your identity in InFlite to read the selected Mail conversation.', 403);
    if (response?.status === 404) fail('mail_context_not_found', 'The selected Mail conversation is no longer available. Choose another conversation or remove it from Hive.', 404);
    if (!response?.ok) unavailable();
    if(/^\/api\/attachments\/[\w-]{1,64}$/.test(path)) {
      // Only conversation() can construct this path after verifying the parent and selected part.
      const reader=response.body.getReader();
      let binary='';
      try {
        for(;;) {
          const {value,done}=await reader.read();
          if(done)break;
          if(binary.length+value.length>2097152)fail('too_large','Choose a smaller attachment.',413);
          for(let n=0;n<value.length;n+=8192)binary+=String.fromCharCode(...value.subarray(n,n+8192));
        }
        return {encoded:btoa(binary)};
      } finally {await reader.cancel().catch(()=>{});}
    }
    const raw = await bodyUpTo(response, max, { signal: abort });
    if (raw === null) fail('mail_context_too_large', 'This Mail conversation is too large to attach. Choose an individual message.', 413);
    let data;
    try { data = JSON.parse(raw); } catch { unavailable(); }
    if (!data || typeof data !== 'object' || Array.isArray(data)) unavailable();
    return data;
  } catch (error) {
    if (error?.code && Number.isInteger(error.status)) throw error;
    if (signal?.aborted) fail('request_cancelled', 'The request was stopped.', 499);
    unavailable();
  }
}

export function plainMessage(message) {
  if (typeof message.text === 'string' && message.text.trim()) return clean(message.text, MAX_MESSAGE_TEXT + 1);
  // Plain text only. Never inject email HTML into the Hive page or load
  // images/attachments. HTML-only messages are conservatively marked partial.
  const html = clean(message.html, 120000).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '').replace(/<[^>]*>/g, ' ');
  return clean(html.replace(/&nbsp;/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&amp;/gi, '&').replace(/\s+/g, ' '), MAX_MESSAGE_TEXT + 1) || clean(message.snippet, MAX_MESSAGE_TEXT);
}

export async function verifyMailSourceOwner(env, owner, request, options) {
  const session = await mailJson(env, request, '/api/session', { ...options, max: 16384 });
  if (session.access === 'signin') fail('sign_in_required', 'Sign in to InFlite to use Mail context.', 401);
  if (['passkey', 'reauth'].includes(session.access)) fail('identity_confirmation_required', 'Confirm your identity in InFlite to read the selected Mail conversation.', 403);
  if (session.access === 'notadmin') fail('mail_context_forbidden', 'Your InFlite account cannot read this Mail conversation.', 403);
  if (session.access !== 'ok' || !session.user?.id) unavailable();
  if (String(session.user?.id || '') !== String(owner)) fail('session_changed', 'The signed-in account changed. Reload Hive before attaching Mail context.', 409);
}
