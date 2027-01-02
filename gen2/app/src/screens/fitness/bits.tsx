// What Fitness's front page, its plan and a session have in common, drawn once.
import { Button, Line, RouteLine, Row, Shape, Text, Tile } from '@inflite/ui';
import type { FitBrief, Session } from '@inflite/contract';
import { me } from '../../data.ts'; import { useNow } from '../../parts/now.ts'; import { drawnOf, hardSaid, levelsFor, type Used } from '../../parts/fit/workout.ts';
import { insides } from '../../native/here.ts';
import { indoors, startOf, type Of } from './starts.ts'; import { useAstra } from './reads.ts'; import { briefSaid, markOf } from './week.ts';

export const Small = ({ of, n }: { of: Pick<Session, 'workout'>; n: Used }) => of.workout.sport === 'strength' ? null : <Shape small label={`The shape of ${of.workout.name}`} steps={drawnOf(of.workout, n)} />;
/** Its whole shape, with how hard in their own watts or pace at its side. */
export const Large = ({ of, n }: { of: Pick<Session, 'workout' | 'sport'>; n: Used }) => of.sport === 'strength' ? null : <Shape label={`${of.workout.name}, minute by minute`} levels={levelsFor(of.sport)} steps={drawnOf(of.workout, n)} format={(x) => hardSaid(of.sport, x, n).replace(/ (a|for) .*$/, '')} />;
/** The one lime button; `quiet` when a session that's open beside this has that. An indoor ride is ridden in Astra, once that's here for them. */
export const Start = ({ of, quiet, kind = 'go' }: { of: Of; quiet?: boolean; /** gold, over a picture of theirs */ kind?: 'go' | 'sun' }) => indoors(of) ? <Inside of={of} quiet={quiet} kind={kind} /> : <Press {...startOf(of, false)} quiet={quiet} kind={kind} />;
const Press = ({ label, href, quiet, kind }: { label: string; href: string; quiet?: boolean; kind: 'go' | 'sun' }) => <Button kind={quiet ? undefined : kind} href={href}>{label}</Button>;
const Inside = ({ of, quiet, kind }: { of: Of; quiet?: boolean; kind: 'go' | 'sun' }) => <Press {...startOf(of, useAstra() === 'here', insides())} quiet={quiet} kind={kind} />;
/** The older Astra follows the older Fitness's plan, so it's told there which one it is. For whoever has that still. */
export const OlderAstra = ({ of }: { of: Of }) => indoors(of) && me.value?.has.gen1 ? <InOlder name={of.workout.name.replace(/, indoors$/, '')} /> : null;
const InOlder = ({ name }: { name: string }) => useAstra() === 'older' ? <Line spread><Text size={2}>{`Astra still uses your older plan. Choose “${name}” there.`}</Text><Button href="/astra">Open Astra</Button></Line> : null;
const LEADS = { ride: 'bike', run: 'shoes', walk: 'shoes' } as const;
/** One that's been done, in a list: where it went, or what sort it was. */
export function DoneRow({ a, on }: { a: FitBrief; on?: boolean }) { const { today } = useNow(), m = markOf(a.shape); return <Row wrap title={a.title} detail={briefSaid(a, today)} end={a.load ? `Load ${a.load}` : undefined} href={`/fitness/activities/${a.id}`} on={on} lead={m ? <RouteLine size="mark" {...m} /> : <Tile glyph={LEADS[a.sport as keyof typeof LEADS] ?? 'fitness'} />} />; }
