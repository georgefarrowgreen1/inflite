// The app, with the files it keeps and a ride being recorded within a test's reach as well, each only once it's asked for. It never ships.
import './hands.ts';
const parts = { kept: () => import('../../app/src/parts/kept-files.ts'), up: () => import('../../app/src/parts/uploads.ts'), ride: () => import('../../app/src/parts/ride/here.ts') }; export type Parts = typeof parts;
declare global { var parts: Parts }
Object.assign(globalThis, { parts });
