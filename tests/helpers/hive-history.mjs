// Hive no longer writes conversation turns on the server (new messages run on
// the device). Tests seed turns saved by earlier releases directly in D1, the
// way those releases stored them, to check that history stays readable.
const bound = (env, sql, ...args) => env.HIVE_DB.prepare(sql).bind(...args);

export async function createMessage(env, owner, conversationId, { id, prompt, status = 'running', context = [], turn, createdAt = Date.now() } = {}) {
  const columns = turn ? ',turn_mode,turn_repository' : '', values = turn ? [turn.mode, turn.repository ?? null] : [];
  await env.HIVE_DB.batch([
    bound(env, 'INSERT INTO atlas_turns(owner,id,conversation_id,prompt,status,context_json,created_at,updated_at' + columns + ') VALUES(?,?,?,?,?,?,?,?' + (turn ? ',?,?' : '') + ')',
      owner, id, conversationId, prompt, status, JSON.stringify(context), createdAt, createdAt, ...values),
    bound(env, 'UPDATE atlas_conversations SET updated_at=? WHERE owner=? AND id=?', createdAt, owner, conversationId),
  ]);
}

export async function finishMessage(env, owner, id, { answer = '', status = 'completed', sources = [], errorCode = null, at = Date.now() } = {}) {
  const row = await bound(env, 'SELECT conversation_id FROM atlas_turns WHERE owner=? AND id=?', owner, id).first();
  await env.HIVE_DB.batch([
    bound(env, "UPDATE atlas_turns SET answer=?,status=?,sources_json=?,error_code=?,updated_at=? WHERE owner=? AND id=? AND status='running'",
      answer, status, JSON.stringify(sources), errorCode, at, owner, id),
    bound(env, 'UPDATE atlas_conversations SET updated_at=? WHERE owner=? AND id=?', at, owner, row.conversation_id),
  ]);
}

export async function seedAnswer(env, owner, conversationId, { id = crypto.randomUUID(), prompt = 'Question', answer = 'Answer', sources = [], createdAt } = {}) {
  await createMessage(env, owner, conversationId, { id, prompt, createdAt });
  await finishMessage(env, owner, id, { answer, sources, at: createdAt });
  return id;
}

export async function seedBrief(env, owner, conversationId, messageId, { id = crypto.randomUUID(), title = 'Saved brief', createdAt = Date.now() } = {}) {
  const turn = await bound(env, 'SELECT answer,sources_json FROM atlas_turns WHERE owner=? AND id=?', owner, messageId).first();
  await bound(env, 'INSERT INTO atlas_briefs(owner,id,conversation_id,message_id,title,answer,sources_json,created_at) VALUES(?,?,?,?,?,?,?,?)',
    owner, id, conversationId, messageId, title, turn.answer, turn.sources_json, createdAt).run();
  return id;
}
