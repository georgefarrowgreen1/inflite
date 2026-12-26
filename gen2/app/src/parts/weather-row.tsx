// Rain and warnings, as one row on the Notifications page. It opens the sheet where places are chosen.
import type { ComponentType } from 'preact';
import { useState } from 'preact/hooks';
import { Glyph, Row } from '@inflite/ui';
import { load, me, useRoute } from '../data.ts';
import { whereOn } from '../screens/weather/telling.ts';

/** Goes inside a page's own Rows. The sheet's a file of its own, fetched when it's pressed. */
export function WeatherRow() {
  const { data } = useRoute('weather.choices', me.value ? {} : null, { fresh: 60e3 }), [Sheet, set] = useState<ComponentType<{ onClose: () => void }> | null>(null);
  // (one that doesn't arrive says so itself, with the way to try again)
  const open = () => { load(() => import('../screens/weather/notices.tsx')).then((m) => set(() => m.NoticesSheet), () => {}); };
  return <><Row wrap title="Rain and warnings" detail={data ? whereOn(data) : 'Where you’re told of them'} onOpen={open} end={<Glyph name="next" />} />{Sheet && <Sheet onClose={() => set(null)} />}</>;
}
