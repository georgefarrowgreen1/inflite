// A conversation beside the list, before anyone's opened it: what was said last, as words. Opening a chat is what tells the others it's
// been read, so this never does: it never calls read() or here().
import type { ComponentType } from 'preact';
import type { ScreenProps } from '../../router.ts';

const Shown: ComponentType<ScreenProps> | null = null;
export default Shown;
