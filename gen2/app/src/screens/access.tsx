import { Title, Waiting } from '@inflite/ui';
import type { ScreenProps } from '../router.ts';
export default function Access({ pane }: ScreenProps) { return <>{!pane && <Title title="What can get in" />}<Waiting lines={4} /></>; }
