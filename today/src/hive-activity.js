// Shared activity is a projection of durable Hive records. Reading it never
// starts work or copies private answers into the app shell.
const ID = /^[A-Za-z0-9._:-]{1,600}$/;
const text = (value, max) => typeof value === 'string' ? value.slice(0, max) : '';
const route = (section, id) => '/hive/#' + section + '=' + encodeURIComponent(id);
async function projectionRows(env, sql, ...params) {
  const result = await env.HIVE_DB.prepare(sql).bind(...params).all();
  if (result?.success === false) throw Object.assign(new Error('Hive activity is temporarily unavailable.'), { code: 'activity_unavailable', status: 503 });
  return result?.results || [];
}

export async function hiveActivity(env, owner, { limit = 12 } = {}) {
  const count = Number.isInteger(limit) ? Math.max(1, Math.min(20, limit)) : 12;
  const all = sql => projectionRows(env, sql, owner, count);
  const [briefs, conversations] = await Promise.all([
    all('SELECT b.id,b.conversation_id,b.title,b.created_at FROM atlas_briefs b JOIN atlas_conversations c ON c.owner=b.owner AND c.id=b.conversation_id WHERE b.owner=? AND c.archived=0 ORDER BY b.created_at DESC,b.id LIMIT ?'),
    all('SELECT id,title,updated_at FROM atlas_conversations WHERE owner=? AND archived=0 ORDER BY updated_at DESC,id LIMIT ?'),
  ]);
  const represented = new Set(briefs.map(row => row.conversation_id));
  const items = [
    ...briefs.map(b => ({ id: b.id, kind: 'brief', briefId: b.id, conversationId: b.conversation_id, title: text(b.title, 160), status: 'saved', stage: 'Saved brief', updatedAt: b.created_at, href: route('briefs', b.id) })),
    ...conversations.filter(c => !represented.has(c.id)).map(c => ({ id: c.id, kind: 'conversation', conversationId: c.id, title: text(c.title, 160), status: 'saved', stage: 'Conversation', updatedAt: c.updated_at, href: route('conversations', c.id) })),
  ].filter(item => ID.test(item.id) && ID.test(item.conversationId)).sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id)).slice(0, count);
  return { items, ready: true };
}
