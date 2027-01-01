// Questions people might put to Ask about their days, in as many voices as could be thought of, over three made-up lives: what each is really after, and what a right page has on it. They were written before the way in was built
// (`FIRST`) and after it worked (`LATER`), to see how many it takes, turns away and gets wrong. Nobody in any of them is real.
import type { Item } from '@inflite/contract';
import type { Life } from './day-world.ts';
const W = await import('./day-world.ts'), { event, whole, session, todo, person } = W;

/* ---- three lives ---- */
const ada = person('Ada Lind', '1991-03-21', 'ada@example.org'), ben = person('Ben Nolan', '1988-07-04'), jo = person('Jo Reyes', '--11-30');
const PIP: Item[] = [ada, ben, jo, event('Team stand-up', '2027-03-10', '09:30', '09:45'), event('Haircut', '2027-03-10', '17:15', '17:45', { location: 'Mill Lane' }), event('Vet for Biscuit', '2027-03-11', '16:20', '16:50', { location: 'Harbour Vets, Whitby' }), event('Parents’ evening', '2027-03-11', '18:00', '19:30', { location: 'St Anne’s School' }), event('Choir practice', '2027-03-12', '19:30', '21:00'),
  session('Easy run', '2027-03-13', '08:00', 45, 'run'), event('Lunch with Ada', '2027-03-13', '12:30', '14:00', { location: 'The Anchor, Whitby', people: [ada.id] }), event('Bike service', '2027-03-15', '09:00', null, { location: 'Northside Cycles' }), whole('Keswick weekend', '2027-03-19', '2027-03-21'), event('Fells Century', '2027-04-25', '07:00', '15:00'), todo('Book the ferry', '2027-03-12'), todo('Return the library books', '2027-03-08'), todo('Call the plumber')];
const ada2 = person('Ada Lind', '1985-12-01'), ben2 = person('Ben Nolan'), jo2 = person('Jo Reyes', '1990-06-23');
const SUN: Item[] = [ada2, ben2, jo2, event('Barbecue at Ben’s', '2027-06-20', '17:00', '21:00', { people: [ben2.id] }), event('Physio', '2027-06-21', '08:40', '09:10', { location: 'Riverside Clinic' }), event('Interview', '2027-06-22', '11:00', '12:15', { location: 'Harbour House', way: 25 }), event('Book club', '2027-06-23', '19:00', '21:00', { people: [jo2.id, ada2.id] }), event('Late shift', '2027-06-25', '22:00', '06:00'), session('Long ride', '2027-06-27', '09:00', 240), event('Physio', '2027-06-28', '08:40', '09:10', { location: 'Riverside Clinic' }), whole('Holiday in Whitby', '2027-07-03', '2027-07-10'), todo('Paint the fence', '2027-06-22'), todo('Ring Jo', '2027-06-19')];
const QUIET: Item[] = [person('Ada Lind'), event('Dentist', '2027-11-02', '09:00', '09:40'), event('Yoga', '2027-11-03', '18:30', '19:30', { location: 'Village hall' })];
export const LIVES: Record<string, Life> = { pip: { today: '2027-03-10', now: '08:30', things: PIP }, sun: { today: '2027-06-20', now: '14:10', things: SUN }, quiet: { today: '2027-11-01', now: '20:45', things: QUIET } };

/* ---- what's asked ---- */
/** `is`: the sort that whoever knows would say it is. `old`: it's none of these, and goes the way it always has. `does`: they want something done. `has`: what a right page has on it, and `not`: what it mustn't. */
export interface Q { life: string; is: string; say: string; has: RegExp[]; not: RegExp[] }
/** A line of them: the sort | what's said => what's there; and more; !and not this */
const read = (life: string, text: string): Q[] => text.trim().split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('//')).map((l) => { const [a, b = ''] = l.split(/ =>(?: |$)/), cut = a!.indexOf('|'), bits = b.split(';').map((x) => x.trim()).filter(Boolean); return { life, is: a!.slice(0, cut).trim(), say: a!.slice(cut + 1).trim(), has: bits.filter((x) => !x.startsWith('!')).map((x) => new RegExp(x, 'i')), not: bits.filter((x) => x.startsWith('!')).map((x) => new RegExp(x.slice(1), 'i')) }; });

/** Written before any of it was built. */
export const FIRST: Q[] = [...read('pip', `
when | hiya when's Biscuit's vet again => tomorrow; 16:20
when | what time am i at the vets tomorrow => 16:20
when | whats the time of parents evening => 18:00
when | Parents' evening: what time does it kick off? => 18:00
when | remind me what time choir is => 19:30
when | which day's the bike service => Monday; !tuesday
when | is it monday the bike goes in for its service? => Monday; 9:00; !\\b(?:yes|no)\\b
when | when do i have the haircutt => 17:15
when | When does the vet appointment finish? => 16:50
when | what time will choir be done => 21:00
when | when am I off to Keswick => 19 March
when | Any idea when the Fells Century is? => 25 April
when | fells century date? => 25 April
when | when's stand up => 9:30
when | Morning! When is it I'm getting my hair cut? => 17:15
when | the vet, is that tomorrow or friday => tomorrow; 16:20
when | wen is the vet => 16:20
when | When are Ada and I having lunch? => Saturday; 12:30
when | could you let me know when choir practise starts pls => 19:30
when | parents evening tomorrow, what time => 18:00
where | where am i meeting ada on saturday => Anchor
where | whereabouts is the vet => Harbour Vets
where | Hello! Could you tell me where the haircut is please? => Mill Lane
where | what's the address for lunch on saturday => Anchor
where | where've I got to be for parents evening => St Anne
where | where is choir => Choir; Friday
where | Where do I take the bike on Monday for the service? => Northside Cycles
where | which school is parents' evening at => St Anne
long | how long's the vet => 30 minutes
long | how long will lunch with ada go on for => 90 minutes
long | how many hours is choir => 90 minutes
long | is the haircut a long one? => 30 minutes; !\\b(?:yes|no)\\b
long | length of easy run? => 45 minutes
long | how many nights are we in keswick => 3 days|21 March
long | How long does parents evening last => 90 minutes
who | who am I having lunch with saturday => Ada
who | who's at lunch on sat => Ada
who | who else is coming to lunch on saturday => Ada
until | how long till my haircut => 8 hours 45
until | how many sleeps till keswick => 9 days
until | is it long until the fells century => 46 days
until | how far off is choir => 2 days
until | days to go before keswick weekend? => 9 days
until | how soon is the bike service => 5 days
until | countdown to fells century => 46 days
leave | when should i set off for the vets => 16:20
leave | what time do we need to be out the door for parents evening => 18:00
leave | When do I have to leave for my haircut? => 17:15
day | whats happening tomorow => Vet; Parents
day | Thursday? => Vet; Parents
day | what does saturday look like for me => Easy run; Lunch
day | talk me through friday => Choir
day | how's monday shaping up => Bike service
day | what am I up to on the 13th => Lunch; Easy run
day | Have I got much on tomorrow? => Vet; Parents
day | whats in the diary for fri => Choir
day | is sunday empty => Sunday; Nothing|yours
day | am i doing anything sunday morning? => Sunday morning
day | give me a rundown of this weekend => Easy run; Lunch
day | what's left today => Haircut
day | anything tonight? => Haircut
day | Wat have i got on thurday => Vet; Parents
day | So what's the plan for Saturday then? => Easy run; Lunch
day | tomorrow's plans please => Vet; Parents
day | what time do i finish tomorrow => 19:30
day | when do i start tomorrow => 16:20
day | whats on next monday => Bike service
day | Is there owt on Friday night? => Choir
day | What have we got going on over the weekend => Easy run; Lunch
free | am i about on friday afternoon => Friday afternoon; !\\bno\\b
free | could i do friday lunchtime => 19:30|Choir; !\\byes, at\\b
free | do I have any gaps tomorrow => 16:20
free | is saturday morning free or have i got something => 8:45|8:00
free | am i around tomorrow evening => 18:00|Parents
free | have i got space on sunday => Sunday
free | would tuesday work for me => Tuesday
free | im free monday arent i => 9:00|Bike service
free | Am I free Thursday at 5? => free; !taken
free | whens my next free evening => Haircut|free|evening
free | am i available sunday afternoon => Sunday afternoon
free | what time am I free from tomorrow => 19:30
todo | what jobs are outstanding => library; ferry
todo | have i got anything to get done by friday => ferry
todo | what've i still got to do => library; ferry; plumber
todo | is there anything i'm behind on => library
todo | did i return the library books => library books
todo | when do i need to call the plumber => plumber
todo | when was the ferry supposed to be booked by => ferry; Friday
todo | whats on my to do list => library; ferry; plumber
age | what age is ada => 35
age | how old's ben => 38
age | ada's bday? => 21 March
age | when was ben born => 4 July
age | when is it Jo's birthday => 30 November
age | how old is ada turning this year => 36
age | is it ada's birthday soon => 21 March
age | how long till ada's birthday => 11 days
age | Ben's birthday is when? => 4 July
with | when do I next see Ada => Saturday; 12:30
with | am i seeing ada this week => Saturday; Lunch
with | next time im with ada? => Saturday
with | have I got anything booked in with Ada => Lunch; Saturday
with | do i see ada at all this month => Lunch; Saturday
two | whats first, the vet or parents evening => Vet; 16:20; 18:00
two | does the vet clash with parents evening? => 16:20; 18:00; !\\byes\\b
two | have i got time between the vet and parents evening => 70 minutes
two | how long after the run is lunch => 3 hours 45|12:30
two | gap between choir and the run => Friday; Saturday
two | is choir before or after the keswick weekend => Friday; 19 March
two | which is sooner the bike service or the fells century => Monday; 25 April
two | vet and parents evening same day? => tomorrow
two | When's choir and when's the bike service? => 19:30; 9:00
fits | could i squeeze a 2 hour ride in on friday => Friday
fits | is there room for an hour's run on sunday => Sunday
fits | would a 40 minute swim fit before the vet tomorrow => 16:20|tomorrow
fits | got time for a quick walk before my haircut? => 17:15
next | whats up next => stand-up
next | what's the next thing I've got => stand-up
next | what's after stand-up => Haircut
next | where do i need to be next => stand-up
whole | When's the vet and where is it? => 16:20; Harbour Vets
whole | where's lunch saturday and what time do i need to be there => Anchor; 12:30
whole | who's coming to lunch on saturday and how long is it => Ada; 90 minutes
whole | what time is parents evening and when does it end => 18:00; 19:30
old | any email from ada about saturday
old | what did ben's last email say
old | how much did i spend on tuesday
old | when's the gas bill due
old | is it going to be dry on saturday
old | whats the weather doing tomorrow
old | do i need a coat tomorrow
old | how far did i run last week
old | what's my ftp
old | how was my last ride
old | how do you boil an egg
old | who painted the mona lisa
old | what's the best way to keep a dog calm at the vet
old | how long does a haircut usually take to grow out
old | my back is killing me
old | i'm shattered, should i skip the run
old | write a thank you note to ada for lunch
old | draft an email to ben about thursday
old | what's the capital of norway
old | Did the vet send an invoice?
old | how much does choir cost
old | what should I wear to parents evening
does | add dentist friday at 3
does | move the vet to 5
does | can you push choir back an hour
does | tick off the library books
does | cancel the bike service
does | tell ada i'll be late on saturday
does | put a swim in on sunday at 9
does | remind me to call the plumber tomorrow
does | could you book me a table for two on friday at 7
does | lunch with Ben Tuesday 1pm
does | swap the run and choir
does | I've returned the library books
`), ...read('sun', `
when | what time's the bbq at bens => 17:00
when | When's my interview then? => Tuesday; 11:00
when | when is the next physio => tomorrow; 8:40
when | physio times? => 8:40
when | when do i finish my late shift => 6:00
when | when do we get back from whitby => 10 July|3 July
when | what date do we go on holiday => 3 July
when | bookclub when => Wednesday; 19:00
where | where is my interveiw being held => Harbour House
where | Where's physio tomorrow? => Riverside Clinic
who | who's going to book club => Jo; Ada
who | whos at the barbecue => Ben
long | how long am i on shift friday => 8 hours
long | what's the length of the long ride => 4 hours
until | how long have i got till the interview => 2 days
until | how long before we go on holiday => 13 days
leave | what time should i get going for the interview => 10:35
leave | When must we leave for the interview => 10:35
day | owt on later => Barbecue
day | what am i doing tonight => Barbecue
day | what've I got monday => Physio
day | hows my week looking => Physio|Interview|Barbecue
day | Anything in the calendar for Tuesday? => Interview
day | what's the 26th like => shift|26 June|Saturday
day | wot am i doin on wensday => Book club
free | Is there a free evening this week => Barbecue|free
free | can I make it to something at 6pm on wednesday => Wednesday; 19:00
free | Am I free on Tuesday afternoon? => 12:15|yes
todo | what's late => Ring Jo
todo | is the fence due soon => fence; Tuesday
age | jo's how old now => 36
age | how old will jo be this week => 37
with | when will I see Jo => Wednesday; 19:00
with | what am I doing with Ben => Barbecue
two | is the interview before book club => Tuesday; Wednesday; !\\bno\\b
two | physio then interview - how many days apart => 1 day
two | does book club overlap with the interview => Tuesday; Wednesday; !\\byes\\b
old | do i owe ben anything
old | will it be nice for the barbecue
old | what can i cook for a barbecue for eight
old | how do i prepare for an interview
old | has ada replied about book club
does | move physio to wednesday at ten
does | invite Ada to the barbecue
does | put sun cream on the packing list
`), ...read('quiet', `
when | what time's the dentist => 9:00
when | dentists tomorrow what time => 9:00
where | is there an address for the dentist => dentist; tomorrow
where | yoga - where is it => Village hall
until | how long until yoga => 2 days
day | what's going on tomorrow => Dentist
day | am i busy thursday => Thursday
day | got anything on thurs? => Thursday
day | Evening! What does tomorrow hold? => Dentist
next | what is coming up next for me => Dentist
free | tuesday any good? => Dentist|9:00
free | is the whole of thursday clear => Thursday
todo | any to-dos => Nothing to do
age | how old is ada => birthday isn’t here
with | when am i next with ada => Ada
when | when is the optician => 
old | what is yoga good for
old | why do dentists say you should floss
does | cancel yoga
`)];

const wren = person('Wren Tallis', '1979-02-17'), cal = person('Callum Frost', '2001-10-05'), will = person('Will Marsh', '1994-08-22');
const BUSY: Item[] = [wren, cal, will, event('Piano lesson', '2027-10-04', '16:00', '16:45', { location: '12 Orchard Row' }), event('Swimming gala', '2027-10-05', '10:00', '13:00', { location: 'Northside Baths' }), event('Project review', '2027-10-05', '12:30', '13:30', { people: [wren.id] }), event('Curry night', '2027-10-07', '19:30', '22:00', { location: 'Saffron House', people: [will.id, cal.id] }), event('Boiler inspection', '2027-10-08', '08:00', '12:00'), whole('Half term', '2027-10-25', '2027-10-29'), event('Flight to Lisbon', '2027-10-23', '06:55', '09:50', { location: 'Leeds Bradford Airport' }), session('Tempo run', '2027-10-06', '07:00', 50, 'run'), todo('Renew passport', '2027-10-08'), todo('Order the cake', '2027-10-03')];
LIVES.busy = { today: '2027-10-04', now: '11:20', things: BUSY };

/** Written once it worked, before any of them had been tried: 49 of 57 were right with a right model that first time, and 48 with none. What was expected of four was put right after: three had been given nothing to hold them to, and “Tomorrow” is as good as the date. */
export const LATER: Q[] = read('busy', `
when | piano lessons at what time today?? => 16:00
when | need to know when the boiler man is coming for the inspection => Friday; 8:00
when | Hey there, what day's curry night fall on? => Thursday
when | wat time duz the gala start => 10:00
when | flight to lisbon - when do we take off => 23 October; 6:55
when | When's half term begin this year => 25 October
when | is the project reveiw in the morning or afternoon => 12:30
when | what time's Callum's curry thing => Thursday; 19:30
when | and the piano lesson ends at? => 16:45
where | which restaurant for curry night => Saffron House
where | wheres the swimming gala on => Northside Baths
where | what airport do i fly to lisbon from => Leeds Bradford
where | Remind me where piano is => Orchard Row
long | hw long is the boiler inspection => 4 hours
long | will the gala take all day => 10:00; 13:00; !\\b(?:yes|no)\\b
long | duration of the flight? => 2 hours 55
who | who've I got for the project review => Wren
who | is callum coming to curry night => Callum; Thursday
until | how long now until lisbon => 19 days
until | weeks till half term? => 21 days|3 weeks
until | is the boiler inspection coming up soon => 4 days
leave | latest i can leave for the airport? => Lisbon; 6:55
day | what's tuesday got in store => gala; review
day | run me through my day tomorrow => gala; review
day | anything happening thurs night => Curry
day | wednesday? => Tempo run
day | i forget, what was on for friday => Boiler
day | is tomorrow a busy one => gala; review
day | what does the rest of today look like => Piano
day | hmm what am i supposed to be doing at the weekend => weekend|Nothing|All of it’s free
free | any chance im free wednesday lunchtime => Tempo|free
free | have we got anything clashing with 11am on tuesday => gala
free | is friday afternoon taken => Friday afternoon|12:00
free | am i tied up this evening => evening
free | when am I next clear for a couple of hours => free
todo | has the passport been renewed yet => passport; still to do|Friday
todo | cake ordered? => cake
todo | whats overdue => cake
todo | what should have been done by now => cake
age | what's wren's age => 48
age | is will turning 34 next => 33; 22 August
age | When does Callum have his birthday? => 5 October|tomorrow
age | how many years old is callum => 25
with | when's my next thing with wren => tomorrow|review
with | got owt on with Will? => Curry; Thursday
with | wrens next meeting with me => review
two | do the gala and the project review overlap => same time|12:30; 13:00
two | does curry night come before the boiler inspection => Thursday; Friday
two | gala or piano lesson, which comes first => Piano
two | how much time is there between the flight and half term => 2 days
fits | could a 90 minute bike ride go in on wednesday afternoon => Wednesday
fits | room for a swim friday? => Friday
next | what am I doing after this => Piano
next | whats my next appointment => Piano
whole | what time and where is the piano lesson => 16:00; Orchard Row
whole | gala: where, when, how long? => Northside; 10:00; 3 hours
old | when is the plumber coming
old | how do i get wren to reply to me
old | what's a good cake for a birthday
old | how high is mount everest
old | did callum text back
old | whats the exchange rate for lisbon
old | how many miles have i done this month
old | is the flight delayed
old | can you recommend a curry house
old | teach me piano
does | shift curry night to saturday
does | please take the boiler inspection off my calendar
does | text will about thursday
does | order cake tomorrow at noon
does | let wren know im running late
does | make the tempo run 30 minutes
does | swap piano to wednesday please
does | i've ordered the cake
`);

const nia = person('Nia Okell', '1990-09-09'), tom = person('Tom Brisk', '1972-04-30');
const NEWS: Item[] = [nia, tom, event('Optician', '2027-04-20', '14:15', '14:45', { location: 'Specs on Castle Street' }), event('Staff meeting', '2027-04-20', '09:00', '10:30'), event('Dinner with Nia', '2027-04-21', '19:00', '21:30', { location: 'The Old Bakery', people: [nia.id] }), event('Football training', '2027-04-22', '18:00', '19:15', { location: 'Top Field' }), event('Car MOT', '2027-04-23', '08:30', '09:30', { location: 'Northside Garage' }), event('Concert', '2027-04-24', '20:00', '23:00', { location: 'Town Hall', people: [tom.id] }), whole('Camping in Keswick', '2027-04-30', '2027-05-03'), todo('Pay the window cleaner', '2027-04-22'), todo('Post the parcel', '2027-04-18')];
LIVES.news = { today: '2027-04-20', now: '07:50', things: NEWS };
/** Written last of all, and scored before anything was changed for it: that first score is how it does with what nobody had in mind (32 of the 41 with a right model, 33 with none). Two of what was expected were put right after, as the page was: “Nothing on Saturday morning” is that it's empty. */
export const LAST: Q[] = read('news', `
when | Optitian today - what time again? => 14:15
when | tell me the time of my staff meeting => 9:00
when | has the concert got a start time => 20:00
when | I can't remember when the car's MOT is => 23 April|Friday; 8:30
when | when r we goin camping => 30 April
when | football trainings on which evening => Thursday; 18:00
where | concert venue? => Town Hall
where | where do i take the car on friday => Northside Garage
where | where's dinner tomorrow => Old Bakery
where | what street is the optician on => Castle Street
long | how many hours is the concert => 3 hours
long | how many days are we camping for => 30 April; 3 May
long | is football training more than an hour => 18:00; 19:15
who | who's coming to the concert with me => Tom
who | whos dinner with tomorrow => Nia
until | is it long till we go to keswick => 10 days|week
until | how many hours have i got before the optician => 6 hours
until | days to go to the concert => 4 days
day | whats the day looking like => meeting; Optician
day | tomorow? => Dinner
day | anything in the diary for thursday evening => Football
day | do I have to be anywhere on friday => MOT
day | plans for the weekend pls => Concert
free | is saturday morning empty => free|nothing|clear
free | can i do lunch on wednesday => Dinner|free
free | I'm free at 3 today right? => free|Optician
free | whens my next free evening => free|yours
todo | what do i still need to get done => window cleaner; parcel
todo | have i posted the parcel => parcel
todo | did the window cleaner get paid => window cleaner
age | nias birthday => 9 September
age | How old will Tom be next birthday? => 55
age | tom's birthday coming up? => 30 April
with | when do i see tom next => Saturday; Concert
with | am i meeting nia tomorow => Dinner; 19:00
two | which comes first, optician or staff meeting => Staff meeting
two | have i got time between the staff meeting and the optician => 10:30|9:00; 14:15
two | concert and camping, same week? => Saturday; 30 April
fits | could an hour's swim go in tomorrow morning => tomorrow
next | where am i supposed to be first => Staff meeting
whole | optician: when, where, how long => 14:15; Castle Street; 30 minutes
old | whats the weather like for camping
old | how do i fix a puncture
old | anything from nia in my inbox
old | what shall i wear to the concert
old | how much was the last mot
old | how fast was my last run
old | im full of cold
old | write a card for tom's birthday
does | put the concert back to nine
does | bin the staff meeting
does | let nia know i'll be ten minutes late
does | dentist thurs 2.30
does | note that the parcel's been posted
does | could you shift football to friday
does | book the optician for next week
`);

/* ---- whoever's in the model's place ---- */
/** What a model that knows would say, of what it's given to pick from: the sort by its name, or whichever does for it. */
const NEAR: Record<string, string[]> = { whole: ['all', 'when'], when: ['seen'], where: ['seen'], two: ['two', 'between'], age: ['age'], with: ['seen', 'when'], next: ['next', 'all'], does: ['other'], old: ['other'] };
export const knows = (q: Q, of: readonly string[]): string => [q.is, ...NEAR[q.is] ?? []].find((x) => of.includes(x)) ?? 'other';
