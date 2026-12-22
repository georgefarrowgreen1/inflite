// Mail from one person or place: whether it's proved to be theirs, where it goes, whether their pictures show, and asking them to stop.
import type { ComponentType } from 'preact';
import type { AnswerOf } from '@inflite/contract';

/** `about` and `thread`: when it's opened from one of their messages. Settings has only the address and name, from `mail.known`. */
export interface SenderProps { address: string; name: string; about?: NonNullable<AnswerOf<'mail.thread'>['about']>; thread?: string; onClose: () => void }
export const SenderSheet: ComponentType<SenderProps> | null = null;
