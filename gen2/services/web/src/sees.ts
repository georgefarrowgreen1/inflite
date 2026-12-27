// "See what it sees": a day as one of someone's apps would be given it now. It isn't worked out here from what the app may reach. It's asked for as the person
// narrowed to that app, just as the app itself would be, so whatever holds the app to its reach has made this too.
import { Refused, allowed, indirect, routes, type Actor, type AnswerOf } from '@inflite/contract';
import { asSystem, perform, send } from './calls.ts';
import type { Special } from './env.ts';

export const sees: Special = {
  // (what a plan runs into that the app can't see is for the person, on their own screens: there's no permission that gives it)
  'plans.hidden': async (w, a, i) => { const { access } = await send(w, 'access.list', a); return await send(w, 'plans.clashes', asSystem(a), { body: { id: i.params.id, apps: access.flatMap((x) => x.kind === 'app' && x.reach ? [{ id: x.id, scopes: indirect(x.reach.scopes), ...(x.reach.spaces === 'all' ? {} : { spaces: x.reach.spaces }) }] : []) } }); },
  'access.sees': async (w, a, i) => {
    const app = (await send(w, 'access.list', a)).access.find((x) => x.id === i.params.id && x.kind === 'app'), r = app?.reach; if (!app || !r) throw new Refused('not_found');
    // (as ./apps.ts makes it for a token of the app's: what changes things directly is never in it)
    const { spaces: _, ...person } = a, as: Actor = { ...person, via: 'app', access: app.id, fresh: false, scopes: indirect(r.scopes), app: app.name, acts: r.acts, known: !!app.known, ...(r.busy ? { busy: true as const } : {}), ...(r.spaces === 'all' ? {} : { spaces: r.spaces }) }, now = new Date();
    if (app.paused || app.barred || r.until !== null && Date.parse(r.until) <= +now || !allowed(as, routes['day.get'].scope)) return { days: [{ date: i.query.day, zone: a.zone, weather: null, moments: [] }], now: now.toISOString(), missing: [], open: false };
    return { ...await perform(w, 'day.get', as, { params: {}, query: { from: i.query.day }, body: undefined }) as AnswerOf<'day.get'>, open: true };
  },
};
