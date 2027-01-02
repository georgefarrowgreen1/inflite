// Which of the iPhone app's eight shapes a sheet has, where what's in it can't tell (../native/shape.ts): one that's still waiting, or has more in it than its shape's own. It's said from the first, so that it doesn't change under a finger as its rows come in. Nothing of it shows, here or there.
import type { Shape } from '../native/parts-deep.ts';
export const SheetIs = ({ a }: { a: Shape }) => <i hidden data-shape={a} />;
