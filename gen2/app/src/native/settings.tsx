import { useEffect } from 'preact/hooks';
import type { Maker } from './made.ts';

const Page: Maker = ({ say }) => { useEffect(() => { say(null); }, []); return null; };
export default Page;
