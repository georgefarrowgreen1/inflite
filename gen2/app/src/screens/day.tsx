import { Title, Waiting } from '@inflite/ui';
import type { ScreenProps } from '../router.ts';
export default function Day({ pane }: ScreenProps) { return <>{!pane && <Title title="Day" />}<Waiting lines={4} /></>; }
