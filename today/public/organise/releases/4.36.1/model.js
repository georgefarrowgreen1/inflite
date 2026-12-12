const n = (t = /* @__PURE__ */ new Date()) => {
  const e = new Date(t);
  return `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, "0")}-${String(e.getDate()).padStart(2, "0")}`;
}, i = (t, e) => {
  const a = /* @__PURE__ */ new Date(t + "T12:00:00");
  return a.setDate(a.getDate() + e), n(a);
}, o = (t) => {
  const e = new Date(t);
  return n(e) + "T" + String(e.getHours()).padStart(2, "0") + ":" + String(e.getMinutes()).padStart(2, "0");
};
function p(t) {
  const e = new Date(t);
  if (!Number.isFinite(+e) || o(+e) !== t) throw Error("This local time does not exist. Choose another time.");
  return +e;
}
const D = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", l = (t) => t.allDay ? t.startDate : n(t.start);
function c(t, e, a) {
  return t.allDay ? t.startDate < a && t.endDate > e : t.start < (/* @__PURE__ */ new Date(a + "T00:00:00")).getTime() && t.end > (/* @__PURE__ */ new Date(e + "T00:00:00")).getTime();
}
const r = Date.UTC(2100, 0, 1), s = n(0), d = n(r - 1);
function u([t, e]) {
  return { from: Math.max(0, (/* @__PURE__ */ new Date(t + "T00:00:00")).getTime()), to: Math.min(r, (/* @__PURE__ */ new Date(e + "T00:00:00")).getTime()) };
}
function f(t) {
  return typeof t == "string" && /^\d{4}-\d{2}-\d{2}$/.test(t) && t >= s && t <= d && n(t + "T12:00:00") === t;
}
function g(t) {
  if (t.allDay) {
    const e = (Date.parse(t.endDate) - Date.parse(t.startDate)) / 864e5;
    if (!Number.isFinite(e) || e < 1 || e > 366) throw Error("Choose an all-day event lasting between 1 and 366 days.");
  } else {
    const { start: e, end: a } = t;
    if (!Number.isSafeInteger(e) || !Number.isSafeInteger(a) || e < 0 || a > r) throw Error("Choose event times between 1970 and 2100.");
    if (a <= e || a - e > 31 * 864e5) throw Error("Choose an end time after the start, within 31 days.");
  }
}
function m(t) {
  return t.allDay ? "All day" + (t.endDate > i(t.startDate, 1) ? " \xB7 through " + (/* @__PURE__ */ new Date(i(t.endDate, -1) + "T12:00:00")).toLocaleDateString() : "") : new Date(t.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + " \u2013 " + new Date(t.end).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
function h(t) {
  if (["calendar", "notes", "people"].includes(t.app)) return `/${t.app}/#item=${t.id}`;
  if (t.app === "mail") return t.id ? "/mail/#thread=" + t.id : "/mail/";
  if (t.app === "chats") return t.id ? "/chats/#open=" + t.id : "/chats/";
  if (t.app === "fitness") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(t.id || "")) return "/fitness/#day=" + t.id;
    if (/^r-[\w-]{8,64}$/.test(t.id || "")) return "/fitness/#routes";
  }
  return `/${t.app}/`;
}
export {
  i as addDays,
  g as checkEventRange,
  l as eventDay,
  r as finalInstant,
  s as firstCalendarDay,
  d as lastCalendarDay,
  n as localDay,
  o as localInput,
  c as overlaps,
  p as parseLocal,
  h as pathOf,
  u as rangeTimes,
  f as validCalendarDay,
  m as when,
  D as zone
};
