// Which file makes each page the app draws. One each, so that only what's looked at is fetched.
import type { NATIVE } from './paper.ts';
import type { Maker } from './made.ts';

export const PAGES: Partial<Record<(typeof NATIVE)[number], () => Promise<{ default: Maker }>>> = {
  '/': () => import('./today.tsx'),
  '/week': () => import('./week.tsx'),
  '/weather': () => import('./weather.tsx'),
  '/fitness': () => import('./fitness.tsx'),
  '/fitness/season': () => import('./season.tsx'),
  '/fitness/routes': () => import('./routes.tsx'),
  '/fitness/routes/:id': () => import('./route.tsx'),
  '/people': () => import('./people.tsx'),
  '/people/chat/:id': () => import('./chat.tsx'),
  '/people/group/:id': () => import('./chat.tsx'),
  '/library': () => import('./library.tsx'),
  '/ask': () => import('./ask.tsx'),
  '/mail': () => import('./mail.tsx'),
  '/money': () => import('./money.tsx'),
  '/settings': () => import('./settings.tsx'),
  '/astra': () => import('./astra.tsx'),
  '/astra/ride': () => import('./astra.tsx'),
};
