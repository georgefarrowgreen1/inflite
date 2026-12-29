// What Today says first when something about their account needs them, as the web's own does (../left/needs.tsx, ../parts/reaching.tsx, ../parts/setup.tsx).
import { useEffect, useState } from 'preact/hooks';
import { kept, me, useRoute } from '../data.ts';
import { needsYou } from '../left/state.ts';
import { useCame } from '../parts/came-back.ts';
import { earlierDays, toOpen } from '../parts/coming-back.ts';
import { useNow } from '../parts/now.ts';
import { useUnreached } from '../parts/reaching.tsx';
import { useToSet } from '../parts/setup.tsx';
import { count } from '../parts/words.ts';
import { list } from './bits.ts';
import type { Does } from './made.ts';
import type { Part, Row } from './paper.ts';

/** `busy`: there's something on today, so what can wait is only a line. */
export function useNeeds(busy: boolean): { parts: Part[]; does: Does } {
  const who = me.value, came = useCame(), { now, zone } = useNow(), un = useUnreached(), set = useToSet(), old = useRoute('keys.earlier', who?.has.earlier ? {} : null, { keep: false }).data, until = toOpen(old)?.until, [seen, see] = useState<string | null | undefined>(null);
  useEffect(() => { let on = true; void kept.get<string>('earlier-seen').catch(() => undefined).then((x) => { if (on) see(x); }); return () => { on = false; }; }, []); const looked = () => { if (!until) return; see(until); void kept.set('earlier-seen', until).catch(() => {}); };
  const rows: Row[] = [
    ...(needsYou.value > 0 ? [{ id: 'left', title: 'Something from the older InFlite needs you', glyph: 'alert', tone: 'late' as const, acts: [{ id: 'left:look', label: 'Look', href: '/settings/moved' }] }] : []),
    ...(until && seen !== null && seen !== until ? [{ id: 'earlier', title: `Your earlier key is still here, until ${earlierDays(until, now, zone).until}`, glyph: 'key', acts: [{ id: 'earlier:use', label: 'Use it', href: '/settings/recovery' }, { id: 'earlier:no', label: 'Not now' }] }] : []),
    ...(came && !came.made && !who?.has.passkeys ? [{ id: 'passkey', title: 'You don’t have a passkey yet, so you couldn’t get back in here', glyph: 'key', tone: 'late' as const, acts: [{ id: 'passkey:make', label: 'Make one', href: '/welcome/back' }] }] : []),
    ...(un ? [{ id: 'reach', title: 'Notifications aren’t reaching any device', detail: un.said, glyph: 'bell', tone: 'late' as const, acts: [{ id: 'reach:see', label: un.many ? 'See them' : 'See it', href: '/settings/notifications' }, { id: 'reach:no', label: 'Not now' }] }] : []),
  ];
  // (never two at once, and with something on today only what mustn't wait is in full)
  const some = un || un === undefined ? [] : busy && set.must ? set.show.filter((x) => x.must) : set.show, line = busy && !set.must;
  const setup = list('setup', some.map((x) => ({ id: `setup:${x.id}`, title: x.title, detail: x.detail, glyph: 'check', href: x.href })), line ? { fold: `Finish setting up, ${count(some.length, 'thing')} left`, end: { id: 'setup:no', label: 'Not now' } } : { title: 'Finish setting up', end: { id: 'setup:no', label: 'Not now' } });
  return { parts: [...list('needs', rows), ...setup], does: { 'earlier:no': looked, 'reach:no': () => un?.shut(), 'setup:no': set.away } };
}
