import { Title, Waiting } from '@inflite/ui';
import type { ScreenProps } from '../router.ts';
export default function Fitness({ pane }: ScreenProps) { return <>{!pane && <Title title="Fitness" />}<Waiting lines={4} /></>; }
