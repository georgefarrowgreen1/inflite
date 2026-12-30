// A plan, an event or a to-do, for the app to draw.
import type { Maker } from './made.ts';
import { Not } from './wires.tsx';

const Page: Maker = ({ say }) => <Not say={say} wait={false} />;
export default Page;
