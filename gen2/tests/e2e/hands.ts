// The app, with what it's made of within a test's reach: hands.data, hands.session, hands.router, hands.say, hands.unreads. It never ships.
import '../../app/src/main.tsx';
import * as data from '../../app/src/data.ts'; import * as router from '../../app/src/router.ts'; import * as session from '../../app/src/session.ts'; import { missed } from '../../app/src/native/stand-in.ts'; import { say } from '@inflite/ui';
const hands = { data, router, session, say, unreads: missed }; export type Hands = Omit<typeof hands, 'unreads'> & Partial<Pick<typeof hands, 'unreads'>>;
declare global { var hands: Hands }
globalThis.hands = hands;
