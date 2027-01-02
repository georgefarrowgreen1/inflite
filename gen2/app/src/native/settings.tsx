// Settings, for the app to draw: the web's own list. Each part of it is the web's page.
import { useEffect } from 'preact/hooks';
import { Button, Sheet, Text, say as pass } from '@inflite/ui';
import { load, me, useRoute } from '../data.ts';
import { useDoing } from '../parts/doing.tsx';
import { faceOf } from '../parts/faces.ts';
import { connected, hurtSaid, linksOf, lostBy, lostTitle } from '../parts/getting-in.ts';
import Report from '../parts/report.tsx';
import { useLeft } from '../parts/setup.tsx';
import { useUnwritten } from '../parts/unwritten.ts';
import { useNotifying } from '../parts/you.tsx';
import { useGroups } from '../screens/settings.tsx';
import { asksMore, glassy } from './here.ts';
import type { Does, Maker } from './made.ts';
import { settingsPaper } from './settings-paper.ts';
import { picOf, sheet, usePaper, useShellSaid } from './wires.tsx';

const Settings: Maker = ({ at, query, say }) => {
  const who = me.value, all = useGroups(), left = useLeft(), doing = useDoing(), shell = useShellSaid(at), { state } = useNotifying(), unwritten = useUnwritten(), pic = picOf(who ? faceOf(who.account) : undefined);
  // (the same question the list itself asks, so it's asked once)
  const links = linksOf(useRoute('connections.list', who && who.role !== 'guest' ? {} : null, { fresh: 60e3 }).data?.connections ?? [], who?.has.older);
  // (what would be lost is asked about in the web's own sheet)
  const out = (anyway = false): Promise<unknown> => doing.run(async () => { const lost = await (await load(() => import('../session.ts'))).leave(anyway); if (lost) sheet((shut) => <Sheet of="" title={lostTitle(lost)} onClose={shut} footer={<><Button onClick={shut}>Stay signed in</Button><Button kind="bad" onClick={() => { shut(); void out(true); }}>Sign out anyway</Button></>}><Text>{lostBy(lost)}</Text></Sheet>); });
  const does: Does = { report: () => sheet((shut) => <Report of={{ kind: 'problem' }} onClose={shut} />), out: () => out() };
  useEffect(() => { if (doing.error) pass(doing.error.message); }, [doing.error]);
  usePaper(say, asksMore(query) ? null : !who || !all ? undefined : settingsPaper({ name: who.name, first: all.first, face: { id: who.account, name: who.name, ...(pic ? { pic } : {}) }, phone: all.phone, groups: all.groups, left: left ?? [], leaving: !!doing.busy, notes: shell, glassy: glassy(), theme: who.theme, notifying: state, morning: who.morning, links: links.filter(connected).length, hurt: hurtSaid(links), unwritten: !!unwritten }), does);
  return null;
};
export default Settings;
