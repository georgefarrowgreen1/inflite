// "Finish setting up": what's left to do before this account is safe and useful, worked out from what's there.
import type { Me } from '@inflite/client';
import { signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { Button, Checklist, Row, Rows, Sheet, say, type Step } from '@inflite/ui';
import { kept, load, me, online, seen, useRoute } from '../data.ts';
import { at, go } from '../router.ts';
import { connected } from './getting-in.ts';
import { useNow } from './now.ts';
import { FEW, WEEK, leftOf, onDay, type Left } from './setup.ts';
import { stands } from './still-you.ts';
import { useUnwritten } from './unwritten.ts';
import { count } from './words.ts';
import { changeYou } from './you.tsx';

/** What only this device knows, for whoever's in: how notifications stand on it, and until when this has been put away. It's here so that coming back to Day doesn't start with nothing and then move. */
const here = signal<{ whose?: string; notices?: string | null; until?: number }>({});
const learn = (whose: string, more: { notices?: string | null; until?: number }) => { const was = here.peek(); here.value = { ...(was.whose === whose ? was : { whose }), ...more }; };
const UNTIL = 'setup.until';
/** How notifications stand here, for whoever's in. (By the time it's known they may have gone) */
const look = (whose: string) => load.quietly(() => import('../notices.ts')).then((n) => n.notifying()).catch(() => null).then((notices) => { if (me.peek()?.account === whose) learn(whose, { notices }); });
/** What's left, or null while it isn't known. */
export function useLeft(): Left[] | null {
  const who = me.value, whose = who?.account, page = /^\/settings\/[^?#]+/.exec(at.value.path)?.[0], guest = who?.role === 'guest', unwritten = useUnwritten(), is = here.value.whose === whose ? here.value : {}, live = useRoute('connections.list', who && !guest ? {} : null, { fresh: 60e3 });
  // (looked at again where it may have changed: coming back, from the phone's own settings perhaps; turned on or off on any screen here; and as they leave a page of Settings)
  const back = seen.value, now = stands.value; useEffect(() => { if (whose && (back || is.notices === undefined)) void look(whose); }, [whose, back, now]); useEffect(() => whose && page ? () => { void look(whose); } : undefined, [whose, page]);
  useEffect(() => { if (whose) void kept.get<number>(UNTIL).catch(() => 0).then((until) => learn(whose, { until: Math.max(until ?? 0, here.peek().whose === whose ? here.peek().until ?? 0 : 0) })); }, [whose]);
  return !who || is.until === undefined || unwritten === undefined ? null : leftOf(who, live.data ? live.data.connections.some((c) => c.kind === 'calendar' && connected(c)) : live.error && !live.waiting ? null : undefined, is.notices, unwritten);
}
const stepOf = ({ id, title, detail, href }: Left): Step => ({ id, title, detail, href });

/** Whether it's been put away for good. (What this device kept from before 2.1 doesn't say) */
export const putAway = () => !!(me.value as Partial<Me> | null)?.setup?.shut;

/** What's left that's worth saying on a day, for whoever's saying it. `must`: some of it mustn't wait. `away` puts it off for a week. */
export function useToSet(): { all: Left[]; show: Left[]; must: boolean; away(): void } {
  const all = useLeft() ?? [], { now } = useNow(), who = me.value, show = who ? onDay(all, putAway(), here.value.until ?? 0, now) : [], must = show.some((x) => x.must); return { all, show, must, away: () => { if (who) putOff(who.account, must); } };
}
function putOff(account: string, must: boolean): void {
  const until = Date.now() + WEEK; learn(account, { until }); void kept.set(UNTIL, until).catch(() => {});
  say(must ? 'It’ll be back in a week. Without this, losing your device means losing your notes.' : 'It’s at the top of Settings when you want it.');
}

/** `on`: a card at the top of Day, or a row at the top of Settings. On a day with something in it, only what mustn't wait is a card, with the rest behind it. With nothing like that, it's a row after today (`foot`). Nothing left, or not known yet: nothing. */
export function Setup({ on, busy }: { on: 'day' | 'foot' | 'settings'; busy?: boolean }) {
  const all = useLeft(), who = me.value, { now } = useNow(), [open, set] = useState(false), shut = putAway(), until = here.value.until ?? 0, told = shut || !online.value;
  // (put away for good is for InFlite to know, so that it's so on every device. With no connection, it hears once there is one)
  useEffect(() => { if (!told && until > Date.now()) void changeYou({ setup: { shut: true } }).catch(() => {}); }, [told, until]);
  if (!who || !all?.length) return null;
  const show = onDay(all, shut, until, now), must = show.some((x) => x.must);
  // (the button goes with the card, so the cursor goes to what they were in)
  const away = () => { putOff(who.account, must); document.querySelector<HTMLElement>('#main')?.focus({ preventScroll: true }); };
  const sheet = open && <Sheet title="Finish setting up" onClose={() => set(false)} footer={on === 'foot' ? <Button onClick={() => { set(false); away(); }}>Not now</Button> : undefined}><Rows>{all.map((x) => <Row key={x.id} wrap title={x.title} detail={x.detail} onOpen={() => { set(false); go(x.href); }} />)}</Rows></Sheet>;
  if (on === 'settings') return <><Rows><Row title="Finish setting up" detail={`${count(all.length, 'thing')} left`} onOpen={() => set(true)} /></Rows>{sheet}</>;
  if (!show.length) return null; if (on === 'foot') return must ? null : <><Rows><Row title="Finish setting up" detail={`${count(show.length, 'thing')} left`} onOpen={() => set(true)} /></Rows>{sheet}</>; if (busy && !must) return null; const first = busy ? show.filter((x) => x.must) : show.slice(0, FEW);
  return <><Checklist title="Finish setting up" detail={`${count(show.length, 'thing')} left`} left={show.length} items={first.map(stepOf)} action={<><Button kind="plain" onClick={away}>Not now</Button>{show.length > first.length && <Button kind="plain" onClick={() => set(true)}>{`${show.length - first.length} more`}</Button>}</>} />{sheet}</>;
}
