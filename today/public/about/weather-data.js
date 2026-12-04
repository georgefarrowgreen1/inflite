export const londonForecast = "https://api.open-meteo.com/v1/forecast?" + new URLSearchParams({
  latitude: "51.5072",
  longitude: "-0.1276",
  current: "temperature_2m,weather_code,is_day,wind_speed_10m,wind_gusts_10m",
  hourly: "temperature_2m",
  daily: "temperature_2m_max,temperature_2m_min",
  wind_speed_unit: "kmh",
  timeformat: "unixtime",
  timezone: "Europe/London",
  forecast_days: "2",
});

export function londonConditions(data, at = Date.now() / 1000) {
  const { current, hourly, daily } = data || {};
  const time = current?.time;
  const temperature = current?.temperature_2m;
  const code = current?.weather_code;
  const age = at - time;
  if (!Number.isFinite(time) || age < -900 || age > 2700 ||
      !Number.isFinite(temperature) || !Number.isInteger(code) || ![0, 1].includes(current.is_day)) return null;

  const now = Math.max(time, at);
  const today = Array.isArray(daily?.time) ? daily.time.findLastIndex(time => Number.isFinite(time) && time <= now) : -1;
  const upcoming = [];
  const times = Array.isArray(hourly?.time) ? hourly.time : [];
  for (const [index, at] of times.entries()) {
    const value = hourly.temperature_2m?.[index];
    if (Number.isFinite(at) && at > now && at <= now + 2 * 86400 && Number.isFinite(value)) upcoming.push({ time: at, temperature: value });
    if (upcoming.length === 2) break;
  }
  return {
    temperature,
    code,
    day: current.is_day === 1,
    windy: current.wind_speed_10m >= 30 || current.wind_gusts_10m >= 45,
    high: daily?.temperature_2m_max?.[today] ?? null,
    low: daily?.temperature_2m_min?.[today] ?? null,
    upcoming,
  };
}
