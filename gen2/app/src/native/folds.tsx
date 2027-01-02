// Two addresses that are part of another page now, from 14 on: /fitness/you is this year, which has all that was on it, and /fitness/ride is Fitness's own Ride page. What leads to either still works.
import { useEffect } from 'preact/hooks';
import { me } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { go } from '../router.ts';
import { yearAt } from './deep-year.ts';
import { opens } from './fits-paper.ts';
import { deep14 } from './here.ts';
import type { Maker, MakerProps } from './made.ts';
import { Not, usePaper } from './wires.tsx';

const Fold: Maker = (p) => deep14() ? <On {...p} /> : <Not say={p.say} wait={false} />;
export default Fold;
function On({ at, say, shows }: MakerProps) {
  const { today } = useNow(), who = me.value?.account;
  useEffect(() => { if (!shows || !who) return; if (at === '/fitness/ride') { opens(who, 'ride'); go('/fitness', { replace: true }); } else go(yearAt(Number(today.slice(0, 4))), { replace: true }); }, [at, shows, who]);
  usePaper(say, undefined, {}); return null;
}
