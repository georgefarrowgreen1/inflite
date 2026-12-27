// The app, with Chat within a test's reach as well: hands.data, hands.session, hands.router, and chats. It never ships.
import './hands.ts'; import * as chats from '../../app/src/chat.ts';
export type Chats = typeof chats;
declare global { var chats: Chats }
globalThis.chats = chats;
