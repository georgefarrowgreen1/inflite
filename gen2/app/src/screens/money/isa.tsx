// This tax year's ISA: what's gone in, and what's left of the allowance.
import { Button, Empty } from '@inflite/ui';
import type { MoneyScreen } from './sums.ts';

export default function Isa(_: MoneyScreen) { return <Empty title="ISAs aren’t here yet" action={<Button href="/money">Go to Money</Button>}>InFlite can’t count what you’ve paid into one yet. Your accounts are in Money.</Empty>; }
