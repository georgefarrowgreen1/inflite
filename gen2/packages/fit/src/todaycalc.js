// Today's figures that are worked out, not drawn (today.js draws them). Pure: no page, no network.

// The configured week is in minutes. Unknown or malformed availability must never be presented as a real total.
export function weekAvailableSeconds(days) {
  if (!Array.isArray(days) || days.length !== 7 || days.some(n => !Number.isFinite(n) || n < 0 || n > 1440)) return null;
  return days.reduce((total, n) => total + n * 60, 0);
}

// How ready you are, out of 100: from your form (training stress balance), and the morning's check-in where it's all
// said (feel: { sleep, legs, mood }, each 0 poor, 1 so-so, 2 good), and your night from Garmin where there's one
// (night: fitness/rhythm.js nightOf: HRV low or falling all week, resting heart rate up, a short night or three, the
// last two not where the check-in says you slept well; and a good night, a little up). → { v, tone, word }
export function readinessOf(tsb, feel = null, night = null) {
  let v = 64 + tsb * 1.1;
  const said = feel && ["sleep", "legs", "mood"].every((k) => feel[k] != null);
  if (said) for (const k of ["sleep", "legs", "mood"]) v += feel[k] === 0 ? -11 : feel[k] === 2 ? 7 : 0;
  if (night) v += (night.hrvLow ? -10 : 0) + (night.rhrUp ? -8 : 0) + (night.trendLow ? -8 : 0) + ((night.short || night.debt) && !(said && feel.sleep === 2) ? -6 : 0) + (night.green ? 5 : 0);
  v = Math.round(Math.max(15, Math.min(97, v)));
  const tone = v >= 80 ? "good" : v >= 58 ? "steady" : "easy";
  return { v, tone, word: { good: "Ready", steady: "Steady", easy: "Go easy" }[tone] };
}
// The same, come apart into what it's made of: sleep, body and legs, whose `got` add up to v exactly. The 64 it begins at is
// shared out, 18, 19 and 27: that's a choice, and not a measurement. The most each could be is 30, 26 and 44, which is 100.
// Null where a part would be under nothing or over its most, or where the 15 or the 97 held it: nothing's ever moved from
// one part to another to make them fit. Only the legs' (form) is ever a fraction, so it's what the other two leave.
export function partsOf(tsb, feel = null, night = null) {
  const said = feel && ["sleep", "legs", "mood"].every((k) => feel[k] != null), felt = (k) => (!said ? 0 : feel[k] === 0 ? -11 : feel[k] === 2 ? 7 : 0);
  const sleep = 18 + felt("sleep") + (night && (night.short || night.debt) && !(said && feel.sleep === 2) ? -6 : 0) + (night?.green ? 5 : 0);
  const body = 19 + felt("mood") + (night?.hrvLow ? -10 : 0) + (night?.trendLow ? -8 : 0) + (night?.rhrUp ? -8 : 0);
  const legs = 27 + tsb * 1.1 + felt("legs"), all = sleep + body + legs;
  if (!(all >= 15 && all <= 97) || [[sleep, 30], [body, 26], [legs, 44]].some(([n, most]) => !(n >= 0 && n <= most))) return null;
  return [{ what: "sleep", got: sleep, of: 30 }, { what: "body", got: body, of: 26 }, { what: "legs", got: readinessOf(tsb, feel, night).v - sleep - body, of: 44 }];
}
// A day of the week, as its ring has it: ridden, missed (planned, gone by, not ridden), still to come, or rest. A day
// before the plan (or Rhythm) began wasn't planned. id: what was planned (null for rest); did: activities that day.
export function dayKindOf({ day, today, began = -Infinity, id = null, did = 0 }) {
  const planned = day >= began ? id : null;
  return did ? "did" : planned && day < today ? "missed" : planned ? "plan" : "rest";
}
// A ride's ring in the colour of how hard it is, by its intensity factor: zone 2, 3, 4 or 6
export const toneOfIF = (iF) => (iF >= 0.95 ? "z6" : iF >= 0.84 ? "z4" : iF >= 0.76 ? "z3" : "z2");

// The adaptive plan: a hard day met with low readiness (under 58), not yet ridden or changed, moved to the first day in
// the next three that's easy or rest and not changed either, that day's session (or rest) coming to today instead.
// Only ever offered: today.js asks before anything moves. days: Rhythm's days ({ date, id, hard, missed }), dates the
// start of each day. → { day, give, take } (give: what today rides instead, null for rest; take: today's hard session)
export function adaptiveMove(ready, days, today, swaps = {}, ridden = false) {
  if (!ready || !(ready.v < 58) || ridden || !Array.isArray(days)) return null;
  const now = days.find(d => d.date === today);
  if (!now?.hard || !now.id || swaps[today] !== undefined) return null;
  const to = days.find(d => d.date > today && d.date - today < 3.5 * 864e5 && !d.hard && !d.missed && swaps[d.date] === undefined);
  return to ? { day: to.date, give: to.id ?? null, take: now.id } : null;
}

