// Notifications, for the app to draw: what the web's own page changes (../parts/notifications.tsx), with its quiet hours, morning summary and places on the sheets it has for them.
import { useEffect, useState } from 'preact/hooks';
import { Sheet, say as pass } from '@inflite/ui';
import { sifted } from '@inflite/client';
import { home } from '../chat/home.ts';
import { call, load, me, online, refresh, useRoute } from '../data.ts';
import { ask, plainly } from '../native.ts';
import { amountsSaid } from '../parts/amounts-row.tsx';
import { useDoing, useLatest } from '../parts/doing.tsx';
import { Quiet, useTest } from '../parts/notifications.tsx';
import { groupsOf } from '../parts/notified.ts';
import { useMayMail } from '../parts/may-mail.tsx';
import { useNow } from '../parts/now.ts';
import { Morning, changeYou, notifyingSaid, useNotifying } from '../parts/you.tsx';
import { whereOn } from '../screens/weather/telling.ts';
import { noticesPaper } from './notices-paper.ts';
import type { MakerProps } from './made.ts';
import { FIRST, settledAs, useOver, coming } from './settled.tsx';
import { sheet, tried, usePaper } from './wires.tsx';

type Ride = 'all' | 'apps' | 'none'; const again = () => refresh((n) => n === 'push.list');
const Hours = ({ shut }: { shut: () => void }) => <Sheet of="" title="Quiet hours" onClose={shut}><Quiet /></Sheet>;
const Mornings = ({ shut }: { shut: () => void }) => { const it = useNotifying(); return <Sheet of="" title="Morning summary" onClose={shut}><Morning notifying={it} /></Sheet>; };
function Page({ at, say }: MakerProps) {
  const who = me.value!, guest = who.role === 'guest', it = useNotifying(), turning = useDoing(), doing = useDoing(), list = useRoute('push.list', {}), { went, came, test, send } = useTest(), mails = useMayMail(), { now, zone, today } = useNow(), [whole, show] = useState<string[]>([]);
  const kinds = useLatest((off: string[]) => changeYou({ off: off as never })), ride = useLatest((to: Ride) => changeYou({ ride: to })), off = kinds.shown ?? who.off ?? [], where = useRoute('weather.choices', {}, { fresh: 60e3 }).data;
  const money = useRoute('money.get', guest ? null : {}, { fresh: 60e3 }), plan = money.data?.plan, shut = sifted('money.get', true) === undefined, amounts = useLatest(async (to: boolean) => { await call('money.plan', { body: { amounts: to } }); await refresh((n) => n === 'money.get'); }), sum = amounts.shown ?? !!plan?.amounts;
  const older = useRoute('notices.older', who.has.gen1 && !guest && who.has.older !== 'gone' ? {} : null, { fresh: 60e3 }).data?.morning, gone = it.state === 'on' && !!list.data && !list.stale && !list.data.devices.some((d) => d.here);
  useEffect(() => { if (gone) void load.quietly(() => import('../notices.ts')).then((n) => n.stayOn()).catch(() => {}); }, [gone]);
  const over = useOver(at, turning.error, doing.error, test.error, kinds.error, ride.error, amounts.error), missed = list.data?.missed ?? [], does = (name: string, f: () => Promise<unknown>, after = '') => doing.run(async () => { await f(); await again(); }, name).then((r) => { if (r.ok && after) pass(after); });
  usePaper(say, noticesPaper({ ...over, waits: coming(list), state: it.state, why: it.state ? notifyingSaid(it.state) : '', turning: turning.busy as '' | 'on' | 'off', canSettings: true, quiet: who.quiet, morning: who.morning ?? null, older: !!older && !older.brought, ride: ride.shown ?? who.ride ?? 'all', off_: off, mails: !!mails, guest, chats: home.value === 'here', where: where ? whereOn(where) : 'Where you’re told of them',
    amounts: guest || shut ? null : { on: sum, ready: !!plan, says: plan ? amountsSaid(sum, plan.evening, money.data?.older) : money.error && !money.waiting ? money.error.code === 'offline' ? 'What you’ve chosen comes when you’re online.' : money.error.message : 'One moment' },
    devices: list.data?.devices ?? null, lost: !list.data && list.error && !list.waiting ? list.error.code === 'offline' ? 'Your devices show here once there’s a connection.' : `Your devices couldn’t be read. ${list.error.message}` : undefined, missed, whole, went, came: came && !!went?.some((x) => list.data?.devices.some((d) => d.here && d.id === x.id)), busy: test.busy ? 'test' : doing.busy, now, zone, today }),
    { ...FIRST, here: (to) => { const on = to ? to === 'on' : it.state !== 'on'; return turning.run(() => it.turn(on), on ? 'on' : 'off'); }, phone: () => tried(() => plainly(ask('settings', {}))), quiet: () => sheet((done) => <Hours shut={done} />), morning: () => sheet((done) => <Mornings shut={done} />), ride: (to) => { if (to === 'all' || to === 'apps' || to === 'none') ride.put(to); }, test: send, amounts: (to) => { if (online.value) amounts.put(to ? to === 'on' : !sum); },
      where: () => { void load(() => import('../screens/weather/notices.tsx')).then((m) => sheet((done) => <m.NoticesSheet onClose={done} />), () => {}); },
      ...Object.fromEntries(['chat', 'mail', 'weather', 'money', 'fitness', 'space'].map((k) => [`kind:${k}`, (to?: string) => { const on = to ? to === 'on' : off.includes(k as never), rest = (off as string[]).filter((x) => x !== k); kinds.put(on ? rest : [...rest, k]); }])),
      ...Object.fromEntries(groupsOf(missed).flatMap((g) => [[`clear:${g.why}`, () => does(`clear:${g.why}`, () => call('push.seen', { body: { ids: g.all.map((m) => m.id) } }))], [`whole:${g.why}`, () => show((was) => [...was, g.why])]])),
      ...Object.fromEntries((list.data?.devices ?? []).flatMap((d) => [[`also:${d.id}`, () => does(d.id, () => call('push.also', { body: { id: d.id, also: d.weather === 'left' } }))], [`gone:${d.id}`, () => does(d.id, () => call('push.off', { body: { endpoint: d.id } }), d.state === 'ok' ? 'It’s gone. If InFlite’s opened on that device again, it’s back.' : '')]])) });
  return null;
}
export default settledAs(Page);
