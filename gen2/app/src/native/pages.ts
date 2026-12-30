// Which file makes each page the app draws. One each, so that only what's looked at is fetched.
import { load } from '../data.ts';
import type { NATIVE } from './paper.ts';
import type { Maker } from './made.ts';

export const PAGES: Partial<Record<(typeof NATIVE)[number], () => Promise<{ default: Maker }>>> = {
  '/': () => load.quietly(() => import('./today.tsx')),
  '/day/:id': () => load.quietly(() => import('./day.tsx')),
  '/week': () => load.quietly(() => import('./week.tsx')),
  '/week/:id': () => load.quietly(() => import('./week.tsx')),
  '/weather': () => load.quietly(() => import('./weather.tsx')),
  '/fitness': () => load.quietly(() => import('./fitness.tsx')),
  '/fitness/season': () => load.quietly(() => import('./season.tsx')),
  '/fitness/routes': () => load.quietly(() => import('./routes.tsx')),
  '/fitness/routes/:id': () => load.quietly(() => import('./route.tsx')),
  '/people': () => load.quietly(() => import('./people.tsx')),
  '/people/chat/:id': () => load.quietly(() => import('./chat.tsx')),
  '/people/group/:id': () => load.quietly(() => import('./chat.tsx')),
  '/library': () => load.quietly(() => import('./library.tsx')),
  '/ask': () => load.quietly(() => import('./ask.tsx')),
  '/mail': () => load.quietly(() => import('./mail.tsx')),
  '/money': () => load.quietly(() => import('./money.tsx')),
  '/settings': () => load.quietly(() => import('./settings.tsx')),
  '/astra': () => load.quietly(() => import('./astra.tsx')),
  '/astra/ride': () => load.quietly(() => import('./astra.tsx')),
  '/month': () => load.quietly(() => import('./month.tsx')),
  '/month/:id': () => load.quietly(() => import('./month.tsx')),
  '/item/:id': () => load.quietly(() => import('./plan.tsx')),
  '/people/:id': () => load.quietly(() => import('./person.tsx')),
  '/trip/:id': () => load.quietly(() => import('./trip.tsx')),
  '/mail/:id': () => load.quietly(() => import('./letter.tsx')),
  '/fitness/heart': () => load.quietly(() => import('./heart.tsx')),
  '/fitness/activities/:id': () => load.quietly(() => import('./activity.tsx')),
  '/fitness/record': () => load.quietly(() => import('./record.tsx')),
};
