// A link somebody sent so that they can chat, for an app with the rebuilt pages to draw. What it's of and what's done with it are the web page's own (`asking` in ../screens/ask-link.tsx), and the code stays there: it's in nothing that's said from here. Nothing's agreed to until they press.
import { asking } from '../screens/ask-link.tsx';
import { askLinkPaper } from './deep-friends.ts';
import { deep14 } from './here.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { Not, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => deep14() ? <One {...p} /> : <Not say={p.say} wait={false} />;
export default Page;
function One({ at, say }: MakerProps) { const x = asking.value, notes = useShellSaid(at), does: Does = {}; for (const a of x?.acts ?? []) does[a.id] = a.does; usePaper(say, x ? askLinkPaper(x, notes) : undefined, does); return null; }
