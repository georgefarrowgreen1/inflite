// Current-turn hints for conversation routing. No hint grants access to a
// connector, the web, a repository or a write operation.
const modes = new Set(['research', 'personal', 'fitness', 'tasks', 'developer']);
const blank = { mode: 'personal', followUp: false, explicitCodeWork: false, needsFitnessData: false, needsResearch: false, actionRequested: false };

const repository = /\b(?:repositor(?:y|ies)|repos?|codebase|git(?:hub)?|pull requests?|code review|source code|worktree|(?:git|feature|main|default|release) branch(?:es)?|merge conflict)\b/;
const software = /\b(?:debug(?:ger|ging)?|bugs?|stack trace|compiler|compile|codebase|cod(?:e|ing)|software|programming|javascript|typescript|python|swiftui|sql|css|html|apis?|unit tests?|regression tests?|dependencies|(?:a|the|this|that|my) function|script|endpoint|component|frontend|backend|readme|database schema|web ?app|ios app|website|(?:cloudflare|service|background) worker|refactor|filetoken|(?:write|unit|integration|regression) tests?)\b/;
const file = /(?:^|\s|\/)[\w./-]+\.(?:[cm]?[jt]sx?|py|rs|swift|go|css|html|sql|rb|ya?ml|json|java|cpp|cs|kt|sh)\b/i;
const fitness = /\b(?:time[ -]?trials?|tt pacing|race centre|race prediction|cda|aero efficiency|critical power|power curve|cycl(?:e|ist|ing)|riding|rides?|workouts?|training|exercise|fitness|bike|biking|gym|cadence|heart rate|ftp|power meter|power zones?|watts?|rest day|recovery ride|marathon|pace|intervals?|vo2 max|long run|running|swim(?:ming)?)\b/;
const task = /\b(?:tasks?|to[ -]?dos?|reminders?|checklists?|calendar|appointments?|deadlines?|prioriti[sz]e|task planning|action items?|project plan|meeting|schedule my day|plan (?:my|our|the) (?:day|week)|break .{1,70} into (?:steps|tasks))\b/;
const personalData = /\b(?:my|our|selected|attached|private)\s+(?:(?:latest|last|recent|weekly|monthly|past|saved|planned|scheduled|current|average|resting|cycling|training|fitness|workout|ride|activity|personal|project|one|two|three|four|five|\d{1,2})\s+){0,4}(?:time[ -]?trials?|tt pacing|race prediction|cda|critical power|power curve|rides?|workouts?|training|fitness|activities|activity|pace|cadence|power|ftp|heart rate|heart-rate|plan|metrics|summary|data|stats|statistics|history|mileage|distance|progress|performance|runs?|sleep|recovery)\b/;
const privateReference = /\b(?:my|our|selected|attached|private|this) (?:[\w-]+ ){0,3}(?:inbox|e?mails?|mailbox|messages?|conversations?|calendar|contacts?|notes?|files?|repositories|repository|repo|codebase|health|account|token|api key|password|address|company|employer|client|documents?|attachments?|projects?|tasks?|workspace|briefs?|spreadsheets?|drafts?|tickets?|reports?|records?)\b|\b(?:using|from|in|based on) (?:inflite |the )?(?:mailbox|inbox|calendar|notes|health records|fitness summary)\b|\b(?:my|our) (?:name|address|email|password) is\b|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/;
const publicEvidence = /\b(?:search (?:the )?(?:web|internet|online|public sources)|(?:search|check|find|consult|cite|compare) (?:[\w-]+ ){0,3}(?:sources?|studies|guidelines|evidence|documentation|news|research)|(?:with|using|cite) (?:[\w-]+ ){0,2}(?:sources|citations|references)|(?:latest|up-to-date|current) (?:public |official )?(?:news|research|studies|guidelines|evidence|documentation|release|version|prices?|results)|what (?:does|do) (?:the )?(?:evidence|studies|sources|research) (?:say|show))\b/;
const requestLead = /^(?:(?:please|kindly)[, ]+)?(?:(?:(?:can|could|would|will) you(?: please)?|i (?:want|need) you to|i(?:'d| would) like you to|help me|let's)\s+)?/;
const advice = /^(?:(?:please )?(?:(?:can|could|would) you )?(?:explain|describe|recommend|suggest|teach|tell me|show me how|help me (?:decide|understand))\b|(?:how (?:can|could|should|do|would|might) (?:i|we)|should (?:i|we)|what if|could i|can i|would it|is it possible|what would)\b)/;
const negativeCommand = /\b(?:don'?t|do not|never|without|instead of|avoid|no need to|rather than)\b/;
const quotedSource = /(?:\b(?:following|quoted|pasted|forwarded|here(?:'s| is) (?:the|a)) (?:text|message|email|note|transcript|prompt|request)|\b(?:message|email|note|transcript|example|prompt) (?:says|reads)|\b(?:quote|transcript|source))\s*:/i;

function userWording(message) {
  if (typeof message !== 'string') return { text: '', containsSource: false };
  let containsSource = message.length > 32000, fence = '';
  const own = [];
  for (const line of message.slice(0, 32000).split(/\r?\n/)) {
    const trimmed = line.trim();
    const marker = /^(```+|~~~+)/.exec(trimmed)?.[1];
    if (marker) { if (!fence) fence = marker[0]; else if (fence === marker[0]) fence = ''; containsSource = true; continue; }
    if (fence || /^>/.test(trimmed)) { containsSource = true; continue; }
    if (/^(?:begin forwarded message:|[- ]*original message[- ]*|on .+ wrote:|from:\s)/i.test(trimmed)) { containsSource = true; break; }
    const sourceStart = quotedSource.exec(trimmed);
    if (sourceStart) { own.push(trimmed.slice(0, sourceStart.index)); containsSource = true; break; }
    own.push(line);
  }
  // Preserve a file argument as a type, without interpreting words inside it.
  // Remove normal quoted excerpts before looking at imperatives or data cues.
  const raw = own.join(' ').replace(/\bhttps?:\/\/[^\s<>"']+/gi, url => { containsSource = true; return /^https?:\/\/github\.com\//i.test(url) ? ' repository ' : ' link '; });
  const text = raw.replace(/`([^`]*)(?:`|$)|“[^”]*(?:”|$)|"[^"]*(?:"|$)|‘.*?(?:’(?=[\s.,!?;:]|$)|$)|(?:^|(?<=\s))'.*?(?:'(?=[\s.,!?;:]|$)|$)/g, (all, inline) => {
    containsSource = true;
    return inline && file.test(inline) ? ' filetoken ' : ' ';
  }).normalize('NFKC').replace(/[’‘]/g, "'").toLowerCase().replace(/\s+/g, ' ').trim();
  return { text, containsSource };
}

function followUp(text) {
  const words = text.replace(/[?.!,;]+$/g, '');
  return /^(?:(?:yes|ok(?:ay)?|sure)[, ]+)?(?:continue|go on|keep going|tell me more|show me|go into more detail|elaborate|explain further|do (?:it|that)|what next|what's next|what else|why|why is that|why not|how so|and then|which one|try again|go ahead|same again|what do you mean|yes|no|ok(?:ay)?|thanks)$/.test(words)
    || /^(?:(?:and |but )?(?:what|how) about|and|what if) (?:tomorrow|today|yesterday|next week|the day after(?: that)?|later|then|that|this|it|the (?:first|second|third|last|other) (?:one|option))(?: (?:instead|as well|too))?$/.test(words)
    || /^(?:(?:can|could|would) you |please )?(?:look (?:it|that) up(?: online)?|find sources for (?:it|that)|(?:fix|build|deploy|implement|apply) (?:that|it|this)(?: change)?)$/.test(words)
    || /^(?:(?:can|could|would) you |please )?(?:(?:make|keep) (?:it|that|this) (?:shorter|longer|simpler|clearer|more detailed)|(?:explain|expand on|clarify|rephrase|summari[sz]e|revise|change|try) (?:it|this|that|the last (?:one|answer))|move (?:it|that) to (?:tomorrow|next week|monday|tuesday|wednesday|thursday|friday))$/.test(words);
}

const fitnessReading = /^(?:what(?:'s| is| are| was| were)|how (?:was|were|did|has|have|much|many|far|fast)|when (?:was|did)|(?:please )?(?:(?:can|could|would|will) you )?(?:show(?: me)?|use|check|read|look (?:at|up)|review|analyse|analyze|compare|summari[sz]e|inspect|pull up|based on|using))\b/;
const codeVerb = /^(?:implement|refactor|patch|fix|debug|modify|change|edit|build|add|remove|update|write|migrate|optimi[sz]e|improve|deploy|commit|push|merge|work on|create|port|rewrite|test)\b/;
const appAction = /^(?:cancel|move|reschedule|postpone|skip|add|create|remove|delete|archive|complete|mark|save|send|draft|write|book|schedule|assign|update|set|plan|log)\s+(?:(?:[^\s]+)\s+){0,6}?(rides?|workouts?|training sessions?|tasks?|reminders?|checklists?|calendar|events?|appointments?|meetings?|notes?|briefs?|e?mails?|replies|reply|messages?)\b/;
// Avoid expanding pronouns or private references into web queries. Even when
// this returns true, callers must keep private history out of a public request.
const indirectResearch = /\b(?:it|that|those|these|this|above|attached|selected|pasted|highlighted|mentioned|earlier|our|their|near me|the previous|the same|the project|the other one|what we discussed)\b/;
const privateWording = /\b(?:my|mine|ours|we|i|i'm|i've|i'll|about us|diagnosed|confidential|internal|secret|private)\b/;
const researchFillers = new Set('a an the and for to of on in from me us please about with more can could would you me i want need find search look up research online web internet public official evidence facts studies sources citations references current latest news tell give what how does say do is some reliable legitimate credible include check using information topic'.split(' '));

function researchIntent(text, body, containsSource, privateMetrics) {
  const explicit = /^(?:look up|search for|research(?! (?:is|was|means|methods?\b))|fact[ -]?check)\b/.test(body)
    || publicEvidence.test(text) || /\bwhat(?:'s| is) the latest (?:news )?(?:on|about)\b/.test(text);
  if (!explicit || containsSource || privateMetrics || privateReference.test(text) || privateWording.test(body) || indirectResearch.test(text) || negativeCommand.test(text)) return false;
  if (/^(?:how (?:can|do|should) i|(?:please )?(?:teach|show|tell) me how to|explain how to)\b/.test(text)) return false;
  return (text.match(/[\p{L}\d][\p{L}\d'-]*/gu) || []).some(word => !researchFillers.has(word));
}

export function classifyTurnIntent(message, { previousMode } = {}) {
  const { text, containsSource } = userWording(message);
  if (!text) return { ...blank };
  const body = text.replace(requestLead, '');
  const nonAction = advice.test(text) || /^(?:if|imagine|suppose|hypothetically|do not|don't|never|avoid|without|instead of|rather than)\b/.test(body) || /\bif (?:i|we) (?:were to|asked|ask|let|decided to)\b/.test(text);
  const hasRepo = repository.test(text);
  const codeSubject = value => repository.test(value) || file.test(value) || software.test(value.replace(/\b(?:dress|discount|promo|area|postal|access|security|verification|qr) code\b/g, ''));
  const hasCode = codeSubject(text);
  const hasFitness = fitness.test(text.replace(/\brunning (?:out|late|errands|slowly)\b/g, ''));
  const metricsFollowUp = previousMode === 'fitness' && /^(?:(?:please|can you|could you) )?(?:show(?: me)?|look at|check|compare) my (?:stats|metrics|summary)[.!?]*$/.test(text);
  const ownActivity = /\b(?:did|have|was|am) i (?:[\w-]+ ){0,2}(?:ride|cycle|run|swim|train|work out)\b|\b(?:today's|yesterday's|last week's) (?:ride|workout|training session)\b/.test(text);
  const hasPrivateMetrics = metricsFollowUp || ownActivity || personalData.test(text) && (hasFitness || /\b(?:average power|resting pulse|walking pace|mileage)\b/.test(text));
  const requestedData = fitnessReading.test(text) && !advice.test(text) || /\b(?:using|use|based on|according to|from) my\b/.test(text);
  const needsFitnessData = hasPrivateMetrics && requestedData && !negativeCommand.test(text);
  const appMatch = appAction.exec(body);
  const appTarget = /^remind me (?:to|about|at|on|in)\b/.test(body) ? 'reminder' : appMatch?.[1];
  const earlyCode = appMatch && codeSubject(appMatch[0].slice(0, -appMatch[1].length));
  const explicitCodeWork = !nonAction && hasCode && codeVerb.test(body) && (!appTarget || earlyCode === true);
  const actionRequested = !nonAction && !explicitCodeWork && !!appTarget;
  const needsResearch = !explicitCodeWork && !actionRequested && researchIntent(text, body, containsSource, hasPrivateMetrics);
  const related = modes.has(previousMode) && (followUp(text) || metricsFollowUp);
  let mode;
  if (related) mode = previousMode;
  else if (explicitCodeWork) mode = 'developer';
  else if (actionRequested) mode = fitness.test(appTarget) ? 'fitness' : task.test(appTarget) || /^events?$/.test(appTarget) ? 'tasks' : 'personal';
  else if (needsResearch) mode = 'research';
  else if (hasRepo) mode = 'developer';
  else if (hasPrivateMetrics) mode = 'fitness';
  else if (hasCode) mode = 'developer';
  else if (hasFitness) mode = 'fitness';
  else if (task.test(text) || /^remind me\b/.test(body)) mode = 'tasks';
  else mode = 'personal';
  return { mode, followUp: related, explicitCodeWork, needsFitnessData, needsResearch, actionRequested };
}

const weatherLanguage = /\b(?:weather|forecasts?|temperatures?|rain(?:ing|fall)?|snow(?:ing|fall)?|wind(?:y|s)?|sunny|sunshine|showers?|thunderstorms?|conditions outside)\b/;
const weatherLocationLanguage = /\b(?:(?:my |our |the )?current location|my location|near me|where (?:i am|we are)|here)\b/;
const weatherLocationReply = /^(?:(?:please |use |check |for |at |around )*)(?:(?:my |our |the )?current location|my location|near me|where (?:i am|we are)|here)(?: please)?[.!?]*$/;
const unrelatedLocationLanguage = /\b(?:apis?|code|compile|developer|script|widget|example|simulate|mock|test|prompt|transcript|privacy|private|permissions?|store|save|track|collect|share|business|sales|revenue|financial)\b/;
const excludedLocationLanguage = /\b(?:do not|don't|never|without|instead of|avoid|no need to|rather than)\b|^(?:(?:can|could|would) you )?(?:explain|describe|teach|why |how (?:do|does|can|could|should|would) )/;

function locationWording(value) {
  if (typeof value !== "string" || value.length > 500 || /[`"“”\r\n>]/.test(value)) return "";
  return value.normalize("NFKC").replace(/[’‘]/g, "'").toLowerCase().replace(/\s+/g, " ").trim();
}

export function requestsWeatherLocation(prompt, previousPrompts = []) {
  const text = locationWording(prompt);
  if (!text || !weatherLocationLanguage.test(text) || unrelatedLocationLanguage.test(text) || excludedLocationLanguage.test(text)) return false;
  if (weatherLanguage.test(text)) return true;
  if (!weatherLocationReply.test(text)) return false;
  const previous = Array.isArray(previousPrompts) ? previousPrompts : [previousPrompts];
  return previous.slice(-3).some(value => {
    const text = locationWording(value);
    return weatherLanguage.test(text) && !unrelatedLocationLanguage.test(text) && !excludedLocationLanguage.test(text);
  });
}
