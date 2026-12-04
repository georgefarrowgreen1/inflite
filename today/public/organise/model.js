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
