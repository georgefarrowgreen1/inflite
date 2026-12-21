import { Title, Waiting } from '@inflite/ui';
import type { ScreenProps } from '../router.ts';
export default function Money({ pane }: ScreenProps) { return <>{!pane && <Title title="Money" />}<Waiting lines={4} /></>; }
