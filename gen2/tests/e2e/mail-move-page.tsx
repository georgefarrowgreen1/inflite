// The app within a test's reach, as hands.ts has it, with Mail's part of the moving page drawn by itself: whatever else is on
// that page is other areas' own. It never ships.
import './hands.ts';
import { render } from 'preact'; import { Detail } from '@inflite/ui'; import { MailMove } from '../../app/src/screens/settings/mail-move.tsx';
declare global { var moving: (into: Element) => void }
globalThis.moving = (into) => render(<Detail title="Moved from the older InFlite">{MailMove && <MailMove />}</Detail>, into);
