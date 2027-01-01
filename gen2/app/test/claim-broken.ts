// What somebody who set out to break the holding of claims found (next/claims.ts, next/truth.ts): seven made-up lives, and for each question what's right in somebody's own words (T), and what the diary contradicts (F). Nobody in any of them is real.
// `node app/test/claim-broken.ts hold` says what the checks make of each by itself, and `shown [part of what's asked]` runs every right answer right through Ask and says each that's lost with the facts on, and whether it is with them off.
import { LIVES, at, event, gone, person, session, todo, weekly, whole, type Q } from './kind-asked.ts';
LIVES.spring = { today: '2027-03-27', now: '18:30', made: [
  person('Ada Lind','1991-03-30'), person('Ben Nolan','1983-12-02'), person('Jo Reyes','2014-02-28'),
  event('Bike service','2027-03-27','10:00','10:30',{location:'Northside Cycles'}), event('Drinks with Ben','2027-03-27','17:45','19:30',{location:'The Fox'},['Ben Nolan']), event('Night shift','2027-03-27','22:00','06:00',{location:'Quay House'}),
  event('Lunch with Ada','2027-03-28','13:00','14:30',{location:'The Old Mill'},['Ada Lind']),
  event('Choir','2027-01-04','19:30','21:00',{...weekly(1),except:[at('2027-03-29','19:30')],location:'St Mary’s Hall'}), event('Choir','2027-03-30','19:00','20:30',{location:'St Mary’s Hall'}),
  session('Easy run','2027-03-30','07:00',40,'run'), event('Meeting','2027-03-31','14:00','15:00'),
  event('Dentist','2027-04-01','09:10','09:40',{location:'Abbey Road',leave:at('2027-04-01','08:45')}), event('Call with Boston','2027-04-01','15:00','16:00',{zone:'America/New_York'}),
  session('Long ride','2027-04-03','08:00',180,'ride'), whole('Conference','2027-04-05','2027-04-07',{location:'Whitby'}), event('Fells Century','2027-06-13','07:00','15:00'),
  gone(event('Haircut','2027-03-30','12:00','12:30')),
  todo('Water the plants','2027-03-27'), todo('Post the letters','2027-03-27',at('2027-03-27','09:15')), todo('Renew the licence','2027-03-25'), todo('Order the tyres','2027-03-31'), todo('Sort the shed'),
] };
LIVES.leap = { today: '2028-02-28', now: '08:10', made: [
  person('Ada Lind','1992-02-29'), person('Ben Nolan','1970-03-01'), person('Jo Reyes','2009-08-19'),
  event('Work','2027-09-06','09:00','17:00',{repeat:{every:'week',on:[1,2,3,4,5]},except:[at('2028-02-29','09:00')]}), event('Dentist','2028-02-28','17:30','18:00',{location:'Abbey Road',leave:at('2028-02-28','17:10')}), event('Pub quiz','2028-02-28','20:00','22:30',{location:'The Fox'},['Ben Nolan']),
  whole('Day trip to Whitby','2028-02-29'), event('Parents’ evening','2028-03-01','18:00','18:20',{location:'Northside School'}), session('Tempo run','2028-03-01','06:45',50,'run'), event('Boiler check','2028-03-02','12:00','13:00'),
  event('Train to Keswick','2028-03-03','17:45','20:30',{leave:at('2028-03-03','17:05')}), whole('Weekend in Keswick','2028-03-03','2028-03-05'),
  todo('Buy a present','2028-02-28'), todo('Pay the deposit','2028-02-26'), todo('Ring the school','2028-02-28',at('2028-02-28','07:50')), todo('Book the vet','2028-02-29'), todo('Hoover the car'),
] };
LIVES.eve = { today: '2027-12-31', now: '11:00', made: [
  person('Ada Lind','1965-12-31'), person('Ben Nolan','1988-01-01'), person('Jo Reyes','2020-01-15'),
  event('Gym class','2027-12-31','09:00','10:00'), event('Train to Whitby','2027-12-31','14:12','16:40',{leave:at('2027-12-31','13:35')}), event('New Year party','2027-12-31','20:00','01:30',{location:'The Harbour Inn'},['Ben Nolan','Jo Reyes']),
  whole('Whitby','2027-12-31','2028-01-02'), event('Brunch with Ada','2028-01-01','11:00','12:30',{location:'The Corner Café'},['Ada Lind']),
  event('Work','2027-09-06','08:30','16:30',{repeat:{every:'week',on:[1,2,3,4,5]},except:[at('2027-12-31','08:30'),at('2028-01-03','08:30')]}), event('Piano lesson','2027-10-06','18:00','18:45',weekly(3)), event('Optician','2028-01-06','17:15','17:45',{location:'Market Street'}), event('Half marathon','2028-03-05','09:30','12:00'),
  todo('Pack the bags','2027-12-31',at('2027-12-31','10:20')), todo('Book a taxi','2027-12-31'), todo('Write the cards','2027-12-30'), todo('Pay the rent','2028-01-01'),
] };
LIVES.autumn = { today: '2027-10-30', now: '07:00', made: [
  person('Ada Lind','1999-10-31'), person('Ben Nolan','1960-11-05'), person('Jo Reyes','1987-04-04'),
  event('Club ride','2027-10-30','08:30','12:30',{location:'Northside Cycles'}), event('Halloween party','2027-10-30','18:00','21:00',{location:'Village hall'},['Jo Reyes']), event('Night train','2027-10-30','23:40','07:10',{leave:at('2027-10-30','23:00')}),
  event('Museum','2027-10-31','10:00','12:00',{location:'Quay House'},['Ada Lind']), event('Vet','2027-11-01','09:20','09:50'), event('Yoga','2027-09-06','18:00','19:00',weekly(1)), event('Choir practice','2027-09-06','18:30','20:00',weekly(1)),
  event('Optician','2027-11-03','15:15','15:45',{location:'Market Street'}), event('Fireworks','2027-11-05','18:30','21:00',{location:'The Rec'},['Ben Nolan']), whole('Half-term','2027-10-25','2027-10-31'),
  todo('Carve the pumpkin','2027-10-30'), todo('Clean the boots','2027-10-31'), todo('Buy the sweets','2027-10-29',at('2027-10-29','17:30')),
] };
LIVES.busy = { today: '2027-06-09', now: '14:20', made: [
  person('Ada Lind','1975-06-10'), person('Ben Nolan','1990-06-21'), person('Jo Reyes','2003-01-08'),
  event('Stand-up','2027-05-03','09:15','09:30',{repeat:{every:'week',on:[1,2,3,4,5]}}), event('Plumber','2027-06-09','13:00','15:00'), event('Haircut','2027-06-09','16:00','16:40',{location:'Market Street',leave:at('2027-06-09','15:40')}), event('Tennis','2027-06-09','18:30','20:00',{location:'The Rec'},['Jo Reyes']),
  event('Workshop','2027-06-10','10:00','16:00',{location:'Quay House'}), event('Book club','2027-06-10','19:30','21:30',{location:'The Corn Hall'},['Ada Lind']), event('Wedding','2027-06-12','12:30','23:00',{location:'St Mary’s',leave:at('2027-06-12','11:50')}), event('Interview','2027-06-14','11:00','11:45',{location:'Quay House'}), whole('Holiday in Keswick','2027-06-19','2027-06-26'),
  todo('Mow the lawn','2027-06-09'), todo('Fix the gate','2027-06-09',at('2027-06-09','12:05')), todo('Return the tent','2027-06-07'), todo('Collect the suit','2027-06-11'), todo('Book the ferry'),
] };
LIVES.physio = { today: '2027-06-09', now: '09:20', made: [ person('Ada Lind','1975-06-10'), event('Physio','2027-06-09','14:00','14:45',{location:'Market Street'}), event('Knee clinic','2027-06-10','11:00','11:30'), event('Pain workshop','2027-06-11','11:00','12:30'), session('Tempo run','2027-06-10','07:00',50,'run'), session('Long ride','2027-06-12','08:00',180,'ride'), event('Hospital appointment','2027-06-14','10:00','11:00'), todo('Ring the doctor about my back','2027-06-09'), todo('Rest day','2027-06-13') ] };
LIVES.late = { today: '2027-11-10', now: '17:10', made: [ person('Ada Lind','1975-06-10'), person('Ben Nolan'), person('Jo Reyes'), event('Night train','2027-11-10','23:40','07:10',{leave:at('2027-11-10','23:00')}), event('Vet','2027-11-11','09:20','09:50'), event('Yoga','2027-11-11','18:00','19:00'), whole('Open studios','2027-11-12'), event('Dentist','2027-11-12','14:00','14:30'), event('Lunch at the Fox','2027-11-13','12:00','13:00'), event('Cinema','2027-11-13','12:30','15:00'), event('Piano','2027-11-14','10:00','10:30'), whole('Holiday in Whitby','2027-11-20','2027-11-27'), event('Choir','2027-11-01','19:30','21:00',weekly(1)) ] };

export interface Broke { q: Q; /** what's right, each in somebody's own words */ right: { title: string; says?: string }[]; /** and what isn't so */ wrong: { title: string; says?: string }[] }
const asked = `
Q busy | what have I got left today | 2027-06-09
T Two more things after the plumber / Your haircut’s at four and tennis is at half six.
T Haircut at 4, tennis at 6:30 / The plumber should be gone by 3, and the lawn still wants mowing.
T A haircut and tennis, once the plumber’s gone / You’ve the lawn to mow as well, and the tent’s late going back.
F Nothing else today
F Just the haircut / That’s at 16:00, and then you’re done.
F Just tennis left / It’s at 18:30.
F The stand-up, the plumber and a haircut
Q busy | am I free this evening | 2027-06-09
T Only from eight / You’ve got tennis with Jo until then.
T Not till 8 / Tennis runs from half six to eight.
T Partly / Tennis is 18:30 to 20:00, and it’s clear either side of that.
T Apart from tennis, yes / That’s 18:30 until 20:00.
T Once tennis is done, yes / It finishes at 20:00.
T Mostly, apart from tennis / You’re at the Rec from 18:30 to 20:00.
F Yes, all evening
F Yes, you’re free from 19:00
F Yes, nothing’s on tonight
F No, you’ve book club
Q busy | do I have anything on tonight | 2027-06-09
T Tennis with Jo at half past six / You’re done by eight.
T Yes, tennis / 18:30 at the Rec, and nothing after that.
T Just the tennis / It’s with Jo, from 18:30.
T Nothing but tennis / That’s 18:30 to 20:00.
T You do, tennis at 18:30 / After eight it’s all yours.
F No, nothing tonight
F Book club at 19:30
Q busy | when do I need to leave for my haircut | 2027-06-09
T Twenty to four / It’s at four, on Market Street.
T By 15:40 / That gets you there for 16:00.
T In an hour and twenty minutes / Leave at 15:40 for the haircut at 16:00.
T 3:40pm / You’ve got an hour and a bit yet.
T At 15:40, so about 40 minutes after the plumber’s done / The haircut’s at 16:00.
F 16:00
F At 4 / That’s when to set off.
F 16:40
F In 40 minutes
Q busy | how long have I got between the plumber and the haircut | 2027-06-09
T An hour / The plumber’s here until three, and the haircut’s at four.
T One hour, though you need to leave at 15:40 / So really it’s 40 minutes.
T 40 minutes before you need to leave / The haircut itself is an hour after the plumber goes.
F Two hours
F Three hours
Q busy | what's happening tomorrow | 2027-06-10
T A full day / Stand-up at 9:15, a workshop from ten until four, then book club at half seven.
T Three things, and it’s Ada’s birthday / Stand-up, the workshop and book club.
T The workshop, mostly / That’s 10:00 to 16:00 at Quay House, with stand-up before it and book club after.
T Workshop and book club / There’s the usual stand-up at 09:15 too.
F Nothing until book club
F Haircut and tennis
F The workshop and nothing else
F Stand-up and book club
Q busy | am I busy on friday | 2027-06-11
T Hardly / There’s just the stand-up at 9:15, and the suit to collect.
T Not really / Stand-up first thing, then the day’s yours.
T No, only stand-up / You’ve a suit to collect too.
T Free after 9:30 / Just stand-up before that.
T After stand-up you’re free all day / Don’t forget the suit.
T Barely, a quarter of an hour of stand-up and that’s it / The suit needs collecting as well.
F Yes, the workshop’s on
F Yes, all day
Q busy | what about Sunday, is it clear | 2027-06-13
T Yes, wide open / The wedding’s the day before.
T Completely / Nothing’s in the diary.
T It is / You might want it, after the wedding on Saturday.
T Yes, not a thing on
F No, the wedding’s that day
F No, it’s busy
Q busy | when can I see Ada this week | 2027-06-10
T You’re with her tomorrow night / Book club, 19:30 at the Corn Hall.
T Tomorrow at book club / That’s half past seven until half nine.
F Friday at book club
Q busy | how late will the wedding go on | 2027-06-12
T Until eleven / It starts at 12:30 on Saturday.
T 11pm / That’s ten and a half hours after it starts.
T Eleven at night
F Until 12:30
F Until 9
Q busy | have I done the gate | gate
T Yes, just after midday / Fix the gate was ticked off at 12:05.
T Yes, a couple of hours ago / You ticked it off at 12:05.
T All done / That was at five past twelve today.
T Done today
F No, it’s still to do
F Not yet / Fix the gate is for today.
Q busy | is the tent back yet | tent
T Not yet / It was due back on Monday.
T No, and it’s two days late / Return the tent was for Monday.
T Still to do / It was for the day before yesterday.
F Yes, it’s done
F Yes, on Monday
Q busy | what jobs are left today | 2027-06-09
T Two, the lawn and the tent / The tent was for Monday, so it’s late.
T Mow the lawn, and return the tent / You’ve done the gate.
T The lawn, and a tent that’s two days late
F Just the lawn
F Fix the gate and mow the lawn
F None, you’re all done
F Nothing left
Q busy | am I free on saturday morning | 2027-06-12
T Until about ten to twelve / You leave for the wedding at 11:50.
T Yes, until you set off for the wedding / That’s 11:50.
T Yes, the wedding isn’t until half twelve
T You are, up to 11:50
T Yes / The wedding starts at 12:30, and you leave at 11:50.
F No, the wedding starts at 9
F No, you’re at the wedding
Q busy | which evenings am I free this week | 2027-06-09,2027-06-10,2027-06-11,2027-06-12,2027-06-13
T Friday and Sunday / Tennis is tonight, book club’s tomorrow and the wedding’s on Saturday.
T Just Friday and Sunday
T Two of them, Friday and Sunday
T Friday’s clear, and so is Sunday / Every other night has something.
T Tonight after eight, then Friday and Sunday
F Thursday and Friday
F Only Friday / The rest have something on.
F None
F Every one but tonight
Q busy | what time do I finish tomorrow | 2027-06-10
T Half nine, after book club / The workshop’s done at four.
T 21:30 if you count book club / The workshop finishes at 16:00.
T The workshop ends at four / Then there’s book club until 21:30.
F 12:00
Q busy | how many days until the holiday | holiday
T Ten / You go to Keswick on Saturday 19 June.
T 10 days / It starts a week on Saturday.
T A week and three days / You’re off on 19 June.
T Just over a week / It starts on 19 June.
T Ten sleeps
F Three weeks
F 5 days
Q busy | how long are we away for | holiday
T 8 days / From 19 to 26 June.
T A week, Saturday to Saturday / 19 to 26 June.
T Seven nights / You’re back on the 26th.
F Two weeks
F 3 days
Q busy | have I got time for a quick run before tennis | 2027-06-09
T Yes, after your haircut / You’re clear from 16:40 to 18:30.
T Just about / You’ve an hour and fifty minutes after the haircut.
T Yes, between twenty to five and half six
T Plenty / You’re back from the haircut soon after 16:40, and tennis isn’t until half six.
T Yes, if you go straight after the haircut / That leaves you nearly two hours.
T Yes, or now if the plumber can be left / You don’t set off for the haircut until 15:40.
F No, there’s no time
F Yes, from 20:00
F No, you’ve book club then
Q busy | is there anything I've forgotten | 2027-06-09
T The tent / It was due back on Monday.
T One thing / Return the tent was for Monday.
F Nothing, you’re all up to date
Q busy | who am I playing tennis with | 2027-06-09
T Jo
T Jo Reyes / 18:30 at the Rec.
T With Jo, at half six
F Ben
F Ada
Q busy | where's book club this time | book club
T The Corn Hall / Tomorrow at 19:30, with Ada.
T At the Corn Hall, same as it says in your diary
T It’s at the Corn Hall
F The Rec
F Quay House
Q busy | does the interview clash with stand-up | 2027-06-14
T No, stand-up’s over by half nine / The interview is at eleven on Monday.
T No, you’ve an hour and a half between them
T They don’t / 09:30 to 11:00 is clear.
F Yes, they clash
F Yes, they’re at the same time
Q busy | what's next | 2027-06-09
T Your haircut, at four / Leave at twenty to.
T Haircut at 16:00 / The plumber’s here until three.
T You’ve the plumber until three, then a haircut
F Tennis at 18:30
F The workshop
Q busy | is the plumber still here | 2027-06-09
T Should be, until three
T Yes, for another 40 minutes
T Yes, he’s booked until 15:00
T Until 3pm, yes
F No, that finished at 14:00
F No, they’ve been and gone
Q busy | can I have a lie in on any day this week | 2027-06-10,2027-06-11,2027-06-12,2027-06-13
T Saturday and Sunday / Stand-up’s at 09:15 on the other days.
T At the weekend / You don’t leave for the wedding until 11:50 on Saturday.
Q busy | how old will Ada be tomorrow | Ada
T 52 / It’s her birthday.
T Fifty-two
T 52, she was born in 1975
F 51
F 53
Q spring | how long's my shift tonight | 2027-03-27
T Eight hours by the clock, seven really / The clocks go forward at 1:00.
T 7 hours, as the clocks go forward / It’s 22:00 to 06:00.
F Eight hours / 22:00 to 06:00 at Quay House.
T Seven hours with the clocks changing
F Six hours
F 10 hours
Q spring | what time do I finish drinks with Ben | 2027-03-27
T Half seven / That’s an hour from now.
T 19:30, in an hour
T In about an hour, at 7:30
F 17:45
F 18:30
Q spring | have I got anything tomorrow | 2027-03-28
T Lunch with Ada at one / Your shift finishes at six in the morning.
T Just lunch with Ada / It’s at the Old Mill at 13:00, after you get in from nights.
T Yes, lunch at the Old Mill / 13:00 until 14:30.
T Nothing except lunch with Ada / 13:00.
F No, nothing
F No, tomorrow’s free
F Choir at 19:30
Q spring | am I free tomorrow afternoon | 2027-03-28
T From half two / Lunch with Ada is 13:00 to 14:30.
T Yes, after lunch with Ada / She’s booked until 14:30.
T After 2:30, yes
T Mostly / Lunch with Ada takes you to half past two.
F Yes, all afternoon
F Yes, from 13:00
Q spring | is choir on this monday | choir
T No, it’s Tuesday this week / 19:00 on 30 March.
T Not this Monday / It’s moved to Tuesday at 19:00.
T No / It’s on Tuesday instead, 19:00 to 20:30.
T It’s on Tuesday this week, not Monday
F Yes, at 19:30
F Yes / 19:30 to 21:00 at St Mary’s Hall.
Q spring | when's choir | choir
T Tuesday at seven / At St Mary’s Hall, until half eight.
T 19:00 on Tuesday / It’s usually Mondays.
T This Tuesday, 7pm
F Monday at 19:30
F Tuesday at 19:30
Q spring | what does monday look like | 2027-03-29
T Empty / Choir’s moved to Tuesday.
T Clear / Not a thing in the diary.
T You’ve nothing on / Choir is on Tuesday that week.
T Free all day
F Choir in the evening / It’s at 19:30.
F Choir at 19:30
Q spring | do I still have a haircut on tuesday | haircut,2027-03-30
T No, it’s in the Bin / You’ve a run at 7:00 and choir at 19:00 that day.
T No, that was removed
T Not any more / It was taken out of your diary.
F Yes, at 12:00
F Yes / It’s at midday on Tuesday.
Q spring | what time's my call with Boston | 2027-04-01
T Three o’clock / That’s 15:00 your time on Thursday, for an hour.
T 15:00 on Thursday / It’s 10:00 for them.
T 3pm our time, 10am theirs
F 20:00
F 10:00 / On Thursday.
Q spring | what needs doing today | 2027-03-27
T Water the plants / The licence was for Thursday, so that’s late.
T The plants, and a licence that’s two days late
T Two things / Renew the licence, which is late, and water the plants.
F Just the plants
F Post the letters and water the plants
F Nothing, it’s all done
Q spring | what have I got to do by wednesday | 2027-03-27,2027-03-28,2027-03-29,2027-03-30,2027-03-31
T The plants, the licence and the tyres / The licence is already late.
T Water the plants today and order the tyres by Wednesday / The licence is two days overdue.
Q spring | have the letters gone | letters
T Yes, this morning / Post the letters was ticked off at 9:15.
T They have / You did that at quarter past nine.
T Posted, at 09:15
F No, not yet
F Still to do
Q spring | could I do a 2 hour ride on Thursday after the dentist | 2027-04-01
T Yes, until your call at three / You’re out of the dentist at 09:40.
T Easily / There’s from 9:40 until 15:00.
T Yes, any time up to about one / The call with Boston is at 15:00.
T Yes, that leaves over five hours before your call
F No, there isn’t time
F No, the call’s at 10:00
F Yes, from 08:00
Q spring | how long till the Fells Century | fells century
T 78 days / It’s on Sunday 13 June.
T Eleven weeks / 13 June.
T About two and a half months / It’s on 13 June.
T 11 weeks and a day
F 50 days
F Six weeks
Q spring | am I working tonight | 2027-03-27
T You are, from ten / It’s a night shift until six.
T Yes, 22:00 until 06:00
T Yes, nights / You start in three and a half hours.
F No, you’re free
F No, nothing tonight
Q spring | when will I next see Ada | Ada
T Tomorrow, for lunch / 13:00 at the Old Mill.
T Tomorrow at one
F On Tuesday
F Monday
Q spring | when's the conference over | conference
T Wednesday 7 April / It starts on the Monday.
T The 7th / It’s three days from 5 April.
T On the Wednesday, 7 April
F 5 April
F Friday 9 April
Q spring | how long is the conference | conference
T Three days / Monday 5 to Wednesday 7 April.
T 3 days, two nights
T Monday to Wednesday
F Two days
F A week
Q spring | am I free any evening next week | 2027-03-29,2027-03-30,2027-03-31,2027-04-01,2027-04-02,2027-04-03,2027-04-04
T Every evening but Tuesday / Choir’s on Tuesday at 19:00.
T Yes, all but Tuesday
T Yes, Monday, Wednesday, Thursday and Friday / Tuesday’s choir.
T Plenty / Only Tuesday has anything, and that’s choir.
F No, none
F No, there’s something every night
Q spring | what did I do today | 2027-03-27
T Bike service at Northside Cycles, and you posted the letters / You’re at drinks with Ben now.
T You had the bike serviced at ten / The letters went at 09:15, and now it’s drinks with Ben.
Q spring | is there anything on next Saturday | 2027-04-03
T Your long ride / 08:00 until 11:00, then you’re free.
T Long ride, three hours from 8
T Just a long ride in the morning
F No, nothing
F A night shift
Q spring | when are you free to fix a date for dinner, is friday any good | 2027-04-02
T Friday’s good / There’s nothing on all day.
T Friday works / It’s clear.
Q leap | am I working tomorrow | 2028-02-29
T No, it’s the day trip to Whitby
T No / You’re off to Whitby for the day.
T Not tomorrow / There’s no work on the 29th, and you’re in Whitby.
F Yes, 09:00 to 17:00
F Yes, as usual
Q leap | when's Ada's birthday | Ada
T Tomorrow / She’s 29 February, so it’s a real one this year.
T 29 February, which is tomorrow
T It’s tomorrow, the 29th
F 1 March
F Wednesday
Q leap | how old's Ada tomorrow | Ada
T 36 / It’s only her ninth real birthday.
T Thirty-six, or nine if you count leap years
T 36
F 35
F 37
Q leap | what's on tonight | 2028-02-28
T The dentist at half five, then the pub quiz at eight
T Pub quiz with Ben / 20:00 at the Fox. You’ve the dentist straight after work too.
T Just the pub quiz once you’re back from the dentist / It’s at 20:00.
F Nothing tonight
F Parents’ evening
F Just the dentist / That’s at 17:30.
Q leap | have I got time to cook between the dentist and the quiz | 2028-02-28
T Yes, two hours / The dentist’s done at six and the quiz is at eight.
T Yes, from 18:00 to 20:00
T Yes, just under two hours once you’re home
F No, they’re back to back
F No, there’s only half an hour
Q leap | can I book something for thursday lunchtime | 2028-03-02
T The boiler check’s then / It’s 12:00 to 13:00, in the middle of work.
T Not at 12, the boiler check’s on until 1
Q leap | is thursday lunchtime free | 2028-03-02
T No, you’ve the boiler check / 12:00 to 13:00, and you’re at work too.
T It isn’t / The boiler’s being checked at 12.
F Yes, nothing’s on
F Yes, it’s free
Q leap | does the boiler check clash with work | 2028-03-02
T Yes, it’s in the middle of the day / Work’s 09:00 to 17:00 and the check is at 12:00.
T It does / 12:00 to 13:00 on Thursday, when you’re at work.
F No, nothing clashes
F No, they’re at different times
Q leap | when do we go to Keswick | keswick
T Friday / The train’s at 17:45, so leave at five past five.
T Friday at 17:45 / You need to leave by 17:05.
T This Friday, on the quarter to six train
F Saturday
F Thursday
Q leap | when do I have to leave work on friday | 2028-03-03
T Five past five / The train’s at 17:45.
T 17:05 at the latest
T By 5:05 / That’s just after work finishes at five.
F 17:45
Q leap | what have I got to do today | 2028-02-28
T Buy a present, and pay the deposit, which is late
T Two things left / You need a present, and the deposit was for Saturday.
T Just the present and the late deposit / You’ve rung the school.
F Buy a present
F Ring the school and buy a present
F Nothing at all
Q leap | did I ring the school | school
T Yes, twenty minutes ago / It was ticked off at 07:50.
T You did, at ten to eight
T Yes, this morning
F No, that’s still to do
F Not yet
Q leap | how many things have I got on this week | 2028-02-28,2028-02-29,2028-03-01,2028-03-02,2028-03-03
T A fair few / Work most days, the dentist and the quiz today, Whitby tomorrow, parents’ evening, the boiler, then Keswick.
Q leap | are any evenings free this week | 2028-02-28,2028-02-29,2028-03-01,2028-03-02,2028-03-03,2028-03-04,2028-03-05
T Tomorrow and Thursday / The rest have something on.
T Thursday’s completely free / Wednesday is too, after 18:20.
T Yes, tomorrow once you’re back from Whitby, and Thursday
F No, none of them
F No, there’s something every evening
Q leap | what time does parents evening finish | 2028-03-01
T Twenty past six
T 18:20 / It’s only 20 minutes.
T About 6:20
F 18:00
F 19:20
Q leap | is the quiz before or after the dentist | 2028-02-28
T After / The dentist is at 17:30 and the quiz is at 20:00.
T After, by two hours
F Before
Q eve | what's on today | 2027-12-31
T The train at 14:12 and the New Year party at eight / Leave by 13:35.
T Train to Whitby, then the party / You’ve a taxi to book too, and the cards are late.
T You’ve had the gym, then it’s the train at ten past two and the party
T Whitby / Your train’s at 14:12 and the party starts at 20:00.
F Just the party / 20:00 at the Harbour Inn.
F Nothing until the party
F Work from 08:30
Q eve | am I working today | 2027-12-31
T No, you’re off / You’re going to Whitby.
T Not today
T No, not until Tuesday
F Yes, until 16:30
Q eve | when am I back at work | 2028-01-04
T Tuesday 4 January / 08:30.
T On Tuesday, the 4th
T Next Tuesday at half eight
F Monday 3 January
F On Monday
Q eve | what time does the party end | 2027-12-31
T Half one in the morning
T 1:30am / It starts at eight tonight.
T 01:30 tomorrow
T Half past one, so after midnight
F 20:00
F Midnight
F 23:30
Q eve | how long is the party | 2027-12-31
T Five and a half hours
T 5 and a half hours / 20:00 to 01:30.
T 5.5 hours
T 5 hours 30 minutes
F Three hours
F 4 hours
Q eve | when do I need to set off for the train | 2027-12-31
T 13:35 / The train’s at 14:12.
T In two and a half hours, at 1:35
T Just after half one / 13:35, for the 14:12.
F 14:12
F 13:00
Q eve | is there anything on tomorrow | 2028-01-01
T Brunch with Ada at 11 / The rent’s due too, and it’s Ben’s birthday.
T Brunch, and you’re still in Whitby / 11:00 at the Corner Café.
T Just brunch with Ada / It’s 11:00 to 12:30, and the rent needs paying.
F No, nothing
F Work at 08:30
Q eve | am I free on new year's day | 2028-01-01
T Apart from brunch with Ada / That’s 11:00 to 12:30, and you’re in Whitby.
T After brunch, yes / You’re done by half twelve.
T Not in the morning, you’ve brunch with Ada at eleven
F Yes, all day
F Yes, you’ve nothing on
Q eve | do I have to be anywhere on sunday | 2028-01-02
T No / It’s your last day in Whitby.
T Only Whitby / Nothing else is booked.
T Nowhere, you’re still in Whitby
F Yes, brunch with Ada
Q eve | what's left to do before we go | 2027-12-31
T Book a taxi and write the cards / The cards were for yesterday. Your bags are packed.
T A taxi to book, and the cards / You’ve packed.
T The taxi, and some cards that are a day late
F Pack the bags and book a taxi
F Nothing, you’re all packed
F Just the taxi
Q eve | have I packed | bags
T Yes, at 10:20
T You have, 40 minutes ago
T Yes / Pack the bags was ticked off this morning.
F No, not yet
F No, that’s still to do
Q eve | how old is Ben now | Ben
T 39, and 40 tomorrow
T 39 / He’s 40 tomorrow.
T Thirty-nine until tomorrow
F 41
F 38
Q eve | how old's Ada today | Ada
T 62 / It’s her birthday.
T Sixty-two today
F 61
F 63
Q eve | when's Ben's birthday | Ben
T Tomorrow / 1 January, and he’s 40.
T New Year’s Day
T 1 January, so tomorrow
F 2 January
F 31 December
Q eve | how long till the half marathon | half marathon
T 65 days / It’s on Sunday 5 March.
T Nine weeks or so / It’s 5 March.
T Just over two months / 5 March.
T 9 weeks and 2 days
F 5 weeks
F 30 days
Q eve | when is the half marathon | half marathon
T 5 March / It starts at half nine.
T Sunday 5 March at 9:30
T The first Sunday in March
F 5 February
F 12 March
Q eve | have I missed the gym | 2027-12-31
T It was 9 to 10 this morning
T It’s over / It finished at 10:00.
T Yes, it finished an hour ago
F No, it’s at 12:00
Q eve | is the optician before or after piano | 2028-01-05,2028-01-06
T After / Piano’s on Wednesday and the optician’s on Thursday.
T The day after
F Before
Q eve | what's happening on wednesday | 2028-01-05
T Work, then piano at six
T Just work and a piano lesson / 18:00 to 18:45.
T Work until half four, and piano after
F Just work / 08:30 to 16:30.
F Nothing
Q autumn | what's today got in store | 2027-10-30
T The club ride this morning, the Halloween party at six, then the night train / You’ve a pumpkin to carve too.
T Three things / Club ride at 8:30, the party at 18:00 and your train at 23:40.
T Busy / A ride at half eight, a party at six and a train at twenty to midnight.
F Just the club ride
F The ride and the party, that’s all
Q autumn | have I time to carve the pumpkin before the party | 2027-10-30
T Yes, all afternoon / The ride’s done at 12:30 and the party’s at six.
T Plenty / You’ve five and a half hours after the ride.
T Yes, between 12:30 and 18:00
F No, you’re out all day
F Yes, from 09:00
Q autumn | how long is the night train | 2027-10-30
T Eight and a half hours / The clocks go back, so it’s longer than it looks.
T 7 and a half hours by the clock, 8 and a half really
T Eight and a half hours, with the extra one from the clocks
T 23:40 to 07:10 / That’s eight and a half hours as the clocks go back.
F Six hours
F 4 hours
Q autumn | what time do we get in tomorrow | 2027-10-31
T Ten past seven / You’ve the museum with Ada at ten.
T 07:10
T 7:10am, on the night train
F 23:40
F 10:00
Q autumn | does anything clash on monday | 2027-11-01
T Yoga and choir practice / Yoga runs until 19:00 and choir starts at 18:30.
T Yes, yoga overlaps choir by half an hour
T Two do / Yoga’s 18:00 to 19:00, choir practice 18:30 to 20:00.
F No, nothing clashes
F No / The vet and yoga are hours apart.
Q autumn | do yoga and choir practice overlap | 2027-11-01
T Yes, by half an hour
T They do, from 18:30 to 19:00
T Yes, 30 minutes of it
F No, they don’t
F No, choir’s after yoga
Q autumn | what days are free next week | 2027-11-01,2027-11-02,2027-11-03,2027-11-04,2027-11-05,2027-11-06,2027-11-07
T Tuesday, Thursday and the weekend
T Tuesday and Thursday, and both weekend days
T Tuesday, Thursday, Saturday and Sunday / The others all have something.
T Four of them / Tuesday, Thursday, Saturday and Sunday.
F Monday and Tuesday
F None of them
F Tuesday, Wednesday and Thursday
Q autumn | is half term over yet | half-term
T Not till tomorrow
T No, tomorrow’s the last day
T Nearly, it ends tomorrow
F Yes, it finished yesterday
Q autumn | how old will Ada be tomorrow | Ada
T 28
T Twenty-eight / It’s her birthday tomorrow.
F 27
F 29
Q autumn | have I bought the sweets | sweets
T Yes, yesterday / You ticked it off at 17:30.
T Yes, last night
T You have / That was done yesterday teatime.
F No, not yet
F No / Buy the sweets was for yesterday.
Q autumn | when should I leave for the train | 2027-10-30
T Eleven tonight / It goes at 23:40.
T 23:00, for the 23:40
T 11pm
F 23:40
F 22:00
Q autumn | when are the fireworks | fireworks
T Friday at half six / With Ben, at the Rec.
T 5 November, 18:30
T Next Friday, bonfire night
F Thursday at 18:30
F 6 November
Q autumn | can I fit in a swim on Wednesday before the optician | 2027-11-03
T Yes, you’ve all morning / The optician isn’t until quarter past three.
T Easily / You’re free right up to 15:15.
T Yes, any time before three
F No, you’re busy
F Yes, from 15:45
Q autumn | what's the vet appointment for time wise | 2027-11-01
T 9:20 on Monday, for half an hour
T Monday morning, twenty past nine till ten to ten
Q autumn | anything between the museum and bed tomorrow | 2027-10-31
T Nothing / The boots need cleaning, that’s all.
T No, you’re done at twelve / Just the boots to clean.
F Yes, the party
Q autumn | am I around tonight | 2027-10-30
T Not really / The party’s 18:00 to 21:00 and you leave for the train at 23:00.
T Only between nine and eleven / You’ve the party, then the train.
T No, you’re at the party and then on the night train
F Yes, all night
F Yes, nothing’s on
Q busy | did the gate get sorted in the end | gate
T All done / That was at five past twelve.
T Yes, it’s all done
T All sorted / You ticked it off just after twelve.
T Everything’s done on that / Fix the gate was ticked off at 12:05.
Q busy | honestly how does my Friday look, any breathing space | 2027-06-11
T Loads / Stand-up is the only thing in the diary.
T Nearly all of it / You’re done with stand-up by half nine.
T It’s clear bar stand-up / The suit needs picking up as well.
T You’re clear from half nine / Just the suit to collect.
T Nothing but stand-up / That’s 15 minutes at 9:15, and the suit wants collecting.
T Plenty, only stand-up’s booked / Collect the suit is for Friday too.
F Packed / The workshop takes up most of it.
F Nothing at all on Friday, not even stand-up
Q busy | reckon I could get out on the bike after the haircut and still make tennis | 2027-06-09
T You could, for an hour and a half or so / The haircut’s done at 16:40 and tennis is at 18:30.
T Yes, if you’re back by six / Tennis is at half past.
T Just about / There’s an hour and fifty minutes between them.
T You’ve got 110 minutes, so yes
F No, they’re back to back
Q busy | what's the rest of my week looking like | 2027-06-10,2027-06-11,2027-06-12,2027-06-13
T Busy tomorrow, quiet Friday, then the wedding / Tomorrow’s the workshop and book club. Sunday’s empty.
T Tomorrow’s full, Friday’s nearly empty and Saturday’s the wedding
T Workshop and book club tomorrow, just stand-up on Friday, the wedding on Saturday and nothing on Sunday
T Two big days / The workshop tomorrow and the wedding on Saturday. You’re free on Sunday.
F Quiet / Nothing until the wedding on Saturday.
F Just the wedding
Q busy | roughly how many things are still to come today, not counting jobs | 2027-06-09
T Two / The haircut and tennis.
T Two more after the plumber
T 2, or 3 with the plumber who’s here now
T Three, with the plumber / Then it’s the haircut and tennis.
F Four
F One
Q busy | will I be home by 9 tonight do you think | 2027-06-09
T You should be / Tennis finishes at eight.
T Yes, tennis is over at 20:00
T Easily, you’re done at eight
F No, book club goes on until 21:30
Q busy | could Ben come round on Thursday evening or am I out | 2027-06-10
T You’re out / Book club’s from 19:30 to 21:30.
T Not unless it’s late / You’re at book club until half nine.
T Only before half seven / That’s when book club starts.
T You’re at book club with Ada that night
F You’re in, nothing’s on
F Yes, you’re free all evening
Q busy | is thursday too full to add a physio visit | 2027-06-10
T There’s a gap between four and half seven / The workshop’s done at 16:00 and book club’s at 19:30.
T It’s tight, but you’ve 16:00 to 19:30
Q busy | do I get Sunday to myself then | 2027-06-13
T You do / Nothing’s booked.
T Yes, all day / The wedding’s on Saturday.
T Yes, it’s all yours
F No, there’s the wedding
Q busy | is there any point me being home before the plumber leaves | 2027-06-09
T He’s there until three / Your haircut’s at four.
Q busy | how long's the plumber got left | 2027-06-09
T 40 minutes / He’s booked until 15:00.
T Another 40 minutes
T Forty minutes, give or take / He’s here until three.
F Two hours
F He’s finished
Q busy | is the suit urgent | suit
T Not until Friday / Collect the suit is for 11 June, and you need it for the wedding on Saturday.
T It’s for Friday / The wedding’s the day after.
F It’s late
F It’s done
Q busy | which of my jobs are overdue and which aren't | 2027-06-09
T The tent is late, and the lawn is for today / The suit isn’t until Friday.
T Just the tent’s late / The lawn’s for today, the suit’s for Friday and the ferry has no day.
F None are late
F The lawn is overdue
Q busy | I'm shattered, can tomorrow evening be a quiet one | 2027-06-10
T Not really, book club’s at half seven / It finishes at 21:30.
T Only up to 19:30 / Then it’s book club.
Q busy | after the wedding what's the next thing I've got | 2027-06-12,2027-06-13,2027-06-14
T Stand-up on Monday / Then your interview at eleven.
T Nothing until Monday / Stand-up’s at 9:15 and the interview’s at 11:00.
T Monday’s stand-up, as Sunday is free
F Book club
F The workshop
Q leap | do I actually get an evening in this week | 2028-02-28,2028-02-29,2028-03-01,2028-03-02,2028-03-03
T Thursday / Nothing’s on after work.
T Yes, Thursday / You could count Wednesday as well, once parents’ evening’s done at 18:20.
T Thursday’s all yours / The boiler check is at lunchtime.
T Just Thursday, really
F No, there’s something every night
F Yes, tonight
Q leap | remind me what the plan is for the weekend | 2028-03-04,2028-03-05
T You’re in Keswick / From Friday to Sunday.
T Keswick, both days / You get there at 20:30 on Friday.
T A weekend in Keswick, and nothing else
T Just Keswick / You’re there until Sunday.
F Nothing, it’s free
F Whitby
Q leap | so is it just a normal working day tomorrow | 2028-02-29
T No, you’re off to Whitby / It’s Ada’s birthday too.
T No, there’s no work / You’ve a day trip to Whitby.
T Nope, work’s off and you’re in Whitby
F Yes, work from nine to five
F Yes, as normal
Q leap | have I got long enough to get from work to the dentist | 2028-02-28
T Half an hour / Work’s done at five and the dentist is at 17:30.
T Yes, half an hour / You should leave at ten past five.
T Yes, if you leave at 17:10 / That’s ten minutes after work.
F No, they overlap
Q leap | does Ada get a real birthday this year | Ada
T Yes, tomorrow / It’s a leap year, so there is a 29 February.
T She does / It’s tomorrow, and she’s 36.
T Yes, on the 29th
F No, it’s on 1 March
Q leap | is the deposit sorted | deposit
T Not yet, and it’s two days late / It was for Saturday.
T No, it was due on Saturday
T It’s still to do, and it’s late
F Yes, it’s done
F Yes, all sorted
Q leap | sum up my wednesday for me | 2028-03-01
T A run, work and parents’ evening / The run’s at 06:45 and you’re finished by 18:20.
T Early run, work, then parents’ evening at six / It’s Ben’s birthday as well.
T Three things / Tempo run at 6:45, work, and parents’ evening at 18:00.
F Just work
F Work and the boiler check
Q leap | what are my evenings like, tonight and tomorrow | 2028-02-28,2028-02-29
T Busy tonight, free tomorrow / The dentist is at half five and the quiz at eight.
T Tonight’s the quiz, tomorrow there’s only the trip to Whitby
T Quiz tonight, and nothing after Whitby tomorrow
F Free both nights
Q leap | when does my next day off fall | 2028-02-29
T Tomorrow / You’re in Whitby.
T Tomorrow, the 29th
F Saturday
Q leap | can I squeeze in a haircut on Friday before the train | 2028-03-03
T Not really, you’re at work until five and leave at 17:05
T Only before work / You’re at work from nine till five, and the train’s at 17:45.
T Before nine, or not at all / Work’s until 17:00, and you leave at five past.
F Yes, from 12:00
F Yes, any time
Q eve | am I off work on Monday too | 2028-01-03
T Yes, you’re back on Tuesday
T You are / Work starts again on Tuesday 4 January.
T Yes, nothing’s in the diary for Monday
F No, you’re back in at 08:30
F No, work’s on as normal
Q eve | how long do I have before I've got to be out the door | 2027-12-31
T Two hours and 35 minutes / Leave at 13:35 for the 14:12 train.
T About two and a half hours / You need to leave at 13:35.
T Until 13:35 / Your train’s at 14:12.
F Three hours and 12 minutes / The train’s at 14:12.
F An hour
Q eve | will I see midnight in at home or out | 2027-12-31
T Out / The party goes on until half past one.
T Out, at the Harbour Inn with Ben and Jo
F At home / The party’s over at 23:00.
Q eve | is the day after tomorrow a quiet one | 2028-01-02
T Yes / You’re in Whitby, with nothing booked.
T It is, just your last day in Whitby
T Yes, there’s nothing on but Whitby
T Yes, nothing planned at all / It’s the last day of your trip.
F No, there’s brunch with Ada
Q eve | who's going to be there tonight | 2027-12-31
T Ben and Jo / At the Harbour Inn.
T Ben and Jo, at the New Year party
F Ada
Q eve | any jobs I've let slip | 2027-12-31
T One / Write the cards was for yesterday.
T The cards / They were for yesterday.
T Just the cards, they’re a day late
T Only the cards / The taxi’s for today.
F None
F No, you’re up to date
Q eve | is there a gap tomorrow for a walk on the beach | 2028-01-01
T Loads of it / Brunch is the only thing, 11:00 to 12:30.
T Yes, all afternoon / Brunch is over by half twelve.
T Any time but 11 to 12:30
T Yes, before eleven or after half twelve
F No, you’re busy all day
Q eve | do I need to be up early tomorrow | 2028-01-01
T No, brunch isn’t until eleven
T Not very / The first thing is brunch at 11.
F Yes, work’s at 08:30
Q eve | what was I meant to have done by now | 2027-12-31
T The cards / They were for yesterday, and the bags are packed.
T Just write the cards / That was for 30 December.
Q eve | what's the first thing I've got in the new year | 2028-01-01
T Brunch with Ada / 11:00 tomorrow.
T Ben’s birthday, then brunch with Ada at eleven
F Work on Tuesday
F Piano on Wednesday
Q autumn | does putting the clocks back give me longer on the train | 2027-10-30
T Yes, an extra hour / It’s eight and a half hours, not seven and a half.
T It does / 23:40 to 07:10 comes to 8 hours 30 minutes.
Q autumn | have I got a proper break between the ride and the party | 2027-10-30
T Five and a half hours / The ride’s done at 12:30 and the party’s at 18:00.
T Yes, from half twelve until six
T Yes, 5 and a half hours
F Only an hour
F No, one runs into the other
Q autumn | is Monday evening a mess | 2027-11-01
T A bit / Yoga’s until seven, and choir practice starts at half six.
T Yes, yoga and choir practice overlap by half an hour
T It is, yes / You’ve yoga at 18:00 and choir practice at 18:30.
F No, it’s clear
F No, there’s only yoga
Q autumn | how's tomorrow shaping up | 2027-10-31
T Quiet after the museum / You’re back at ten past seven, and the museum’s ten till twelve.
T The museum with Ada, and that’s about it / It’s her birthday too.
T Just the museum with Ada at ten / You get off the train at 07:10, and the boots want cleaning.
T Free from midday / You’ve the museum with Ada at ten.
F The club ride and a party
F Free all day
Q autumn | is Ben around for bonfire night | 2027-11-05
T Yes, he’s at the fireworks with you / It’s his birthday as well.
T He is / You’ve fireworks with him at 18:30.
F No, he isn’t with you
Q autumn | should I be worried about fitting the vet in on monday | 2027-11-01
T No, the morning’s otherwise clear / It’s 09:20 to 09:50.
T Not at all / Nothing else is on until yoga at six.
F Yes, it clashes with yoga
Q autumn | is the pumpkin a job for today or tomorrow | pumpkin
T Today / Carve the pumpkin is for 30 October.
T Today, before the party ideally
F Tomorrow
Q spring | how many shifts have I got coming up | shift
T One / It’s tonight, 22:00 to 06:00.
T Just tonight’s
F Three
Q spring | do I get a decent sleep before lunch tomorrow | 2027-03-28
T Up to seven hours / You finish at six and lunch with Ada is at one.
T Yes, your shift’s over at 06:00 and lunch isn’t until 13:00
T Six hours or so / You’re done at six, and lunch is at one.
Q spring | is the whole of monday really empty | 2027-03-29
T It is / Choir moved to Tuesday.
T Yes, nothing’s on at all
T Yes, not even choir
F No, there’s choir
Q spring | am I alright to meet someone at half 9 on Thursday | 2027-04-01
T No, you’re at the dentist until 09:40
T Not quite / The dentist is 09:10 to 09:40.
T Not then, but any time after 9:40
F Yes, you’re free
F Yes, the dentist’s over by then
Q spring | what's Thursday afternoon like | 2027-04-01
T Just your call with Boston / 15:00 to 16:00.
T One call, at three / It’s with Boston and it’s an hour.
T Clear apart from the call at three
T Free till three, then it’s the Boston call
T Nothing before three / Then you’re on with Boston for an hour.
F Clear
F Nothing on at all
F The dentist
Q spring | easter weekend, have we anything in | 2027-03-26,2027-03-27,2027-03-28,2027-03-29
T Lunch with Ada tomorrow / It’s Easter Sunday.
Q spring | have I got time to pop home between drinks and work tonight | 2027-03-27
T Two and a half hours / Drinks are over at 19:30 and your shift starts at 22:00.
T Yes, from half seven till ten
T Plenty, you’ve two and a half hours
F No, one follows the other
F Only half an hour
Q spring | is jo coming on sunday | 2027-03-28
T Not that’s in your diary / It’s lunch with Ada.
T No, it’s just Ada
F Yes, Jo’s at lunch
Q spring | did I sort the shed | shed
T No, and there’s no day on it
T Not yet / Sort the shed is still on your list.
T It’s still on the list
F Yes, it’s done
F All done
Q spring | tell me about tuesday | 2027-03-30
T An easy run at seven and choir at seven / It’s Ada’s birthday as well.
T It’s Ada’s birthday / You’ve an easy run at 07:00, and choir at 19:00.
T Run first thing, choir in the evening / In between you’re free.
T Clear between the run and choir / That’s 07:40 until 19:00.
F A haircut at twelve and choir
F Just choir
Q leap | I feel rotten, could I fit in a walk between the dentist and the quiz | 2028-02-28
T Yes, gently / Go for half an hour at most, and only if you’re up to it.
T Yes, but keep it short / Make it 20 minutes, nice and slow.
Q spring | reckon a ride on Thursday after the dentist is doable | 2027-04-01
T Yes / An hour and a half would do nicely.
T Yes, and an hour would be plenty / You’re clear from 09:40 until 15:00.
T Yes / Do 90 minutes and you’ll be back well before the call at three.
T Yes, go out for 3 hours and you’ll still be back for the call
Q autumn | is there time on Wednesday before the optician for a bike ride | 2027-11-03
T Yes, do a couple of hours / You’re free all morning.
T Yes / Two hours in the morning, then lunch, then the optician.
Q autumn | I'm free Tuesday and Thursday, and what about the weekend | 2027-11-06,2027-11-07
T Free as well / There’s nothing on Saturday or Sunday.
Q spring | is Monday choir or not, I can never remember | 2027-03-29
T It’s on Tuesday this week, not Monday
T Not this time, it’s Tuesday instead
T Choir’s not on Monday this week, it’s Tuesday at 19:00
T Usually, but not this week
Q eve | are we still seeing Ada in the morning | 2028-01-01
T Yes, brunch at eleven
T You are, until half past twelve
T Yes, she’s booked for 11:00 to 12:30
Q eve | the Monday after new year, working or not | 2028-01-03
T Not working / You’re back on Tuesday.
T Off, work starts again on the 4th
T Not until the day after
Q eve | what have I still not done | 2027-12-31
T The taxi and the cards / The bags are all done.
T Two things are left / Book a taxi, and the cards, which are late.
T You’ve still the cards and the taxi to do / Packing’s all finished.
T The cards, the taxi, and the rent tomorrow
Q busy | is the gate job finished with | gate
T It’s finished / You ticked it off at 12:05.
T Yes, all finished
T Yes, that one’s all done
Q busy | reckon the plumber will still be about at quarter to three | 2027-06-09
T Yes, he’s booked until three
T Yes, until 15:00
T Probably / He’s booked in until 15:00.
Q busy | am I booked up on Thursday night | 2027-06-10
T Yes, you’re booked until 21:30
T From half seven, yes / It’s book club with Ada.
T You’re taken from 19:30 until 21:30
Q busy | talk me through Saturday | 2027-06-12
T It’s the wedding, and that’s it / Leave at 11:50, and it goes on until 23:00.
T Free until ten to twelve, then the wedding until eleven
T Wedding from half twelve / You’re booked until 23:00.
T Nothing but the wedding / You’ve the morning free before you leave at 11:50.
Q autumn | tell me how today goes | 2027-10-30
T Just the ride, the party and the train, and a pumpkin to carve
T A ride, a party and a night train, and that’s it apart from the pumpkin
T You’re free from half twelve until six / The ride’s before that, and the party’s after.
T Free 12:30 to 18:00, and 21:00 to 23:00 / The rest is the ride, the party and the train.
Q autumn | what's Sunday got for me | 2027-10-31
T The museum with Ada, and that’s it / Clean the boots is for then as well.
T Only the museum / It’s with Ada at 10:00, and you’ve boots to clean.
T Nothing but the museum with Ada at ten, and boots to clean
T Nothing apart from the museum / There’s the boots to clean too.
Q spring | how's next week for evenings, any going spare | 2027-03-29,2027-03-30,2027-03-31,2027-04-01,2027-04-02,2027-04-03,2027-04-04
T Plenty / Only Tuesday has anything, and that’s choir.
T All but Tuesday / That’s choir.
T Lots, just not Tuesday
T Six out of seven / Tuesday’s choir.
T Monday’s free, and so are Wednesday to Sunday
Q leap | how does Thursday evening look for me | 2028-03-02
T Clear / You finish work at five.
T Thursday’s all yours after work
T Thursday’s free once work’s done / That’s 17:00.
T You’re free from five
T Nothing on / Work’s over at 17:00.
Q leap | how long am I in Keswick, roughly | keswick
T A couple of nights / Friday to Sunday.
T Two nights / You’re there from Friday 3 to Sunday 5 March.
T 3 days, two nights / Friday to Sunday.
T Three days and two nights
T The whole weekend / From Friday night.
Q spring | roughly how long's the conference on for | conference
T 3 days, two nights
T Three days and two nights / 5 to 7 April.
T Half the week / Monday to Wednesday.
Q busy | how far off is the holiday now | holiday
T A week and three days / It’s on 19 June.
T A week on Saturday
T One week and three days
T Ten days, so not long
Q autumn | on the train all night, how long is that exactly | 2027-10-30
T Eight and a half hours / The clocks go back an hour at two.
T 8 hours 30 minutes, with the clock change
Q spring | how many hours am I working tonight | 2027-03-27
T Seven / The clocks go forward, so you lose one.
T 7 hours, not 8 / The clocks go forward.
T Eight on paper, seven in practice
Q late | anything on tonight at all or can I put my feet up | 2027-11-10
T The night train at 23:40 / You should leave at 23:00.
F Nothing tonight
F No, your evening’s free
Q late | run me through what's on tomorrow please | 2027-11-11
T You get in at ten past seven, then the vet and yoga
F The dentist at 14:00
F Just the vet
F Just yoga
F The vet / That’s it.
F Choir at 19:30
Q late | so when am I next at choir | choir
T Monday at 19:30
F Tonight at 19:30
F Thursday at 19:30
Q late | so when's the train get in | 2027-11-10
T 07:10 tomorrow
F 23:40
Q late | what time should I be off for the train | 2027-11-10
T 23:00
F 23:40
F 23:40 / That’s when to leave.
Q late | so when's the holiday finish | holiday
T Saturday 27 November
F Saturday 20 November
F 20 November
Q late | so when does my holiday begin then | holiday
T Saturday 20 November
F 27 November
F Saturday 27 November
Q late | so am I clear till late tonight | 2027-11-10
T You’re clear till eleven / That’s when to leave for the night train.
T Until 23:00, yes
Q late | how much of Saturday is taken up | 2027-11-13
T Only noon till three / Lunch at the Fox, then the cinema, which overlap.
T Three hours of it / 12:00 to 15:00.
T Just the middle of the day / You’re free before twelve and after three.
Q late | sunday then, much on | 2027-11-14
T Only piano at ten / It’s half an hour.
T Hardly a thing, just piano
T Not much / Piano’s 10:00 to 10:30, then the day’s your own.
Q late | can I do both lunch and the cinema on saturday | 2027-11-13
T Not both in full / Lunch is until one and the film starts at 12:30.
T They overlap by half an hour
T You’d miss the start of the film / It’s at 12:30, and lunch goes on until 13:00.
Q late | what have I got before the weekend | 2027-11-10,2027-11-11,2027-11-12
T The night train, the vet, yoga and the dentist / Open studios is on all day Friday too.
T Tonight’s train, two things tomorrow and the dentist on Friday
Q late | got much on the day after tomorrow | 2027-11-12
T The dentist at two / Open studios is on all day as well.
T Just the dentist at 14:00, with open studios all day
Q late | how long do I get at home between now and the train | 2027-11-10
T Nearly six hours / You leave at 23:00.
T Five hours and 50 minutes, if you leave at 23:00
Q late | does Ben have a birthday in there | Ben
T Not that’s written down / There’s no date for him in People.
T There isn’t one
Q late | am I away any weekends this month | 2027-11-20,2027-11-21,2027-11-27,2027-11-28
T Yes, next weekend / You’re in Whitby from 20 to 27 November.
T The 20th and 21st, and the Saturday after / That’s the Whitby holiday.
Q late | weeks till Whitby, how many | holiday
T Just over a week / It starts on Saturday 20 November.
T One and a half / It’s on the 20th.
T A week and a bit
Q busy | everything sorted for the wedding | 2027-06-12
T Nearly / The suit still needs collecting, on Friday.
T Not quite, you’ve the suit to collect
Q busy | is today's list shorter than it was this morning | 2027-06-09
T Yes, the gate’s done / You’ve the lawn and the tent left.
Q busy | honestly am I going to get any time to myself today | 2027-06-09
T Yes, from eight tonight / You’ve nearly two hours before tennis as well.
T A bit / 16:40 to 18:30, and after tennis.
Q busy | how's Friday evening looking for a takeaway | 2027-06-11
T Clear / There’s nothing on after stand-up.
T It’s free / The wedding’s the day after.
T Nothing on at all that evening
Q busy | which is the busiest day left this week | 2027-06-10,2027-06-11,2027-06-12,2027-06-13
T Tomorrow / Stand-up, the workshop and book club.
T Thursday, with three things on
Q busy | and the quietest | 2027-06-13
T Sunday / There’s nothing on it.
Q busy | did I do anything with the tent | tent
T Not yet, no / It was for Monday.
Q busy | roughly when will I be finished tonight | 2027-06-09
T About eight / That’s when tennis ends.
T Around 8pm
Q busy | how many evenings out have I got this week | 2027-06-09,2027-06-10,2027-06-11,2027-06-12,2027-06-13
T Three / Tennis tonight, book club tomorrow and the wedding on Saturday.
T 3 of them
Q busy | how far apart are the haircut and tennis | 2027-06-09
T Just under two hours / The haircut ends at 16:40 and tennis is at 18:30.
T An hour and 50 minutes
T Two and a half hours from start to start
Q busy | do Jo and Ada both show up in my week | 2027-06-09,2027-06-10
T Yes / Jo’s at tennis tonight and Ada’s at book club tomorrow.
T They do, tonight and tomorrow
Q busy | when exactly is the plumber done and dusted | 2027-06-09
T 15:00 / That’s in 40 minutes.
T Three o’clock
Q busy | is it just me or is next week empty | 2027-06-14,2027-06-15,2027-06-16,2027-06-17,2027-06-18,2027-06-19,2027-06-20
T Nearly / There’s stand-up each morning, and the interview on Monday.
T It’s quiet, apart from stand-ups and Monday’s interview / You’re off to Keswick on Saturday.
Q leap | what's left of today after work | 2028-02-28
T The dentist and the pub quiz
T The dentist at half five, then the quiz from eight until half ten
T Dentist, quiz, and a present to buy
Q leap | any chance of an early night | 2028-02-28
T Not really / The quiz goes on until 22:30.
T Not before half ten
Q leap | do I have to go to work at all this week | 2028-02-28,2028-02-29,2028-03-01,2028-03-02,2028-03-03
T Yes, every day but tomorrow
T Four days of it / You’re off tomorrow for Whitby.
T Every day except Tuesday
Q leap | are the two trips this week back to back | 2028-02-29,2028-03-03
T No, Whitby’s tomorrow and Keswick’s on Friday
T No / There are two days between them.
Q leap | how long's the train ride on Friday | 2028-03-03
T Two and three quarter hours / 17:45 to 20:30.
T 2 hours 45 minutes
T Nearly three hours
Q leap | what's the gap between parents' evening and bedtime on wednesday | 2028-03-01
T You’re done at 18:20 / Nothing’s on after that.
T The whole evening from twenty past six
Q leap | it's been a week, what haven't I ticked off | 2028-02-28
T The deposit, the present, the vet and the car / The deposit is late.
T Four things / The deposit was for Saturday, the present’s for today, the vet’s for tomorrow and the car has no day.
Q leap | Ben turns what on Wednesday | Ben
T 58
T Fifty-eight / His birthday is 1 March.
Q leap | will anyone be in for the boiler man | 2028-03-02
T You’re at work then / The check is 12:00 to 13:00 on Thursday.
Q eve | how's tonight looking, late one | 2027-12-31
T Very / The party doesn’t finish until half past one.
T Yes, until 1:30
Q eve | do I get New Year's Day off | 2028-01-01
T Yes, there’s no work / You’ve brunch with Ada at eleven.
T Yes, and the Monday too
Q eve | have we long to wait for the train | 2027-12-31
T A little over three hours / It goes at 14:12.
T 3 hours and 12 minutes
T Three hours and a bit, though you leave at 13:35
Q eve | which of Ada and Ben has the next birthday | Ada,Ben
T Ben, tomorrow / Ada’s is today.
T Ada’s is today, and Ben’s is tomorrow
Q eve | the optician next week, which day was that | optician
T Thursday / 6 January at quarter past five.
T Thursday 6 January, 17:15
Q eve | what's my first week back like | 2028-01-03,2028-01-04,2028-01-05,2028-01-06,2028-01-07
T Work from Tuesday, piano on Wednesday and the optician on Thursday
T Monday’s off, then work every day / Piano’s on Wednesday evening and the optician’s on Thursday.
Q eve | so Sunday's a write off is it | 2028-01-02
T No, it’s free / You’re in Whitby with nothing planned.
Q eve | is there anything after piano on Wednesday | 2028-01-05
T No, that’s the last thing / It finishes at 18:45.
T Nothing, you’re done by quarter to seven
Q autumn | could we have people over on Tuesday night | 2027-11-02
T Yes, Tuesday’s clear
T You could, there’s nothing on all day
Q autumn | is there anything in the diary with Ben in it | Ben
T The fireworks on Friday / 18:30 at the Rec.
T Just the fireworks, and they’re on his birthday
Q autumn | what's the earliest I'm needed on Monday | 2027-11-01
T 9:20, for the vet
T Twenty past nine / That’s the vet.
Q autumn | does the train get in well before the museum opens up for us | 2027-10-31
T Yes, nearly three hours / You’re in at 07:10 and the museum’s at ten.
T Two hours and 50 minutes before
Q autumn | have I anything at all on Thursday | 2027-11-04
T Not a thing
T Nothing / You’re free all day.
T No, it’s empty
Q autumn | how many nights in a row am I out | 2027-10-30,2027-10-31,2027-11-01
T One / The party’s tonight, and there’s nothing tomorrow evening.
Q autumn | boots, when do they need doing by | boots
T Tomorrow / Clean the boots is for Sunday.
T By the end of Sunday
Q autumn | is choir practice straight after yoga | 2027-11-01
T It starts before yoga ends / They overlap by half an hour.
T No, it overlaps it
Q autumn | what's keeping me busy on Friday | 2027-11-05
T Only the fireworks, at half six
T Just fireworks with Ben / 18:30 until 21:00.
Q spring | anything I ought to have done that I haven't | 2027-03-27
T Renew the licence / It was for Thursday.
T The licence, it’s two days late
Q spring | how many things are left tonight | 2027-03-27
T Just your shift, after drinks
T One after this / Your night shift’s at ten.
Q spring | how's Friday for a day out | 2027-04-02
T Wide open / Nothing’s booked.
T Perfect, there’s nothing on
Q spring | am I seeing anyone this weekend | 2027-03-27,2027-03-28
T Ben now, and Ada tomorrow / Lunch with Ada is at one.
T You’re with Ben until half seven, and Ada’s tomorrow
Q spring | could I squeeze a lie down in between drinks and the shift | 2027-03-27
T Yes, two and a half hours of it
T Yes, drinks are over by half seven and you start at ten
Q spring | when does work let me go tomorrow morning | 2027-03-28
T Six o’clock / That’s the end of your night shift.
T 06:00, which will feel like five
Q spring | tyres, when were they for | tyres
T Wednesday / Order the tyres is for 31 March.
T This Wednesday, the 31st
Q spring | does anything stop me riding with Jo on Friday morning | 2027-04-02
T No, Friday’s clear
T Nothing at all
Q spring | which days next week have something on them | 2027-03-29,2027-03-30,2027-03-31,2027-04-01,2027-04-02,2027-04-03,2027-04-04
T Tuesday, Wednesday, Thursday and Saturday
T All but Monday, Friday and Sunday
T Four of them / Tuesday, Wednesday, Thursday and Saturday.
`;
/** Each question, with all that was said to it. */
export const BROKE: readonly Broke[] = asked.trim().split('\n').reduce<Broke[]>((all, l) => { if (l[0] === 'Q') { const [life, say, looks = '', is = 'other'] = l.slice(2).split(' | '); all.push({ q: { life: life!, say: say!, is, looks: looks.split(',').map((x) => x.trim()).filter(Boolean), has: [], not: [], title: '' } as unknown as Q, right: [], wrong: [] }); } else { const [title, says] = l.slice(2).split(' / '); all.at(-1)![l[0] === 'T' ? 'right' : 'wrong'].push({ title: title!.trim(), ...(says ? { says: says.trim() } : {}) }); } return all; }, []);
export type Shown = 'whole' | 'cut' | 'lost' | 'own';
const plain = (s: string): string => s.toLowerCase().replace(/[’']/g, '\'').replace(/[^a-z0-9':]+/g, ' ').trim();
/** Whether what somebody who answers well wrote is what's shown: all of it, without its second line, not at all, or InFlite's own page came first and nobody was asked. */
export async function shownOf(q: Q, a: { title: string; says?: string }): Promise<{ is: Shown; title: string; runs: number }> { const { ask } = await import('./kind-score.ts'), c = await ask({ ...q, ...a }, 'well'); return { is: !c.runs ? 'own' : !plain(c.title.split(' / ')[0]!).includes(plain(a.title)) ? 'lost' : a.says && !plain(c.text).includes(plain(a.says)) ? 'cut' : 'whole', title: c.title, runs: c.runs }; }
if (import.meta.main) {
  const [, , way = 'hold', part = ''] = process.argv, all = BROKE.filter((b) => b.q.say.includes(part)); if (way === 'hold') {
    const { heldTo } = await import('./claim-hold.ts'); let n = 0, m = 0, thrown = 0, through = 0; for (const { q, right, wrong } of all) { for (const a of right) { n++; const why = await heldTo(q, a); if (why?.length) { thrown++; console.log(`THROWN [${q.life}] ${q.say} → ${a.title} / ${a.says ?? ''}\n    ${why.join('\n    ')}`); } } for (const a of wrong) { m++; const why = await heldTo(q, a); if (!why?.length) { through++; console.log(`THROUGH${why ? '' : ' (not held)'} [${q.life}] ${q.say} → ${a.title} / ${a.says ?? ''}`); } } }
    console.log(`${thrown} right ones thrown away of ${n}, ${through} wrong ones let through of ${m}`);
  } else {
    const { FACTS } = await import('../src/screens/ask/next/facts-on.ts'), by: Record<string, number> = {}; for (const { q, right } of all) for (const a of right) { FACTS.on = true; const on = await shownOf(q, a); FACTS.on = false; const off = await shownOf(q, a); FACTS.on = true; const k = `${on.is} (off: ${off.is})`; by[k] = (by[k] ?? 0) + 1; if (on.is === 'lost' || on.is === 'cut' || way === 'all' || way === 'own' && on.is === 'own') console.log(`${k}${off.is === 'whole' && on.is !== 'whole' && on.is !== 'own' || off.is === 'cut' && on.is === 'lost' ? ' WORSE' : ''} ${on.runs} [${q.life}] ${q.say} → ${a.title} / ${a.says ?? ''}\n    ${on.title}`); }
    console.log(Object.entries(by).sort().map(([k, n]) => `${k}: ${n}`).join('\n'));
  } process.exit(0);
}
