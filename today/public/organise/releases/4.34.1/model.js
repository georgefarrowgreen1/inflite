const n = (t = /* @__PURE__ */ new Date()) => {
  const e = new Date(t);
  return `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, "0")}-${String(e.getDate()).padStart(2, "0")}`;
}, i = (t, e) => {
  const a = /* @__PURE__ */ new Date(t + "T12:00:00");
  return a.setDate(a.getDate() + e), n(a);
}, r = (t) => {
  const e = new Date(t);
  return n(e) + "T" + String(e.getHours()).padStart(2, "0") + ":" + String(e.getMinutes()).padStart(2, "0");
};
function o(t) {
  const e = new Date(t);
  if (!Number.isFinite(+e) || r(+e) !== t) throw Error("This local time does not exist. Choose another time.");
  return +e;
}
const s = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", d = (t) => t.allDay ? t.startDate : n(t.start);
function p(t, e, a) {
  return t.allDay ? t.startDate < a && t.endDate > e : t.start < (/* @__PURE__ */ new Date(a + "T00:00:00")).getTime() && t.end > (/* @__PURE__ */ new Date(e + "T00:00:00")).getTime();
}
function l(t) {
  return t.allDay ? "All day" + (t.endDate > i(t.startDate, 1) ? " \xB7 through " + (/* @__PURE__ */ new Date(i(t.endDate, -1) + "T12:00:00")).toLocaleDateString() : "") : new Date(t.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + " \u2013 " + new Date(t.end).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
function u(t) {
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
  d as eventDay,
  n as localDay,
  r as localInput,
  p as overlaps,
  o as parseLocal,
  u as pathOf,
  l as when,
  s as zone
};
