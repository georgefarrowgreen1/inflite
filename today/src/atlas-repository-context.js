import { getConversation, workspaceMode, AtlasStoreError } from './atlas-store.js';
import { listRepositories, safeRepository, verifyRepository } from './atlas-repository.js';
import { answerWorkspace } from './atlas-turn.js';
import { privateSourceRequest } from './atlas-private-source.js';
import { mayNameAnotherRepository, mayUseRecentRepository, resolveRepositoryContext, shouldResolveRepository } from '../public/atlas/roof/repository-context.js';

const fail = (code, message, status) => { throw new AtlasStoreError(code, message, status); };

async function recentThreadContext(env, owner, conversation) {
  // Use only the latest completed answer or coding task in this thread. A
  // newer non-developer turn clears continuity with an older repository.
  const version = await env.ATLAS_DB.prepare('SELECT version FROM atlas_schema WHERE id=1').first('version');
  if (version < 14) return null;
  return env.ATLAS_DB.prepare(`
    SELECT mode,repository FROM (
      SELECT turn_mode AS mode,turn_repository AS repository,created_at,id FROM atlas_turns
        WHERE owner=?1 AND conversation_id=?2 AND status='completed'
      UNION ALL
      SELECT 'developer',repository,created_at,id FROM atlas_coding_runs
        WHERE owner=?1 AND conversation_id=?2
    ) ORDER BY created_at DESC,id DESC LIMIT 1
  `).bind(owner, conversation.id).first();
}

async function discover(env, owner, conversation, body, options) {
  const selection = {
    prompt: body.prompt, mode: body.mode, boundRepository: conversation?.repository || null,
    selectedRepository: body.repository == null ? null : safeRepository(body.repository),
    previousMode: conversation?.mode || null
  };
  if (conversation && mayUseRecentRepository(body.prompt)) {
    const previous = await recentThreadContext(env, owner, conversation);
    if (previous) {
      selection.previousMode = previous.mode || conversation.mode;
      selection.recentRepository = previous.repository;
    }
  }
  if (!shouldResolveRepository(selection)) {
    return resolveRepositoryContext({ ...selection, repositories: [], connected: false });
  }
  const catalog = await listRepositories(env, owner, { ...options, discoverAll: true });
  // Exact user choices and explicit full names need not be present in a
  // bounded listing. They are only candidates here: the final target still
  // passes the current owner's repository access check below.
  const hints = resolveRepositoryContext({ ...selection, repositories: [], connected: false });
  const exact = [selection.boundRepository, selection.selectedRepository, selection.recentRepository,
    ...hints.requested.filter(name => name.includes('/'))].filter(Boolean);
  const resolution = resolveRepositoryContext({ ...selection, repositories: [...catalog.repositories, ...exact], connected: catalog.connected });
  const chosen = [selection.boundRepository, selection.selectedRepository].some(name => name && name.toLowerCase() === resolution.repository?.toLowerCase());
  if (catalog.complete === false && !chosen && ['short-name', 'only-connected'].includes(resolution.evidence)) {
    return { ...resolution, status: 'ambiguous', evidence: 'catalog-incomplete', repository: null,
      candidates: resolution.repository ? [resolution.repository] : resolution.candidates };
  }
  if (resolution.status === 'missing') return { ...resolution, candidates: [], requested: [] };
  if (resolution.status !== 'found') return resolution;
  try {
    const repository = await verifyRepository(env, owner, resolution.repository, options);
    return { ...resolution, repository };
  } catch (error) {
    if (error.code === 'github_not_found' || error.code === 'repository_not_allowed') {
      return { ...resolution, status: 'missing', repository: null, candidates: [], requested: [] };
    }
    throw error;
  }
}

export async function previewRepositoryContext(env, owner, body, options) {
  if (Object.keys(body).some(key => !['prompt','mode','conversationId','repository'].includes(key))) {
    fail('context_resolution_invalid', 'Check the repository context request.', 400);
  }
  if (typeof body.prompt !== 'string' || !body.prompt.trim() || body.prompt.length > 12000) {
    fail('prompt_invalid', 'Enter a prompt of up to 12,000 characters.', 400);
  }
  if (body.mode !== undefined) workspaceMode(body.mode);
  const conversation = body.conversationId == null ? null : await getConversation(env, owner, body.conversationId);
  if (body.conversationId != null && !conversation) fail('conversation_not_found', 'This conversation could not be found.', 404);
  if (conversation?.archived) fail('conversation_archived', 'Restore this conversation before continuing it.', 409);
  if (privateSourceRequest(body.prompt)) return resolveRepositoryContext();
  return discover(env, owner, conversation, body, options);
}

export async function resolveChatWorkspace(env, owner, conversation, options) {
  // Background and scheduled tasks must execute their captured inputs. Never
  // discover a different target when a worker resumes an approved task.
  const manual = answerWorkspace(conversation, options);
  if (options.background || options.scheduled || options.mode === undefined) return manual;
  const access = { send: options.send, signal: options.signal };
  const { status, repository, evidence } = await discover(env, owner, conversation, options, access);
  if (status === 'found') return { mode: 'developer', repository };
  if (status === 'ambiguous') {
    if (evidence === 'binding-conflict') fail('repository_binding_conflict', 'This conversation is pinned to a different repository. Use a new conversation for the named repository.', 409);
    fail('repository_ambiguous', 'Name the repository in your message or choose it in Context.', 409);
  }
  if (status === 'missing') fail('repository_context_missing', 'The requested repository is unavailable. Choose an accessible repository in Context.', 404);
  if (evidence !== 'declined' && manual.repository && Array.isArray(options.context) && options.context.length) {
    await verifyRepository(env, owner, manual.repository, access);
    return manual;
  }
  return { mode: manual.mode, repository: null };
}

export async function verifyCodingRepository(env, owner, repository, prompt, options) {
  // A write needs the already chosen target. Prompt matching here can only
  // reject a conflict. It never chooses a different repository for a write.
  const repositories = [repository];
  if (mayNameAnotherRepository(prompt, repository)) {
    const catalog = await listRepositories(env, owner, { ...options, discoverAll: true });
    repositories.push(...catalog.repositories);
  }
  const choice = resolveRepositoryContext({ prompt, mode: 'developer', previousMode: 'developer',
    boundRepository: repository, selectedRepository: repository, repositories, connected: false });
  if (choice.status === 'missing' || choice.status === 'ambiguous' || choice.evidence === 'declined') {
    fail('coding_repository_mismatch', 'The instruction does not match the chosen repository. Review the target before starting a task.', 409);
  }
  return verifyRepository(env, owner, repository, options);
}
