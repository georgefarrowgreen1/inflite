// "InFlite has been rebuilt": the way in, for someone whose device still has what the first generation left on it.
import type { ComponentChildren, ComponentType } from 'preact';
import { useState } from 'preact/hooks';
import { Button, Glyph, Orb, Row, Rows, Sheet, Stack, Text, type GlyphName } from '@inflite/ui';
import { still } from '../left/names.ts';
import { olderSite } from './coming-in.ts';
import { inApp } from './in-app.ts';
import { Page } from './page.tsx';
import { count } from './words.ts';

/** In place of the sign-in page's own words, when `found` (left/find.ts) says there's something. `actions` is the first way in, `next` the one after it, where
 *  that isn't the way they had, and `last` what there is when none of them works; and `children` is what went wrong with one: all as that page has them. */
export type RebuiltPage = ComponentType<{ actions: ComponentChildren; next?: ComponentChildren; last?: ComponentChildren; /** who's signed in to the older one here */ known?: string | null; /** this browser can use a passkey */ can?: boolean; children?: ComponentChildren }>;
/** Where what they knew is now. What's called the same as it was isn't here, as nobody needs telling. */
const NOW: [glyph: GlyphName | null, place: string, was: string][] = [['day', 'Today', 'Your calendar and reminders'], ['library', 'Library', 'Your notes and files'], ['people', 'People', 'Your chats, beside the people they’re with'], [null, 'Ask', 'In place of Hive'], ['money', 'Money', 'In place of Markets']];
const Rebuilt: RebuiltPage = ({ actions, next, last, known, can, children }) => {
  const [open, set] = useState(false), n = still.value, site = olderSite(location.host, inApp());
  return <><Page orb front title={known ? `Welcome back, ${known.trim().split(/\s+/)[0]}` : 'InFlite has been rebuilt'} lead={`${known ? 'InFlite has been rebuilt. ' : ''}What you kept in the older one comes with you, and nothing there is deleted.${known ? '' : ' Sign in once on this device to carry on.'}`}
    actions={<>{can && !known && <Text size={2} tone="mut">{`A passkey is your face, your fingerprint or your device’s PIN.${site && !next ? ' If you only had a password, sign in as you did before.' : ''}`}</Text>}{actions}
      {/* (nobody who had only a password there, or a passkey from its first address, has any other way in. It brings them back, and then they carry on) */}
      {next ?? (site && <Button wide href={site}>Sign in as I did before</Button>)}</>} links={<><Button kind="plain" popup="dialog" onClick={() => set(true)}>What’s changed</Button>{last}</>}>
    {/* (it isn't known whose they are, only that they'll go when that person is in. And a message goes to Drafts, not out) */}
    {n > 0 && <Text live>{`This device still has ${count(n, 'thing')} the older InFlite hadn’t sent. ${n === 1 ? 'It’ll' : 'They’ll'} come across once you’re in.`}</Text>}
    {children}</Page>
    {open && <Sheet title="What’s changed" onClose={() => set(false)} footer={<Button onClick={() => set(false)}>Done</Button>}><Stack><Rows>{NOW.map(([glyph, place, was]) => <Row key={place} wrap lead={glyph ? <Glyph name={glyph} /> : <Orb />} title={place} detail={was} />)}</Rows>
      <Text size={2} tone="mut">Pigeons in flight, the passport, colour themes, the old desktop and Hive’s old conversations stayed behind.</Text></Stack></Sheet>}</>;
};
export default Rebuilt;
