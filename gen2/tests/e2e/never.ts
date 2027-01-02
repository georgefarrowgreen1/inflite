// The app's own side of things within a test's reach, besides what hands.ts has: who makes each page, how long each wait is, every address there is, and what couldn't be shown. It never ships.
import './hands.ts';
import { PAGES } from '../../app/src/native/pages.ts'; import { WAITS } from '../../app/src/native/run.tsx'; import { missed } from '../../app/src/native/stand-in.ts'; import { ways } from '../../app/src/router.ts'; import { useEffect } from 'preact/hooks';
const never = { PAGES, WAITS, missed, ways, useEffect }; export type Never = typeof never;
declare global { var never: Never }
globalThis.never = never;
