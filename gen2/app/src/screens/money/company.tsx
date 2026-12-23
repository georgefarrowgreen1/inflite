// One company, fund or anything else with a price: what it's done, and what's yours of it. At /money/held/<its item>, or /money/company?symbol=
import { Button, Empty } from '@inflite/ui';
import type { MoneyScreen } from './sums.ts';

export default function Company(_: MoneyScreen) { return <Empty title="One investment by itself isn’t here yet" action={<Button href="/money">Go to Money</Button>}>InFlite can’t show what its price has done yet. What you’ve written down is in Money.</Empty>; }
