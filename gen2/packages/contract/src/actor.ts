import { z } from 'zod';
import { Instant } from './items.ts';
import type { UnitsKept } from './routes.ts';
/** What a token or an outside app may do. A session may do everything its role allows. Routes with no scope take a session only. */
export const scopes = {
  'day:read': 'See your day, and how you like things', 'items:read': 'Read your events, tasks and places', 'notes:read': 'Read your notes, lists and files', 'items:write': 'Add, change and remove them, each with an undo',
  'people:read': 'See the people you know', 'mail:read': 'Read your mail', 'mail:send': 'Send mail as you', 'plans:write': 'Propose plans, which you still approve here',
  'rides:read': 'See your rides, training plan, sleep, heart rate and weight', 'rides:write': 'Save rides', 'health:write': 'Add health readings', 'weather:read': 'See the weather at your places', 'money:read': 'See your bills and balances',
} as const;
export type Scope = keyof typeof scopes;
export const ScopeName = z.enum(Object.keys(scopes) as [Scope, ...Scope[]]);
/** What changes something there and then. An outside app never has these, whatever it asks for or was once given: it puts changes forward, and its person approves them. A token someone made for a tool of their own may. */
export const DIRECT: readonly Scope[] = ['items:write', 'mail:send', 'rides:write', 'health:write'];
/** The same permissions, without those. */
export const indirect = (all: readonly Scope[]): Scope[] => all.filter((s) => !DIRECT.includes(s));
/** What an assistant can be let see, as someone thinks of it, and the permissions each comes to. */
export const AREAS = { day: ['day:read', 'items:read', 'weather:read'], notes: ['notes:read'], people: ['people:read'], training: ['rides:read'], mail: ['mail:read'], money: ['money:read'] } as const satisfies Record<string, readonly Scope[]>;
/** One of those, or what's in the spaces they share. */
export const Area = z.enum(['day', 'notes', 'people', 'training', 'mail', 'money', 'shared']);
export type Area = z.infer<typeof Area>;
/** What a connection may reach: what sort of thing, whose, what it may do without asking, and until when. */
export const Reach = z.object({
  scopes: z.array(ScopeName), spaces: z.union([z.literal('all'), z.array(z.string().max(80)).max(100)]).describe('shared ones; their own is always in'),
  acts: z.enum(['ask', 'chat', 'own']).describe('ask: every change waits for them in InFlite. chat: a few new things of their own may be said yes to in the app, and only one InFlite knows may be let. own: that may be done at once'), until: Instant.nullable().describe('null: until they end it'),
  more: z.object({ scopes: z.array(ScopeName), spaces: z.array(z.string().max(80)).max(100), until: Instant }).optional().describe('for an hour'),
  busy: z.boolean().optional().describe('it may know when they’re busy with what it can’t see: the times alone, never what or who with. Left out: it may not'),
});
export type Reach = z.infer<typeof Reach>;
/** Which assistants may be connected here, and go on being: whoever runs InFlite says. checked: only those let in at an address InFlite has looked at. */
export const Allows = z.enum(['anyone', 'checked', 'off']);
export type Allows = z.infer<typeof Allows>;
export const Role = z.enum(['owner', 'member', 'guest']);
export type Role = z.infer<typeof Role>;
/** Who is asking. The front door makes it; services trust it because nothing else can reach them. */
export interface Actor {
  account: string; name: string; role: Role;
  via: 'session' | 'token' | 'app' | 'rule' | 'ask' | 'connector' | 'system';
  /** the session, token or grant: what "This wasn't me" would revoke */
  access: string;
  scopes: '*' | Scope[];
  /** signed in, or confirmed with a passkey, in the last ten minutes */
  fresh: boolean;
  zone: string;
  home?: { label: string; lat: number; lon: number };
  /** for an app or a token that was only given some shared spaces: their ids. Its person's own is always in. Left out when it was given them all */
  spaces?: string[];
  /** the app's name, as it gave it */
  app?: string;
  /** for an app: what it may do without asking first */
  acts?: Reach['acts'];
  /** for an app: it may know when its person's busy with what it can't see, and never what with */
  busy?: true;
  /** for an app: it was let in at an address InFlite has looked at, so it's who it says it is */
  known?: boolean;
  /** for an app: it has been able to read Mail at some time, whether or not it can now. What it says could have come from an email */
  mailed?: true;
  /** for an app: it's been stopped for now, by its person (or for reading far too much), by whoever runs InFlite, or as one InFlite can't check where only those it can are allowed. The front door gives it nothing */
  held?: 'person' | 'owner' | 'unchecked';
  /** for an app: it's doing a job with nobody there, or lately was, so everything it does waits. The front door asks core each time. Left out, nobody has asked, and that counts as waiting */
  waits?: boolean;
  /** and the run of that job, until it's finished: it only says which run a plan was left by */
  job?: string;
  /** the units they read, once they've chosen */
  units?: UnitsKept;
  /** they've asked for the account to be deleted, and it hasn't been yet */
  leaving?: true;
  /** the first-generation account they had has gone: what it gave stays, and nothing more will come */
  gen1gone?: true;
  /** that account was only made for them, by joining here: they may never have used it. Left out by an identity that's from before this was said, when it isn't known */
  gen1made?: true;
  /** and one of their own is there, from before, whether or not they're signed in to it just now: what's in it is theirs to bring, though nothing here has seen it. Left out as that is */
  gen1own?: true;
  /** the first-generation account behind this one, while both run: its id, and a session of its own there that only services hold */
  gen1?: { id: string; cookie: string; bearer?: string };
}
export const may = (a: Actor, s: Scope) => a.scopes === '*' || a.scopes.includes(s);
/** The same for a route's own `scope`, which may be a list: any one of them is enough. */
export const allowed = (a: Actor, s: Scope | readonly Scope[]) => listed(s).some((x) => may(a, x));
/** A route's `scope` as a list, whichever way it's written. */
export const listed = (s: Scope | readonly Scope[] | undefined): readonly Scope[] => s === undefined ? [] : typeof s === 'string' ? [s] : s;
/** The one check of whether an app may do anything with no yes in InFlite: at once, by a form, or by a card. Never while a job of its runs or lately did, while it's stopped, or when it can read Mail,
 *  as anybody can send an email and it could hold words meant to steer it. Each of those three asks this first, and then its own. */
export const mayActNow = (a: Actor) => a.via === 'app' && !a.held && a.waits === false && !may(a, 'mail:read');
