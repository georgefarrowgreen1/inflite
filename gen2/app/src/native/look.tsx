// Look and icon, for the app to draw: what the web's own page changes (../screens/settings/you.tsx), and the app's icon as that page asks the app for it (../parts/this-iphone.tsx).
import { useEffect, useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import { me, online } from '../data.ts';
import { ask, hello, latest, plainly, type HomeIcon } from '../native.ts';
import { useLatest } from '../parts/doing.tsx';
import { ICONS } from '../parts/icons.ts';
import { useMayMail } from '../parts/mail-access.ts';
import ShowsSheet from '../parts/shows.tsx';
import { NONE, hidden } from '../parts/shows.ts';
import { UNITS, UNITS_SAID } from '../parts/units.tsx';
import { units, type Units } from '../parts/words.ts';
import { changeYou } from '../parts/you.tsx';
import { APPS, KEEP_ONE, USUAL, besideSaid, pinnedAfter } from '../screens/settings/you.tsx';
import { lookPaper, themeOf } from './look-paper.ts';
import type { Maker, MakerProps } from './made.ts';
import { Not, sheet, tried, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => !me.value ? <Not say={p.say} wait={false} /> : <All {...p} />;
export default Page;
function All({ at, say }: MakerProps) {
  const who = me.value!, mail = useMayMail(), shell = useShellSaid(at), [icon, choose] = useState(''), theme = useLatest((t: 'auto' | 'light' | 'dark') => changeYou({ theme: t })), pins = useLatest((pinned: string[]) => changeYou({ pinned })), said = useLatest((u: Units) => changeYou({ units: u }));
  useEffect(() => { void latest(); }, []);
  const u = said.shown ?? units.value, pinned = pins.shown ?? (who.pinned.length ? who.pinned : USUAL), is = hello.value?.icon, wrong = theme.error ?? pins.error ?? said.error, apps = APPS.filter(([id]) => id !== 'mail' || mail);
  const pick = async (to?: string) => { if (icon || to === is || !ICONS.some((i) => i.value === to)) return; choose(to!); await tried(async () => { hello.value = await plainly(ask('icon', { name: to as HomeIcon })); }); choose(''); };
  usePaper(say, lookPaper({ theme: theme.shown ?? who.theme, icon: is && (icon || is), icons: ICONS, units: UNITS.map((x) => ({ id: x.id, label: x.label, on: u[x.id], options: x.options })), unitsSaid: UNITS_SAID, today: hidden(who.day ?? NONE), beside: apps.map(([id, label]) => ({ id, label, on: pinned.includes(id) })), besideSaid: besideSaid(mail), off: !online.value, notes: shell, wrong: wrong?.message }),
    { theme: (to) => { const t = themeOf(to); if (t) theme.put(t); }, icon: pick, shows: () => sheet((shut) => <ShowsSheet onClose={shut} />),
      ...Object.fromEntries(UNITS.map((x) => [`unit:${x.id}`, (to?: string) => { if (x.options.some((o) => o.value === to)) said.put({ ...u, [x.id]: to } as Units); }])),
      ...Object.fromEntries(apps.map(([id]) => [`pin:${id}`, (to?: string) => { const next = pinnedAfter(pinned, id, to ? to === 'on' : !pinned.includes(id), mail); pins.put(next ?? pinned); if (!next) pass(KEEP_ONE); }])) });
  return null;
}
