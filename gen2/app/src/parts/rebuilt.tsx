// "InFlite has been rebuilt": the way in, for someone whose device still has what the first generation left on it.
import type { ComponentChildren, ComponentType } from 'preact';
import { useState } from 'preact/hooks';
import { Button, Glyph, Orb, Row, Rows, Sheet, Stack, Text, type GlyphName } from '@inflite/ui';
import { still } from '../left/names.ts';
import { olderSite } from './coming-in.ts';
import { inApp } from './in-app.ts';
import { Page } from './page.tsx';
import { count } from './words.ts';

/** In place of the sign-in page's own words, when `found` (left/find.ts) says there's something. `actions` are the ways in, and `children` what went wrong
 *  with one, both as that page has them. */
export type RebuiltPage = ComponentType<{ actions: ComponentChildren; children?: ComponentChildren }>;
/** Where what they knew is now. What's called the same as it was isn't here, as nobody needs telling. */
const NOW: [glyph: GlyphName | null, place: string, was: string][] = [['day', 'Day', 'Your calendar and reminders'], ['library', 'Library', 'Your notes and files'], ['people', 'People', 'Your chats, beside the people they’re with'], [null, 'Ask', 'What Hive was'], ['money', 'Money', 'What Markets was']];
const Rebuilt: RebuiltPage = ({ actions, children }) => {
  const [open, set] = useState(false), n = still.value, site = olderSite(location.host, inApp());
  return <><Page orb title="InFlite has been rebuilt" lead="Everything you had has come with you. Sign in once on this device to see it." actions={actions}>
    {/* (it isn't known whose they are, only that they'll go when that person is in. And a message goes to Drafts, not out) */}
    {n > 0 && <Text live>{`This device still has ${count(n, 'thing')} the older InFlite hadn’t sent. ${n === 1 ? 'It’ll' : 'They’ll'} come across once you’re in.`}</Text>}
    {children}{/* (nobody who had only a password there, or a passkey from its first address, has any other way in. It brings them back, and then they carry on) */}
    {site && <Button kind="plain" href={site}>Sign in as I did before</Button>}<Button kind="plain" popup="dialog" onClick={() => set(true)}>What’s changed</Button></Page>
    {open && <Sheet title="What’s changed" onClose={() => set(false)} footer={<Button onClick={() => set(false)}>Done</Button>}><Stack><Rows>{NOW.map(([glyph, place, was]) => <Row key={place} wrap lead={glyph ? <Glyph name={glyph} /> : <Orb />} title={place} detail={was} />)}</Rows>
      <Text size={2} tone="mut">Pigeons in flight, the passport, colour themes, the old desktop and Hive’s old conversations stayed behind.</Text></Stack></Sheet>}</>;
};
export default Rebuilt;
