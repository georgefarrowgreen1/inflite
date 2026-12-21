// Today owns the lifetime. Private cards and ranking never leave this frame.
// Store only day-scoped change digests and two forecast readings. No titles or IDs.
import {stageStarter,deviceBudget} from "./local-intelligence.js";
const hour = 3600000;
const clock = time => new Date(time).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
const watches = ['Ride','Clash','Mail','Load','Markets','Due','Plan','Week','Late','Focus'];
const sources = ['calendar','weather','fitness'];
const names = {hive:'Hive',chats:'Chats',calendar:'Calendar',weather:'Weather',fitness:'Fitness',mail:'Mail',markets:'Markets',reminders:'Reminders',notifications:'Notifications',day:'Today'};
const icons = {weather:'/apps/weather.svg',fitness:'/apps/fitness.svg',markets:'/apps/markets.svg',mail:'/apps/mail.svg',
  calendar:'/apps/calendar.svg',chats:'/apps/chat.svg',hive:'/hive.svg'};
const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>';

// Today's top card (day.js) shares its facts with the brief. When it has nothing to tap, the brief shows them in its
// one card: the figure as its hero, each line as a row under Tonight or Tomorrow.
const LINE_APPS = {markets:'markets',fitness:'fitness',weather:'weather',chat:'chats',mail:'mail'};
export function dayFactItems(facts) {
  return (facts?.lines||[]).map(line=>{
    let app='day', words=String(line);
    const m=/^(Markets|Fitness|Weather|Chat|Mail):\s*/i.exec(words);
    if (m) { app=LINE_APPS[m[1].toLowerCase()]; words=words.slice(m[0].length); }
    else if (/^quiet hours/i.test(words)) app='notifications';
    else if (/waiting for an answer|wrote to you|sent you/i.test(words)) app='chats';
    else if (/^tomorrow|rain|drizzle|showers|sunny|cloud|breezy|wind|frost|snow/i.test(words)) app='weather';
    else if (/\b(?:ride|workout|run|session)\b/i.test(words)) app='fitness';
    const tomorrow=/^tomorrow\b/i.test(words);
    words=words.replace(/^tomorrow first:\s*/i,'First thing: ').replace(/^tomorrow[:,]?\s+/i,'');
    // (a clause the hero already shows, like "fitness up to 7" beside Fitness 7 ↑, said once)
    const clauses=words.split(/,\s+/), repeats=clause=>(facts.stats||[]).some(stat=>{
      const n=/\d+(?:[.,]\d+)?/.exec(String(stat.value||''))?.[0];
      return n && new RegExp('\\b'+String(stat.label||'').toLowerCase().replace(/[^a-z ]/g,'')+'\\b').test(clause.toLowerCase()) &&
        new RegExp('(^|[^\\d.,])'+n.replace(/[.,]/,'[.,]')+'(?![\\d])').test(clause);
    });
    // (never the first clause: it says what the rest is about)
    const kept=clauses.filter((c,i)=>i===0 || !repeats(c));
    if (kept.length && kept.length<clauses.length) words=kept.join(', ');
    // (a bare duration on the fitness line is the day's training time)
    if (app==='fitness') words=words.replace(/^(\d{1,2}:\d\d)(?=,|$)/,'$1 training');
    words=words.charAt(0).toUpperCase()+words.slice(1);
    return {app,title:words,when:tomorrow?'tomorrow':'today',source:'day',reason:'From your day'};
  });
}
// The hero: a leading figure ("29 km") counts up; any other title is shown as it is.
// (the morning plan's heading, "Your day, joined up", says nothing the card doesn't: only its stats are shown)
const GENERIC=/^your day, joined up$/i;
// A title that leads with a figure splits into the figure, its unit and the words after it: "5° · Dry until 15:00" is
// 5, ° and "Dry until 15:00" (a clock time, "1:08 training", is words). A stat that only repeats a number the title
// already says ("Now 5°", "Rain From 15:00" beside "Dry until 15:00") is left out.
const NUMBERS=/\d{1,2}:\d\d|\d+(?:[.,]\d+)?/g;
export function heroOf(facts) {
  if (!facts?.title) return null;
  const title=GENERIC.test(facts.title.trim()) ? '' : facts.title;
  const m=/^(\d{1,6}(?:[.,]\d{1,2})?)(°[CF]?|%|\s?[A-Za-z]{1,4}\b)?(?:\s*[·•—–,]\s*|\s+|$)(.*)$/.exec(title.trim());
  const said=new Set(title.match(NUMBERS)||[]);
  const stats=(facts.stats||[]).filter(stat=>{
    const own=String(stat?.value??'').match(NUMBERS)||[];
    return !own.length || !own.every(n=>said.has(n));
  });
  return {chip:facts.chip,title,number:m?m[1]:'',unit:m?(m[2]||''):'',headline:m?m[3].trim():'',stats};
}
export function dayPhase(now) {
  const h = new Date(now).getHours();
  return h < 12 ? 'Morning' : h < 18 ? 'Afternoon' : 'Evening';
}

export function watchItems({calendar,fitness,range,plan,weather,mail,markets,reminders}, watch, before, now) {
  const result = [];
  const add = (app,title,reason) => result.push({app,title,reason,watch:true});
  const upcoming = calendar?.events.filter(e=>!e.allDay && e.end>now).sort((a,b)=>a.start-b.start) || [];
  if (watch.Clash) {
    const hit = upcoming.find((e,i)=>upcoming[i+1]?.start < e.end);
    if (hit) add('calendar',hit.title + ' overlaps ' + upcoming[upcoming.indexOf(hit)+1].title,'Two meetings overlap');
    if (plan?.conflict) add('fitness','Training at ' + plan.lines[0],'Training clashes with a meeting');
  }
  const day = weather?.days?.find(d=>d.date===range?.date);
  if (watch.Ride && (!fitness?.place || fitness.place === weather?.place) && fitness?.day===range?.date && fitness?.sport==='ride' && fitness?.kind==='session' &&
      day && before?.date===range.date && before.samePlace === true &&
      (Number.isFinite(before.rain) && Number.isFinite(day.precipitationChance) && day.precipitationChance >= before.rain+20 ||
       Number.isFinite(before.gust) && Number.isFinite(day.gustKmh) && day.gustKmh >= before.gust+10)) {
    add('weather','The forecast in ' + weather.place + ' has worsened. Check conditions before riding.','Weather worsening before a planned ride');
  }
  if (watch.Plan && fitness?.day===range?.date && fitness.kind==="session" && fitness.sport==="ride" && calendar && !calendar.partial &&
      (!fitness.place || fitness.place===weather?.place) && plan?.options?.length) {
    const rain=day?.precipitationChance;
    const gust=day?.gustKmh;
    const free=plan.options.find(w=>plan.conflict || (rain>=50 && w.pop<rain) ||
      (gust>=40 && Number.isFinite(w.wind) && w.wind<25));
    if (free) {
      const alert=plan.conflict?"Clashes with a meeting":rain>=50?"Rain possible":"Strong gusts possible";
      result.push({app:"fitness",watch:true,date:range.date,when:range.from>now?"tomorrow":"today",
        starter:range.from>now?"rideTomorrow":"rideToday",title:"Ride · "+alert,alert,
        window:String(free.title).split(" · ")[0],
        detail:(plan.conflict?"Free window ":rain>=50?"Drier window ":"Calmer window ")+free.title,
        reason:"Check ride timing before rescheduling"});
    }
  }
  if (watch.Mail && mail?.items?.length) {
    const n = mail.items.length;
    add('mail', n + (n===6?'+':'') + (n===1?' starred thread may need a reply':' starred threads may need a reply'),
      'Starred mail might need a reply');
  }
  if (watch.Load && fitness?.trend?.high && fitness.trend.rising)
    add('fitness','Training load is high and rising. Review recovery in Fitness.','High and rising training load');
  if (watch.Markets && markets?.traded && !markets.missing && markets.owned>0 &&
      Number.isFinite(markets.pct) && Math.abs(markets.pct)>=3)
    add('markets','Portfolio ' + (markets.pct>0?'up ':'down ') + Math.abs(markets.pct).toFixed(1) + '% today','Large portfolio movement');
  if (watch.Due) {
    const due = reminders?.items?.filter(r=>Number.isFinite(r.dueAt) && r.dueAt<=now+24*hour).sort((a,b)=>a.dueAt-b.dueAt)[0];
    if (due) add('reminders',(due.dueAt<now?'Overdue':'Due ' + new Date(due.dueAt).toLocaleString('en-GB',
      {weekday:'short',hour:'2-digit',minute:'2-digit'})) + ' · ' + due.title,
      due.dueAt<now?'Overdue reminder':'Deadline in ' + Math.ceil((due.dueAt-now)/60000) + ' minutes');
  }
  return result;
}

export function dayItems(data, tomorrow, now) {
  const {calendar,fitness,range,plan,brief,reminders} = data;
  const items = [];
  const add = (app,title,reason,extra={}) => items.push({app,title,reason,...extra});
  const evening = dayPhase(now)==='Evening';
  // In the evening, tomorrow's weather and calendar replace today's: the day
  // is nearly over, and two rows for one source read as a repeat.
  const ahead = new Set(evening ? (tomorrow?.brief?.rows||[]).filter(r=>!r.unavailable).map(r=>r.app) : []);
  const events = calendar?.events || [];
  const next = events.find(e=>!e.allDay && e.end>now);
  if (next) add('calendar',(next.start<now?'Now':clock(next.start)) + ' · ' + next.title,
    'Meeting in ' + Math.max(0,Math.round((next.start-now)/60000)) + ' minutes');
  else if (events.some(e=>e.allDay)) add('calendar','All day · ' + events.find(e=>e.allDay).title,'All-day commitment');
  else if (calendar && !calendar.partial && !ahead.has('calendar'))
    add('calendar',events.length?'No more events today':'No events scheduled today','Calendar clear');
  const due = reminders?.items?.filter(item=>item.dueAt && item.dueAt<range?.to) || [];
  if (due.length) add('reminders',due.length+' still due · '+due[0].title,'Outstanding commitments due today');
  if (fitness && fitness.day===range?.date) {
    const row = brief?.rows.find(r=>r.app==='fitness');
    if (row && !row.unavailable) {
      const time = plan?.options?.[0];
      const done = fitness.kind==='done';
      add('fitness',(done?'Completed · ':'') + row.lines[0],
        done?'Completed workout':time?'Upcoming outdoor session at '+clock(time.start):'Training plan for today',
        {meta:time?'Planned session':''});
    }
  }
  for (const row of data.mail?.items?.slice(0,3)||[]) {
    if (/^[\w-]{1,40}$/.test(row.id||''))add('mail',row.title,'Starred conversation with an incoming message last',
      {meta:'May need a reply',thread:row.id});
  }
  if (data.chatUnread>0) add('chats',data.chatUnread+(data.chatUnread===1?' unread message':' unread messages'),'Unread conversations');
  if (plan?.options?.length && fitness?.kind==='session') {
    const first=plan.options[0];
    add('fitness',first.title,'Training window without a calendar clash',{meta:'Suggested departure',compare:true});
  }
  const forecast = brief?.rows.find(r=>r.app==='weather');
  if (forecast && !forecast.unavailable && !ahead.has('weather')) {
    const day = data.weather.days.find(d=>d.date===range.date);
    add('weather',forecast.lines[0],'Forecast with precipitation chance ' + (day.precipitationChance ?? 'unknown'),
      {meta:forecast.meta,detail:forecast.lines.slice(1).join(' · ')});
  }
  for (const item of items) item.when = 'today';
  if (evening && tomorrow?.brief) {
    for (const row of tomorrow.brief.rows.filter(r=>!r.unavailable)) {
      add(row.app,row.lines[0].replace(/ {2,}/g,' · '), 'Prepare for tomorrow’s ' + names[row.app],
        {date:tomorrow.brief.date,when:'tomorrow',detail:row.lines.slice(1).join(' · ').replace(/ {2,}/g,' · ')});
    }
  }
  return items;
}

const sectionOrder = phase => phase==='Evening' ? ['tomorrow','today','week'] : ['today','tomorrow','week'];
const whenOf = item => item.when || (item.app==='hive' ? 'week' : 'today');

// Group the brief by when it matters, with one row per source and day. A ride
// alert joins the ride it's about instead of standing beside it.
const appOrder = ['fitness','weather','calendar','reminders','mail','markets','chats','hive','day','notifications'];
export function arrangeBrief(items, phase, ranked = false) {
  const rows = items.map(item=>({...item,title:String(item.title||'').replace(/(?<!\.)\.$/,'')}));
  const top = ranked ? rows[0] : null;
  for (const alert of rows.filter(i=>i.app==='fitness' && i.watch && i.alert)) {
    const ride = rows.find(i=>i!==alert && i.app==='fitness' && !i.watch && !i.compare && whenOf(i)===whenOf(alert));
    if (!ride) continue;
    Object.assign(ride,{watch:true,alert:alert.alert,window:alert.window,starter:alert.starter,date:alert.date,
      detail:[ride.detail,alert.detail].filter(Boolean).join(' · '),reason:alert.reason});
    rows.splice(rows.indexOf(alert),1);
  }
  for (const extra of rows.filter(i=>i.source==='day' && i.app==='weather')) {
    const twin = rows.find(i=>i!==extra && i.source!=='day' && i.app==='weather' && whenOf(i)===whenOf(extra));
    if (!twin) continue;
    twin.detail = [twin.detail,extra.title].filter(Boolean).join(' · ');
    rows.splice(rows.indexOf(extra),1);
  }
  const seen = new Set();
  const unique = rows.filter(i=>{
    const key = [i.app,whenOf(i),i.title].join('|');
    if (seen.has(key)) return false;
    seen.add(key); return true;
  });
  const headings = {today:phase==='Evening'?'Tonight':'Today',tomorrow:'Tomorrow',week:'This week'};
  // Within a section: the chosen priority, then alerts, then a fixed app order.
  const rank = i => i===top ? -2 : i.alert ? -1 : appOrder.indexOf(i.app);
  return sectionOrder(phase).map(key=>({key,heading:headings[key],
    items:unique.filter(i=>whenOf(i)===key).sort((a,b)=>rank(a)-rank(b))}))
    .filter(section=>section.items.length);
}

const sentence = text => { const t=String(text||'').trim(); return t && /[.!?]$/.test(t) ? t : t && t+'.'; };
// A plain summary built only from the checked rows. It's shown at once, and
// stays when Writing isn't installed or its summary fails the answer checks.
export function briefLead(checked, phase, facts = null) {
  const items = arrangeBrief(checked, phase).flatMap(section=>section.items);
  const hero = heroOf(facts);
  // (a bare figure opens the summary, "29 km today"; a title in words, "Your day, joined up", or a figure with its own
  // words, "5° · Dry until 15:00", is already said in large type just above)
  const opening = hero?.number && !hero.headline ? sentence(hero.title + (hero.number && /^\s?(?:km|mi|miles?|h|min|m)\b/i.test(hero.unit) ? ' today' : '') +
    (hero.stats[0] ? ', ' + hero.stats[0].label.toLowerCase() + ' ' + hero.stats[0].value.replace(/\s*[↑↓]$/,'') +
      (hero.stats[0].tone==='up' ? ' and rising' : hero.stats[0].tone==='down' ? ' and falling' : '') : '')) : '';
  const focus = phase==='Evening' && items.some(i=>whenOf(i)==='tomorrow') ? 'tomorrow' : 'today';
  const pick = app => items.find(i=>i.app===app && whenOf(i)===focus && !i.compare);
  const parts = [];
  const fitness = pick('fitness');
  if (fitness?.alert && fitness.window && !/^Ride · /.test(fitness.title))
    parts.push(fitness.title+': '+fitness.alert.toLowerCase()+', so '+fitness.window+' looks better.');
  else if (fitness?.alert && fitness.window) parts.push(fitness.alert+' for the ride. '+fitness.window+' looks better.');
  const weather = pick('weather');
  if (weather) {
    const [place,condition] = weather.title.split(' · ');
    const temps = (weather.detail||'').split(' · ')[0];
    if (place && condition) parts.push(condition+' in '+place+' '+focus+(/°/.test(temps)?', '+temps:'')+'.');
    else parts.push(sentence(weather.title));
  }
  if (fitness && !fitness.alert) parts.push(sentence((focus==='tomorrow'?'Tomorrow: ':'')+fitness.title));
  const calendar = pick('calendar');
  if (calendar) parts.push(/^No (?:more )?events/.test(calendar.title) ? 'Nothing on the calendar'+(focus==='tomorrow'?' tomorrow.':'.') :
    sentence('First on the calendar: '+calendar.title));
  const others = items.filter(i=>i.watch && !['fitness','weather','calendar'].includes(i.app) && i.app!=='mail');
  if (others[0] && parts.length<3) parts.push(sentence(others[0].title));
  if (!parts.length && !opening && items[0]) parts.push(sentence(items[0].title));
  return [opening,...parts.slice(0,opening?2:3)].filter(Boolean).join(' ');
}
// One evidence line per row, for the written summary (see insightPrompt).
export function briefEvidence(items, phase, facts = null) {
  const hero = heroOf(facts);
  return [...(hero ? ['Today · '+[hero.title,...hero.stats.map(x=>x.label+' '+x.value)].filter(Boolean).join(' · ')] : []),
    ...arrangeBrief(items, phase).flatMap(section=>section.items.filter(i=>i.app!=='mail').map(i=>
      (names[i.app]||'InFlite')+' · '+section.heading+' '+[i.title,i.detail,i.alert].filter(Boolean).join(' · ')))];
}

async function snapshot(data, owner) {
  const {range,calendar,weather,fitness,reminders,markets,mail} = data;
  const day = weather?.days?.find(d=>d.date===range?.date);
  const values = {calendar:calendar?.events,fitness:fitness && [fitness.day,fitness.kind,fitness.session,fitness.done],
    weather:day && [weather.place,day.condition,day.highC,day.lowC,day.precipitationChance,day.gustKmh],
    reminders:reminders?.items,mail:mail?.items,markets:markets && markets.traded && Math.round(markets.pct)};
  const marks = {};
  const hash = async value => {
    const bytes = new TextEncoder().encode(JSON.stringify([owner,range?.date,value]));
    const digest = await crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(digest,0,12),b=>b.toString(16).padStart(2,'0')).join('');
  };
  for (const [key,value] of Object.entries(values)) if (value!=null) marks[key] = await hash(value);
  return {date:range?.date,expires:range?.to,marks,rain:day?.precipitationChance,gust:day?.gustKmh,place:day && await hash(weather.place)};
}

export function changedSources(before, after) {
  if (!before || !after.date || before.date!==after.date) return [];
  return Object.keys(after.marks).filter(k=>before.marks?.[k] && before.marks[k]!==after.marks[k]);
}

// One session proof per refresh, shared by all its reads. Even a saved Weather
// observation needs a matching shell identity. The server rechecks every POST.
// A phone on a weak signal drops requests, and the server answers 503 for a
// moment after a release. Both are worth another try; a changed or
// signed-out account never is.
const pause = (ms,signal)=>new Promise((resolve,reject)=>{
  const t=setTimeout(resolve,ms);
  signal.addEventListener('abort',()=>{ clearTimeout(t); reject(signal.reason); },{once:true});
});
export async function patient(send,signal,waits=[700,2500]) {
  for (let i=0;;i++) {
    try {
      const response = await send();
      if ((response.status>=500 || response.status===429) && i<waits.length) {
        const after = Number(response.headers.get('Retry-After'));
        await pause(Math.min(5000,Math.max(waits[i],after>0?after*1000:0)),signal);
        continue;
      }
      return response;
    } catch (e) {
      if (signal.aborted || i>=waits.length) throw signal.aborted ? signal.reason : Error('offline');
      await pause(waits[i],signal);
    }
  }
}
export function verifiedReads(owner,signal) {
  const denied = () => Object.assign(Error('session'),{accountChanged:true});
  const proof = (async()=>{
    const response = await patient(()=>fetch('/hive/api/session',{cache:'no-store',credentials:'same-origin',
      headers:{'X-Inflite':'1','X-Inflite-Owner':String(owner)},signal:AbortSignal.any([signal,AbortSignal.timeout(9000)])}),signal);
    if (!response.ok) throw [401,403,409].includes(response.status)?denied():Error('offline');
    const value = await response.json();
    if (!value.signedIn || !value.available || !value.owner || value.owner!==response.headers.get('X-Hive-Owner')) throw denied();
    return value.owner;
  })();
  return {verify:()=>proof,async read(body,scope,timeout) {
    const id = await proof;
    const response = await patient(()=>fetch('/hive/api/local/data',{cache:'no-store',credentials:'same-origin',method:'POST',
      headers:{'Content-Type':'application/json','X-Inflite':'1','X-Hive-Owner':id},body:JSON.stringify(body),
      signal:AbortSignal.any([scope,AbortSignal.timeout(timeout)])}),scope,[900]);
    if ([401,403,409].includes(response.status)) throw denied();
    if (!response.ok) throw Object.assign(Error('source'),{status:response.status});
    if (response.headers.get('X-Hive-Owner')!==id) throw denied();
    return response.json();
  }};
}

function element(tag,cls,text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
}
function action(text,fn,cls) {
  const button = element('button',cls,text);
  button.type = 'button';
  button.addEventListener('click',fn);
  return button;
}

export function mountDayInsights(root, host) {
  const {owner,signal,preference,navigate,localAllowed,openDaySource} = host;
  const pref = key=>preference('hive',key)===true;
  const storageKey = 'ifl:day-brief:1:' + owner;
  const foreground = ()=>!signal.aborted && host.foreground() && document.visibilityState !== 'hidden';
  const active = ()=>foreground() && host.current();
  const watching = ()=>watches.some(k=>k!=='Focus' && (k!=='Week'||new Date().getDay()===0) && pref('monitor'+k));
  const canCheck = ()=>active() || foreground() && watching();
  let notice, noticeAt=0, noticeKey='', watched, pendingForecast, reviewOnOpen=false;
  let last, baseline, previous, model, store, flight, expanded=false, timer, requested=false;
  let lastCheck=0, previousRank='', previousChoice, written='', writtenKey='';
  // (a failed check tries again by itself, sooner first: a dropped signal or a moment's restart on the server)
  const backoff=[5000,20000,60000];
  let retries=0;
  const shown={figure:'',lead:'',rows:''};
  let aurora;
  function loadBaseline() {
    try {
      const value=JSON.parse(localStorage.getItem(storageKey));
      if (value?.expires > Date.now() && value.expires-Date.now()<=25*hour) return value;
      localStorage.removeItem(storageKey);
    } catch {}
    return null;
  }
  function stop() {
    clearTimeout(timer);
    flight?.abort();
    flight = null;
    model?.release();
    model = null;
  }
  function clear() {
    stop();
    last=baseline=previous=previousChoice=null; written=writtenKey='';
    Object.assign(shown,{figure:'',lead:'',rows:''});
    merge(false);
    notice?.close(); notice=null; watched=pendingForecast=null; noticeAt=0; noticeKey=''; reviewOnOpen=false;
    lastCheck=0; requested=false; expanded=false; previousRank=''; retries=0;
    store?.clear();
    try { localStorage.removeItem(storageKey); } catch {}
    root.replaceChildren();
    root.hidden=true;
  }
  // Today's top card joins the brief unless someone wrote or it asks about a ride (see day.js). It steps aside while the
  // brief shows it; its buttons come along as copies that tap the originals, so day.js still does what each one does.
  function dayFacts() {
    const today=root.closest('#today'), box=today?.querySelector('#top');
    const facts=today?.dayTop;
    return facts?.absorbable && box && !box.hidden && box.querySelector('.day-top') ? facts : null;
  }
  let followed=null, follow=null;
  function merge(on) {
    const box=root.closest('#today')?.querySelector('#top');
    if (!box) return;
    if (on) box.dataset.merged='1'; else delete box.dataset.merged;
    // (a button that changes in the card, Take becoming Undo, changes here too)
    if (on && followed!==box && typeof MutationObserver==='function') {
      follow?.disconnect();
      followed=box;
      let queued=false;
      follow=new MutationObserver(()=>{
        if (queued) return;
        queued=true;
        queueMicrotask(()=>{ queued=false; if (active() && !root.hidden && dayFacts()) paint(); });
      });
      follow.observe(box,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','disabled','href']});
    } else if (!on && follow) { follow.disconnect(); follow=followed=null; }
  }
  function topActs() {
    const card=root.closest('#today')?.querySelector('#top .day-top');
    const originals=card ? [...card.querySelectorAll('.tc-foot > :is(button, a)')].filter(el=>!el.hidden) : [];
    if (!originals.length) return null;
    const row=element('div','tc-foot di-acts');
    for (const original of originals) {
      const copy=original.cloneNode(true);
      for (const name of [...copy.getAttributeNames()]) if (name==='id' || name.startsWith('data-')) copy.removeAttribute(name);
      copy.addEventListener('click',event=>{ event.preventDefault(); event.stopPropagation(); original.click(); });
      row.append(copy);
    }
    return row;
  }
  // Motion plays once per new thing: a new figure counts up, a new summary's words arrive, rows rise in when opened.
  const reduced=()=>matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function countUp(el,to,unit) {
    const target=Number(to.replace(',','.')), places=(to.split(/[.,]/)[1]||'').length;
    if (!Number.isFinite(target) || reduced()) return;
    const start=performance.now(), span=900;
    const step=time=>{
      if (!el.isConnected) return;
      const t=Math.min(1,(time-start)/span), eased=1-Math.pow(1-t,3);
      el.textContent=(target*eased).toFixed(places).replace('.',to.includes(',')?',':'.');
      if (t<1) requestAnimationFrame(step); else el.textContent=to;
    };
    el.textContent=(0).toFixed(places);
    requestAnimationFrame(step);
  }
  function words(el,text,animate) {
    if (!animate || reduced()) { el.textContent=text; return; }
    el.classList.add('di-arrive');
    text.split(/(\s+)/).forEach((part,index)=>{
      if (/^\s+$/.test(part)) return el.append(part);
      const span=element('span','di-word',part);
      span.style.setProperty('--i',String(Math.min(index>>1,40)));
      el.append(span);
    });
  }
  function rowIcon(app) {
    if (icons[app]) { const img=element('img','di-icon'); img.src=icons[app]; img.alt=''; img.width=26; img.height=26; return img; }
    const glyph=element('span','di-icon di-glyph');
    glyph.innerHTML=app==='notifications'?MOON:app==='reminders'?BELL:'';
    if (!glyph.innerHTML) glyph.classList.add('di-dot');
    return glyph;
  }
  function paint(state='') {
    if (!active()) return;
    const old = root.contains(document.activeElement) ? [...root.querySelectorAll('button')].indexOf(document.activeElement) : -1;
    const phase = dayPhase(Date.now());
    const facts = dayFacts(), hero = heroOf(facts), extra = dayFactItems(facts);
    merge(!!facts);
    root.dataset.phase = phase;
    root.dataset.merged = String(!!facts);
    if (flight) root.dataset.busy='true'; else delete root.dataset.busy;
    // Every row waits for Details. Collapsed, the card is the day's figure,
    // its stats and the summary.
    const open = expanded && !!(last || facts);
    const items = [...(last?.items||[]),...extra];
    const lead = last?.full ? last.written || briefLead(items,phase,facts) : facts ? briefLead(extra,phase,facts) : '';
    const primary = element('div','di-primary');
    const icon = element('img','di-hive');
    icon.src='/hive.svg'; icon.alt=''; icon.width=28; icon.height=28;
    const copy = element('span','di-copy');
    const topic = open && !facts ? 'Hive' : last && !last.full ? 'For review' : phase + ' brief';
    const sub = facts ? ['Hive',last?clock(last.at):'',last?.partial?'Partial':'',state].filter(Boolean).join(' · ') :
      last ? [topic,clock(last.at),last.partial?'Partial':'',state].filter(Boolean).join(' · ') : 'Hive';
    const headline = facts ? (last && !last.full ? 'For review' : phase+' brief') :
      last && open ? (last.full ? phase+' brief' : 'For review') :
      last?.items[0]?.thread ? 'Mail may need a reply' : last?.full ? lead : last?.items[0]?.title;
    copy.append(element('span','di-label',sub),element('strong','',headline || state || phase+' brief'));
    const button=action('',()=>{
      if (!last && !facts) {
        if (flight) { stop(); paint(); return; }
        requested=true; expanded=true; refresh(true);
      } else { expanded=!open; paint(); }
    },'di-main');
    if (last || facts) button.setAttribute('aria-expanded',String(open));
    button.append(icon,copy,element('span','di-cta',last||facts?(open?'Close':last?.changed.length?last.changed.length+' changed':'Details'):flight?'Stop':'Brief me'));
    primary.append(button);
    // One aurora element for the card's life, so its drift never restarts.
    if (!aurora) { aurora=element('div','di-aurora'); aurora.setAttribute('aria-hidden','true'); }
    root.replaceChildren(aurora,primary);
    root.hidden=false;
    if (hero && (hero.title || hero.stats.length)) {
      const box=element('div','di-hero');
      const figure=element('p','di-figure');
      figure.setAttribute('aria-label',hero.title);
      if (hero.number) {
        // (the figure counts up; the words after it are a headline beside it, not part of its unit)
        const big=element('span','di-big'), value=element('span','di-num',hero.number);
        big.setAttribute('aria-hidden','true');
        big.append(value);
        if (hero.unit.trim()) {
          const unit=element('span','di-unit',hero.unit.trim());
          if (hero.unit.startsWith('°')) unit.dataset.deg='';
          big.append(unit);
        }
        figure.append(big);
        if (hero.headline) {
          const say=element('span','di-say',hero.headline);
          say.setAttribute('aria-hidden','true');
          figure.append(say);
        }
        if (shown.figure!==hero.title) countUp(value,hero.number);
      } else { figure.classList.add('di-words'); figure.textContent=hero.title; }
      shown.figure=hero.title;
      if (hero.title) box.append(figure);
      if (hero.stats.length) {
        const stats=element('dl','di-stats');
        for (const stat of hero.stats) {
          const row=element('div');
          if (stat.tone) row.dataset.tone=stat.tone;
          row.append(element('dt','',stat.label),element('dd','',stat.value));
          stats.append(row);
        }
        box.append(stats);
      }
      root.append(box);
    }
    if (lead && (facts || open && last?.full)) {
      const para=element('p','di-lead');
      para.dataset.written=String(!!last?.written);
      words(para,lead,shown.lead!==lead && !!shown.lead);
      shown.lead=lead;
      root.append(para);
      if (last?.written && open) root.append(element('p','di-source','Written on this device from the checked rows below'));
    }
    const acts=facts && topActs();
    if (acts) root.append(acts);
    // (the day's card alone so far: an invitation to add what's next from the apps, written on this device)
    if (facts && !last?.full) {
      const ask=action('',()=>{ if (flight) { stop(); paint(); } else { requested=true; expanded=true; refresh(true); } },'di-ask');
      ask.append(element('span','di-spark'),element('span','',flight?'Stop':phase==='Evening'?'Brief me on tomorrow':'Brief me on the rest of today'));
      // (with the day card's buttons, one row of buttons: the ask joins them)
      (acts || root).append(ask);
    }
    // (on Today the summary stands for the rows; they're under Details)
    if (open) {
      const panel = element('div','di-panel');
      if (!shown.rows) panel.classList.add('di-rise');
      shown.rows='open';
      if (open && last?.changed.length) panel.append(element('p','di-changes','Changed since your last visit · ' + last.changed.map(k=>names[k]).join(', ')));
      const top = last?.ranked ? last.items[0] : null;
      let n=0;
      for (const section of arrangeBrief(items, phase, !!last?.ranked)) {
        const group = element('section','di-section');
        group.dataset.when = section.key;
        group.append(element('h3','di-heading',section.heading));
        const list = element('div','di-list');
        for (const item of section.items) {
          let target;
          if (item.source==='day') {
            const app=item.app;
            target = app==='day' || !localAllowed(app) ? element('div','di-item') : action('',()=>openDaySource(app),'di-item');
          } else {
            target = action('',()=>{
              if (!localAllowed(item.app)) return;
              if (item.starter) {
                if(item.date) {
                  const current=new Date();
                  const shift=Number(item.starter==="rideTomorrow");
                  current.setDate(current.getDate()+shift);
                  const key=[current.getFullYear(),String(current.getMonth()+1).padStart(2,"0"),String(current.getDate()).padStart(2,"0")].join("-");
                  if(key!==item.date || !localAllowed("rides"))return refresh(true);
                }
                stageStarter(last.marker,item.starter);
                navigate("/hive/");
              } else if (item.thread) navigate('/mail/#thread='+item.thread);
              else if(item.compare && host.planRide && localAllowed('rides'))host.planRide();
              else if (item.date) navigate('/'+item.app+'/#'+(item.app==='calendar'?'date':'day')+'='+item.date);
              else openDaySource(item.app);
            },'di-item');
          }
          target.dataset.app = item.app;
          target.style.setProperty('--i',String(n++));
          if (top && item.title===top.title && item.app===top.app) target.dataset.top = 'true';
          const text = element('span','di-text');
          text.append(element('span','di-label',[names[item.app]||'Today',item.meta,target.dataset.top?'Priority':''].filter(Boolean).join(' · ')),
            element('span','di-title',item.title));
          if (item.detail) text.append(element('span','di-detail',item.detail));
          if (item.alert) text.append(element('span','di-alert',item.alert));
          target.append(rowIcon(item.app),text);
          list.append(target);
        }
        group.append(list);
        panel.append(group);
      }
      if (open) {
        const footer = element('div','di-controls');
        const rides = host.planRide && localAllowed('rides') && localAllowed('fitness');
        if (!last?.full && !facts) footer.append(action('Brief me',()=>{ if (!flight) { requested=true; refresh(true); } }));
        else if (!last?.full) {}
        else if (last.items.some(i=>i.compare)) footer.append(action('Compare departures',()=>openDaySource('rides')));
        else if (!last.installed) footer.append(action('Set up Writing',()=>navigate('/#settings=hive-local')));
        // One primary action per row: Plan a ride shares the footer when it's free.
        if (rides && !footer.childElementCount) footer.append(action('Plan a ride',host.planRide,'di-plan'));
        else if (rides) panel.append(action('Plan a ride',host.planRide,'di-plan'));
        const tool = (title,icon,fn) => {
          const button=action('',fn,'di-tool');
          button.setAttribute('aria-label',title);
          button.title=title;
          button.append(host.icon(icon));
          return button;
        };
        footer.append(tool(flight?'Stop':'Refresh',flight?'x':'refresh',()=>{ if (flight) { stop(); paint(); } else refresh(true); }),
          tool('Settings','sliders',()=>navigate('/#settings=hive')));
        panel.append(footer);
        if (last?.partial) panel.append(element('p','di-note','Some checks were unavailable. Open the source apps for full details.'));
        if (last?.items.some(i=>i.app==='mail')) panel.append(element('p','di-note','Ask Hive “Which emails need a reply?” to review starred conversations and prepare a draft.'));
      }
      root.append(panel);
    } else shown.rows='';
    if (old>=0) root.querySelectorAll('button')[old]?.focus({preventScroll:true});
  }

  async function load(scope,manual,watch,full,force) {
    const [{createDayStore,dayBrief,choosePriority},,storage,{lookupBody}] = await Promise.all([
      import('./local-answers.js'),import('./local-model.js'),
      import('./local-storage.js'),import('./local-data.js'),
    ]);
    scope.throwIfAborted();
    const permitted = ()=>storage.preferences().enabled && storage.preferences().lookups;
    if (!permitted() || !canCheck()) return clear();
    store = host.localStore(createDayStore);
    const api = verifiedReads(owner,scope);
    const marker=await api.verify();
    scope.throwIfAborted();
    const wanted = new Set();
    const sunday=watch.Week && new Date().getDay()===0 && localAllowed('fitness');
    if (full) for (const app of [...sources,'reminders']) wanted.add(app);
    if (watch.Clash || watch.Plan) wanted.add('calendar');
    if ((watch.Ride || watch.Clash || watch.Plan) && localAllowed('rides') && localAllowed('fitness')) {
      wanted.add('fitness'); wanted.add('weather');
    }
    if (watch.Load) wanted.add('fitness');
    if (watch.Mail) wanted.add('mail');
    if (watch.Due) wanted.add('reminders');
    if (watch.Markets) wanted.add('markets');
    const enabled = app=>localAllowed(app) && (app==='rides'?full||watch.Clash||watch.Ride||watch.Plan:wanted.has(app));
    const now=Date.now(), phase=dayPhase(now);
    const options = {...api,store,signal:scope,units:storage.weatherUnits(),dated:true,refresh:force,allowed:enabled,
      weather:host.weatherSummary};
    let partial=false;
    const check = async fn=>{
      try { return await fn(); }
      catch (e) {
        scope.throwIfAborted();
        if (e.accountChanged || [401,403,409].includes(e.status) || e.message==='session') throw e;
        partial=true;
        return null;
      }
    };
    const collect = async (period)=>{
      const page={range:lookupBody({app:'calendar',period},null,new Date(now))};
      if (!sources.some(enabled)) return page;
      const answer=await check(()=>dayBrief(period,{...options,observe:value=>Object.assign(page,value)}));
      page.brief=answer?.brief;
      if (answer?.brief.rows.some(r=>enabled(r.app)&&(r.unavailable||r.meta==='Partial'))) partial=true;
      return page;
    };
    const extra = async app=>{
      if (!enabled(app)) return null;
      const data=await check(()=>store.get(app==='mail'?{app,view:'follow-up'}:{app},options));
      if (data?.state!=='ready') { partial=true; return null; }
      return data;
    };
    const [data,tomorrow,reminders,mail,markets,late,week,goals]=await Promise.all([
      collect('today'),(full && phase==='Evening' || watch.Plan)?collect('tomorrow'):null,extra('reminders'),extra('mail'),extra('markets'),
      watch.Late && localAllowed("mail") ? check(()=>api.read({app:"mail",view:"waiting"},scope,12000)):null,
      sunday ? check(()=>api.read({app:"fitness",view:"performance",date:lookupBody({app:'calendar'}).date},scope,14000)):null,
      watch.Focus && active() ? check(async()=>{
        const {goalBook}=await import("./local-goals.js");
        return goalBook(marker,()=>active() && permitted() && !scope.aborted).read();
      }):null,
    ]);
    scope.throwIfAborted();
    const unread = full && localAllowed('chats') && host.chatUnread?.();
    Object.assign(data,{reminders,mail,markets,chatUnread:Number.isSafeInteger(unread)?unread:0});
    const after = await snapshot(data,owner);
    scope.throwIfAborted();
    if (!canCheck() || !permitted()) return;
    if (baseline===undefined) baseline=loadBaseline();
    const before = previous || baseline;
    // Preserve the original comparison through Review, even if the first
    // two forecasts were collected while another app was open.
    const priorWeather=pendingForecast || watched || before;
    const alerts=watchItems(data,watch,priorWeather && {...priorWeather,samePlace:!!after.place && priorWeather.place===after.place},now);
    if (watch.Plan && tomorrow) alerts.push(...watchItems(tomorrow,{Plan:true},null,now));
    if (late?.items?.length) alerts.unshift({app:"mail",watch:true,title:late.items.length+" starred "+(late.items.length===1?"thread":"threads")+" waiting over 48 hours",reason:"Reply overdue",thread:late.items[0].id});
    if (week?.state==="ready") {
      const {weeklyReview}=await import("./local-goals.js");
      scope.throwIfAborted();
      const summary=weeklyReview(week);
      if(summary) alerts.push({app:"hive",watch:true,title:summary,reason:"Sunday review",starter:"week"});
    }
    for(const goal of (goals||[]).filter(g=>g.kind==="goal" && g.progress<100).slice(0,2))
      alerts.push({app:"hive",title:goal.title+" · "+goal.progress+"%",reason:"Active personal goal",starter:"goals"});
    // A quiet prompt while another app is open. Never interrupt a draft,
    // cover an Undo action or reveal a subject, event or account value.
    if (!active()) {
      if (after.place) {
        pendingForecast=alerts.some(item=>item.app==='weather') ? priorWeather : null;
        watched=after;
      }
      const key=alerts.map(i=>i.app).sort().join(',');
      if (alerts.length && (key!==noticeKey || now-noticeAt>4*hour) &&
          !document.querySelector('.ifl-toast,dialog[open],input:focus,textarea:focus,[contenteditable]:focus')) {
        noticeKey=key; noticeAt=now;
        notice=host.notify('Hive · ' + alerts.length + (alerts.length===1?' item':' items') + ' to review',()=>{
          if (!foreground()) return;
          reviewOnOpen=true;
          host.navigate('/');
        });
      }
      return;
    }
    watched=pendingForecast=null;
    if (alerts.length) { noticeKey=alerts.map(i=>i.app).sort().join(','); noticeAt=now; }
    // A subject belongs in an expanded brief only after the user has
    // opted in to Replies to review. The background prompt stays generic.
    const details=full ? dayItems(data,tomorrow,now) : [];
    const visible=alerts.filter(a=>a.thread || a.app!=='mail' || !details.some(i=>i.thread));
    const items=[...visible,...details.filter(i=>i.reason!=='Completed workout' &&
      !visible.some(a=>a.app===i.app && (a.title===i.title || i.app==='reminders')))];
    let installed=false;
    // (Hive 9.1: any Writing size)
    try { installed=!!(window.caches && await storage.anyWriting()); } catch {}
    scope.throwIfAborted();
    if (!canCheck() || !permitted()) return;
    if (before && after.date===before.date) after.marks={...before.marks,...after.marks};
    if (Object.keys(after.marks).length) {
      previous=after;
      try { localStorage.setItem(storageKey,JSON.stringify(after)); } catch {}
    }
    const changed=changedSources(baseline,after);
    const at=lastCheck=Date.now();
    if (!items.length && !full && !partial) { last=null; expanded=false; return; }
    if (!items.length && partial) throw Error('incomplete');
    if (!items.length) {
      last=null;expanded=false;throw Error('nothing');
    }
    last={items,at,partial,changed,installed,full,ranked:false,marker,lead:full?briefLead(items,phase):'',written:''};
    // Show the verified facts first, even during cold model startup.
    if (!installed || !items.length || (!manual && !storage.preferences().automatic)) return;
    const limits=await deviceBudget();
    if(!manual && limits.low)return;
    scope.throwIfAborted();
    const rankKey=JSON.stringify([phase,...items.map(i=>i.reason)]);
    let best;
    if (!manual && rankKey===previousRank) best=items[previousChoice];
    else {
      paint('Prioritising…');
      const {createLocalChat}=await import('./local-tool.js');
      scope.throwIfAborted();
      model ||= createLocalChat();
      best=await choosePriority(items,(task,s)=>model.run({...task,idle:limits.idle},s),scope,phase);
      if (best) { previousRank=rankKey; previousChoice=items.indexOf(best); }
    }
    if (best && active() && permitted() && !scope.aborted) {
      last.items=[best,...items.filter(i=>i!==best)];
      last.ranked=true;
    }
    if (full) await writeLead(scope,phase,limits);
  }
  // Writing turns the checked rows into a short summary. Every word goes
  // through the same answer review as chat; a rejected summary leaves the
  // plain one in place. The same rows reuse the last summary.
  async function writeLead(scope,phase,limits) {
    const facts=dayFacts();
    const evidence=briefEvidence([...last.items,...dayFactItems(facts)],phase,facts);
    const key=JSON.stringify([phase,evidence]);
    if (key===writtenKey) { last.written=written; return; }
    const {insightPrompt}=await import('./local-data.js');
    const text=evidence.length && insightPrompt({facts:evidence.join('\n'),combined:evidence},
      phase==='Evening'?'What matters for tomorrow, and what should I do about it?':'What matters most today, and what should I do about it?');
    if (!text) return;
    paint('Writing…');
    try {
      if (!model) {
        const {createLocalChat}=await import('./local-tool.js');
        scope.throwIfAborted();
        model=createLocalChat();
      }
      const result=await model.run({task:'insight',text,idle:limits.idle},scope);
      scope.throwIfAborted();
      if (result?.text && !result.partial && last) { written=last.written=result.text; writtenKey=key; }
    } catch { scope.throwIfAborted(); }
  }

  function schedule() {
    clearTimeout(timer);
    if (canCheck()) timer=setTimeout(()=>refresh(false),300000);
  }
  async function refresh(manual=false,force=manual) {
    if (!canCheck() || flight) return;
    let prefs;
    try { prefs=JSON.parse(localStorage.getItem('inflite-hive-local-preferences')); } catch {}
    if (prefs?.enabled===false || prefs?.lookups===false) return clear();
    const watch = Object.fromEntries(watches.map(k=>[k,pref('monitor'+k)]));
    const full = active() && (requested || pref('briefing'));
    if(new Date().getDay()!==0)watch.Week=false;
    if (!full && !Object.values(watch).some(Boolean)) return paint();
    if (!force && Date.now()>=lastCheck && Date.now()-lastCheck<90000 && lastCheck && dayPhase(lastCheck)===dayPhase(Date.now())) {
      paint(); schedule(); return;
    }
    if (navigator.onLine===false) return paint('Offline');
    const controller=flight=new AbortController();
    paint('Checking…');
    let error='', again=0;
    try { await load(controller.signal,manual,watch,full,force); }
    catch (e) {
      if (controller.signal.aborted) return;
      controller.abort();
      if (e.accountChanged || e.message==='session') { clear(); return; }
      if (e.message==='nothing') error='No more items today';
      else if (retries<backoff.length) { again=backoff[retries++]; error='Trying again'; }
      else error=last?'Saved · retry':'Couldn’t check your day';
    } finally {
      if (flight===controller) {
        flight=null;
        if (!error) retries=0;
        paint(error);
        if (again) { clearTimeout(timer); timer=setTimeout(()=>{ if (active()) refresh(manual,true); },again); }
        else if (pref('briefing') || Object.values(watch).some(Boolean)) schedule();
      }
    }
  }
  const enter = ()=>{
    if (!active()) {
      stop(); root.hidden=true; root.replaceChildren(); merge(false);
      last=null; lastCheck=0; baseline=previous || undefined; requested=false; expanded=false;
      if (canCheck()) timer=setTimeout(()=>refresh(),30000);
      return;
    }
    notice?.close(); notice=null;
    if (reviewOnOpen) { expanded=true; reviewOnOpen=false; }
    refresh();
  };
  // Refresh an open brief after an acknowledged change. Do not read
  // additional sources just because an unrelated app is in use.
  let update;
  const changed=event=>{
    if(event.detail && (event.detail.kind!=='calendar' || event.detail.owner!==owner))return;
    if(!active() || !last?.full) return;
    stop(); store?.clear();
    last.items=last.items.filter(i=>!['reminders','mail','calendar','fitness'].includes(i.app));
    paint('Updating…');
    clearTimeout(update);
    update=setTimeout(()=>{if(active() && last?.full)refresh(false,true)},350);
  };
  for(const name of ['inflite:reminders-change','inflite:organise-change'])window.addEventListener(name,changed,{signal});
  // Today's top card changed (a new phase, a finished ride): show its facts here, or give the card back.
  window.addEventListener('inflite:day-top',()=>{ if (active() && !root.hidden) paint(); else merge(false); },{signal});
  signal.addEventListener('abort',()=>clearTimeout(update),{once:true});
  const reset = ()=>{ clear(); enter(); };
  const off=host.onRoute(enter);
  signal.addEventListener('abort',off,{once:true});
  document.addEventListener('visibilitychange',enter,{signal});
  window.addEventListener('online',()=>refresh(false,true),{signal});
  window.addEventListener('offline',()=>{stop();paint('Offline');},{signal});
  window.addEventListener('inflite:cards-ready',()=>{if(active() && (pref('briefing')||watching()))refresh();},{signal});
  window.addEventListener('inflite:preference',event=>{if (['hive','links'].includes(event.detail?.app)) reset();},{signal});
  window.addEventListener('storage',event=>{if(!event.key || event.key.startsWith('ifl:hive:goals:1:') || event.key.startsWith('ifl:display:v2:'+owner+':') ||
    event.key==='inflite-hive-local-preferences') reset();},{signal});
  for (const name of ['hive-local-settings','hive-local-catalog']) window.addEventListener(name,reset,{signal});
  signal.addEventListener('abort',clear,{once:true});
  signal.addEventListener('abort',()=>{ follow?.disconnect(); follow=followed=null; },{once:true});
  enter();
}
