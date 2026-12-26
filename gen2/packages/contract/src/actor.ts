import { z } from 'zod';
import type { UnitsKept } from './routes.ts';
/** What a token or an outside app may do. A session may do everything its role allows. Routes with no scope take a session only. */
export const scopes = {
  'day:read': 'See your day', 'items:read': 'Read your events, tasks, notes and places', 'items:write': 'Add, change and remove them, each with an undo',
  'people:read': 'See the people you know', 'mail:read': 'Read your mail', 'mail:send': 'Send mail as you', 'plans:write': 'Propose plans, which you still approve here',
  'rides:read': 'See your rides and training plan', 'rides:write': 'Save rides', 'health:write': 'Add health readings', 'weather:read': 'See the weather at your places', 'money:read': 'See your bills and balances',
} as const;
export type Scope = keyof typeof scopes;
export const ScopeName = z.enum(Object.keys(scopes) as [Scope, ...Scope[]]);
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
