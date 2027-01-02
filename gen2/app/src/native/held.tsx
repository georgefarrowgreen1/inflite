// One investment of theirs, for the app to draw.
import { Invested } from './invest.tsx';
import { asksMore } from './here.ts'; import type { Maker } from './made.ts';
import { Not } from './wires.tsx';

const Page: Maker = (p) => !p.id || asksMore(p.query) ? <Not say={p.say} wait={false} /> : <Invested key={p.id} {...p} />;
export default Page;
