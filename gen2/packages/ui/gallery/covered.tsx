// A sheet with something in it that's locked just now (../src/more/covered.tsx).
import { Button, Covered } from '../src/index.ts';
import type { Views } from './all.ts';

const none = () => {};
export const views: Views = {
  covered: () => <div class="i-locked"><Covered title="Money is locked" says="It’s still as you left it." onClose={none} actions={<Button kind="go">Open with Face ID</Button>} /></div>,
  'covered-leaving': () => <div class="i-locked"><Covered title="Leave without saving?" says="Money is locked. It’s still as you left it." onClose={none} actions={<><Button kind="bad">Throw it away</Button><Button kind="go">Open with Face ID</Button></>} /></div>,
};
