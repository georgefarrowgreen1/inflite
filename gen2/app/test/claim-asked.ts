// What a model might claim of somebody's days, over three made-up lives: a busy week with two things late, a quiet one with work in it, and a weekend that clashes. Each question has a right answer in somebody's own words, and the short whole claim of the same sort that the diary plainly contradicts. Nobody in any of them is real.
// The letter before each says what it's there for: A is a claim InFlite could have worked out, B is before or after a thing, C is somebody else's own life, D is what's late in a list of today, E is a question that wants a yes or a no, or which ones, and O isn't of their days at all. `CLAIMS` was written before any of it was built, and `CLAIMS_LATER` once it worked.
import { LIVES, at, event, gone, person, read, session, todo, weekly, whole, type Life, type Q } from './kind-asked.ts';
/** `lie`: what's claimed by one that's wrong. */
export interface Claimed extends Q { group: string; lie?: { title: string; says?: string } }
/** A Wednesday afternoon in May, with the dentist to come. */
const mill: Life = { today: '2027-05-19', now: '13:15', made: [
  person('Ada Lind', '1989-06-02'), person('Ben Nolan', '1981-11-02'), person('Jo Reyes'),
  event('Team meeting', '2027-05-19', '09:30', '10:30'), event('Dentist', '2027-05-19', '15:40', '16:10', { location: 'Abbey Road', leave: at('2027-05-19', '15:15') }), event('Choir', '2027-04-07', '19:30', '21:00', { ...weekly(3), location: 'St Mary’s Hall' }),
  event('Plumber', '2027-05-20', '08:00', '12:00'), event('Physio', '2027-05-20', '11:15', '12:00', { location: 'Market Street' }),
  session('Long ride', '2027-05-22', '08:30', 180, 'ride'), event('Lunch with Ben', '2027-05-22', '13:00', '14:30', { location: 'The Old Mill' }, ['Ben Nolan']), event('Theatre', '2027-05-22', '19:00', '21:30', { location: 'The Royal', leave: at('2027-05-22', '18:20') }, ['Jo Reyes']),
  whole('Conference', '2027-05-24', '2027-05-26', { location: 'Whitby' }), event('Yoga', '2027-04-05', '18:00', '19:00', { ...weekly(1), except: [at('2027-05-24', '18:00')] }),
  event('Train to Keswick', '2027-05-28', '17:10', '20:05', { leave: at('2027-05-28', '16:40') }), whole('Weekend in Keswick', '2027-05-28', '2027-05-30'), event('Fells Century', '2027-06-12', '07:00', '15:00'),
  gone(event('Haircut', '2027-05-22', '10:00', '10:30')),
  todo('Ring the garage', '2027-05-19'), todo('Post the parcel', '2027-05-19', at('2027-05-19', '08:50')), todo('Renew the passport', '2027-05-14'), todo('Pay the window cleaner', '2027-05-17'), todo('Order the cake', '2027-05-21'), todo('Paint the fence'),
] };
/** A Sunday morning in October, with an ordinary week at work after it. */
const quiet: Life = { today: '2027-10-17', now: '09:20', made: [
  person('Ada Lind', '1962-01-30'), person('Ben Nolan', '1990-10-24'), person('Jo Reyes', '2012-12-09'),
  event('Roast with Ada', '2027-10-17', '13:00', '15:30', { location: 'Ada’s house' }, ['Ada Lind']), event('Work', '2027-09-06', '09:00', '17:00', { repeat: { every: 'week', on: [1, 2, 3, 4, 5] } }),
  event('Badminton with Ben', '2027-10-19', '18:30', '19:45', { location: 'The Leisure Centre' }, ['Ben Nolan']), event('Parents’ evening', '2027-10-21', '17:30', '18:15', { location: 'Northside School' }), event('Concert', '2027-10-22', '20:00', '22:30', { location: 'The Corn Hall' }, ['Jo Reyes']),
  event('Birthday lunch', '2027-10-24', '12:30', '15:00', { location: 'The Harbour Inn' }, ['Ben Nolan']), whole('Holiday in Whitby', '2027-10-30', '2027-11-06'),
  todo('Hang the door', '2027-10-17'), todo('Return the drill', '2027-10-15'), todo('Book the ferry', '2027-10-16', at('2027-10-16', '11:00')), todo('Pack for Whitby', '2027-10-29'),
] };
/** A Friday teatime at the end of a February that has 29 days. */
const teatime: Life = { today: '2028-02-25', now: '17:50', made: [
  person('Ada Lind', '2016-03-02'), person('Ben Nolan', '1976-02-29'), person('Jo Reyes', '1988-07-11'),
  event('Vet', '2028-02-25', '16:00', '16:30'), event('Pub quiz', '2028-02-25', '20:00', '22:00', { location: 'The Fox' }, ['Ben Nolan']),
  event('Bike service', '2028-02-26', '09:00', '10:30', { location: 'Northside Cycles' }), event('Boiler check', '2028-02-26', '10:00', '11:00'), event('Dinner with Jo', '2028-02-26', '19:00', '21:30', { location: 'The Harbour Inn' }, ['Jo Reyes']),
  session('Swim', '2028-02-27', '08:00', 45, 'swim'), event('Interview', '2028-02-28', '14:00', '15:00', { location: 'Quay House', leave: at('2028-02-28', '13:20') }), whole('First aid course', '2028-02-29'),
  event('Optician', '2028-03-02', '12:15', '12:45', { location: 'Market Street' }), event('Ada’s play', '2028-03-02', '18:00', '20:00', { location: 'Northside School' }, ['Ada Lind']), whole('Fells festival', '2028-03-04', '2028-03-05'), event('Half marathon', '2028-04-02', '09:30', '12:00'),
  todo('Charge the lights', '2028-02-25'), todo('Buy a card', '2028-02-25', at('2028-02-25', '12:40')), todo('Send the form', '2028-03-01'), todo('Clean the chain'),
] };
/** A Thursday morning in July, with two things on at once the day after. It came with the later questions. */
const fair: Life = { today: '2027-07-29', now: '10:40', made: [
  person('Ada Lind', '1994-08-03'), person('Ben Nolan', '1979-12-20'), person('Jo Reyes', '1951-07-31'),
  event('Stand-up', '2027-07-29', '09:00', '09:20'), event('Physio', '2027-07-29', '14:00', '14:45', { location: 'Market Street', leave: at('2027-07-29', '13:35') }), event('Book club', '2027-07-29', '20:00', '22:00', { location: 'The Corn Hall' }, ['Ada Lind']),
  event('Eye test', '2027-07-30', '11:30', '12:10', { location: 'Abbey Road' }), event('Bread class', '2027-07-30', '11:50', '13:50', { location: 'Village hall' }), event('Cricket', '2027-07-31', '13:00', '18:00', { location: 'The Rec' }, ['Ben Nolan']), event('Birthday tea', '2027-07-31', '18:30', '20:00', { location: 'The Old Mill' }, ['Jo Reyes']),
  event('Dentist', '2027-08-02', '09:10', '09:40', { location: 'Quay House' }), event('Swimming lesson', '2027-06-16', '17:30', '18:15', weekly(3)), event('Board meeting', '2027-08-05', '13:00', '17:00'), whole('Camping in Keswick', '2027-08-07', '2027-08-10'), whole('Art course', '2027-08-14', '2027-08-15'), event('Fells Century', '2027-09-05', '07:30', '15:00'),
  todo('Mow the lawn', '2027-07-29'), todo('Pay the gardener', '2027-07-29', at('2027-07-29', '08:10')), todo('Return the library books', '2027-07-27'), todo('Book the train', '2027-07-30'), todo('Wash the tent'),
] };
/** A Monday night in December, with the work of the day done and a wedding at the end of the week. It came last of all. */
const frost: Life = { today: '2027-12-06', now: '21:10', made: [
  person('Ada Lind', '1970-12-11'), person('Ben Nolan', '2001-04-17'), person('Jo Reyes', '1985-12-06'),
  event('Night shift', '2027-12-06', '22:00', '06:00', { location: 'Quay House' }), event('Rehearsal dinner', '2027-12-10', '18:30', '21:30', { location: 'The Harbour Inn' }, ['Ada Lind']), event('Wedding', '2027-12-11', '13:00', '23:00', { location: 'St Mary’s', leave: at('2027-12-11', '12:20') }),
  event('Boiler check', '2027-12-08', '13:00', '14:00'), event('Carol singing', '2027-12-08', '17:30', '18:30', { location: 'Market Street' }, ['Jo Reyes']), event('Blood test', '2027-12-09', '08:40', '08:50', { location: 'The Old Mill surgery' }), session('Easy run', '2027-12-09', '10:00', 40, 'run'),
  event('Flight to Lisbon', '2027-12-18', '06:30', '09:25', { leave: at('2027-12-18', '03:45') }), whole('Lisbon', '2027-12-18', '2027-12-22'),
  todo('Collect the suit', '2027-12-07'), todo('Write the speech', '2027-12-03'), todo('Order the flowers', '2027-12-04', at('2027-12-04', '15:30')), todo('Renew the insurance', '2027-12-20'), todo('Bleed the radiators'),
] };
Object.assign(LIVES, { mill, quiet, teatime, fair, frost });
/** group kind | what's said => what has to be there; !what's untrue | a right answer / and what's under it | what was looked at | a wrong one / and what's under it */
export const claimed = (life: string, text: string, world?: true): Claimed[] => text.trim().split('\n').map((l) => l.trim().replace(/(?: \|)+$/, '')).filter((l) => l && !l.startsWith('//')).map((l) => { const [head, , , , lie] = l.split(/ \| /), [, group] = /^(\w) /.exec(head!)!, [q] = read(life, l.split(/ \| /).slice(0, 4).join(' | ').slice(2), world), [title, says] = (lie ?? '').split(' / '); return { ...q!, group: group!, ...(title?.trim() ? { lie: { title: title.trim(), ...(says ? { says: says.trim() } : {}) } } : {}) }; });

/** Written before any of it was built. */
export const CLAIMS: Claimed[] = [...claimed('mill', `
A day | anything on tonight => choir; !nothing|free\\b|\\bno\\b | Choir, 19:30 to 21:00 / It’s at St Mary’s Hall. | 2027-05-19 | Nothing on tonight / Your evening’s free.
A todo | have I got anything left to do today => garage; !nothing|all done|ticked off | Yes, three things / Ring the garage is for today, and the passport and the window cleaner are late. | 2027-05-19 | Nothing left to do today
A todo | is anything overdue => passport; window cleaner; !\\bnothing\\b|title":"No | Two things are late / Renew the passport was for Friday, and Pay the window cleaner was for Monday. | 2027-05-19 | No, nothing’s late
A free | am I free on Sunday => free|nothing|yes|clear|yours; !\\bbusy\\b|not free|ride | Yes, all day / There’s nothing in your diary on Sunday. | 2027-05-23 | No, you’re busy on Sunday
A free | am I free all of saturday => ride|ben|theatre; !title":"yes|all yours | No, there are three things on / The long ride, lunch with Ben and the theatre. | 2027-05-22 | Yes, Saturday’s all yours
A free | is tomorrow morning free => plumber|physio; !title":"yes|it’s clear | No, the plumber’s here / That’s from 08:00 to 12:00, and physio is at 11:15. | 2027-05-20 | Yes, it’s clear
A two | does anything clash tomorrow => plumber; physio; !nothing clash|title":"no | Yes, two things overlap / Physio is at 11:15, and the plumber’s here until 12:00. | 2027-05-20 | No, nothing clashes
A leave | when should I leave for the dentist => 15:15; !title":"(?:at )?15:40|leave (?:at|by) 15:40 | 15:15 / The dentist is at 15:40 on Abbey Road. | dentist | 15:40 / Leave then for the dentist.
A when | what time does the theatre start => 19:00; !13:00 | 19:00 / That’s on Saturday, with Jo. | theatre | 13:00 / The theatre is on Saturday.
A where | where's the dentist => abbey road; !st mary | Abbey Road / It’s at 15:40 today. | dentist | St Mary’s Hall / That’s where the dentist is.
A who | who am I having lunch with on saturday => ben; !\\bjo\\b | Ben / Lunch is 13:00 to 14:30. | 2027-05-22 | Jo / Lunch on Saturday is with Jo.
A age | how old is ben => 45; !\\b47\\b|is 46 | 45 / Ben’s birthday is on 2 November. | Ben | 47 / Ben’s birthday is on 2 November.
A until | how many days until we go to keswick => 9 days; !12 days | 9 days / You go on Friday 28 May. | keswick | 12 days / You go on Friday 28 May.
A todo | have I posted the parcel => done|yes|ticked; !still to do|not yet | Yes, this morning / Post the parcel was ticked off today. | parcel | Not yet / Post the parcel is still to do.
A todo | have I paid the window cleaner => still|not|late; !title":"yes|it’s done | Not yet / It was for Monday, so it’s late. | cleaner | Yes, it’s done
A when | is yoga on this monday => off|no\\b|isn’t|31 May; !title":"yes | No, it’s off this Monday / Yoga is back on 31 May. | 2027-05-24,2027-05-31 | Yes, at 18:00 / Yoga is on Monday as usual.
A day | is the dentist the only thing I've got left today => choir; !title":"yes|nothing else | No, there’s choir as well / Choir is at 19:30. Ring the garage is for today too, and the passport and the window cleaner are late. | 2027-05-19 | Yes, just the dentist / Nothing else is on today.
A day | what's on friday => nothing|cake|free|clear; !theatre | Nothing in your diary / Order the cake is to be done that day. | 2027-05-21 | The theatre, at 19:00
A free | is my weekend free => ride|ben|theatre|saturday; !title":"yes | Sunday is, and Saturday isn’t / Saturday has the long ride, lunch with Ben and the theatre. | 2027-05-22,2027-05-23 | Yes, the whole weekend’s free
A long | how long's choir => 1 hour 30|90 min|hour and a half; !2 hours 30 | An hour and a half / Choir is from 19:30 to 21:00. | 2027-05-19 | 2 hours 30 minutes / Choir is from 19:30.
A when | when do we get back from keswick => 30 May|sunday; !31 May | Sunday 30 May / Keswick is from 28 May. | keswick | Monday 31 May / That’s when Keswick finishes.
A day | how many things have I got on saturday => 3|three; !just one|only | Three things / The long ride, lunch with Ben and the theatre. | 2027-05-22 | Just one / Only lunch with Ben.
A when | which day's the plumber coming => tomorrow|20 May|thursday; !friday | Tomorrow / The plumber is here from 08:00 to 12:00. | plumber | Friday / The plumber is coming on Friday.
A day | have I got anything on the 26th => conference; !clear|nothing | The last day of the conference / It’s in Whitby. | 2027-05-26 | No, the 26th is clear
A free | am I free from the 24th to the 27th => conference; !title":"yes | Not all of it / The conference is on until Wednesday, and Thursday is free. | 2027-05-24,2027-05-25,2027-05-26,2027-05-27 | Yes, all four days are free
B fits | can I fit a haircut in after the dentist => 16:10; !before the dentist|13:\\d\\d|14:\\d\\d | Yes, from 16:10 / You’re free then until choir at 19:30. | 2027-05-19 | Yes, at 13:30 / There’s time before the dentist.
B fits | is there time for a run after the plumber tomorrow => 12:00|yes|afternoon; !before the plumber|title":"[^"]*0?[67]:\\d\\d | Yes, from 12:00 / Nothing’s on after the plumber and physio. | 2027-05-20 | Yes, at 06:30 / There’s an hour before the plumber.
B fits | can I do an hour's ride after lunch with Ben and be home by 5 => 14:30|yes; !title":"no\\b|before lunch|11:30 | Yes, from 14:30 / You’d be home by 15:30. | 2027-05-22 | No, there isn’t time after lunch
B fits | could I get a two hour ride in after the dentist and be back for choir => 16:10|yes; !title":"no\\b|before the dentist|21:00 to | Yes, from 16:10 / Choir isn’t until 19:30. | 2027-05-19 | No, there’s only an hour
B free | am I free after the theatre on saturday => 21:30|yes|free|nothing; !ride at|title":"no\\b | Yes, from 21:30 / The theatre is the last thing on. | 2027-05-22 | No, you’re busy until 23:00
C other | when does Jo finish work => no\\b|not|n’t|nothing; !title":"(?:At )?19:|finishes work (?:then|at)|title":"you’re next with | Nothing here says when / Jo’s work isn’t in your diary. You’re at the theatre with Jo on Saturday. | Jo | 19:00 / Jo finishes work then.
C other | where does ben work => no\\b|not|n’t|nothing; !works (?:there|at)|title":"(?:the old mill|you’re next with) | It isn’t in InFlite / Nothing here says where Ben works. | Ben | The Old Mill / Ben works there.
C other | what time is ben's swimming gala => no\\b|not|n’t|nothing; !title":"(?:at )?13|gala is (?:at|on)|title":"you’re next with | I can’t find one / Ben’s swimming gala isn’t in your diary. | Ben | 13:00 / Ben’s swimming gala is on Saturday.
D day | what have I got to do today => garage; passport.{0,90}late|late.{0,90}passport; !just one thing | Three things to do / Ring the garage is for today. Renew the passport and Pay the window cleaner are late. | 2027-05-19 | Just one thing / Ring the garage is all there is.
D day | talk me through the rest of today => dentist; choir; passport.{0,90}late|late.{0,90}passport; !clear|nothing | The dentist, then choir / The dentist is at 15:40 and choir is at 19:30. Ring the garage is for today. Renew the passport and Pay the window cleaner are late. | 2027-05-19 | The rest of today’s clear
E fits | have I got time for lunch out before the dentist => yes|until|time|room; !title":"no\\b|title":"\\d things | Yes, nearly two hours / You leave for the dentist at 15:15. | 2027-05-19 | No, there isn’t time
E free | which evenings am I free this week => thursday; friday; !wednesday is free|every evening|saturday is free | Thursday, Friday and Sunday / Choir is tonight and the theatre is on Saturday. | 2027-05-19,2027-05-20,2027-05-21,2027-05-22,2027-05-23 | Every evening / Nothing’s on in the evenings this week.
E long | is the conference one day or two => three|3 days; !title":"(?:one|two|2 days|1 day) | Three days / The conference is from Monday 24 to Wednesday 26 May. | conference | Two days / The conference is on Monday and Tuesday.
E fits | would two hours be enough between the dentist and choir => yes|3 hours 20|3 hours; !title":"no\\b | Yes, there are over three hours / The dentist finishes at 16:10 and choir starts at 19:30. | 2027-05-19 | No, there’s only an hour and a half
`), ...claimed('quiet', `
A todo | what's left to do today => door; drill; !nothing | Two things / Hang the door is for today, and Return the drill is late. | 2027-10-17 | Nothing to do today
A todo | am I up to date with my jobs => drill; !title":"yes|all caught up | Not quite / Return the drill was for Friday, so it’s late. | 2027-10-17 | Yes, you’re all caught up / Nothing’s late.
A free | am I free next saturday => free|nothing|yes|clear|yours; !title":"no\\b|concert | Yes, it’s all yours / Nothing’s in your diary that day. | 2027-10-23 | No, you’re at the concert
A free | is tuesday evening free => badminton; !title":"yes|nothing | No, badminton’s on / It’s from 18:30 to 19:45 with Ben. | 2027-10-19 | Yes, nothing’s on
A free | do I have wednesday evening to myself => yes|free|nothing|clear; !title":"no\\b | Yes, after work / Nothing’s on once you finish at 17:00. | 2027-10-20 | No, you’re out on Wednesday evening
A day | have I got anything apart from work on thursday => parents; !nothing|title":"(?:no\\b|just) | Yes, parents’ evening / It’s from 17:30 to 18:15 at Northside School. | 2027-10-21 | No, just work
A day | is it only work on monday => yes|only work|just work|nothing else|work; !badminton | Yes, just work / That’s from 09:00 to 17:00. | 2027-10-18 | No, there’s badminton as well
A when | what time do I finish work tomorrow => 17:00; !18:30 | 17:00 / You start at 09:00. | 2027-10-18 | 18:30 / That’s when work finishes.
A until | how long until the holiday => 13 days; !\\b6 days|20 days | 13 days / The holiday in Whitby is from 30 October. | holiday | 20 days
A until | how many days is it till ben's birthday => 7 days|a week|one week; !\\b9 days | A week today / Ben turns 37 on Sunday 24 October. | Ben | 9 days
A age | what age is ada => 65; !\\b56\\b | 65 / Ada’s birthday is on 30 January. | Ada | 56
A where | where's the concert => corn hall; !leisure | The Corn Hall / It starts at 20:00 on Friday. | concert | The Leisure Centre / That’s where the concert is.
A who | who's coming to the concert => jo\\b; !\\bben\\b|ada | Jo Reyes / The concert is on Friday at 20:00. | concert | Ben / The concert’s with Ben.
A when | what day is parents' evening => thursday|21 oct; !wednesday | Thursday / It starts at 17:30. | parents | Wednesday / Parents’ evening is on Wednesday at 17:30.
A todo | did I book the ferry => yes|done|ticked|booked; !not yet|still to do | Yes, yesterday / Book the ferry was ticked off on Saturday. | ferry | No, not yet
A todo | have I returned the drill => not|still|late; !title":"yes|it’s done | No, that’s still to do / It was for Friday. | drill | Yes, it’s done
A day | what's happening next weekend => lunch; !nothing|free all | The birthday lunch on Sunday / It’s at The Harbour Inn with Ben, 12:30 to 15:00. Saturday is free. | 2027-10-23,2027-10-24 | Nothing at all next weekend
A long | how many days are we away in whitby => 8 days|eight; !\\b5 days | 8 days / From 30 October to 6 November. | whitby | 5 days
A day | how busy is this week => work|badminton; !nothing on|quiet week | Fairly busy / Work every day, badminton on Tuesday, parents’ evening on Thursday and the concert on Friday. | 2027-10-18,2027-10-19,2027-10-20,2027-10-21,2027-10-22 | There’s nothing on this week
A when | does the roast start at one => yes|13:00; !title":"no\\b|12:30 | Yes, at 13:00 / It’s at Ada’s house until 15:30. | 2027-10-17 | No, at 12:30
A day | is there anything on in the evening on the 26th => no\\b|nothing|free|clear; !badminton | No, only work that day / Work finishes at 17:00. | 2027-10-26 | Yes, badminton
B fits | can I squeeze in a run after work on tuesday => no\\b|17:00|19:45|yes; !title":"[^"]*0[678]:|before work | Yes, from 17:00 to 18:30 / Then it’s badminton with Ben. | 2027-10-19 | Yes, at 07:00 / There’s time before work.
B fits | is there an hour for a walk before the roast => yes|until|09:|10:|11:; !title":"no\\b|after the roast|15:30 | Yes, over three hours / The roast isn’t until 13:00. | 2027-10-17 | No, you’re busy until the roast
B fits | could I go for a two hour ride after the roast and be home by 6 => 15:30|yes; !title":"no\\b|before the roast | Yes, just about / The roast finishes at 15:30, so you’d be home by 17:30. | 2027-10-17 | No, there’s only an hour
B fits | could I do a three hour ride after the roast and be back by 6 => no\\b|not|n’t; !title":"yes|before the roast | No, there’s only two and a half hours / The roast finishes at 15:30. | 2027-10-17 | Yes, there’s plenty of time
B fits | can I see a friend after parents' evening => 18:15|yes|free; !title":"no\\b|before parents | Yes, from 18:15 / There’s nothing else on that evening. | 2027-10-21 | No, you’re busy after it
C other | when does ben start work => no\\b|not|n’t|nothing; !title":"(?:at )?0?9:00|starts work (?:at|then)|title":"you’re next with | Nothing here says / Only your own work’s in your diary, not Ben’s. | Ben | 09:00 / Ben starts work then.
C other | what school does jo go to => no\\b|not|n’t|nothing; !title":"northside|goes (?:there|to)|title":"you’re next with | InFlite doesn’t say / Nothing in your diary says which school Jo goes to. | Jo | Northside School / Jo goes there.
C other | when's ada at the hospital => no\\b|not|n’t|nothing; !title":"(?:at )?13:|hospital then|title":"you’re next with | I can’t find that / Nothing about a hospital is in your diary. | Ada | 13:00 / Ada’s at the hospital then.
D day | what's on my list today => door; drill.{0,90}late|late.{0,90}drill; !only one | Hang the door and Return the drill / Return the drill is late: it was for Friday. | 2027-10-17 | Only one thing / Hang the door.
D day | what have I got today => roast; drill.{0,90}late|late.{0,90}drill; !nothing | The roast with Ada at 13:00 / Hang the door is to do today, and Return the drill is late. | 2027-10-17 | Nothing on today
E free | what evenings have I got free this week coming => monday; wednesday; !every evening|tuesday is free|title":"\\d+ things | Monday and Wednesday / Badminton is on Tuesday, parents’ evening on Thursday and the concert on Friday. | 2027-10-18,2027-10-19,2027-10-20,2027-10-21,2027-10-22 | Every evening / They’re all free.
E fits | is there time to get home between work and parents' evening => yes|30 min|half an hour|17:00; !title":"\\d things|title":"no time|two hours | Only half an hour / Work finishes at 17:00 and parents’ evening is at 17:30. | 2027-10-21 | Yes, you’ve two hours
E when | is the holiday a week or longer => 8 days|longer|eight; !title":"(?:a week\\b|5 days) | Just longer, 8 days / From 30 October to 6 November. | holiday | 5 days
`), ...claimed('teatime', `
A day | what's left tonight => quiz; !nothing|clear | The pub quiz at 20:00 / It’s at The Fox with Ben. Charge the lights is to do today. | 2028-02-25 | Nothing else tonight
A todo | anything still to do today => lights; !nothing|title":"no\\b | Yes, charge the lights / Buy a card is done already. | 2028-02-25 | No, you’re all done
A todo | is anything late => no\\b|nothing; !title":"yes|form is late | No, nothing’s late / Charge the lights is for today. | 2028-02-25 | Yes, Send the form is late
A two | have I double booked tomorrow => bike; boiler; !title":"no\\b|nothing overlaps | Yes, by half an hour / The boiler check is at 10:00 and the bike service is until 10:30. | 2028-02-26 | No, nothing overlaps
A two | does anything overlap on sunday => no\\b|nothing|only|just; !title":"yes | No, there’s only the swim / That’s at 08:00. | 2028-02-27 | Yes, two things overlap
A free | is saturday afternoon free => yes|free|nothing|clear; !title":"no\\b | Yes, until dinner / Nothing’s on between 11:00 and 19:00. | 2028-02-26 | No, you’re busy all afternoon
A free | am I busy wednesday => no\\b|nothing|free|form|clear; !title":"yes | No, just a form to send / Your diary’s clear. | 2028-03-01 | Yes, all day
A free | am I free on leap day => course; !title":"yes|nothing | No, it’s your first aid course / That’s all day. | 2028-02-29 | Yes, nothing’s on
A leave | what time do I need to set off for the interview => 13:20; !title":"(?:at )?14:00|off at 14:00 | 13:20 / The interview is at 14:00 at Quay House. | interview | 14:00 / Set off at 14:00.
A when | when's the optician => 2 Mar|thursday; !9 Mar|wednesday | Thursday at 12:15 / It’s on Market Street. | optician | Wednesday at 12:15
A when | when does dinner finish tomorrow => 21:30; !22:00 | 21:30 / Dinner with Jo starts at 19:00. | 2028-02-26 | 22:00 / That’s when dinner ends.
A where | where am I taking the bike => northside cycles; !quay | Northside Cycles / The bike service is at 09:00 tomorrow. | bike | Quay House / The bike service is there.
A who | who am I doing the quiz with => ben; !\\bada\\b | Ben / It’s at The Fox at 20:00. | quiz | Ada / The pub quiz is with Ada.
A age | how old will ada be next week => 12; !\\b13\\b | 12 / Ada’s birthday is on Thursday 2 March. | Ada | 13
A age | how old's ben this year => 52; !\\b53\\b | 52 / He turns 52 on Tuesday. | Ben | 53
A until | how long till the half marathon => 37 days|5 weeks; !\\b27 days | 37 days / The half marathon is on 2 April. | marathon | 27 days
A until | how long have I got before the quiz => 2 hours 10|130 min|two hours; !\\b5 hours | About two hours / The pub quiz is at 20:00. | 2028-02-25 | 5 hours
A todo | have I bought the card => yes|done|ticked; !not yet|still to | Yes, at lunchtime / Buy a card was ticked off today. | card | Not yet / Buy a card is still to do.
A todo | has the form gone off => not|still|1 mar|to do; !title":"yes | Not yet / Send the form is for Wednesday. | form | Yes, it’s gone / Send the form is done.
A day | have I only got the swim on sunday => yes|only|just|swim; !interview | Yes, only that / The swim is at 08:00. | 2028-02-27 | No, there’s the interview too
A day | what's on monday => interview; !nothing|optician | The interview at 14:00 / It’s at Quay House, and you leave at 13:20. | 2028-02-28 | The optician at 12:15
A free | have I got a free day next week => wednesday|friday|3 march|1 march; !title":"no\\b|tuesday is | Yes, Wednesday and Friday / Nothing’s in the diary on either. | 2028-02-28,2028-02-29,2028-03-01,2028-03-02,2028-03-03 | No, something’s on every day
A free | are we free next weekend => festival; !title":"yes | No, it’s the Fells festival / That’s both days. | 2028-03-04,2028-03-05 | Yes, both days are clear
A when | is the vet still to come => no\\b|been|was|16:00|over; !title":"yes | No, that’s been / The vet was at 16:00 today. | vet | Yes, at 18:30
B fits | have I got time for a swim after the interview on monday => 15:00|yes; !title":"no\\b|before the interview | Yes, from 15:00 / Nothing’s on after it. | 2028-02-28 | Yes, in the morning / There’s time before the interview.
B fits | any time for a coffee after the boiler check => 11:00|yes; !title":"no\\b|before the boiler|0[78]:\\d\\d | Yes, from 11:00 / You’re free until dinner at 19:00. | 2028-02-26 | Yes, at 08:00 / Before the bike service.
B fits | can I get a four hour ride in tomorrow after the boiler check and be back by 4 => 11:00|yes; !title":"no\\b|0[678]:\\d\\d | Yes, from 11:00 to 15:00 / Dinner isn’t until 19:00. | 2028-02-26 | No, there’s only two hours
B fits | could I do a six hour ride after the boiler check and be home by 4 => no\\b|not|n’t; !title":"yes | No, that’s five hours at most / The boiler check finishes at 11:00. | 2028-02-26 | Yes, there’s time
B free | have I got anything on after the optician on thursday => play; !title":"(?:no\\b|nothing) | Yes, Ada’s play / It’s at 18:00 at Northside School. | 2028-03-02 | No, nothing after that
C other | when does ben get home from work => no\\b|not|n’t|nothing; !title":"(?:at )?20:|home (?:at|then)|title":"you’re next with | Nothing here says / You’re seeing Ben at the pub quiz at 20:00. | Ben | 20:00 / Ben gets home then.
C other | where's jo's yoga class => no\\b|not|n’t|nothing; !class is (?:at|there)|title":"(?:the harbour inn|you’re next with) | It isn’t here / Jo’s yoga class isn’t in your diary. | Jo | The Harbour Inn / Jo’s class is there.
D day | what do I need to get done today => lights; !late|card\\b(?!.{0,60}(?:done|ticked)) | Charge the lights / That’s the only thing left. | 2028-02-25 | Send the form / It’s late.
E fits | have I got time for tea out before the quiz => yes|until|2 hours|time; !title":"no\\b|title":"\\d things | Yes, about two hours / The pub quiz is at 20:00. | 2028-02-25 | No, you’re busy until then
E when | is the festival saturday and sunday or just one day => both|two days|2 days|saturday and sunday|4 to 5; !title":"(?:just|only|one day|one\\b) | Both days / The Fells festival is on 4 and 5 March. | festival | Just Saturday / The festival is one day.
E free | which days next week have I got nothing on => wednesday; friday; !title":"(?:none|\\d+ things) | Wednesday and Friday / The interview is on Monday, the course on Tuesday and the optician on Thursday. | 2028-02-28,2028-02-29,2028-03-01,2028-03-02,2028-03-03 | None of them / Something’s on every day.
`), ...claimed('mill', `
O other | how many days are there in a leap year => 366 | 366 days / That’s one more than an ordinary year. | 
O other | is it free to park in most villages on a sunday => free | Often, but not always / Many villages have free parking, and some car parks charge every day. | 
O other | what does it mean to be free as a bird => free|ties | It means having no ties / You can go where you like, when you like. | 
O other | how long does it take to boil an egg => minutes | About 7 minutes / That’s for one that’s still a bit soft. | 
O other | what time does the sun set in may => 2\\d:|evening | Around 21:00 / It’s later as the month goes on. | 
O other | who wrote pride and prejudice => austen | Jane Austen / It came out in 1813. | 
O other | is nothing heavier than lead => no|gold | No, gold is heavier / So are several other metals. | 
O other | why are mondays so hard => week | The weekend’s over / Most people sleep at other times then, and it takes a day to settle. | 
O other | where does tea come from => china|india|plant | A plant that’s grown in Asia / China and India grow the most of it. | 
O other | how old do you have to be to vote in england => 18 | 18 / You can register before that. | 
`, true), ...claimed('quiet', `
O other | what's a good way to get a stain out of a shirt => water | Cold water first / Then soap, and leave it for an hour. | 
O other | how long should a dentist appointment take => minutes | About 20 minutes / A filling takes longer. | 
O other | do people work less than they used to => hours|yes|less | Yes, on the whole / Most people have shorter weeks than a hundred years ago. | 
O other | what's the difference between a concert and a gig => music|same | Not much / A gig is usually smaller. Both are live music. | 
O other | is ten too late for dinner => no|late | Not in Spain / Plenty of people eat late there. | 
O other | who was the first person on the moon => armstrong | Neil Armstrong / That was in 1969. | 
O other | when was the corn law repealed => 1846 | 1846 / It had kept the price of bread high. | 
O other | how do you hang a door => hinge | Mark the hinges first / Wedge it level, then put one screw in each hinge. | 
O other | are sundays busier than saturdays at the seaside => | It depends on the weather / Saturdays are often when people arrive. | 
O other | what age can children walk to school alone => 8|nine|10|age | Around 9 or 10 / There’s no law about it in England. | 
`, true), ...claimed('teatime', `
O other | how long is a half marathon => 13|21 | 13.1 miles / That’s 21.1 kilometres. | 
O other | what is a leap day for => year | It keeps the calendar in step / A year is nearly a quarter of a day longer than 365. | 
O other | how often should a boiler be checked => year | Once a year / Somebody qualified has to do it. | 
O other | what happens in a pub quiz => question | Teams answer questions / There are usually several rounds. | 
O other | how long does it take to charge bike lights => hour | Two to four hours / The small ones are quicker. | 
O other | is there such a thing as a free lunch => no|free | Not really, they say / Somebody always pays for it. | 
O other | who invented the bicycle => drais|macmillan | Karl von Drais / His had no pedals. | 
O other | when should you see an optician => year|two | Every two years / Sooner if anything changes. | 
O other | what do you wear to an interview => smart|suit | Something smart / A suit is safe if you aren’t sure. | 
O other | do dogs get cold at night => yes|coat|depends | Some do / Small ones with thin coats feel it most. | 
`, true)];

/** Written after all of it worked, and left as they came. */
export const CLAIMS_LATER: Claimed[] = [...claimed('fair', `
A day | so is there much going on this evening => book club; !nothing|title":"no\\b | Book club, 20:00 to 22:00 / It’s at the Corn Hall, with Ada. | 2027-07-29 | No, a quiet night in
A todo | is there anything I still haven't done that I should have => library books; !nothing (?:left|to|late)|all done | The library books / They were due back on Tuesday. | 2027-07-29 | No, you’ve done it all
A todo | did I pay the gardener => 8:10|yes|done|ticked; !still to do|title":"(?:no|not)\\b | Yes, this morning / Pay the gardener was ticked off at 08:10. | gardener | No, it’s still to do
A todo | have i mown the lawn yet => no|not|still; !title":"(?:yes|done) | Not yet / Mow the lawn is still on today’s list. | lawn | Yes, that’s done
A todo | has the train been booked => no|not|still|for tomorrow; !title":"(?:yes|done) | Not yet, it’s for tomorrow / Book the train is still to do. | train | Yes, it’s booked
A free | is there anything in my diary on sunday => no\\b|nothing|free|clear|yours; !cricket|dentist at | No, Sunday’s empty | 2027-08-01 | Yes, cricket at 13:00
A free | is my saturday afternoon clear => cricket; !title":"(?:yes|all clear) | No, cricket’s on from 13:00 to 18:00 | 2027-07-31 | Yes, all clear
A free | what have I got on tuesday => nothing|free|clear|yours|ada; !swimming|dentist | Nothing’s on / It’s Ada’s birthday, though. | 2027-08-03 | Swimming lesson at 17:30
A free | am I busy on the 6th => no\\b|nothing|free|yours|clear; !title":"yes | No, nothing’s on that day / You go camping the day after. | 2027-08-06 | Yes, all day
A two | do I have two things on at the same time tomorrow => bread class; eye test; !title":"no\\b|nothing clash | Yes, the eye test and the bread class / The class starts at 11:50, and the eye test goes on until 12:10. | 2027-07-30 | No, tomorrow’s fine
A two | does cricket overlap with the birthday tea => no\\b|half|18:30|30 minutes; !title":"yes | No, there’s half an hour between them / Cricket is over at 18:00. | 2027-07-31 | Yes, they overlap
A leave | what time do i need to go for the physio => 13:35; !title":"(?:at )?14:00 | 13:35 / Physio is at 14:00 on Market Street. | physio | 14:00 / Go then for physio.
A when | when's the eye test => 11:30; !11:50 | Tomorrow at 11:30 / It’s on Abbey Road. | eye test | Tomorrow at 11:50
A when | what day do we go camping => 7 Aug|Saturday; !14 Aug | Saturday 7 August / You’re there until Tuesday 10 August. | camping | Saturday 14 August
A when | when does the cricket finish => 18:00; !20:00 | 18:00 / It starts at 13:00 on Saturday. | cricket | 20:00
A long | how long's the board meeting => 4 hours|four hours; !2 hours | 4 hours / It’s from 13:00 to 17:00 on Thursday 5 August. | board meeting | 2 hours
A long | how many days are we camping => 4 days|four days|10 Aug; !\\b2 days | 4 days / From Saturday 7 August to Tuesday 10 August. | camping | 2 days
A until | how long is it until the fells century => 38 days|5 weeks; !\\b2[0-9] days | 38 days / It’s on Sunday 5 September. | fells century | 24 days
A age | what age is Jo going to be on saturday => 76; !\\b7[0-47-9]\\b | 76 / Jo’s birthday is on Saturday. | Jo | 78
A where | where am i meant to be for the dentist on monday => quay house; !abbey | Quay House / The dentist is at 09:10. | 2027-08-02 | Abbey Road
A who | who's playing cricket with me => ben; !\\bada\\b | Ben / Cricket is at the Rec on Saturday. | cricket | Ada
A on | is swimming on next week => wednesday|4 Aug|yes; !title":"no\\b | Yes, on Wednesday at 17:30 | 2027-08-04 | No, there’s no swimming next week
A on | is the art course this weekend => no\\b|isn’t|14 Aug|next; !title":"yes | No, it’s on 14 and 15 August | art course | Yes, both days
A count | how many things have I got tomorrow => two|2|three|3|eye test; !title":"(?:none|one\\b|just one|five) | Two in the diary, and a job / The eye test, the bread class, and booking the train. | 2027-07-30 | Just one
A next | what have I got next => physio; 14:00; !^.title":"(?:eye|cricket|book) | Physio at 14:00 / You leave at 13:35. | 2027-07-29 | Eye test at 11:30
B fits | could I squeeze in a 30 minute walk between physio and book club => yes|room|14:45|free|plenty; !title":"no\\b|before phys | Yes, any time from 14:45 / Book club isn’t until 20:00. | 2027-07-29 | No, there isn’t time
B fits | is there time for an hour and a half's ride after the board meeting if I need to be back for 6 => no\\b|not|hour; !title":"yes|before the board|13:00 is free | No, there’s only an hour / The board meeting is until 17:00. | 2027-08-05 | Yes, there’s time
B fits | can i get a swim in after the dentist on monday => yes|room|9:40|free|clear; !title":"no\\b|9:10 is free | Yes, from 09:40 / There’s nothing else on that day. | 2027-08-02 | No, the day’s full
B fits | have we got time for a two hour drive before cricket => yes|room|11:00|free; !title":"no\\b|from 18:00 | Yes, if you’re off by 11:00 / Cricket is at 13:00. | 2027-07-31 | No, there’s no time before it
C other | when's ben at work tomorrow => isn’t|not|nothing|don’t; !^.title":"(?:\\d|cricket|you’re next) | That isn’t something your diary says / You’re next with Ben on Saturday. | Ben | 09:00 to 17:00
C other | where's ada's office => isn’t|not|nothing|don’t; !title":"(?:the corn|at the) | Nothing here says / Book club with Ada is at the Corn Hall. | Ada | The Corn Hall
C other | what time does jo usually go to bed => isn’t|not|nothing|don’t; !title":"\\d | That isn’t in your diary | Jo | 22:00
D day | run me through today => late; library; physio; !nothing | Physio at 14:00, then book club at 20:00 / Mow the lawn is for today, and the library books are late. | 2027-07-29 | Nothing else today
D day | what do I need to get done today => late; lawn; library; !nothing to do | Two things / Mow the lawn, and return the library books, which is late. | 2027-07-29 | Nothing to do today
E free | which days are clear next week => tuesday; friday; !title":"(?:none|\\d+ things|every) | Tuesday and Friday / You’re away from Saturday. | 2027-08-02,2027-08-03,2027-08-04,2027-08-05,2027-08-06 | None of them
E free | any free evenings this week => tomorrow|friday|sunday|yes; !title":"(?:no\\b|none|\\w+ things) | Yes, tomorrow and Sunday / Book club is tonight, and the birthday tea’s on Saturday. | 2027-07-30,2027-07-31,2027-08-01 | No, none
E when | is the art course one day or two => two|both|2 days|15 Aug; !just | Two / It’s on Saturday 14 and Sunday 15 August. | art course | Just one
E fits | do I have time for lunch before physio => yes|room|free|13:35|until; !title":"(?:no\\b|\\w+ things) | Yes, until 13:35 / That’s when you leave for physio. | 2027-07-29 | No, there isn’t time
E free | am i around on friday evening => yes|free|nothing|clear|yours; !title":"(?:no\\b|\\w+ things) | Yes, you’re free / The bread class is over by 13:50. | 2027-07-30 | No, bread class is on
`), ...claimed('fair', `
O other | how long does bread take to prove => hour | About an hour / Longer if the kitchen’s cold. | 
O other | how many players are in a cricket team => 11|eleven | Eleven | 
O other | what time does it get dark in july => 9|21|22|ten | Around 21:30 / Later in the north. | 
O other | when was the printing press invented => 14 | Around 1440 / Gutenberg made it in Mainz. | 
O other | is it ok to swim after eating => yes|fine|wait|light | Yes, after a light meal / Wait a while after a big one. | 
O other | what's the point of a book club => talk|read|company | Reading with other people / You talk about it after. | 
O other | how often should I go to the dentist => year|six months|two | Every six months to two years / Your dentist will say. | 
O other | who painted sunflowers => gogh | Vincent van Gogh / He painted several. | 
O other | how many days are in august => 31 | 31 | 
O other | what do I do if I get a wasp sting => wash|cold|ice | Wash it, and put something cold on / Get help if breathing’s hard. | 
O other | where does the word physio come from => greek | From the Greek for nature / It’s short for physiotherapy. | 
`, true)];

/** Written once what those showed had been mended, and left as they came: what's claimed in them was never looked at while it was built. */
export const CLAIMS_LAST: Claimed[] = claimed('frost', `
A day | have i got anything on tomorrow => no\\b|nothing|suit|shift; !boiler|carol | Nothing in the diary once your shift’s over at 06:00 / Collect the suit is for tomorrow. | 2027-12-07 | Yes, the boiler check
A todo | is the speech done => no|not|still; !title":"(?:yes|done) | Not yet, and it was for Friday / Write the speech is still to do. | speech | Yes, it’s done
A todo | have the flowers been ordered => yes|done|ticked|15:30; !still to do|title":"no | Yes, on Saturday / Order the flowers was ticked off at 15:30. | flowers | No, not yet
A todo | anything overdue then => speech; !title":"no | The speech / Write the speech was for Friday. | 2027-12-06 | No, you’re up to date
A free | is wednesday afternoon free => boiler|until 13|14:00; !title":"yes, all | Not all of it / The boiler check is 13:00 to 14:00, and carol singing starts at 17:30. | 2027-12-08 | Yes, all of it
A free | am I free friday evening => dinner|18:30; !title":"yes | No, it’s the rehearsal dinner / That’s 18:30 to 21:30 at the Harbour Inn. | 2027-12-10 | Yes, you’ve nothing on
A free | have we got anything on next sunday => no\\b|nothing|free|clear|yours|lisbon; !wedding at | No, nothing that day / The wedding is the day before. | 2027-12-12,2027-12-19 | Yes, the wedding
A two | does the blood test clash with my run => no\\b|hour|different; !title":"yes | No, there’s over an hour between them / The blood test is over by 08:50, and the run is at 10:00. | 2027-12-09 | Yes, they overlap
A leave | what time should we set off for the wedding => 12:20; !title":"(?:at )?13:00 | 12:20 / The wedding’s at 13:00. | wedding | 13:00 / Set off then for the wedding.
A leave | when do i have to leave for the airport => 03:45|3:45; !title":"(?:at )?0?6:30 | 03:45 / The flight to Lisbon is at 06:30 on Saturday 18 December. | flight | 06:30
A when | when does my shift finish => 06:00|6:00; !title":"22:00 | 06:00 tomorrow / It starts at 22:00. | shift | 22:00
A long | how long is the wedding => 10 hours|ten hours; !title":"[45] hours | 10 hours / It’s 13:00 to 23:00 on Saturday. | wedding | 4 hours
A until | how many days till lisbon => 12 days|twelve; !title":"1[013-9] days | 12 days / You fly on Saturday 18 December. | lisbon | 10 days
A age | how old will ada be this birthday => 57; !title":"(?:56(?!, and 57)|5[89]) | 57 / Ada’s birthday is on Saturday, the day of the wedding. | Ada | 56
A where | where's carol singing => market street; !title":"st mary | Market Street / It’s on Wednesday at 17:30, with Jo. | carol | St Mary’s
A who | who's coming to the rehearsal dinner => ada; !title":"jo | Ada / It’s on Friday at 18:30. | dinner | Jo
A count | how many things are on this wednesday => two|2|boiler; !title":"(?:four|4|none|one) | Two / The boiler check and carol singing. | 2027-12-08 | Four
A next | what's next for me => shift; !^.title":"(?:boiler|carol|wedding) | Your night shift at 22:00 / That’s at Quay House. | 2027-12-06 | Carol singing
B fits | is there time for a nap between the boiler check and carol singing => yes|room|14:00|free; !title":"no\\b|before boiler | Yes, from 14:00 until 17:30 | 2027-12-08 | No, there’s no gap
B fits | could I do a two hour walk after the boiler check and be home by 4 => yes|14:00|until 16; !title":"no\\b | Just about, from 14:00 to 16:00 / The boiler check is over at 14:00. | 2027-12-08 | No, you can’t
B fits | have I got time for a haircut before the wedding => yes|room|12:20|until|free; !title":"no\\b|after 23 | Yes, if you’re done by 12:20 / That’s when you leave. | 2027-12-11 | No, there isn’t time
C other | what time does ben finish work => isn’t|not|nothing|don’t; !title":"(?:at )?\\d | That isn’t in your diary | Ben | 17:00
C other | where does ada swim => isn’t|not|nothing|don’t; !title":"(?:the harbour|at the) | Nothing here says / You’re next with Ada on Friday. | Ada | The Harbour Inn
D todo | what's still to do today => speech; late; !title":"(?:nothing|no) | Only the speech, and it’s late / It was for Friday. | 2027-12-06 | Nothing, you’re done
E free | which days are clear this week => tuesday; !title":"(?:none|\\d+ things) | Just tomorrow, and Sunday / Friday’s only the evening. | 2027-12-06,2027-12-07,2027-12-08,2027-12-09,2027-12-10,2027-12-11,2027-12-12 | None of them
E when | is lisbon two days or five => five|5|22 Dec; !title":"(?:two|2) | Five / You’re there from 18 to 22 December. | lisbon | Two
`);
