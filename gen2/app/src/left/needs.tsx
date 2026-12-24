// A line for the top of Day, only while something the first generation left here needs a person, or an earlier key of theirs is still here, and only until
// they've been to look. (And one for somebody who was let back in and hasn't a passkey, until they have.) Nothing else is ever announced: for most people there's nothing.
import { useEffect, useState } from 'preact/hooks';
import { Banner, Button, Line } from '@inflite/ui';
import { kept, me, useRoute } from '../data.ts';
import { useBringing } from '../parts/bringing.tsx';
import { useCame } from '../parts/came-back.ts';
import { earlierDays, toOpen } from '../parts/coming-back.ts';
import { useNow } from '../parts/now.ts';
import { needsYou } from './state.ts';

export default function LeftNeedsYou() {
  const who = me.value, has = !!who?.has.earlier, came = useCame();
  // (what can come from there, all at once. Its page is fetched only if there's any of it, or some of it has stopped: what that means is for its own words)
  const all = useRoute('moves.list', who?.has.gen1 ? {} : null, { fresh: 60e3 }).data, some = !!all && (!!all.offer?.show || !!all.moves?.some((m) => m.state === 'stuck' || m.state === 'waiting' || !!all.must && m.parts.some((p) => p.needs)) || !!all.must?.sign), Bring = useBringing(some).it?.OnDay;
  return <>{needsYou.value > 0 && <Banner action={<Button href="/settings/moved">Look</Button>}>Something from the older InFlite needs you</Banner>}{Bring && some && <Bring of={all} said={needsYou.value > 0} />}{has && <Earlier key={who.account} />}
    {came && !came.made && !who?.has.passkeys && <Banner action={<Button href="/welcome/back">Make one</Button>}>You don’t have a passkey yet, so you couldn’t get back in here</Banner>}</>;
}
/** A key that was put aside when someone started with a new one: said until they've been to look, or said they've seen it. (It's told by the day it goes, as there may be another later.) */
function Earlier() {
  const { data } = useRoute('keys.earlier', {}, { keep: false }), { now, zone } = useNow(), [seen, set] = useState<string | null | undefined>(null), until = toOpen(data)?.until; useEffect(() => { let on = true; void kept.get<string>('earlier-seen').catch(() => undefined).then((x) => { if (on) set(x); }); return () => { on = false; }; }, []);
  if (!until || seen === null || seen === until) return null; const look = () => { set(until); void kept.set('earlier-seen', until).catch(() => {}); };
  return <Banner action={<Line><Button href="/settings/recovery" onClick={look}>Use it</Button><Button kind="plain" onClick={look}>Not now</Button></Line>}>{`Your earlier key is still here, until ${earlierDays(until, now, zone).until}`}</Banner>;
}
