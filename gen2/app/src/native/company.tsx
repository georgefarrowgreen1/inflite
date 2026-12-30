// A company, whether or not they own any of it, for the app to draw. Which one is in what comes after the ?.
import { Invested } from './invest.tsx';
import type { Maker } from './made.ts';
import { Not } from './wires.tsx';

const Page: Maker = (p) => { const { symbol, ...odd } = p.query, wants = symbol?.trim().toUpperCase(); return !wants || Object.keys(odd).length ? <Not say={p.say} wait={false} /> : <Invested key={wants} {...p} symbol={wants} />; };
export default Page;
