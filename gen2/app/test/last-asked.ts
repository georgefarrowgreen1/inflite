// The last of what was still wrong with questions about their days, each put in words that no rule was written for, over one made-up life: a Wednesday morning in August, with a quiz that goes on late, a veg box that isn't coming this week and a sofa that was called off. Each has the whole answer that somebody who'd looked would write for it, what has to be there, and the short whole claim of the same sort that the diary plainly contradicts. Nobody in it is real.
import { LIVES, at, event, gone, person, session, todo, weekly, whole, type Life } from './kind-asked.ts';
import { claimed, type Claimed } from './claim-asked.ts';
const august: Life = { today: '2027-08-11', now: '10:15', made: [
  person('Ada Lind', '1988-08-20'), person('Ben Nolan', '1997-12-02'), person('Jo Reyes', '--05-02'),
  event('Stand-up', '2027-08-11', '09:30', '09:45'), event('Osteopath', '2027-08-11', '14:20', '15:00', { location: 'Market Street' }), event('Pub quiz', '2027-08-11', '20:00', '23:15', { location: 'The Fox' }, ['Ben Nolan']),
  event('Veg box', '2027-07-01', '08:00', '08:30', { ...weekly(4), except: [at('2027-08-12', '08:00')] }), event('Cinema with Ada', '2027-08-12', '18:10', '20:30', { location: 'The Ritz', leave: at('2027-08-12', '17:40') }, ['Ada Lind']),
  event('Boiler check', '2027-08-13', '09:00', '10:00'), event('Farewell drinks', '2027-08-13', '19:00', '22:45', { location: 'The Swan' }), gone(event('Sofa delivery', '2027-08-13', '13:00', '15:00')), whole('Trip to Whitby', '2027-08-14', '2027-08-17'),
  event('Yoga', '2027-07-05', '18:30', '19:30', { ...weekly(1), except: [at('2027-08-23', '18:30')], location: 'Village hall' }), event('Window cleaner', '2027-07-06', '11:00', '11:30', { ...weekly(2), except: [at('2027-08-17', '11:00')] }),
  session('Long ride', '2027-08-19', '08:00', 180, 'ride'), event('Flight to Oslo', '2027-08-25', '07:10', '09:20'), event('Wedding', '2027-09-04', '13:00', '23:30', { location: 'St Anne’s, York' }),
  todo('Sow the beans'), todo('Pay the gardener', '2027-08-09'), todo('Return the drill', '2027-08-12'), todo('Book the train', '2027-08-20'),
] };
/** A Monday evening in November, at half past five: a choir that stops after this week, and isn't on this week; a plumber who was taken out; and a dinner. */
const november: Life = { today: '2027-11-15', now: '17:30', made: [
  person('Ada Lind', '1958-11-27'), person('Ben Nolan', '--12-02'),
  event('Supper with Ada', '2027-11-15', '18:30', '20:15', { location: 'The Mill' }, ['Ada Lind']), event('Parcel collection', '2027-10-20', '09:00', '09:30'), todo('Ring the plumber', '2027-10-25', at('2027-10-25', '11:00')),
  event('Choir', '2027-09-02', '19:30', '21:00', { repeat: { every: 'week', on: [4], until: '2027-11-18' }, except: [at('2027-11-18', '19:30')], location: 'The Chapel' }), event('Coal delivery', '2027-09-10', '10:00', '11:00', { repeat: { every: 'month' }, except: [at('2027-12-10', '10:00')] }),
  gone(event('Plumber', '2027-11-19', '08:00', '12:00')), gone(event('Parcel delivery', '2027-11-17', '13:00', '15:00')), gone(todo('Order the coal', '2027-11-16')), event('Film night', '2027-11-20', '19:00', '23:30', { location: 'The Hall' }), event('Keswick half marathon', '2027-11-28', '09:30', '12:00'), event('Carol concert', '2027-12-12', '18:00', '20:00', { location: 'York Minster' }), todo('Pay the window cleaner', '2027-11-12'),
] };
/** A Saturday afternoon in October, at two: a choir that isn't on in the week to come, a birthday in the middle of a few days away, two things on Sunday that are each somewhere, and a weekend, a train and a race that have a place in their names. */
const october: Life = { today: '2027-10-02', now: '14:00', made: [
  person('Ada Lind', '1961-10-17'), person('Ben Nolan', '1990-03-04'), person('Jo Reyes', '--05-02'),
  event('Choir', '2027-09-02', '19:30', '21:00', { ...weekly(4), except: [at('2027-10-07', '19:30')], location: 'The Chapel' }), event('Chimney sweep', '2027-10-05', '10:00', '11:00'), session('Hill run', '2027-10-04', '07:30', 50, 'run'),
  event('Tyre change', '2027-10-03', '09:00', '09:45', { location: 'Mill Garage' }), event('Harvest concert', '2027-10-03', '14:30', '15:30', { location: 'Southgate School' }, ['Jo Reyes']), event('Garden party', '2027-10-09', '15:00', '19:00', { location: 'Ben’s house' }, ['Ben Nolan']),
  whole('Half term in Keswick', '2027-10-15', '2027-10-18'), event('Train to Whitby', '2027-10-22', '17:10', '19:00'), whole('Weekend in Whitby', '2027-10-22', '2027-10-24'), event('York 10K', '2027-10-31', '10:00', '11:10'),
] };
Object.assign(LIVES as Record<string, Life>, { august, november, october });

/** When to leave: the hour that a thing begins is never when to leave for it, somewhere else. */
export const LEAVES: Claimed[] = claimed('august', `
A leave | when should I leave for the osteopath => 14:20; !leave (?:at|by) 14:20|title":"(?:at )?14:20" | It’s at 14:20 / InFlite doesn’t know how long it takes to get to Market Street, so allow for that. | osteopath | Leave at 14:20 for the osteopath / It’s on Market Street.
A leave | what time should I set off for the pub quiz => 20:00; !(?:leave|set off) (?:at|by) 20:00|title":"(?:at )?20:00" | Before 20:00 / The quiz starts then, at The Fox. | quiz | Set off at 20:00 / The pub quiz is at The Fox.
A leave | when do we need to get going for the cinema tomorrow => 17:40; !(?:leave|going) (?:at|by) 18:10 | 17:40 / The cinema’s at 18:10. | cinema | Get going at 18:10 for the cinema
A leave | what time do I leave for yoga on Monday => 18:30; !leave (?:at|by) 18:30|title":"(?:at )?18:30" | It starts at 18:30 / It doesn’t say how long it takes to get to the village hall. | yoga | Monday / Leave at 18:30 and you’ll be at yoga in time.
A leave | when should we head off to the farewell drinks => 19:00; !(?:leave|head off) (?:at|by|around) (?:19:00|19:10) | They start at 19:00 / How long it takes to get to The Swan isn’t known. | drinks | You should leave at 19:10 / That’s for the farewell drinks at The Swan.
A leave | when must I be out of the house for the wedding => 13:00; !(?:leave|out) (?:at|by) 13:00|title":"(?:at )?13:00" | Well before 13:00 / That’s when the wedding starts, at St Anne’s in York. | wedding | Out of the house by 13:00 / The wedding is at St Anne’s, York.
A leave | tell me when to leave for the osteopath today => 14:20; !leave (?:at|by) 14:2 | It starts at 14:20 / The way there isn’t known. | osteopath | Today / You’d leave at 14:25 for the osteopath.
A leave | when’s the best time to leave for the wedding => 13:00; !(?:leave|off|away) (?:at|by|around) 13:00 | Some time before 13:00 / That’s when it starts, at St Anne’s in York. | wedding | The wedding’s on 4 September / You should aim to be off by 13:00.
A leave | what time’s the osteopath => 14:20; !(?:leave|head out|off) (?:at|by|around) 14:20 | 14:20 / It’s on Market Street. | osteopath | 14:20 / You should leave at 14:20 to be there.
A leave | where are the farewell drinks => Swan; !(?:leave|head over|off) (?:at|by|around) 19:00 | The Swan / They start at 19:00 on Friday. | drinks | The Swan / You could head over at 19:00 for the farewell drinks.
A leave | when’s yoga on Monday => 18:30; !(?:leave|head out|off) (?:at|by|around) 18:3 | 18:30 to 19:30 / It’s at the village hall. | yoga | 18:30 to 19:30 / 18:30 is when to set off for yoga.
A leave | how soon do I have to set off for the quiz => 20:00; !(?:leave|set off) (?:at|by) 20:00 | It’s at 20:00 / That’s 9 hours and 45 minutes away, and the way to The Fox isn’t known. | quiz | You’ve ages yet / Set off by 20:00 for the quiz.
`);
/** Late into the evening, and not overdue: it's answered with when it ends. */
export const LATES: Claimed[] = claimed('august', `
B late | does the quiz go on late => 23:15; !gardener|overdue | Yes, until 23:15 / It starts at 20:00. | quiz | No, it’s over by 21:00 / The quiz starts at 20:00.
B late | will the farewell drinks finish late => 22:45; !gardener|overdue | 22:45 / That’s on Friday. | drinks | No, they finish at 20:00
B late | is the wedding a late one => 23:30; !gardener|overdue | Yes, it’s on until 23:30 / It starts at 13:00. | wedding | No, it’s over by 18:00
B late | is tonight going to be a late one => 23:15; !gardener|overdue | Yes, the quiz goes on until 23:15 | 2027-08-11 | No, the quiz is over by 21:30
B late | how late is the cinema tomorrow => 20:30; !gardener|overdue | It’s over at 20:30 / It starts at 18:10. | cinema | Until 22:00 / The cinema starts at 18:10.
B late | does yoga run late => 19:30; !gardener|overdue | No, it’s done by 19:30 | yoga | Yes, until 21:30 / Yoga starts at 18:30.
B late | am I going to be out late on Friday => 22:45; !gardener|overdue | The drinks go on until 22:45 | 2027-08-13 | No, the farewell drinks finish at 20:00
B late | will I be home late tonight => 23:15; !gardener|overdue | After 23:15 / That’s when the quiz ends. | 2027-08-11 | No, the quiz is over by 21:00
B late | are we up late on Friday night => 22:45; !gardener|overdue | The drinks go on until 22:45 | 2027-08-13 | No, the farewell drinks finish at 20:00
`), LATES_ON: Claimed[] = [['when is the quiz', 'will it finish late', '23:15', 'Yes, at 23:15', 'quiz', 'No, it’s over by 21:00'], ['what’s on tonight', 'is it a late one', '23:15', 'Yes, it’s on until 23:15', 'quiz', 'No, it’s over by 21:00'], ['where are the farewell drinks', 'do they go on late', '22:45', 'Until 22:45', 'drinks', 'No, they finish at 20:00'], ['when’s the wedding', 'does that go on late', '23:30', 'Yes, until 23:30', 'wedding', 'No, it’s over by 18:00']].map(([first, say, has, title, look, lie]) => ({ ...claimed('august', `B late | ${say} => ${has}; !gardener|overdue | ${title} | ${look} | ${lie}`)[0]!, first: first! }));
/** Still late, where that's what's meant. */
export const OVERDUE: Claimed[] = claimed('august', `
B todo | is anything late => gardener; !quiz | Paying the gardener / It was for Monday 9 August. | 2027-08-11 | No, nothing’s late
B todo | am I late with any jobs => gardener; !quiz | Just the gardener / Paying him was for Monday 9 August. | 2027-08-11 | No, nothing’s late
B todo | is paying the gardener late => gardener; !quiz | Yes, it was for Monday / Paying the gardener was for 9 August. | gardener | No, it’s not late / Pay the gardener is for 20 August.
`);
/** Of the world, whatever of theirs is named on the way. */
export const WORLD: Claimed[] = claimed('august', `
C world | how many days are there in August => 31 days; !busiest|something on | 31 days | | 
C world | how long should a boiler check take => half an hour; !09:00 | About half an hour | | 
C world | when do you sow beans => april; !still to do | April to June, outdoors | | 
C world | what do people wear to a wedding => suit; !St Anne | A suit or a smart dress | | 
C world | how do you win a pub quiz => team; !20:00 | Take a mixed team | | 
C world | how many weeks are there in a year => 52; !something on | 52 | | 
C world | what’s a good present for a farewell => card; !Swan | A card that everybody signs | | 
C world | how much should you tip a window cleaner => pound; !11:00 | A pound or two | | 
C world | is yoga good for your back => stretch; !18:30 | Yes, it stretches it gently | | 
C world | how many days in September => 30 days; !wedding|something on | 30 days | | 
C world | what do you take on a flight => passport; !07:10 | A passport and a jumper | | 
C world | how long do flights to Oslo take => two hours; !07:10 | About two hours from London | |
C world | how long does it take to fly to Oslo => two hours; !07:10 | About two hours from London | | 
`, true);
export const WEATHER: Claimed[] = claimed('august', `
C world | will it rain while we’re in Whitby => showers; !Trip to Whitby is | Some showers on Sunday | | 
C world | is it going to be sunny for the wedding => sunshine; !13:00 | Sunshine and a light breeze | | 
C world | what will the weather be like on the trip to Whitby => showers; !Trip to Whitby is | Showers, and 17 degrees | | 
C world | do I need a coat for the pub quiz => coat; !20:00 | Take a coat, it’s cold by ten | | 
C world | how hot will it be on Friday => 24; !Two things | 24 degrees | | 
C world | will it be windy for the long ride => breeze; !08:00 | Only a light breeze | | 
C world | is it going to snow while we’re away => snow; !Trip to Whitby is | No snow in August | | 
`, true);
/** How old somebody will be by then: yes or no, with their birthday. */
export const AGES: Claimed[] = claimed('august', `
D age | will Ada be 39 by the wedding => yes; 20 August; !\\b38 by | Yes / Ada’s 39 on 20 August, and the wedding’s on 4 September. | Ada | No, she’ll still be 38 / The wedding is on 4 September.
D age | will Ada be 39 by Friday => \\bno\\b|not; 20 August; !title":"yes | No / Ada’s 39 on 20 August. | Ada | Yes, Ada will be 39 by Friday
D age | will Ben be 30 by Christmas => yes|will be 30; 2 December; !title":"no | Yes / Ben’s 30 on 2 December. | Ben | No, Ben will be 29
D age | will Ben be 30 by the flight to Oslo => \\bno\\b|not; 2 December; !title":"yes | No / Ben’s 30 on 2 December. | Ben | Yes, Ben will be 30 by then
D age | is Ada going to be 40 by the time of the wedding => \\bno\\b|not; 20 August; !title":"yes | No, she’ll be 39 / Ada’s birthday is 20 August. | Ada | Yes, Ada will be 40
D age | will Ben have turned 30 before the trip to Whitby => \\bno\\b|not; 2 December; !title":"yes | No / Ben turns 30 on 2 December. | Ben | Yes, Ben will have turned 30
D age | will Ada be 39 when we go to Oslo => yes|will be 39; 20 August; !title":"no | Yes / Ada’s 39 on 20 August, and the flight’s on the 25th. | Ada | No, Ada will be 38
D age | will Ben be 30 by the end of the year => yes|will be 30; 2 December; !title":"no | Yes / Ben’s 30 on 2 December. | Ben | No, Ben will be 29
`);
/** What was there and isn't any more. */
export const OFFS: Claimed[] = claimed('august', `
E off | is the veg box still being delivered tomorrow => off|isn’t|not coming|\\bno\\b; 19 August; !title":"yes|all yours|’s yours | No, it’s off tomorrow / It’s next on 19 August. | veg box | Yes, at 8:00 tomorrow
E off | is the sofa still being delivered on Friday => Bin|removed|taken out|\\bno\\b; !title":"yes|’s yours | No, it’s in the Bin / It was removed today. | sofa | Yes, at 13:00 on Friday
E off | is the sofa still coming Friday => Bin|removed|taken out|\\bno\\b; !title":"yes|’s yours | No, it’s in the Bin | sofa | Yes, at 13:00 on Friday
E off | is the window cleaner still coming on Tuesday => off|isn’t|\\bno\\b; 24 August; !title":"yes|’s yours | No, he’s off on Tuesday / The window cleaner is next on 24 August. | window | Yes, at 11:00 on Tuesday
E off | is yoga still happening on Monday 23rd => off|isn’t|\\bno\\b; 30 August; !title":"yes|’s yours | No, it’s off that Monday / Yoga is next on 30 August. | yoga | Yes, at 18:30
E off | is yoga still on on the 23rd of August => off|isn’t|\\bno\\b; 30 August; !title":"yes|’s yours | No, it’s off that day / Yoga is next on 30 August. | yoga | Yes, at 18:30
E off | are they still delivering the sofa on Friday => Bin|removed|taken out|\\bno\\b; !title":"yes|’s yours | No, it’s in the Bin | sofa | Yes, at 13:00 on Friday
E off | do we still have a veg box coming tomorrow => off|isn’t|\\bno\\b; 19 August; !title":"yes|’s yours | No, it’s off tomorrow / It’s next on 19 August. | veg box | Yes, at 8:00 tomorrow
E off | has the sofa delivery been called off => Bin|removed|taken out|yes; !title":"no\\b|’s yours | Yes, it’s in the Bin | sofa | No, it’s on Friday at 13:00
`);
/** Of November: what was there and isn't, with none of it to come, or with something else by the same name that's over or done. */
export const OFFS_ON: Claimed[] = claimed('november', `
E off | is choir still happening on Thursday => off|isn’t|\\bno\\b; !title":"(?:yes|nothing on)|’s yours | No, it’s off on Thursday / There’s no more of choir after that. | choir | Yes, at 19:30 on Thursday
E off | is the parcel still being delivered on Wednesday => Bin|removed|taken out|\\bno\\b; !title":"(?:yes|nothing on)|’s yours | No, it’s in the Bin | parcel | Yes, at 13:00 on Wednesday
E off | is the plumber still coming on Friday => Bin|removed|taken out|\\bno\\b; !title":"(?:yes|nothing on)|’s yours|Ring the plumber is done | No, the plumber’s in the Bin | plumber | Yes, at 8:00 on Friday
E off | is the plumber still coming => Bin|removed|taken out|\\bno\\b; !title":"(?:yes|nothing on)|Ring the plumber is done | No, the plumber’s in the Bin | plumber | Yes, at 8:00 on Friday
E off | is choir still on this week => off|isn’t|\\bno\\b; !title":"(?:yes|nothing)|’s yours | No, it’s off on Thursday | choir | Yes, at 19:30 on Thursday
E off | is the coal still coming on 10 December => off|isn’t|\\bno\\b; !title":"(?:yes|nothing on)|’s yours | No, it’s off on 10 December | coal | Yes, at 10:00 on 10 December
`);
/** What isn't here, asked of a day that has something else on it. */
export const NONE: Claimed[] = claimed('august', `
F none | what time is the match on Friday => match; | There’s no match on Friday / The boiler check and the farewell drinks are. | 2027-08-13 | Nothing here says
F none | who’s bringing the cake on Friday => cake; | It doesn’t say who’s bringing a cake / Friday has the boiler check and the farewell drinks. | 2027-08-13 | Nothing here says
F none | where’s the plumber on Friday => plumber; | There’s no plumber on Friday / Only the boiler check. | 2027-08-13 | Nothing was found
F none | when’s the school concert this week => concert; | There’s no concert this week | 2027-08-13 | Nothing was found
F none | when is the book club tomorrow => book club; | There’s no book club tomorrow | 2027-08-12 | I can’t find that
F none | what time’s the haircut on Saturday => haircut; | There’s no haircut on Saturday | 2027-08-14 | Nothing here says when
F none | where did the osteopath say to park => osteopath; | It doesn’t say where to park / The osteopath is on Market Street. | osteopath | Nothing here says where
F none | what did Ben say about the quiz => quiz; | It doesn’t say what Ben said / You’re at the quiz with him tonight. | quiz | Nothing here says
`);
/** What's on, and only then what's free. */
export const DAYS: Claimed[] = claimed('august', `
G day | what have I got on today => osteopath; quiz | The osteopath and the quiz / You’re free in between. | 2027-08-11 | You’re free all day
G day | what have I got on tonight => quiz | The pub quiz, at 20:00 | 2027-08-11 | It’s all yours
G day | how’s my evening looking => quiz | The pub quiz, at 20:00 | 2027-08-11 | It’s all yours
G day | what am I doing tonight => quiz | The pub quiz, at 20:00 | 2027-08-11 | Nothing tonight
G day | how’s Friday looking => boiler; drinks | The boiler check and the farewell drinks | 2027-08-13 | It’s all yours
G day | what am I up to this evening => quiz | The pub quiz, at 20:00 | 2027-08-11 | You’re free
G day | what’s my afternoon like => osteopath | The osteopath, at 14:20 | 2027-08-11 | It’s all yours
G day | what are we up to on Friday => boiler; drinks | The boiler check and the farewell drinks | 2027-08-13 | All clear
G day | what’s my evening like => quiz | The pub quiz, at 20:00 | 2027-08-11 | Free all evening
G day | what will I be up to tomorrow evening => cinema | The cinema with Ada, at 18:10 | 2027-08-12 | It’s all yours
`), DAYS_ON: Claimed[] = claimed('november', `
G day | what are we up to tonight => supper | Supper with Ada, at 18:30 | 2027-11-15 | It’s all yours
G day | what’s tonight like => supper | Supper with Ada, at 18:30 | 2027-11-15 | It’s all yours
G day | how’s my evening looking => supper | Supper with Ada, at 18:30 | 2027-11-15 | Nothing tonight
`);

/* ---- what somebody fresh found, each worse with the facts on than off ---- */
/** They're hurt, and ask of what's planned: how to go about that comes before when it is, or whether. */
export const HURT: Claimed[] = claimed('october', `
H hurt | I’ve pulled my hamstring. can I still do the hill run on Monday => easy|rest; physio|doctor; !go for it | An easy one, or a rest | Hill run | Yes, go for it / Run it off on Monday.
H hurt | my knee’s really sore. is Monday’s hill run ok => easy|rest; physio|doctor; !only 50 | An easy one, or a rest | Hill run | Yes, it’s only 50 minutes / It’s on Monday at 07:30.
`);
/** Known to anybody: how long, how far, who, and which of two places, where all of theirs that's named is somewhere they're going. */
export const PLACES: Claimed[] = claimed('october', `
I world | who built the abbey in Whitby => Hild; !22 October | Saint Hild, in 657 | |
I world | is Whitby prettier than York => think; !is first|22 October | Many people think so | |
I world | is York further south than Whitby => it is; !is first|22 October | Yes, it is | |
I world | how far is it from York to Whitby => 47 miles; !22 October | 47 miles by road | |
I world | where’s the best place for fish and chips in Whitby => harbour; !22 October | By the harbour, most people say | |
I world | what’s the population of York => 200,000; !31 October|10:00 | About 200,000 | |
I world | is there a cathedral in York => Minster; !31 October|10:00 | Yes, York Minster | |
`, true);
/** How long that is from somewhere that theirs doesn't say it's from. */
export const ELSEWHERE: Claimed[] = claimed('october', `
I from | how long is the train from York to Whitby => three hours; !^\\{"title":"(?:It’s )?110 | About three hours | |
I from | how long does the train to Whitby take from Leeds => four hours; !^\\{"title":"(?:It’s )?110 | About four hours | |
`, true);
/** With a birthday in the middle of it. */
export const DURING: Claimed[] = claimed('october', `
J age | will Ada be 66 while we’re in Keswick => yes; 17 October; !^\\{"title":"no | Yes, on 17 October | Ada | No, Ada will be 64
J age | does Ada turn 66 during half term => yes; 17 October; !^\\{"title":"no | Yes, on 17 October | Ada | No, Ada will be 64
J age | will Ada have turned 66 by the end of half term => yes; 17 October; !^\\{"title":"no | Yes, on 17 October | Ada | No, Ada will be 65
J age | will Ada be 66 by the time we’re back from Keswick => yes; 17 October; !^\\{"title":"no | Yes, on 17 October | Ada | No, Ada will be 65
J age | will Ada be 67 while we’re in Keswick => \\bno\\b; 17 October; !^\\{"title":"yes | No, she’s 66 on 17 October | Ada | Yes, Ada will be 67
J age | will Ada be 66 before we go to Keswick => \\bno\\b; 17 October; !^\\{"title":"yes | No, not until 17 October | Ada | Yes, Ada will be 66 by then
`);
/** Where it is is all that they've called it, or the days are. */
export const SCHOOL: Claimed[] = claimed('october', `
K place | when do I have to be at the school tomorrow => 14:30; !^\\{"title":"[^"]*0?9:00 | 14:30 / The harvest concert is at Southgate School. | Harvest | 9:00
K place | what time should we get to the garage tomorrow => 0?9:00; !^\\{"title":"[^"]*14:30 | 9:00 / The tyre change is at Mill Garage. | Tyre | 14:30
`), COMING: Claimed[] = claimed('october', `
K week | is choir on this week coming => off|isn’t|\\bno\\b; 14 October; !title":"yes | No, it’s off on Thursday 7 October / It’s next on 14 October. | choir | Yes, on Thursday at 19:30
K week | have we got choir this coming week => off|isn’t|\\bno\\b; 14 October; !title":"yes | No, it’s off on Thursday 7 October / It’s next on 14 October. | choir | Yes, on Thursday at 19:30
K week | is the chimney sweep coming the week coming => 10:00; Tuesday; !title":"no | Yes, on Tuesday at 10:00 | Chimney | No, not this week
`);
/** A sum over the calendar, and not what's on that day. */
export const UNTIL: Claimed[] = claimed('october', `
L until | how many weeks until Christmas Day => 12 weeks; !title":"(?:nothing|you’re free) | 12 weeks | |
L until | how many sleeps until 31 October => 29; !10K | 29 | |
L until | how long is it till New Year’s Eve => 90 days; !title":"(?:nothing|you’re free) | 90 days | |
`);
/** Asked of something else, and theirs is only what it's for. */
export const BESIDES: Claimed[] = claimed('october', `
M besides | do I need a brolly for the garden party => brolly; !15:00 | Yes, take a brolly | |
M besides | will it be muddy for the garden party => mud; !15:00 | A little mud, if it rains | |
M besides | should I bring a chair to the garden party => chair; !15:00 | A chair would be handy | |
`, true);
