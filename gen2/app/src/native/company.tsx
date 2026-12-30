// A company, whether or not they own any of it, for the app to draw.
import type { Maker } from './made.ts';
import { Not } from './wires.tsx';

const Page: Maker = (p) => <Not say={p.say} wait={false} />;
export default Page;
