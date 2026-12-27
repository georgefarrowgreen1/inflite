// Routes you've kept, at /fitness/routes. Everyone's, wherever the rest of their Fitness lives. `query`: by, which come first.
import type { ComponentType } from 'preact';
import { useState } from 'preact/hooks';
import { Button, DropArea, Empty, Label, Line, Menu, Stack } from '@inflite/ui';
import { online } from '../../../data.ts'; import { keptMaps } from '../../../parts/map/here.ts'; import { count } from '../../../parts/words.ts'; import { go, useTitle, type ScreenProps } from '../../../router.ts';
import { Top } from '../top.tsx';
import { BringRoute } from './bring.tsx'; import type { Sort } from './keeping.ts'; import { RouteRows, useKept } from './rows.tsx';

const Routes: ComponentType<ScreenProps> | null = ({ query }) => {
  useTitle('Routes'); const [files, bring] = useState<File[] | null>(null); return <DropArea says="Drop a file here to keep its route" onFiles={bring}><Stack><Top detail="Routes you’ve kept" /><Kept at="/fitness/routes" query={query} files={files} bring={bring} /></Stack></DropArea>;
};
export default Routes;

/** All of them, with the ways to have another. `at`: the page it's on; `quiet`: that page has its own way to plan one; `files`: those being brought in. */
export function Kept({ at, quiet, query, files, bring }: { at: string; quiet?: boolean; query: ScreenProps['query']; files: File[] | null; bring: (files: File[] | null) => void }) {
  const { all, ready } = useKept(), by: Sort = query.by === 'nearest' || query.by === 'length' ? query.by : 'newest';
  const none = <Empty title={online.value ? 'No routes yet' : 'No routes on this device yet'} action={<Line gap={2}>{!quiet && <Button kind="go" glyph="route" href="/fitness/routes/new">Plan a route</Button>}<Button glyph="attach" onClick={() => bring([])}>Bring in a file</Button></Line>}>{online.value ? 'Plan a loop from your door, or bring in a file from another app.' : 'Any you’ve kept will be here once there’s a connection. A file can be brought in now.'}</Empty>;
  return <div><Label end={<Line gap={1}>{!quiet && <Button kind="plain" href="/fitness/routes/new">Plan one</Button>}<Menu label="More for Routes" items={[{ label: 'Bring in a file', glyph: 'attach', onPick: () => bring([]) }, { label: 'Bin', glyph: 'bin', href: '/bin?kind=route' }]} /></Line>}>{all?.length ? count(all.length, 'route') : 'Your routes'}</Label>
      <RouteRows of={all} ready={ready} none={none} by={by} onBy={(v) => go(`${at}${v === 'newest' ? '' : `?by=${v}`}`, { replace: true })} here={keptMaps.value} />{files && <BringRoute key={files.map((f) => f.name).join()} files={files} onClose={() => bring(null)} />}</div>;
}
