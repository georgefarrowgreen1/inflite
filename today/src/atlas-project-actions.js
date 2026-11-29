import { credentialKeyBytes, decryptIntegration, encryptIntegration } from './atlas-credentials.js';

const MINUTE = 60000;
const ITEM_LIFETIME = 30 * MINUTE;
const PREVIEW_LIFETIME = 10 * MINUTE;
const badTitle = /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u;
const fail = (code, message, status = 400) => { throw Object.assign(new Error(message), { code, status }); };

function fields(object, allowed) {
  if (!object || Array.isArray(object) || typeof object !== 'object' || Object.keys(object).some(key => !allowed.includes(key))) {
    fail('draft_fields_invalid', 'Review the fields in this draft.');
  }
}

// The existing Atlas encryption key authenticates these short-lived, owner-bound
// review envelopes. Neither analyzing nor previewing has to persist a proposal.
async function seal(env, owner, purpose, value) {
  try {
    const { iv, ciphertext } = await encryptIntegration(env, owner, 'project-brief-v1/' + purpose, JSON.stringify(value));
    return iv + '.' + ciphertext;
  } catch {
    fail('drafts_unavailable', 'Atlas could not prepare a private draft right now.', 503);
  }
}

async function open(env, owner, purpose, token, now) {
  const invalid = () => fail('draft_review_invalid', 'Open the project brief again to review this draft.', 409);
  if (typeof token !== 'string' || token.length > 8192) invalid();
  const parts = token.split('.');
  if (parts.length !== 2) invalid();
  let value;
  try {
    value = JSON.parse(await decryptIntegration(env, owner, 'project-brief-v1/' + purpose, { iv: parts[0], ciphertext: parts[1] }));
  } catch { invalid(); }
  if (!Number.isSafeInteger(value?.expiresAt) || value.expiresAt <= now) {
    fail('draft_review_expired', 'This review expired. Open the brief and review the draft again.', 410);
  }
  return value;
}

async function stableId(parts) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(parts)));
  return Array.from(new Uint8Array(hash).subarray(0, 16), byte => byte.toString(16).padStart(2, '0')).join('');
}

// Each proof binds the cited message or note to the text seen during review.
function revision(entry) {
  return stableId([entry.messageId, entry.role, entry.speaker, entry.at, entry.text, !!entry.textTruncated]);
}

export async function signProjectBriefActions(env, owner, result, sources, now = Date.now()) {
  const signed = { ...result };
  try { credentialKeyBytes(env); } catch { return { ...signed, draftsAvailable: false }; }
  const selected = new Map(sources.map(source => [source.kind + '/' + source.id, source]));
  const revisions = new Map();
  const sign = async (group, item) => {
    const { sourceId, messageId, app } = item.evidence;
    const entry = selected.get(app + '/' + sourceId)?.entries?.find(entry =>
      messageId && entry.messageId === messageId && ['self','other','unknown'].includes(entry.role));
    if (!entry) return item;
    if (!revisions.has(entry)) revisions.set(entry, revision(entry));
    const source = { kind: app, id: sourceId, messageId, revision: await revisions.get(entry) };
    const key = await stableId(['project-brief-v1', owner, group, app, sourceId, messageId || '', item.text]);
    const itemToken = await seal(env, owner, 'item', { key, source, expiresAt: now + ITEM_LIFETIME });
    return { ...item, itemToken };
  };
  for (const group of ['commitments', 'decisions']) {
    signed[group] = await Promise.all((result[group] || []).map(item => sign(group, item)));
  }
  return signed;
}

function time(value, label) {
  if (!Number.isSafeInteger(value) || value < 0 || value >= Date.UTC(2100, 0, 1)) {
    fail('draft_time_invalid', 'Choose a valid ' + label + '.');
  }
  return value;
}

export async function previewProjectBriefAction(env, owner, body, now = Date.now()) {
  if (!['task', 'calendar'].includes(body?.destination)) fail('draft_destination_invalid', 'Choose Tasks or Calendar for this draft.');
  const task = body.destination === 'task';
  fields(body, ['itemToken', 'destination', 'title', ...(task ? ['dueAt'] : ['start', 'end', 'timezone'])]);
  const item = await open(env, owner, 'item', body.itemToken, now);
  if (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 160 || badTitle.test(body.title)) {
    fail('draft_title_invalid', 'Enter a title of up to 160 characters.');
  }
  const preview = { destination: body.destination, title: body.title.trim() };
  if (task) {
    preview.dueAt = body.dueAt == null ? null : time(body.dueAt, 'due date');
    if (preview.dueAt > now + 10 * 366 * 86400000) fail('draft_time_invalid', 'Choose a due date within ten years.');
  } else {
    preview.start = time(body.start, 'start time');
    preview.end = time(body.end, 'end time');
    if (preview.end <= preview.start || preview.end - preview.start > 31 * 86400000) {
      fail('draft_time_invalid', 'The end must follow the start, within 31 days.');
    }
    if (typeof body.timezone !== 'string' || !body.timezone || body.timezone.length > 80) fail('draft_timezone_invalid', 'Choose a time zone.');
    try { new Intl.DateTimeFormat('en', { timeZone: body.timezone }); }
    catch { fail('draft_timezone_invalid', 'Choose a valid time zone.'); }
    preview.timezone = body.timezone;
  }
  // Matching reviews share the native operation ID even after a reload. A
  // separately approved title or time is a distinct private task or hold.
  const operationId = await stableId(['project-action-v1', item.key, preview]);
  preview.expiresAt = Math.min(item.expiresAt, now + PREVIEW_LIFETIME);
  const previewToken = await seal(env, owner, 'preview', { ...preview, operationId, source: item.source });
  return { preview, previewToken };
}

export async function confirmProjectBriefAction(env, owner, body, { callAccount, readEvidence }, now = Date.now()) {
  fields(body, ['confirm', 'previewToken']);
  if (body.confirm !== true) fail('confirmation_required', 'Review the draft and confirm to save it.', 409);
  const draft = await open(env, owner, 'preview', body.previewToken, now);
  const { title, destination, operationId } = draft;
  const { kind, id: sourceId, messageId } = draft.source;
  const entry = await readEvidence({ kind, id: sourceId, messageId });
  if (await revision(entry) !== draft.source.revision) {
    fail('draft_source_changed', 'The source changed. Analyze it again before saving your draft.', 409);
  }
  const task = destination === 'task';
  // Both account endpoints enforce the captured owner, and atomically replay
  // operation IDs. A retried request after a lost response cannot create a copy.
  const payload = task
    ? { title, dueAt: draft.dueAt, notify: false, operationId }
    : { kind: 'calendar', id: operationId, operationId, version: 0, deleted: false,
        value: { title, allDay: false, start: draft.start, end: draft.end, timezone: draft.timezone } };
  const saved = await callAccount({
    path: task ? 'today/system/actions' : 'today/organise/record', method: task ? 'POST' : 'PUT',
    headers: { 'X-Inflite-Owner': owner }, body: JSON.stringify(payload)
  });
  const record = task ? saved?.action : saved?.record;
  const id = record?.id;
  if (task ? typeof id !== 'string' || !/^[\w-]{32}$/.test(id) : id !== operationId || record.kind !== 'calendar') {
    fail('draft_save_unverified', 'Atlas could not verify the save. Retry the same review to check it.', 503);
  }
  const matchesReview = record.title === title && (task
    ? record.dueAt === draft.dueAt && record.status === 'open' && record.notify === false
    : record.deleted === false && record.allDay === false && record.start === draft.start && record.end === draft.end && record.timezone === draft.timezone);
  if (!matchesReview) fail('draft_save_changed', 'The saved item differs from this review. Open the destination to check it.', 409);
  return { receipt: { id, title: record.title, destination, url: task ? '/#you=action-' + id : '/calendar/#item=' + id } };
}
