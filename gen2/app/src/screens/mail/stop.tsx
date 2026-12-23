// Asking a sender to stop: how it'll be done and exactly what they'll be told, before anything is.
import type { ComponentType } from 'preact';
import type { AnswerOf } from '@inflite/contract';

/** `many`: how many they've already sent that could be archived too. */
export interface StopProps { thread: string; name: string; stop: NonNullable<NonNullable<AnswerOf<'mail.thread'>['about']>['stop']>; many: number; onClose: () => void }
export const StopSheet: ComponentType<StopProps> | null = null;
