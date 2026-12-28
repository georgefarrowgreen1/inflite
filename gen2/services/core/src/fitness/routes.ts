// The routes someone has kept, and Astra's roads, by name. An app has no other way to a route: a document that isn't a note or a list is as if it
// weren't there to it (../spaces.ts), and where somebody rides from is where they live. So this never says where one goes. It answers wherever Fitness is.
import { astraCourses } from '@inflite/astra/rules/courses.js';
import { courseNames } from '@inflite/astra/rules/course-names.js';
import { may, type Actor, type ItemData } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { within } from '../spaces.ts';

const MOST = 60;
const plain = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const THEIRS = (c: { actor: Actor }) => `type = 'document' AND deleted IS NULL AND sealed = 0 AND json_extract(data, '$.kind') = 'route' AND (space = ?1 OR space IN (SELECT space FROM members WHERE account = ?1${within(c.actor, 'space')}))`;
/** What one's called, for whoever may be told of them. An app never has the route itself, which says where they go. Null: it isn't there, or isn't for it. */
export const routeCalled = async (c: { env: Env; actor: Actor }, id: string): Promise<string | null> => may(c.actor, 'rides:read') ? c.env.DB.prepare(`SELECT title FROM items WHERE id = ?2 AND ${THEIRS(c)}`).bind(c.actor.account, id).first<string>('title') : null;
export const routeViews: Pick<Handlers<'core', Env>, 'fitness.routes'> = {
  async 'fitness.routes'(c) {
    const { results } = await c.env.DB.prepare(`SELECT id, title, json_remove(data, '$.line', '$.heights', '$.turns', '$.ground', '$.busy', '$.stops') AS data FROM items WHERE ${THEIRS(c)} ORDER BY created DESC, n DESC`).bind(c.actor.account).all<{ id: string; title: string; data: string }>();
    const q = plain(c.query.q?.trim() ?? ''), has = (...all: string[]) => !q || all.some((s) => plain(s).includes(q)), open = (path: string) => c.origin ? { open: c.origin + path } : {};
    const kept = results.map((r) => { const d = JSON.parse(r.data) as ItemData['document']; return { id: r.id, title: r.title, distance: d.distance ?? null, climb: d.climb ?? null, ...(d.by ? { by: d.by } : {}), through: [...new Set((d.through ?? []).flatMap((t) => t.label ?? []))], ...open(`/fitness/routes/${encodeURIComponent(r.id)}`) }; }).filter((r) => has(r.title, ...r.through));
    const astra = Object.entries(courseNames).filter(([, [name, like]]) => has(name, like)).map(([id, [title, like, climb]]) => ({ id, title, like, distance: astraCourses[id]!, climb, ...open(`/astra/ride?route=${encodeURIComponent(id)}`) }));
    return { kept: kept.slice(0, MOST), more: Math.max(0, kept.length - MOST), astra };
  },
};
