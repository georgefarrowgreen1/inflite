// What can get in, for the app to draw. Ending one is asked about by the web's own sheet, and so is ending everything (../parts/ender.tsx, ../screens/access.tsx): a passkey's asked for just as it is there.
import { useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import { call, confirmThen, me, online, refresh, useRoute } from '../data.ts';
import { standsAs } from '../parts/assistant-rows.tsx';
import { useDoing } from '../parts/doing.tsx';
import { Ender } from '../parts/ender.tsx';
import type { Way } from '../parts/getting-in.ts';
import { useNow } from '../parts/now.ts';
import { useShared } from '../parts/reach.tsx';
import { useWhich } from '../parts/ways-back.tsx';
import { count } from '../parts/words.ts';
import { NotMe } from '../screens/access.tsx';
import { accessPaper } from './access-paper.ts';
import { useAsked } from './asked.tsx';
import type { MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { UP, goes } from './settled-bits.ts';
import { FIRST, settledAs, useOver } from './settled.tsx';
import { sheet, usePaper } from './wires.tsx';

/** The assistants as rows, here and on their own page. */
export const appRows = (all: Way[], spaces: ReturnType<typeof useShared>, now: number, zone: string) => all.map((w) => { const { is, detail } = standsAs(w, spaces, now, zone); return goes(`app:${w.id}`, w.name, { detail, end: is, href: `/settings/access/${encodeURIComponent(w.id)}` }); });
function Page({ at, say }: MakerProps) {
  const all = useRoute('access.list', {}), { now, zone } = useNow(), [few, less] = useState(true), doing = useDoing(), which = useWhich(), spaces = useShared(), d = all.data, asked = useAsked(d?.held), over = useOver(at, doing.error), ways = d?.access ?? [];
  const others = async () => { const r = await doing.run(() => confirmThen(() => call('signout.others'))); if (r.ok) { await refresh((n, s) => n === 'access.list' || n === 'me.get' || s === 'live'); pass(`${count(r.got.ended, 'device')} signed out`); } };
  usePaper(say, !d ? all.error && !all.waiting ? lost('This list', all.error, online.value, { up: UP }) : undefined : accessPaper({ ...over, ways, older: me.value?.has.older, recent: d.recent, few, busy: !!doing.busy, which, apps: (x) => appRows(x, spaces, now, zone), asked: asked.parts, now, zone }),
    { ...FIRST, ...asked.does, [AGAIN]: () => all.refresh(), others, all: () => less(false), notme: () => sheet((shut) => <NotMe onClose={shut} />), ...Object.fromEntries(ways.map((w) => [`end:${w.id}`, () => sheet((shut) => <Ender of={w} older={ways.some((x) => x.id === 'gen1')} onClose={shut} />)])) });
  return null;
}
export default settledAs(Page);
