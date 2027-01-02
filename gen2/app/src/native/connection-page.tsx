// One connection, for the app to draw. Connecting it, its keys, and stopping it, are the web's own sheets (../parts/connect.tsx, ../screens/connections.tsx).
import { useEffect, useRef, useState } from 'preact/hooks';
import { Sheet, say as pass } from '@inflite/ui';
import { callIt } from '@inflite/contract/whence.ts';
import { me, online, refresh, useRoute } from '../data.ts';
import { Connect } from '../parts/connect.tsx';
import { useLatest } from '../parts/doing.tsx';
import { DRIVE } from '../parts/drive.ts';
import { Missed } from '../parts/fit/from.tsx';
import { connected, kindOf, linksOf, type Connection } from '../parts/getting-in.ts';
import { usePhone } from '../parts/in-app.ts';
import { useLooked } from '../parts/looked.ts';
import { useNow } from '../parts/now.ts';
import { at as here, go } from '../router.ts';
import { DID, Disconnect, HERE, useKeeping } from '../screens/connections.tsx';
import { choose, useTold } from '../screens/fitness/source-reads.ts';
import { missedSaid, stillOf, stillSaid } from '../screens/fitness/sources-said.ts';
import { older } from './bits.ts';
import { connectionPaper, elsewherePaper } from './connection-paper.ts';
import type { MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import type { Page as Paper } from './settled-bits.ts';
import { FIRST, settledAs, useOver, usePhoneHealth } from './settled.tsx';
import { sheet, usePaper } from './wires.tsx';

const UP = { href: '/settings/connections', label: 'Connections' }, GONE: Paper = { title: 'That connection', look: 'plain', up: UP, parts: [{ id: 'stand:gone', k: 'say', text: 'That connection isn’t here.' }] };
function Page(p: MakerProps) {
  const guest = me.value!.role === 'guest', all = useRoute('connections.list', guest ? null : {}), id = p.id!, list = all.data && linksOf(all.data.connections, me.value?.has.older), c = id === DRIVE ? undefined : list?.find((x) => x.id === id), drive = id === DRIVE && !guest;
  // (somewhere to keep files is looked after with them, as on the web)
  useEffect(() => { if (drive) go('/settings/storage', { replace: true }); }, [drive]);
  return c ? <One key={c.id} {...p} of={c} all={list!} stale={older(all, online.value, useNowOnce())} /> : <Without {...p} id={id} guest={guest} none={!!list && !drive} error={all.error && !all.waiting ? all.error : null} again={() => all.refresh()} />;
}
const useNowOnce = () => { const { now, zone } = useNow(); return { now, zone }; };
function Without({ say, id, guest, none, error, again }: MakerProps & { id: string; guest: boolean; none: boolean; error: Parameters<typeof lost>[1] | null; again: () => void }) {
  const { data, waiting } = useRoute('moves.list', none && id.startsWith('gen1-') ? {} : null), part = data?.moves.flatMap((m) => m.parts).find((p) => p.id === id), name = HERE[id];
  usePaper(say, guest ? elsewherePaper({ title: 'Connections', text: 'Guests can’t connect anything. You see what’s shared with you. To connect your own calendars, ask whoever invited you to make you a member.', go: { label: 'See Settings', href: '/settings' } }) : !none ? error ? lost('That connection', error, online.value, { up: UP }) : undefined : waiting ? undefined
    : data && !data.moves.length && !data.unsaid && me.value?.has.gen1 && !me.value.has.older && name ? elsewherePaper({ title: name, text: 'It’s kept here now. There’s nothing to connect for it.', go: { label: 'See them all', href: '/settings/connections' } })
    : part?.state === 'moved' ? elsewherePaper({ title: part.name, text: 'It’s kept here now. This came from the older InFlite, and has moved here. There’s nothing to connect any more.', go: { label: 'See how it moved', href: '/settings/moved' } }) : GONE, { [AGAIN]: again });
  return null;
}
/** The web's own way to connect it, on a sheet. A key that's shown once stays until it's been copied, though it's connected by then. */
function Joining({ of: c, called, again, title, shut, onDone }: { of: Connection; called?: string; again?: boolean; title: string; shut: () => void; onDone: (id?: string) => void }) { return <Sheet of="" title={title} onClose={shut}><Connect of={c} {...(called ? { called } : {})} {...(again ? { again: true } : {})} onDone={(id) => { shut(); onDone(id); }} /></Sheet>; }
function One({ at, say, of: c, all, stale }: MakerProps & { of: Connection; all: Connection[]; stale: ReturnType<typeof older> }) {
  const clock = useNow(), on = connected(c), name = callIt(c.name, true), kind = c.many ? kindOf(c, all) : undefined, log = useRoute('connections.log', on ? { params: { id: c.id } } : null), [few, less] = useState(true), phone = usePhone(), ours = usePhoneHealth(), health = c.id === 'apple-health' && !!phone && !!ours, shutIt = useRef(() => {});
  const { set, done, doing } = useKeeping(c, all, { added: () => shutIt.current() }), fits = c.reads.includes('activity'), fit = useLooked(fits, 60e3).data, told = useTold(fits && fit?.home === 'here')?.find((t) => t.source === c.id), home = fit?.home === 'here' ? fit : null, still = home ? stillOf(c, told, all, home.waiting) : null;
  const sends = useLatest((strava: boolean) => choose({ strava })), notes = useLatest((stravaNotes: boolean) => choose({ stravaNotes })), over = useOver(at, doing.error, sends.error, notes.error);
  const join = (o: { of?: Connection; called?: string; again?: boolean; title: string; then?: (id?: string) => void }) => () => sheet((shut) => <Joining of={o.of ?? c} title={o.title} shut={shut} onDone={o.then ?? (() => {})} {...(o.called ? { called: o.called } : {})} {...(o.again ? { again: true } : {})} />);
  usePaper(say, connectionPaper({ ...over, notes: [...over.notes, ...stale], of: c, log: log.data?.log.map((l) => ({ at: l.at, say: l.say, did: DID[l.did] })) ?? null, few, busy: !!doing.busy, ...clock, many: !!kind, ...(health ? { phone: on && ours === 'on' ? 'on' : 'off' } : {}), ...(still !== null ? { still: stillSaid(still, c) } : {}), ...(told?.missed ? { missed: missedSaid(told.missed) } : {}), ...(c.id === 'strava' && home ? { sends: { on: sends.shown ?? home.settings.strava, notes: notes.shown ?? home.settings.stravaNotes } } : {}) }), {
    ...FIRST, connect: join({ title: c.name, then: (id) => { void done(id); } }), sign: join({ again: true, title: 'Sign in again', then: () => { pass(`${name} is connected again`); void refresh((n, s) => s === 'live' || n === 'day.get'); } }), 'strava-again': join({ again: true, title: 'Sign in to Strava again' }),
    anew: join({ again: true, title: c.id === 'apple-health' ? 'A new prompt' : `A new key for ${callIt(c.name)}` }), another: join({ ...(kind ? { of: kind } : {}), called: 'this calendar', title: 'Add another calendar', then: (id) => { void done(id); } }),
    sync: () => set({ sync: true }, `Reading ${callIt(c.name)} now`), pause: () => set({ paused: c.state !== 'paused' }, c.state === 'paused' ? `${name} is going again` : `${name} is paused`), end: () => sheet((shut) => <Disconnect of={c} onClose={shut} />), all: () => less(false),
    phone: () => phone && sheet((shut) => <Sheet of="" title={c.name} onClose={shut}><phone.HealthHere of={c} on={on} onDone={() => { shut(); void refresh((n, s) => s === 'live' || n === 'access.list'); pass('This iPhone sends it now'); }} /></Sheet>),
    missed: () => told && sheet((shut) => <Missed of={c} told={told} onClose={shut} />), strava: (v) => { if (v) sends.put(v === 'on'); }, notes: (v) => { if (v) notes.put(v === 'on'); } });
  return null;
}
export default settledAs(Page);
