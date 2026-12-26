// The assistants someone has let in, as a list shows them: whose things each has, when it was last used, and how it stands.
import { AppMark, Onward, Row, Rows, StandsAt } from '@inflite/ui';
import { usedSaid, type Way } from './getting-in.ts';
import type { useShared } from './reach.tsx';
import { said, standing, unchecked } from './reach-said.ts';
import { useNow } from './now.ts';

export function AssistantRows({ all, spaces: { of, spaces } }: { all: Way[]; spaces: ReturnType<typeof useShared> }) {
  const { now, zone } = useNow();
  return <Rows>{all.map((w) => {
    const is = standing(w, location.host, now), some = w.reach && (of.data || w.reach.spaces === 'all' || !w.reach.spaces.length), used = w.used ? usedSaid({ ...w, here: false }, now, zone) : 'Not used yet';
    return <Row key={w.id} wrap lead={<AppMark name={w.name} />} title={w.name} href={`/settings/access/${encodeURIComponent(w.id)}`} end={<Onward><StandsAt tone={is === 'Stopped' ? 'bad' : undefined}>{is}</StandsAt></Onward>}
      detail={[unchecked(w)?.replace(/\.$/, ''), is === 'Stopped' ? 'Connect it again' : some && (w.reach!.spaces === 'all' ? 'Every space you’re in' : said(w.reach!, spaces, { now, zone }).whose), is !== 'Stopped' && used].filter(Boolean).join('. ')} />;
  })}</Rows>;
}
