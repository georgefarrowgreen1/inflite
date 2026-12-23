// How InFlite is, asked of every service at once: for the owner's page, and for the check it makes of itself every ten minutes.
// It says which part and how long it took, and never anything of anybody's.
import { routes, type AnswerOf, type Service } from '@inflite/contract';
import { WHO, callOf, itself, say, send, serviceOf, within } from './calls.ts';
import type { Special, World } from './env.ts';
import { RELEASE } from './openapi.ts';

export type Look = AnswerOf<'owner.look'>;
type Part = Look['parts'][number];
/** How long a part has to answer. All of them are asked at once, so it's also the longest any of this takes. */
const MOST = 10e3, SILENT = 'It isn’t answering.';

/** Asks one part, and times it. What's wrong is in words, or null when nothing is. One that doesn't answer is a row that says so, never a page that fails. */
async function part(service: string, ask: () => Promise<string | null>): Promise<Part> {
  const from = Date.now(); let wrong: string | null; try { wrong = await within(ask(), MOST); } catch { wrong = SILENT; }
  return { service, ok: !wrong, ms: Date.now() - from, ...(wrong ? { say: wrong } : {}) };
}
type Health = 'identity.health' | 'core.health' | 'mail.health' | 'live.health';
/** A service's own word on how it is. (It's asked directly: one that's down is what this is here to find, and isn't a trouble to note besides) */
async function health<N extends Health>(w: World, n: N): Promise<{ part: Part; had: AnswerOf<N> | null }> {
  const { service, output } = routes[n]; let had: AnswerOf<N> | null = null;
  return { part: await part(service, async () => {
    const r = await serviceOf(w.env, service).call(callOf(w, n, itself('acc_inflite'), {})), h = r.ok ? output.safeParse(r.body) : null; if (!h?.success) return 'It can’t say how it is.';
    // (what's wrong is said as a job that isn't all right, which is where a service has room for words)
    had = h.data as AnswerOf<N>; return h.data.ok ? null : h.data.jobs?.find((j) => !j.ok && j.say)?.say ?? 'Something in it needs looking at.';
  }), had };
}
/** The site as a browser finds it: the page, the service worker, and the way in, which goes on to identity and its database.
 *  (On somebody's own computer there's no address to ask from here) */
async function address(own: string): Promise<string | null> {
  if (!own.startsWith('https:')) return null;
  const ask = (path: string, o?: RequestInit) => fetch(own + path, { redirect: 'manual', signal: AbortSignal.timeout(MOST - 500), ...o }).then(async (r) => ({ status: r.status, text: await r.text() }), () => ({ status: 0, text: '' })), said = (n: number) => n ? `it answered ${n}` : 'nothing answered';
  const [page, sw, enter] = await Promise.all([ask('/'), ask('/sw.js'), ask('/v2/signin/start', { method: 'POST', headers: { 'content-type': 'application/json', origin: own }, body: '{"purpose":"signin"}' })]);
  if (page.status !== 200 || !/<script[^>]* type="module"/.test(page.text)) return `The app doesn’t open at its own address: ${said(page.status)}.`;
  if (sw.status !== 200) return `The app can’t be kept on a device: ${said(sw.status)} for its service worker.`;
  // (asked too often is an answer: everything that asks from here may have one address between them)
  return enter.status === 200 || enter.status === 429 ? null : `Nobody can sign in: ${said(enter.status)}.`;
}

/** All of it, now. */
export async function checkup(w: World): Promise<Look> {
  const [web, identity, core, mail, live, planner] = await Promise.all([
    part('web', () => address(w.own)), health(w, 'identity.health'), health(w, 'core.health'), health(w, 'mail.health'), health(w, 'live.health'),
    // (it keeps nothing to say how it is by, so it's asked for a ride by nobody. That's refused before the planner itself is troubled, and any answer will do)
    part('routes', async () => { await serviceOf(w.env, 'routes').call(callOf(w, 'routes.plan', null, {})); return null; }),
  ]);
  const parts = [web, identity.part, core.part, mail.part, live.part, planner], all = [identity.had, core.had, mail.had, live.had], told = live.had, unsure = identity.had?.unsure ?? 0;
  // (each says how big its own database is in the same words, so what more than one of them counts says whose it is)
  const counts = [identity, core, mail, live].flatMap((h) => (h.had?.numbers ?? []).map((c) => ({ ...c, of: h.part.service as Service }))), twice = (label: string) => counts.filter((c) => c.label === label).length > 1;
  const jobs = all.flatMap((h) => h?.jobs ?? []), troubles = told?.troubles ?? [], gave = told?.gave ?? [];
  return {
    state: parts.every((p) => p.ok) && jobs.every((j) => j.ok) && !troubles.some((t) => t.state === 'open') && !gave.length && !unsure ? 'fine' : 'trouble',
    parts, troubles, gave, jobs, checks: told?.checks ?? [], unsure,
    numbers: [...counts.map(({ of, label, n }) => ({ label: twice(label) ? `${WHO[of]}: ${label[0]!.toLowerCase()}${label.slice(1)}` : label, n })), ...(told?.telling ? [{ label: 'Parts that have moved, and that the older InFlite still tells people of', n: told.telling }] : [])],
  };
}

/** The check it makes of itself, for live to keep and to tell the owner of. What's wrong is looked at once more a little later before it's
 *  believed: a release that's going out, or one slow moment, isn't news. If it's live that's down nothing can be kept, and what looks from outside is what notices. */
export async function check(w: World, again = 20e3): Promise<void> {
  const wrong = async () => (await checkup(w)).parts.filter((p) => !p.ok); let bad = await wrong();
  if (bad.length) { await new Promise((r) => setTimeout(r, again)); bad = await wrong(); }
  await send(w, 'check.note', itself('acc_inflite'), { body: { ok: !bad.length, version: RELEASE, ...(bad.length ? { say: bad.map((p) => `${WHO[p.service as Service]}: ${p.say}`).join(' ').slice(0, 300) } : {}) } }).catch((e: unknown) => say('a check wasn’t kept', { request: w.request, code: (e as { code?: string }).code ?? 'broken' }));
}
/** The routes here that the front door answers by itself. */
export const owner: Special = { 'owner.look': (w) => checkup(w) };
