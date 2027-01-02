// Astra for Mac, for the app to draw: a phone can't open what it downloads, so what it's for here is sending the page to the Mac that can. In Astra's own colours, as the rest of it is.
import { say as pass } from '@inflite/ui'; import { MAC_NOW } from '../screens/astra/mac.tsx'; import { macPaper } from './deep-astra.ts'; import { deep14 } from './here.ts'; import type { Maker } from './made.ts'; import { Not, usePaper } from './wires.tsx'; import { useWorld } from './world-pic.ts';

/** By the iPhone's own way of sending something; and where there isn't one, it's copied. Thought better of, nothing's happened. */
async function send(): Promise<void> {
  const url = `${location.origin}/astra/mac`; try { if (navigator.share) await navigator.share({ title: 'Astra for Mac', url }); else { await navigator.clipboard.writeText(url); pass('Copied. Paste it to yourself.'); } } catch (e) { if ((e as Error).name !== 'AbortError') pass(`Couldn’t send it. On your Mac, go to ${location.host}/astra/mac.`); }
}
const Page: Maker = ({ say }) => { useWorld(); usePaper(say, macPaper({ version: MAC_NOW }), { send }); return null; };
const Mac: Maker = (p) => deep14() ? <Page {...p} /> : <Not say={p.say} wait={false} />;
export default Mac;
