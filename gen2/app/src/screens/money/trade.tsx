// Writing down a buy or a sale. It's only ever written down: nothing is bought.
import { Empty, Sheet } from '@inflite/ui';
import type { Cash } from './sums.ts';

export function TradeSheet({ item, onClose }: { item: Cash; onClose: () => void }) { return <Sheet title={item.title} onClose={onClose}><Empty title="Buys and sales can’t be written down yet">How many you have and what they cost can still be changed.</Empty></Sheet>; }
