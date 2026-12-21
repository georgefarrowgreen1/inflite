import { Title, Waiting } from '@inflite/ui';
import type { ScreenProps } from '../router.ts';
export default function People({ pane }: ScreenProps) { return <>{!pane && <Title title="People" />}<Waiting lines={4} /></>; }
