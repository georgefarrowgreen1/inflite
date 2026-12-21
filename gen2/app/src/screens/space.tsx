import { Title, Waiting } from '@inflite/ui';
import type { ScreenProps } from '../router.ts';
export default function Space({ pane }: ScreenProps) { return <>{!pane && <Title title="Space" />}<Waiting lines={4} /></>; }
