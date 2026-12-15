// Read-only data for Local chat. This route accepts no prompt, conversation
// ID or model output. Keep the upstream routes and the response fields fixed.
import { loadHiveWeather, normalizeUkPostcode, weatherLocation } from './hive-weather.js';
import { plainMessage } from './hive-workspace-context.js';
import { placeName } from '../public/hive/roof/weather-intent.js';

const invalid = () => { throw Object.assign(Error('Choose a supported InFlite lookup.'), { code: 'invalid_lookup', status: 400 }); };
const keys = (item, ...allowed) => item && typeof item === 'object' && !Array.isArray(item) &&
  Object.keys(item).length === allowed.length && allowed.every(key => Object.hasOwn(item, key));
const label = value => typeof value === 'string'
  ? value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 100) : '';
const number = value => Number.isFinite(value) ? value : null;
const unavailable = { state: 'unavailable' };

async function weather(body, card, options) {
  let intent, location, savedName;
  if (keys(body, 'app')) {
    // Today's Weather card identifies the first synced place. Its handful
    // of hourly samples cannot stand in for tomorrow's full-day forecast.
    const value = await card();
    if (value?.state === 'empty') return { state: 'location_required' };
    const place = value?.place;
    location = weatherLocation({ latitude: place?.lat, longitude: place?.lon });
    if (!location) return unavailable;
    savedName = label(place.name) || 'Your saved place';
    intent = { kind: 'coordinates' };
  } else if (keys(body, 'app', 'location') && keys(body.location, 'latitude', 'longitude')) {
    location = weatherLocation(body.location);
    if (!location) invalid();
    intent = { kind: 'coordinates' };
  } else if (keys(body, 'app', 'postcode') && normalizeUkPostcode(body.postcode)) {
    intent = { kind: 'postcode', postcode: normalizeUkPostcode(body.postcode) };
  } else if (keys(body, 'app', 'place') && typeof body.place === 'string' && placeName(body.place) === body.place) {
    intent = { kind: 'place', name: body.place };
  } else invalid();
  const result = await loadHiveWeather(intent, { ...options, location, allowDaily: true });
  if (result.state !== 'ready') return result;
  const { place, timezone, fetchedAt, current, days } = result.forecast;
  return { state: 'ready', place: savedName || place, timezone, fetchedAt, current, days };
}

async function calendar(body, read) {
  const { from, to, date } = body;
  const hour = 3600000;
  if (!keys(body, 'app', 'from', 'to', 'date') || !Number.isSafeInteger(from) || !Number.isSafeInteger(to) ||
      from < Date.now() - 26 * hour || from > Date.now() + 7 * 24 * hour || to - from < 23 * hour || to - from > 25 * hour ||
      typeof date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      Math.abs(Date.parse(date) - from) > 14 * hour) invalid();
  const tomorrow = new Date(Date.parse(date) + 24 * hour).toISOString().slice(0, 10);
  const lookup = (path, query) => read({ path, method: 'POST', body: JSON.stringify(query) }, 512 * 1024);
  const [own, subscribed] = await Promise.all([
    lookup('today/organise/list', { kind: 'calendar', from, to, fromDate: date, toDate: tomorrow, limit: 40 }),
    lookup('today/organise/calendar-events', { from, to }),
  ]);
  const records = Array.isArray(own?.records) ? own.records : null;
  const external = Array.isArray(subscribed?.events) ? subscribed.events : null;
  if (!records && !external) return unavailable;
  const events = [];
  let partial = !records || !external || !!own.cursor || !!subscribed.warnings?.length || external.length >= 1000;
  for (const item of [...(records || []), ...(external || [])]) {
    const title = label(item?.title) || 'Untitled event';
    if (item?.allDay && item.startDate < tomorrow && item.endDate > date) {
      events.push({ title, allDay: true });
    } else if (item?.allDay === false && Number.isFinite(item.start) && Number.isFinite(item.end) && item.start < to && item.end > from) {
      events.push({ title, start: item.start, end: item.end, ...(records?.includes(item) && validId(item.id) && {id:item.id}) });
    } else if (item?.allDay !== true) partial = true;
  }
  events.sort((a,b) => (a.start ?? 0) - (b.start ?? 0));
  return { state: 'ready', events: events.slice(0, 20), partial: partial || events.length > 20 };
}

const validId = value => typeof value === 'string' && /^[\w-]{1,64}$/.test(value);
const plain=(text,max)=>typeof text==="string"?text.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g," ").trim().slice(0,max):"";
async function inboxData(body,mailbox) {
  const detail=body.view==="message";
  const search=["sender","topic"].includes(body.view);
  if(detail ? !keys(body,"app","view","threadId","messageId") || !validId(body.threadId) || !validId(body.messageId)
    : search ? !keys(body,"app","view","query") || typeof body.query!=="string" || !body.query.trim() || body.query.length>80
    : !keys(body,"app","view")) invalid();
  const get=await mailbox();
  const result=detail ? await get("/api/threads?projection=inbox-check&limit=1&thread="+body.threadId)
    : await get("/api/threads/search",{projection:"inbox-check",view:body.view,limit:30,...(search?{q:body.query}:{})});
  if(result?.projection!=="inbox-check" || !Array.isArray(result.threads))return unavailable;
  const items=result.threads.slice(0,30).filter(t=>validId(t?.id) && validId(t.messageId)).map(t=>({
    id:t.id,messageId:t.messageId,title:label(t.subject)||"No subject",sender:label(t.sender)||label(t.address)||"Unknown sender",
    address:label(t.address),excerpt:plain(t.excerpt,300),date:number(t.date),unread:t.unread===1,starred:t.important===1
  }));
  if(!detail)return result.threads.length && !items.length ? unavailable : {state:"ready",items};
  const item=items[0];
  if(!item || item.id!==body.threadId || item.messageId!==body.messageId)return {state:"changed"};
  const message=await get("/api/messages/"+item.messageId);
  if(message?.id!==item.messageId || message.threadId!==item.id || message.folder!=="inbox")return {state:"changed"};
  const content=plainMessage(message);
  const text=plain(content,6000);
  return {state:"ready",item,text:text||item.excerpt,partial:!message.text?.trim() || content.length>6000};
}
// Explicitly selected inbox thread only. Conversation text cannot supply another reference.
async function conversation(body,mailbox) {
  const file=body.view==='attachment';
  if(!keys(body,'app','view','threadId','messageId',...(file?['attachmentId']:[])) ||
    !validId(body.threadId) || !validId(body.messageId) || (file && !validId(body.attachmentId)))invalid();
  const get=await mailbox();
  const latest=await get('/api/threads?projection=inbox-check&limit=1&thread='+body.threadId);
  const item=latest?.threads?.[0];
  if(item?.id!==body.threadId || item.messageId!==body.messageId)return {state:'changed'};
  const selected=await get('/api/messages/'+body.messageId);
  if(selected?.id!==body.messageId || selected.threadId!==body.threadId || selected.folder!=='inbox')return {state:'changed'};
  const attachments=(selected.attachments||[]).filter(a=>validId(a?.id) && /\.(txt|csv|md|pdf)$/i.test(a.filename)
    && Number.isSafeInteger(a.size) && a.size>0 && a.size<=2*1024*1024).slice(0,8)
    .map(a=>({id:a.id,name:label(a.filename),size:a.size}));
  if(file) {
    const ref=attachments.find(a=>a.id===body.attachmentId);
    if(!ref)return unavailable;
    const {encoded}=await get('/api/attachments/'+ref.id);
    return {state:'ready',ref,encoded};
  }
  const thread=await get('/api/threads/'+body.threadId);
  if(!Array.isArray(thread?.messages) || (thread.id && thread.id!==body.threadId))return unavailable;
  const messages=thread.messages.filter(m=>validId(m?.id) && m.threadId===body.threadId && ['inbox','archive','sent'].includes(m.folder))
    .sort((a,b)=>Number(b.date)-Number(a.date));
  if(messages[0]?.id!==selected.id)return {state:'changed'};
  const rows=await Promise.all(messages.slice(0,6).map(async m=>{
    const detail=m.id===selected.id ? selected : await get('/api/messages/'+m.id);
    if(detail.id!==m.id || detail.threadId!==selected.threadId || detail.folder!==m.folder)invalid();
    return {sender:label(detail.from?.email),text:plain(plainMessage(detail),2000)};
  }));
  const recipient=selected.replyTo || selected.from?.email;
  const reply=typeof recipient==='string' && /^[^\s,;<>@]+@[^\s,;<>@]+$/.test(recipient) && selected.messageId &&
    !/[\r\n]/.test(selected.messageId) ? {to:recipient,subject:('Re: '+label(selected.subject).replace(/^(re:\s*)+/i,'')).trim(),inReplyTo:selected.messageId} : null;
  return {state:'ready',rows,attachments,reply,total:messages.length};
}

async function mailData(body, mailbox) {
  if(['conversation','attachment'].includes(body.view))return conversation(body,mailbox);
  if(["attention","replies","unread","inbox","message","sender","topic"].includes(body.view))return inboxData(body,mailbox);
  const draft = keys(body,'app','view','threadId','messageId') && body.view === 'draft' &&
    validId(body.threadId) && validId(body.messageId);
  if (!draft && !(keys(body,'app','view') && ['recent','follow-up','waiting'].includes(body.view))) invalid();
  const get = await mailbox();
  const projection = body.view === 'recent' ? 'reference' : 'follow-up';
  const waiting=body.view==='waiting';
  const result = await get('/api/threads?projection=' + projection + '&limit=6'+(waiting?'&waiting=48':''));
  if (result.projection !== projection || !Array.isArray(result.threads)) return unavailable;
  const items = result.threads.slice(0,6).filter(t => validId(t?.id) &&
    (projection === 'reference' || validId(t.messageId))).map(t => ({
      id:t.id, title:label(t.subject) || 'No subject', ...(projection === 'reference' ? {} : {messageId:t.messageId}),
    }));
  if(waiting) {
    const before=Date.now()-48*3600000;
    return {state:'ready',items:items.filter(r=>result.threads.some(t=>t.id===r.id && Number.isSafeInteger(t.date) && t.date>0 && t.date<=before))};
  }
  if (!draft) return {state:'ready',items};
  // Re-check the latest incoming ID. A reply in another tab invalidates selection.
  if (!items.some(t => t.id === body.threadId && t.messageId === body.messageId)) return {state:'changed'};
  const message = await get('/api/messages/' + body.messageId);
  if (message?.id !== body.messageId || message?.threadId !== body.threadId ||
      message.folder !== 'inbox' || typeof message.text !== 'string') return unavailable;
  const text = message.text.split(/\n(?:On .+ wrote:|>+|-- ?\r?\n)/i)[0].trim();
  if (!text || text.length > 1000) return {state:'review'};
  return {state:'ready',text};
}

async function organisation(body, read) {
  if(['people','notes'].includes(body.app) && keys(body,'app','view','id') && body.view==='detail' && validId(body.id)) {
    const result=await read({path:'today/organise/record',query:new URLSearchParams({kind:body.app,id:body.id})},262144);
    const row=result?.record;
    if(!row || row.deleted || row.kind!==body.app || row.id!==body.id)return unavailable;
    const lines=body.app==='notes'?[plain(row.text,4000),...(row.checklist||[]).slice(0,30).map(x=>(x.done?'✓ ':'○ ')+label(x.text))]
      :[label(row.organisation),label(row.email),label(row.phone),plain(row.details,800)];
    return {state:'ready',title:label(row.title),text:lines.filter(Boolean).join('\n')};
  }
  if (!keys(body,'app')) invalid();
  if (body.app === 'reminders') {
    const result = await read({path:'today/system/actions',query:new URLSearchParams({view:'today',status:'open'})},512*1024);
    if (!Array.isArray(result?.actions)) return unavailable;
    const items = result.actions.filter(r => r?.status === 'open' && label(r.title)).slice(0,12)
      .map(r => ({title:label(r.title),dueAt:number(r.dueAt)}));
    return {state:'ready',items,more:!!result.more};
  }
  const result = await read({path:'today/organise/list',method:'POST',
    body:JSON.stringify({kind:body.app,limit:6,projection:'reference'})},65536);
  if (!Array.isArray(result?.records)) return unavailable;
  const items = result.records.filter(r => r?.kind === body.app && validId(r.id)).slice(0,6)
    .map(r => ({id:r.id,title:label(r.title) || 'Untitled'}));
  return {state:'ready',items,more:!!result.cursor};
}

export async function localAppData(body, { read, send, signal, mailbox, performance }) {
  if (!body || typeof body !== 'object') invalid();
  const { app } = body;
  if (app === 'mail') return mailData(body, mailbox);
  if(app==='chats' && keys(body,'app')) {
    const chat=(await read({path:'today/cards',query:new URLSearchParams({only:'chat'})},131072))?.cards?.chat;
    if(chat?.state==='empty')return {state:'ready',items:[]};
    if(chat?.state!=='ok' || !Array.isArray(chat.unread))return unavailable;
    return {state:'ready',items:chat.unread.filter(r=>Number.isSafeInteger(r.n) && r.n>0).slice(0,20)
      .map(r=>({title:label(r.who?.name)||'Contact',count:r.n,...(validId(r.who?.id)?{id:r.who.id}:{})}))};
  }
  if (['people','notes','reminders'].includes(app)) return organisation(body, read);
  const query = new URLSearchParams({only:app});
  const report = app === 'fitness' && keys(body,'app','date','view') && body.view==='performance';
  const dated = app === 'fitness' && keys(body,'app','date','weather');
  if (dated || report) {
    if ((dated && typeof body.weather !== 'boolean') || typeof body.date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(body.date) ||
        !Number.isFinite(Date.parse(body.date)) || Date.parse(body.date)<Date.now()-2*864e5 || Date.parse(body.date)>Date.now()+7*864e5) invalid();
    query.set('date',body.date);
    if (!body.weather) query.set('weather','off');
  }
  const card = async () => (await read({ path: 'today/cards', query }, 65536))?.cards?.[app];
  if (keys(body,'app','view') && app==='markets' && body.view==='allocation') {
    query.set('analysis','allocation');
    const data=await card();
    if (data?.state==='empty') return {state:'ready',owned:0};
    if (data?.state!=='ok') return unavailable;
    const mover=r=>r && {name:label(r.name),change:number(r.change)};
    const percent=number(data.largest?.percent);
    return {state:'ready',owned:number(data.owned),value:number(data.value),traded:data.traded===true,
      change:number(data.change),pct:number(data.pct),top:mover(data.top),low:mover(data.low),
      stale:!!data.stale,missing:data.leftOut?.length||0,
      largest:percent>0 && percent<=100 && label(data.largest.name) ? {name:label(data.largest.name),percent}:null};
  }
  if (report) {
    const [stats,fit]=await Promise.all([performance(),card()]);
    if (!Array.isArray(stats?.history)) return unavailable;
    const statsFor=r=>({rides:number(r?.rides),hours:number(r?.hours),best20minWatts:number(r?.best20minWatts),
      estimatedCriticalPowerW:number(r?.estimatedCriticalPowerW),ridesWithPower:number(r?.ridesWithPower),
      confidence:label(r?.confidence),steadyWattsPerBpm:number(r?.steadyWattsPerBpm)});
    return {state:'ready',truncated:stats.truncated===true,ftpWatts:number(stats.ftpWatts),
      week:stats.week?{recent:statsFor(stats.week.recent),previous:statsFor(stats.week.previous)}:null,
      loadKnown:typeof fit?.trend?.high==='boolean',trend:{high:fit?.trend?.high===true,rising:fit?.trend?.rising===true},
      history:stats.history.filter(w=>[30,60,90].includes(w?.days)).slice(0,3).map(w=>({days:w.days,recent:statsFor(w.recent),previous:statsFor(w.previous)})),
      syncedTimeTrials:(Array.isArray(stats.syncedTimeTrials)?stats.syncedTimeTrials:[]).slice(0,3).map(r=>({
        startUTC:label(r?.startUTC),distanceMetres:number(r?.distanceMetres),goalSeconds:number(r?.goalSeconds),
        predictedSeconds:number(r?.predictedSeconds),actualSeconds:number(r?.actualSeconds),estimatedBeforeRide:r?.estimatedBeforeRide===true}))};
  }
  if (app === 'weather') return weather(body, card, { send, signal });
  if (app === 'calendar') return calendar(body, read);
  if (!['fitness', 'markets'].includes(app) || (!dated && !keys(body, 'app'))) invalid();
  const data = await card();
  if (data?.state === 'empty') return { state: 'empty' };
  if (data?.state !== 'ok') return unavailable;
  if (app === 'markets') return {
    state: 'ready', owned: number(data.owned), value: number(data.value), traded: data.traded === true,
    change: number(data.change), pct: number(data.pct), missing: data.leftOut?.length || 0,
  };
  const workoutWindow = data.kind === 'session' && !data.best?.poor && Number.isSafeInteger(data.best?.start) &&
    Number.isSafeInteger(data.best?.end) && data.best.end > data.best.start
    ? { start:data.best.start, end:data.best.end } : null;
  const windows = dated && body.weather && Array.isArray(data.windows) ? data.windows.filter(w =>
    Number.isSafeInteger(w?.start) && Number.isSafeInteger(w.end) && w.end > w.start && w.end-w.start <= 21600000 &&
    w.end-w.start === data.session?.secs * 1000 && w.pop >= 0 && w.pop <= 100 && w.wind >= 0).slice(0,24)
    .map(w => ({start:w.start,end:w.end,pop:number(w.pop),wind:number(w.wind)})) : [];
  const workout = value => value ? { name: label(value.name), secs: number(value.secs) } : null;
  return {
    state: 'ready', kind: data.kind, day: label(data.day), session: workout(data.session),
    ...(dated ? { windows, ...(typeof data.hard==='boolean' && {hard:data.hard}), place:body.weather ? label(data.place) : '', sport:['ride','run'].includes(data.session?.sport) ? data.session.sport : '',
      trend:data.trend ? {high:data.trend.high === true,rising:data.trend.rising === true} : null } : {}),
    next: data.next ? { ...workout(data.next), day: label(data.next.day) } : null,
    event: label(data.event?.name), window: dated ? null : workoutWindow, best: !dated && !data.best?.poor ? label(data.best?.span) : '',
    done: data.done ? { ...workout(data.done), dist: number(data.done.dist), miles: data.units === 'imperial' } : null,
  };
}
