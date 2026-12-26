// The way in, for someone whose device still has what the first generation left on it.
import type { ComponentChildren, ComponentType } from 'preact';
import { Button, Text } from '@inflite/ui';
import { still } from '../left/names.ts';
import { olderSite } from './coming-in.ts';
import { inApp } from './in-app.ts';
import { Page } from './page.tsx';
import { count } from './words.ts';

/** In place of the sign-in page's own words, when `found` (left/find.ts) says there's something. `actions` is the first way in, and the only one where `known`; `next` the one after it, where
 *  that isn't the way they had, and `last` what there is when none of them works; and `children` is what went wrong with one: all as that page has them. */
export type RebuiltPage = ComponentType<{ actions: ComponentChildren; next?: ComponentChildren; last?: ComponentChildren; /** who's signed in to the older one here */ known?: string | null; /** what's said first */ hello?: ComponentChildren; /** this browser can use a passkey */ can?: boolean; children?: ComponentChildren }>;
const Rebuilt: RebuiltPage = ({ actions, next, last, known, hello, can, children }) => {
  const n = still.value, site = olderSite(location.host, inApp());
  return <Page orb front hello={hello} title={known ? `Welcome back, ${known.trim().split(/\s+/)[0]}` : 'Sign in to InFlite'} lead={known || !can ? undefined : `Your face, your fingerprint or your device’s PIN signs you in.${site && !next ? ' If you only had a password, sign in as you did before.' : ''}`}
    actions={<>{actions}
      {/* (nobody who had only a password there, or a passkey from its first address, has any other way in. It brings them back, and then they carry on) */}
      {next ?? (site && !known && <Button wide href={site}>Sign in as I did before</Button>)}</>} links={last}>
    {/* (it isn't known whose they are, only that they'll go when that person is in. And a message goes to Drafts, not out) */}
    {n > 0 && <Text live>{`This device still has ${count(n, 'thing')} the older InFlite hadn’t sent. ${n === 1 ? 'It’ll' : 'They’ll'} come across once you’re in.`}</Text>}
    {children}</Page>;
};
export default Rebuilt;
