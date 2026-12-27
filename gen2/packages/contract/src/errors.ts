import { z } from 'zod';
/** Every error, from every service, in one shape. The code is for programs, the message is for people. */
export const errors = {
  bad_request: [400, 'That request isn’t right.'], signed_out: [401, 'Sign in to carry on.'], confirm: [403, 'Confirm it’s you to do this.'], not_allowed: [403, 'You can’t do that here.'],
  not_found: [404, 'That isn’t here any more.'], changed_elsewhere: [409, 'This was edited on another device.'], already_done: [409, 'That’s already been done.'], too_big: [413, 'That’s too big.'], cannot: [422, 'That can’t be done.'],
  slow_down: [429, 'Too many tries. Wait a minute.'], source_down: [502, 'The service this comes from isn’t answering.'], source_signed_out: [502, 'That service needs you to sign in again.'], broken: [500, 'Something went wrong here.'], busy: [503, 'InFlite is busy. Try again in a moment.'],
} as const satisfies Record<string, readonly [number, string]>;
export type ErrorCode = keyof typeof errors;
export const ErrorBody = z.object({ error: z.object({ code: z.enum(Object.keys(errors) as [ErrorCode, ...ErrorCode[]]), message: z.string(), current: z.int().optional().describe('the version that’s live now, with changed_elsewhere'), field: z.string().optional(), retry: z.int().optional().describe('seconds'), request: z.string() }) });
export type ErrorBody = z.infer<typeof ErrorBody>;
export class Refused extends Error {
  code: ErrorCode; extra: { current?: number; field?: string; retry?: number };
  constructor(code: ErrorCode, message?: string, extra: { current?: number; field?: string; retry?: number } = {}) { super(message ?? errors[code][1]); this.name = 'Refused'; this.code = code; this.extra = extra; }
}
export const statusOf = (c: ErrorCode): number => errors[c][0];
