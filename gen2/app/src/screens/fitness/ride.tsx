// Going out, or riding in, at /fitness/ride: Record, Astra and planning a route, then the routes that are kept.
import type { ComponentType } from 'preact';
import { useState } from 'preact/hooks';
import { Beside, Button, Card, Row, Rows, Stack, Text, Tile } from '@inflite/ui';
import { useTitle, type ScreenProps } from '../../router.ts';
import { Kept } from './routes/list.tsx'; import { Top } from './top.tsx';

const Ride: ComponentType<ScreenProps> = ({ query }) => {
  useTitle('Ride'); const [files, bring] = useState<File[] | null>(null);
  return <Stack><Top on="ride" /><Beside side={<Kept at="/fitness/ride" quiet query={query} files={files} bring={bring} />}>
    <Card title={<Text as="span" size={5} strong>Record</Text>} actions={<Button kind="go" glyph="record" href="/fitness/record">Record one now</Button>}><Text>A ride, a run or a walk, with this phone or computer and any sensors you have.</Text></Card>
    <Rows><Row wrap lead={<Tile glyph="astra" />} title="Astra" detail="Ride indoors, on a smart trainer" href="/astra" /><Row wrap lead={<Tile glyph="route" />} title="Plan a route" detail="A loop from your door, or there and back" href="/fitness/routes/new" /></Rows></Beside></Stack>;
};
export default Ride;
