// The app, with what it's made of within a test's reach: hands.data, hands.session, hands.router. It never ships.
import '../../app/src/main.tsx';
import * as data from '../../app/src/data.ts'; import * as router from '../../app/src/router.ts'; import * as session from '../../app/src/session.ts';
const hands = { data, router, session }; export type Hands = typeof hands;
declare global { var hands: Hands }
globalThis.hands = hands;
