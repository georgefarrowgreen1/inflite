// One year in figures, beside Progress, at /fitness/progress/year/:year: what it came to, month by month, what stood out, and a picture of it to share.
import { useEffect, useState } from 'preact/hooks';
import type { YearReview } from '@inflite/contract';
import { Button, Card, Detail, Empty, Figure, Figures, Label, Preview, Row, Rows, Select, Sheet, Stack, Text, Waiting, say } from '@inflite/ui';
import { failed, load, useRoute, type CallFailed } from '../../data.ts'; import { go, useTitle, type ScreenProps } from '../../router.ts';
import { Trouble } from '../../parts/doing.tsx'; import { useNow } from '../../parts/now.ts'; import { Gone, Ready } from '../../parts/state.tsx';
import { Months } from './progress.tsx'; import { againstSaid, highlights, isYear, pictureOf, yearFigures } from './says.ts';

const where = (year: number | string) => `/fitness/progress/year/${year}`;
export default function Year({ params }: ScreenProps) {
  const { today } = useNow(), now = Number(today.slice(0, 4)), year = Number(params.year), real = isYear(params.year, now), of = useRoute('fitness.year', real ? { params: { year } } : null), records = useRoute('fitness.records', { query: { sport: 'ride', since: 'all' } }), [share, set] = useState(false); useTitle(real ? String(year) : null);
  if (!real) return <Gone what="That year" href={where(now)} back={`Go to ${now}`} />;
  const years = [...new Set([year, now, ...records.data?.years ?? []])].sort((a, b) => b - a), y = of.data?.year;
  return <Detail title={String(year)} lead={year === now ? 'So far' : undefined} main={y ? <Button glyph="share" onClick={() => set(true)}>Share a picture</Button> : undefined}><Stack>
    {years.length > 1 && <Select label="Which year" value={String(year)} onChange={(v) => go(where(v), { replace: true })} options={years.map((n) => ({ value: String(n), label: String(n) }))} />}
    <Ready of={of} what="Your year" lines={6} empty={(a) => !a.year} none={<Empty title={`Nothing in ${year}`}>{year === now ? 'Your first ride or run of the year starts it.' : 'InFlite has nothing that you did that year.'}</Empty>}>{(a) => a.year && <Reviewed y={a.year} last={a.lastYear} sofar={a.sofar} today={today} />}</Ready>
    {share && y && <Giving y={y} sofar={of.data!.sofar} today={today} onClose={() => set(false)} />}</Stack></Detail>;
}
function Reviewed({ y, last, sofar, today }: { y: YearReview; last: YearReview | null; sofar: boolean; today: string }) {
  const { zone } = useNow(), said = againstSaid(y, last, sofar), all = highlights(y, today, zone);
  return <><Figures>{yearFigures(y).map((t, i) => <Figure key={t.label} main={!i} value={t.value}>{t.label}</Figure>)}</Figures>
    <Card><Stack gap={3}><Text>{said}</Text><Months year={y} last={last} today={today} said={said} /></Stack></Card>
    {all.length > 0 && <div><Label>What stood out</Label><Rows>{all.map((h) => <Row key={h.title} wrap title={h.title} detail={h.detail} href={h.href} end={<Text as="span" num strong>{h.end}</Text>} />)}</Rows></div>}</>;
}
/** The picture's made as soon as this opens, so that it can be given away straight from the tap. */
export function Giving({ y, sofar, today, onClose }: { y: YearReview; sofar: boolean; today: string; onClose: () => void }) {
  const [made, set] = useState<{ file: File; src: string; give: (f: File, title: string) => Promise<'shared' | 'saved' | 'stopped'> } | null>(null), [error, fail] = useState<CallFailed | null>(null), [tries, again] = useState(0), of = pictureOf(y, sofar, today, useNow().zone);
  useEffect(() => { let on = true, src = ''; fail(null); void load(() => import('../../parts/fit/picture.ts')).then(async (m) => { const file = await m.yearPicture(of); if (!on) return; src = URL.createObjectURL(file); set({ file, src, give: m.giveAway }); }).catch((e: unknown) => { if (on) fail(failed(e)); }); return () => { on = false; if (src) URL.revokeObjectURL(src); }; }, [tries]);
  const give = async () => { if (!made) return; const how = await made.give(made.file, of.title); if (how === 'stopped') return; say(how === 'saved' ? 'It’s with your downloads' : 'Shared'); onClose(); };
  return <Sheet title="Share a picture" onClose={onClose} footer={error ? <Button kind="go" onClick={() => again(tries + 1)}>Try again</Button> : <Button kind="go" glyph="share" disabled={!made} onClick={() => void give()}>Share</Button>}><div data-shape="f"><Stack><Trouble of={error} />{made ? <Preview kind="picture" src={made.src} label={`${of.title}: ${of.big.join(' ')}. ${of.line}`} fail="This device can’t show it, and it can still be shared." /> : !error && <Waiting lines={5} label="Drawing it" />}<Text size={2} tone="mut">Only what you see goes with it. There’s no map in it.</Text></Stack></div></Sheet>;
}
