// Chats in Settings: your name there, what others see of you, what you're told about, what's on this device, and who's blocked. Guests have it too.
// While chats live in the older InFlite (../../chat/home.ts) there's nothing here to set.
import type { Section, Told } from '../settings.tsx';

export const Chats: Section | null = null;
/** For its row in Settings. What others see: 'They see when you’ve read things'. Null while chats aren't here, and then there's no row. */
export const useChats = (_on: boolean): Told => null;
