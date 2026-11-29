import { ask } from './account.js';
import { bodyUpTo } from './body.js';
import { mailJson, verifyMailSourceOwner } from './hive-workspace-context.js';
import { hiveSourceKind } from './hive-compat.js';

const ids = {
  hive: /^(?:[A-Za-z0-9_-]{1,40}|legacy-(?:[a-f0-9]{2}){1,60}-(?:research|developer|personal|fitness|tasks))$/,
  notes: /^[a-f0-9]{32}$/,
  mail: /^[A-Za-z0-9_-]{1,64}$/,
};
const paths = { hive: '/hive/#conversations=', notes: '/notes/#item=', mail: '/mail/#thread=' };
const fallback = { hive: 'Hive conversation', notes: 'Untitled note', mail: 'Mail conversation' };
const MAX_TEXT = 4000;
const MAX_THREADS = 30;
const MAX_MESSAGES = 4;
const mailProofs = new WeakMap();
const clean = (value, max) => typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max) : '';
export function projectError(code, message, status = 400) { throw Object.assign(new Error(message), { code, status }); }
const missing = () => projectError('source_not_found', 'The selected source is no longer available.', 404);
const unavailable = () => projectError('source_unavailable', 'The source could not be verified. Try again shortly.', 503);
function requireCompleteResult(count, options) {
  if (options?.requireCompleteSearch && count >= MAX_THREADS) projectError('source_title_ambiguous', 'Too many titles match this search. Choose the source in the Hive source picker.', 409);
}
const stamp = value => Math.max(0, Number(value) || 0);

function reference(kind, id, title, updatedAt) {
  return { kind, id, title: clean(title, 160) || fallback[kind], url: paths[kind] + encodeURIComponent(id), updatedAt: stamp(updatedAt) };
}
function validateKind(kind) {
  if (typeof kind !== 'string' || !Object.hasOwn(ids, kind)) projectError('source_invalid', 'Choose Hive, Notes or Mail.');
}
function validateRef(ref) {
  const kind = hiveSourceKind(ref?.kind);
  validateKind(kind);
  if (typeof ref.id !== 'string' || !ids[kind].test(ref.id)) projectError('source_invalid', 'Choose a valid source.');
  return { ...ref, kind };
}
export function projectReferences(raw, { allowEmpty = false } = {}) {
  if (!Array.isArray(raw) || (!allowEmpty && !raw.length) || raw.length > 8) projectError('sources_invalid', 'Choose up to eight sources.');
  const seen = new Set();
  return raw.map(value => {
    const ref = validateRef(value);
    const key = ref.kind + ':' + ref.id;
    if (seen.has(key)) projectError('sources_invalid', 'Each source can be selected once.');
    seen.add(key);
    return { kind: ref.kind, id: ref.id };
  });
}

// Only forward the signed-in account identity. The Notes endpoint checks its
// own access controls and prevents an account switch from changing the target.
async function notesJson(env, owner, options, settings) {
  const account = options.account || ask;
  const response = await account(env, options.request, {
    ...settings, headers: { 'X-Inflite-Owner': owner }, timeout: 8000,
  });
  if (response?.status === 404) missing();
  if ([401, 403].includes(response?.status)) projectError('notes_access_required', 'Open Notes and confirm your access before using this source.', response.status);
  if (!response?.ok) unavailable();
  const raw = await bodyUpTo(response, 262144, { signal: options.signal || options.request?.signal });
  if (raw === null) projectError('source_too_large', 'This note is too large to read.', 413);
  try { return JSON.parse(raw); } catch { unavailable(); }
}
async function mailOwner(env, owner, options) {
  // A context is unique to one signed-in HTTP request. Share the entitlement
  // read across that request's explicitly selected threads.
  let cached = mailProofs.get(options);
  if (!cached || cached.owner !== owner || cached.request !== options.request || cached.env !== env) {
    cached = { env, owner, request: options.request, proof: verifyMailSourceOwner(env, owner, options.request, options) };
    mailProofs.set(options, cached);
  }
  await cached.proof;
}
export async function listProjectSources(env, owner, kind, query, options) {
  kind = hiveSourceKind(kind);
  validateKind(kind);
  const q = clean(query, 161);
  if (q.length > 160) projectError('source_query_invalid', 'Shorten the search to 160 characters.');
  if (kind === 'hive') {
    const { results } = await env.HIVE_DB.prepare('SELECT id,title,updated_at FROM atlas_conversations WHERE owner=? AND archived=0 AND instr(lower(title),lower(?))>0 ORDER BY updated_at DESC,id LIMIT ?').bind(owner, q, MAX_THREADS).all();
    requireCompleteResult(results.length, options);
    return results.filter(r => (typeof r.id === 'string' && ids.hive.test(r.id))).map(r => reference(kind, r.id, r.title, r.updated_at));
  }
  if (kind === 'notes') {
    const notes = await notesJson(env, owner, options, { method: 'POST', path: 'today/organise/list', body: JSON.stringify({ kind, q, limit: MAX_THREADS, projection: 'reference' }) });
    if (!Array.isArray(notes?.records)) unavailable();
    requireCompleteResult(notes.records.length, options);
    return notes.records.filter(r => r?.kind === 'notes' && typeof r.id === 'string' && ids.notes.test(r.id)).slice(0, MAX_THREADS).map(r => reference(kind, r.id, r.title, r.updatedAt));
  }
  await mailOwner(env, owner, options);
  const projection = { projection: 'reference', limit: MAX_THREADS };
  const result = q
    ? await mailJson(env, options.request, '/api/threads/search', { ...options, threadSearch: { ...projection, q } })
    : await mailJson(env, options.request, '/api/threads?projection=reference&limit=' + MAX_THREADS, options);
  if (result.projection !== 'reference' || !Array.isArray(result.threads)) unavailable();
  requireCompleteResult(result.threads.length, options);
  return result.threads.filter(row => typeof row?.id === 'string' && ids.mail.test(row.id)).slice(0, MAX_THREADS)
    .map(row => reference(kind, row.id, row.subject, row.date));
}
async function hiveSource(env, owner, id, options) {
  const row = await env.HIVE_DB.prepare('SELECT id,title,updated_at FROM atlas_conversations WHERE owner=? AND id=?').bind(owner, id).first();
  if (!row) missing();
  const source = reference('hive', id, row.title, row.updated_at);
  options?.verifySourceTitle?.(source.title);
  const { results } = await env.HIVE_DB.prepare("SELECT id,substr(prompt,1,4001) AS prompt,substr(answer,1,4001) AS answer,created_at,updated_at FROM atlas_turns WHERE owner=? AND conversation_id=? AND status='completed' ORDER BY created_at DESC,id DESC LIMIT 7").bind(owner, id).all();
  let truncated = results.length > 6;
  const entries = [];
  for (const turn of results.slice(0, 6).reverse()) {
    for (const [field, role, speaker] of [['prompt', 'self', 'You'], ['answer', 'assistant', 'Hive']]) {
      const text = clean(turn[field], MAX_TEXT);
      if (turn[field]?.length > MAX_TEXT) truncated = true;
      if (text) entries.push({ speaker, role, text, at: stamp(field === 'prompt' ? turn.created_at : turn.updated_at), messageId: turn.id, url: source.url, textTruncated: turn[field].length > MAX_TEXT });
    }
    source.updatedAt = Math.max(source.updatedAt, stamp(turn.updated_at));
  }
  return { ...source, entries, text: entries.map(e => e.text).join('\n'), truncated };
}
async function noteSource(env, owner, id, options) {
  const result = await notesJson(env, owner, options, { path: 'today/organise/record', query: new URLSearchParams({ kind: 'notes', id }) });
  const note = result?.record;
  if (!note || note.id !== id || note.kind !== 'notes') unavailable();
  const source = reference('notes', id, note.title, note.updatedAt);
  options.verifySourceTitle?.(source.title);
  const lines = [note.text || '', ...(note.checklist || []).map(c => (c.done ? '[x] ' : '[ ] ') + c.text)];
  const content = lines.join('\n').trim(), text = clean(content, 12000);
  return { ...source, text, truncated: content.length > 12000, entries: [{ role: 'unknown', speaker: null, text, at: source.updatedAt, messageId: id, url: source.url, textTruncated: content.length > 12000 }] };
}
function mailEvidence(message, url) {
  // Plain text preserves the quoted boundaries that HTML flattening would lose.
  const text = clean(message.text, MAX_TEXT + 1);
  const sent = message.folder === 'sent';
  return {
    speaker: sent ? 'You' : clean(message.from?.name || message.from?.email, 160) || null,
    role: sent ? 'self' : 'other', text: text.slice(0, MAX_TEXT), at: stamp(message.date),
    messageId: message.id, url, textTruncated: text.length > MAX_TEXT
  };
}
async function mailSource(env, owner, id, options) {
  await mailOwner(env, owner, options);
  const thread = await mailJson(env, options.request, '/api/threads/' + id + '?paged=1', options);
  if (!Array.isArray(thread.messages) || thread.id !== id) unavailable();
  if (thread.trashed) missing();
  const messages = thread.messages.filter(m => m && ids.mail.test(m.id) && m.threadId === id && ['inbox','archive','sent'].includes(m.folder))
    .sort((a, b) => stamp(b.date) - stamp(a.date));
  if (!messages.length) missing();
  const source = reference('mail', id, thread.subject, Math.max(stamp(thread.date), stamp(messages[0].date)));
  options.verifySourceTitle?.(source.title);
  let truncated = Boolean(thread.nextAfter || messages.length > MAX_MESSAGES);
  const selected = messages.slice(0, MAX_MESSAGES).reverse();
  const entries = await Promise.all(selected.map(async meta => {
    const msg = await mailJson(env, options.request, '/api/messages/' + meta.id, { ...options, max: 262144 });
    if (msg.threadId !== id || msg.id !== meta.id || msg.folder !== meta.folder) unavailable();
    const entry = mailEvidence(msg, source.url);
    if (entry.textTruncated || !entry.text || msg.hasAttachments || msg.attachments?.length) truncated = true;
    return entry;
  }));
  return { ...source, entries, text: entries.map(e => e.text).join('\n'), truncated };
}
// A saved brief already has its dated excerpts. Reopening it verifies the
// selected objects at their owner service without fetching Mail bodies again.
export async function verifyProjectSourceAccess(env, owner, ref, options) {
  ref = validateRef(ref);
  if (ref.kind === 'mail') {
    await mailOwner(env, owner, options);
    const thread = await mailJson(env, options.request, '/api/threads/' + ref.id + '?paged=1', options);
    if (!thread || thread.id !== ref.id || !Array.isArray(thread.messages)) unavailable();
    if (thread.trashed || !thread.messages.some(m => m.threadId === ref.id && ['inbox','archive','sent'].includes(m.folder))) missing();
  } else if (ref.kind === 'hive') {
    const present = await env.HIVE_DB.prepare('SELECT 1 AS present FROM atlas_conversations WHERE owner=? AND id=?').bind(owner, ref.id).first();
    if (!present) missing();
  } else {
    const result = await notesJson(env, owner, options, { path: 'today/organise/record', query: new URLSearchParams({ kind: 'notes', id: ref.id }) });
    if (result?.record?.id !== ref.id || result.record.kind !== 'notes') unavailable();
  }
  return { kind: ref.kind, id: ref.id };
}
export async function resolveProjectSource(env, owner, ref, options) {
  ref = validateRef(ref);
  switch (ref.kind) {
    case 'hive': return hiveSource(env, owner, ref.id, options);
    case 'notes': return noteSource(env, owner, ref.id, options);
    case 'mail': return mailSource(env, owner, ref.id, options);
  }
}


// Confirm only the cited entry. New messages elsewhere in a thread do not
// require another read of their bodies, and an assistant turn cannot authorize a save.
export async function resolveProjectEvidence(env, owner, ref, options) {
  ref = validateRef(ref);
  if (typeof ref.messageId !== 'string' || !ref.messageId || ref.messageId.length > 600) missing();
  if (ref.kind === 'notes') {
    if (ref.messageId !== ref.id) missing();
    return (await noteSource(env, owner, ref.id, options)).entries[0];
  }
  if (ref.kind === 'hive') {
    const turn = await env.HIVE_DB.prepare(`
      SELECT t.id, substr(t.prompt,1,4001) AS prompt, t.created_at
      FROM atlas_turns t JOIN atlas_conversations c ON c.owner=t.owner AND c.id=t.conversation_id
      WHERE t.owner=? AND t.conversation_id=? AND t.id=? AND t.status='completed'
    `).bind(owner, ref.id, ref.messageId).first();
    if (!turn) missing();
    return { messageId: turn.id, role: 'self', speaker: 'You', text: clean(turn.prompt, MAX_TEXT),
      at: stamp(turn.created_at), textTruncated: turn.prompt.length > MAX_TEXT };
  }
  if (!ids.mail.test(ref.messageId)) missing();
  await mailOwner(env, owner, options);
  const message = await mailJson(env, options.request, '/api/messages/' + ref.messageId, { ...options, max: 262144 });
  if (message.id !== ref.messageId || message.threadId !== ref.id || !['sent','inbox','archive'].includes(message.folder)) missing();
  return mailEvidence(message, paths.mail + encodeURIComponent(ref.id));
}
