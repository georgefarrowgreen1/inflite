// InFlite's own letters about getting in. Somebody's apps and keys are let read their mail, and never these: a code or a link in one opens the whole account.
import { Refused, type Actor, type AnswerOf } from '@inflite/contract';

const SUBJECT = /\bInFlite code is \d|\bway back into InFlite\b|\bInFlite email address was changed\b|\bstart your account with a new key\b|\bmade a way into an InFlite account\b/i, INSIDE = /\/(?:undo|welcome\/(?:back|stop))#|Nobody from InFlite will ever ask you for it/;
/** Whoever's asking isn't the person themselves, or InFlite. */
export const outsider = (a: Actor) => a.via === 'app' || a.via === 'token' || a.via === 'ask';
export const isSecret = (subject: string) => SUBJECT.test(subject);
export const listFor = (a: Actor, r: AnswerOf<'mail.list'>): AnswerOf<'mail.list'> => outsider(a) ? { ...r, threads: r.threads.filter((t) => !isSecret(t.subject) && !SUBJECT.test(t.preview)) } : r;
export function threadFor(a: Actor, r: AnswerOf<'mail.thread'>): AnswerOf<'mail.thread'> {
  if (!outsider(a)) return r; const messages = isSecret(r.thread.subject) ? [] : r.messages.filter((m) => !INSIDE.test(JSON.stringify(m)));
  if (!messages.length && r.messages.length) throw new Refused('not_found'); return messages.length === r.messages.length ? r : { ...r, messages };
}
