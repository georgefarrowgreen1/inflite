// The units, from Weather's own menu.
import { Sheet, Stack } from '@inflite/ui';
import { me } from '../../data.ts';
import { NeedsConnection } from '../../parts/state.tsx';
import { Units } from '../../parts/units.tsx';

export { units } from '../../parts/words.ts';
export const UnitsSheet = ({ onClose }: { onClose: () => void }) => <Sheet title="Units" onClose={onClose}><Stack><Units label={null} />{me.value && <NeedsConnection>Changing these needs a connection.</NeedsConnection>}</Stack></Sheet>;
