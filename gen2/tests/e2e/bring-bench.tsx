// bench.tsx with what bring.test.ts tries: the page whose last row brings a file in, and an event’s own page. It never ships.
import './bench.tsx';
import { render } from 'preact';
import { Frame, Stack, Title } from '@inflite/ui';
import Connections from '../../app/src/screens/connections.tsx'; import OneItem from '../../app/src/screens/item.tsx';

const Event = ({ id, on }: { id: string; on?: string }) => <Stack><Title title="Day" /><OneItem pane={false} params={{ id }} query={on ? { on } : {}} /></Stack>;
const out = { bring: () => <Stack><Title title="Settings" /><Connections pane={false} params={{}} query={{}} /></Stack>, event: Event };
declare global { var tryOut: (view: keyof typeof out, props?: { id?: string; on?: string }) => void }
globalThis.tryOut = (view, props = {}) => { const V = out[view]; render(<Frame place="day"><V key={JSON.stringify([view, props, Date.now()])} {...props as { id: string }} /></Frame>, document.querySelector('#app')!); };
