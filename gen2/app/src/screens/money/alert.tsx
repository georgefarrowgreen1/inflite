// Being told when a price moves, or goes past one that's been set. It's only ever for whoever sets it.
import { Empty, Sheet } from '@inflite/ui';
import type { Cash } from './sums.ts';

export function AlertSheet({ item, onClose }: { item: Cash; onClose: () => void }) { return <Sheet title={item.title} onClose={onClose}><Empty title="Price alerts can’t be set yet">What it’s worth is still in Money.</Empty></Sheet>; }
