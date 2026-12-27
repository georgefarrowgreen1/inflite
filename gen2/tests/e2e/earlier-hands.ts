// hands.ts, with what Ask remembers as well. It never ships.
import './hands.ts';
import * as memory from '../../app/src/screens/ask/memory.ts';
declare global { var asks: typeof memory }
globalThis.asks = memory;
