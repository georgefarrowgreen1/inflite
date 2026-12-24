// Everything from the older InFlite with one press, at /settings/bring. The page is ../../parts/bring-all.tsx, which is fetched as this is opened: few people ever need it.
import { Detail, Waiting } from '@inflite/ui';
import { useBringing } from '../../parts/bringing.tsx';
import { Failed } from '../../parts/state.tsx';
import type { Section } from '../settings.tsx';

export const Bring: Section = () => { const { it, bad, again } = useBringing(true), All = it?.default; return All ? <All /> : <Detail title="From the older InFlite">{bad ? <Failed error={bad} onRetry={again} /> : <Waiting lines={4} label="Opening what can come" />}</Detail>; };
