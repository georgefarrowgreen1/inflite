// One view of the gallery as a screen would hold it. A view whose name begins "screen" draws its own Frame, so it has the page to itself, as the page behind an email's link does; the
// few that are about a title draw that; what's shown on a ride has all of it; and any other is under a title of its own.
import { Empty, Frame, Stack, Title } from '../src/index.ts';
import { all } from './all.ts';

const TITLED = ['ground/parts', 'ground/asides', 'ground/alone'], RIDING = [...['screen', 'free', 'plain', 'late', 'nothing', 'paused', 'pages', 'dim', 'next'].map((x) => `ride/${x}`), ...['first', 'opening', 'left', 'bear', 'sharp', 'round', 'roundabout', 'climb', 'stop', 'before', 'off', 'back', 'done'].map((x) => `follow/${x}`)];
/** Everything there is to look at, as "view/pictures". */
export const views = Object.entries(all).flatMap(([file, of]) => Object.keys(of).map((name) => `${file}/${name}`));
export function Show({ at }: { at: string }) {
  const [file = '', name = ''] = at.split('/'), View = all[file]?.[name]; if (!View) return <Frame place="library"><Title title="Gallery" /><Empty title="There’s no view called that">It’s written as file/name.</Empty></Frame>;
  return RIDING.includes(at) ? <Frame whole><View /></Frame> : name.startsWith('screen') || file === 'coming' ? <View /> : <Frame place="library">{TITLED.includes(at) ? <View /> : <Stack><Title title={`${file[0]!.toUpperCase()}${file.slice(1)}, ${name}`} /><View /></Stack>}</Frame>;
}
