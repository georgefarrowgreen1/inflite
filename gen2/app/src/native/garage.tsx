// Astra’s garage, for the app to draw. Once it's built it's read off the engine's own screen (reads.ts); until then an app that draws it says how that's going.
import { useEffect } from 'preact/hooks';
import { openFor } from '../screens/astra/host.ts';
import { deep14 } from './here.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { openingSaid } from './ride-page.tsx';
import { useWorld } from './world-pic.ts';
import { Not } from './wires.tsx';

function Opens({ say }: MakerProps) { useWorld(); const does: Does = {}, paper = openFor.value === null ? openingSaid(does, true) : undefined; useEffect(() => { /* (built: what's there is read, and says itself) */ if (paper) say(paper, does); }); return null; }
const Page: Maker = (p) => deep14() ? <Opens {...p} /> : <Not say={p.say} wait={false} />;
export default Page;
