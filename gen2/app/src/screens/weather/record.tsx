// How close the forecast's been here, by the nearest airport's own reports.
import { useEffect, useRef } from 'preact/hooks';
import { Card, Label } from '@inflite/ui';
import { refresh, useRoute } from '../../data.ts';
import { toKm, type Fcast } from '../../parts/sky.ts';
import { recordSays } from './outings.ts';
import { units } from './units.tsx';

export function HowClose({ f }: { f: Fcast }) {
  const u = units.value, { data } = useRoute('weather.record', { query: toKm({ lat: f.lat, lon: f.lon }) }, { fresh: 36e5 }), r = data?.record, asked = useRef('');
  // (worked out since this forecast was read: it's read again, once, put right by it)
  useEffect(() => { const at = `${f.lat},${f.lon}`; if (r?.corrected && !f.corrected && asked.current !== at) { asked.current = at; void refresh((n) => n === 'weather.get'); } }, [r?.corrected, f.corrected, f.lat, f.lon]);
  if (!r) return null; const { title, text } = recordSays(r, u); return <div><Label>How close it’s been</Label><Card title={title}>{`${text}${f.corrected ? ' This forecast is put right by what it usually gets wrong here.' : ''}`}</Card></div>;
}
