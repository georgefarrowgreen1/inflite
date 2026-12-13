import { weatherIntent, normalizeUkPostcode, placeName } from './weather-intent.js';
import { requestsWeatherLocation } from './intent.js';

export const appNames = Object.freeze({ weather: 'Weather', fitness: 'Fitness', calendar: 'Calendar', markets: 'Markets', day: 'Day brief', notes:'Notes', people:'People', reminders:'Reminders', notifications:'Notifications', mail:'Mail' });

const days = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const dateWord = /\b(day after tomorrow|today|tomorrow|tonight|now|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;
const weatherWords = /\b(weather|forecast|temperature|rain(?:y|ing|fall)?|snow(?:y|ing)?|wind(?:y)?|sunny|sunshine|cloudy|showers?|thunderstorms?)\b/i;
const reading = /^(?:what(?:'?s| is| are| will| do| have)|how(?:'?s| is| are| much| hot| cold| warm| windy| wet)|when(?:'?s| is| will)|is (?:it|there|my)|will (?:it|there|we)|have i got|do i|check|show|tell me|give me|look up|get|find|fetch|pull(?: up)?|read|today'?s?|tomorrow'?s?|weather|forecast|temperature|rain|wind|my)\b/i;

// Only a direct question about the user's day can combine app data.
function asksForDayBrief(text) {
  return /^(?:show(?: me)? my day|what(?:'s| is) my day (?:looking )?like|what does my day look like|how does my day look)(?: (?:for )?(?:today|tomorrow))?$/i.test(text)
    || /^(?:(?:give me |show me )?(?:my |a )?(?:daily|day|morning) brief(?:ing)?(?: (?:for )?(?:today|tomorrow))?|brief me on (?:my day|today|tomorrow))$/i.test(text)
    || /^(?:show me |give me )?(?:(?:today|tomorrow)'s (?:day )?brief(?:ing)?|(?:a |my )?brief(?:ing)? for (?:today|tomorrow))$/i.test(text);
}

// Match direct reads only. Never route quoted text, pasted instructions,
// assistant content, writing tasks or mutations into a network request.
export function localDataRequest(message, previous, needsPlace = false) {
  if (!message || message.length > 240 || /[\n\r<>“”"\x60:;@/]|(?:^|\s)['‘]/.test(message)) return null;
  const text = message.replace(/[’‘]/g, "'").trim().replace(/\s+/g, ' ')
    .replace(/^(?:please )?(?:(?:can|could|would) you (?:please )?)?/i, '').replace(/[?!.]+$/, '').replace(/,? please$/i, '');
  const recent = text.match(/^(?:(?:show(?: me)?|list|check|read|what are|what's in) )?(?:my |the )?(?:latest |recent |open |unread |upcoming )?(notes|people|contacts|mail|emails|inbox|reminders|notifications)(?: in inflite)?$/i);
  if (recent) {
    const kind = recent[1].toLowerCase();
    if (['mail','emails','inbox'].includes(kind)) return /\bunread\b/i.test(text) ? null : {app:'mail',view:'recent'};
    return {app:kind === 'contacts' ? 'people' : kind};
  }
  if (/^(?:(?:show(?: me)?|check|list) (?:my )?(?:starred|important|unanswered) (?:mail|emails)|(?:which|what) (?:starred |important )?emails (?:need (?:a )?reply|do i need to (?:reply|respond) to)|what needs (?:a |my )?reply)$/i.test(text))
    return {app:'mail',view:'follow-up'};
  if (/^(?:can i fit (?:in )?(?:(?:a|my) )?(?:planned )?(?:training|session|ride|run|workout)(?: in)?|when (?:can|should) i (?:ride|run|train|work out)|(?:what's|what is) the best time to (?:ride|run|train))(?: (today|tomorrow))?$/i.test(text))
    return {app:'day',period:/tomorrow$/i.test(text) ? 'tomorrow' : 'today',training:true};
  if (!text || /\b(?:privacy|private|permissions?|access|connected|safe|settings|protected|encrypted|secure|shared|explain|never|without|don't|do not|offline|avoid|example|hypothetical|app bug|code|api|widget|component|script|implement|debug|fix|prompt|quote|message|email|draft|write|rewrite|cancel|book|schedule a|reschedule|add|delete|move|send|change|update my|share|save|remove)\b/i.test(text)) return null;
  const prior = previous?.app === 'weather' ? previous : null;
  const period = text.match(dateWord)?.[0].toLowerCase();
  const placeContext = prior?.place ? {place:prior.place} : prior?.postcode ? {postcode:prior.postcode} : prior?.nearby ? {nearby:true} : {};
  const follow = period && /^(?:(?:and|how about|what about) )?(?:today|tomorrow|(?:the )?day after tomorrow|now|(?:on )?\w+day|tonight)(?: instead)?$/i.test(text);
  if (asksForDayBrief(text)) return { app:'day', period:period || 'today' };
  if (follow && ['calendar','fitness','day'].includes(previous?.app) && ['today','tomorrow'].includes(period))
    return { app:previous.app, period, ...(previous.training ? {training:true} : {}) };
  if (follow && prior) {
    if (needsPlace || prior.clarify === 'confirm') return { app:'weather', period, clarify:'place' };
    return { app:'weather', ...placeContext, period };
  }
  if (prior && normalizeUkPostcode(text)) return { app:'weather', postcode:normalizeUkPostcode(text), period:prior.period };
  if (prior && !weatherWords.test(text) && requestsWeatherLocation(text, ['Weather'])) return { app:'weather', nearby:true, period:period || prior.period };
  if (prior && /^in /i.test(text)) return localDataRequest('Weather ' + text, prior, needsPlace);
  if (prior && /^(?:and |(?:how|what) about )?(?:the )?(?:rain|wind|snow|temperature|showers|sunshine)(?: (?:today|tomorrow|tonight|now))?$/i.test(text))
    return localDataRequest('Check ' + text, prior, needsPlace);
  // A bare place name can also be ordinary conversation. Offer a local
  // confirmation instead of sending any ambiguous free text to a geocoder.
  if (prior && needsPlace && !reading.test(text) && !period && !weatherWords.test(text) &&
      !/^(?:yes|no|ok|thanks?|thank|hi|hello|stop|forget|i|you|we|let|why|how|what|who|where|please|never|not)\b/i.test(text) &&
      text.length <= 48 && text.split(' ').length <= 4 && placeName(text) === text)
    return { app:'weather', place:text, period:prior.period, clarify:'confirm' };
  if (!reading.test(text)) return null;
  const temperature = /^(?:how (?:hot|cold|warm|wet) (?:will it be|is it)|(?:will it be|is it) (?:hot|cold|warm|wet))\b/i.test(text);
  if (weatherWords.test(text) || temperature) {
    const query = text.replace(/\b(?:the )?day after tomorrow\b/i, 'tomorrow')
      .replace(/\bfor (?:today|tomorrow) in /i, 'in ')
      .replace(/ like(?= (?:today|tomorrow|tonight|right now|on \w+day)\b|$)/i, '')
      .replace(/\b(?:in the|this|tomorrow) (?:morning|afternoon|evening)\b/i, ' ')
      .replace(/\b(?:sunny|showers?|thunderstorms?|rainfall|snowy|hot|cold|warm|wet)\b/i, 'weather')
      .replace(/\s+/g, ' ').trim()
      .replace(/ for (?:my |a )?(?:ride|walk|run|workout|cycle)$/i, '');
    const intent = weatherIntent(query);
    if (!intent) return null;
    const future = /\b(?:will|forecast|going to|later|morning|afternoon|evening)\b/i.test(text);
    const when = period || (prior?.period && !(prior.period === 'now' && future) ? prior.period : future ? 'today' : 'now');
    const request = { app: 'weather', period: when };
    if (/\b(?:yesterday|weekend|next week|last week|month|year|history|historical)\b/i.test(text)) request.clarify = 'date';
    if (intent?.kind === 'coordinates') return { ...request, nearby: true };
    if (intent?.kind === 'postcode') return { ...request, postcode: intent.postcode };
    if (intent?.kind === 'place') {
      const place = intent.name;
      // Never forward a sentence as a geocoding query.
      if (place.length > 64 || place.split(/\s+/).length > 5 || /\b(and|or|with|where|if|when|but|then|my|your|i|at|tomorrow|today|for|in|please|the next)\b/i.test(place))
        return { ...request, clarify: 'place' };
      return { ...request, place };
    }
    if (needsPlace || prior?.clarify === 'confirm' || /\b(?:in|near|at)\s|\b(?:home|postcode|location)\b/i.test(query))
      return { ...request, clarify:'place' };
    return { ...request, ...placeContext };
  }
  if (/\b(?:yesterday|week|weekend|last|month|year|history|ago|next|past)\b/i.test(text) || (period && !['now','today','tomorrow','tonight'].includes(period))) return null;
  const day = period === 'tomorrow' ? 'tomorrow' : 'today';
  if (/\b(?:remind|compare|advise|advice|should|would|could|if|hypothetically|design|meaning|mean|work|works|broken|error|help)\b/i.test(text)) return null;
  if (/\b(?:my (?:inflite )?(?:calendar|diary|agenda|schedule|meetings|appointments)|on (?:the |inflite )?calendar|(?:do i have|have i got) (?:any )?(?:events|meetings|appointments|plans|on)\b)\b/i.test(text))
    return { app: 'calendar', period: day };
  if (/\b(?:my (?:planned |inflite )?(?:ride|training|workout|workouts|session|fitness|run)|(?:today|tomorrow)'?s (?:ride|training|workout|session)|(?:in|from) (?:inflite )?fitness|do i have a (?:ride|workout|session)|(?:rest|ride) day)\b/i.test(text))
    return { app: 'fitness', period: day };
  if (day === 'today' && /^(?:(?:what(?:'?s| is| are)|how(?:'?s| is| are| much is)|show(?: me)?|check|give me|tell me)(?: the value of)? )?my (?:inflite |markets |investment |stock )?(?:portfolio|holdings)(?: value| summary| doing| performing| worth)?(?: right now| now| today)?$/i.test(text))
    return { app: 'markets' };
  return null;
}

export function lookupHint(input) {
  if (input.app === 'mail') return 'Mail · ' + (input.view === 'recent' ? 'Recent subjects' : 'Starred threads awaiting a reply');
  if (input.app === 'notifications') return 'Notifications · Unread counts on this device';
  if (input.app === 'day') return 'Calendar, Weather and Fitness · Online checks, local reply';
  const subject = input.nearby ? 'approximate location' : input.place || input.postcode;
  if (input.clarify === 'confirm') return 'Confirm the place before looking up Weather';
  return input.clarify ? 'More detail needed · Stays on device' :
    appNames[input.app] + (subject ? ' · ' + subject : '') + ' · Online lookup, local reply';
}

const pad = value => String(value).padStart(2, '0');
const localDate = date => date.getFullYear() + '-' + pad(date.getMonth()+1) + '-' + pad(date.getDate());

// Construct the small, explicit wire payload here. Even if the caller has a
// prompt, prior turns or selected sources, none is spread into this request.
export function lookupBody(input, location, now = new Date()) {
  const { app } = input;
  if (app === 'day') throw Error('The day brief is assembled on this device.');
  if (app === 'mail') return input.view === 'draft'
    ? {app,view:'draft',threadId:input.threadId,messageId:input.messageId}
    : {app,view:input.view};
  if (app === 'fitness' && (input.period === 'tomorrow' || input.dated)) {
    const {date} = lookupBody({app:'calendar',period:input.period},null,now);
    return {app,date,weather:input.weather !== false};
  }
  if (app === 'calendar') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + Number(input.period === 'tomorrow'));
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return { app, from: +start, to: +end, date: localDate(start) };
  }
  if (app === 'weather') {
    if (input.nearby) return { app, location };
    if (input.place) return { app, place: input.place };
    if (input.postcode) return { app, postcode: input.postcode };
  }
  return { app };
}

export function forecastDate(at, zone, period) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, year:'numeric', month:'2-digit', day:'2-digit' }).formatToParts(at);
  const get = key => parts.find(part => part.type === key).value;
  const date = new Date(Date.UTC(+get('year'), +get('month') - 1, +get('day')));
  const weekday = days.indexOf(period);
  const plus = period === 'tomorrow' ? 1 : period === 'day after tomorrow' ? 2 :
    weekday >= 0 ? (weekday - date.getUTCDay() + 7) % 7 : 0;
  date.setUTCDate(date.getUTCDate() + plus);
  return date.toISOString().slice(0, 10);
}
