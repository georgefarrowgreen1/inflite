// Interpret a narrow set of search phrases before dispatch. A scoped query
// (especially one containing a sender's address) only goes to that provider.
const scopes = {
  notes:'notes', contacts:'people', people:'people', files:'files', documents:'files',
  email:'mail', emails:'mail', mail:'mail', messages:'chats', chats:'chats',
  workouts:'fitness', activities:'fitness', rides:'fitness', fitness:'fitness',
  calendar:'calendar', events:'calendar', meetings:'calendar', reminders:'reminders',
  weather:'weather', markets:'markets', hive:'hive', conversations:'hive'
};
export function interpretSearch(input, now = new Date()) {
  const text = input.trim().replace(/\s+/g,' ').replace(/^(?:find|search(?: for)?|show(?: me)?|look up) (?:my |the )?/i,'').replace(/^my /i,'');
  let m = /^(?:(unread|flagged|starred) )?(?:emails?|mail)(?: from (.+?))?(?: with (pdfs?|attachments?))?$/i.exec(text);
  if (m && (m[1] || m[2] || m[3])) {
    const q = [m[1] && (/unread/i.test(m[1])?'is:unread':'is:flagged'),
      m[2] && 'from:"'+m[2].replace(/["\\]/g,'')+'"',
      m[3] && (/pdf/i.test(m[3])?'has:pdf':'has:attachment')].filter(Boolean).join(' ');
    return {app:'mail',q};
  }
  m = /^(?:(?:what[’']?s|what is) on (?:my )?)?(?:(?:events|meetings|calendar|agenda)(?: for)? )?(today|tomorrow|this week|next week)(?:[’']s)?(?: (?:events|meetings|calendar|agenda))?\??$/i.exec(text);
  if (m && /calendar|events|meetings|agenda|what/i.test(text)) {
    const key=m[1].toLowerCase(), start=new Date(now.getFullYear(),now.getMonth(),now.getDate());
    const week=key.endsWith('week');
    if (week) start.setDate(start.getDate()-(start.getDay()+6)%7+(key==='next week'?7:0));
    else if (key==='tomorrow') start.setDate(start.getDate()+1);
    const end=new Date(start); end.setDate(start.getDate()+(week?7:1));
    const day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
    return {app:'calendar',q:'',range:{from:+start,to:+end,fromDate:day(start),toDate:day(end)}};
  }
  if (/^(pdfs?|gpx files|fit files)$/i.test(text)) return {app:'files',q:'.'+text.slice(0,3).toLowerCase()};
  m = /^(\w+)(?:\s*:\s*| (?:about|containing|matching|named|called|for|with) )(.{2,})$/i.exec(text);
  const tail = /^(.{2,}) in (?:my )?(\w+)$/i.exec(text);
  if (!m && tail) m=[text,tail[2],tail[1]];
  if (m && Object.hasOwn(scopes,m[1].toLowerCase())) return {app:scopes[m[1].toLowerCase()],q:m[2].trim()};
  return null;
}
