// What stands before an activity in a list: its shape, or its sport for one that has none.
import { RouteLine, Tile } from '@inflite/ui';
import type { FitBrief, Sport } from '@inflite/contract';
import { pathOf } from './path-of.ts';

const GLYPH: Partial<Record<Sport, 'bike' | 'shoes'>> = { ride: 'bike', run: 'shoes', walk: 'shoes' };
export const Mark = ({ of }: { of: Pick<FitBrief, 'shape' | 'sport'> }) => of.shape ? <RouteLine d={pathOf(of.shape)} w={100} h={100} from={[0, 0]} size="mark" /> : <Tile glyph={GLYPH[of.sport] ?? 'fitness'} />;
