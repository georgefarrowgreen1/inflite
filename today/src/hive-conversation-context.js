const topics = {
  weather: /\b(?:weather|forecasts?|rain(?:y|ing|fall)?|showers?|storms?|driest|drier|wind|air quality|temperature)\b/u,
  fitness: /\b(?:fitness|rides?|riding|cycl(?:e|ing|ist)|bik(?:e|ing)|workouts?|training|cadence|endurance|paces?|recovery)\b/u,
  coding: /\b(?:bugs?|debug|coding|code|codebase|repo(?:sitory)?|regression|patch|tests?|endpoint|branch|github|implementation)\b/u
};
const continuity = /\b(?:earlier|previously|last time|previous (?:chat|thread|conversation|discussion)|(?:other|different|separate|past|saved|prior) (?:chat|thread|conversation)s?|(?:we|you) (?:discussed|hit|saw|said|found|covered|planned|decided|talked about|worked on)|same (?:ride|workout|forecast|bug|repo|route|project))\b/u;
const noHistory = /\b(?:ignore|exclude|avoid|without|never|don't|do not)\b[^.!?]{0,64}\b(?:earlier|history|memory|other|previous|prior|(?:past|saved) (?:chat|thread|conversation)s?)\b/u;
const importedWording = /(?:^|\n)\s*(?:>|~~~|\x60\x60\x60|from:\s)|\b(?:quote|transcript|source|example|prompt|message|email|note)\s*:\s|\b(?:following|quoted|pasted|forwarded) (?:text|message|prompt|note|email)\b/u;
const fillers = new Set('about again also an and are around as at before can check could did do earlier else find for from had has have help hit how i in is it last look make me my of on or other our please previous read right say see show so that the their them then there these they this time to up us use was we were what when where which who why will with would you your'.split(' '));
const canonical = {
  biking: 'ride', bike: 'ride', cycling: 'ride', cyclist: 'ride', riding: 'ride', rides: 'ride',
  bugs: 'bug', forecasts: 'forecast', rainfall: 'rain', raining: 'rain', rains: 'rain', rainy: 'rain',
  repo: 'repository', repos: 'repository', repositories: 'repository', workouts: 'workout',
  moving: 'move', moved: 'move', moves: 'move', reschedule: 'move', rescheduled: 'move', rescheduling: 'move'
};
const MAX_CONVERSATIONS = 32;
const TURNS_PER_CONVERSATION = 3;
const HISTORY_CHECK_LIMIT = 64;
const MAX_TURN_TEXT = 650;

function words(value) {
  return (value.toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}][\p{L}\p{N}-]*/gu) || [])
    .map(word => Object.hasOwn(canonical, word) ? canonical[word] : word)
    .filter(word => word.length > 2 && !fillers.has(word));
}

function matchingTopics(value) {
  return Object.keys(topics).filter(topic => topics[topic].test(value));
}

function lookupRequest(prompt) {
  const text = typeof prompt === 'string' ? prompt.slice(0, 2500).normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'") : '';
  if (importedWording.test(text)) return null;
  // Quotes cannot trigger an implicit search. A title collision remains a
  // direct-source lookup through the existing explicit read path.
  const own = text.replace(/"[^"]*"|“[^”]*”|\x60[^\x60]*\x60/g, ' ');
  if (noHistory.test(own)) return null;
  const domains = matchingTopics(own);
  const terms = new Set(words(own));
  return terms.size >= 2 && (continuity.test(own) || domains.length >= 2) ? { domains, terms } : null;
}

function selectDomain(turn, conversation) {
  const mode = turn.mode || conversation.mode;
  const matches = matchingTopics((turn.prompt + ' ' + conversation.title).toLowerCase().normalize('NFKC'));
  if (mode === 'developer') return 'coding';
  if (mode === 'fitness') return 'fitness';
  if (matches.includes('weather')) return 'weather';
  return matches.length === 1 ? matches[0] : null;
}

function rank(turn, conversation, lookup) {
  const subject = new Set(words(turn.prompt));
  const title = new Set(words(conversation.title));
  let shared = 0, primary = 0, titleHits = 0;
  for (const term of lookup.terms) {
    if (subject.has(term)) primary++;
    if (title.has(term)) titleHits++;
    if (subject.has(term) || title.has(term)) shared++;
  }
  // A common word like "ride" or "bug" alone does not identify a subject.
  return shared >= 2 && primary > 0 ? primary * 2 + titleHits : 0;
}

function matchingRepository(turn, conversation, verified) {
  const prior = turn.repository || conversation.repository;
  return !prior || Boolean(verified && prior.toLowerCase() === verified.toLowerCase());
}

function canUseAnswer(turn, conversation, verified) {
  // A previous answer may incorporate another turn's input. A thread with
  // private app data, selected memory or mixed repositories gives us only a
  // user-authored excerpt, even if the particular answer lacks attachments.
  return conversation.selfContained === 1 && matchingRepository(turn, conversation, verified);
}

function sourceLink(request, id) {
  const url = new URL('/hive/', request.url);
  url.hash = 'conversations=' + encodeURIComponent(id);
  return url.href;
}

async function recentConversations(env, owner, conversationId, repository) {
  // Limit the outer selection before visiting the indexed suffix of each
  // conversation. D1 returns excerpts and metadata, never complete threads.
  const approvedAttachments = `CASE
    WHEN context_json = '[]' THEN 1
    WHEN json_valid(context_json) <> 1 THEN 0
    WHEN json_type(context_json) <> 'array' THEN 0
    ELSE NOT EXISTS (
      SELECT 1 FROM json_each(context_json) entry
      WHERE CASE
        WHEN entry.type <> 'object' THEN 1
        WHEN json_extract(entry.value, '$.kind') = 'live_weather'
          THEN COALESCE(json_extract(entry.value, '$.locationKind'), '') NOT IN ('postcode', 'place')
        WHEN COALESCE(json_extract(entry.value, '$.kind'), '') NOT IN ('file', 'pull', 'job') THEN 1
        ELSE ?5 = '' OR COALESCE(lower(json_extract(entry.value, '$.repository')), '') <> ?5
      END
    ) END`;
  const { results } = await env.HIVE_DB.prepare(`
    WITH recent AS (
      SELECT id, title, mode, repository, summary
      FROM atlas_conversations
      WHERE owner = ?1 AND archived = 0 AND id <> ?2
      ORDER BY updated_at DESC, id LIMIT ?3
    )
    SELECT c.id, c.title, c.mode, c.repository,
      (COALESCE(c.summary, '') = '' AND (
        SELECT COUNT(*) <= ?7 AND COALESCE(MAX(denied), 0) = 0 FROM (
          SELECT ((${approvedAttachments}) <> 1
            OR (turn_repository IS NOT NULL AND lower(turn_repository) <> ?5)) AS denied
          FROM atlas_turns WHERE owner = ?1 AND conversation_id = c.id
          ORDER BY created_at DESC, id DESC LIMIT ?8
        )
      )) AS selfContained,
      (SELECT json_group_array(json_object(
        'id', t.id, 'mode', t.turn_mode, 'repository', t.turn_repository, 'prompt', t.prompt_excerpt,
        'answer', t.answer_excerpt, 'revision', t.updated_at, 'approvedAttachments', t.approved_attachments
      )) FROM (
        SELECT id, turn_mode, turn_repository, updated_at, (${approvedAttachments}) AS approved_attachments,
          substr(prompt, 1, ?6) AS prompt_excerpt, substr(answer, 1, ?6) AS answer_excerpt
        FROM atlas_turns
        WHERE owner = ?1 AND conversation_id = c.id AND status = 'completed'
        ORDER BY created_at DESC, id DESC LIMIT ?4
      ) t) AS turns
    FROM recent c
  `).bind(owner, conversationId, MAX_CONVERSATIONS, TURNS_PER_CONVERSATION, repository?.toLowerCase() || '',
    MAX_TURN_TEXT, HISTORY_CHECK_LIMIT, HISTORY_CHECK_LIMIT + 1).all();
  return results;
}

export async function loadConversationContext(env, {
  owner, conversationId, prompt, request, mode, repository, allowConversationContext,
  scheduled, background, webSearch, signal,
}) {
  if (allowConversationContext === false || !request || mode === undefined || scheduled || background || webSearch === true) return [];
  const lookup = lookupRequest(prompt);
  if (!lookup) return [];
  signal?.throwIfAborted();
  const recent = await recentConversations(env, owner, conversationId, repository);
  signal?.throwIfAborted();
  const best = new Map();
  for (const conversation of recent) {
    for (const turn of JSON.parse(conversation.turns)) {
      const domain = selectDomain(turn, conversation);
      if (!domain || !matchingRepository(turn, conversation, repository) || turn.approvedAttachments !== 1) continue;
      const relevance = rank(turn, conversation, lookup);
      if (!relevance) continue;
      const score = relevance + (lookup.domains.includes(domain) ? 2 : 0);
      const leader = best.get(domain);
      if (leader && score <= leader.score) {
        if (score === leader.score && conversation.id !== leader.conversation.id) leader.ambiguous = true;
        continue;
      }
      best.set(domain, { domain, conversation, turn, score });
    }
  }
  // Excerpts are evidence and may be stale. Never let retrieved text choose
  // a repository, expand permissions or drive any app or coding write.
  return [...best.values()].filter(candidate => !candidate.ambiguous)
    .sort((a, b) => b.score - a.score)
    .map(({ domain, conversation, turn }) => ({
      kind: 'conversation_context', domain, title: conversation.title, conversationId: conversation.id,
      messageId: turn.id, url: sourceLink(request, conversation.id), revision: turn.revision, automatic: true,
      text: JSON.stringify({
        source: 'Earlier conversation excerpt',
        recordedAt: new Date(turn.revision).toISOString(),
        request: turn.prompt,
        ...(canUseAnswer(turn, conversation, repository) && turn.answer?.trim() ? { answer: turn.answer } : {}),
      }),
    }));
}
