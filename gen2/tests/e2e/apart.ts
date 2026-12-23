// hands.ts for tests of how the app's parts are loaded: signing in stays in a file of its own, as it does in the real one, and is
// only fetched when a test first uses it. It never ships.
import '../../app/src/main.tsx';
import * as data from '../../app/src/data.ts'; import * as router from '../../app/src/router.ts'; import { say } from '@inflite/ui'; import type { Hands } from './hands.ts';
type Any = Record<string, (...a: unknown[]) => unknown>;
globalThis.hands = { data, router, say, session: new Proxy({}, { get: (_, name: string) => async (...a: unknown[]) => (await import('../../app/src/session.ts') as unknown as Any)[name]!(...a) }) as Hands['session'] };
