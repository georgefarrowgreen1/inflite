// How InFlite is, asked of every service at once: for the owner's page, and for the check it makes of itself every ten minutes.
// It says which part and how long it took, and never anything of anybody's.
import { notYet } from '@inflite/server';
import type { AnswerOf } from '@inflite/contract';
import type { Env, Special } from './env.ts';

export type Look = AnswerOf<'owner.look'>;
/** Asks each service how it is. One that doesn't answer is a row that says so, never a page that fails. */
export async function checkup(_env: Env): Promise<Look> { return notYet(); }
/** The routes here that the front door answers by itself. */
export const owner: Special = { 'owner.look': (w) => checkup(w.env) };
