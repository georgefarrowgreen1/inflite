// Looking ahead: what dividends could come to, with every guess in it a control.
import { Button, Empty } from '@inflite/ui';
import type { MoneyScreen } from './sums.ts';

export default function Ahead(_: MoneyScreen) { return <Empty title="Looking ahead isn’t here yet" action={<Button href="/money">Go to Money</Button>}>InFlite can’t work out what your dividends could come to yet. What you hold is in Money.</Empty>; }
