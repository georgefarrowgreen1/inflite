// One investment of theirs, for the app to draw.
import { Invested } from './invest.tsx';
import type { Maker } from './made.ts';
import { Not } from './wires.tsx';

const Page: Maker = (p) => !p.id || Object.keys(p.query).length ? <Not say={p.say} wait={false} /> : <Invested key={p.id} {...p} />;
export default Page;
