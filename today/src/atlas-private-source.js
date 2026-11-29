import { listProjectSources, projectError, resolveProjectSource } from './atlas-project-sources.js';

const sourceNouns = [
  ['atlas', /^(?:(?:saved|InFlite)\s+)*(?:Atlas\s+(?:conversation|thread|chat)s?)\b/i],
  ['mail', /^(?:InFlite\s+)?(?:Mail(?:\s+(?:conversation|thread)s?)?|e-?mails?(?:\s+threads?)?)\b/i],
  ['notes', /^(?:InFlite\s+)?notes?(?![-\w])/i],
];
const names = { atlas:'Atlas conversation', mail:'Mail thread', notes:'note' };
const labels = { atlas:'Atlas', mail:'Mail', notes:'Notes' };
const askTitle = kind => projectError('source_title_required', 'Which ' + names[kind] + ' would you like me to read? Include its exact title in quotation marks.', 409);
const notFound = kind => projectError('source_title_not_found', 'I couldn’t find that ' + names[kind] + '. Check its exact title and try again.', 409);
const ambiguous = kind => projectError('source_title_ambiguous', 'I couldn’t identify a single ' + names[kind] + ' with that title. Choose the source in the Atlas source picker.', 409);
const sameTitle = (left, right) => typeof left === 'string' && left.trim().normalize('NFC').toLowerCase() === right.trim().normalize('NFC').toLowerCase();

const citedNoun = '(note|(?:mail|email) (?:thread|conversation)|email|atlas (?:conversation|thread|chat))';
const citedReference = '(?:(?:that|the) same|that) ';
const previousRead = new RegExp('^(?:(?:can|could|would) you )?(?:please )?(?:read|re-?read|check|summari[sz]e|recap|review|show(?: me)?|quote) ' + citedReference + citedNoun + '(?: (?:again|once more|exactly))?[.!?]?$', 'i');
const previousQuestion = new RegExp('^what (?:does|did) ' + citedReference + citedNoun + ' say(?: exactly| again)?[.!?]?$', 'i');

// Only a direct read request in the current user's own message can authorize
// lookup. Never infer a title from a previous turn, paste, mention or negation.
export function privateSourceRequest(prompt) {
  if (typeof prompt !== 'string') return null;
  const message = prompt.trim();
  if (!message || /[\r\n\u0000-\u001f\u007f]/u.test(message)) return null;
  const previous = previousRead.exec(message) || previousQuestion.exec(message);
  if (previous) {
    const noun = previous[1].toLowerCase();
    return { kind:noun === 'note' ? 'notes' : noun.startsWith('atlas ') ? 'atlas' : 'mail', previous:true };
  }
  const lead = /^(?:(?:can|could|would) you\s+)?(?:please\s+)?(?:(?:summari[sz]e|read|recap|review|find|look up|show(?: me)?|pull up)\s+|(?:give me (?:a |the )?(?:summary|recap) of)\s+|(?:what (?:does|did))\s+)(?:(?:my|the)\s+)?/i.exec(message);
  if (!lead) return null;
  const rest = message.slice(lead[0].length);
  const whatDoes = /\bwhat (?:does|did)\s/i.test(lead[0]);
  for (const [kind, noun] of sourceNouns) {
    const match = noun.exec(rest);
    if (!match) continue;
    let tail = rest.slice(match[0].length).trim();
    if (whatDoes) {
      if (/^say[.!?]?$/i.test(tail)) return {kind};
      if (!/\s+say\s*[?.!]?$/i.test(tail)) return null;
      tail = tail.replace(/\s+say\s*[?.!]?$/i, '').trim();
    }
    const marker = /^(?:(?:with (?:the )?)?(?:title|subject)(?:\s+of)?\s*:\s*|(?:with (?:the )?(?:title|subject)(?: of)?|titled|entitled|called|named)\s+)/i.exec(tail);
    if (kind === 'mail' && /^(?:address(?:es)?|aliases?|accounts?|notifications?|providers?|marketing)\b/i.test(tail)) return null;
    const explicitlyOwned = /(?:^|\s)my\s*$/i.test(lead[0]) || /^(?:saved |InFlite |Atlas |Mail thread|Mail conversation)/i.test(match[0]);
    if (!marker && !explicitlyOwned && !/^["“'‘]/.test(tail) && !/^[.!?]?$/.test(tail)) return null;
    if (marker) tail = tail.slice(marker[0].length).trim();
    const quoted = /^(?:"([^"]+)"|“([^”]+)”|'([^']+)'|‘([^’]+)’)(?:\s+in (?:\d{1,2}|a few) (?:bullets|bullet points|sentences))?\s*[.!?]?$/i.exec(tail);
    let title;
    if (quoted) title = quoted.slice(1).find(Boolean);
    else if (marker && !/["“”‘’<>\x60]/u.test(tail) && !/\b(?:and then|and (?:send|delete|publish|edit|read|summari[sz]e|forward|search)|instead of|except for)\b|https?:\/\//i.test(tail)) title = tail.replace(/[.!?]$/, '').trim();
    if (!title || title.length > 160) return {kind};
    return {kind, title};
  }
  return null;
}

export function requireInteractiveSource(read, { scheduled, background, request } = {}) {
  if (read && (scheduled || background || !request)) {
    projectError('private_source_interactive_only', 'Send this request directly in Atlas to read the selected private source.', 409);
  }
}

async function previousSource(env, owner, kind, options) {
  const missingReference = () => projectError('source_reference_missing', 'Include the exact title. The preceding answer does not identify one verified ' + names[kind] + ' to reopen.', 409);
  if (typeof options.previousMessageId !== 'string' || !options.previousMessageId || options.previousMessageId.length > 600) missingReference();
  const row = await env.ATLAS_DB.prepare('SELECT id,status,context_json,sources_json FROM atlas_turns WHERE owner=? AND conversation_id=? ORDER BY created_at DESC,id DESC LIMIT 1')
    .bind(owner, options.conversationId).first();
  if (!row || row.id !== options.previousMessageId || row.status !== 'completed') missingReference();
  let context, citations;
  try { context = JSON.parse(row.context_json); citations = JSON.parse(row.sources_json); } catch { missingReference(); }
  if (!Array.isArray(context) || !Array.isArray(citations)) missingReference();
  const references = context.filter(ref => ref?.kind === 'app_source');
  const reference = references[0];
  if (references.length !== 1 || reference.app !== kind || reference.automatic !== true ||
      typeof reference.url !== 'string' || !citations.some(citation => citation?.url === reference.url)) missingReference();
  return resolveProjectSource(env, owner, {kind, id:reference.id}, options);
}

async function namedSource(env, owner, {kind,title}, options) {
  if (!title) askTitle(kind);
  const candidates = await listProjectSources(env, owner, kind, title, { ...options, requireCompleteSearch:true });
  const matches = candidates.filter(source => sameTitle(source.title, title));
  if (!matches.length) notFound(kind);
  if (matches.length !== 1) ambiguous(kind);
  return resolveProjectSource(env, owner, matches[0], { ...options, verifySourceTitle: actual => {
    if (!sameTitle(actual, title)) notFound(kind);
  }});
}

export async function loadPrivateSource(env, owner, read, options) {
  const {kind} = read;
  const source = read.previous ? await previousSource(env, owner, kind, options) : await namedSource(env, owner, read, options);
  // Limit source text separately from the thread's historical prompt budget.
  // Preserve chronological order, preferring the latest authored entries.
  let remaining = 24000, truncated = source.truncated;
  const entries = [];
  for (const entry of source.entries.toReversed()) {
    if (!entry.text?.trim()) continue;
    if (!remaining) { truncated = true; break; }
    const text = entry.text.slice(0,remaining);
    if (text.length !== entry.text.length) truncated = true;
    entries.push({ speaker:entry.speaker, role:entry.role, text });
    remaining -= text.length;
  }
  if (!entries.length) projectError('source_text_unavailable', 'This ' + names[kind] + ' has no readable text. Open it in ' + labels[kind] + ' to check it.', 409);
  return { kind:'app_source', app:kind, id:source.id, title:source.title,
    url:new URL(source.url, options.request.url).href, automatic:true, capturedAt:Date.now(), truncated,
    text:JSON.stringify({ app:labels[kind], title:source.title, partial:truncated, entries:entries.reverse() }) };
}
