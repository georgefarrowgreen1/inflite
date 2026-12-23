import type { Handlers } from '@inflite/server';
import type { Env } from './env.ts';
import { outside } from './apply.ts';
import { astraViews } from './astra/index.ts';
import { binViews } from './bin.ts';
import { carryViews } from './carry/run.ts';
import { fitnessViews } from './fitness/index.ts';
import { healthViews } from './health.ts';
import { homeViews } from './homes.ts';
import { households } from './households.ts';
import { items } from './items.ts';
import { journal } from './journal.ts';
import { leave } from './leave.ts';
import { leftViews } from './left.ts';
import { olderViews } from './older-left.ts';
import { photoViews } from './photos.ts';
import { pinViews } from './pins.ts';
import { plans } from './plans.ts';
import { roomViews } from './room.ts';
import { rules } from './rules.ts';
import { sync } from './sync.ts';
import { tieViews } from './ties.ts';
import { alertViews } from './views/alerts.ts';
import { alongViews } from './views/along.ts';
import { dayViews } from './views/day.ts';
import { fileViews } from './views/files.ts';
import { findViews } from './views/find.ts';
import { incomeViews } from './views/income-view.ts';
import { investViews } from './views/invest.ts';
import { libraryViews } from './views/library.ts';
import { moneyViews } from './views/money.ts';
import { morningViews } from './views/morning.ts';
import { pastViews } from './views/past.ts';
import { peopleViews } from './views/people.ts';
import { planViews } from './views/plan.ts';
import { ridingViews } from './views/riding.ts';
import { searchViews } from './views/search.ts';
import { tallyViews } from './views/tally.ts';
import { versionViews } from './views/versions.ts';
import { watchViews } from './views/watch.ts';
import { weatherViews } from './views/weather.ts';
import { choiceViews } from './weather/choices.ts';
import { moreViews } from './weather/more.ts';
import { weatherNoticeViews } from './weather/notices.ts';
/** Every route core answers. The type is the check that none is missing. */
export const handlers: Handlers<'core', Env> = { ...items, ...sync, ...households, ...plans, ...journal, ...rules, ...outside, ...leave, ...dayViews, ...morningViews, ...alertViews, ...peopleViews, ...libraryViews, ...fileViews, ...searchViews, ...fitnessViews, ...moneyViews, ...weatherViews,
  ...homeViews, ...carryViews, ...versionViews, ...binViews, ...pinViews, ...roomViews, ...photoViews, ...ridingViews, ...moreViews, ...choiceViews, ...weatherNoticeViews, ...healthViews,
  ...investViews, ...incomeViews, ...findViews, ...planViews, ...pastViews, ...watchViews, ...tallyViews, ...tieViews,
  ...astraViews, ...alongViews, ...leftViews, ...olderViews };
