// Someone's garage and career: one row each, replaced only by a device that has seen what's there.
import { validSetup } from '@inflite/astra/rules/identity.js';
import { Refused, type AstraKept } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { bytes } from '../store.ts';
import { sendOn } from './step.ts';

const MOST: Record<AstraKept, number> = { garage: 8 * 1024, career: 256 * 1024 }, DEVICES = 300;
const record = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
/** Each device's own part of a career, in totals that only ever grow, and nothing a device couldn't join. (The whole of it is for the rules in packages/astra to say) */
const career = (v: unknown): boolean => record(v) && v.v === 1 && record(v.by) && Object.keys(v.by).length <= DEVICES
  && Object.values(v.by).every((d) => record(d) && ['rides', 'metres', 'climb', 'races', 'wins'].every((k) => d[k] === undefined || typeof d[k] === 'number' && d[k] >= 0 && d[k] <= 1e12));
const RIGHT: Record<AstraKept, (v: unknown) => boolean> = { garage: validSetup, career };

export const keptViews: Pick<Handlers<'core', Env>, 'astra.kept' | 'astra.keep'> = {
  async 'astra.kept'(c) {
    const r = await c.env.DB.prepare('SELECT version, body FROM astra_kept WHERE account = ?1 AND what = ?2').bind(c.actor.account, c.params.what).first<{ version: number; body: string | null }>();
    return { version: r?.version ?? 0, body: r?.body == null ? null : JSON.parse(r.body) as unknown };
  },
  async 'astra.keep'(c) {
    const db = c.env.DB, me = c.actor.account, { what } = c.params, { version } = c.body, body = c.body.body ?? null, text = body === null ? null : JSON.stringify(body);
    if (text !== null && bytes(text) > MOST[what]) throw new Refused('too_big', what === 'garage' ? 'That’s more than a garage holds.' : 'That’s more than a career holds.', { field: 'body' });
    // (an emptied garage is one to keep. A career's never emptied: there'd be nothing to say it had been, to a device that joins its own)
    if (!RIGHT[what](body)) throw new Refused('bad_request', what === 'garage' ? 'Part of that garage isn’t right, so it wasn’t kept.' : 'Part of that career isn’t right, so it wasn’t kept.', { field: 'body' });
    const r = await (version === 0 ? db.prepare('INSERT INTO astra_kept (account, what, version, body, at) VALUES (?1, ?2, 1, ?3, ?4) ON CONFLICT (account, what) DO NOTHING RETURNING version').bind(me, what, text, +c.now)
      : db.prepare('UPDATE astra_kept SET version = version + 1, body = ?3, at = ?4 WHERE account = ?1 AND what = ?2 AND version = ?5 RETURNING version').bind(me, what, text, +c.now, version)).first<number>('version');
    if (r === null) throw new Refused('changed_elsewhere', undefined, { current: await db.prepare('SELECT version FROM astra_kept WHERE account = ?1 AND what = ?2').bind(me, what).first<number>('version') ?? 0 });
    c.touch(me, 'astra'); if (what === 'garage') c.later(sendOn(c)); return { version: r };
  },
};
