// Writing an email, for the app to draw. It's always read off the web's own page (reader.ts, lines.ts), which is where it's written: its words, who it's to, its files and its plan are that page's, and
// it keeps them as they're typed. The app sets out what's read in its own way (ios/Native/Pages/WriteMailPage.swift, Sums/LetterSums.swift), by what the page calls each thing.
import type { Maker } from './made.ts';
import { Not } from './wires.tsx';

const Page: Maker = (p) => <Not say={p.say} wait={false} />;
export default Page;
