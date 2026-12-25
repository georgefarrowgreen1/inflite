// Says, quietly and only where there's likely a keyboard, what Ctrl+K does.
import { KeyNames, Line, Text, hasKeys } from '@inflite/ui';
import { MAC } from './find-key.ts';

export const KeyHint = () => hasKeys() ? <Line gap={2}><KeyNames keys={[MAC ? '⌘' : 'Ctrl', 'K']} /><Text as="span" size={2} tone="mut">finds or does anything, wherever you are.</Text></Line> : null;
