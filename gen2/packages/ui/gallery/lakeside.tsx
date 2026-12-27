// The part in ../src/more/lakeside.tsx, with the two kinds of page it holds. (The lake's drawn in two colours, as in today.tsx.)
import { Banner, Button, Field, Lakeside, Text, Typed, Welcome } from '../src/index.ts';
import type { Views } from './all.ts';

const nothing = () => {}, lake = (sky: string, land: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1400 1120"><path fill="${sky}" d="M0 0h1400v1120H0z"/><path fill="${land}" d="M0 700 300 380l240 260 260-330 600 420v390H0z"/></svg>`)}`, SNOW = lake('#eef1f4', '#ffffff'), NIGHT = lake('#1b2450', '#0c1230');
const links = <><Button kind="plain" href="#stuck">I can’t get in</Button><Button kind="plain" href="#join">I have an invitation</Button></>, actions = <><Button kind="go" wide onClick={nothing}>Sign in with a passkey</Button><Button wide onClick={nothing}>Use another device</Button></>;
export const views: Views = {
  // (on the lightest there could be, which its words have to read on as well)
  'screen, front': () => <Lakeside src={SNOW} light="snow"><Welcome orb front title="Sign in to InFlite" lead="Your face, your fingerprint or your device’s PIN signs you in." actions={actions} links={links} /></Lakeside>,
  'screen, front, gone wrong': () => <Lakeside src={NIGHT} light="night"><Welcome orb front title="Welcome back, Bartholomew-Alexander" lead="What you kept in the older one comes with you." actions={actions} links={links}><Text>What you shared wasn’t kept. Sign in, then share it again.</Text><Banner tone="bad">That passkey isn’t one InFlite knows.</Banner></Welcome></Lakeside>,
  'screen, front, being typed': () => <Lakeside src={SNOW} light="snow"><Welcome orb front title="Welcome back, Bartholomew-Alexander" hello={<Typed lines={['Good afternoon, Bartholomew-Alexander', 'Come on in']} />} actions={actions} links={links} /></Lakeside>,
  'screen, front, before the picture': () => <Lakeside light="day"><Welcome orb front title="Sign in to InFlite" actions={actions} links={links} /></Lakeside>,
  'screen, step': () => <Lakeside src={SNOW} light="snow"><Welcome title="Your recovery key" lead="It’s seven groups of letters and numbers." actions={<><Button kind="go" wide onClick={nothing}>Get back in</Button><Button wide onClick={nothing}>Back</Button></>}><Field label="Recovery key" value="" onInput={nothing} rows={2} /></Welcome></Lakeside>,
};
