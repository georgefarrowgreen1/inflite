import { appNames, forecastDate, lookupBody } from './local-data.js';

const finite = Number.isFinite;
const clock = (time, timeZone) => new Date(time).toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' });
const calendarDate = new Intl.DateTimeFormat('en-GB', {
  timeZone:'UTC', weekday:'short', day:'numeric', month:'short',
});
function dateLabel(iso) {
  const parts = calendarDate.formatToParts(new Date(iso + 'T12:00:00Z'));
  return ['weekday', 'day', 'month'].map(type => parts.find(part => part.type === type).value).join(' ');
}
const locationHelp = 'Which town or UK postcode should I check? Try “Weather in York” or “My current location”.';
const dateHelp = 'I can check current conditions or a daily forecast for the next seven days. Which day would you like?';

const temperature = (c, units = {}) => Math.round(units.temp === 'f' ? c * 1.8 + 32 : c) + (units.temp === 'f' ? '°F' : '°C');

function weatherAnswer(period, data, units) {
  const { place, timezone, current, days, fetchedAt } = data;
  const checked = Date.parse(fetchedAt);
  if (!place || !timezone || !finite(checked)) throw Error('weather');

  const [factor, unit] = ({ kmh: [1, 'km/h'], ms: [1/3.6, 'm/s'], kn: [0.539957, 'kn'] })[units.wind] || [0.621371, 'mph'];
  const wind = kmh => Math.round(kmh * factor) + ' ' + unit;
  if (period === 'now') {
    if (!current?.condition || !finite(current.temperatureC)) throw Error('weather');
    const feels = finite(current.feelsLikeC) ? ', feeling like ' + temperature(current.feelsLikeC, units) : '';
    return [place + ' · Now', current.condition + ', ' + temperature(current.temperatureC, units) + feels + '.',
      finite(current.windKmh) && 'Wind ' + wind(current.windKmh) + '.'].filter(Boolean).join('\n');
  }
  const date = forecastDate(data.device ? Date.now() : checked, timezone, period);
  const day = days?.find(item => item.date === date);
  const when = period === 'tomorrow' ? 'Tomorrow, ' : ['today', 'tonight'].includes(period) ? 'Today, ' : '';
  const heading = place + ' · ' + when + dateLabel(date);
  if (!day || !day.condition && ![day.highC, day.lowC, day.precipitationChance, day.gustKmh].some(finite))
    return heading + '\nHive received no daily forecast for this date.';
  const temps = [finite(day.highC) && 'a high of ' + temperature(day.highC, units), finite(day.lowC) && 'a low of ' + temperature(day.lowC, units)].filter(Boolean);
  const conditions = [day.condition, temps.join(' and ')].filter(Boolean).join(' with ');
  const details = [];
  if (finite(day.precipitationChance)) {
    const kind = /rain|drizzle/i.test(day.condition) ? 'rain' : 'precipitation';
    details.push('Chance of ' + kind + ' up to ' + Math.round(day.precipitationChance) + '%.');
  }
  if (finite(day.gustKmh)) details.push('Gusts up to ' + wind(day.gustKmh) + '.');
  return [heading, conditions && conditions[0].toUpperCase() + conditions.slice(1) + '.', details.join(' ')].filter(Boolean).join('\n');
}

function workoutLabel(value) {
  const minutes = value?.secs > 0 ? Math.round(value.secs / 60) : 0;
  const duration = [minutes >= 60 && Math.floor(minutes / 60) + ' h', minutes % 60 && minutes % 60 + ' min'].filter(Boolean).join(' ');
  return [value?.name || 'Workout', duration].filter(Boolean).join(' · ');
}

function completedWorkout({done}) {
  const { dist, miles } = done;
  const distance = dist > 0 ? ' · ' + (dist / (miles ? 1609.344 : 1000)).toFixed(1) + (miles ? ' mi' : ' km') : '';
  return workoutLabel(done) + distance;
}

function fitnessAnswer(period, data, date) {
  if (period === 'tomorrow' && data.day === date) {
    if (data.kind === 'session' && data.session) return 'Tomorrow · ' + workoutLabel(data.session);
    if (data.kind === 'rest') return 'Tomorrow is a rest day.';
    if (data.kind === 'none') return 'No workout is planned for tomorrow.';
    if (data.kind === 'event') return 'Tomorrow · ' + (data.event || 'Event day');
  }
  if (period === 'tomorrow') {
    if (data.next?.day && data.day && Date.parse(data.next.day) === Date.parse(data.day) + 86400000)
      return 'Tomorrow · ' + workoutLabel(data.next);
    return 'The Fitness summary doesn’t include tomorrow’s workout. Open Fitness to check your plan.';
  }
  if (data.kind === 'session' && data.session)
    return 'Today · ' + workoutLabel(data.session) + (data.best ? '\nSuggested time · ' + data.best : '');
  if (data.kind === 'done' && data.done) return 'Completed today · ' + completedWorkout(data);
  if (data.kind === 'event') return 'Today · ' + (data.event || 'Event day');
  if (data.kind === 'rest' || data.kind === 'none') {
    const today = data.kind === 'rest' ? 'Today is a rest day.' : 'No workout is planned for today.';
    return today + (data.next?.day ? '\nNext · ' + dateLabel(data.next.day) + ' · ' + workoutLabel(data.next) : '');
  }
  throw Error('fitness');
}

function marketsAnswer(data) {
  if (data.owned === 0) return 'You have no holdings in Markets.';
  if (!finite(data.value) || !finite(data.owned) || data.owned < 1) throw Error('markets');
  const money = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
  const lines = ['Portfolio value · ' + money.format(data.value)];
  if (data.traded && finite(data.change) && finite(data.pct)) {
    lines.push(data.change === 0 ? 'Unchanged today.' : (data.change > 0 ? 'Up ' : 'Down ') +
      money.format(Math.abs(data.change)) + ' (' + Math.abs(data.pct).toFixed(2) + '%) today.');
  } else lines.push('Using the latest available prices.');
  if (data.missing) lines.push('Holdings without a price are excluded.');
  if (data.stale) lines.push('Some prices are out of date.');
  return lines.join('\n');
}

function calendarAnswer(body, data) {
  if (!Array.isArray(data.events)) throw Error('calendar');
  const list = data.events.slice(0, 8).map(event => {
    const when = event.allDay ? 'All day' : event.start < body.from ? 'Ongoing' : clock(event.start);
    return when + ' · ' + event.title;
  });
  if (!list.length) return data.partial ? 'I couldn’t check the full calendar.' : 'No events in Calendar for ' + dateLabel(body.date) + '.';
  const timed=data.events.slice(0,8).filter(e=>!e.allDay && finite(e.start) && finite(e.end) && e.end>e.start);
  for (let i=1;i<timed.length;i++) {
    const event=timed[i];
    const clash=timed.slice(0,i).find(other=>other.start<event.end && event.start<other.end);
    if (clash) list.push(clash.title+' overlaps '+event.title+'.');
  }
  if (data.partial || data.events.length > 8) list.push('Open Calendar for the full schedule.');
  return [dateLabel(body.date), ...list].join('\n');
}

// Retry only a transient transport failure, within the original read budget.
// The body has already been built, so a retry never reopens location access.
async function readSummary(body, read, signal, report) {
  const deadline = Date.now() + 26000;
  try { return await read(body, signal, 26000); }
  catch (error) {
    signal.throwIfAborted();
    if (error.accountChanged || !(error instanceof TypeError || [502,503,504].includes(error.status)) ||
        deadline - Date.now() < 2000 || globalThis.navigator?.onLine === false) throw error;
    report?.('Reconnecting to ' + appNames[body.app] + '…');
    await new Promise(resolve => {
      const done = () => {
        clearTimeout(timer);
        signal.removeEventListener('abort', done);
        resolve();
      };
      const timer = setTimeout(done, 500);
      signal.addEventListener('abort', done, {once:true});
    });
    signal.throwIfAborted();
    if (deadline <= Date.now() || globalThis.navigator?.onLine === false) throw error;
    return read(body, signal, deadline - Date.now());
  }
}

// Prefer the forecast already shown in Weather for an unqualified question.
// A named place, postcode or location request always overrides this choice.
async function selectedForecast(input, weather, signal, targetDate) {
  if (!weather || input.app !== 'weather' || input.nearby || input.place || input.postcode) return null;
  // Module loading can stall on a poor connection. Stop waiting promptly
  // on cancel and leave the existing server lookup available on timeout.
  const controller = new AbortController();
  const stop = () => controller.abort();
  const timer = setTimeout(stop, 2000);
  signal.addEventListener('abort', stop, { once:true });
  try {
    const timeout = new Promise(resolve => controller.signal.addEventListener('abort', () => resolve(null), { once:true }));
    const data = await Promise.race([weather(controller.signal), timeout]);
    if (data?.state !== 'ready' || !data.place || !data.timezone) return null;
    const age = Date.now() - Date.parse(data.fetchedAt);
    if (!finite(age) || age < 0 || age > 3600000) return null;
    const date = targetDate || forecastDate(Date.now(), data.timezone, input.period);
    const saved = !!data.saved || age >= 600000;
    if (input.period === 'now') {
      if (saved || !data.current?.condition || !finite(data.current.temperatureC)) return null;
    } else {
      const day = data.days?.find(item => item.date === date);
      if (!day?.condition || !finite(day.highC) || !finite(day.lowC) || day.highC < day.lowC) return null;
    }
    return { ...data, device:true, saved };
  } catch (error) {
    signal.throwIfAborted();
    if (error?.accountChanged) throw error;
    // Older shells, unavailable Weather code and incomplete stored data
    // can still use the ordinary signed-in lookup.
    return null;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
  }
}

// All three reads share the same device day. Match calendar dates explicitly
// because Weather and Fitness can each belong to a different time zone.
function briefCalendar(data, now) {
  if (!Array.isArray(data?.events) || data.events.some(item => !item?.title ||
      (!item.allDay && (!finite(item.start) || !finite(item.end) || item.end <= item.start)))) return null;
  const events = data.events.filter(item => item.allDay || item.end > now);
  const lines = events.slice(0, 3).map(item => {
    const time = item.allDay ? 'All day' : item.start < now ? 'Now' : clock(item.start);
    return time + '  ' + item.title;
  });
  if (!lines.length) lines.push(data.partial ? 'Some events could not be loaded.' :
    data.events.length ? 'No more events today.' : 'No events scheduled.');
  const meta = data.partial ? 'Partial' : events.length > 3 ? '+' + (events.length - 3) + ' more' : '';
  return { meta, lines };
}

export function briefWeather(data, date, units) {
  if (!Array.isArray(data?.days)) return null;
  const day = data.days.find(day => day?.date === date);
  if (!data?.place || !data.timezone || !finite(Date.parse(data.fetchedAt)) ||
      !day?.condition || !finite(day.highC) || !finite(day.lowC) || day.lowC > day.highC) return null;
  let checked;
  try { checked = clock(data.fetchedAt, data.timezone); }
  catch { return null; }
  const temps = temperature(day.highC, units) + ' / ' + temperature(day.lowC, units);
  const chance = finite(day.precipitationChance) ? ' · ' + Math.round(day.precipitationChance) +
    (/rain|drizzle/i.test(day.condition) ? '% rain' : '% precipitation') : '';
  return {
    meta: (data.saved ? 'Saved · ' : '') + checked,
    lines: [data.place + ' · ' + day.condition, temps + chance],
  };
}

function briefFitness(data, calendar, range, now) {
  if (!data) return null;
  if (data.day !== range.date) {
    if (data.next?.day === range.date) return { lines:[workoutLabel(data.next)] };
    return { lines:['No workout details for this date.'], unavailable:true };
  }
  if (data.kind === 'done' && data.done) return { lines:[completedWorkout(data)], meta:'Completed' };
  if (data.kind === 'event') return { lines:[data.event || 'Event day'] };
  if (data.kind === 'rest') return { lines:['Rest day'] };
  if (data.kind === 'none') return { lines:['No workout planned.'] };
  if (data.kind !== 'session' || !data.session) return null;
  const lines = [workoutLabel(data.session)];
  const slot = data.window;
  // Only compare actual instants. An all-day label, a text-only suggestion
  // or incomplete calendar coverage can never establish a free slot.
  if (!finite(slot?.start) || !finite(slot?.end) || slot.start < now || slot.start < range.from ||
      slot.end > range.to || slot.end <= slot.start) return { lines };
  const span = clock(slot.start) + '–' + clock(slot.end);
  const conflict = calendar?.events?.find(event => !event.allDay && event.start < slot.end && event.end > slot.start);
  lines.push(conflict ? span + ' overlaps ' + conflict.title + '.' : 'Suggested time · ' + span);
  return { lines, conflict:!!conflict };
}

// One instance per signed-in shell. Only short-lived daytime summaries are
// cached. A consumer must re-prove the session even for a warm read.
export function createDayStore(lifetime, ttl = 90000) {
  const entries = new Map();
  function clear() {
    for (const value of entries.values()) value.stop.abort();
    entries.clear();
  }
  lifetime.addEventListener('abort', clear, {once:true});
  async function get(body, options) {
    const {signal,verify,read,refresh,report} = options;
    lifetime.throwIfAborted();
    signal.throwIfAborted();
    if (!verify || !['calendar','fitness','weather','markets','reminders'].includes(body.app) ||
        body.location || body.place || body.postcode) return readSummary(body,read,signal,report);
    const key = JSON.stringify(body);
    const stamp = Date.now();
    for (const [k,v] of entries) {
      if (v.at && (stamp < v.at || stamp - v.at > ttl)) entries.delete(k);
    }
    let item = entries.get(key);
    if (item?.at && refresh) item = null;
    if (!item) {
      const stop = new AbortController();
      item = {stop,users:0,at:0};
      entries.set(key,item);
      item.pending = readSummary(body,read,stop.signal,report).then(data => {
        if (data?.state === 'ready' && !data.partial && !stop.signal.aborted) item.at = Date.now();
        return data;
      }).finally(() => {
        if (!item.at && entries.get(key) === item) entries.delete(key);
      });
    } else {
      await readSummary(body,verify,signal,report);
      signal.throwIfAborted();
      lifetime.throwIfAborted();
    }
    const combined = AbortSignal.any([signal,item.stop.signal]);
    combined.throwIfAborted();
    item.users++;
    let cancel;
    try {
      return await Promise.race([item.pending,new Promise((_,reject) => {
        cancel = () => reject(combined.reason);
        combined.addEventListener('abort',cancel,{once:true});
      })]);
    } finally {
      combined.removeEventListener('abort',cancel);
      if (!--item.users && !item.at) {
        item.stop.abort();
        if (entries.get(key) === item) entries.delete(key);
      }
    }
  }
  return {get,clear};
}

// The model receives only fixed descriptions and numbers. It can choose an
// existing fact, never supply an event, weather value, target or action.
export async function choosePriority(items, run, signal, phase) {
  const candidates = items.filter(item => item?.reason).slice(0,8);
  if (!run || !candidates.length) return null;
  const text = [phase, ...candidates.map((item,i) => String.fromCharCode(65+i) + ') ' + item.reason)].join('\n');
  try {
    const answer = await run({task:'priority',text},signal);
    signal.throwIfAborted();
    return /^[A-H]$/.test(answer?.text) ? candidates[answer.text.charCodeAt(0)-65] || null : null;
  } catch {
    signal.throwIfAborted();
    return null;
  }
}

export function trainingOptions(fit, calendar, range, now, units = {}) {
  if (fit?.day !== range.date || fit.kind !== 'session' || !Array.isArray(fit.windows)) return null;
  const secs = fit.session?.secs;
  const choices = fit.windows.filter(w => finite(w?.start) && finite(w.end) && secs > 0 &&
    w.end - w.start === secs * 1000 && w.start >= Math.max(now,range.from) && w.end <= range.to &&
    finite(w.pop) && finite(w.wind) && w.pop >= 0 && w.pop <= 100 && w.wind >= 0);
  if (!choices.length) return {lines:['No verified outdoor window for this session.'], options:[]};
  if (!calendar || calendar.partial || calendar.events.some(e => e.allDay)) {
    return {lines:[calendar?.events.some(e => e.allDay) ? 'Check the all-day event before choosing a time.' :
      'Check the full calendar before choosing a time.'], options:[]};
  }
  const [scale,unit] = ({kmh:[1,'km/h'],ms:[1/3.6,'m/s'],kn:[0.539957,'kn']})[units.wind] || [0.621371,'mph'];
  const overlaps = w => calendar.events.find(e => e.start < w.end && e.end > w.start);
  const clash = overlaps(choices[0]);
  const lines = clash ? [clock(choices[0].start) + ' overlaps ' + clash.title + '.'] : [];
  const options = choices.filter(w => !overlaps(w)).slice(0,3).map(w => {
    const span = clock(w.start) + '–' + clock(w.end);
    return {...w, app:'fitness', reason:'Available ' + span + ', rain chance ' + Math.round(w.pop) +
      '%, wind ' + Math.round(w.wind) + ' km/h', title:span + ' · ' + Math.round(w.pop) + '% rain · ' +
      Math.round(w.wind*scale) + ' ' + unit};
  });
  if (!options.length) lines.push('All suitable departure times overlap Calendar.');
  return {lines,conflict:!!clash,options};
}

// Prioritise direct asks in the quoted preview. The inbox stays read-only,
// and neither the subject nor message content can trigger another tool.
export function inboxReview(input,data) {
  const source="Mail";
  const when=date=>Number.isSafeInteger(date) && date>0 && date<8640000000000000 ?
    new Date(date).toLocaleString("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}):"";
  if(input.view==="message") {
    if(!data.item)throw Error("unavailable");
    const {title,sender,address,date}=data.item;
    return {source,text:[title,[sender,address!==sender && address,when(date)].filter(Boolean).join(" · "),
      data.text||"This message has no readable text.",data.partial && "Partial message · Open Mail for the original."].filter(Boolean).join("\n\n")};
  }
  if(!Array.isArray(data.items))throw Error("unavailable");
  const ranked=data.items.map(item=>{
    const excerpt=(item.excerpt||"").replace(/\s+/g," ").trim();
    const sample=item.title+" "+excerpt;
    const reason=[];
    let score=0;
    if(item.starred){reason.push("Starred");score+=4;}
    if(/\b(?:deadline|overdue|due (?:by|on|today|tomorrow)|by (?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|tomorrow|noon|\d{1,2})|expires? (?:on|in|today|tomorrow))\b/i.test(sample)){
      reason.push("Possible deadline");score+=4;
    }
    if(/\b(?:action required|approval needed|requires? (?:your )?(?:approval|action)|please (?:reply|respond|review|confirm|send|approve|check|sign|pay)|(?:can|could|would|will) you|let me know|awaiting (?:your )?(?:reply|response)|rsvp)\b/i.test(sample)){
      reason.push("Request");score+=3;
    } else if(/\?(?:\s|$)/.test(sample) && !/unsubscribe/i.test(sample)){reason.push("Question");score+=2;}
    if(item.unread){reason.push("Unread");score++;}
    return {...item,when:when(item.date),excerpt,reason:reason.join(" · "),score};
  });
  const replies=input.view==="replies";
  const focus=input.view==="attention" || replies;
  const hits=focus?ranked.filter(r=>replies?/Request|Question/.test(r.reason):r.score>0).sort((a,b)=>b.score-a.score):ranked;
  const items=hits.slice(0,6);
  const n=hits.length, count=ranked.length;
  let title;
  if (!count) title=focus?"No active inbox threads to review.":"No matching inbox messages.";
  else if (!n) title=replies ? "No direct requests or questions found in these previews." :
    "I found no requests, stars or unread mail in these previews.";
  else if (focus) title=(n===1?"One email":n+" emails")+(replies?" may need a reply.":" may need your attention.");
  else title=(count===30?"At least ":"")+count+(input.view==="unread"?" unread":" matching")+(count===1?" inbox message.":" inbox messages.");
  const review=count ? [
    focus ? count+(count===1?" preview checked":" previews checked") : "",
    n>items.length ? items.length+" of "+n+" shown" : "",
    "Read status unchanged",
  ].filter(Boolean).join(" · ") : "";
  return {source,items,remaining:hits.slice(6),review,text:[title,...items.map((item,i)=>[i+1+". "+item.sender,item.title,item.reason,item.excerpt].filter(Boolean).join(" · "))].join("\n")};
}

async function relatedAnswer(input, data, options) {
  const source = appNames[input.app];
  if(input.view==="detail" && ["notes","people"].includes(input.app))
    return {source,text:[data.title,data.text||"No further details saved."].join("\n")};
  if(input.app==="mail" && ["attention","replies","unread","inbox","message","sender","topic"].includes(input.view))
    return inboxReview(input,data);
  if (input.app === 'notifications') {
    if (!Number.isSafeInteger(data.unread)) throw Error('unavailable');
    return {source,text:[data.unread ? data.unread + ' unread' : 'No unread notifications',
      ...data.apps.map(group => group.name + ' · ' + group.count)].join('\n')};
  }
  if (input.view === 'draft') {
    if (!options.run) throw Error('missing');
    const answer = await options.run({task:'reply',text:data.text},options.signal);
    options.signal.throwIfAborted();
    return {text:answer.text,review:'Draft · Review before sending.',reply:true};
  }
  if (!Array.isArray(data.items)) throw Error('unavailable');
  const title = ({people:'Recent contacts',notes:'Recent notes',reminders:'Upcoming and undated reminders',
    mail:input.view === 'recent' ? 'Recent mail' : 'Starred · last message received'})[input.app];
  const items = data.items.map(item => {
    const when = item.dueAt ? new Date(item.dueAt).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}) : '';
    return {...item,title:[when,item.title].filter(Boolean).join(' · ')};
  });
  return {source,items,text:[title, ...items.map(i=>i.title), !items.length && 'Nothing here right now.',
    data.more && 'Open ' + source + ' for more.'].filter(Boolean).join('\n')};
}

const allowed = (options,app) => options.allowed?.(app) !== false;
export async function readApp(input, body, options, date) {
  const {read,signal,report,verify,weather,store} = options;
  if (!allowed(options,input.app)) throw Error('permission');
  if (input.app === 'notifications') {
    if (!verify || !options.notifications) throw Error('unavailable');
    await readSummary(body,verify,signal,report);
    signal.throwIfAborted();
    return options.notifications();
  }
  const selected = verify && await selectedForecast(input, weather, signal, date);
  signal.throwIfAborted();
  // A failed identity check must never fall back to a data request.
  if (selected) await readSummary(body, verify, signal, report);
  const data = selected || (store ? await store.get(body,options) : await readSummary(body, read, signal, report));
  if (!allowed(options,input.app)) throw Error('permission');
  signal.throwIfAborted();
  return data;
}

export async function dayBrief(period, options, training = false) {
  if (period !== 'today' && period !== 'tomorrow') throw Error('unavailable');
  const now = Date.now();
  const range = lookupBody({app:'calendar', period}, null, new Date(now));
  const stop = new AbortController();
  const signal = AbortSignal.any([options.signal, stop.signal]);
  const apps = ['calendar','weather','fitness'];
  const read = async app => {
    try {
      if (!allowed(options,app)) return null;
      const body = lookupBody({app,period,dated:options.dated || training,
        weather:allowed(options,'weather') && allowed(options,'rides')},null,new Date(now));
      const data = await readApp({app,period}, body, {...options,signal}, range.date);
      return data?.state === 'ready' ? data : null;
    } catch (error) {
      signal.throwIfAborted();
      if (error.accountChanged || [401,403,409].includes(error.status) ||
          ['session','disabled','lookups'].includes(error.message)) throw error;
      return null;
    }
  };
  // A failed source leaves the other sections useful. Cancellation, access
  // loss or an owner change discards the entire brief and stops its siblings.
  let calendar, weather, fitness;
  try { [calendar, weather, fitness] = await Promise.all(apps.map(read)); }
  finally { stop.abort(); }
  options.signal.throwIfAborted();
  const agenda = briefCalendar(calendar,now);
  const summaries = [
    agenda,
    briefWeather(weather,range.date,options.units),
    briefFitness(fitness,agenda ? calendar : null,range,now),
  ];
  if (!summaries.some(Boolean)) throw Error('unavailable');
  const title = (period === 'tomorrow' ? 'Tomorrow' : 'Today') + ' · ' + dateLabel(range.date);
  const rows = apps.map((app,index) => {
    if (!allowed(options,app)) return {app,unavailable:true,lines:['Off in Hive settings.']};
    const summary = summaries[index] || {unavailable:true, lines:['Couldn’t check ' + appNames[app] + '.']};
    return {app, ...summary};
  });
  const fitnessRow = rows[2];
  const plan = !fitnessRow.unavailable && allowed(options,'weather') && allowed(options,'rides') &&
    trainingOptions(fitness,agenda ? calendar : null,range,now,options.units);
  const preview = () => {
    if (options.run && options.preview) options.preview({title,date:range.date,rows:rows.map(row=>({...row}))});
  };
  let focus = null;
  if (plan && (training || plan.options.length || plan.conflict)) {
    const lines = [...fitnessRow.lines,...plan.lines];
    fitnessRow.conflict = !!plan.conflict;
    if (fitness.place) fitnessRow.meta = fitness.place;
    const show = options => [...lines,...options.slice(0,training ? 3 : 1).map(w => w.title)];
    fitnessRow.lines = show(plan.options);
    if (plan.options.length) {
      fitnessRow.compare = fitness.sport === 'ride';
      fitnessRow.seconds = fitness.session.secs;
      preview();
      const choice = await choosePriority(plan.options,options.run,options.signal,
        'Select a training window with low rain and low wind for ' + period + '.');
      if (choice) fitnessRow.lines = show([choice,...plan.options.filter(w=>w!==choice)]);
      focus = (choice ? 'Hive Local suggests ' : 'Available from ') + clock((choice || plan.options[0]).start) +
        ' for ' + workoutLabel(fitness.session) + '.';
    }
  }
  if (training && !focus) {
    if (!allowed(options,'fitness')) focus='Turn on Fitness in Hive settings to check your plan.';
    else if (fitnessRow.unavailable) focus='I couldn’t confirm a workout for ' + period + '. Check your Fitness plan.';
    else if (fitness.kind !== 'session') focus=fitnessRow.lines[0];
    else if (!allowed(options,'rides') || !allowed(options,'weather')) focus='Turn on Weather and ride suggestions to compare times.';
    else focus=plan?.lines.at(-1) || 'No verified outdoor window for this session.';
  }
  if (!focus && !training && options.run) {
    const choices = rows.filter(row=>!row.unavailable).map(row => ({
      row,reason:row.app === 'calendar' ? (agenda && calendar.events.length ? 'Upcoming schedule' : 'No appointments') :
        row.app === 'weather' ? 'Forecast, precipitation chance ' + (weather.days.find(d=>d.date===range.date)?.precipitationChance ?? 'unknown') :
        row.conflict ? 'Training overlaps an event' : 'Training status ' + fitness.kind,
    }));
    preview();
    const chosen = await choosePriority(choices,options.run,options.signal,period);
    if (chosen) focus = 'Hive Local · ' + chosen.row.lines[0];
  }
  options.signal.throwIfAborted();
  options.observe?.({calendar:agenda ? calendar : null,weather:summaries[1] ? weather : null,fitness,range,plan});
  const text = [title, ...(focus ? [focus] : []), ...rows.map(row => [appNames[row.app] + (row.meta ? ' · ' + row.meta : ''), ...row.lines].join('\n'))].join('\n\n');
  return { text, brief:{date:range.date,title,rows,focus} };
}

// These are the verified facts. Generated commentary is separate and cannot drive actions.
export async function localAppAnswer(input, options) {
  const { locate, signal, units = {} } = options;
  signal.throwIfAborted();
  if (input.clarify === 'confirm') return { text: 'Check the forecast for ' + input.place + '?', needsPlace:true };
  if (input.clarify) return { text:input.clarify === 'date' ? dateHelp : locationHelp, needsPlace:input.clarify === 'place' };
  if (globalThis.navigator?.onLine === false) throw Error('offline');
  if (input.app === 'day') return dayBrief(input.period, options, input.training);
  const draft=input.app==='mail' && (input.view==='draft' || input.reply);
  if (!allowed(options,input.app) || (draft && !allowed(options,'drafts'))) throw Error('permission');
  if (draft && !options.run) throw Error('missing');
  const location = input.nearby ? await locate(signal) : undefined;
  signal.throwIfAborted();
  if (input.nearby && !location) return { text: 'I couldn’t get your location. ' + locationHelp, needsPlace:true };
  const body = lookupBody({...input,weather:allowed(options,'weather') && allowed(options,'rides'),
    dated:input.app === 'fitness' && (!allowed(options,'weather') || !allowed(options,'rides'))}, location);
  const data = await readApp(input, body, options);
  if(input.app==="mail" && input.view==="message" && data?.state==="changed")
    return {source:"Mail",text:"That conversation has changed. Check your inbox again for the latest message."};
  if (input.view === 'draft' && ['changed','review'].includes(data?.state))
    return {source:'Mail',text:data.state === 'changed' ? 'This thread has changed. Check Mail before replying.' :
      'Open Mail to review the complete message.'};
  if (data?.state === 'location_required') return { text: 'I couldn’t find a synced Weather place. ' + locationHelp, needsPlace:true };
  if (data?.state === 'place_not_found') return { text: 'I couldn’t identify that place. ' + locationHelp, needsPlace:true };
  if (data?.state === 'empty' && ['markets','fitness'].includes(input.app)) return { text: input.app === 'fitness' ?
    'Open Fitness to sync your training plan, then ask again.' : 'You have no holdings in Markets.', source: appNames[input.app], ...(input.app==='markets'?{market:{owned:0}}:{}) };
  if (data?.state !== 'ready') throw Error('unavailable');
  if (draft && input.view==='message') {
    if (!allowed(options,'drafts')) throw Error('permission');
    const text=data.text?.split(/\n(?:On .+ wrote:|>+|-- ?\r?\n)/i)[0].trim();
    if (data.partial || !text || text.length>1000) return {source:'Mail',text:'Review the complete message before drafting a reply. It is too long or incomplete here.'};
    return relatedAnswer({app:'mail',view:'draft'},{text},options);
  }
  const name = data.device ? (data.saved ? 'Weather · Saved' : 'Weather') : 'Weather · Open-Meteo';
  const source = input.app === 'weather' ? name + ' · ' + clock(data.fetchedAt, data.timezone) : appNames[input.app];
  switch (input.app) {
    case 'weather': return { text: weatherAnswer(input.period, data, units), source };
    case 'fitness': return { text: fitnessAnswer(input.period, data, body.date), source };
    case 'chats': {
      if(!Array.isArray(data.items))throw Error('unavailable');
      const total=data.items.reduce((sum,item)=>sum+item.count,0);
      const lines=data.items.map(r=>({title:r.title+' · '+r.count+' unread'}));
      return {source,text:[total?total+' unread in the chats shown':'No unread direct chats.',...lines.map(r=>r.title)].join("\n"),
        review:total?'Counts only · Messages unopened':undefined};
    }
    case 'mail': case 'notes': case 'people': case 'reminders': case 'notifications':
      return relatedAnswer(input,data,options);
    case 'markets': return {text:marketsAnswer(data), source,
      market:{...data,summary:input.view!=="allocation"}};
    case 'calendar': {
      const text=calendarAnswer(body,data);
      const lines=data.events.slice(0,8).map(e=>({title:e.title,text:e.allDay?'All day':clock(e.start)+'–'+clock(e.end)}));
      return {text,source,lines};
    }
    default: throw Error('unavailable');
  }
}
