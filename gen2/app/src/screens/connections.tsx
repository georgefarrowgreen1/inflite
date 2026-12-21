import { Title, Waiting } from '@inflite/ui';
import type { ScreenProps } from '../router.ts';
export default function Connections({ pane }: ScreenProps) { return <>{!pane && <Title title="Connections" />}<Waiting lines={4} /></>; }
