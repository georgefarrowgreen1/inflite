// Spaces, one of them, and invitations, for the app to draw. Their words are the web's own (../screens/settings/spaces.tsx, ../parts/members.tsx). Pure.
import type { AnswerOf } from '@inflite/contract';
import { until } from '../parts/getting-in.ts';
import type { Space } from '../parts/kinds.ts';
import { whoIsIn } from '../parts/rights.ts';
import { count } from '../parts/words.ts';
import { fact, goes, list, nothing, quietly, set, settled, type Act, type Over, type Page, type Row } from './settled-bits.ts';

type Role = Space['role'];
export const ROLES: Record<Role, string> = { owner: 'Runs it', edit: 'Can change things', view: 'Can only look' };
export const STATES = { open: 'Waiting', used: 'Joined', expired: 'Ran out' } as const;
const NEEDS = 'Changing a space needs a connection.', off = (is: boolean): { off?: true } => is ? { off: true } : {};
export function spacesPaper(o: Over & { spaces: Space[]; me: string; guest: boolean }): Page {
  const shared = o.spaces.filter((s) => s.kind !== 'private'), make: Act = { id: 'make', label: 'Make a space', ...off(o.off) };
  return settled('Spaces', o, NEEDS, shared.length ? set('spaces', shared.map((s) => goes(s.id, s.name, { detail: whoIsIn(s, o.me), href: `/settings/spaces?space=${s.id}`, end: s.role === 'owner' ? 'You run it' : ROLES[s.role] })), o.guest ? {} : { ends: [make] })
    : nothing('none', 'You don’t share anything yet', o.guest ? 'When someone adds you to a space, it shows here.' : 'Make a space for your household, or for a group like a club or a trip.', o.guest ? [] : [make]), { says: 'Anything you put in a space is shared with everyone in it. Everything else is only yours.' });
}
/** One of them: who's in it, and what each may do. `who`: each as they're called, with the app's name for their photo, and their page where there is one. */
export interface SpaceIn extends Over { of: Space; me: string; guest: boolean; who: Record<string, { name: string; pic?: string | undefined; href?: string | undefined }> }
export function spacePaper(o: SpaceIn): Page {
  const s = o.of, runs = s.role === 'owner', rows = s.members.map((m): Row => { const own = m.account === o.me, its = o.who[m.account], name = its?.name ?? m.name; return { id: m.account, title: own ? `${m.name} (you)` : name, detail: ROLES[m.role], face: { id: m.account, name: m.name, ...(its?.pic ? { pic: its.pic } : {}) }, ...(own ? {} : runs ? { press: `who:${m.account}`, ...off(o.off) } : its?.href ? { href: its.href } : {}) }; });
  return settled(s.name, o, 'Changing who’s in a space needs a connection.', [...set('open', [goes('into', 'See what’s in it', { href: `/space/${s.id}` })]), ...list('who', rows, { title: count(s.members.length, 'person', 'people') }),
    ...set('does', [], { ends: [...(runs && !o.guest ? [{ id: 'invite', label: 'Invite someone', ...off(o.off) }] : []), ...(s.role !== 'view' ? [{ id: 'rename', label: 'Rename', ...off(o.off) }] : []), { id: 'leave', label: 'Leave it', ...off(o.off) }, ...(runs ? [{ id: 'close', label: 'Close it for everyone', kind: 'danger' as const, ...off(o.off) }] : [])] })], { says: whoIsIn(s, o.me), up: { href: '/settings/spaces', label: 'Spaces' } });
}

type Invites = AnswerOf<'invite.list'>['invites'];
/** `invites`: null while they're on their way. */
export interface InvitationsIn extends Over { guest: boolean; invites: Invites | null; /** they couldn't be had */ lost?: string | undefined; now: number; zone: string }
export function invitationsPaper(o: InvitationsIn): Page {
  const says = 'InFlite is joined by invitation. Each one’s a link that works once.'; if (o.guest) return settled('Invitations', o, '', nothing('none', 'Guests can’t invite people', 'Ask whoever invited you to ask someone else in.'), { says });
  return settled('Invitations', o, 'Inviting someone needs a connection.', [...set('ask', [], { ends: [{ id: 'invite', label: 'Invite someone', ...off(o.off) }] }),
    ...set('invites', (o.invites ?? []).map((i) => ({ ...fact(i.id, i.name ?? 'An invitation', `${i.role === 'guest' ? 'Guest. ' : ''}${i.state === 'open' ? until(i.expires, o.now, o.zone) : STATES[i.state]}`), ...(i.state === 'open' ? { act: { id: `back:${i.id}`, label: 'Take back', ...off(o.off) } } : {}) })), { title: 'Sent' }),
    ...quietly('few', o.invites && !o.invites.length && 'The ones you send show here until they’re used.'), ...quietly('lost', o.lost)], { says });
}
