// Astra's part of the contract: the virtual roads, and riding them with others. What's kept is checked by its own rules
// (packages/astra/rules), and everything a race turns on is decided here, never on a device.
import { z } from 'zod';
import { Id, Instant, SpaceId } from './items.ts';
import { route } from './route.ts';

const O = z.object, S = z.string, none = O({ ok: z.literal(true) }), idP = O({ id: Id }), flag = z.enum(['0', '1']).transform((v) => v === '1');
const core = { service: 'core', access: 'member' } as const, live = { service: 'live', access: 'member' } as const, see = 'rides:read' as const, save = 'rides:write' as const;

export const AstraCourse = S().min(1).max(40);
export const AstraKept = z.enum(['garage', 'career']);
export type AstraKept = z.infer<typeof AstraKept>;
export const AstraKind = z.enum(['group', 'race', 'team', 'relay', 'tt', 'hill', 'crit', 'track', 'endurance', 'series', 'qualifier']);
export type AstraKind = z.infer<typeof AstraKind>;
export const AstraEvent = O({ id: Id, title: S(), kind: AstraKind, course: AstraCourse, starts: Instant, space: S().nullable(), host: O({ account: Id, name: S() }), mine: z.boolean(), entered: z.union([z.literal(1), z.literal(2)]).nullable().describe('the team you’re in'), riders: z.int(), series: Id.optional(), round: z.int().optional() });
export type AstraEvent = z.infer<typeof AstraEvent>;
export const AstraEntry = O({ account: Id, name: S(), me: z.boolean(), team: z.int(), metres: z.int(), finish: z.int().nullable().describe('ms'), sensor: z.boolean().nullable().describe('its power was from a meter or a trainer all the way'), ruling: S().nullable().describe('why the finish doesn’t count'), captain: z.boolean(), grid: z.int().optional() });
export type AstraEntry = z.infer<typeof AstraEntry>;
/** A championship's table: one row for each rider, best first. */
export const AstraStanding = O({ account: Id, name: S(), me: z.boolean(), team: z.int(), rank: z.int(), points: z.int(), wins: z.int(), starts: z.int(), division: S(), change: z.int().describe('divisions up, or down, after the last round'), qualifying: z.int().optional().describe('ms') });
export type AstraStanding = z.infer<typeof AstraStanding>;
const Scope = z.enum(['me', 'friends']), course = O({ course: AstraCourse }), seconds = z.number().min(1).max(1e6), team = z.union([z.literal(1), z.literal(2)]), version = z.coerce.number().int().min(0);
/** How it went, for riding against: tenths of a second from the start, and metres, both rising. */
const Trace = z.array(z.tuple([z.int().min(0), z.number().min(0)])).min(2).max(2600);
const Lives = z.enum(['older', 'moving', 'here']);
const Next = O({ next: O({ id: S(), route: S(), dir: z.int(), until: Instant }).nullable() });

export const astraRoutes = {
  'astra.home': route({ method: 'GET', path: '/v2/astra', ...core, scope: see, summary: 'What’s yours in Astra, and where it lives', output: O({ home: Lives, since: Instant.nullable().describe('when it began to be here'), kept: z.array(O({ what: AstraKept, version: z.int() })), road: O({ version: z.int(), size: z.int(), hash: S() }).nullable(), times: z.array(O({ course: AstraCourse, seconds: z.number(), scope: Scope, made: Instant })), events: z.array(AstraEvent).max(5).describe('the next few') }) }),
  'astra.kept': route({ method: 'GET', path: '/v2/astra/kept/{what}', ...core, scope: see, summary: 'Your garage, or your career', params: O({ what: AstraKept }), output: O({ version: z.int().describe('0: there’s none yet'), body: z.unknown() }) }),
  'astra.keep': route({ method: 'PUT', path: '/v2/astra/kept/{what}', ...core, scope: save, summary: 'Keep your garage, or your career', params: O({ what: AstraKept }), body: O({ version: z.int().min(0).describe('the one it replaces'), body: z.unknown() }), output: O({ version: z.int() }) }),
  'astra.road': route({ method: 'GET', path: '/v2/astra/road', ...core, scope: see, raw: 'out', summary: 'Your own road (gzip)', output: z.unknown() }),
  'astra.road.keep': route({ method: 'PUT', path: '/v2/astra/road', ...core, scope: save, raw: 'in', limit: 10, summary: 'Keep a road of your own, in place of any you had', query: O({ version }), output: O({ version: z.int() }) }),
  'astra.road.drop': route({ method: 'DELETE', path: '/v2/astra/road', ...core, scope: save, summary: 'Take your own road away', query: O({ version }), output: O({ version: z.int() }) }),
  'astra.board': route({ method: 'GET', path: '/v2/astra/times/{course}', ...core, scope: see, summary: 'The best on a course: you, and those you ride with', params: course, query: O({ week: flag.optional() }), output: O({ times: z.array(O({ account: Id, name: S(), me: z.boolean(), seconds: z.number(), made: Instant, scope: Scope })).max(50) }) }),
  'astra.ghost': route({ method: 'GET', path: '/v2/astra/times/{course}/{account}', ...core, scope: see, summary: 'How someone’s best went, to ride against', params: O({ course: AstraCourse, account: Id }), output: O({ name: S(), seconds: z.number(), trace: z.array(z.tuple([z.int(), z.number()])) }) }),
  'astra.time': route({ method: 'PUT', path: '/v2/astra/times/{course}', ...core, scope: save, summary: 'A whole run of a course. It’s kept only if it’s your fastest', params: course, body: O({ seconds, trace: Trace, scope: Scope.optional() }), output: O({ best: z.boolean(), seconds: z.number() }) }),
  'astra.time.share': route({ method: 'PATCH', path: '/v2/astra/times/{course}', ...core, scope: save, summary: 'Who may see your best on a course', params: course, body: O({ scope: Scope }), output: none }),
  'astra.time.drop': route({ method: 'DELETE', path: '/v2/astra/times/{course}', ...core, scope: save, summary: 'Remove your best on a course', params: course, output: none }),
  'astra.events': route({ method: 'GET', path: '/v2/astra/events', ...core, scope: see, summary: 'Rides and races you can join', query: O({ past: flag.optional() }), output: O({ events: z.array(AstraEvent).max(80), bases: z.array(O({ space: SpaceId, name: S(), cafe: z.int().nullable(), mine: z.boolean().describe('you may change it') })).describe('the café each space meets at') }) }),
  'astra.event': route({ method: 'GET', path: '/v2/astra/events/{id}', ...core, scope: see, summary: 'One ride or race, and how it stands', params: idP, output: O({ event: AstraEvent, rows: z.array(AstraEntry), plan: S().nullable().describe('your team’s'), captain: z.boolean().describe('you are your team’s'), slot: z.enum(['first', 'waiting', 'second', 'full']).optional().describe('a relay: your place in it'), rounds: z.array(AstraEvent).optional(), table: z.array(AstraStanding).optional() }) }),
  'astra.event.make': route({ method: 'POST', path: '/v2/astra/events', ...core, scope: save, guests: false, limit: 10, summary: 'Arrange a ride or a race', body: O({ title: S().trim().min(1).max(80), kind: AstraKind.exclude(['qualifier']), course: AstraCourse, starts: Instant, space: SpaceId.optional(), people: z.array(Id).max(100).optional() }), output: O({ id: Id }) }),
  'astra.event.enter': route({ method: 'PUT', path: '/v2/astra/events/{id}/me', ...core, scope: save, summary: 'Join it', params: idP, body: O({ team }), output: none }),
  'astra.event.leave': route({ method: 'DELETE', path: '/v2/astra/events/{id}/me', ...core, scope: save, summary: 'Leave it', params: idP, output: none }),
  'astra.event.cancel': route({ method: 'DELETE', path: '/v2/astra/events/{id}', ...core, scope: save, summary: 'Cancel one you arranged. Those riding are told', params: idP, output: none }),
  'astra.event.rule': route({ method: 'PUT', path: '/v2/astra/events/{id}/rulings/{account}', ...core, scope: save, summary: 'Say that a finish doesn’t count, and why; or that it does', params: O({ id: Id, account: Id }), body: O({ reason: z.enum(['course', 'assistance', 'equipment']).nullable() }), output: none }),
  'astra.event.captain': route({ method: 'PUT', path: '/v2/astra/events/{id}/captains/{team}', ...core, scope: save, summary: 'Choose a team’s captain', params: O({ id: Id, team: z.coerce.number().int().min(1).max(2) }), body: O({ account: Id.nullable() }), output: none }),
  'astra.event.plan': route({ method: 'PUT', path: '/v2/astra/events/{id}/plan', ...core, scope: save, summary: 'Your team’s plan, if you’re its captain', params: idP, body: O({ plan: S().max(20).nullable() }), output: none }),
  'astra.base': route({ method: 'PUT', path: '/v2/astra/bases/{space}', ...core, scope: save, summary: 'The café a space meets at', params: O({ space: SpaceId }), body: O({ cafe: z.int().min(0).max(1000).nullable() }), output: none }),

  'astra.riding': route({ method: 'GET', path: '/v2/astra/riding', ...live, scope: see, limit: 30, summary: 'Who’s riding now, of those you ride with', output: O({ riders: z.array(O({ account: Id, name: S(), place: S(), watch: z.boolean().describe('they can be watched') })), mine: z.literal('riding').nullable() }) }),
  // (a GET, but whoever's on it moves, waves and finishes races: so it, and the pair, are a session's alone, and no permission of an app or a token opens them)
  'astra.world': route({ method: 'GET', path: '/v2/astra/world', ...live, raw: 'out', summary: 'The road, with those on it (a WebSocket)', query: O({ event: Id.optional() }), output: z.unknown() }),
  'astra.pair': route({ method: 'GET', path: '/v2/astra/pair', ...live, raw: 'out', summary: 'Your phone and your ride, together (a WebSocket)', query: O({ as: z.enum(['ride', 'phone']) }), output: z.unknown() }),
  'astra.next': route({ method: 'GET', path: '/v2/astra/next', ...live, scope: see, summary: 'The route waiting for your next ride', output: Next }),
  'astra.next.send': route({ method: 'PUT', path: '/v2/astra/next', ...live, scope: save, summary: 'Send a route to your next ride', body: O({ route: S().min(1).max(40), dir: z.union([z.literal(1), z.literal(-1)]), replaces: S().max(80).optional().describe('the one you were looking at') }), output: Next }),
  'astra.next.take': route({ method: 'DELETE', path: '/v2/astra/next/{id}', ...live, scope: save, summary: 'Take it: only one screen gets it', params: O({ id: S().min(1).max(80) }), output: O({ route: S(), dir: z.int() }) }),

  // (a session's alone, with no scope: nothing opens it but its own door)
  'astra.open': route({ method: 'POST', path: '/v2/astra/open', ...live, limit: 30, summary: 'Astra’s own door has been opened: someone with nothing in the older one has it here from now on, once InFlite’s owner has said so', output: O({ home: Lives }) }),

  /* live asks core these */
  'astra.new': route({ method: 'POST', path: '/internal/astra/new', service: 'core', access: 'internal', summary: 'Where Astra and Fitness live for them', body: O({ open: z.boolean().describe('and open both, for someone with nothing in the older ones') }), output: O({ astra: Lives, fitness: Lives }) }),
  'astra.company': route({ method: 'GET', path: '/internal/astra/company', service: 'core', access: 'internal', summary: 'Who this person rides with, and the race they’re in', query: O({ event: Id.optional() }), output: O({ name: S(), with: z.array(Id), race: O({ id: Id, kind: AstraKind, course: AstraCourse, starts: Instant, series: Id.optional(), round: z.int().optional(), team: z.int(), entries: z.array(O({ account: Id, name: S(), team: z.int(), joined: Instant, metres: z.int(), stamp: Instant.nullable(), finish: z.int().nullable() })) }).optional() }) }),
  'astra.progress': route({ method: 'POST', path: '/internal/astra/progress', service: 'core', access: 'internal', summary: 'How far each has got. It only ever goes forward, so twice or late changes nothing', body: O({ event: Id, rows: z.array(O({ account: Id, metres: z.int().min(0), stamp: Instant, sensor: z.boolean().nullable(), finish: z.int().min(0).nullable() })).max(200) }), output: none }),
} as const;
