// What's stopped while somebody's ill or hurt, and how that's put: for Fitness, recording and Ask alike. Pure.
import type { Session, Stretch } from '@inflite/contract';

type Off = Pick<Stretch, 'kind' | 'worse' | 'sports'>;
/** Ill or hurt, of all the reasons there are for time away. */
export const poorly = (off: Pick<Stretch, 'kind'> | null | undefined): off is { kind: 'ill' | 'hurt' } => off?.kind === 'ill' || off?.kind === 'hurt';
/** Sessions that would still be there. (For anything that has to know what's stopped.) */
export const stopped = (off: Off | null, s: Pick<Session, 'sport' | 'is'>): boolean => !!off && (off.kind === 'ill' || off.kind === 'hurt') && (off.kind === 'ill' && (!!off.worse || s.is.hard) || off.kind === 'hurt' && (!off.sports?.length || off.sports.includes(s.sport)) && (!!off.worse || s.is.hard));
export const NOT_ILL = 'Not while you’re not well', NOT_HURT = 'Not while it hurts';
