// Everyone's photo, for the round beside their name. It's in the first visit, so it stays small.
import { useLayoutEffect } from 'preact/hooks';
import { signal } from '@preact/signals';
import { addressOf, useRoute } from '../data.ts';

/** Which photo each has, by account. Undefined until it's known: nobody is told to add one they may have. */
const all = signal<Map<string, string> | undefined>(undefined);
/** Keeps the list of photos up to date while someone's in. The shell calls it once, so that a screen only has to ask faceOf.
 *  (It's asked for again when anyone's changes, or whoever you share with does.) */
export function useFaces(on: boolean): void { const { data } = useRoute('photo.list', on ? {} : null, { fresh: 300e3 }); useLayoutEffect(() => { all.value = data && new Map(data.photos.map((p) => [p.account, p.v])); }, [data]); }
const at = (account: string, v: string) => addressOf('photo.get', { params: { account }, query: { v } });
/** The address of someone's photo, by their account. Undefined when they have none, and Avatar draws their initial. Read it while drawing: the screen
 *  is drawn again when it changes. */
export const faceOf = (account: string | null | undefined): string | undefined => { const v = account ? all.value?.get(account) : undefined; return v && at(account!, v); };
/** They have none, and it's known they haven't. */
export const faceless = (account: string): boolean => !!all.value && !all.value.has(account);
