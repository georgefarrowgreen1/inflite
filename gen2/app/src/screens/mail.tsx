import { Title, Waiting } from '@inflite/ui';
import type { ScreenProps } from '../router.ts';
export default function Mail({ pane }: ScreenProps) { return <>{!pane && <Title title="Mail" />}<Waiting lines={4} /></>; }
