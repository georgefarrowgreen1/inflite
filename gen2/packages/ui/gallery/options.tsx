// A page of settings that says what each thing is set to (../src/more/options.tsx).
import { useState } from 'preact/hooks';
import { Away, BeforeAt, Button, OneOf, Setting, SettingPage, Row, Rows, Switch } from '../src/index.ts';
import type { Views } from './all.ts';

const none = () => {};
function New({ error }: { error?: string }) { const [v, set] = useState('rides'); return <BeforeAt label="Choose a name" domain="marsh.example" value={v} onInput={set} onEnter={none} error={error} hint="Mail to it will come straight here." />; }
function Tell() { const [v, set] = useState<'people' | 'all' | 'none'>('people'); return <OneOf label="Tell me about" value={v} onChange={set} options={[{ value: 'people', label: 'People' }, { value: 'all', label: 'Everything' }, { value: 'none', label: 'Nothing' }]} />; }
export const views: Views = {
  options: () => <SettingPage foot={<Button kind="sun" wide glyph="plus">Add an address</Button>}>
    <Rows><Setting big title="maya@marsh.example" detail="Maya, your main address" onOpen={none} /><Setting title="Other addresses" value="6" onOpen={none} /></Rows>
    <Rows><Setting title="maya" mark="Main" value="Maya" onOpen={none} /><Setting title="shop" value="Maya Okafor at the Marsh Shop and Bakery" onOpen={none} /><Setting title="maya.okafor.long.address@post.example" value="Signed out" bad onOpen={none} /><Setting title="What InFlite takes from mail" onOpen={none} /></Rows>
    <Rows><Row title="Keep mail to other names" end={<Switch label="Keep mail to other names" on onChange={none} />} /></Rows></SettingPage>,
  'option-new': () => <SettingPage><New /><New error="You already have rides@marsh.example." /></SettingPage>,
  'option-one': () => <SettingPage><Tell /><Away onClick={none}>Remove</Away></SettingPage>,
};
