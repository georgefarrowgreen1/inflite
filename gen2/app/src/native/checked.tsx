// What was checked for an answer, for the app to draw.
import type { Maker } from './made.ts';
import { Not } from './wires.tsx';

const Page: Maker = (p) => <Not say={p.say} wait={false} />;
export default Page;
