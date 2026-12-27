// The status page's own table. It's at an address of its own (services/status), so that it answers when nothing else does,
// and it isn't part of `routes`: the front door must never serve it, nor the status page anything of InFlite's.
import { z } from 'zod';
import { Instant } from './items.ts';
import { route } from './route.ts';

const O = z.object, S = z.string, none = O({ ok: z.literal(true) }), service = 'status' as const, open = 'public' as const, owner = 'owner' as const, id = O({ id: S().min(1).max(80) });
/** What's looked at. What each is called and how it's asked is services/status/src/list.ts, and nowhere else. */
export const StatusPart = z.enum(['open', 'signin', 'day', 'chat', 'mail', 'live', 'routes', 'jobs', 'x-weather', 'x-prices', 'x-google', 'x-microsoft', 'x-icloud', 'x-strava', 'x-garmin', 'x-wahoo', 'x-push']);
export type StatusPart = z.infer<typeof StatusPart>;
/** `unknown` is never shown as fine: it couldn't tell, or it hasn't looked lately. */
export const PartState = z.enum(['fine', 'slow', 'down', 'unknown']);
export type PartState = z.infer<typeof PartState>;
export const StatusNow = O({
  at: Instant.nullable().describe('when it last looked; null: it never has'), state: z.enum(['fine', 'some', 'down', 'works', 'unknown']), say: S().describe('the answer, in one line'),
  parts: z.array(O({ id: StatusPart, name: S(), state: PartState, group: z.enum(['own', 'relies']).describe('InFlite’s own, or what it relies on') })),
  incident: O({ id: S(), title: S(), words: S().describe('the latest update'), since: Instant, parts: z.array(StatusPart), url: S() }).optional(), works: O({ title: S(), from: Instant, to: Instant, parts: z.array(StatusPart) }).optional().describe('planned, or going on now'),
});
export type StatusNow = z.infer<typeof StatusNow>;
export const StatusSaying = z.enum(['looking', 'found', 'update', 'watching', 'over']);
const parts = z.array(StatusPart).max(20), title = S().trim().min(1).max(120), words = S().trim().min(1).max(2000), endpoint = z.url({ protocol: /^https$/ }).max(2000), key = (n: number) => S().regex(new RegExp(`^[A-Za-z0-9_-]{${n}}=*$`));
/** What a browser gives to be told by: its own notification service's address, and its keys. */
export const StatusBrowser = O({ endpoint, keys: O({ p256dh: key(87), auth: key(22) }) });

export const statusRoutes = {
  'now': route({ method: 'GET', path: '/now.json', service, access: open, summary: 'How InFlite is now. Any site may read it', output: StatusNow }),
  'feed': route({ method: 'GET', path: '/feed.xml', service, access: open, raw: 'out', summary: 'What’s happened, as a feed', output: z.unknown() }),
  'key': route({ method: 'GET', path: '/key', service, access: open, summary: 'The key a browser needs to be told by this page', output: O({ key: S() }) }),
  'sub': route({ method: 'PUT', path: '/sub', service, access: open, limit: 10, summary: 'Tell this browser when something breaks', body: StatusBrowser.extend({ parts: parts.default([]).describe('none: all of them'), works: z.boolean().default(true).describe('planned work too') }), output: none }),
  'unsub': route({ method: 'DELETE', path: '/sub', service, access: open, limit: 30, summary: 'Stop telling it', body: O({ endpoint }), output: none }),
  'owner.start': route({ method: 'POST', path: '/owner/start', service, access: open, limit: 10, summary: 'Begin the owner’s sign-in', output: O({ options: z.record(S(), z.unknown()) }) }),
  'owner.in': route({ method: 'POST', path: '/owner', service, access: open, limit: 10, summary: 'Finish it, with their passkey', body: O({ credential: z.record(S(), z.unknown()) }), output: none }),
  'owner.out': route({ method: 'DELETE', path: '/owner', service, access: open, summary: 'Sign out', output: none }),
  'owner.open': route({ method: 'POST', path: '/owner/incidents', service, access: owner, summary: 'Say that something’s wrong', body: O({ title, words, parts }), output: O({ id: S() }) }),
  'owner.say': route({ method: 'POST', path: '/owner/incidents/{id}', service, access: owner, summary: 'Write an update. `over` closes it', params: id, body: O({ kind: StatusSaying, words }), output: none }),
  'owner.real': route({ method: 'PUT', path: '/owner/incidents/{id}/real', service, access: owner, summary: 'Whether it was a real problem, and counts', params: id, body: O({ real: z.boolean() }), output: none }),
  'owner.plan': route({ method: 'POST', path: '/owner/works', service, access: owner, summary: 'Say when work’s to be done', body: O({ title, words: words.optional(), parts, from: Instant, to: Instant }), output: O({ id: S() }) }),
  'owner.unplan': route({ method: 'DELETE', path: '/owner/works/{id}', service, access: owner, summary: 'It won’t be after all', params: id, output: none }),
  'owner.first': route({ method: 'PUT', path: '/owner/first', service, access: owner, summary: 'This browser is the owner’s: tell it first, and of everything', body: StatusBrowser, output: none }),
  'owner.unfirst': route({ method: 'DELETE', path: '/owner/first', service, access: owner, summary: 'It isn’t', body: O({ endpoint }), output: none }),
  'owner.test': route({ method: 'POST', path: '/owner/test', service, access: owner, limit: 5, summary: 'Send the owner a test', output: O({ push: z.int(), email: z.boolean() }) }),
} as const;
export type StatusRoutes = typeof statusRoutes; export type StatusRoute = keyof StatusRoutes;
