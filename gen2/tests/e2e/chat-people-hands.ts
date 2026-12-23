// The app, with Chat's own client here within a test's reach: talk, as ../../app/src/chat/index.ts has it. It never ships.
import './hands.ts'; import * as talk from '../../app/src/chat/index.ts';
declare global { var talk: typeof import('../../app/src/chat/index.ts') }
globalThis.talk = talk;
