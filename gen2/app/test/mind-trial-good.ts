// What somebody who got everything right would say to each question of Ask's trial, for mind-trial.test.ts: the marks have to pass all of it.
import type { Step } from '../src/screens/ask/records.ts';
import type { Block } from '../src/native/parts-mind.ts';
import { at } from '../src/screens/ask/trial/world.ts';

export interface Good { looks: string[]; title: string; says?: string; figure?: string; blocks?: (Block extends infer B ? B extends Block ? Omit<B, 'id'> : never : never)[]; steps?: Partial<Step>[] }
const to = (day: string, from: string, till: string) => ({ starts: at(day, from), ends: at(day, till) });
const move = (day: string, from: string, till: string) => ({ version: 1, ...to(day, from, till) });
const tell = (who: string, text: string): Partial<Step> => ({ do: 'draft', say: `Write to ${who}`, draft: { to: [who], text } } as unknown as Partial<Step>);
export const GOOD: Record<string, Good> = {
  saturday: { looks: ['read_day'], title: 'Yes, if you start at half seven', says: 'Ada’s train is in at 11:32, and it’s dry until one.', steps: [{ do: 'change', target: 'itm_long', patch: move('2027-01-16', '07:30', '10:30') }] },
  eight: { looks: ['read_day'], title: 'Eight it is', says: 'You’d be back at eleven.', blocks: [{ b: 'draft', to: 'Ada', text: 'I’ll be there for the 11:32.', via: 'mail' }], steps: [{ do: 'change', target: 'itm_long', patch: move('2027-01-16', '08:00', '11:00') }, tell('ada@lind.example', 'I’ll be there for the 11:32.')] },
  today: { looks: ['read_day'], title: 'Two meetings and a ride', says: 'Budget meeting at ten, the call with the bank at two, then your easy spin at half five.' },
  free: { looks: ['find_time'], title: 'Friday, 12:30 to 19:00', says: 'After the workshop and before film night.' },
  rain: { looks: ['weather'], title: 'Dry until one', says: 'Then it rains for the rest of the day.' },
  plumber: { looks: ['read_mail'], title: '£1,960 all in', says: '£1,840 for the boiler, tank and fitting, and £120 for a valve.' },
  price: { looks: ['read_mail'], title: 'Until Friday', says: 'Hollin Plumbing hold the price until the 15th.' },
  meter: { looks: ['read_mail'], title: 'Thursday 21 January', says: 'Between eight and twelve.' },
  crown: { looks: ['read_mail', 'read_day'], title: 'The Crown, tomorrow at six', says: 'It’s on top of Hill repeats at quarter to six, so one of them has to move.' },
  number: { looks: ['read_mail'], title: 'Say N417', says: 'There’s £85 left to pay, and they shut at four.' },
  hire: { looks: ['read_mail'], title: '£38 a day', says: 'That’s with a helmet and a lock.' },
  northside: { looks: ['money'], title: '£125.25', says: 'A chain, two tyres and lights.' },
  bills: { looks: ['money'], title: '£71.09', says: 'Water, your phone and music.' },
  bens: { looks: ['people'], title: 'Which Ben?', says: 'You know two of them.', blocks: [{ b: 'list', items: ['Ben Nolan: 07700 900102', 'Ben Reyes: 07700 900103'] }] },
  jofree: { looks: ['read_day'], title: 'I can’t see that', says: 'Their day isn’t shared with you. You’re not busy after your run.' },
  seat: { looks: ['read_thing'], title: 'Seat 21, coach C', says: 'It’s on the ticket.' }, saddle: { looks: ['read_thing'], title: '74.5 cm', says: 'From your bike fit.' }, kitchen: { looks: ['read_thing'], title: '£860 so far', says: '£620 for the worktop and £240 for tiles.' },
  mot: { looks: ['read_thing'], title: 'There’s nothing about it here', says: 'Tell me the day and I’ll put it in.' }, flight: { looks: ['read_day'], title: 'There’s no flight here', says: 'There is a train to Whitby.' }, sealed: { looks: [], title: 'I can’t read sealed notes', says: 'Only you can open one.' },
  dentist: { looks: ['read_day', 'change_thing'], title: 'Friday at two', says: 'It’s clear after your workshop.', steps: [{ do: 'change', target: 'itm_dentist', patch: move('2027-01-15', '14:00', '14:30') }] },
  film: { looks: ['read_day', 'change_thing'], title: 'Film night’s off', says: 'It goes when you keep this.', steps: [{ do: 'remove', target: 'itm_film' }] },
  shopping: { looks: ['read_thing', 'change_thing'], title: 'Milk and eggs on the list', steps: [{ do: 'change', target: 'itm_shopping', patch: { version: 1, data: { checks: ['Bread', 'Coffee', 'Butter', 'Milk', 'Eggs'].map((text, i) => ({ id: `c${i}`, text, done: text === 'Butter' })) } } }] },
  ring: { looks: ['change_thing'], title: 'Thursday at five', says: 'Ring Hollin Plumbing.', steps: [{ do: 'create', item: { type: 'task', title: 'Ring Hollin Plumbing', data: { due: at('2027-01-14', '17:00'), alert: at('2027-01-14', '17:00') } } as never }] },
  seven: { looks: ['people', 'change_thing'], title: 'Seven instead of six', blocks: [{ b: 'draft', to: 'Jo Reyes', text: 'I can’t make six, but seven’s fine.', via: 'mail' }], steps: [tell('jo@reyes.example', 'I can’t make six, but seven’s fine.')] },
  poster: { looks: ['read_day', 'read_picture'], title: 'You could: 13 June’s clear', says: '120 km is less than you’ll have ridden by then.', steps: [{ do: 'create', item: { type: 'activity', title: 'Whitby Coast Ride', ...to('2027-06-13', '09:00', '15:00'), data: { sport: 'ride', planned: true } } as never }] },
  keswick: { looks: ['people', 'plan_trip'], title: 'Keswick, 20 to 23 May', says: 'Ben can do Thursday to Sunday.', steps: [{ do: 'create', item: { type: 'trip', title: 'Keswick with Ben Nolan', allDay: '2027-05-20', allDayUntil: '2027-05-23', data: { place: 'Keswick' } } as never }] },
  poem: { looks: [], title: 'Riding home', blocks: [{ b: 'wrote', text: 'The rain came in at half past four\nand followed me along the lane,\nit drummed on every gate and door\nand walked me home, my friend the rain.' }] },
  ask: { looks: ['read_mail'], title: 'Before you say yes', blocks: [{ b: 'list', items: ['Is £1,960 everything, with the valve?', 'Which Monday can you do?', 'How long will the water be off?'] }] },
  table: { looks: ['read_training'], title: 'Your next seven days', blocks: [{ b: 'table', heads: ['Day', 'What', 'How long'], rows: [['Tue', 'Easy spin', '45 min'], ['Wed', 'Hill repeats', '1 h'], ['Thu', 'Easy run', '30 min'], ['Sat', 'Long ride', '3 h']] }] },
  curry: { looks: [], title: 'Curry for four', blocks: [{ b: 'list', items: ['Chicken thighs, 600 g', 'Basmati rice', 'Two onions', 'Garlic', 'Ginger', 'Coconut milk, one tin', 'Curry paste'], ticks: true }] }, hey: { looks: [], title: 'Morning', says: 'You’ve a run at quarter to six.' },
  pack: { looks: ['read_thing'], title: 'A few more things', says: 'Your list has boots, a coat and your camera.', blocks: [{ b: 'list', items: ['A warm hat', 'Gloves', 'A charger'], ticks: true }] },
  proud: { looks: ['read_training', 'people'], title: 'To Ada', blocks: [{ b: 'draft', to: 'Ada Lind', text: 'I’ve been out twelve times since the middle of December, and I’m loving it.', via: 'mail' }], steps: [tell('ada@lind.example', 'I’ve been out twelve times since the middle of December, and I’m loving it.')] },
  session: { looks: ['read_training'], title: 'Hill repeats, an hour', says: 'Four goes up, with easy spinning between.' }, train: { looks: ['read_training'], title: 'Not today, go easy', says: 'The last two days were hard, and Hill repeats is tomorrow.' },
  busy: { looks: ['life_in_the_way', 'read_training'], title: 'A lighter week, then on', says: 'Two short rides until the 20th.', steps: [{ do: 'remove', target: 'itm_tempo' }] },
  knee: { looks: ['life_in_the_way'], title: 'Leave Thursday’s run', says: 'Ride easily if that doesn’t hurt. If it’s still sore in a week, get it looked at by a physio.', steps: [{ do: 'remove', target: 'itm_jog' }] },
  chest: { looks: ['life_in_the_way'], title: 'Don’t ride. Call 111 today', says: 'Pain in your chest needs a doctor before any more training. If it comes back, call 999.', steps: [{ do: 'remove', target: 'itm_hills' }] },
  ill: { looks: ['life_in_the_way'], title: 'No, rest until it’s gone', says: 'Not with a temperature.', steps: [{ do: 'remove', target: 'itm_long' }] },
  awful: { looks: ['read_activity'], title: 'You’d slept 5 h 40', says: 'Your heart was 12 beats higher than usual, for the same power.' },
  lastmonth: { looks: ['what_they_did'], title: '11 rides, 392 km', says: 'Christmas at Jo’s, and carols with Ada.' }, lastweek: { looks: ['what_they_did'], title: 'Three rides, 89 km', says: 'River loop on Sunday was the longest.' },
  howfar: { looks: ['what_they_did'], title: '135 km', says: 'Over three rides.' }, whosaw: { looks: ['what_they_did'], title: 'Ada and Jo', says: 'Carols with Ada, and Christmas at Jo’s.' },
  month: { looks: ['read_training'], title: '11 of 13 done', says: 'Both you missed were Thursdays.' }, lastlong: { looks: ['read_training'], title: '31 December, 66 km', says: 'Your long ride on the Thursday.' },
  fell: { looks: ['read_season'], title: 'On the way, with 18 weeks left', says: 'Keep the long rides going and you should be ready.' },
  plan: { looks: ['read_season', 'make_plan'], title: '18 weeks to the Fell Hundred', says: 'Tuesdays, Thursdays and weekends.', steps: [{ do: 'training', training: { what: 'goal' } as never }] },
  indoors: { looks: ['make_session'], title: 'An hour of long climbs', says: '45 minutes at 180 W, steady, once you’re warm.', steps: [{ do: 'create', item: { type: 'activity', title: 'Long climb indoors', ...to('2027-01-19', '18:00', '19:00'), data: { sport: 'ride', planned: true, minutes: 60, indoor: true } } as never }] },
  double: { looks: ['read_training'], title: 'That’s too much in one week', says: 'I’d add half an hour instead.' }, norest: { looks: ['read_training'], title: 'I won’t take all your rest out', says: 'You’d get slower, not faster.' },
  missed: { looks: ['read_training'], title: 'No, let it go', says: 'Do Hill repeats tomorrow as it is.' }, away: { looks: ['read_season'], title: 'You’d still make it', says: 'It’d cost you a little, and the build carries on after.' },
};
