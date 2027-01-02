// What's connected, for the app to draw. It asks for what the web's own page does (../screens/connections.tsx), and each one's page is still the web's.
import { me, online, useRoute } from '../data.ts';
import { BringSheet } from '../parts/bring.tsx';
import { linksOf, returned, waysOf } from '../parts/getting-in.ts';
import { useNow } from '../parts/now.ts';
import { useShared } from '../parts/reach.tsx';
import { cameBack } from '../screens/connections.tsx';
import { older } from './bits.ts';
import { GUEST, elsewherePaper } from './connection-paper.ts';
import { connectionsPaper } from './connections-paper.ts';
import { deep14 } from './here.ts';
import type { Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { UP } from './tune-bits.ts';
import { Not, sheet, usePaper, useShellSaid } from './wires.tsx';

/** (an app from before 14 is given what the web's own says) */
const Guest: Maker = ({ say }) => { usePaper(say, elsewherePaper(GUEST)); return null; };
const Page: Maker = (p) => me.value?.role === 'guest' && deep14() ? <Guest {...p} /> : !me.value || me.value.role === 'guest' ? <Not say={p.say} wait={false} /> : <All {...p} />;
export default Page;
function All({ at, say }: MakerProps) {
  const r = useRoute('connections.list', {}), access = useRoute('access.list', {}, { keep: false }), { spaces } = useShared(), clock = useNow(), shell = useShellSaid(at), was = me.value?.has.older, all = r.data && linksOf(r.data.connections, was), came = cameBack.value;
  usePaper(say, all ? connectionsPaper({ all, ways: access.data && waysOf(access.data.access, was), shared: spaces, host: location.host, now: clock.now, zone: clock.zone, back: came && returned(came, all), notes: [...shell, ...older(r, online.value, clock)] }) : r.error && !r.waiting ? lost('Your connections', r.error, online.value, { up: UP }) : undefined,
    { [AGAIN]: () => r.refresh(), file: () => sheet((shut) => <BringSheet onClose={shut} />) });
  return null;
}
