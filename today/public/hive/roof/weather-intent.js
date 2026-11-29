const weather = /\b(?:weather|forecasts?|temperatures?|rain(?:ing|fall)?|snow(?:ing|fall)?|wind(?:y|s)?|sunny|sunshine|showers?|thunderstorms?|conditions outside)\b/;
const location = /\b(?:(?:my |our |the )?current location|my location|near me|where (?:i am|we are)|here)\b/;
const suppliedLocation = /^(?:(?:please |use |check |for |at |around )*)(?:(?:my |our |the )?current location|my location|near me|where (?:i am|we are)|here)(?: please)?[.!?]*$/;
const unrelated = /\b(?:apis?|code|compile|developer|script|widget|example|simulate|mock|test|prompt|transcript|privacy|private|permissions?|store|save|track|collect|share|business|sales|revenue|financial)\b/;
const excluded = /\b(?:do not|don't|never|without|instead of|avoid|no need to|rather than)\b|^(?:(?:can|could|would) you )?(?:explain|describe|teach|why |how (?:do|does|can|could|should|would) )/;

function wording(value) {
  if (typeof value !== "string" || value.length > 500 || /[`"“”\r\n>]/.test(value)) return "";
  return value.normalize("NFKC").replace(/[’‘]/g, "'").toLowerCase().replace(/\s+/g, " ").trim();
}

export function requestsWeatherLocation(prompt, previousPrompts = []) {
  const text = wording(prompt);
  if (!text || !location.test(text) || unrelated.test(text) || excluded.test(text)) return false;
  if (weather.test(text)) return true;
  if (!suppliedLocation.test(text)) return false;
  const previous = Array.isArray(previousPrompts) ? previousPrompts : [previousPrompts];
  return previous.slice(-3).some(value => {
    const text = wording(value);
    return weather.test(text) && !unrelated.test(text) && !excluded.test(text);
  });
}
