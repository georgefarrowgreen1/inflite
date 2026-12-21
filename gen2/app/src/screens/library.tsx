import { Title, Waiting } from '@inflite/ui';
import type { ScreenProps } from '../router.ts';
export default function Library({ pane }: ScreenProps) { return <>{!pane && <Title title="Library" />}<Waiting lines={4} /></>; }
