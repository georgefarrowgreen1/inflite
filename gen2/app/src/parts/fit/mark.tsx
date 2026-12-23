// What stands before an activity in a list: its shape, or its sport for one that has none.
import { RouteLine, Tile } from '@inflite/ui';
import type { FitBrief, Sport } from '@inflite/contract';

/** An outline is an SVG path in a box of 100; before that was settled it was only its corners. */
export const pathOf = (shape: string) => /^M/i.test(shape) ? shape : `M${shape.trim().split(/\s+/).join('L')}`;
const GLYPH: Partial<Record<Sport, 'bike' | 'shoes'>> = { ride: 'bike', run: 'shoes', walk: 'shoes' };
export const Mark = ({ of }: { of: Pick<FitBrief, 'shape' | 'sport'> }) => of.shape ? <RouteLine d={pathOf(of.shape)} w={100} h={100} from={[0, 0]} size="mark" /> : <Tile glyph={GLYPH[of.sport] ?? 'fitness'} />;
