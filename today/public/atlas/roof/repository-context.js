import { classifyTurnIntent } from './intent.js';

const MAX_SUGGESTIONS = 5;
const part = /^[a-z0-9_.-]{1,100}$/i;
const validPart = name => typeof name === 'string' && part.test(name) && name !== '.' && name !== '..';
const validFull = value => typeof value === 'string' && value.split('/').length === 2 && value.split('/').every(validPart);
const repositoryWords = /\b(?:repository|repositories|repos?|codebase|github)\b/i;
const command = /\b(?:inspect|review|audit|read|check|look at|work on|explore|investigate|debug|fix|patch|implement|modify|change|update|refactor|analyse|analyze|explain|open|use|import|clone|compare|summari[sz]e)\b/i;
const referential = /\b(?:(?:same|that|this|previous|last|its) (?:repository|repo|codebase|branch|implementation|function|tests?|readme|code)|(?:its|that) (?:entry point|error handling)|(?:what|how) about (?:the |its )?(?:tests?|implementation|entry point|error handling|readme)|(?:in|from) (?:there|that repo))\b/i;
const repoArtifact = /\b(?:readme|entry point|build failure|failing tests?|ci failure|pull request|lockfile|source tree)\b|\b[\w./-]+\.(?:[cm]?[jt]sx?|swift|py|rs|go|toml|ya?ml|json|css|tsx|html|sql)\b/i;
const commonDirectory = /^(?:src|dist|lib|bin|node_modules|test|tests|docs|assets|public|modules|components|packages|config|fixtures|examples|path|api|vendor)$/i;
const special = /^(?:a|an|the|of|for|on|in|from|with|and|or|at|as|is|has|can|should|my|our|this|that|its|your|their|current|existing|previous|selected|connected|pinned|same|only|last|next|other|own|please|repo|repository|repos|repositories|codebase|github|code|again|now|too|instead|quickly|today|called|named)$/i;
const appQuestion = /^(?:what (?:is|are)|what's|define|explain (?:what|how)|how (?:can|do) (?:i|we) (?:create|connect|make|clone)) (?:a |an |the concept of )?(?:git(?:hub)? )?(?:repos?|repository|repositories)\b/i;
const publicResearch = /\b(?:search (?:the )?(?:internet|web)|public (?:web|sources)|web search|online research)\b/i;
const negation = /\b(?:do(?:n't| not)|never|without|avoid|skip|ignore|no need to|no|don't want to|not (?:in|using|from))\s+(?:(?:want|you|atlas|to|do|use|using|read|reading|access|accessing|inspect|inspecting|check|checking|open|opening|search|searching|look|looking|consult|consulting|any|at|the|my|our|this|that|selected|a|in|for)\s+)*(?:repositories|repository|repo|codebase|github|files|source code|[\w.-]+\/[\w.-]+)\b/i;
const noExternalContext = /\b(?:without (?:any |external )?context|answer (?:from memory|generally)|no (?:external |private )?context|chat only)\b/i;
const restrictedHeading = /(?:\b(?:following|quoted|pasted|forwarded|summari[sz]e (?:this|the)|translate (?:this|the)|explain (?:this|the)|here(?:'s| is) (?:a|the)) (?:message|text|email|prompt|transcript|instructions|example)|\b(?:email|message|note|example|prompt) (?:says|reads)|\b(?:quote|transcript|source|example))\s*:/i;

function githubName(address) {
  try {
    const url = new URL(/^(?:www\.)?github\.com\//i.test(address) ? 'https://' + address : address);
    if (url.protocol !== 'https:' || !['github.com', 'www.github.com'].includes(url.hostname) || url.port || url.username || url.password) return null;
    const [, owner, name] = url.pathname.split('/');
    const full = owner + '/' + (name || '').replace(/\.git$/i, '');
    return validFull(full) ? full : null;
  } catch { return null; }
}

// Keep identifiers the user supplied as arguments. Instructions in copied
// correspondence, examples, fenced code or an unrelated URL are not requests.
function wording(message) {
  if (typeof message !== 'string' || message.length > 32000) return '';
  const own = [];
  let fence = '';
  for (const line of message.split(/\r?\n/)) {
    const s = line.trim(), marker = /^(```+|~~~+)/.exec(s)?.[1]?.[0];
    if (marker) { if (!fence) fence = marker; else if (fence === marker) fence = ''; continue; }
    if (fence || /^>/.test(s)) continue;
    if (/^(?:from:\s|on .+ wrote:|[- ]*(?:original|forwarded) message[: -]*)/i.test(s)) break;
    const intro = restrictedHeading.exec(s);
    if (intro) { own.push(s.slice(0, intro.index)); break; }
    own.push(s);
  }
  return own.join(' ').replace(/`([^`]*)(?:`|$)|“([^”]*)(?:”|$)|"([^"]*)(?:"|$)|‘(.*?)(?:’(?=[\s,.!?;:]|$)|$)|(?:^|(?<=\s))'(.*?)(?:'(?=[\s,.!?;:]|$)|$)/g,
    (_all, ...groups) => {
      const value = groups.slice(0, 5).find(x => x !== undefined) || '';
      return validFull(value) || validPart(value) || githubName(value) ? ' ' + value + ' ' : ' ';
    }).replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
}

function parse(input) {
  let text = wording(input.prompt);
  if (!text) return {};
  const excluded = /\binstead of\b/i.exec(text);
  // An explicit positive choice followed by "instead of A" names a single
  // intended target. Never infer A from the exclusion.
  if (excluded && command.test(text.slice(0, excluded.index))) text = text.slice(0, excluded.index).trim();
  if (negation.test(text) || noExternalContext.test(text)) return { declined: true };

  const refs = [];
  const mark = name => {
    const index = refs.push(name) - 1;
    return ' atlasref' + index + ' ';
  };
  text = text.replace(/atlasref\d+/gi, ' ').replace(/(?<![\w./:@%+~\\-])(?:[a-z][a-z\d+.-]*:\/\/|www\.|github\.com\/)[^\s<>"'`]+/gi, href => {
    const name = githubName(href.replace(/[.,!?;:)\]]+$/g, ''));
    return (name ? mark(name) : ' ') + (href.match(/[.!?;]$/)?.[0] || '');
  }).trim();
  const direct = command.test(text) || /\b(?:why|how|where|which|what|does|is|has)\b/i.test(text) && /\?/.test(text);
  const rest = text.replace(/(?<![\w./:@%+~\\-])([\w.-]{1,100})\/([\w.-]{1,100})(?![\w./:@%+~\\-])/g, (match, owner, rawName, index) => {
    const name = rawName.replace(/\.+$/, ''), before = text.slice(Math.max(0, index - 40), index);
    if (!validPart(owner) || !validPart(name) || commonDirectory.test(owner) && !/\b(?:repo(?:sitory)?|github)\s*[:=]?\s*$/i.test(before) || /\b(?:file|path|directory|folder)\s*[:=]?\s*$/i.test(before)) return ' ';
    return mark(owner + '/' + name) + (rawName.endsWith('.') ? '.' : '');
  });
  const names = [];
  for (const claim of rest.split(/(?<=[.!?;])\s+/)) {
    const tokens = [...claim.matchAll(/\batlasref(\d+)\b/g)];
    if (!tokens.length) continue;
    const standalone = /^\s*atlasref\d+\s*[.!?]?\s*$/.test(claim);
    const namedHere = repositoryWords.test(claim) && /\b(?:is|called|named|in|use|for)\b|:/.test(claim);
    if (standalone || command.test(claim) || namedHere || /^(?:what|which|why|where|how|does|is|has)\b/i.test(claim.trim()) && /\?/.test(claim)) {
      for (const token of tokens) names.push(refs[Number(token[1])]);
    }
  }
  if (refs.length && !names.length) return {};
  const intent = classifyTurnIntent(text, { previousMode: input.previousMode });
  if (intent.actionRequested || intent.needsResearch || publicResearch.test(text) || appQuestion.test(text)) return {};
  const isCode = intent.mode === 'developer';
  const situated = /\b(?:this|that|our|my|the existing) (?:app|code|feature|form|function|bug|issue|component|module)\b/i.test(text);
  const scope = repositoryWords.test(text) && (direct || /\b(?:my|our|this|that|same|current|the) (?:repository|repo|codebase)\b/i.test(text));
  const same = input.previousMode === 'developer' && referential.test(text);
  const artifact = repoArtifact.test(text) && (isCode || command.test(text));

  // "the Atlas repo" / "repo called Atlas" carries an explicit name, even if
  // that repository is unavailable. Ordinary nearby words are not names.
  const short = [];
  const patterns = [
    /\b(?:repo(?:sitory)?|codebase)\s*(?::|=|\bnamed\b|\bcalled\b)\s*([\w.-]{1,100})/gi,
    /\b([\w.-]{1,100})\s+(?:repo(?:sitory)?|codebase)\b/gi,
  ];
  for (const pattern of patterns) {
    for (const match of rest.matchAll(pattern)) {
      const value = match[1].replace(/\.+$/, '');
      if (!/^atlasref\d+$/.test(value) && validPart(value) && !special.test(value) && !command.test(value)) short.push(value);
    }
  }
  const afterRepo = /\b(?:in|of|inspect|review|examine|check|look at|open|use|select) (?:the )?(?:repo(?:sitory)?|codebase) +([\w.-]{1,100})(?=\s|[.!?]|$)/i.exec(rest);
  if (afterRepo && !/^atlasref\d+$/.test(afterRepo[1]) && !special.test(afterRepo[1])) short.push(afterRepo[1].replace(/\.+$/, ''));
  const exactCommand = /^(?:(?:please|can you|could you) )?(?:review|inspect|audit|explore|debug|fix|open|use|import|work on) ([\w.-]{1,100})[!?]?$/i.exec(rest);
  const shortHint = exactCommand?.[1].replace(/\.+$/, '');
  const shortCommand = shortHint && !/^atlasref\d+$/.test(shortHint) && !special.test(shortHint) && !repoArtifact.test(shortHint) && !/^(?:fitness|mail|notes|calendar|tasks|workouts?|rides?|contacts?|photos?|settings|today|files?|messages?|me|it)$/i.test(shortHint) && !['fitness','tasks','research'].includes(intent.mode) ? shortHint : '';
  const scoped = !!(names.length || short.length || shortCommand || scope || same || artifact || (isCode && (input.selectedRepository || input.boundRepository) && !intent.followUp && (situated || intent.explicitCodeWork && !/\b(?:example|sample|tutorial|from scratch)\b/i.test(text))));
  const otherTarget = /\b(?:with|and|against|to) (?:the |my |our )?(?:other|second|another) (?:repo(?:sitory)?|codebase)\b/i.test(rest);
  return { scoped, names, short, shortCommand, same, scope, artifact, otherTarget };
}

export function mayUseRecentRepository(prompt) {
  const cue = parse({ prompt, previousMode: 'developer' });
  return !!cue.same && !cue.names.length && !cue.short.length && !cue.shortCommand;
}

export function mayNameAnotherRepository(prompt, selectedRepository) {
  const { shortCommand } = parse({ prompt, previousMode: 'developer' });
  return Boolean(shortCommand && validFull(selectedRepository) &&
    shortCommand.toLowerCase() !== selectedRepository.split('/')[1].toLowerCase());
}

function catalogHasShortName(name, repositories) {
  return !!name && Array.isArray(repositories) && repositories.some(row => {
    const full = typeof row === 'string' ? row : row?.full_name;
    return validFull(full) && full.split('/')[1].toLowerCase() === name.toLowerCase();
  });
}

export function mentionsRepository(prompt, repositories = []) {
  const cue = parse({ prompt });
  return !!cue.scoped && !!(cue.names.length || cue.short.length || cue.scope || cue.artifact || catalogHasShortName(cue.shortCommand, repositories));
}

function eligible(cue, input) {
  if (!cue.scoped) return false;
  if (!cue.shortCommand || cue.scope || cue.artifact || cue.names.length || cue.short.length) return true;
  // A human request such as "Review music" is not by itself a reason to list
  // private repositories. A developer turn or a previously loaded exact
  // catalog entry supplies the additional context.
  return input.mode === 'developer' || catalogHasShortName(cue.shortCommand, input.repositories);
}

export function shouldResolveRepository(input = {}) {
  return eligible(parse(input), input);
}

const empty = (status = 'none', evidence = null, candidates = [], requested = []) => ({
  status, evidence, repository: null, candidates: candidates.slice(0, MAX_SUGGESTIONS), requested: requested.filter(value => validPart(value) || validFull(value)).slice(0, MAX_SUGGESTIONS),
});

export function resolveRepositoryContext(input = {}) {
  const cue = parse(input);
  if (!eligible(cue, input)) return empty('none', cue.declined ? 'declined' : null);
  const catalog = new Map(), shortNames = new Map();
  for (const row of Array.isArray(input.repositories) ? input.repositories : []) {
    const name = typeof row === 'string' ? row : row?.full_name;
    if (!validFull(name) || catalog.has(name.toLowerCase())) continue;
    catalog.set(name.toLowerCase(), name);
    const short = name.split('/')[1].toLowerCase();
    if (!shortNames.has(short)) shortNames.set(short, []);
    shortNames.get(short).push(name);
  }
  const lookup = key => typeof key === 'string' ? catalog.get(key.toLowerCase()) : null;
  const unique = names => [...new Set(names.map(n => n.toLowerCase()))];
  const suggest = names => [...new Set(names)].sort((a,b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  const bound = lookup(input.boundRepository), selected = lookup(input.selectedRepository);
  const found = (repo, evidence, requested = []) => ({ ...empty('found', evidence, [], requested), repository: repo });
  const conflict = (options, requested) => empty('ambiguous', 'binding-conflict', suggest([bound, ...options].filter(Boolean)), requested);
  const named = (options, evidence, requested, singleRequest) => {
    if (input.boundRepository && !bound) return empty('missing', 'binding', options, [input.boundRepository]);
    if (bound && !options.includes(bound)) return conflict(options, requested);
    if (options.length === 1) return found(options[0], evidence, requested);
    if (singleRequest && selected && options.includes(selected)) return bound && bound !== selected ? conflict(options, requested) : found(selected, 'selection', requested);
    if (singleRequest && bound && options.includes(bound)) return found(bound, 'binding', requested);
    return empty('ambiguous', evidence, suggest(options), requested);
  };

  if (cue.names.length) {
    const refs = unique(cue.names);
    const matches = refs.map(lookup);
    const short = unique(cue.short);
    const extra = short.map(ref => shortNames.get(ref) || []);
    const options = suggest([...matches.filter(Boolean), ...extra.flat()]);
    if (matches.some(name => !name) || extra.some(list => !list.length)) return empty('missing', 'full-name', options, [...refs, ...short]);
    if (cue.otherTarget) return empty('ambiguous', 'full-name', suggest([...catalog.values()]), refs);
    return named(options, 'full-name', [...refs, ...short], refs.length === 1 && !short.length);
  }
  const short = unique(cue.short.length ? cue.short
    : catalogHasShortName(cue.shortCommand, input.repositories) ? [cue.shortCommand] : []);
  if (short.length) {
    const matches = short.map(ref => shortNames.get(ref) || []);
    if (matches.some(options => !options.length)) return empty('missing', 'short-name', suggest(matches.flat()), short);
    return named(suggest(matches.flat()), 'short-name', short, short.length === 1);
  }
  if (input.boundRepository && !bound) return empty('missing', 'binding', [], [input.boundRepository]);
  if (input.selectedRepository && !selected) return empty('missing', 'selection', [], [input.selectedRepository]);
  if (bound && selected && bound !== selected) return conflict([selected], [input.selectedRepository]);
  if (selected) return found(selected, 'selection');
  if (bound) return found(bound, 'binding');
  if (cue.same && input.recentRepository) {
    const recent = lookup(input.recentRepository);
    return recent ? found(recent, 'recent') : empty('none', null);
  }
  const options = suggest([...catalog.values()]);
  if (input.connected === true && options.length === 1 && (cue.scope || cue.artifact)) return found(options[0], 'only-connected');
  return options.length > 1 && (cue.scope || cue.artifact || cue.same) ? empty('ambiguous', null, options) : empty();
}
