import { workspaceMode, AtlasStoreError } from './atlas-store.js';
import { safeRepository } from './atlas-repository.js';
import { classifyTurnIntent } from '../public/atlas/roof/intent.js';

export function answerWorkspace(conversation, body) {
  const mode = body.mode === undefined ? conversation.mode : workspaceMode(body.mode);
  const selected = body.repository == null ? null : safeRepository(body.repository);
  if (selected && (mode !== 'developer' || (conversation.repository && conversation.repository !== selected))) {
    throw new AtlasStoreError('turn_repository_invalid', 'Choose the conversation’s repository for a Developer answer.', 400);
  }
  if (selected && body.mode === undefined && !conversation.repository) {
    throw new AtlasStoreError('turn_repository_invalid', 'Choose the Developer mode for this repository.', 400);
  }
  return {mode, repository: mode === 'developer' ? conversation.repository || selected : null};
}

// Launched from an explicit public research request. Intent is checked on
// the server as well as in the composer, before enabling a provider web tool.
export function requestsPublicResearch(body) {
  if (body.mode !== 'research' || body.webSearch !== true) return false;
  const intent = classifyTurnIntent(body.prompt);
  return intent.needsResearch === true && !intent.followUp;
}
