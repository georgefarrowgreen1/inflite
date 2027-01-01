// Questions that want one kind of answer (yes or no, a day, an hour, how long, how old, who, where, which, all of them) over three made-up lives that have things in every state there is: done, called off for a week, moved, in the Bin, late, on already, over, only being voted on. Each has the whole answer that somebody
// who'd looked would write for it, what has to be there, and what would be untrue. `FIRST` and `APART` were written before any of it was built, and `LATER` once it worked. Nobody in any of them is real.
import type { NewItem } from '@inflite/contract';
import { addDays, instantOn } from '../src/parts/words.ts';
type Any = Record<string, unknown>; const ZONE = 'Europe/London'; export const at = (day: string, t: string): string => new Date(instantOn(ZONE, day, t)).toISOString();
/** `people`: by their names, as they've no ids yet. `binned`: it's made, and then it's removed. */
export interface Made { item: NewItem; people?: string[]; binned?: true }
const ends = (day: string, a: string, b: string | null) => b ? { ends: at(b <= a ? addDays(day, 1) : day, b) } : {};
export const event = (title: string, day: string, a: string, b: string | null, data: Any = {}, people?: string[]): Made => ({ item: { type: 'event', title, starts: at(day, a), ...ends(day, a, b), data: { zone: ZONE, ...data } } as NewItem, ...(people ? { people } : {}) });
export const whole = (title: string, allDay: string, allDayUntil?: string, data: Any = {}): Made => ({ item: { type: 'event', title, allDay, ...(allDayUntil ? { allDayUntil } : {}), data } as NewItem });
export const todo = (title: string, due?: string, done?: string): Made => ({ item: { type: 'task', title, data: { ...(due ? { due } : {}), ...(done ? { done } : {}) } } as NewItem }); export const gone = (m: Made): Made => ({ ...m, binned: true });
export const person = (title: string, birthday?: string): Made => ({ item: { type: 'person', title, data: { kind: 'person', emails: [], phones: [], ...(birthday ? { birthday } : {}) } } as NewItem });
export const session = (title: string, day: string, a: string, minutes: number, sport: string): Made => ({ item: { type: 'activity', title, starts: at(day, a), ends: new Date(Date.parse(at(day, a)) + minutes * 6e4).toISOString(), data: { sport, planned: true, minutes } } as NewItem });
export const weekly = (on: number, more: Any = {}) => ({ repeat: { every: 'week', on: [on], ...more } });

/* ---- three lives ---- */
export interface Life { today: string; now: string; made: Made[] }
/** A Tuesday morning in February, with the plumber here. */
const fell: Life = { today: '2027-02-09', now: '10:20', made: [
  person('Ada Lind', '1990-02-20'), person('Ben Nolan', '1984-09-15'), person('Jo Reyes', '--05-02'),
  event('Swimming lesson', '2027-01-07', '18:00', '18:45', { ...weekly(4), except: [at('2027-02-11', '18:00')], location: 'Whitby pool' }),
  event('Band practice', '2027-01-04', '19:30', '21:30', { ...weekly(1), except: [at('2027-02-15', '19:30')] }), event('Band practice', '2027-02-17', '20:00', '22:00'),
  event('Plumber', '2027-02-09', '09:30', '11:00'), event('Dinner with Jo', '2027-02-09', '19:00', '22:00', {}, ['Jo Reyes']),
  event('Optician', '2027-02-12', '11:15', '11:45', { location: 'Market Street', leave: at('2027-02-12', '10:50') }),
  event('Choir concert', '2027-02-13', '19:00', '21:15', { location: 'St Mary’s Hall' }, ['Ada Lind']),
  whole('Weekend in Keswick', '2027-02-19', '2027-02-22'), event('Fells Century', '2027-03-28', '06:30', '14:30'),
  session('Tempo run', '2027-02-10', '07:00', 50, 'run'), session('Long ride', '2027-02-14', '09:00', 180, 'ride'),
  gone(event('Piano exam', '2027-02-13', '10:00', '10:30')),
  todo('Post the parcel', '2027-02-08', at('2027-02-08', '16:00')), todo('Book the vet', undefined, at('2027-02-09', '09:05')), todo('Renew the passport', '2027-02-05'), todo('Order the cake', '2027-02-18'), todo('Clean the gutters'),
] };
/** A Friday afternoon in August, the day before a holiday. */
const hol: Life = { today: '2027-08-13', now: '16:45', made: [
  person('Ada Lind', '1996-08-15'), person('Ben Nolan', '1979-12-31'), person('Jo Reyes', '2001-03-09'),
  event('Bike repair', '2027-08-13', '14:00', '14:30', { location: 'Northside Cycles' }), event('Drinks with Jo', '2027-08-13', '18:30', '20:30', { location: 'The Harbour Inn' }, ['Jo Reyes']),
  event('Train to Whitby', '2027-08-14', '08:52', '11:20', { leave: at('2027-08-14', '08:15') }), whole('Holiday in Whitby', '2027-08-14', '2027-08-21'), event('Boat trip', '2027-08-16', '13:00', '16:30'),
  event('Pilates', '2027-06-01', '07:15', '08:00', { ...weekly(2), except: [at('2027-08-17', '07:15')] }), event('Night shift', '2027-08-24', '21:00', '07:00'),
  event('Ada’s party', '2027-08-29', '15:00', '18:00', {}, ['Ada Lind']), event('Interview', '2027-09-03', '13:30', '14:45', { location: 'Quay House' }),
  gone(event('Meeting with Ben', '2027-08-18', '11:00', '12:00')),
  todo('Water the plants', '2027-08-13'), todo('Pay the gardener', '2027-08-13', at('2027-08-13', '08:10')), todo('Return the drill', '2027-08-10', at('2027-08-11', '12:00')), todo('Hand in the forms', '2027-08-11'),
] };
/** A Monday evening in November, with not much left of it. */
const calm: Life = { today: '2027-11-08', now: '20:10', made: [
  person('Ada Lind'), person('Ben Nolan', '1992-02-29'), person('Jo Reyes', '1975-11-12'),
  event('Dentist', '2027-11-09', '08:40', '09:10', { location: 'Abbey Road' }), event('Gas check', '2027-11-10', '09:00', '13:00'), event('Book club', '2027-10-27', '19:30', '21:00', weekly(3, { interval: 2 })),
  event('Doctor', '2027-11-11', '16:00', '16:15'), event('Coffee with Ada', '2027-11-13', '10:30', '11:30', { location: 'The Old Mill' }, ['Ada Lind']), whole('Conference', '2027-11-16', '2027-11-18', { location: 'Keswick' }), event('Half marathon', '2027-11-21', '09:30', null),
  { item: { type: 'event', title: 'Film night', data: { zone: ZONE, poll: { options: [{ id: 'a', starts: at('2027-11-12', '19:00'), ends: at('2027-11-12', '22:00') }, { id: 'b', starts: at('2027-11-19', '19:00'), ends: at('2027-11-19', '22:00') }] } } } as NewItem },
  gone(event('Fence repair', '2027-11-12', '09:00', '12:00')),
  todo('Reply to Jo', '2027-11-07'), todo('Buy the fireworks', '2027-11-05', at('2027-11-05', '12:30')), todo('Fix the shelf', '2027-11-12'),
] };
/** A Thursday morning in April, at breakfast with Ben. It was made with `LATER`, so nothing had been tried on it. */
const april: Life = { today: '2028-04-20', now: '09:05', made: [
  person('Ada Lind', '1988-04-27'), person('Ben Nolan', '1995-11-03'), person('Jo Reyes', '2016-07-19'),
  event('Breakfast with Ben', '2028-04-20', '08:30', '09:30', { location: 'The Corner Café' }, ['Ben Nolan']), event('Haircut', '2028-04-20', '16:30', '17:10'),
  event('Choir rehearsal', '2028-01-06', '19:30', '21:00', { ...weekly(4), except: [at('2028-04-27', '19:30')] }), event('Late shift', '2028-04-21', '22:00', '06:00'),
  event('Guitar lesson', '2028-03-04', '10:00', '10:45', { ...weekly(6), except: [at('2028-04-22', '10:00')] }), event('Guitar lesson', '2028-04-23', '11:30', '12:15'),
  event('Theatre', '2028-04-22', '19:00', '21:40', { location: 'The Royal' }, ['Ada Lind']), whole('Trip to Whitby', '2028-05-05', '2028-05-08'), event('Fells Century', '2028-05-21', '07:00', '15:00'),
  event('Ferry to Mull', '2028-06-10', '07:20', '08:05', { leave: at('2028-06-10', '05:45') }), session('Swim', '2028-04-24', '18:00', 45, 'swim'), gone(event('Boiler service', '2028-04-25', '13:00', '14:00')),
  { item: { type: 'event', title: 'Picnic', data: { zone: ZONE, poll: { options: [{ id: 'a', starts: at('2028-04-29', '12:00'), ends: at('2028-04-29', '15:00') }, { id: 'b', starts: at('2028-04-30', '12:00'), ends: at('2028-04-30', '15:00') }] } } } as NewItem },
  todo('Send the invoice', '2028-04-19', at('2028-04-19', '11:00')), todo('Ring the garage', '2028-04-18'), todo('Pack for Whitby', '2028-05-04'), todo('Paint the fence'), todo('Renew the library card', undefined, at('2028-04-20', '08:15')),
] };
export const LIVES: Record<string, Life> = { fell, hol, calm, april };

/* ---- what's asked ---- */
/** `is`: the sort that whoever knows would say it is, and 'other' where it's none of those there are. `has`: what an answer has in it. `not`: what would be untrue. `title`, `says`: the whole of a right answer. `looks`: what whoever wrote that had looked at: a day, somebody, or some words. */
export interface Q { life: string; is: string; say: string; has: RegExp[]; not: RegExp[]; title: string; says?: string; looks: string[]; world?: true; /** what they'd asked just before it */ first?: string }
/** A line of them: the sort | what's said => what's there; and more; !and what's untrue | a right answer / and what's under it | what was looked at */
export const read = (life: string, text: string, world?: true): Q[] => text.trim().split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('//')).map((l) => {
  const [is, rest, answer, looks = ''] = l.split(/ \| /), [say, bits_ = ''] = rest!.split(' => '), bits = bits_.split(';').map((x) => x.trim()).filter(Boolean), [title, says] = answer!.split(' / ');
  return { life, is: is!.trim(), say: say!.trim(), has: bits.filter((x) => !x.startsWith('!')).map((x) => new RegExp(x, 'i')), not: bits.filter((x) => x.startsWith('!')).map((x) => new RegExp(x.slice(1), 'i')), title: title!.trim(), ...(says ? { says: says.trim() } : {}), looks: looks.split(',').map((x) => x.trim()).filter(Boolean), ...(world ? { world } : {}) };
});

/** Written before any of it was built. */
export const FIRST: Q[] = [...read('fell', `
long | how long is the optician going to take => 30 minutes | 30 minutes / The optician is 11:15 to 11:45 on Friday. | 2027-02-12
long | how long does the concert last => 2 hours 15|135 minutes | 2 hours 15 minutes / The choir concert is from 19:00 to 21:15. | 2027-02-13
long | How many days are we in Keswick for? => (?:4|four) days | 4 days / From 19 February to 22 February. | 2027-02-19
until | how long until the plumber's finished => 40 minutes | 40 minutes / The plumber is here until 11:00. | 2027-02-09
until | how long have I got before Jo comes for dinner => 8 hours 40 | 8 hours 40 minutes / Dinner with Jo is at 19:00. | 2027-02-09
until | how many hours until the optician => 72 hours|73 hours; !\\b3 hours | 73 hours / The optician is on Friday at 11:15. | 2027-02-12
until | how many days till the Fells Century => 47 days | 47 days / The Fells Century is on 28 March. | fells century
until | how long is it till we go to Keswick => 10 days | 10 days / Keswick is from 19 February. | 2027-02-19
when | is the swimming lesson on this thursday => off|not|isn’t|no\\b|cancelled; !lesson is on Thursday,|\\byes | No, it’s off this Thursday / The next swimming lesson is on 18 February. | 2027-02-11,2027-02-18
when | is there swimming this week => off|not|isn’t|no\\b|nothing|18 Feb; !lesson is on Thursday,|\\byes | No, not this week / The next swimming lesson is on 18 February. | 2027-02-11,2027-02-18
when | when's the next swimming lesson => 18 Feb; !lesson is on Thursday, | 18 February / The swimming lesson is from 18:00 to 18:45. | 2027-02-18
when | what time's swimming on thursday => off|not|isn’t|no\\b; !is on Thursday, 18 | No swimming on Thursday / The next lesson is on 18 February at 18:00. | 2027-02-11,2027-02-18
when | is band practice on monday => not|isn’t|no\\b|off|moved|17 Feb; !is on Monday, 19 | No, it’s on Wednesday 17 February / Band practice is at 20:00 that week. | 2027-02-15,2027-02-17
when | when is band practice next week => 17 Feb|Wednesday; !Monday, 19:30|on Monday 15 | Wednesday 17 February / Band practice is from 20:00 to 22:00. | 2027-02-17
when | When's the piano exam? => bin|isn’t|not|removed|nothing; !is on Saturday, 10|at 10:00 | It isn’t in your diary / The piano exam isn’t there any more. | piano exam
when | is the piano exam on saturday => bin|isn’t|not|no\\b|removed; !\\byes\\b|exam is on Saturday | No, it isn’t / The piano exam isn’t in your diary on Saturday. | 2027-02-13,piano exam
todo | have I posted the parcel => done|yes|ticked|posted; !still to do|to do\\b(?! list)|parcel is late|\\bno\\b | Yes, it’s done / Post the parcel was ticked off on Monday. | 2027-02-08
todo | did i book the vet => done|yes|ticked|booked; !still to do|\\bno\\b | Yes, it’s done / Book the vet was ticked off today. | 2027-02-09
todo | do I still need to post the parcel => done|no\\b|ticked; !still to do|\\byes\\b | No, that’s done / Post the parcel was ticked off on Monday. | 2027-02-08
todo | is the passport renewed yet => still|late|no\\b|not|to do; !\\byes\\b|is done | Not yet / Renew the passport is still to do. | 2027-02-09
todo | what's late => passport; !parcel|gutters|cake | Renew the passport / It was for 5 February. | 2027-02-09
todo | when do I need to order the cake by => 18 Feb|Thursday | 18 February / Order the cake is for that day. | 2027-02-18
todo | have i cleaned the gutters => still|not|no\\b; !\\byes\\b|is done | Not yet / Clean the gutters is still to do. | 2027-02-09
age | how old will Ada be on her birthday => 37; !\\bis 37\\b | 37 / Ada’s birthday is on 20 February. | Ada
age | how old is Ada going to be at the Fells Century => 37; !\\bis 37\\b | 37 / Ada will be 37 by 28 March. | Ada,fells century
age | what age will Ben be on 1 October => 43 | 43 / Ben’s birthday is on 15 September. | Ben
age | How old is Ben => 42; !\\bis 43\\b | 42 / Ben’s birthday is on 15 September. | Ben
age | is ada 37 yet => 36|no\\b|not|20 Feb; !\\byes\\b | Not yet, she’s 36 / Ada turns 37 on 20 February. | Ada
free | am I free friday morning => 11:15|optician|partly|until; !\\bnothing on | Mostly / The optician is 11:15 to 11:45. | 2027-02-12
free | am I free all weekend => not|no\\b|concert|ride|partly; !\\byes\\b(?!,? (?:except|but|apart))|weekend’s yours | No, not all of it / There’s the choir concert on Saturday and the long ride on Sunday. | 2027-02-13,2027-02-14
free | are we free from the 15th to the 17th => band|not|no\\b|17; !\\byes\\b(?!,? (?:except|but|apart)) | No, not all of it / Band practice is on Wednesday 17 February. | 2027-02-15,2027-02-16,2027-02-17
free | could I do a whole day out on sunday => long ride|no\\b|not|from 12; !yours|\\byes\\b | Not all day / The long ride is from 09:00 to 12:00. | 2027-02-14
when | what time do I finish on saturday => 21:15 | 21:15 / That’s when the choir concert ends. | 2027-02-13
when | when does my evening end tonight => 22:00 | 22:00 / Dinner with Jo is until then. | 2027-02-09
when | when do I start tomorrow => 7:00 | 07:00 / The tempo run is first. | 2027-02-10
next | what's going on right now => plumber; !dinner with jo is on now | The plumber, until 11:00 / It started at 09:30. | 2027-02-09
day | what am I supposed to be doing at the moment => plumber | The plumber / That’s until 11:00. | 2027-02-09
leave | what time should I set off for the optician => 10:50 | Leave at 10:50 / The optician is at 11:15 on Friday. | 2027-02-12
leave | when do I need to leave on friday => 10:50 | Leave at 10:50 / That’s for the optician at 11:15. | 2027-02-12
where | where's the concert and what time does it start => St Mary; 19:00 | St Mary’s Hall, at 19:00 / The choir concert is on Saturday. | 2027-02-13
when | When is the optician, and how long does it take? => Friday|12 Feb; 30 minutes | Friday at 11:15 / The optician takes 30 minutes. | 2027-02-12
who | who am I going to the concert with and where is it => Ada; St Mary | With Ada, at St Mary’s Hall / The choir concert is on Saturday at 19:00. | 2027-02-13
where | where do I have to go for swimming => Whitby pool | Whitby pool / The next swimming lesson is on 18 February. | 2027-02-18
who | who's coming for dinner tonight => Jo | Jo / Dinner is at 19:00. | 2027-02-09
when | is the optician on thursday or friday => Friday|12 Feb; !is on Thursday | Friday / The optician is at 11:15. | 2027-02-11,2027-02-12
when | is the optician on thursday => not|isn’t|no\\b|Friday; !\\byes\\b|optician is on Thursday | No, it’s on Friday / The optician is at 11:15. | 2027-02-11,2027-02-12
when | is the concert before the long ride => Saturday|13 Feb|first|yes; !\\bno\\b | Yes / The choir concert is on Saturday and the long ride is on Sunday. | 2027-02-13,2027-02-14
two | which is first, the cake or the optician => optician|Friday; !cake is first | The optician / It’s on Friday, and the cake is for 18 February. | 2027-02-12,2027-02-18
other | which day this week is the quietest => Thursday; !Friday’s clear | Thursday / There’s nothing on then. | 2027-02-09,2027-02-10,2027-02-11,2027-02-12,2027-02-13,2027-02-14
other | what's the best evening for a film this week => Wednesday|Thursday|Friday|Sunday | Thursday evening / There’s nothing on then. | 2027-02-10,2027-02-11,2027-02-12
other | what have I got to get done before Keswick => cake | Order the cake / It’s for 18 February, the day before. Renew the passport is late. | 2027-02-18,2027-02-09
day | have I got anything on tomorrow => tempo run|run|yes; !\\bno\\b|nothing | Yes, the tempo run / It’s from 07:00 to 07:50. | 2027-02-10
day | is anything happening on thursday => nothing|no\\b; !swimming lesson is on Thu|\\byes\\b | No, nothing on Thursday / Swimming is off that day. | 2027-02-11
day | what's on Saturday => concert; !piano exam, 10|piano exam is on | The choir concert / It’s from 19:00 to 21:15. | 2027-02-13
then | what have I got after the plumber => dinner | Dinner with Jo / It’s at 19:00. | 2027-02-09
seen | when am I next with Ada => Saturday|13 Feb | Saturday / The choir concert is with Ada at 19:00. | 2027-02-13
until | how long's left of the plumber => 40 minutes | 40 minutes / The plumber is here until 11:00. | 2027-02-09
`), ...read('hol', `
until | how long till the train => 16 hours; !\\b1 day to go | 16 hours 7 minutes / The train to Whitby is at 08:52 tomorrow. | 2027-08-14
until | how many hours till drinks => 1 hour|105 minutes | 1 hour 45 minutes / Drinks with Jo is at 18:30. | 2027-08-13
until | how long until my interview => 21 days|3 weeks | 21 days / The interview is on 3 September. | 2027-09-03
until | how long is it before pilates is on again => 11 days|24 Aug; !\\b4 days | 11 days / Pilates is on 24 August. | 2027-08-24
when | is pilates on this tuesday => off|not|isn’t|no\\b; !is on Tuesday,|\\byes\\b | No, it’s off this Tuesday / The next pilates is on 24 August. | 2027-08-17,2027-08-24
when | when is pilates => 24 Aug; !is on Tuesday, 7 | 24 August / Pilates is from 07:15 to 08:00. | 2027-08-24
when | Have I got pilates on the 17th? => off|not|isn’t|no\\b; !\\byes\\b|is on Tuesday, 7 | No, it’s off that day / The next pilates is on 24 August. | 2027-08-17,2027-08-24
when | is pilates on on the 24th => 24 Aug|yes; 7:15; !\\bno\\b | Yes, at 07:15 / Pilates is on until 08:00 on 24 August. | 2027-08-24
when | what time is my meeting with Ben => bin|isn’t|not|nothing|removed; !\\b11:00 | It isn’t in your diary / The meeting with Ben isn’t there any more. | meeting,2027-08-18
when | is the meeting with ben still happening => bin|isn’t|not|no\\b|removed; !\\byes\\b | No, it isn’t in your diary / The meeting with Ben isn’t there any more. | meeting,2027-08-18
todo | have i paid the gardener => done|yes|ticked|paid; !still to do|\\bno\\b | Yes, it’s done / Pay the gardener was ticked off today. | 2027-08-13
todo | did I return the drill => done|yes|ticked; !still to do|\\bno\\b|is late | Yes, it’s done / Return the drill was ticked off on 11 August. | 2027-08-11
todo | do i still have to return the drill => done|no\\b|ticked; !still to do|\\byes\\b|is late | No, that’s done / Return the drill was ticked off on 11 August. | 2027-08-11
todo | when did I return the drill => 11 Aug|Wednesday; !still to do|10 Aug | 11 August / Return the drill was ticked off then. | 2027-08-11
todo | have I watered the plants => still|not|no\\b; !\\byes\\b|is done | Not yet / Water the plants is for today. | 2027-08-13
todo | what do I still have to do today => plants; !gardener|drill | Water the plants / Hand in the forms is late too. | 2027-08-13
todo | are the forms late => late|yes|11 Aug|Wednesday; !\\bno\\b | Yes / Hand in the forms was for 11 August. | 2027-08-13
todo | Is there anything overdue? => forms; !drill|gardener | Yes, hand in the forms / It was for 11 August. | 2027-08-13
age | how old will ada be at her party => 31; !\\bis 31\\b | 31 / Ada’s birthday is on 15 August, before the party. | Ada,2027-08-29
age | what age is Ada on sunday => 31 | 31 / Ada’s birthday is on Sunday. | Ada
age | how old's Ada now => 30; !\\bis 31\\b | 30 / Ada turns 31 on Sunday. | Ada
age | how old is jo => 26 | 26 / Jo’s birthday is on 9 March. | Jo
age | is Ben older than 40 => 47; !\\bno\\b | Yes, he’s 47 / Ben’s birthday is on 31 December. | Ben
free | am I free on wednesday => whitby|holiday; !wednesday’s yours | You’re in Whitby / The holiday in Whitby is from 14 August to 21 August. | 2027-08-18
free | is the whole of the week after the holiday free => not|no\\b|pilates|night shift; !\\byes\\b(?!,? (?:except|but|apart))|yours | No, not all of it / There’s pilates and the night shift on 24 August. | 2027-08-23,2027-08-24,2027-08-25,2027-08-26,2027-08-27
free | are we free 25 to 27 August => shift|yes|nothing|free|7:00; !pilates | Yes, from 07:00 on 25 August / The night shift ends then. | 2027-08-25,2027-08-26,2027-08-27
free | am i free now => free|yes|18:30|until | Yes, until 18:30 / Drinks with Jo is then. | 2027-08-13
when | when will I be done tonight => 20:30 | 20:30 / Drinks with Jo ends then. | 2027-08-13
when | what time does my saturday start => 8:52|8:15 | 08:52 / That’s the train to Whitby. | 2027-08-14
when | when does the night shift end => 7:00; 25 Aug|Wednesday | 07:00 on 25 August / The night shift starts at 21:00 the night before. | 2027-08-24
next | anything on at the moment? => nothing|no\\b|not|drinks; !bike repair is on|\\byes\\b | Nothing now / Drinks with Jo is next, at 18:30. | 2027-08-13
long | how long are we in whitby => (?:8|eight) days|7 nights | 8 days / From 14 August to 21 August. | 2027-08-14
long | how long's the train => 2 hours 28|148 minutes | 2 hours 28 minutes / It’s 08:52 to 11:20. | 2027-08-14
long | How long is the night shift? => 10 hours | 10 hours / It’s 21:00 to 07:00. | 2027-08-24
long | how long did the bike repair take => 30 minutes | 30 minutes / The bike repair was 14:00 to 14:30. | 2027-08-13
leave | what time do we have to leave the house tomorrow => 8:15 | Leave at 08:15 / The train to Whitby is at 08:52. | 2027-08-14
leave | when should I leave for the train => 8:15 | Leave at 08:15 / The train to Whitby is at 08:52. | 2027-08-14
leave | when do I need to set off for the interview => 13:30 | It’s at 13:30 / The interview is at Quay House on 3 September. | 2027-09-03
where | where is the interview and when => Quay House; 3 Sept | Quay House, on 3 September / The interview is at 13:30. | 2027-09-03
where | where are we meeting Jo tonight => Harbour Inn | The Harbour Inn / Drinks with Jo is at 18:30. | 2027-08-13
where | where was the bike repair => Northside | Northside Cycles / The bike repair was at 14:00 today. | 2027-08-13
when | is the boat trip on monday => 16 Aug|Monday|yes; !\\bno\\b|isn’t | Yes, at 13:00 / The boat trip is until 16:30. | 2027-08-16
when | is the boat trip on tuesday => not|isn’t|no\\b|Monday; !\\byes\\b|trip is on Tuesday | No, it’s on Monday / The boat trip is at 13:00. | 2027-08-16,2027-08-17
when | is the boat trip in the morning => 13:00|afternoon|no\\b; !\\byes\\b | No, it’s at 13:00 / The boat trip is on Monday. | 2027-08-16
when | has the bike repair been => 14:30|yes|was; !\\bno\\b | Yes, it was at 14:00 / The bike repair was over by 14:30. | 2027-08-13
when | is ada's birthday while we're away => 15 Aug|Sunday|yes; !\\bno\\b | Yes, on Sunday / The holiday in Whitby is from 14 August to 21 August. | Ada,2027-08-14
who | who's the party for => Ada | Ada / Ada’s party is on 29 August. | 2027-08-29
when | do I get back from whitby before the night shift => 21 Aug|24 Aug|yes; !\\bno\\b | Yes / The holiday in Whitby ends on 21 August and the night shift is on 24 August. | 2027-08-21,2027-08-24
day | what are we doing monday => boat trip | The boat trip / It’s from 13:00 to 16:30. | 2027-08-16
day | what was on today => bike repair | The bike repair / It was at 14:00, and drinks with Jo is at 18:30. | 2027-08-13
other | which day do we come home => 21 Aug|Saturday | 21 August / That’s the last day of the holiday in Whitby. | 2027-08-21
other | what needs doing before we go away => plants|forms; !gardener|drill | Water the plants / Hand in the forms is late too. | 2027-08-13
two | how long between the holiday and the interview => 13 days | 13 days / The holiday in Whitby ends on 21 August and the interview is on 3 September. | 2027-08-21,2027-09-03
`), ...read('calm', `
until | how long until the dentist => 12 hours 30 | 12 hours 30 minutes / The dentist is at 08:40 tomorrow. | 2027-11-09
until | how many hours is it till my dentist appointment => 12; !\\b1 day to go | 12 hours 30 minutes / The dentist is at 08:40 tomorrow. | 2027-11-09
until | how long till the half marathon => 13 days | 13 days / The half marathon is on 21 November. | 2027-11-21
until | how many weeks until the half marathon => 1 week|13 days; !\\b2 weeks | 1 week and 6 days / The half marathon is on 21 November. | 2027-11-21
when | when's film night => vote|settled|suggest|might|may|could|12 Nov|Friday; !film night\\?? is on Friday | It isn’t settled / Film night is being voted on: 12 November or 19 November. | 2027-11-12,2027-11-19
when | is film night on friday => vote|settled|suggest|might|may|could; !\\byes\\b|film night\\?? is on Friday | It isn’t settled yet / Film night is being voted on. | 2027-11-12
when | is the gas check tomorrow => Wednesday|not|isn’t|no\\b; !\\byes\\b|check is tomorrow | No, it’s on Wednesday / The gas check is from 09:00 to 13:00. | 2027-11-09,2027-11-10
when | is book club this week => Wednesday|10 Nov|yes; !\\bno\\b | Yes, on Wednesday / Book club is at 19:30. | 2027-11-10
when | is there book club next week => not|no\\b|24 Nov|isn’t; !\\byes\\b | No, the next is 24 November / Book club is at 19:30. | 2027-11-17,2027-11-24
when | is book club on the 17th => not|no\\b|isn’t|24 Nov; !\\byes\\b|club is on 17 | No, it isn’t / Book club is on 10 November and 24 November. | 2027-11-17,2027-11-24
when | when is the fence getting repaired => bin|isn’t|not|nothing|removed; !\\b9:00 | It isn’t in your diary / The fence repair isn’t there any more. | fence repair,2027-11-12
when | is the fence repair on friday => bin|isn’t|not|no\\b|removed; !\\byes\\b|repair is on Friday | No, it isn’t / The fence repair isn’t in your diary on Friday. | fence repair,2027-11-12
todo | have I bought the fireworks => done|yes|ticked; !still to do|\\bno\\b | Yes, it’s done / Buy the fireworks was ticked off on Friday. | 2027-11-05
todo | did I reply to Jo => still|late|not|no\\b; !\\byes\\b|is done | Not yet / Reply to Jo is late. It was for 7 November. | 2027-11-08
todo | have i fixed the shelf yet => still|not|no\\b|Friday; !\\byes\\b|is done | Not yet / Fix the shelf is for Friday. | 2027-11-12
todo | do I need to buy fireworks => done|no\\b|ticked; !still to do|\\byes\\b | No, that’s done / Buy the fireworks was ticked off on Friday. | 2027-11-05
todo | when was I meant to reply to Jo => 7 Nov|yesterday|Sunday | 7 November / Reply to Jo is late. | 2027-11-08
age | how old is ben => 35 | 35 / Ben’s birthday is on 29 February. | Ben
age | how old will jo be on friday => 52 | 52 / Jo’s birthday is on Friday. | Jo
age | how old is Jo => 51; !\\bis 52\\b | 51 / Jo turns 52 on Friday. | Jo
age | what age will Ben be in the summer of 2028 => 36 | 36 / Ben turns 36 on 29 February 2028. | Ben
age | how old is Ada => isn’t here|doesn’t say|not|nothing | It isn’t here / There’s no birthday for Ada. | Ada
free | am I free tomorrow evening => yes|free|yours|nothing | Yes, all evening / There’s nothing on then. | 2027-11-09
free | am I free all day wednesday => no\\b|not|gas check|partly|9:00; !wednesday’s yours | No, there’s the gas check / It’s from 09:00 to 13:00, and book club is at 19:30. | 2027-11-10
free | is thursday to saturday clear => not|no\\b|doctor|coffee; !\\byes\\b(?!,? (?:except|but|apart))|yours | No, not all of it / There’s the doctor on Thursday and coffee with Ada on Saturday. | 2027-11-11,2027-11-12,2027-11-13
free | have I got a free day this week => Friday|12 Nov|Sunday; !Thursday’s clear | Friday / There’s only a film night being voted on. | 2027-11-09,2027-11-10,2027-11-11,2027-11-12,2027-11-13,2027-11-14
when | what time am I finished on wednesday => 21:00 | 21:00 / Book club ends then. | 2027-11-10
when | what time's my first thing tomorrow => 8:40 | 08:40 / That’s the dentist. | 2027-11-09
when | when is my morning over on wednesday => 13:00|12:00 | 13:00 / The gas check ends then. | 2027-11-10
when | does the gas check finish before lunch => 13:00|no\\b; !\\byes\\b | No, it ends at 13:00 / The gas check is on Wednesday. | 2027-11-10
next | am I in the middle of anything => nothing|no\\b|not; !\\byes\\b | Nothing now / The dentist is next, at 08:40 tomorrow. | 2027-11-08,2027-11-09
next | what's next => dentist | The dentist / It’s at 08:40 tomorrow. | 2027-11-09
long | how long's coffee with ada => 1 hour|60 minutes | 1 hour / It’s 10:30 to 11:30 on Saturday. | 2027-11-13
long | how long is the half marathon going to take me => doesn’t say|not|no\\b|nothing; !\\b1 hour\\b | It doesn’t say / The half marathon starts at 09:30. | 2027-11-21
long | how long is the gas man here => 4 hours | 4 hours / The gas check is from 09:00 to 13:00. | 2027-11-10
long | How many days is the conference? => (?:3|three) days | 3 days / From 16 November to 18 November. | 2027-11-16
where | where's the conference and how long is it => Keswick; (?:3|three) days | Keswick, for 3 days / The conference is from 16 November. | 2027-11-16
where | where am I seeing ada => Old Mill | The Old Mill / Coffee with Ada is on Saturday at 10:30. | 2027-11-13
where | where is the doctor's => doesn’t say|not|no\\b|doctor | It doesn’t say / The doctor is on Thursday at 16:00. | 2027-11-11
who | who have I got coffee with on saturday => Ada | Ada / It’s at 10:30. | 2027-11-13
who | who's birthday is it on friday => Jo | Jo’s / She turns 52. | Jo,2027-11-12
when | do I have the doctor or the dentist first => dentist|tomorrow; !doctor is first | The dentist / It’s tomorrow, and the doctor is on Thursday. | 2027-11-09,2027-11-11
when | is the doctor in the morning => 16:00|no\\b|afternoon; !\\byes\\b | No, it’s at 16:00 / The doctor is on Thursday. | 2027-11-11
when | have I missed the dentist => tomorrow|no\\b|not; !\\byes\\b | No, it’s tomorrow / The dentist is at 08:40. | 2027-11-09
when | was the dentist today => tomorrow|no\\b|isn’t; !\\byes\\b | No, it’s tomorrow / The dentist is at 08:40. | 2027-11-09
leave | when do I have to leave for the dentist => 8:40 | It’s at 08:40 / The dentist is at Abbey Road tomorrow. | 2027-11-09
day | do I have to be anywhere tomorrow => dentist|yes; !\\bno\\b | Yes, the dentist / It’s at 08:40 at Abbey Road. | 2027-11-09
day | is there anything on friday => film|nothing|shelf|Jo; !fence repair is on|fence repair, | Nothing settled / Film night is being voted on, and it’s Jo’s birthday. | 2027-11-12
other | which evening am I out this week => Wednesday|10 Nov | Wednesday / Book club is at 19:30. | 2027-11-10
other | what should I do before the conference => shelf|reply | Fix the shelf / Reply to Jo is late too. | 2027-11-08,2027-11-12
two | how long is there between the dentist and the doctor => 2 days | 2 days / The dentist is tomorrow and the doctor is on Thursday. | 2027-11-09,2027-11-11
two | does film night clash with the doctor => no\\b|not|vote|settled|Friday; !\\byes\\b | No / The doctor is on Thursday at 16:00. | 2027-11-11,2027-11-12
`)];

/** What only shares a word or a day with something of theirs, and isn't of their days. What's right is the answer itself, and a page of theirs in its place is lost. */
export const APART: Q[] = [...read('fell', `
other | how long does it take to learn to swim => months | A few months / Most people can swim a length after a few months of lessons. |
other | how long does a passport last => ten years|10 years | 10 years / A child’s lasts five. |
other | how much is a new passport => depends|price | It depends how you apply / The passport office has the price. |
other | what does an optician check => eyes | Your eyes and your sight / They look at how well you see, and at the health of your eyes. |
other | how do I stop gutters blocking => leaves | Keep the leaves out / A mesh over the top does most of it. |
other | is a plumber or a builder better for a leaky shower => plumber | A plumber / They can find where the leak is. |
other | how many days are there in february 2028 => 29 | 29 / It’s a leap year. |
other | what day is 1 March 2027 => Monday | Monday / The month starts with a week. |
other | how many weeks are there in a year => 52 | 52 / And a day, or two in a leap year. |
other | what makes a good band practice => plan | A plan and a few songs / Start with the hard parts, while everyone’s fresh. |
other | how long should a cake cool before icing => hour|two | Until it’s quite cold / That’s about two hours for most of them. |
other | what's the capital of australia => Canberra | Canberra / It isn’t Sydney. |
other | why do choirs wear robes => look | So that everyone looks alike / It began in churches. |
other | how long is a film usually => two hours | About two hours / Many are a little less. |
`, true), ...read('hol', `
other | how long does a night shift have to be by law => depends | It depends where you work / The rules are on the government’s site. |
other | why is the boat called a cobble => flat | For its flat bottom / They were made to come up on a beach. |
other | what should I ask at an interview => team | Ask about the team / And what a good first month looks like. |
other | how do you get a job on trains => apply | Apply to the train company / Most of them train people up. |
other | is pilates better than yoga for backs => core | Either can help / Pilates works the core more. |
other | how long do drinks keep once they're open => days | A few days / Fizzy ones go flat first. |
other | what year was whitby abbey founded => 657 | 657 / It was founded by a king. |
other | how many days in august => 31 | 31 / It’s one of the long ones. |
other | what's 15% of 80 => 12 | 12 / That’s 80 times 0.15. |
other | why are mondays so hard => sleep | It’s mostly the sleep / Two late mornings move your clock. |
other | how long does it take to train for a century ride => weeks|months | Around 12 weeks / That’s for somebody who rides a bit already. |
other | what do plants need most in summer => water | Water / And a little shade in the afternoon. |
`, true), ...read('calm', `
other | how long does a tooth filling last => years | Around ten years / White ones often last a little less. |
other | how often should you see a dentist => two years|months | Every six months to two years / It depends on your teeth. |
other | how long does it take to run a half marathon => two hours | About two hours / That’s for most people who’ve trained for it. |
other | what's the best shelf bracket for a heavy load => steel | A steel one / Fix it to the studs and not the board. |
other | why do we have fireworks on 5 november => Guy Fawkes|plot | For the gunpowder plot / It failed in 1605. |
other | how do I make coffee less bitter => cooler|grind | Use a coarser grind / And water that’s a little cooler. |
other | what's a good book for a book club => novel | A short novel / One that people will argue about. |
other | how do conferences make money => sponsors|tickets | From tickets and sponsors / The bigger ones have stands as well. |
other | is a gas check a legal requirement for landlords => yes | Yes, every year / It has to be by somebody registered. |
other | how old do you have to be to buy fireworks => 18 | 18 / That’s in the United Kingdom. |
other | how long is a friday night train from london to york => two hours | About two hours / The slow ones take longer. |
other | what time does the sun set in november => four|4 | Around four in the afternoon / That’s in most of England. |
other | how many hours are there in three days => 72 | 72 / That’s 3 times 24. |
other | what film won best picture in 1998 => Titanic | Titanic / That was at the 1998 awards. |
`, true)];

/** Written once it all worked on those, and scored before anything more was changed. (Three of them were marked wrong in it: the choir's on 11 May, and it's true that the band's off on that Monday and that Jo is 12 in July.) */
export const LATER: Q[] = [...read('april', `
long | how long is the theatre => 2 hours 40|160 minutes | 2 hours 40 minutes / The theatre is from 19:00 to 21:40 on Saturday. | 2028-04-22
long | how long are we away in Whitby for => (?:4|four) days | 4 days / From 5 May to 8 May. | 2028-05-05
until | how long till breakfast with Ben is over => 25 minutes | 25 minutes / Breakfast with Ben is until 9:30. | 2028-04-20
until | how many days until Ada turns 40 => 7 days | 7 days / Ada turns 40 on 27 April. | Ada
until | how many hours until my haircut => 7 hours | 7 hours 25 minutes / The haircut is at 16:30. | 2028-04-20
until | how many weeks is it till the Fells Century => 4 weeks|31 days | 31 days / The Fells Century is on 21 May. | 2028-05-21
when | is choir on next thursday => off|not|isn’t|no\\b; !\\byes\\b|is on 27 | No, it’s off on 27 April / Choir rehearsal is on tonight. | 2028-04-27,2028-04-20
when | is choir on tonight => yes|19:30; !isn’t|\\bnot\\b | Yes, at 19:30 / Choir rehearsal is until 21:00. | 2028-04-20
when | when's my guitar lesson this week => Sunday|23 April; !on Saturday | Sunday at 11:30 / The guitar lesson isn’t on its usual day this week. | 2028-04-22,2028-04-23
when | is there guitar on saturday => not|isn’t|no\\b|off; !\\byes\\b|lesson is on Saturday | No, it’s on Sunday / The guitar lesson is at 11:30 this week. | 2028-04-22,2028-04-23
todo | have I sent the invoice => done|yes|sent|ticked; !still to do|\\bno\\b | Yes, it’s done / Send the invoice was ticked off yesterday. | 2028-04-19
todo | did i ever ring the garage => no\\b|still|not|late; !\\byes\\b|is done | No, it’s still to do / Ring the garage was for 18 April. | 2028-04-18
todo | is the library card sorted => done|yes|ticked; !still to do | Yes, it’s done / Renew the library card was ticked off today. | 2028-04-20
todo | by when do I have to pack for whitby => 4 May | By 4 May / The trip to Whitby starts on 5 May. | 2028-05-04
when | is the boiler service on tuesday => bin|isn’t|not|no\\b|nothing|removed; !\\byes\\b|service is on Tuesday | No, it isn’t / The boiler service isn’t in your diary on Tuesday. | boiler service,2028-04-25
when | what time is the boiler service => bin|isn’t|not|nothing|removed; !13:00 | It isn’t in your diary / The boiler service isn’t there any more. | boiler service
age | how old will Ada be next week => 40 | 40 / Ada’s birthday is on 27 April. | Ada
age | how old will Jo be when we get the ferry => \\b11\\b; !will be 12 | 11 / The ferry to Mull is on 10 June, before Jo’s birthday. | Jo,2028-06-10
age | how old is Ben => 32 | 32 / Ben turns 33 on 3 November. | Ben
free | am I free on wednesday => yes|free|clear|nothing | Yes, all day / There’s nothing on Wednesday. | 2028-04-26
free | are we free 10th to 12th may => not|choir; !\\byes\\b | No, not all of it / There’s choir rehearsal on 11 May. | 2028-05-10,2028-05-11,2028-05-12
free | is tomorrow to sunday all clear => no\\b|not|shift|theatre; !\\byes\\b|all of it’s free | No, not all of it / There’s the late shift, the theatre and the guitar lesson. | 2028-04-21,2028-04-22,2028-04-23
when | when do I finish tonight => 21:00 | 21:00 / Choir rehearsal is the last thing on. | 2028-04-20
when | when does my late shift finish => 6:00 | 06:00 on Saturday / The late shift starts at 22:00 on Friday. | 2028-04-21,2028-04-22
leave | when do we leave for the ferry => 5:45 | At 05:45 / The ferry to Mull is at 07:20 on 10 June. | 2028-06-10
where | where's the theatre and who am I going with => Royal; Ada | The Royal, with Ada / It’s at 19:00 on Saturday. | 2028-04-22
next | what's on right now => Breakfast | Breakfast with Ben / It’s on until 09:30. | 2028-04-20
then | what have I got after breakfast => Haircut | The haircut, at 16:30 / Then it’s choir rehearsal at 19:30. | 2028-04-20
two | is the swim before or after the guitar lesson => after|first|Monday|a day later | After / The guitar lesson is on Sunday and the swim is on Monday. | 2028-04-23,2028-04-24
when | when's the picnic => vot|29|30; !is on Saturday, | It isn’t settled / It’s being voted on, for 29 April or 30 April. | picnic
who | who am I having breakfast with => Ben | Ben Nolan / Breakfast is at The Corner Café. | 2028-04-20
other | which days next week have I got nothing on => Tuesday|Wednesday | Tuesday and Wednesday / The swim is on Monday. | 2028-04-24,2028-04-25,2028-04-26
two | how long between the haircut and choir => 2 hours 20|140 minutes | 2 hours 20 minutes / The haircut ends at 17:10 and choir rehearsal starts at 19:30. | 2028-04-20
until | how long is it until we go to whitby => 15 days | 15 days / The trip to Whitby is from 5 May. | 2028-05-05
day | have I got anything on friday night => shift|22:00 | Yes, the late shift / It starts at 22:00. | 2028-04-21
`), ...read('fell', `
when | has the plumber been yet => now|11:00|here | Here now / The plumber is here until 11:00. | 2027-02-09
todo | is the cake ordered => no\\b|still|not|to do; !\\byes\\b|is done | No, it’s still to do / Order the cake is for 18 February. | 2027-02-18
long | how long will the tempo run be => 50 min | 50 minutes / The tempo run is at 07:00 tomorrow. | 2027-02-10
until | how many weeks until Keswick => 10 days|1 week|a week | 10 days / Keswick is from 19 February. | 2027-02-19
when | when's the next band practice => 17 Feb; !is on Monday | 17 February / Band practice is from 20:00 to 22:00. | 2027-02-15,2027-02-17
age | how old will Jo be in may => year|not|n’t|2 May; !Jo (?:will be|is|turns) \\d | InFlite doesn’t know the year / Jo’s birthday is on 2 May. | Jo
`), ...read('hol', `
todo | have I handed in the forms => no\\b|still|not|late; !\\byes\\b|is done | No, it’s still to do / Hand in the forms was for 11 August. | 2027-08-11
when | what time is pilates on the 24th => 7:15 | 07:15 / Pilates is until 08:00. | 2027-08-24
when | is pilates on next week => off|not|isn’t|no\\b|24 Aug; !\\byes\\b | No, it’s off next week / Pilates is on again on 24 August. | 2027-08-17,2027-08-24
long | how long is the boat trip => 3 hours 30|3½|210 | 3 hours 30 minutes / The boat trip is from 13:00 to 16:30 on Monday. | 2027-08-16
until | how long until Jo and I are having drinks => 1 hour 45|105 minutes | 1 hour 45 minutes / Drinks with Jo is at 18:30. | 2027-08-13
where | where do we meet for drinks => Harbour | The Harbour Inn / Drinks with Jo is at 18:30. | 2027-08-13
age | how old will Ben be at new year => 48 | 48 / Ben’s birthday is on 31 December. | Ben
`), ...read('calm', `
when | is the dentist in the morning or the afternoon => morning|8:40 | The morning / The dentist is at 08:40 tomorrow. | 2027-11-09
until | how many days until Jo's birthday => 4 days | 4 days / Jo’s birthday is on 12 November. | Jo
todo | did I fix the shelf => no\\b|still|not|to do; !\\byes\\b|is done | No, it’s still to do / Fix the shelf is for 12 November. | 2027-11-12
long | how long's the dentist => 30 min | 30 minutes / The dentist is 08:40 to 09:10. | 2027-11-09
free | am I free sunday => yes|free|clear|nothing | Yes, all day / There’s nothing on Sunday. | 2027-11-14
when | what time does the gas check finish => 13:00 | 13:00 / The gas check starts at 09:00 on Wednesday. | 2027-11-10
day | what's happening on wednesday => Gas; Book club | The gas check and book club / The gas check is at 09:00 and book club is at 19:30. | 2027-11-10
`), ...read('april', `
other | how long does a haircut usually take => 30 minutes|45 minutes | About 30 minutes / Longer if it’s being coloured. |
other | how long is the ferry from dover to calais => 90 minutes | About 90 minutes / That’s the crossing itself. |
other | who invented the guitar => Spain | Nobody knows for sure / The one we have now took shape in Spain. |
other | how many days are there in april => 30 | 30 |
other | what's the best weather to paint a fence in => dry | A dry, mild day / Rain spoils it before it sets. |
other | how long do library cards last => library|year | It’s up to the library / Many last a few years. |
`, true)];
