// Untrusted output can select a label or a line. Never turn it into a URL,
// a record ID, a calendar time or a write command.
export const clean = (value, length=240) => typeof value==='string'
  ? value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim().slice(0,length) : '';
export function excerpt(value,limit) {
  const text=clean(value,limit+1);
  if(text.length<=limit)return text;
  const cut=text.slice(0,limit-1);
  return (cut.lastIndexOf(' ')>limit*.7?cut.slice(0,cut.lastIndexOf(' ')):cut)+'…';
}
export const categories = ['Work','Travel','Money','Fitness','Personal','Other'];
const rules = [
  /\b(?:project|work|meeting|minutes|agenda|presentation|client|proposal|report|brief|sprint|contract|deadline|pptx?)\b/i,
  /\b(?:travel|airport|boarding|holiday|train tickets?|hotel|booking|itinerary|flight|passport)\b/i,
  /\b(?:invoice|receipt|finance|money|budget|statement|bank|investment|payments?|expenses?|tax|payslip|payroll|insurance)\b/i,
  /\b(?:ride|race|workout|sport|training|fitness|route|cycling|cadence|marathon|intervals|gpx|tcx|fit|zwo)\b/i,
  /\b(?:personal|family|friends|birthday|shopping|grocery|groceries|recipe|home|diary|journal|wedding)\b/i
];
export function classify(title) {
  const text=clean(title).replace(/[_-]/g,' ');
  const match=rules.findIndex(r=>r.test(text));
  return categories[match<0?5:match];
}
export function applyLabels(items, answer) {
  const codes=String(answer||'').trim().toUpperCase().replace(/[, \n]/g,'');
  if (!/^[A-F]+$/.test(codes) || codes.length!==items.length) return null;
  return items.map((item,i)=>({...item,category:categories[codes.charCodeAt(i)-65]}));
}
const promise=/\b(?:i|we)(?:['’]ll| will| promise to| am going to| are going to)\b(?! (?:not|never)\b)|\b(?:agreed to|committed to|will send|will confirm)\b/i;
const ask=/\?|\b(?:please|can you|could you|would you|let me know|follow up|need to|due|deadline|by (?:tomorrow|tonight|[a-z]+day))\b/i;
const due=/\b(?:(?:due|before|by|on|until)\s+)?(?:(?:this |next )?(?:mon|tues|wednes|thurs|fri|satur|sun)day|today|tonight|tomorrow|\d{1,2}(?:st|nd|rd|th)? (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|\d{4}-\d\d-\d\d)(?: (?:at )?\d{1,2}(?::\d\d)?(?:am|pm)?)?\b/i;
export function extracts(rows) {
  return rows.flatMap((row,index)=>clean(row.text,1100).split(/(?<=[.!?])\s+/).flatMap(line=>{
    const kind=line.includes('?')?'Follow-up':promise.test(line)?'Commitment':ask.test(line)?'Follow-up':due.test(line)?'Date mentioned':'';
    if (!kind) return [];
    return [{index,kind,line:excerpt(line,260),when:line.match(due)?.[0]||line.match(/\b(?:by|at|before) (?:[0-2]?\d:\d\d|\d{1,2}\s?[ap]m)\b/i)?.[0]||''}];
  })).slice(0,12);
}
// A summary is an extract, always linked back to the exact source preview.
// Bound both the number of inputs and the text passed into the model.
export function candidates(rows) {
  const lines=rows.map((r,index)=>clean(r.text,1040).split(/(?<=[.!?])\s+/).filter(Boolean).map(line=>({index,line})));
  const choices=[];
  for (let n=0;n<12 && choices.length<12;n++) for(const source of lines) {
    if(source[n] && choices.length<12)choices.push(source[n]);
  }
  const limit=Math.min(280,Math.floor(1200/(choices.length||1))-1);
  return choices.map(({index,line})=>({index,line:excerpt(line,limit)}));
}
export function highlights(choices,selection) {
  const indices=new Set();
  if (/^[A-L]{1,3}$/.test(selection||'')) for(const letter of selection) {
    const index=letter.charCodeAt(0)-65;
    if (index<choices.length)indices.add(index);
  }
  return choices.map((v,i)=>({...v,i,score:
    (/\b(?:cancelled|canceled|correction|postponed|rescheduled|no longer)\b/i.test(v.line)?5:0)+
    (ask.test(v.line)||promise.test(v.line)?2:0)+(due.test(v.line)?1:0)+(indices.has(i)?1:0)
  })).sort((a,b)=>b.score-a.score).slice(0,3).sort((a,b)=>a.index-b.index||a.i-b.i);
}
export function dateKey(value) {
  const d=new Date(value);
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
export function rideDates(now=new Date()) {
  return Array.from({length:7},(_,i)=>dateKey(new Date(now.getFullYear(),now.getMonth(),now.getDate()+i)));
}
export function mentionedDay(text,now=new Date()) {
  const days=rideDates(now);
  const found=clean(text,1100).match(due)?.[0]?.toLowerCase() || '';
  if (/tomorrow/.test(found)) return days[1];
  if (/tonight|today/.test(found)) return days[0];
  return days.find((day,i)=>{
    const d=new Date(day+'T12:00:00');
    const short=d.toLocaleString('en-GB',{month:'short'}).toLowerCase();
    const pretty=found.replace(/(\d)(?:st|nd|rd|th)\b/g,'$1');
    if(found.includes(day))return true;
    const fields=pretty.match(/\b(\d{1,2}) ([a-z]{3})[a-z]*\b/);
    if(fields && +fields[1]===d.getDate() && fields[2]===short && !/\b\d{4}\b/.test(text))return true;
    return (i>0 || !found.includes('next ')) && found.includes(d.toLocaleString('en-GB',{weekday:'long'}).toLowerCase());
  });
}
export function suggestedDay(text,now=new Date()) {
  return mentionedDay(text,now) || (due.test(text)?'':rideDates(now)[1]);
}
// Missing and ambiguous times stay empty. The user chooses the start time.
export function suggestedTime(text) {
  const m=clean(text,300).match(/\b(\d{1,2})(?::([0-5]\d)\s*([ap]m)?|\s*([ap]m))\b/i);
  if(!m)return '';
  const period=m[3]||m[4],hour=+m[1];
  if (hour>23 || period && (!hour||hour>12)) return '';
  return String(period?hour%12+(/^p/i.test(period)?12:0):hour).padStart(2,'0')+':'+(m[2]||'00');
}
export function rangeFor(date) {
  const start=new Date(date+'T00:00:00'),end=new Date(start);
  end.setDate(end.getDate()+1);
  return {date,from:+start,to:+end};
}
export function recommendations(fit,date) {
  if (fit?.day!==date || fit.state!=='ready') return 'No training plan available for this date. Choose an easy pace if you ride.';
  if (fit.kind==='done') return 'Workout completed. Check recovery before adding another ride.';
  if (fit.kind==='rest' || fit.trend?.high && fit.trend.rising) return 'Prioritise recovery. Keep this as a rest day or move the ride.';
  if (fit.kind==='session' && fit.sport!=='ride') return 'Another workout is planned. Review Fitness before adding a ride.';
  if (fit.kind==='session') return (fit.hard?'Hard session':'Planned session')+' · '+clean(fit.session?.name,80)+(fit.session?.secs?' · '+Math.round(fit.session.secs/60)+' min':'');
  return 'No cycling intensity prescribed. Check Fitness before committing.';
}
