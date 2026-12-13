export const localDay=(v=new Date())=>{const d=new Date(v);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
export const addDays=(s,n)=>{const d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return localDay(d)};
export const localInput=ms=>{const d=new Date(ms);return localDay(d)+'T'+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
export function parseLocal(s){const d=new Date(s);if(!Number.isFinite(+d)||localInput(+d)!==s)throw Error('This local time does not exist. Choose another time.');return +d}
export const zone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
export const eventDay=v=>v.allDay?v.startDate:localDay(v.start);
export function overlaps(v,first,last){return v.allDay?v.startDate<last&&v.endDate>first:v.start<new Date(last+'T00:00:00').getTime()&&v.end>new Date(first+'T00:00:00').getTime()}
export const finalInstant=Date.UTC(2100,0,1);
export const firstCalendarDay=localDay(0),lastCalendarDay=localDay(finalInstant-1);
export function rangeTimes([first,last]){
 return {from:Math.max(0,new Date(first+'T00:00:00').getTime()),to:Math.min(finalInstant,new Date(last+'T00:00:00').getTime())};
}
export function validCalendarDay(value){
 return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&value>=firstCalendarDay&&value<=lastCalendarDay&&localDay(value+'T12:00:00')===value;
}
export function checkEventRange(event){
 if(event.allDay){
  const days=(Date.parse(event.endDate)-Date.parse(event.startDate))/864e5;
  if(!Number.isFinite(days)||days<1||days>366)throw Error('Choose an all-day event lasting between 1 and 366 days.');
 }else{
  const {start,end}=event;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end>finalInstant)throw Error('Choose event times between 1970 and 2100.');
  if(end<=start||end-start>31*864e5)throw Error('Choose an end time after the start, within 31 days.');
 }
}
export function when(v){return v.allDay?'All day'+(v.endDate>addDays(v.startDate,1)?' · through '+new Date(addDays(v.endDate,-1)+'T12:00:00').toLocaleDateString(): ''):new Date(v.start).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})+' – '+new Date(v.end).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}
export function pathOf(r) {
 if (['calendar','notes','people'].includes(r.app)) return `/${r.app}/#item=${r.id}`;
 if (r.app==='mail') return r.id ? '/mail/#thread='+r.id : '/mail/';
 if (r.app==='chats') return r.id ? '/chats/#open='+r.id : '/chats/';
 if (r.app==='fitness') {
  if (/^\d{4}-\d{2}-\d{2}$/.test(r.id||'')) return '/fitness/#day='+r.id;
  if (/^r-[\w-]{8,64}$/.test(r.id||'')) return '/fitness/#routes';
 }
 return `/${r.app}/`;
}

export function checklistState(note) {
 const total=note.checklist?.length ?? note.checkCount ?? 0;
 const done=note.checklist?.filter(item=>item.done).length ?? note.doneCount ?? 0;
 return {total,done,remaining:total-done};
}

// Same-value suggestions only. A family can legitimately share a number.
export function matchingContacts(rows) {
 const keys=new Map(),matches=new Map();
 for(const row of rows) {
  if(row.chatOnly)continue;
  const email=row.email?.trim().toLowerCase(), phone=row.phone?.replace(/[\s().-]/g,'');
  for(const [field,value] of [['email',email],['phone',/^\+?\d{7,15}$/.test(phone)&&phone]]){
   if(!value)continue;
   const key=field+':'+value,prior=keys.get(key);
   if(!prior){keys.set(key,row);continue}
   if(prior.id===row.id)continue;
   for(const person of [prior,row]){
    if(!matches.has(person.id))matches.set(person.id,new Set());
    matches.get(person.id).add(person[field]);
   }
  }
 }
 return matches;
}

export function monthStep(day,n){
 const d=new Date(day+'T12:00:00'), wanted=d.getDate();
 d.setDate(1);d.setMonth(d.getMonth()+n+1);d.setDate(0);
 d.setDate(Math.min(wanted,d.getDate()));
 return localDay(d);
}

// The editor keeps in-progress date fields as local strings. Project them for
// the agenda without changing the draft or a saved record it was based on.
export function calendarDraft(v){
 if(!v.formDraft)return v;
 if(v.allDay){
  if(!validCalendarDay(v.firstDay))return v;
  const last=validCalendarDay(v.lastDay)&&v.lastDay>=v.firstDay?v.lastDay:v.firstDay;
  return {...v,startDate:v.firstDay,endDate:addDays(last,1)};
 }
 const start=Date.parse(v.startLocal),end=Date.parse(v.endLocal);
 if(!Number.isFinite(start))return v;
 return {...v,start,end:end>start?end:start+1};
}

// Treat intervals as half-open. Reminders and expected arrivals are points,
// while a dated booking or a timed workout actually occupies the calendar.
const timed=v=>!v.allDay && Number.isFinite(v.start) && Number.isFinite(v.end) &&
 v.end>v.start && !['reminders','chats'].includes(v.source?.app);
export function overlappingEvents(rows){
 const ids=new Set();
 let longest;
 for(const row of rows.filter(timed).sort((a,b)=>a.start-b.start)){
  if(longest && row.start<longest.end){ids.add(row.id);ids.add(longest.id)}
  if(!longest||row.end>longest.end)longest=row;
 }
 return ids;
}
export function timeOptions(rows,day,minutes,now=Date.now()){
 if(!validCalendarDay(day)||![30,60,90].includes(minutes))return [];
 const quarter=15*60000,length=minutes*60000;
 const open=new Date(day+'T08:00:00').getTime(),close=Math.min(finalInstant,new Date(day+'T18:00:00').getTime());
 const upcoming=Math.max(open,now,0),options=[];
 const busy=rows.filter(timed).sort((a,b)=>a.start-b.start);
 let start=open+Math.ceil((upcoming-open)/quarter)*quarter;
 // One suggestion per gap, with several choices for a long free stretch.
 for(const event of [...busy,{start:close,end:close}]){
  if(event.end<=start)continue;
  const until=Math.min(event.start,close);
  for(let t=start;t+length<=until;t+=2*3600000)
   options.push({start:t,end:t+length});
  start=Math.max(start,open+Math.ceil((event.end-open)/quarter)*quarter);
  if(start+length>close)break;
 }
 return options;
}
