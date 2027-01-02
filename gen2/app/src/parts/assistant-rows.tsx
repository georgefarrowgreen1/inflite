// The assistants someone has let in, as a list shows them: whose things each has, when it was last used, and how it stands.
import { AppMark, Onward, Row, Rows, StandsAt } from '@inflite/ui';
import { movedSaid } from './coming-back.ts';
import { usedSaid, type Way } from './getting-in.ts';
import type { useShared } from './reach.tsx';
import { barredSaid, pausedAt } from './paused-said.ts';
import { runOut, said, standing, unchecked } from './reach-said.ts';
import { useNow } from './now.ts';

/** How it stands, and what's said of it: whose things it has, or why it's stopped. For the iPhone app's own pages too (../native/access-page.tsx). */
export function standsAs(w: Way, { of, spaces }: ReturnType<typeof useShared>, now: number, zone: string): { is: ReturnType<typeof standing>; detail: string } {
  const is = standing(w, location.host, now), some = w.reach && (of.data || w.reach.spaces === 'all' || !w.reach.spaces.length), used = w.used ? usedSaid({ ...w, here: false }, now, zone) : 'Not used yet';
  return { is, detail: [unchecked(w)?.replace(/\.$/, ''), is === 'Stopped' ? w.barred && !movedSaid(w, location.host) && !runOut(w.reach, now) ? barredSaid(w.barred, w.known).short : 'Connect it again' : is === 'Paused' ? pausedAt(w.paused!, now, zone) : some && (w.reach!.spaces === 'all' ? 'Every space you’re in' : said(w.reach!, spaces, { now, zone }).whose), is !== 'Stopped' && is !== 'Paused' && used].filter(Boolean).join('. ') };
}
export function AssistantRows({ all, spaces }: { all: Way[]; spaces: ReturnType<typeof useShared> }) {
  const { now, zone } = useNow();
  return <Rows>{all.map((w) => { const { is, detail } = standsAs(w, spaces, now, zone);
    return <Row key={w.id} wrap lead={<AppMark name={w.name} known={w.known} />} title={w.name} href={`/settings/access/${encodeURIComponent(w.id)}`} end={<Onward><StandsAt tone={is === 'Stopped' || is === 'Paused' ? 'bad' : undefined}>{is}</StandsAt></Onward>} detail={detail} />;
  })}</Rows>;
}
