// Fitness, all of it: one object from each file here, and nothing else. They answer once their Fitness is here (home.ts),
// all but the three the older pages lean on, which answer wherever it is.
import { notYet } from '@inflite/server';
import { newHere } from '../carry/fit-new.ts';
import { activityViews } from './activities.ts';
import { arriveViews } from './arrive.ts';
import { afterViews } from './after.ts';
import { breakViews } from './breaks.ts';
import { byteViews } from './bytes.ts';
import { gearViews } from './gear.ts';
import { goalViews } from './goals.ts';
import { onceHere } from './home.ts';
import { heartViews } from './heart.ts'; import { nightViews } from './nights.ts';
import { nowViews } from './now.ts';
import { numberViews } from './numbers.ts';
import { planViews } from './plan.ts';
import { progressViews } from './progress.ts';
import { raceViews } from './races.ts';
import { recordViews } from './records.ts';
import { routeViews } from './routes.ts';
import { sameViews } from './same.ts';
import { seasonViews } from './season.ts';
import { sendViews } from './sends.ts';
import { sessionViews } from './sessions.ts';
import { settingViews } from './settings.ts';
import { shareViews } from './shares.ts';
import { sourceViews } from './sources.ts';
import { tickViews } from './tick.ts';
import { totalViews } from './totals.ts';
import { weekViews } from './week.ts';
import { workoutViews } from './workouts.ts';

export const fitnessViews = {
  ...onceHere({ ...arriveViews, ...sameViews, ...byteViews, ...activityViews, ...recordViews, ...totalViews, ...sendViews, ...sourceViews, ...numberViews, ...nightViews, ...heartViews, ...progressViews, ...goalViews, ...gearViews, ...raceViews, ...breakViews, ...seasonViews, ...afterViews, ...settingViews, ...planViews, ...sessionViews, ...workoutViews, ...tickViews, ...shareViews }, notYet, newHere),
  ...nowViews, ...weekViews, ...routeViews,
};
