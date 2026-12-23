// Keep location parsing on the device for Local. Web uses the same rules.
import { requestsWeatherLocation } from './intent.js';
export { requestsWeatherLocation };

const POSTCODE = '(?:GIR\\s*0AA|[A-Z]{1,2}\\d[A-Z0-9]?\\s*\\d[A-Z]{2})';
const UK_POSTCODE = new RegExp('^' + POSTCODE + '$', 'i');
const WEATHER = /\b(?:weather|forecast|rain(?:y|ing)?|snow(?:y|ing)?|temperature|humidity|wind(?:y)?|sunshine|cloud(?:y| cover))\b/i;
const TECHNICAL = /^(?:(?:can|could|would) you\s+)?(?:please\s+)?(?:implement|fix|debug|build|deploy|write|refactor|test)\b|\b(?:weather|forecast)\s+(?:api|endpoint|component|schema|function|app (?:bug|issue))\b/i;
const PLACE = /^[\p{L}][\p{L}\p{M} .'’,-]{1,99}$/u;
const TIME_SUFFIX = /\s+(?:(?:right )?now|today|tonight|tomorrow(?: (?:morning|afternoon|evening))?|this (?:morning|afternoon|evening|weekend|week)|(?:on |next )?(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)|(?:for )?the next \d{1,2} days)$/i;
const LOCATION_QUESTION = /\b(?:which|what) (?:city|town|place|location|post(?:al )?code|zip code)\b|\bwhere (?:are you|should (?:i|we) look|would you like (?:the|a) forecast)\b/i;

export function normalizeUkPostcode(value) {
  if (typeof value !== 'string' || !UK_POSTCODE.test(value.trim())) return null;
  const code = value.trim().toUpperCase().replace(/\s+/g, '');
  return code.slice(0, -3) + ' ' + code.slice(-3);
}

export function placeName(value) {
  const text = value?.trim().replace(/[?!.,]+$/, '').replace(TIME_SUFFIX, '').trim();
  const quoted = /^(?:"([^"]+)"|“([^”]+)”|'([^']+)')$/.exec(text || '');
  const name = quoted ? quoted.slice(1).find(Boolean).trim() : text;
  if (!name || !PLACE.test(name) || /^(?:my|our|your|here|home|there|on|at|now|the next|this|next|today|tonight|tomorrow)\b/i.test(name)) return null;
  return name;
}

export function weatherIntent(prompt, previousPrompts = []) {
  if (typeof prompt !== 'string') return null;
  const message = prompt.trim();
  if (!message || message.length > 500 || /[\r\n\u0000-\u001f\u007f]/.test(message) || TECHNICAL.test(message)) return null;
  const previous = Array.isArray(previousPrompts) ? previousPrompts : [previousPrompts];
  const explicit = normalizeUkPostcode(message);
  if (explicit) return { kind: 'postcode', postcode: explicit };

  const recentWeather = previous.some(text => typeof text === 'string' && WEATHER.test(text));
  const last = previous.at(-1);
  const asksLocation = typeof last === 'string' && LOCATION_QUESTION.test(last);
  if (requestsWeatherLocation(message, previous)) return { kind: 'coordinates' };
  const unquoted = message.replace(/"[^"]+"|“[^”]+”|`[^`]+`/g, ' ');
  if (!WEATHER.test(unquoted)) {
    const name = recentWeather && asksLocation ? placeName(message) : null;
    return name ? { kind: 'place', name } : null;
  }
  // These words describe how to use Weather, and do not request real data.
  if (/^(?:how (?:do|can|does|should)|why|explain|compare (?:weather |forecast )?(?:models|providers)|what (?:does|do|is a))\b/i.test(message) &&
      !/\b(?:look up|check|find) the (?:latest |current )?(?:weather|forecast)\b/i.test(message)) return null;
  const candidates = [...message.matchAll(new RegExp('\\b' + POSTCODE + '\\b', 'gi'))].map(match => normalizeUkPostcode(match[0]));
  const postcodes = [...new Set(candidates)];
  if (postcodes.length > 1) return { kind: 'missing' };
  if (postcodes.length === 1) return { kind: 'postcode', postcode: postcodes[0] };
  const name = placeName(message.match(/\b(?:in|near|for|at)\s+(.+)$/i)?.[1]);
  return name ? { kind: 'place', name } : { kind: 'missing' };
}
