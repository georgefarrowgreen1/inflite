// Analysis consumes only the authorized source snapshots supplied by the caller.
// It has no account lookup, model, tool, mutation or network capability.
const MAX_SOURCES = 8;
const MAX_ENTRIES = 40;
const MAX_TEXT = 16000;
const MAX_SENTENCE = 500;
const MAX_FINDINGS = 50;
const limitations = 'Checks explicit English wording in the selected text. Dates stay as written. Indirect asks and paraphrases may be missed. Reworded promises can appear as new. Review the excerpts before acting.';

const name = String.raw`\p{Lu}[\p{L}'’.-]*(?:[ ]\p{Lu}[\p{L}'’.-]*){0,2}`;
const verbs = /^(?:send|share|write|prepare|follow|review|check|draft|deliver|finish|submit|book|schedule|arrange|call|email|contact|create|update|confirm|bring|buy|pay|upload|publish|post|provide|circulate|return|complete|investigate|approve|sign|organise|organize|coordinate|make|get back|take|collect|order|fix|test|present|design|build|run|release|pick up|chase|handle|lead|own|let you know|forward|set up|look into|reach out|respond|reply)\b/i;
const namedAction = new RegExp(`^(${name}) (?:will |to |has agreed to |committed to )(.+)$`, 'u');
const assigned = new RegExp(`^(${name})\\s*[:–—]\\s*(.+)$`, 'u');
const labels = /^(?:launch|project|deadline|note|example|reminder|follow-up|todo|fyi|update|monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/i;
const invalidName = /^(?:atlas|i|we|he|she|they|it|you|someone|somebody|anyone|some|our|the|my|this|that|what|when|who|will|can|please|team|decision|action)(?:\s|$)/i;
const decision = /^(?:decision\s*[:–—]\s*\S|(?:we|i|the team) (?:have )?(?:decided (?:to|on|that)|agreed (?:to|on|that))\s+\S)/i;
const todo = /^(?:\[ \]\s*|(?:action(?: item)?|to-?do|task)\s*[:–—]\s*)/i;
const day = '(?:mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs(?:day)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)';
const month = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const time = '(?:noon|midnight|(?:[01]?\\d|2[0-3])(?::[0-5]\\d(?:\\s?[ap]\\.?m\\.?)?|\\s?[ap]\\.?m\\.?))';
const date = `(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/.]\\d{1,2}(?:[/.]\\d{2,4})?|\\d{1,2}(?:st|nd|rd|th)?\\s+${month}(?:\\s+\\d{4})?|${month}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|(?:this |next )?${day}|today|tomorrow|tonight|(?:this|next) (?:week|month)|(?:the )?end of (?:the )?(?:day|week|month)|EOD|EOW)`;
const dateMention = new RegExp(`\\b(?:by |due(?: on)? |before |on |at )?(${date}(?: (?:at|by) ${time})?|${time})\\b`, 'i');
// A weekday in a title ("the Friday report") is not a deadline.
const duePattern = new RegExp(`\\b(?:by|due(?: on)?|before|on|at) +(${date}(?: (?:at|by) ${time})?|${time})\\b|\\b(${date}(?: (?:at|by) ${time})?)\\s*[.!;]?$`, 'i');
function dueText(action) {
  const match = duePattern.exec(action);
  if (!match) return null;
  // A reference to material from Friday or a pair of alternative deadlines
  // needs a human decision. Never turn it into a calendar date.
  const before = action.slice(0, match.index);
  const after = action.slice(match.index + match[0].length);
  if (/\b(?:from|since|for|about|after|until|during|of|dated|originally|or|and)\s*$/i.test(before) || dateMention.test(after)) return null;
  const numeric = /^(\d{1,2})[/.](\d{1,2})(?:[/.]\d{2,4})?$/.exec(match[1] || match[2]);
  if (numeric && +numeric[1] !== +numeric[2] && +numeric[1] <= 12 && +numeric[2] <= 12) return null;
  if (/^before /i.test(match[0])) return match[0];
  return match[1] || match[2];
}
const askLead = /^(?:(?:please|kindly)\s+|(?:can|could|would|will) you\s+|(?:i (?:need|would like)|we (?:need|would like)) you to\s+)/i;
const questionLead = /^(?:who|what|where|which|when|why|how|is|are|can|could|will|would|do|does|did|has|have|should)\b/i;
const deferred = /\b(?:not sure|don['’]t know|do not know|unsure|uncertain|unconfirmed|not confirmed|tbd|undecided|under discussion|maybe|perhaps|might|to be confirmed|tbc|unknown|unclear|not final|pending|still checking|checking (?:on|with)|haven['’]t|not yet)\b/i;
const common = new Set(('a an the is am are was were be been being i me my mine we us our you your yours he she it its their they them this that these those and or so but at by to of in for on from with about as please kindly could can do does did how when what where who which why any would should will has have had s ll m d t re ve let know need want going send sent sending share shared confirm confirmed provide provided tell update will tomorrow today friday monday tuesday wednesday thursday saturday sunday much date day time price cost costs thanks thank yes no').split(' '));

function safeUrl(value) {
  if (typeof value !== 'string' || value.length > 2048 || /[\u0000-\u0020\\]/.test(value)) return '';
  if (/^\/(?!\/)/.test(value)) return value;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

function sentences(text, mail, marks, clipped = false) {
  if (typeof text !== 'string') return [];
  if (clipped || text.length > MAX_TEXT) {
    marks.partial = true;
    // Drop the unfinished tail rather than turning half a clause into evidence.
    const slice = text.slice(0, MAX_TEXT);
    let end = 0;
    for (const match of slice.matchAll(/[.!?;](?=\s)|\n/g)) end = match.index + 1;
    text = slice.slice(0, end);
  }
  const found = [];
  let fenced = false;
  const lines = text.split(/\r?\n/);
  for (const [index, raw] of lines.entries()) {
    const line = raw.trim();
    if (/^(?:```|~~~)/.test(line)) { fenced = !fenced; continue; }
    if (fenced || /^>/.test(line)) continue;
    if (mail && /^From:/i.test(line) && /^(?:Sent|Date):/i.test(lines[index + 1]?.trim() || '')) break;
    if (mail && /^(?:On .+ wrote:|(?:Begin forwarded message:|[- ]*Forwarded message[: -]*)|[- ]*Original Message[- ]*|--\s*)$/i.test(line)) break;
    // Preserve punctuation, decimals, addresses and original casing in excerpts.
    for (const part of line.split(/(?<=[.!?;])\s+|\s+and\s+(?=(?:can|could|would|will) you\b|(?:when|where|what|who|how) (?:will|does|is|are)\b)/i)) {
      const s = part.replace(/^\s*(?:[-*•]\s+|\d+[.)]\s+)?/, '').trim();
      if (s.length > MAX_SENTENCE) marks.partial = true;
      else if (s) found.push(s);
    }
  }
  return found;
}

function promise(text, speaker, role) {
  if (text.endsWith('?') || /\b(?:if|unless|provided that)\b/i.test(text)) return null;
  const action = text.replace(todo, '');
  const personal = /^(I|we)(?:['’]ll| will| shall| (?:have )?(?:agree|agreed|promise|promised|commit|committed) to| (?:am|are) going to)\s+(.+)$/i.exec(action);
  if (personal && verbs.test(personal[2])) {
    const owner = personal[1].toLowerCase() === 'i' ? speaker || (role === 'self' ? 'You' : null) : null;
    return { text, owner, due: dueText(action) };
  }
  const named = namedAction.exec(action) || (text !== action && assigned.exec(action));
  if (named && !labels.test(named[1]) && !invalidName.test(named[1]) && verbs.test(named[2])) return { text, owner: named[1], due: dueText(action) };
  if (action !== text && verbs.test(action)) return { text, owner: null, due: dueText(action) };
  return null;
}

function isAsk(text) {
  const lead = text.replace(/^(?:(?:hi|hello|hey) [^,]{1,50}|also|finally|one more thing),\s*/i, '');
  return (text.endsWith('?') && questionLead.test(lead)) || askLead.test(lead) || /^(?:what|when|where|who|how) (?:will|does|is|are)\b/i.test(lead);
}

function inspect(sources) {
  const marks = { partial: false }, commitments = [], decisions = [], asks = [], replyAsks = [], prior = new Set();
  const append = (list, item) => {
    if (list.length < MAX_FINDINGS) list.push(item);
    else marks.partial = true;
  };
  if (!Array.isArray(sources)) sources = [];
  if (sources.length > MAX_SOURCES) marks.partial = true;
  for (const source of sources.slice(0, MAX_SOURCES)) {
    if (!source || typeof source.id !== 'string' || !source.id) continue;
    const app = source.app || source.kind;
    const entries = Array.isArray(source.entries) ? source.entries : [source];
    if (source.truncated || source.partial || entries.length > MAX_ENTRIES) marks.partial = true;
    for (const entry of entries.slice(0, MAX_ENTRIES)) {
      if (!entry || entry.role === 'assistant' || entry.role === 'system' || entry.role === 'tool') continue;
      const role = entry.isSelf || ['self', 'user'].includes(entry.role) ? 'self' : entry.role;
      const author = entry.speaker || entry.author;
      const speaker = typeof author === 'string' ? author.trim().slice(0, 160) : '';
      if (entry.truncated) marks.partial = true;
      const seen = new Set();
      const url = safeUrl(entry.url) || safeUrl(source.url);
      for (const text of sentences(entry.text, app === 'mail', marks, entry.textTruncated)) {
        if (seen.has(text)) continue;
        seen.add(text);
        const evidence = {
          sourceId: source.id, app, title: source.title, url, excerpt: text,
          ...(entry.messageId ? { messageId: entry.messageId } : {}),
        };
        const item = promise(text, speaker, role);
        if (item) {
          append(commitments, { ...item, evidence });
          const firstPerson = /^(?:I|we)\b/i.test(text);
          if ((firstPerson && role === 'self') || (!firstPerson && namedAction.test(text))) prior.add(comparable(text));
        }
        if (decision.test(text) && !text.endsWith('?') && !deferred.test(text) && !/\b(?:if|unless)\b/i.test(text)) append(decisions, { text, evidence });
        if (isAsk(text)) {
          const ask = { text, evidence };
          append(asks, ask);
          if (role !== 'self') append(replyAsks, ask);
        }
      }
    }
  }
  return { commitments, decisions, asks, replyAsks, prior, marks };
}

export function analyzeCommitments(sources) {
  const { commitments, decisions, asks, marks } = inspect(sources);
  return { commitments, decisions, asks, partial: marks.partial, limitations };
}

function comparable(text) {
  return text.toLowerCase().replace(/['’]ll\b/g, ' will').replace(/[’']/g, '').replace(/[.!?;]+$/g, '').replace(/\s+/g, ' ').trim();
}

function topics(text) {
  return new Set((text.toLowerCase().match(/[\p{L}\d]+/gu) || []).filter(w => w.length > 1 && !common.has(w)));
}

const directDate = new RegExp(`^(.+?) (?:is|are|starts?|begins?|ends?|is due|is scheduled|is planned)(?: (?:on|at|for|by))? +(?:${date}(?: (?:at|by) ${time})?|${time})[.!;]?$`, 'i');
const directCost = /^(.+?) (?:is|are|costs?|totals?|comes to) (?:[$£€]\s*[\d,.]+|[\d,.]+\s*(?:USD|GBP|EUR|pounds|dollars|euros))[.!;]?$/i;
const placeName = /^(?:\p{Lu}|(?:room|suite|hall|office|floor|gate|building) (?:[A-Z0-9]|\d))/u;
const directPlace = /^(.+?) (?:is|are|will be|takes place) (?:in|at) (.+?)[.!;]?$/i;
const completedVerbs = {
  send: 'sent|attached|forwarded', share: 'shared|sent|attached', attach: 'attached', submit: 'submitted',
  schedule: 'scheduled', book: 'booked', confirm: 'confirmed', review: 'reviewed', approve: 'approved',
  upload: 'uploaded', deliver: 'delivered', finish: 'finished', complete: 'completed', check: 'checked',
};
const requestAction = new RegExp(`^(?:(?:please|kindly)|(?:can|could|would|will) you(?: please)?) +(${Object.keys(completedVerbs).join('|')}) (.+?)\\??$`, 'i');

function sameTopic(left, right) {
  return left.size > 0 && left.size === right.size && [...left].every(word => right.has(word));
}

function coverage(ask, candidates) {
  const question = ask.text, keywords = topics(question);
  const dateQuestion = /\b(?:when|what (?:day|time|date)|deadline|arrival date|launch date)\b/i.test(question);
  const moneyQuestion = /\b(?:price|cost|budget|how much)\b/i.test(question);
  const placeQuestion = /^where\b/i.test(question);
  const yesNo = /^(?:is|are|can|could|will|would|do|does|did|has|have|should)\b/i.test(question);
  const request = requestAction.exec(question);
  const fulfilled = request && new RegExp(`^(?:I|we) (?:have |already )?(?:${completedVerbs[request[1].toLowerCase()]}) (.+?)[.!;]?$`, 'i');
  const requested = request && topics(request[2]);
  const actorQuestion = /^who (will .+?)\?$/i.exec(question);
  let best = null, bestScore = 0, shortAnswer = null;
  for (const { text, tokens } of candidates) {
    if (text === question || isAsk(text)) continue;
    const matches = [...keywords].filter(k => tokens.has(k)).length;
    if (!matches) {
      const plausible = dateQuestion && dateMention.test(text) || moneyQuestion && /[$£€]\s*\d|\d\s*(?:USD|GBP|EUR)\b/i.test(text) || yesNo && /^(?:yes|no)\b/i.test(text);
      if (!shortAnswer && text.length < 90 && plausible) shortAnswer = text;
      continue;
    }
    // A matching topic or a promised future answer alone never settles an ask.
    const fact = dateQuestion && directDate.exec(text) || moneyQuestion && directCost.exec(text) || placeQuestion && directPlace.exec(text);
    const done = fulfilled && fulfilled.exec(text);
    const actor = actorQuestion && /^(?:I|we|[\p{Lu}][\p{L}'’-]*(?: [\p{Lu}][\p{L}'’-]*){0,2}) (will .+?)[.!;]?$/u.exec(text);
    if (!deferred.test(text) && (
      fact && sameTopic(keywords, topics(fact[1])) && (!placeQuestion || placeName.test(fact[2]) && !dateMention.test(fact[2])) ||
      done && !dateMention.test(request[2]) && sameTopic(requested, topics(done[1])) ||
      actor && comparable(actor[1]) === comparable(actorQuestion[1])
    )) return { ...ask, status: 'addressed', draftExcerpt: text };
    const score = matches / keywords.size;
    if (score > bestScore) { best = text; bestScore = score; }
  }
  const excerpt = best || shortAnswer;
  return { ...ask, status: excerpt ? 'uncertain' : 'unanswered', draftExcerpt: excerpt };
}

export function reviewReply(sources, draftText) {
  const { replyAsks, prior, marks } = inspect(sources);
  const draft = sentences(draftText, true, marks);
  const newPromises = [];
  for (const text of draft) {
    const item = promise(text, 'You', 'self');
    if (!item || !(/^(?:I|we)\b/i.test(text) || namedAction.test(text))) continue;
    const key = comparable(text);
    if (prior.has(key)) continue;
    if (newPromises.length >= MAX_FINDINGS) { marks.partial = true; break; }
    prior.add(key);
    newPromises.push({ ...item, draftExcerpt: text });
  }
  const candidates = draft.map(text => ({ text, tokens: topics(text) }));
  return { coverage: replyAsks.map(ask => coverage(ask, candidates)), newPromises, partial: marks.partial, limitations };
}
