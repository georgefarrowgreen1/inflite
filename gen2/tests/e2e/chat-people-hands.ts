// The app, with Chat's own client here within a test's reach: talk, as ../../app/src/chat/index.ts has it, and home, where chats are kept. It never ships.
import './hands.ts'; import * as talk from '../../app/src/chat/index.ts'; import { home } from '../../app/src/chat/home.ts';
declare global { var talk: typeof import('../../app/src/chat/index.ts'); var chatHome: typeof import('../../app/src/chat/home.ts').home }
globalThis.talk = talk; globalThis.chatHome = home;
