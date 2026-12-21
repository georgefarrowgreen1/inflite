import { Title, Waiting } from '@inflite/ui';
import type { ScreenProps } from '../router.ts';
export default function Weather({ pane }: ScreenProps) { return <>{!pane && <Title title="Weather" />}<Waiting lines={4} /></>; }
