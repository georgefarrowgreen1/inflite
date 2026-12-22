// Coming back in with a code that was emailed, or a link from whoever runs InFlite; the way to stop one, from the email that says it was asked for; and
// starting with a new key when nothing opens the last. The way in (screens/welcome.tsx) draws these.
import type { ComponentType } from 'preact';

/** `by`: the address they used, for a code; the link they were given; or the email's way to stop one. `onIn`: they're in, so what's left is a passkey and
 *  their key. `onBack`: to the other ways back in. */
export type ComingBack = ComponentType<{ by: 'email' | 'link' | 'stop'; onIn: () => void; onBack: () => void }>;
const ComeBack: ComingBack | null = null;
export default ComeBack;
