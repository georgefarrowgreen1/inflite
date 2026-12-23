// Dividends: what's coming, what's been paid, and the tax year.
import { Button, Empty } from '@inflite/ui';
import type { MoneyScreen } from './sums.ts';

export default function Income(_: MoneyScreen) { return <Empty title="Dividends aren’t here yet" action={<Button href="/money">Go to Money</Button>}>InFlite can’t work out what your investments have paid you yet. What you’ve written down is in Money.</Empty>; }
