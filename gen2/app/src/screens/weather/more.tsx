// Everything there is to know about today that isn't in the forecast's own sentence.
import { Glyph, Label, Row, Rows, Text, type GlyphName } from '@inflite/ui';
import { airSays, airWord, dampWord, far, moonOn, pressure, seenWord, trendWord, uvSays, uvWord, warmth, waves, windSays, type Fcast } from '../../parts/sky.ts';
import { cap, listOf, timeAt } from '../../parts/words.ts';
import { daylight } from './day.tsx';
import { units } from './units.tsx';

/** Everything else there is to know about now, each with what it means. */
export function More({ f, today }: { f: Fcast; today: string }) {
  const u = units.value, n = f.now, d = f.days[0], uv = d?.uv ?? n.uv, sun = d && daylight(d, f.zone), moon = moonOn(today), sea = f.sea, all: [GlyphName, string, string | null | false | undefined][] = [
    ['wind', 'Wind', `${windSays(n, u)}.`], ['sunrise', 'Sun', sun], ['sun', 'UV', uv !== undefined && `Up to ${Math.round(uv)} today, ${uvWord(uv)}. ${uvSays(uv)}`],
    ['fog', 'Air', f.air && `${cap(airWord(f.air.index))}, ${f.air.index} on the European index. ${airSays(f.air.index)}${f.air.pollen && f.air.pollen.level !== 'low' ? ` ${f.air.pollen.kind} pollen is ${f.air.pollen.level}.` : ''}`],
    ['drop', 'Humidity', n.humidity !== undefined && `${n.humidity}%${n.dew === undefined ? '' : `, and a dew point of ${warmth(n.dew, u)}. It feels ${dampWord(n.dew)}`}.`], ['gauge', 'Pressure', n.pressure !== undefined && `${pressure(n.pressure, u)}${n.trend === undefined ? '' : `, ${trendWord(n.trend)}`}.`],
    ['eye', 'How far you can see', n.visibility !== undefined && `${far(n.visibility, u)}, ${seenWord(n.visibility)}.`], ['moon', 'Moon tonight', `${moon.name}, ${moon.lit}% lit.`],
    ['waves', 'Sea', sea && `${listOf([sea.temp !== undefined && `${warmth(sea.temp, u)} in the water`, sea.wave !== undefined && `waves of ${waves(sea.wave, u)}`].filter((x) => x !== false))}, ${sea.km < 1 ? 'close by' : `${far(sea.km * 1000, u)} away`}.${sea.tides.length ? ` ${cap(listOf(sea.tides.slice(0, 2).map((t) => `${t.high ? 'high' : 'low'} water at about ${timeAt(f.zone, t.at)}`)))}. It’s worked out from an ocean model, so use a tide table before you go out.` : ''}`]];
  const names = { air: 'the air', sea: 'the sea', models: 'how sure this is' }, missing = f.missing.map((m) => names[m]);
  return <div><Label>Today in detail</Label><Rows>{all.flatMap(([glyph, title, detail]) => detail ? [<Row key={title} wrap lead={<Glyph name={glyph} />} title={title} detail={detail} />] : [])}</Rows>{missing.length > 0 && <Text size={2} tone="mut">{`${cap(listOf(missing))} couldn’t be checked just now.`}</Text>}</div>;
}
