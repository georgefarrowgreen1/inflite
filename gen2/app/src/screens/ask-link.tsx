// Opening a link that someone sent so that you can chat, at /people/ask#code. The code is read from location.hash, and goes to InFlite only in what's
// asked with it: never in an address, a title or a report. Nothing's agreed to until they press. Links are only made once chats live here.
import type { ComponentType } from 'preact';
import type { ScreenProps } from '../router.ts';

const AskLink: ComponentType<ScreenProps> | null = null;
export default AskLink;
