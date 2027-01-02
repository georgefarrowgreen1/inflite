// Astra in the iPhone app: the trainer and the strap it joins there (parts/ride/trainer.ts), which one of those near it to use, and which it was before. Only fetched in the app.
import type { Host } from '@inflite/astra';
import { render } from 'preact'; import { useEffect, useState } from 'preact/hooks';
import { Button, Row, Rows, Sheet, Stack, Text } from '@inflite/ui';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { appBluetooth, hearts, type Joined, type Role } from '../../parts/ride/trainer.ts';
import * as app from '../../native.ts';
import type { Mine } from './db.ts';
import { joinedOf, joins, storeWith as kept } from './joined.ts';
export { joinedOf, joins };


/** The app forgets it, and so does this page. */
export async function forget(mine: Mine, role: Role, id: string): Promise<void> { if (role === 'heart') await app.ask('ride.sensors', { how: 'forget', id }); else app.trainer.value = await app.ask('trainer', { how: 'forget', id }); if ((await joinedOf(mine))[role]?.id === id) await joins(mine, role, undefined); }

export const storeWith = (real: Host['store'], mine: Mine): Host['store'] => kept(real, mine, (role, id) => forget(mine, role, id));
/** What the engine has for Bluetooth here; undefined for an app that's too old to join a trainer. */
export async function bluetoothFor(mine: Mine): Promise<Host['bluetooth']> {
  if (!app.hello.peek()) await Promise.race([app.latest(), new Promise((ok) => setTimeout(ok, 3000))]); if (!app.hello.peek()?.can.trainer) return undefined;
  return appBluetooth({ ask: app.ask, now: app.trainer, choose, joined: () => joinedOf(mine), join: (role, one) => { void joins(mine, role, one).catch(() => {}); } });
}

/* ---- which it is ---- */
export interface Near { id: string; name: string; state: 'found' | 'on' | 'away' }
/** Those of the kind that are near, or were theirs before. It answers when there's something new, or in a few seconds, so it's asked again for as long as they're looking. */
export async function near(role: Role): Promise<Near[]> { const all = role === 'heart' ? hearts((await app.plainly(app.ask('ride.sensors', { how: 'find' }))).sensors) : (await app.plainly(app.ask('trainer', { how: 'find' }))).found; return all.map(({ id, name, state }) => ({ id, name: name || (role === 'heart' ? 'A heart strap' : 'A trainer'), state })); }
export const NEAR = { found: 'Near you', on: 'Connected', away: 'Not heard just now' } as const;
const LOOK = { trainer: ['Your trainer', 'Turn it on, and shut any other app that’s using it.'], heart: ['Heart rate', 'Put your strap on, so that it wakes.'] } as const;
/** Over whatever's there, the engine's own screen too: they pick one, or shut it. */
function choose(role: Role): Promise<Joined | null> {
  return new Promise((ok) => { const box = document.createElement('div'), done = (one: Joined | null) => { render(null, box); box.remove(); ok(one); }; document.body.appendChild(box); render(<Choose role={role} done={done} />, box); });
}
function Choose({ role, done }: { role: Role; done: (one: Joined | null) => void }) {
  const doing = useDoing(), [found, set] = useState<Near[]>([]), [n, again] = useState(0), [title, how] = LOOK[role];
  useEffect(() => { let on = true; void (async () => { while (on) { const r = await doing.run(() => near(role), 'find'); if (!on || !r.ok) return; set(r.got); await new Promise((next) => setTimeout(next, 300)); } })(); return () => { on = false; }; }, [n]);
  return <Sheet title={title} onClose={() => done(null)}><Stack gap={4}><Text tone="mut">{how}</Text>
    <div data-shape="c"><Rows>{found.map((s) => <Row key={s.id} title={s.name} detail={NEAR[s.state]} onOpen={() => done({ id: s.id, name: s.name })} />)}{!doing.error && <Row title={found.length ? 'Looking for others' : 'Looking'} />}</Rows></div>
    <Trouble of={doing.error} />{doing.error && <Button onClick={() => again(n + 1)}>Try again</Button>}</Stack></Sheet>;
}
