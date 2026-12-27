// hands.ts, and Day's card about notifications by itself, over what Day would show instead. It never ships.
import './hands.ts';
import { render } from 'preact'; import { Card, Frame, Stack, Title } from '@inflite/ui';
import { Reaching } from '../../app/src/parts/reaching.tsx';
declare global { var reaching: () => void }
globalThis.reaching = () => render(<Frame place="day"><Stack><Title title="Wednesday" /><Reaching><Card title="Finish setting up">3 things left</Card></Reaching></Stack></Frame>, document.querySelector('#app')!);
