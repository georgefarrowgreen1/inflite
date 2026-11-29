import { analyzeCommitments, reviewReply } from './hive-follow-through-analysis.js';
import { signProjectBriefActions } from './hive-project-actions.js';
import { listProjectSources, projectError, projectReferences, resolveProjectSource, verifyProjectSourceAccess } from './hive-project-sources.js';
import { hiveSourceKind, hiveSourcePath } from './hive-compat.js';

const DAY = 86400000;
const WEEK = 7 * DAY;
const key = source => source.kind + ':' + source.id;
const missing = () => projectError('project_not_found', 'This project brief is no longer available.', 404);
const conflict = () => projectError('project_changed', 'This brief changed. Reopen it before saving.', 409);
const consent = body => {
  if (body.confirm !== true) projectError('source_consent_required', 'Confirm the selected sources first.');
};
function titleOf(body) {
  const title = typeof body.title === 'string' && body.title.trim();
  if (!title || title.length > 100) projectError('project_title_invalid', 'Enter a project title of up to 100 characters.');
  return title;
}
function safeSource({ kind, id, title, url, updatedAt, summary, unavailable }) {
  return { kind, id, title, url, updatedAt, summary, ...(unavailable ? { unavailable: true } : {}) };
}
function redacted(ref) {
  return { kind: ref.kind, id: ref.id, title: 'Unavailable source', url: '', updatedAt: 0, summary: 'This source is no longer available.', unavailable: true };
}
// Serialize just bounded display excerpts and a fingerprint. Raw messages,
// replies under review and sender addresses are not stored by the brief.
async function summarize(source) {
  const body = JSON.stringify([source.title, source.updatedAt, source.truncated, source.entries.map(e => [e.messageId, e.role, e.at, e.text])]);
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
  const newest = source.entries.filter(e => e.text?.trim()).at(-1)?.text || '';
  const excerpt = newest.split(/\r?\n/).filter(line => !/^\s*>/.test(line)).join(' ').replace(/\s+/g, ' ').trim();
  const summary = excerpt.length > 320 ? excerpt.slice(0, 319) + '…' : excerpt || 'No text in the selected source.';
  return { ...safeSource({ ...source, summary }), hash: Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('') };
}
async function resolveAll(env, owner, refs, options, saved = new Set(), read = resolveProjectSource) {
  const result = [];
  for (let start = 0; start < refs.length; start += 2) {
    const selected = await Promise.all(refs.slice(start, start + 2).map(async ref => {
      try { return await read(env, owner, ref, options); }
      catch (e) {
        if (saved.has(key(ref)) && (e.status === 404 || e.status === 403)) return redacted(ref);
        throw e;
      }
    }));
    result.push(...selected);
  }
  return result;
}
function changes(before, after) {
  const previous = new Map(before.map(s => [key(s), s]));
  return after.flatMap(s => {
    const old = previous.get(key(s));
    if (old && old.hash === s.hash && Boolean(old.unavailable) === Boolean(s.unavailable)) return [];
    const type = s.unavailable ? 'unavailable' : old ? 'changed' : 'added';
    return [{ ...safeSource(s), type, ...(old && !s.unavailable && !old.unavailable && old.summary !== s.summary ? { previousSummary: old.summary } : {}) }];
  });
}
function publicBrief(project, now) {
  const since = now - WEEK;
  let previous = [], baseline;
  const snapshots = project.snapshots.map(snapshot => {
    const delta = changes(previous, snapshot.sources);
    previous = snapshot.sources;
    if (snapshot.at <= since) baseline = snapshot;
    return { at: snapshot.at, changes: delta };
  });
  const { id, title, revision, createdAt, updatedAt } = project;
  return { id, title, revision, createdAt, updatedAt, sourceCount: project.sources.length,
    sources: project.sources.map(safeSource), snapshots: snapshots.reverse(),
    week: { since, baselineAt: baseline?.at ?? null, changes: baseline ? changes(baseline.sources, project.sources) : [] } };
}
function filterHistory(snapshots, allowed) {
  return snapshots.map(s => ({ at: s.at, sources: s.sources.filter(ref => allowed.has(key(ref))) }));
}
function recordSnapshot(snapshots, sources, at) {
  const latest = snapshots.at(-1);
  // Preserve the first observation and at most one subsequent observation
  // per UTC day. This retains a weekly baseline even with frequent refreshes.
  if (latest && snapshots.length > 1 && Math.floor(latest.at / DAY) === Math.floor(at / DAY)) snapshots.pop();
  snapshots.push({ at, sources });
  if (snapshots.length > 32) snapshots.splice(1, snapshots.length - 32);
}
function decode(row) {
  const source = ref => ({ ...ref, kind: hiveSourceKind(ref.kind), url: hiveSourcePath(ref.url) });
  return { id: row.id, title: row.title, revision: row.revision, createdAt: row.created_at, updatedAt: row.updated_at,
    sources: JSON.parse(row.sources_json).map(source), snapshots: JSON.parse(row.snapshots_json).map(snapshot => ({ ...snapshot, sources: snapshot.sources.map(source) })) };
}
async function getProject(db, owner, id) {
  const row = await db.prepare('SELECT * FROM atlas_project_briefs WHERE owner=? AND id=?').bind(owner, id).first();
  if (!row) missing();
  return decode(row);
}
export async function handleProjectBriefs({ env, owner, request, account, send, path, url, method, input, now = Date.now() }) {
  const db = env.HIVE_DB;
  const options = { request, account, send, signal: request.signal };
  if (path === '/project-briefs/sources' && method === 'GET') {
    if (url.searchParams.has('q')) projectError('source_query_invalid', 'Submit a private search using the source picker.');
    return { sources: await listProjectSources(env, owner, url.searchParams.get('kind'), '', options) };
  }
  if (path === '/project-briefs/sources/search' && method === 'POST') {
    const body = await input(request, 2048);
    if (typeof body.q !== 'string' || !body.q.trim()) projectError('source_query_invalid', 'Enter a source search.');
    return { sources: await listProjectSources(env, owner, body.kind, body.q, options) };
  }
  if (method === 'POST' && ['/project-briefs/analyze', '/project-briefs/reply'].includes(path)) {
    const body = await input(request, 65536);
    consent(body);
    const refs = projectReferences(body.sources);
    const review = path.endsWith('/reply');
    if (review && (typeof body.draft !== 'string' || !body.draft.trim() || body.draft.length > 12000)) projectError('draft_invalid', 'Enter a draft of up to 12,000 characters.');
    const sources = await resolveAll(env, owner, refs, options);
    return review ? reviewReply(sources, body.draft) : signProjectBriefActions(env, owner, analyzeCommitments(sources), sources);
  }
  if (path === '/project-briefs' && method === 'GET') {
    const { results } = await db.prepare('SELECT id,title,revision,updated_at AS updatedAt,json_array_length(sources_json) AS sourceCount FROM atlas_project_briefs WHERE owner=? ORDER BY updated_at DESC,id').bind(owner).all();
    return { briefs: results };
  }
  if (path === '/project-briefs' && method === 'POST') {
    const body = await input(request, 8192);
    consent(body);
    const title = titleOf(body);
    const refs = projectReferences(body.sources);
    const sources = await Promise.all((await resolveAll(env, owner, refs, options)).map(summarize));
    const project = { id: crypto.randomUUID(), title, revision: 1, createdAt: now, updatedAt: now, sources, snapshots: [{ at: now, sources }] };
    const row = await db.prepare('INSERT INTO atlas_project_briefs(owner,id,title,revision,created_at,updated_at,sources_json,snapshots_json) SELECT ?,?,?,1,?,?,?,? WHERE (SELECT COUNT(*) FROM atlas_project_briefs WHERE owner=?)<100')
      .bind(owner, project.id, title, now, now, JSON.stringify(sources), JSON.stringify(project.snapshots), owner).run();
    if (!row.meta?.changes) projectError('project_limit', 'Remove a project before creating another.', 409);
    return { brief: publicBrief(project, now) };
  }
  const match = /^\/project-briefs\/([a-f0-9-]{36})(\/refresh)?$/.exec(path);
  if (!match || !(match[2] ? method === 'POST' : ['GET','PUT','DELETE'].includes(method))) missing();
  const project = await getProject(db, owner, match[1]);
  const saved = new Set(project.sources.map(key));
  if (method === 'GET') {
    // Recheck access before returning even historical excerpts. A deleted or
    // inaccessible source cannot disclose a previous snapshot on reopen.
    const resolved = await resolveAll(env, owner, project.sources, options, saved, verifyProjectSourceAccess);
    const allowed = new Set(resolved.filter(s => !s.unavailable).map(key));
    project.sources = project.sources.map(s => allowed.has(key(s)) ? s : redacted(s));
    project.snapshots = filterHistory(project.snapshots, allowed);
    return { brief: publicBrief(project, now) };
  }
  const body = await input(request, 8192);
  if (!Number.isSafeInteger(body.expectedRevision) || body.expectedRevision !== project.revision) conflict();
  if (method === 'DELETE') {
    const result = await db.prepare('DELETE FROM atlas_project_briefs WHERE owner=? AND id=? AND revision=?').bind(owner, project.id, project.revision).run();
    if (!result.meta?.changes) conflict();
    return { deleted: true };
  }
  let refs = project.sources;
  if (method === 'PUT') { consent(body); project.title = titleOf(body); refs = projectReferences(body.sources, { allowEmpty: true }); }
  const resolved = await resolveAll(env, owner, refs, options, saved);
  const allowed = new Set(resolved.filter(s => !s.unavailable).map(key));
  project.sources = await Promise.all(resolved.map(s => s.unavailable ? s : summarize(s)));
  project.snapshots = filterHistory(project.snapshots, allowed);
  recordSnapshot(project.snapshots, project.sources, now);
  const result = await db.prepare('UPDATE atlas_project_briefs SET title=?,revision=revision+1,updated_at=?,sources_json=?,snapshots_json=? WHERE owner=? AND id=? AND revision=?')
    .bind(project.title, now, JSON.stringify(project.sources), JSON.stringify(project.snapshots), owner, project.id, project.revision).run();
  if (!result.meta?.changes) conflict();
  project.revision++;
  project.updatedAt = now;
  return { brief: publicBrief(project, now) };
}
