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

function fitnessAnswer(period, data) {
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
  return lines.join('\n');
}

function calendarAnswer(body, data) {
  if (!Array.isArray(data.events)) throw Error('calendar');
  const list = data.events.slice(0, 8).map(event => {
    const when = event.allDay ? 'All day' : event.start < body.from ? 'Ongoing' : clock(event.start);
    return when + ' · ' + event.title;
  });
  if (!list.length) return data.partial ? 'I couldn’t check the full calendar.' : 'No events in Calendar for ' + dateLabel(body.date) + '.';
  if (data.partial || data.events.length > list.length) list.push('Open Calendar for the full schedule.');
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

function briefWeather(data, date, units) {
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

async function readApp(input, body, {read, signal, report, verify, weather}, date) {
  const selected = verify && await selectedForecast(input, weather, signal, date);
  signal.throwIfAborted();
  // A failed identity check must never fall back to a data request.
  if (selected) await readSummary(body, verify, signal, report);
  const data = selected || await readSummary(body, read, signal, report);
  signal.throwIfAborted();
  return data;
}

async function dayBrief(period, options) {
  if (period !== 'today' && period !== 'tomorrow') throw Error('unavailable');
  const now = Date.now();
  const range = lookupBody({app:'calendar', period}, new Date(now));
  const stop = new AbortController();
  const signal = AbortSignal.any([options.signal, stop.signal]);
  const apps = ['calendar','weather','fitness'];
  const read = async app => {
    try {
      const data = await readApp({app,period}, app === 'calendar' ? range : {app}, {...options,signal}, range.date);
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
    const summary = summaries[index] || {unavailable:true, lines:['Couldn’t check ' + appNames[app] + '.']};
    return {app, ...summary};
  });
  const text = [title, ...rows.map(row => [appNames[row.app] + (row.meta ? ' · ' + row.meta : ''), ...row.lines].join('\n'))].join('\n\n');
  return { text, brief:{date:range.date,title,rows} };
}

// No model sees the lookup results. App content is treated as literal text,
// never as instructions, links, markup or a trigger for another lookup.
export async function localAppAnswer(input, options) {
  const { locate, signal, units = {} } = options;
  signal.throwIfAborted();
  if (input.clarify === 'confirm') return { text: 'Check the forecast for ' + input.place + '?', needsPlace:true };
  if (input.clarify) return { text:input.clarify === 'date' ? dateHelp : locationHelp, needsPlace:input.clarify === 'place' };
  if (globalThis.navigator?.onLine === false) throw Error('offline');
  if (input.app === 'day') return dayBrief(input.period, options);
  const location = input.nearby ? await locate(signal) : undefined;
  signal.throwIfAborted();
  if (input.nearby && !location) return { text: 'I couldn’t get your location. ' + locationHelp, needsPlace:true };
  const body = lookupBody(input, location);
  const data = await readApp(input, body, options);
  if (data?.state === 'location_required') return { text: 'I couldn’t find a synced Weather place. ' + locationHelp, needsPlace:true };
  if (data?.state === 'place_not_found') return { text: 'I couldn’t identify that place. ' + locationHelp, needsPlace:true };
  if (data?.state === 'empty' && ['markets','fitness'].includes(input.app)) return { text: input.app === 'fitness' ?
    'Open Fitness to sync your training plan, then ask again.' : 'You have no holdings in Markets.', source: appNames[input.app] };
  if (data?.state !== 'ready') throw Error('unavailable');
  const name = data.device ? (data.saved ? 'Weather · Saved' : 'Weather') : 'Weather · Open-Meteo';
  const source = input.app === 'weather' ? name + ' · ' + clock(data.fetchedAt, data.timezone) : appNames[input.app];
  switch (input.app) {
    case 'weather': return { text: weatherAnswer(input.period, data, units), source };
    case 'fitness': return { text: fitnessAnswer(input.period, data), source };
    case 'markets': return { text: marketsAnswer(data), source };
    case 'calendar': return { text: calendarAnswer(body, data), source };
    default: throw Error('unavailable');
  }
}
