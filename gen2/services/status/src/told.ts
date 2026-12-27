// How many browsers would be told, worked out where the owner's writing, by the same rule as FOR in ./subs.ts. (A test holds the two together.)
import type { StatusPart } from '@inflite/contract';
import type { Owner } from './page.tsx';
export const toldOf = ({ subs, own }: Pick<Owner, 'subs' | 'own'>, parts: readonly StatusPart[], works: boolean): number => own + subs.reduce((n, s) => n + ((!works || s.works) && (!s.parts.length || !parts.length || s.parts.some((p) => parts.includes(p))) ? s.n : 0), 0);
