// A read-only view of Weather. Only load its public code on an explicit
// lookup, never start the app, refresh location, or expose the place list.
export async function weatherSummary(context, signal) {
  const { user, mounted } = context() || {};
  if (!user || signal.aborted) return null;
  if (!mounted && !localStorage.getItem("wx:acct")) return null;
  const [{ keptWx, savedPlaces, store, cell }, { label }, core] = await Promise.all([
    import("/weather/data.js"), import("/weather/codes.js"), mounted ? import("/weather/roof/core.js") : null,
  ]);
  if (signal.aborted || context()?.user !== user) return null;
  const account = store.get("wx:acct");
  if (account && account.id !== user) return null;
  let wx;
  if (core?.S.wx) {
    // S.wx already includes the local tuning and rain adjustments displayed
    // in the day sheet. A place change can precede its new forecast.
    const selected = core.place();
    const active = core.S.wx;
    if (core.S.acct?.id !== user || core.S.ask || !selected || selected.lat !== active.place.lat ||
        selected.lon !== active.place.lon || selected.standin) return null;
    wx = active;
  } else {
    if (account?.id !== user || core?.S.ask || core?.looking()) return null;
    const places = savedPlaces(), index = store.get("wx:cur");
    const selected = places[Number.isInteger(index) && index >= 0 ? index : 0];
    if (!selected || selected.standin) return null;
    const point = selected.lat.toFixed(2) + "," + selected.lon.toFixed(2);
    if (!Array.isArray(account.snap?.places) || !account.snap.places.includes(point)) return null;
    wx = keptWx(selected);
    if (!wx) return null;
    // When Hive opens first after a reload, use Weather's own calculations
    // without mounting a second instance or mutating its settings.
    const [skill, { oneRain }, { nowWall, keyOf }] = await Promise.all([
      import("/weather/skill.js"), import("/weather/agree.js"), import("/weather/format.js"),
    ]);
    if (signal.aborted || context()?.user !== user || store.get("wx:acct")?.id !== user ||
        store.get("wx:cur") !== index) return null;
    const now = nowWall(wx.place.offset), today = keyOf(now);
    const tune = store.get("wx:settings")?.tune !== false;
    if (tune && wx.skill?.skill) wx = skill.applyTuning(wx, wx.skill.skill, today);
    const past = skill.saidBefore(store.get("wx:said:" + cell(selected.lat, selected.lon)), Date.now());
    wx = skill.steady(wx, past, today);
    if (tune && wx.skill?.local) wx = skill.refine(wx, wx.skill.local, now);
    wx = oneRain(wx, now);
  }
  const { place, current, daily, fetchedAt } = wx;
  const age = Date.now() - fetchedAt;
  if (!Number.isFinite(fetchedAt) || age < 0 || age > 60 * 60000 || typeof place?.name !== "string" ||
      !place.name.trim() || !place.tz || !Array.isArray(daily)) return null;
  const valid = (value, min, max) => Number.isFinite(value) && value >= min && value <= max ? value : null;
  const temp = value => valid(value, -100, 75);
  const wind = value => valid(value, 0, 500);
  const condition = item => {
    const text = Number.isInteger(item.code) ? label(item.code, item.isDay) : null;
    return text === "Unknown" ? null : text;
  };
  const observed = current?.t - place.offset * 1000;
  const recent = observed >= Date.now() - 45 * 60000 && observed <= Date.now() + 15 * 60000;
  return {
    state:"ready", place:place.name.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, " ").trim().slice(0,100), timezone:place.tz, fetchedAt:new Date(fetchedAt).toISOString(),
    saved:age >= 10 * 60000 || !!core?.S.stale,
    current:recent ? { condition:condition(current), temperatureC:temp(current.temp),
      feelsLikeC:temp(current.feels), windKmh:wind(current.wind) } : null,
    days:daily.slice(0,18).map(day => ({ date:day.key, condition:condition(day), highC:temp(day.tmax),
      lowC:temp(day.tmin), precipitationChance:valid(day.popMax,0,100), gustKmh:wind(day.gustMax) })),
  };
}
