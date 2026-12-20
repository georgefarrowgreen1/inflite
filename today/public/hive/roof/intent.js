// Current-turn location hint. It never grants access to a connector or a
// write operation: Local asks for approximate location only for live weather.
const weatherLanguage = /\b(?:weather|forecasts?|temperatures?|rain(?:ing|fall)?|snow(?:ing|fall)?|wind(?:y|s)?|sunny|sunshine|showers?|thunderstorms?|conditions outside)\b/;
const weatherLocationLanguage = /\b(?:(?:my |our |the )?current location|my location|near me|where (?:i am|we are)|here)\b/;
const weatherLocationReply = /^(?:(?:please |use |check |for |at |around )*)(?:(?:my |our |the )?current location|my location|near me|where (?:i am|we are)|here)(?: please)?[.!?]*$/;
const unrelatedLocationLanguage = /\b(?:apis?|code|compile|developer|script|widget|example|simulate|mock|test|prompt|transcript|privacy|private|permissions?|store|save|track|collect|share|business|sales|revenue|financial)\b/;
const excludedLocationLanguage = /\b(?:do not|don't|never|without|instead of|avoid|no need to|rather than)\b|^(?:(?:can|could|would) you )?(?:explain|describe|teach|why |how (?:do|does|can|could|should|would) )/;

function locationWording(value) {
  if (typeof value !== "string" || value.length > 500 || /[`"“”\r\n>]/.test(value)) return "";
  return value.normalize("NFKC").replace(/[’‘]/g, "'").toLowerCase().replace(/\s+/g, " ").trim();
}

export function requestsWeatherLocation(prompt, previousPrompts = []) {
  const text = locationWording(prompt);
  if (!text || !weatherLocationLanguage.test(text) || unrelatedLocationLanguage.test(text) || excludedLocationLanguage.test(text)) return false;
  if (weatherLanguage.test(text)) return true;
  if (!weatherLocationReply.test(text)) return false;
  const previous = Array.isArray(previousPrompts) ? previousPrompts : [previousPrompts];
  return previous.slice(-3).some(value => {
    const text = locationWording(value);
    return weatherLanguage.test(text) && !unrelatedLocationLanguage.test(text) && !excludedLocationLanguage.test(text);
  });
}
