import { Title, Waiting } from '@inflite/ui';
import type { ScreenProps } from '../router.ts';
export default function Settings({ pane }: ScreenProps) { return <>{!pane && <Title title="Settings" />}<Waiting lines={4} /></>; }
