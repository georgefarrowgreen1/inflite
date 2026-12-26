// The parts in ../src/more/ask.tsx that are drawn in an answer, in every state.
import { Message, Stack } from '../src/index.ts'; import { AskRibbon as Ribbon, AskTimes, type RibbonDay } from '../src/more/ask.tsx';
import type { Views } from './all.ts';

/** (its picture's put here by whoever shows it, as the lake's drawn elsewhere: without one it's plain) */
const AskRibbon = (p: Parameters<typeof Ribbon>[0]) => <Ribbon src={(globalThis as { LAKE?: string }).LAKE} {...p} />;
const SUN = { rise: 485, set: 955 }, hours = (mm: number[]) => mm.map((x, i) => ({ at: 360 + i * 60, tall: x / 3, say: `${String(6 + i).padStart(2, '0')}:00, ${x ? `${x} mm` : 'dry'}, 8°` }));
const RAIN = hours([0, 0, 0, 0, 0, .4, 1.1, 2.2, 3, 2.4, 1.2, .3, 0, 0, 0, 0]), DRY = hours(Array(16).fill(0)), free = (from: number, to: number, title = '') => ({ from, to, title, is: 'free' as const }), busy = (from: number, to: number, title: string) => ({ from, to, title, is: 'busy' as const });
const LONG = 'The annual general meeting of the allotment association', WEEK: RibbonDay[] = [['Mon', [free(630, 1080), busy(1080, 1140, ''), busy(1140, 1290, '')]], ['Tue', [free(480, 1050), busy(1050, 1110, ''), free(1110, 1320)]], ['Wed', [free(480, 1170), busy(1170, 1320, '')]], ['Thu', [busy(540, 600, ''), free(600, 1320)]], ['Fri', [free(480, 1320)]], ['Sat', [busy(480, 1320, '')]], ['Sun', [busy(540, 720, ''), free(720, 1320)]]].map(([name, blocks]) => ({ name, blocks, ...SUN }) as RibbonDay);
export const views: Views = {
  rain: () => <Stack><Message who="Ask">Rain tomorrow from about 11:00, on and off until 18:00.</Message><AskRibbon label="Hour by hour" from={360} to={1320} days={[{ name: 'Tomorrow', ...SUN, hours: RAIN }]} foot="Most at 14:00, 3 mm" /></Stack>,
  now: () => <Stack><Message who="Ask">Yes, rain today from about 16:00, on and off until 19:00.</Message><AskRibbon label="Hour by hour" from={360} to={1380} days={[{ name: 'Today', ...SUN, now: 540, hours: hours([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 1.4, .8, 0, 0, 0, 0]) }]} foot="Heaviest at 16:00, 3 mm" /></Stack>,
  night: () => <AskRibbon label="Hour by hour" from={360} to={1380} days={[{ name: 'Today', ...SUN, now: 1180, hours: hours([0, 0, .5, .9, .2, 0, 0, 0, 0, 0, 0, 0, 0, 0, .4, 1.8, 2.6]) }]} foot="Heaviest at 22:00, 2.6 mm" />,
  dry: () => <AskRibbon label="Hour by hour" from={360} to={1320} days={[{ name: 'Today', ...SUN, now: 610, hours: DRY }]} foot="Dry all day" />,
  best: () => <AskRibbon label="Your best time to ride" from={360} to={1320} days={[{ name: 'Tomorrow', ...SUN, hours: hours([2, 1, .5, 0, 0, 0, 0, 0, .6, 1.4, 1, 0, 0, 0, 0, 0]), blocks: [{ from: 570, to: 750, title: '', is: 'best' }] }]} foot="09:30 to 12:30, dry, 8°" />,
  free: () => <Stack><Message who="Ask">You’re free 10:30 to 18:00.</Message><AskRibbon label="Your day" from={420} to={1380} days={[{ name: 'Today', ...SUN, now: 610, blocks: [free(630, 1080, '10:30 to 18:00'), busy(1080, 1140, 'Yoga'), busy(1140, 1290, LONG)] }]} /></Stack>,
  wets: () => <AskRibbon label="Rain this week" from={360} to={1320} days={['Today', 'Sun', 'Mon', 'Tue'].map((name, i) => ({ name, ...SUN, ...(i ? {} : { now: 610 }), hours: hours([[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 1.4, .8, 0, 0, 0], Array(16).fill(0), [0, .4, .9, 1.6, .7, .3, 0, 0, 0, 0, .5, 0, 0, 0, 0, 0], [1, 2, 3, 2.6, 2.2, 1, .4, 0, 0, 0, 0, 0, 0, 0, 0, 0]][i] as number[]) }))} />,
  week: () => <AskRibbon label="Your week" from={420} to={1380} days={WEEK} />,
  times: () => <Stack><AskTimes title="Lunch together" times={['Saturday 2 January, 12:30', 'Sunday 3 January, 12:30 to 14:00']}>Which of these suit you?</AskTimes><AskTimes title={LONG} times={['Tomorrow, 18:30 to 01:00 the next day']} /></Stack>,
};
