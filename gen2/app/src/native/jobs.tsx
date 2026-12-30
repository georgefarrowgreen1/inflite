// The jobs they’ve set up, and what they left, for the app to draw.
import type { Maker } from './made.ts';
import { Not } from './wires.tsx';

const Page: Maker = (p) => <Not say={p.say} wait={false} />;
export default Page;
