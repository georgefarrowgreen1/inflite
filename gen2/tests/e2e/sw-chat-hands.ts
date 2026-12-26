// The app, with Chat's own way in (app/src/chat/index.ts) within a test's reach as well: hands.data, hands.session, hands.router, and talks. It never ships.
import './hands.ts'; import * as talks from '../../app/src/chat/index.ts';
export type Talks = typeof talks;
declare global { var talks: Talks }
globalThis.talks = talks;
