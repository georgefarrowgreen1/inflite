// Astra for Mac, at /astra/mac: what it adds, how to put it on, and that it's still the older InFlite's.
import { Banner, Button, Row, Rows, Label, Stack, Steps, Text, Tile, Title } from '@inflite/ui';
import type { ScreenProps } from '../../router.ts';

/** The first generation makes it and says which is newest (fitness/ui.js there, and .tools/astra-mac/release.json). */
const MAC = { version: '12.12.1', at: 'https://github.com/georgefarrowgreen1/georgefarrowgreen/releases/download/astra-mac-v12.12.1/Astra-12.12.1-universal.dmg' };
/** Which it is now, for the iPhone app's own page of it (native/mac.tsx). */
export const MAC_NOW = MAC.version;
export default function Mac(_: ScreenProps) {
  return <Stack gap={6}><Title title="Astra for Mac" back={{ label: 'Astra', href: '/astra' }} />
    <Text tone="mut">Astra in an app of its own, for a Mac you ride beside.</Text>
    <section><Label>What it adds</Label><Rows><Row wrap lead={<Tile glyph="bike" />} title="Your trainer, with no Chrome" detail="It talks to trainers, power meters and heart straps itself." /><Row wrap lead={<Tile glyph="weather" />} title="A fan that follows you" detail="It blows harder as you ride faster." /><Row wrap lead={<Tile glyph="gauge" />} title="Several displays" detail="The road on one, and your numbers on another." /></Rows></section>
    <section><Label>Put it on your Mac</Label><Stack gap={4}><Steps>{['Download it and open it.', 'Drag Astra to Applications, then open it from there.', 'Apple hasn’t checked this app, so your Mac may not open it the first time. If it won’t, go to System Settings, Privacy & Security, and choose Open Anyway.']}</Steps><div><Button kind="go" href={MAC.at}>Download Astra for Mac</Button></div><Text size={2} tone="mut">{`Version ${MAC.version}, for macOS 14 or later, on any Mac.`}</Text></Stack></section>
    <Banner>This one still uses the older InFlite. Rides come here by themselves; friends riding here don’t show there.</Banner></Stack>;
}
