import { Title, Waiting } from '@inflite/ui';
import type { ScreenProps } from '../router.ts';
export default function Ask({ pane }: ScreenProps) { return <>{!pane && <Title title="Ask" />}<Waiting lines={4} /></>; }
