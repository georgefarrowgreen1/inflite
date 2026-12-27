// How much there is in the older InFlite before anything's begun, for the page that offers to bring it (`moves.look`). Each is
// asked once, of what the older one says anyway, and only where one answer has the whole of it. An answer that isn't whole, or
// isn't theirs, is no number at all: nought is only ever said when it's so.
import { Refused, SignedOut, type Actor, type Api } from '@inflite/contract';
import { gen1Json } from '@inflite/server';
import { going } from '../connections.ts';
import type { Hands, Looked } from '../moving.ts';
import { asking } from '../types.ts';

const down = () => new Refused('source_down'), whole = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const theirs = (actor: Actor, a: { signedIn?: unknown; id?: unknown } | null) => { if (a?.signedIn === false || a?.id !== undefined && a.id !== actor.gen1!.id) throw new Refused('source_signed_out'); if (a?.signedIn !== true) throw down(); };

/** Only what they take up: how many it says it has counts folders, and what's in its Trash. */
export async function filesThere(h: Hands, actor: Actor): Promise<Looked> {
  const { usage } = await gen1Json<{ usage?: { used?: unknown } }>(h.env, actor, 'account', '/api/account/today/files/list?view=search&sort=name', { headers: { 'x-inflite-files-owner': actor.gen1!.id } });
  if (!whole(usage?.used)) throw down(); return { parts: [], size: usage.used };
}
/** (as they'll be counted when they come: each once, by where it is) */
export async function placesThere(h: Hands, actor: Actor): Promise<Looked> {
  const a = await gen1Json<{ signedIn?: unknown; id?: unknown; data?: { places?: unknown } | null }>(h.env, actor, 'weather', '/api/weather/me'); theirs(actor, a); const all = a.data?.places; if (!Array.isArray(all)) throw down();
  return { parts: [{ id: 'places', there: new Set((all as ({ lat?: number; lon?: number } | null)[]).flatMap((p) => typeof p?.lat === 'number' && typeof p.lon === 'number' ? [`${p.lat.toFixed(2)},${p.lon.toFixed(2)}`] : [])).size }] };
}
export async function trainingThere(h: Hands, actor: Actor): Promise<Looked> {
  const a = await gen1Json<{ signedIn?: unknown; id?: unknown; acts?: unknown; more?: unknown }>(h.env, actor, 'fitness', `/api/fitness/me?today=1&tz=${encodeURIComponent(actor.zone)}`); theirs(actor, a); if (!Array.isArray(a.acts)) throw down();
  return { parts: a.more ? [] : [{ id: 'activities', there: a.acts.length }] };
}
/** Whichever of its four one ask can count. What they've disconnected won't be brought, so it isn't said. */
export async function diaryThere(h: Hands, actor: Actor, parts: readonly { id: string }[]): Promise<Looked> {
  const each = await Promise.all(parts.map(async ({ id }) => { const { row, api } = await h.open(id, actor), n = row && !going(row) ? null : await h.d.older!.few(api, id); return n === null ? [] : [{ id, there: n }]; })); return { parts: each.flat() };
}
/* ---- whether there's anything at all ---- */
/** An area that core copies, as core says it. */
export const bareOf = (area: 'files' | 'photo' | 'weather' | 'fitness' | 'astra') => async (h: Hands, actor: Actor): Promise<boolean> => !(await asking(h.env.CORE, { ...actor, via: 'connector' }, 'carry.holds', { query: { area } })).body.holds;
/** They're to sign in there again: nothing else would be answered either. */
export const signedOut = (e: unknown) => e instanceof SignedOut || e instanceof Refused && e.code === 'source_signed_out';
/** The calendars they follow there by a link, or brought there from a file, by name. What's in those is counted with nothing of theirs. */
export async function calendarsThere(api: Api): Promise<{ id: string; name: string; provider?: string }[]> {
  const r = await api.gen1('/api/account/today/organise/calendars'); if (r.status === 401) throw new Refused('source_signed_out'); const b = r.ok ? await r.json().catch(() => null) as { calendars?: { id: string; name: string; provider?: string }[] } | null : null; if (!Array.isArray(b?.calendars)) throw down(); return b.calendars;
}
/** For somebody whose account there was only made for them: all that's there of this was made here, and given to it since (gen1For, in core's store.ts), so there's nothing to bring. */
export async function onlyOurs(h: Hands, actor: Actor, connector: string, there: () => Promise<string[]>): Promise<boolean> {
  if (!actor.gen1made) return false; const ours = new Set((await asking(h.env.CORE, { ...actor, via: 'connector' }, 'source.made', { query: { connector } })).body.refs); return ours.size > 0 && (await there()).every((ref) => ours.has(ref));
}
/** What they've disconnected is there all the same. More than one ask can count isn't nothing; and what one part can't say hides nothing that another does. */
export async function diaryBare(h: Hands, actor: Actor, parts: readonly { id: string }[]): Promise<boolean> {
  const few = parts.map(({ id }) => async () => { const { api } = await h.open(id, actor); return await h.d.older!.few(api, id) === 0 || await onlyOurs(h, actor, id, async () => (await h.d.older!.there(api, id)).refs.map(([ref]) => ref)); }), wrong: unknown[] = [];
  for (const none of [...few, async () => !(await calendarsThere((await h.open('gen1-calendar', actor)).api)).length]) try { if (!await none()) return false; } catch (e) { h.signal.throwIfAborted(); if (signedOut(e)) throw e; wrong.push(e); }
  if (wrong.length) throw wrong[0]; return true;
}
/** A friend, a group, somebody asking or asked, or somebody they've blocked. (`quiet`: it isn't them, looking) */
export async function chatsBare(h: Hands, actor: Actor): Promise<boolean> {
  const a = await gen1Json<Record<string, unknown> | null>(h.env, actor, 'chat', '/api/pigeon/sync?quiet=1'), all = ['friends', 'groups', 'incoming', 'outgoing', 'blocked'].map((k) => a?.[k]); if (!a?.me || !all.every(Array.isArray)) throw down(); return all.every((x) => !(x as unknown[]).length);
}
