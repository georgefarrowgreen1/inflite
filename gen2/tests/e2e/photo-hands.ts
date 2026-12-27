// The app, with how a photo is cut within a test's reach as well: hands.ts, and cut. It never ships.
import './hands.ts';
import { cut } from '../../app/src/parts/crop.ts';
declare global { var cut: typeof import('../../app/src/parts/crop.ts').cut }
globalThis.cut = cut;
