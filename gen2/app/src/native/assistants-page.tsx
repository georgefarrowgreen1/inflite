// Assistants, for the app to draw: those let in, and adding one. And which are allowed here, for whoever runs InFlite (../screens/settings/assistants-mine.tsx, assistants.tsx).
import { useEffect, useRef, useState } from 'preact/hooks';
import { call, me, online, refresh, seen, useRoute } from '../data.ts';
import { TRY, toClaude } from '../parts/add-to.ts';
import { useLatest } from '../parts/doing.tsx';
import { useNow } from '../parts/now.ts';
import { useShared } from '../parts/reach.tsx';
import { came, cameSaid, newest, unchecked } from '../parts/reach-said.ts';
import type { Allows } from '@inflite/contract';
import { AddressFor } from '../screens/settings/assistants-mine.tsx';
import { appRows } from './access-page.tsx';
import { ALLOWS, assistantsPaper, everyonePaper } from './connection-paper.ts';
import type { MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { FIRST, away, runsIt, settledAs, useOver, coming } from './settled.tsx';
import { sheet, usePaper } from './wires.tsx';

const UP = { href: '/settings/assistants', label: 'Assistants' };
function Page({ at, say }: MakerProps) {
  const all = useRoute('access.list', {}), spaces = useShared(), { now, zone } = useNow(), apps = all.data?.access.filter((w) => w.kind === 'app') ?? [], had = useRef<string[] | null>(null), [opened] = useState(Date.now), [more, another] = useState(false), looked = useRef(true), on = seen.value;
  if (all.data && !had.current) had.current = apps.filter((w) => !came(w, opened)).map((w) => w.id);
  // (it's added in the assistant itself, so whether it was is asked when they're back)
  useEffect(() => { if (on && !looked.current) void refresh((n) => n === 'access.list'); looked.current = on; }, [on]);
  const fresh = newest(apps.filter((w) => !w.paused && !w.barred), had.current ?? []), not = fresh && unchecked(fresh), address = (name: string) => () => sheet((shut) => <AddressFor name={name} onClose={shut} />);
  usePaper(say, coming(all) ? undefined : assistantsPaper({ ...useOver(at), rows: appRows(apps, spaces, now, zone), ...(fresh ? { fresh: { id: fresh.id, name: fresh.name, says: `${not ? `${not} ` : ''}${cameSaid(fresh, spaces.spaces)}` } } : {}), adds: !fresh || more, tries: TRY, owner: me.value?.role === 'owner', ...(!all.data && all.error && !all.waiting ? { lost: all.error.code === 'offline' ? 'The ones you’ve let in show here once there’s a connection.' : `The ones you’ve let in couldn’t be read. ${all.error.message}` } : {}) }),
    { ...FIRST, claude: () => away(toClaude(location.origin)), 'add:ChatGPT': address('ChatGPT'), 'add:Gemini': address('Gemini'), 'add:Another assistant': address('Another assistant'), another: () => another(true) });
  return null;
}
function EveryonePage({ at, say }: MakerProps) {
  const all = useRoute('assistants.get', {}), put = useLatest<Allows>(async (who) => { await call('assistants.set', { body: { who } }); await refresh((n) => n === 'assistants.get' || n === 'access.list'); }), over = useOver(at, put.error);
  usePaper(say, all.data ? everyonePaper({ ...over, who: put.shown ?? all.data.who, connected: all.data.connected }) : all.error && !all.waiting ? lost('Which assistants are allowed', all.error, online.value, { up: UP }) : undefined, { ...FIRST, [AGAIN]: () => all.refresh(), ...Object.fromEntries(ALLOWS.map((x) => [`who:${x.id}`, () => put.put(x.id)])) });
  return null;
}
export const Assistants = settledAs(Page), Everyone = settledAs(EveryonePage, runsIt);
