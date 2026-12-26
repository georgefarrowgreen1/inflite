// For what's never written to this device, such as what can get in: with no connection there's nothing to show, and that's
// not because it hasn't been opened here.
import type { ComponentProps } from 'preact';
import { Empty } from '@inflite/ui';
import { online } from '../data.ts';
import { Ready } from './state.tsx';

export const LiveOnly = ((p: ComponentProps<typeof Ready>) => !online.value && p.of.data === undefined ? <Empty title="You’re offline">{`${p.what} ${/^Your .*s$/.test(p.what ?? '') ? 'aren’t' : 'isn’t'} kept on this device, for safety. Connect to see ${/^Your .*s$/.test(p.what ?? '') ? 'them' : 'it'}.`}</Empty> : <Ready {...p} />) as typeof Ready;
