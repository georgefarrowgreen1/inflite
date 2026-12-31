// Everything that writes, one line for each: how it's tried in the household of scene.ts, or why it can't matter to an answer a device goes on trusting.
// A route that's new has no line here, and says.test.ts fails until somebody has decided. They're tried in this order, and the later ones use what the earlier ones made.
import type { Actor, AnswerOf, BodyOf, Call, Item, NewItem, ParamsOf, QueryOf, Reply, RouteName, ServiceBinding } from '@inflite/contract';
import { createHash } from 'node:crypto'; import { gzipSync } from 'node:zlib'; import { routes } from '@inflite/contract'; import { workoutById } from '@inflite/fit'; import { astraCourses } from '@inflite/astra/rules/courses.js';
import { fit, ridden } from '../../app/test/fit-made.ts'; import { addDays, instantOn } from '../../app/src/parts/words.ts';
import { HOME, ZONE, type Scene, type Someone } from './scene.ts'; import type { Stack } from './stack.ts'; import type { Watch } from './says.ts';

export interface World extends Scene { s: Stack; w: Watch; /** friends of Maya's in Chat, who share no space with anyone */ jo: Someone; ben: Someone; jpeg: Uint8Array; /** what the ways have made for one another */ got: Record<string, string>; fixtures: { titles: string[] }; /** asks a service what only InFlite's own parts ask it, and tells everyone what it touched as they do */ inside<N extends RouteName>(name: N, who: Someone, a?: { params?: ParamsOf<N>; query?: QueryOf<N>; body?: Partial<BodyOf<N>> }, by?: Partial<Actor>): Promise<AnswerOf<N>> }
/** `do`: it's tried. `of`: it's asked for by another, which is tried. `no`: why it can't matter. */
export type Way = { do(x: World): Promise<unknown>; /** waits this long after the last note for another */ still?: number } | { of: string } | { no: string };

export function insideOf(s: Stack): World['inside'] {
  const at = async (service: string) => await s.mf.getWorker(service) as unknown as ServiceBinding; let n = 0;
  return async (name, who, a = {}, by = {}) => {
    const actor: Actor = { account: who.account, name: who.name, role: 'member', via: 'system', access: '', scopes: '*', fresh: false, zone: ZONE, home: HOME, ...by }, say = async (to: string, route: RouteName, x: object, as = actor): Promise<Reply> => (await at(to)).call({ route, actor: as, params: {}, query: {}, body: undefined, request: `req_says${++n}`, origin: s.url, ...x } as unknown as Call);
    const r = await say(routes[name].service, name, a); if (!r.ok) throw new Error(`${name}: ${r.error.code} ${r.error.message}`); if (r.touched?.length || r.tell?.length) await say('live', 'live.tell', { body: { touched: r.touched ?? [], tell: r.tell ?? [] } }, { ...actor, via: 'system' }); return r.body as never;
  };
}

/* ---- ways of saying it ---- */
const ask = (who: Someone, method: string, path: string, body?: unknown) => who.ok('health', `/v2${path}`, { method, body }) as Promise<never>;
const post = (who: Someone, path: string, body: unknown = {}) => ask(who, 'POST', path, body), put = (who: Someone, path: string, body: unknown = {}) => ask(who, 'PUT', path, body), patch = (who: Someone, path: string, body: unknown) => ask(who, 'PATCH', path, body), del = (who: Someone, path: string, body?: unknown) => ask(who, 'DELETE', path, body);
const item = async (who: Someone, id: string): Promise<Item> => (await who.ok('items.get', `/v2/items/${id}`)).item;
const change = async (who: Someone, id: string, to: object) => (await who.ok('items.change', `/v2/items/${id}`, { method: 'PATCH', body: { version: (await item(who, id)).version, ...to } })).item;
const at = (day: string, time: string) => instantOn(ZONE, day, time), on = (x: World, n: number) => addDays(x.today, n);
/** Makes one, watches it from then on, and keeps its id by a name of its own. */
const make = async (x: World, name: string, who: Someone, it: object) => { const { id } = await who.make(it as NewItem); x.got[name] = id; return id; };
const watch = async (x: World, ...ids: string[]) => { for (const id of ids) await x.w.also(['items.get', `/v2/items/${id}`]); };
const plan = async (who: Someone, body: object): Promise<string> => (await who.ok('plans.make', '/v2/plans', { method: 'POST', body })).plan.id;
/** An assistant Maya lets do things at once, and what it puts forward. */
const CLAUDE: Partial<Actor> = { via: 'app', access: 'app_claude', app: 'Claude', acts: 'own', known: true, scopes: ['day:read', 'items:read', 'items:write', 'plans:write'] };
/** (as the front door passes on what it does) */
const PASSED: Partial<Actor> = { ...CLAUDE, via: 'system' };
const itsPlan = async (x: World, title: string): Promise<string> => (await x.inside('plans.make', x.maya, { body: { title, steps: [{ id: 'a', do: 'create', say: title, item: { ...task(title, x.today), space: 'me', sealed: false, links: [] } }] } as never }, CLAUDE)).plan.id;
const task = (title: string, due: string) => ({ type: 'task', title, data: { due } });

const SIGN_IN = 'It’s only about signing in, or an account’s keys, which no answer that’s trusted has any of.', OLDER = 'It’s only for bringing something from the older InFlite, or giving it back, which its own tests go through. Each touches where it writes.', READS = 'It only reads, whatever its method.', CHAT = 'It’s only about what’s in a chat. Chats have a sync of their own, and nothing that’s trusted has any.', RUNS = 'Only whoever runs InFlite sees what it changes, on a page that always asks.', PUSH = 'It’s about notifications, which no answer that’s trusted has any of.', LETTER = 'It’s a letter to one address, and nothing here changes with it.';

type Ways = Record<string, Way>;
/** Things: made, changed and gone. */
const THINGS: Ways = {
  /* ---- things ---- */
  'items.make': { do: async (x) => { await make(x, 'lunch', x.maya, { type: 'event', title: 'Lunch in Whitby', starts: at(x.today, '12:30'), ends: at(x.today, '13:30'), links: [x.ids.nan], data: { zone: ZONE, people: [x.ids.nan] } }); } },
  'items.make: a to-do for everyone at home': { do: async (x) => { await make(x, 'milk', x.tom, { ...task('Fetch the milk', x.today), space: x.ids.home }); } },
  'items.make: a person': { do: async (x) => { await make(x, 'ann', x.maya, { type: 'person', title: 'Ann Lind', data: { emails: ['ann@lind.example'], birthday: `1990-${on(x, 2).slice(5)}` } }); } },
  'items.make: a place that’s saved': { do: async (x) => { await make(x, 'keswick', x.maya, { type: 'place', title: 'Keswick', data: { lat: 54.6, lon: -3.13, saved: true } }); } },
  'items.make: a note in a folder': { do: async (x) => { await make(x, 'letter', x.maya, { type: 'document', title: 'Letter to Nan', links: [x.ids.folder], data: { kind: 'note', body: '<p>Hello</p>', folder: x.ids.folder } }); } },
  'items.make: a trip at home': { do: async (x) => { await make(x, 'lakes', x.tom, { type: 'trip', title: 'The Lakes', space: x.ids.home, allDay: on(x, 5), allDayUntil: on(x, 7), data: { place: 'Keswick', parts: [] } }); } },
  'items.make: a bill at home, split': { do: async (x) => { await make(x, 'bill', x.maya, { type: 'money', title: 'Window cleaner', space: x.ids.home, data: { kind: 'bill', amount: -3000, currency: 'GBP', payee: 'Window cleaner', due: on(x, 1), split: [x.maya.account, x.tom.account] } }); } },
  'items.make: a ride that’s planned': { do: async (x) => { await make(x, 'spin', x.maya, { type: 'activity', title: 'Evening spin', starts: at(on(x, 2), '18:00'), data: { sport: 'ride', planned: true, minutes: 45 } }); }, still: 1500 },
  'items.make: a ride that’s done': { do: async (x) => { await make(x, 'done', x.maya, { type: 'activity', title: 'Round the block', starts: at(on(x, -1), '18:00'), data: { sport: 'ride', planned: false, minutes: 30, distance: 9000 } }); }, still: 1500 },
  'items.change': { do: async (x) => { await watch(x, x.got.lunch!, x.got.milk!); await change(x.maya, x.got.lunch!, { title: 'Lunch in Keswick', starts: at(x.today, '13:00'), ends: at(x.today, '14:00') }); } },
  'items.change: ticked by somebody else': { do: (x) => change(x.maya, x.got.milk!, { data: { done: new Date().toISOString() } }) },
  'items.change: into a space': { do: (x) => change(x.maya, x.got.lunch!, { space: x.ids.home }) },
  'items.change: out of a space again': { do: (x) => change(x.maya, x.got.lunch!, { space: 'me' }) },
  'items.change: a birthday': { do: (x) => change(x.maya, x.ids.nan, { data: { birthday: `1944-${on(x, 1).slice(5)}` } }) },
  'items.change: a place’s name': { do: (x) => change(x.maya, x.got.keswick!, { title: 'Keswick, by the lake' }) },
  'items.change: a note’s name': { do: (x) => change(x.maya, x.ids.note, { title: 'The boiler' }) },
  'items.change: into a folder': { do: (x) => change(x.maya, x.ids.note, { data: { folder: x.ids.folder }, links: [x.ids.folder] }) },
  'items.pin': { do: (x) => put(x.maya, `/items/${x.ids.note}/pin`, { on: true }) },
  'items.pin: off': { do: (x) => put(x.maya, `/items/${x.ids.note}/pin`, { on: false }) },
  'items.vote': { do: (x) => post(x.maya, `/items/${x.ids.vote}/vote`, { option: 'eight', yes: true }) },
  'items.settle': { do: async (x) => post(x.tom, `/items/${x.ids.vote}/settle`, { option: 'nine', version: (await item(x.tom, x.ids.vote)).version }) },
  'people.join': { do: async (x) => { const id = await make(x, 'granny', x.maya, { type: 'person', title: 'Granny', data: { address: '2 Mill Lane, Whitby' } }); await post(x.maya, `/people/${x.ids.nan}/join`, { with: id }); } },
  'items.remove': { do: async (x) => del(x.maya, `/items/${x.got.lunch}?version=${(await item(x.maya, x.got.lunch!)).version}`) },
  'items.remove: at home': { do: async (x) => del(x.tom, `/items/${x.got.milk}?version=${(await item(x.tom, x.got.milk!)).version}`) },
  'bin.restore': { do: (x) => post(x.maya, `/bin/${x.got.lunch}/restore`) },
  'journal.undo': { do: async (x) => { await change(x.maya, x.got.lunch!, { title: 'Lunch, moved' }); const { entries } = await x.maya.ok('journal.list', `/v2/journal?item=${x.got.lunch}`); await post(x.maya, `/journal/${entries.find((e) => e.undo)!.id}/undo`); } },
  'bin.remove': { do: async (x) => { const id = await make(x, 'gone', x.maya, task('Not this', x.today)); await del(x.maya, `/items/${id}?version=1`); await del(x.maya, `/bin/${id}`); } },
  'bin.empty': { do: async (x) => { const id = await make(x, 'gone', x.maya, task('Nor this', x.today)); await del(x.maya, `/items/${id}?version=1`); await post(x.maya, '/bin/empty', { before: new Date().toISOString() }); } },
};
/** Files, spaces, plans, and what they've chosen. */
const FILES: Ways = {
  'file.start': { of: 'file.finish' }, 'file.part': { of: 'file.finish' },
  'file.finish': { do: async (x) => { const f = await x.tom.file('Rota.txt', 'text/plain', new TextEncoder().encode('Monday: Tom'), { space: x.ids.home }); x.got.rota = f.id; await watch(x, f.id); } },
  'file.finish: in place of one': { do: async (x) => { const { upload } = await x.tom.ok('file.start', '/v2/files', { method: 'POST', body: { name: 'Rota.txt', size: 15, mime: 'text/plain', space: x.ids.home, replaces: x.got.rota } }), id = encodeURIComponent(upload), { etag } = await x.tom.ok('file.part', `/v2/files/${id}/parts/1`, { method: 'PUT', body: new TextEncoder().encode('Monday: no one.') }); await post(x.tom, `/files/${id}/finish`, { etags: [etag] }); } },
  'file.back': { do: async (x) => { const { versions } = await x.tom.ok('file.versions', `/v2/files/${x.got.rota}/versions`); await post(x.tom, `/files/${x.got.rota}/versions/${versions.at(-1)!.id}/restore`); } },
  'file.copy': { do: (x) => post(x.maya, `/files/${x.got.rota}/copy`, { space: 'me' }) },
  'versions.empty': { do: (x) => post(x.tom, '/versions/empty', { before: new Date().toISOString() }) },
  'photo.put': { do: (x) => put(x.maya, '/photos/me', x.jpeg) },
  'photo.put: a friend’s': { do: (x) => put(x.jo, '/photos/me', Uint8Array.from([...x.jpeg, 1])) },
  'photo.remove': { do: (x) => del(x.maya, '/photos/me') },

  /* ---- spaces ---- */
  'spaces.make': { do: async (x) => { x.got.space = (await x.maya.ok('spaces.make', '/v2/spaces', { method: 'POST', body: { name: 'Book club', kind: 'group' } })).space.id; } },
  'spaces.member': { do: (x) => put(x.maya, `/spaces/${x.got.space}/members/${x.tom.account}`, { role: 'edit' }) },
  'spaces.member: only to look': { do: (x) => put(x.maya, `/spaces/${x.got.space}/members/${x.tom.account}`, { role: 'view' }) },
  'spaces.change': { do: (x) => patch(x.maya, `/spaces/${x.ids.home}`, { version: 0, name: 'Home' }).catch(async () => { const { spaces } = await x.maya.ok('spaces.list', '/v2/spaces'); await patch(x.maya, `/spaces/${x.ids.home}`, { version: spaces.find((s) => s.id === x.ids.home)!.version, name: 'Our home' }); }) },
  'spaces.leave': { do: (x) => del(x.tom, `/spaces/${x.got.space}/members/${x.tom.account}`) },
  'spaces.leave: taken out of one with things in it': { do: async (x) => { await x.w.also(['people.get', `/v2/people/${x.tom.account}`]); await del(x.maya, `/spaces/${x.ids.club}/members/${x.tom.account}`); } },
  'spaces.member: back in': { do: (x) => put(x.maya, `/spaces/${x.ids.club}/members/${x.tom.account}`, { role: 'edit' }) },
  'spaces.enter': { of: 'invite.accept' }, 'spaces.remove': { do: (x) => del(x.maya, `/spaces/${x.got.space}`) },

  /* ---- what's put forward ---- */
  'plans.make': { do: async (x) => { x.got.plan = await plan(x.maya, { title: 'A walk in Whitby', steps: [{ id: 'a', do: 'create', say: 'Add a walk', item: { type: 'event', title: 'Walk in Whitby', starts: at(on(x, 1), '15:00'), ends: at(on(x, 1), '16:00'), data: { zone: ZONE } } }] }); } },
  'plans.approve': { do: (x) => post(x.maya, `/plans/${x.got.plan}/approve`) },
  'plans.undo': { do: (x) => post(x.maya, `/plans/${x.got.plan}/undo`) },
  'plans.dismiss': { do: async (x) => post(x.maya, `/plans/${await plan(x.maya, { title: 'Another walk', steps: [{ id: 'a', do: 'create', say: 'Add a walk', item: task('Walk again', x.today) }] })}/dismiss`) },
  'plans.wish': { do: async (x) => { const r = await x.maya.ok('plans.wish', '/v2/plans/wish', { method: 'POST', body: { title: 'Fit in a swim', things: [{ title: 'Swim', type: 'event', minutes: 45, from: on(x, 1), to: on(x, 3) }] } }), o = r.offers[0]!; x.got.wish = r.plan!.id; x.got.step = o.key; x.got.other = o.times[1]!.start; } },
  'plans.move': { do: (x) => post(x.maya, `/plans/${x.got.wish}/move`, { step: x.got.step, start: x.got.other }) },
  'plans.yes': { do: async (x) => { x.got.said = await itsPlan(x, 'Ring Ann'); await x.inside('plans.yes', x.maya, { body: { id: x.got.said, how: 'once' } }, PASSED); } },
  'plans.back': { do: (x) => x.inside('plans.back', x.maya, { body: { id: x.got.said! } }, PASSED) },
  'plans.shown': { do: async (x) => { x.got.said = await itsPlan(x, 'Ring Jo'); await x.inside('plans.shown', x.maya, { body: { id: x.got.said, how: 'form' } }, PASSED); } },
  'plans.no': { do: (x) => x.inside('plans.no', x.maya, { body: { id: x.got.said! } }, PASSED) },
  'plans.keep': { do: async (x) => x.inside('plans.keep', x.maya, { body: { id: await itsPlan(x, 'Ring Ben'), how: 'once' } }, PASSED) },
  'plans.clashes': { no: READS },
  'journal.say': { do: (x) => x.inside('journal.say', x.maya, { body: { entries: [{ space: x.maya.account, say: 'Turned something on' }] } }) },

  /* ---- what they've chosen ---- */
  'rules.set': { do: (x) => put(x.maya, '/rules/birthdays', { mode: 'suggest' }) },
  'rules.run': { do: async (x) => { await make(x, 'ann', x.maya, { type: 'person', title: 'Ann Lind', data: { birthday: `1944-${on(x, 1).slice(5)}` } }); const r = await x.inside('rules.run', x.maya); if (!r.suggested) throw new Error('It suggested nothing.'); } },
  'rules.run: again': { do: (x) => x.inside('rules.run', x.maya) },
  'rules.move': { no: OLDER },
  'weather.choose': { do: (x) => patch(x.maya, '/weather/choices', { rain: ['home'], outings: ['walk'] }) },
  'weather.bring': { do: (x) => post(x.maya, '/weather/notices/bring', { yes: false }) },
  'weather.notices': { do: (x) => x.inside('weather.notices', x.maya, { body: { told: [], rain: true } }) },
  'weather.ahead': { no: 'It only fetches the forecast early. What’s in the sky moves by the clock, and those answers have a time of their own.' },
  'likes.set': { do: (x) => put(x.maya, '/likes', { before: '09:00', room: 30 }) },
  'likes.add': { do: async (x) => { x.got.like = (await x.maya.ok('likes.add', '/v2/likes', { method: 'POST', body: { say: 'I like a quiet Sunday' } })).id; } },
  'likes.change': { do: (x) => patch(x.maya, `/likes/${x.got.like}`, { say: 'I like a quiet Sunday morning' }) },
  'likes.remove': { do: (x) => del(x.maya, `/likes/${x.got.like}`) },
  'likes.suggest': { no: 'What’s suggested is only on How I like things, which always asks.' }, 'likes.answer': { no: 'What’s suggested is only on How I like things, which always asks.' },
};
/** Training. */
const TRAINING: Ways = {
  'fitness.set': { do: async (x) => { const { version } = await x.maya.ok('fitness.get', '/v2/fitness'); await patch(x.maya, '/fitness', { version, settings: { days: [45, 60, 0, 60, 0, 150, 90], level: 'regular', plan: { is: 'rhythm', since: x.today } } }); }, still: 1500 },
  'fitness.number.set': { do: (x) => put(x.maya, `/fitness/numbers/ftp/${on(x, -20)}`, { value: 220 }), still: 1500 },
  'fitness.add': { do: async (x) => { x.got.recorded = (await x.maya.ok('fitness.add', '/v2/fitness/files?name=one.fit', { method: 'POST', body: fit(ridden(Date.parse(at(on(x, -5), '09:00')), { name: 'Ferry loop' })) })).added[0]!; }, still: 1500 },
  'fitness.change': { do: async (x) => { await x.w.also(['fitness.activity', `/v2/fitness/activities/${x.got.recorded}`], ['fitness.after', `/v2/fitness/activities/${x.got.recorded}/after`]); const activity = await x.maya.ok('fitness.activity', `/v2/fitness/activities/${x.got.recorded}`); await patch(x.maya, `/fitness/activities/${x.got.recorded}`, { version: activity.version, title: 'Ferry loop and home', effort: 7, notes: 'Windy' }); }, still: 1500 },
  'share.set': { do: (x) => put(x.maya, `/fitness/activities/${x.got.recorded}/shares/${x.ids.home}`, { words: 'Windy.' }) },
  'share.kudos': { do: (x) => put(x.tom, `/spaces/${x.ids.home}/outings/${x.got.recorded}/kudos`, { on: true }) },
  'share.say': { do: async (x) => { const r = await x.tom.ok('share.say', `/v2/spaces/${x.ids.home}/outings/${x.got.recorded}/words`, { method: 'POST', body: { text: 'Well done' } }) as { words: { id: string }[] }; x.got.word = r.words.at(-1)!.id; } },
  'share.unsay': { do: (x) => del(x.tom, `/spaces/${x.ids.home}/outings/${x.got.recorded}/words/${x.got.word}`) },
  'share.board.set': { do: (x) => put(x.maya, `/spaces/${x.ids.home}/board`, { on: true }) },
  'share.remove': { do: (x) => del(x.maya, `/fitness/activities/${x.got.recorded}/shares/${x.ids.home}`) },
  'fitness.join': { do: async (x) => { const more = (await x.maya.ok('fitness.add', '/v2/fitness/files?name=half.fit', { method: 'POST', body: fit(ridden(Date.parse(at(on(x, -5), '12:00')), { name: 'And back' })) })).added[0]!; await post(x.maya, `/fitness/activities/${x.got.recorded}/join`, { other: more }); }, still: 1500 },
  'fitness.part': { do: async (x) => { const activity = await x.maya.ok('fitness.activity', `/v2/fitness/activities/${x.got.recorded}`), s = activity.sources.at(-1)! as unknown as { source: string; ref: string }; await post(x.maya, `/fitness/activities/${x.got.recorded}/part`, { source: s.source, ref: s.ref }); }, still: 1500 },
  'fitness.night': { do: (x) => put(x.maya, `/fitness/nights/${x.today}`, { hrv: 61, rest: 52, minutes: 430 }), still: 1500 },
  'fitness.check': { do: (x) => put(x.maya, `/fitness/checks/${x.today}`, { sleep: 2, legs: 1, mood: 2 }), still: 1500 },
  'session.add': { do: async (x) => { const r = await x.maya.ok('session.add', '/v2/fitness/sessions', { method: 'POST', body: { day: on(x, 3), workout: 'recovery-45' } }) as { session: { id: string } }; x.got.session = r.session.id; }, still: 1500 },
  'session.change': { do: async (x) => { await x.w.also(['session.get', `/v2/fitness/sessions/${x.got.session}`]); const { session } = await x.maya.ok('session.get', `/v2/fitness/sessions/${x.got.session}`); await patch(x.maya, `/fitness/sessions/${x.got.session}`, { version: session.version, workout: 'vo2-5x4' }); }, still: 1500 },
  'fitness.move': { do: (x) => post(x.maya, `/fitness/sessions/${x.got.session}/move`, { starts: at(on(x, 4), '10:00') }), still: 1500 },
  // (one put in today, as whether the plan has one of its own turns on which day of the week it is)
  'session.went': { do: async (x) => { const { session } = await x.maya.ok('session.add', '/v2/fitness/sessions', { method: 'POST', body: { day: x.today, workout: 'recovery-45' } }); const { sessions } = await x.maya.ok('plan.get', `/v2/fitness/plan?from=${x.today}&to=${on(x, 1)}`), s = sessions.find((y) => y.id === session.id)!; await put(x.maya, `/fitness/sessions/${s.id}/went`, { completion: 'reduced', reason: 'time', effort: 5, revision: (s as unknown as { revision: number }).revision }); }, still: 1500 },
  'workouts.set': { do: (x) => put(x.maya, '/fitness/workouts/wko_mine', { ...workoutById('endurance-90'), id: 'wko_mine', name: 'My own hour' }) },
  'workouts.remove': { do: (x) => del(x.maya, '/fitness/workouts/wko_mine') },
  'workouts.read': { no: READS }, 'plan.preview': { no: READS }, 'season.try': { no: READS },
  'goals.set': { do: (x) => put(x.maya, '/fitness/goals/gol_far', { kind: 'distance', sport: 'ride', value: 100000, per: 'week' }) },
  'goals.remove': { do: (x) => del(x.maya, '/fitness/goals/gol_far') },
  'races.set': { do: (x) => put(x.maya, '/fitness/races/rac_hills', { revision: 0, name: 'Hills of the north', kind: 'sportive', day: on(x, 60), matters: 'main' }), still: 1500 },
  'races.remove': { do: (x) => del(x.maya, '/fitness/races/rac_hills'), still: 1500 },
  'breaks.set': { do: (x) => put(x.maya, '/fitness/breaks/brk_away', { revision: 0, kind: 'away', from: on(x, 8), to: on(x, 12) }), still: 1500 },
  'breaks.remove': { do: (x) => del(x.maya, '/fitness/breaks/brk_away'), still: 1500 },
  'gear.set': { do: (x) => put(x.maya, '/fitness/gear/ger_bike', { kind: 'bike', name: 'The blue one', weight: 9 }) },
  'gear.remove': { do: (x) => del(x.maya, '/fitness/gear/ger_bike') },
  'fitness.nights.apply': { do: (x) => x.inside('fitness.nights.apply', x.maya, { body: { connector: 'garmin', nights: [{ day: on(x, -1), source: 'garmin', hrv: 58, rest: 50, minutes: 400 }] } }, { via: 'connector' }), still: 1500 },
  'fitness.heart.apply': { do: (x) => x.inside('fitness.heart.apply', x.maya, { body: { connector: 'garmin', days: [{ day: x.today, beats: [[60, 61], [61, 65]] as never, hrv: [[60, 55]] as never }] } }, { via: 'connector' }) },
  'fitness.heart.forget': { do: (x) => del(x.maya, '/fitness/heart') },
  'fitness.tick': { do: (x) => x.inside('fitness.tick', x.maya) },
  'fitness.sources.again': { do: (x) => post(x.maya, '/fitness/sources/garmin/again') },
  'fitness.send': { do: async (x) => { x.got.sent = (await x.maya.ok('fitness.add', '/v2/fitness/files?name=two.fit', { method: 'POST', body: fit(ridden(Date.parse(at(on(x, -6), '15:00')), { name: 'To the lake' })) })).added[0]!; await x.w.also(['fitness.activity', `/v2/fitness/activities/${x.got.sent}`]); await post(x.maya, `/fitness/activities/${x.got.sent}/send`, { to: 'strava' }); }, still: 1500 },
  'fitness.wanted': { do: (x) => x.inside('fitness.wanted', x.maya, { body: { connector: 'strava', limit: 5 } }) },
  'fitness.wanted: nothing more': { do: (x) => x.inside('fitness.wanted', x.maya, { body: { connector: 'strava', limit: 5 } }) },
  'fitness.passed': { do: (x) => x.inside('fitness.passed', x.maya, { body: { connector: 'strava', item: x.got.sent!, did: 'send', ok: true, to: '4471' } }) },
  'fitness.ingest': { no: 'It’s fitness.add for a file another service has, by the same way in, and touches where that does.' },
};
/** Astra, and who they are to one another. */
const PEOPLE: Ways = {
  'astra.keep': { do: (x) => put(x.maya, '/astra/kept/garage', { version: 0, body: { kit: [0, 0, 0, 0, 0, 0, 0, 0], style: {}, psi: 0, bike: 8, position: 'hoods', slots: [null, null, null] } }) },
  'astra.time': { do: (x) => put(x.maya, '/astra/times/lake', { seconds: 1800, trace: Array.from({ length: 41 }, (_, i) => [450 * i, Math.round(astraCourses['lake']! * i / 40)]), scope: 'friends' }) },
  'astra.time.share': { do: (x) => patch(x.maya, '/astra/times/lake', { scope: 'me' }) },
  'astra.time.drop': { do: (x) => del(x.maya, '/astra/times/lake') },
  'astra.event.make': { do: async (x) => { x.got.event = (await x.maya.ok('astra.event.make', '/v2/astra/events', { method: 'POST', body: { title: 'Sunday hill', kind: 'hill', course: 'summit8', starts: at(on(x, 1), '10:00'), space: x.ids.club } })).id; } },
  'astra.event.enter': { do: (x) => put(x.tom, `/astra/events/${x.got.event}/me`, { team: 1 }) },
  'astra.event.leave': { do: (x) => del(x.tom, `/astra/events/${x.got.event}/me`) },
  'astra.event.cancel': { do: (x) => del(x.maya, `/astra/events/${x.got.event}`) },
  'astra.base': { do: (x) => put(x.maya, `/astra/bases/${x.ids.club}`, { cafe: 7 }) },
  'astra.event.captain': { do: async (x) => { x.got.team = (await x.maya.ok('astra.event.make', '/v2/astra/events', { method: 'POST', body: { title: 'Four rounds', kind: 'series', course: 'lake', starts: at(on(x, 2), '10:00'), space: x.ids.club } })).id; await put(x.tom, `/astra/events/${x.got.team}/me`, { team: 1 }); await put(x.maya, `/astra/events/${x.got.team}/captains/1`, { account: x.tom.account }); } },
  'astra.event.plan': { do: (x) => put(x.tom, `/astra/events/${x.got.team}/plan`, { plan: 'sprint' }) },
  // (his name's on it from here on, which is changed below)
  'astra.event.make: by somebody else at home': { do: (x) => post(x.tom, '/astra/events', { title: 'Tom’s hill', kind: 'hill', course: 'summit8', starts: at(on(x, 3), '10:00'), space: x.ids.home }) },
  'astra.event.rule': { no: 'It’s for a ride that’s been, and only on that event’s own page, which always asks.' }, 'astra.progress': { no: 'How far everyone is, while they ride: only on that event’s own page, which always asks.' },
  'astra.road.keep': { do: (x) => put(x.maya, '/astra/road?version=0', new Uint8Array(gzipSync(JSON.stringify({ line: Array.from({ length: 20 }, (_, i) => [i * 10, 4, 0]), flat: false })))) },
  'astra.road.drop': { do: (x) => del(x.maya, '/astra/road?version=1') },
  'astra.next.send': { do: async (x) => { await put(x.maya, '/astra/next', { route: 'summit8', dir: 1 }); } }, 'astra.next.take': { do: async (x) => { const { next } = await x.maya.ok('astra.next', '/v2/astra/next'); await del(x.maya, `/astra/next/${next!.id}`); } },
  'astra.open': { do: (x) => post(x.ben, '/astra/open') }, 'astra.new': { of: 'astra.open' },

  /* ---- who they are to one another ---- */
  'me.change': { do: (x) => patch(x.tom, '/me', { name: 'Tomás Reyes' }) },
  'me.change: a friend’s name': { do: (x) => patch(x.jo, '/me', { name: 'Joanna Reyes' }) },
  'me.change: where home is': { do: (x) => patch(x.maya, '/me', { home: { label: 'Whitby', lat: 54.49, lon: -.61 } }) },
  'me.change: where they are': { do: (x) => patch(x.maya, '/me', { zone: 'Europe/Paris' }) },
  'me.change: back again': { do: (x) => patch(x.maya, '/me', { zone: ZONE, home: HOME }) },
  'me.change: what Day shows': { do: (x) => patch(x.maya, '/me', { day: { off: ['birthdays', 'training'], order: ['money'] } }) },
  'me.change: units': { do: (x) => patch(x.maya, '/me', { units: { temp: 'c', speed: 'kmh', rain: 'mm', distance: 'km', pressure: 'hpa' }, pinned: ['money', 'files'] }) },
  'me.change: what it says itself': { do: (x) => patch(x.maya, '/me', { off: ['weather'], quiet: '22:00-07:00', theme: 'dark' }) },
  'invite.accept': { do: async (x) => { const { code } = await x.maya.ok('invite.make', '/v2/invites', { method: 'POST', body: { role: 'member', space: x.ids.club, spaceRole: 'view' } }); await post(x.jo, '/invites/accept', { code }); } },
  'invite.make': { of: 'invite.accept' }, 'invite.cancel': { no: 'Only the page about invitations has them, and it always asks.' }, 'invite.whose': { no: READS },
  'chat.block': { do: (x) => put(x.maya, `/chats/blocks/${x.ben.account}`) },
  'chat.unblock': { do: (x) => del(x.maya, `/chats/blocks/${x.ben.account}`) },
  'chat.ask': { do: (x) => post(x.tom, '/chats/asks', { account: x.maya.account }) },
  'chat.answer': { do: async (x) => { const { asks } = await x.maya.ok('chat.sync', '/v2/chats/sync'); await post(x.maya, `/chats/asks/${asks.find((a) => a.dir === 'in')!.id}`, { yes: true }); } },
  'chat.group': { do: (x) => post(x.maya, '/chats', { id: 'cht_walk', name: 'Saturday walk', people: [x.jo.account, x.ben.account], join: list(1, x.maya, x.jo, x.ben) }) },
  'chat.add': { do: (x) => put(x.maya, `/chats/cht_walk/people/${x.tom.account}`, { join: list(2, x.maya, x.jo, x.ben, x.tom) }) },
  'chat.out': { do: (x) => post(x.maya, `/chats/cht_walk/people/${x.jo.account}/out`, { join: list(3, x.maya, x.ben, x.tom) }) },
  'chat.ask: by somebody they don’t know yet': { do: (x) => post(x.jo, '/chats/asks', { account: x.tom.account }) },
  'chat.unask': { do: async (x) => { const { asks } = await x.jo.ok('chat.sync', '/v2/chats/sync'); await del(x.jo, `/chats/asks/${asks.find((a) => a.dir === 'out')!.id}`); } },
  'chat.end': { do: async (x) => { const { chats } = await x.ben.ok('chat.sync', '/v2/chats/sync'); await del(x.ben, `/chats/${chats.find((y) => y.kind === 'pair')!.id}`); } },
  'people.met': { of: 'chat.unblock' }, 'people.parted': { of: 'chat.block' }, 'chat.ties.told': { of: 'chat.block' }, 'keys.parted': { of: 'chat.block' },
  'chat.start': { of: 'chat.ask' }, 'chat.enter': { of: 'me.change' }, 'chat.pair': { no: 'It’s how an invitation from a friend begins, which was tried as the household was made.' },
  'people.role': { do: (x) => put(x.maya, `/owner/people/${x.ada.account}/role`, { role: 'member' }) },
};
/** What else is connected, and where files are kept. */
const CONNECTED: Ways = {
  'connections.start': { do: async (x) => { await post(x.maya, '/connections/calendar-link/start', { fields: { url: 'https://darts.example/all.ics' } }); await settled(x); }, still: 2500 },
  'connections.set': { do: async (x) => patch(x.maya, `/connections/${encodeURIComponent(await darts(x))}`, { paused: true }) },
  'connections.set: on again': { do: async (x) => { x.fixtures.titles.push('Darts, away'); await patch(x.maya, `/connections/${encodeURIComponent(await darts(x))}`, { paused: false }); await patch(x.maya, `/connections/${encodeURIComponent(await darts(x))}`, { sync: true }); await settled(x); }, still: 2500 },
  'connections.set: nothing new there': { do: async (x) => { await patch(x.maya, `/connections/${encodeURIComponent(await darts(x))}`, { sync: true }); await settled(x); }, still: 2500 },
  // (looked at by itself, as nobody's opened it for a day: what's there is as it was)
  'live.sync: a calendar that was behind': { do: async (x) => { await (await x.s.db('live')).prepare("UPDATE connections SET last = last - 864e5, next = NULL WHERE id LIKE 'calendar-link~%'").run(); await x.inside('live.sync', x.maya); await wait(1500); await settled(x); }, still: 4000 },
  'connections.end': { do: async (x) => del(x.maya, `/connections/${encodeURIComponent(await darts(x))}?keep=0`), still: 1500 },
  'connections.start: a health app': { do: async (x) => { const r = await post(x.maya, '/connections/apple-health/start', { fields: {} }) as { key?: string }; if (!r.key) throw new Error(`No key: ${JSON.stringify(r).slice(0, 200)}`); x.got.health = r.key; } },
  'connections.send': { do: async (x) => { const r = await fetch(`${x.s.url}/v2/in/apple-health`, { method: 'POST', headers: { authorization: `Bearer ${x.got.health}`, 'content-type': 'application/json' }, body: JSON.stringify({ nights: [{ day: on(x, -2), hrv: 64, rest: 51, minutes: 420 }], hrv: [{ at: at(on(x, -1), '08:05'), value: 58 }] }) }); if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`); }, still: 1500 },
  'connections.give': { no: 'It hands something to another service, and nothing here changes with it but the time that service was last asked, on a page that always asks.' },
  'item.apply': { do: async (x) => { const r = await x.inside('item.apply', x.maya, { body: { connector: 'google', gone: [], whole: false, items: [{ ref: 'e1', type: 'event', title: 'Eye test', starts: at(on(x, 1), '11:00'), ends: at(on(x, 1), '11:30'), data: {} }] } }, { via: 'connector' }); if (r.added !== 1) throw new Error('It wasn’t added.'); x.got.eye = (await x.maya.ok('items.list', '/v2/items?type=event&limit=100')).items.find((i) => i.title === 'Eye test')!.id; await watch(x, x.got.eye); } },
  'item.apply: the same again': { do: (x) => x.inside('item.apply', x.maya, { body: { connector: 'google', gone: [], whole: false, items: [{ ref: 'e1', type: 'event', title: 'Eye test', starts: at(on(x, 1), '11:00'), ends: at(on(x, 1), '11:30'), data: {} }] } }, { via: 'connector' }) },
  'outbox.take': { do: async (x) => { await change(x.maya, x.got.eye!, { title: 'Eye test, with Ann' }); await x.inside('outbox.take', x.maya, { body: { connector: 'google', limit: 20 } }); } },
  'outbox.done': { do: async (x) => { await change(x.maya, x.got.eye!, { title: 'Eye test, with Ben' }); const { changes } = await x.inside('outbox.take', x.maya, { body: { connector: 'google', limit: 20 } }); for (const o of changes) await x.inside('outbox.done', x.maya, { body: { id: o.id, ok: true, ref: 'e1' } }); } },
  'source.end': { do: (x) => x.inside('source.end', x.maya, { body: { connector: 'google', keep: false } }, { via: 'connector' }) },
  'source.hand': { no: OLDER }, 'source.move': { no: OLDER }, 'source.back': { no: OLDER }, 'source.mark': { no: OLDER }, 'source.missing': { no: OLDER }, 'source.carry': { no: OLDER }, 'carry.run': { no: OLDER },
  'import.file': { do: (x) => post(x.maya, '/import', { name: 'club.ics', save: true, text: `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:one@club.example\r\nSUMMARY:Quiz night\r\nDTSTART:${on(x, 1).replaceAll('-', '')}T190000Z\r\nDTEND:${on(x, 1).replaceAll('-', '')}T210000Z\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n` }) },
  'asked.told': { do: (x) => x.inside('asked.told', x.maya, { body: { items: [{ id: x.ids.dinner, due: Date.now() }] } }) },
  'live.sync': { do: (x) => x.inside('live.sync', x.maya), still: 2500 },
  'live.tell': { no: 'It’s the note itself.' },

  /* ---- where files are kept ---- */
  'drive.on': { do: (x) => x.inside('drive.on', x.maya, { body: { who: 'maya@okafor.example' } }) },
  'drive.next': { do: (x) => x.inside('drive.next', x.maya) },
  'drive.told': { do: (x) => x.inside('drive.told', x.maya, { body: { folder: 'one', older: 'two', used: 5e9, most: 15e9 } }) },
  'drive.told: the same again': { do: (x) => x.inside('drive.told', x.maya, { body: { folder: 'one', older: 'two', used: 5e9, most: 15e9 } }) },
  'drive.did': { do: async (x) => {
    const bytes = new TextEncoder().encode('The boat, and who has the key'); await x.maya.file('Boat.txt', 'text/plain', bytes); const db = await x.s.db('core'), me = x.maya.account; await db.batch([db.prepare('UPDATE drives SET after = 0 WHERE account = ?1').bind(me), db.prepare('UPDATE stored SET made = made - 2592000000 WHERE account = ?1').bind(me)]);
    const { job } = await x.inside('drive.next', x.maya); if (job.do !== 'send') throw new Error(`There’s nothing to send: ${job.do}`); const { ok } = await x.inside('drive.did', x.maya, { body: { did: 'sent', key: job.key, file: 'theirs1', md5: createHash('md5').update(bytes).digest('hex'), size: job.size, who: 'maya@okafor.example', name: job.name, old: job.old } }); if (!ok) throw new Error('It wasn’t taken.');
  } },
  'drive.set': { do: (x) => put(x.maya, '/drive', { do: 'stop' }) },
  'drive.off': { do: (x) => x.inside('drive.off', x.maya) },
  'drive.tend': { do: (x) => x.inside('drive.tend', x.maya), still: 1500 },
  'drive.leave': { of: 'me.delete' },
};
/** Money, jobs, mail, and what ends something, last. */
const MAIL: Ways = {
  'money.import': { do: (x) => post(x.maya, '/money/import', { account: 'Joint', save: true, text: `Date,Description,Amount,Balance\n${on(x, -2).split('-').reverse().join('/')},"Hardware shop",-12.50,1000.00\n` }) },
  'money.plan': { do: (x) => put(x.maya, '/money/plan', { goal: 5000000, adding: 20000, evening: true }) },
  'money.past.keep': { no: 'It ties a bill to payments in a statement, which only Money’s pages have, and those always ask.' },
  'money.tally': { no: READS },

  /* ---- jobs an assistant does ---- */
  'jobs.set': { do: (x) => put(x.maya, '/jobs/job_week', { name: 'Plan my week', say: 'Look at my week and suggest a ride.', days: [7], at: '18:00' }) },
  'jobs.end': { do: (x) => del(x.maya, '/jobs/job_week') },
  ...Object.fromEntries(['jobs.answer', 'jobs.give', 'jobs.given', 'jobs.suggest', 'jobs.start', 'jobs.finish', 'jobs.now', 'jobs.stop', 'jobs.back', 'jobs.due'].map((n) => [n, { no: 'Jobs are only on their own page, which always asks. What one puts forward is a plan, and is said as one.' }])),
  /* ---- routes to ride ---- */
  ...Object.fromEntries(['routes.along', 'routes.plan', 'routes.find', 'routes.sky', 'routes.said'].map((n) => [n, { no: READS }])),

  /* ---- mail ---- */
  'mail.ingest': { do: async (x) => { await x.s.deliver('ada@lind.example', await address(x), eml('Ada Lind <ada@lind.example>', 'Whitby', 'Shall we go to Whitby?')); await until(x, 'Whitby'); }, still: 1500 },
  'mail.change': { do: async (x) => { x.got.thread = (await until(x, 'Whitby')).id; await x.w.also(['mail.thread', `/v2/mail/threads/${x.got.thread}`]); await patch(x.maya, `/mail/threads/${x.got.thread}`, { unread: false, flag: true }); } },
  'mail.change: put away': { do: (x) => patch(x.maya, `/mail/threads/${x.got.thread}`, { box: 'archive' }) },
  'mail.change: back': { do: (x) => patch(x.maya, `/mail/threads/${x.got.thread}`, { box: 'inbox' }) },
  'mail.read': { do: (x) => post(x.maya, '/mail/read', { until: new Date().toISOString() }) },
  'mail.sender': { do: (x) => put(x.maya, '/mail/senders', { address: 'ada@lind.example', known: true, sort: 'people' }) },
  'mail.settings': { do: (x) => patch(x.maya, '/mail/settings', { signature: 'Maya' }) },
  'mail.address.make': { do: async (x) => { x.got.address = (await x.maya.ok('mail.address.make', '/v2/mail/addresses/home', { method: 'POST', body: { name: 'maya.lind' } })).address; } },
  'mail.address.set': { do: (x) => patch(x.maya, '/mail/addresses', { address: x.got.address!, name: 'Maya', signature: 'M.' }) },
  'mail.address.remove': { do: (x) => post(x.maya, '/mail/addresses/home/remove', { address: x.got.address! }) },
  'mail.draft': { do: async (x) => { await put(x.maya, '/mail/drafts/msg_draft1', { to: ['ada@lind.example'], subject: 'Whitby', text: 'Yes' }); } },
  'mail.draft.remove': { do: (x) => del(x.maya, '/mail/drafts/msg_draft1') },
  'mail.send': { do: async (x) => { await post(x.maya, '/mail/send', { to: ['ada@lind.example'], subject: 'Re: Whitby', text: 'Yes, at ten.' }); }, still: 1500 },
  'mail.unsend': { do: async (x) => { const r = await post(x.maya, '/mail/send', { to: ['ada@lind.example'], subject: 'Re: Keswick', text: 'Or eleven?' }) as unknown as { id: string }; await post(x.maya, `/mail/messages/${r.id}/unsend`); } },
  'mail.send: gone': { do: async (x) => { await post(x.maya, '/mail/send', { to: ['ada@lind.example'], subject: 'Whitby at ten', text: 'See you there.' }); await wait(12_000); }, still: 2500 },
  'mail.sent': { of: 'mail.send: gone' },
  'mail.erase': { do: async (x) => { await patch(x.maya, `/mail/threads/${x.got.thread}`, { box: 'bin' }); await del(x.maya, `/mail/threads/${x.got.thread}`); } },
  'mail.empty': { do: (x) => post(x.maya, '/mail/empty', { box: 'bin', until: new Date().toISOString() }) },
  'mail.box': { do: (x) => x.inside('mail.box', x.maya, { params: { id: 'gmail' }, body: { address: 'maya@okafor.example', name: 'Maya', state: 'on', host: 'gmail.com' } }) },
  'mail.box: signed out': { do: (x) => x.inside('mail.box', x.maya, { params: { id: 'gmail' }, body: { address: 'maya@okafor.example', name: 'Maya', state: 'signed-out', host: 'gmail.com' } }) },
  'mail.give': { do: (x) => put(x.maya, `/owner/mail/${x.jo.account}`, { mail: true }) },
  'mail.attach': { no: 'A file waits by itself until its letter goes, and nothing that’s trusted has it before then.' }, 'mail.claim': { no: OLDER }, 'mail.unsubscribe': { no: 'It asks the sender to stop, and puts the letter away as mail.change does.' }, 'mail.stopped': { no: 'It’s how that asking went, and touches as mail.change does.' }, 'mail.wrong': { no: 'It takes back something found in a letter, which is taken out as any thing is.' },
  'mail.moved': { no: 'It writes to whoever was invited by letter, from a change that was said already.' }, 'mail.marked': { no: 'It’s for a mailbox elsewhere: what was marked here, now marked there. What’s shown was changed when they did it.' }, 'mail.seen': { no: 'It’s for a mailbox elsewhere, and touches as mail.change does.' },
  'mail.remove': { of: 'me.delete' }, 'mail.still': { no: READS }, 'mail.stands': { no: READS }, 'mail.titles': { no: READS }, 'mail.notice': { no: LETTER }, 'mail.cross': { no: OLDER }, 'mail.crossed': { no: OLDER }, 'coming.look': { no: READS },
  'coming.say': { no: 'It’s for somebody with no account, by a link in a letter. What they say is kept as a vote or an answer is, and touches the thing it’s about.' },

  /* ---- the last of it: these end something ---- */
  'people.remove': { do: (x) => del(x.maya, `/owner/people/${x.ben.account}`, { sure: true }) },
  'people.keep': { do: (x) => post(x.maya, `/owner/people/${x.ben.account}/keep`) },
  'me.delete': { do: (x) => del(x.tom, '/me', { sure: 'delete my account', now: true }), still: 2500 },
  'core.remove': { of: 'me.delete' }, 'chat.remove': { of: 'me.delete' }, 'live.remove': { of: 'me.delete' }, 'identity.gone': { of: 'me.delete' }, 'identity.remove': { of: 'me.delete' }, 'identity.due': { of: 'me.delete' }, 'me.keep': { of: 'people.keep' },
  'spaces.remove: with things in it': { do: (x) => del(x.maya, `/spaces/${x.ids.home}`) },
};
/** What no answer that's trusted has any of. */
const NEVER: Ways = {
  ...Object.fromEntries(['join.start', 'join.finish', 'signin.start', 'signin.finish', 'signin.gen1', 'signin.gen1.look', 'signin.qr.start', 'signin.qr.wait', 'signin.qr.answer', 'signin.code', 'signin.back', 'signin.stop', 'signout.others', 'signout', 'email.change', 'email.confirm', 'email.cancel', 'email.undo', 'passkey.start', 'passkey.finish', 'passkey.remove', 'keys.seal', 'keys.start', 'keys.replace', 'keys.join', 'keys.wrap', 'keys.unwrap', 'recover.start', 'recover.wait', 'recover.answer', 'recover.help', 'recover.refuse', 'recover.passkey', 'recover.finish', 'access.end', 'access.set', 'access.hold', 'access.more', 'access.notme', 'access.older', 'access.used', 'access.want', 'token.make', 'actor.resolve', 'app.grant', 'app.allow', 'people.end', 'people.help', 'live.end'].map((n) => [n, { no: SIGN_IN }])),
  ...Object.fromEntries(['report.make', 'report.close', 'assistants.set', 'people.uninvite', 'letter.read', 'letter.remove', 'letter.take', 'identity.help', 'contact.send', 'owner.retry', 'owner.drop', 'trouble.note', 'check.note', 'status.owners', 'status.out', 'core.stands'].map((n) => [n, { no: RUNS }])),
  ...Object.fromEntries(['older.agree', 'first.bring', 'identity.join', 'first.join', 'people.move', 'moves.begin', 'moves.go', 'moves.later', 'moves.start', 'moves.answer', 'moves.back', 'moves.run', 'left.send', 'left.seen', 'older.keep', 'chat.held', 'chat.bring', 'chat.home'].map((n) => [n, { no: OLDER }])),
  ...Object.fromEntries(['push.on', 'push.off', 'push.also', 'push.glance', 'push.glance.off', 'push.test', 'push.seen', 'morning.bring', 'morning.leave'].map((n) => [n, { no: PUSH }])), ...Object.fromEntries(['hooks.make', 'hooks.remove'].map((n) => [n, { no: 'It’s about what’s told to another service. Its own page always asks.' }])),
  ...Object.fromEntries(['titles', 'photo.some', 'chat.still', 'chat.stands', 'chat.find', 'chat.link.read'].map((n) => [n, { no: READS }])),
  ...Object.fromEntries(['chat.set', 'chat.say', 'chat.edit', 'chat.back', 'chat.hide', 'chat.mark', 'chat.read', 'chat.here', 'chat.mine', 'chat.fade', 'chat.file.put', 'chat.file.once', 'chat.later.put', 'chat.later.drop', 'chat.link', 'chat.change', 'chat.picture', 'chat.report', 'chat.report.done', 'chat.keep'].map((n) => [n, { no: CHAT }])),
};
/** Each is tried in a household of its own, by a file of its own, so that none takes long. */
export const PIECES = { THINGS, FILES, TRAINING, PEOPLE, CONNECTED, MAIL };
export const WAYS: Ways = { ...THINGS, ...FILES, ...TRAINING, ...PEOPLE, ...CONNECTED, ...MAIL, ...NEVER };
/** What InFlite does by itself with nothing to do: no answer's different, and so nothing may be said. */
export const BY_ITSELF = ['item.apply: the same again', 'live.sync', 'live.sync: a calendar that was behind', 'drive.told: the same again', 'drive.next', 'drive.tend', 'rules.run: again', 'fitness.tick', 'fitness.wanted: nothing more'];
/* ---- what those need ---- */
/** A group's list, as it's locked for whoever's in it: nothing here opens one. */
const list = (n: number, ...who: Someone[]) => ({ id: `msg_list${n}`, n, key: 'E'.repeat(87), body: 'AAAA', wraps: Object.fromEntries(who.map((w) => [w.account, 'AAAA'])) });
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const eml = (from: string, subject: string, text: string) => `From: ${from}\r\nTo: maya@inflite.ai\r\nSubject: ${subject}\r\nDate: ${new Date().toUTCString()}\r\nMessage-ID: <${crypto.randomUUID()}@says.example>\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${text}\r\n`;
const address = async (x: World) => (await x.maya.ok('mail.addresses', '/v2/mail/addresses')).addresses[0]!.address;
/** The conversation by this subject, once it's come. */
async function until(x: World, subject: string) { for (let i = 0; i < 60; i++) { const t = (await x.maya.ok('mail.list', '/v2/mail/threads')).threads.find((y) => y.subject === subject); if (t) return t; await wait(250); } throw new Error(`${subject} never came.`); }
const darts = async (x: World) => (await x.maya.ok('connections.list', '/v2/connections')).connections.find((c) => c.id.startsWith('calendar-link~') && /darts/i.test(JSON.stringify(c)))!.id;
/** Until what's connected has finished looking. */
async function settled(x: World) { for (let i = 0; i < 60; i++) { const { connections } = await x.maya.ok('connections.list', '/v2/connections'); if (!connections.some((c) => (c as { syncing?: boolean }).syncing)) return; await wait(250); } }
