const c = (t = /* @__PURE__ */ new Date()) => {
  const e = new Date(t);
  return `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, "0")}-${String(e.getDate()).padStart(2, "0")}`;
}, p = (t, e) => {
  const n = /* @__PURE__ */ new Date(t + "T12:00:00");
  return n.setDate(n.getDate() + e), c(n);
}, x = (t) => {
  const e = new Date(t);
  return c(e) + "T" + String(e.getHours()).padStart(2, "0") + ":" + String(e.getMinutes()).padStart(2, "0");
};
function M(t, e) {
  const n = t.slice(0, 10), a = e.slice(0, 10);
  return [n, e.endsWith("T00:00") && a > n ? p(a, -1) : a];
}
function b(t, e, n, a) {
  const o = n.slice(10) || "T09:00", r = a.slice(10) || "T10:00";
  return [t && t + o, e && (r === "T00:00" ? p(e, 1) : e) + r];
}
function $(t) {
  const e = new Date(t);
  if (!Number.isFinite(+e) || x(+e) !== t) throw Error("This local time does not exist. Choose another time.");
  return +e;
}
const k = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", L = (t) => t.allDay ? t.startDate : c(t.start);
function F(t, e, n) {
  return t.allDay ? t.startDate < n && t.endDate > e : t.start < (/* @__PURE__ */ new Date(n + "T00:00:00")).getTime() && t.end > (/* @__PURE__ */ new Date(e + "T00:00:00")).getTime();
}
const m = Date.UTC(2100, 0, 1), T = c(0), S = c(m - 1);
function E([t, e]) {
  return { from: Math.max(0, (/* @__PURE__ */ new Date(t + "T00:00:00")).getTime()), to: Math.min(m, (/* @__PURE__ */ new Date(e + "T00:00:00")).getTime()) };
}
function w(t) {
  return typeof t == "string" && /^\d{4}-\d{2}-\d{2}$/.test(t) && t >= T && t <= S && c(t + "T12:00:00") === t;
}
function N(t) {
  if (t.allDay) {
    const e = (Date.parse(t.endDate) - Date.parse(t.startDate)) / 864e5;
    if (!Number.isFinite(e) || e < 1 || e > 366) throw Error("Choose an all-day event lasting between 1 and 366 days.");
  } else {
    const { start: e, end: n } = t;
    if (!Number.isSafeInteger(e) || !Number.isSafeInteger(n) || e < 0 || n > m) throw Error("Choose event times between 1970 and 2100.");
    if (n <= e || n - e > 31 * 864e5) throw Error("Choose an end time after the start, within 31 days.");
  }
}
function C(t) {
  return t.allDay ? "All day" + (t.endDate > p(t.startDate, 1) ? " \xB7 through " + (/* @__PURE__ */ new Date(p(t.endDate, -1) + "T12:00:00")).toLocaleDateString() : "") : new Date(t.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + " \u2013 " + new Date(t.end).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
function I(t) {
  if (t.allDay) return (/* @__PURE__ */ new Date(t.startDate + "T12:00:00")).toLocaleDateString() + " \xB7 " + C(t);
  const e = new Date(t.start), n = new Date(t.end), a = { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" };
  return e.toLocaleString([], a) + " \u2013 " + n.toLocaleString([], a);
}
function O(t) {
  if (["calendar", "notes", "people"].includes(t.app)) return `/${t.app}/#item=${t.id}`;
  if (t.app === "mail") return t.id ? "/mail/#thread=" + t.id : "/mail/";
  if (t.app === "chats") return t.id ? "/chats/#open=" + t.id : "/chats/";
  if (t.app === "fitness") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(t.id || "")) return "/fitness/#day=" + t.id;
    if (/^r-[\w-]{8,64}$/.test(t.id || "")) return "/fitness/#routes";
  }
  return `/${t.app}/`;
}
function U(t) {
  const e = t.checklist?.length ?? t.checkCount ?? 0, n = t.checklist?.filter((a) => a.done).length ?? t.doneCount ?? 0;
  return { total: e, done: n, remaining: e - n };
}
function R({ email: t = "", phone: e = "" }) {
  if (t && (t.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(t))) throw Error("Check the email address, for example name@example.com.");
  if (e && (e.length > 40 || !/^[+\d ()#.*-]+$/.test(e))) throw Error("Check the phone number. Use up to 40 characters with digits, spaces, +, (), #, ., * or -.");
}
function Z(t) {
  const e = /* @__PURE__ */ new Map(), n = /* @__PURE__ */ new Map();
  for (const a of t) {
    if (a.chatOnly) continue;
    const o = a.email?.trim().toLowerCase(), r = a.phone?.replace(/[\s().-]/g, "");
    for (const [i, s] of [["email", o], ["phone", /^\+?\d{7,15}$/.test(r) && r]]) {
      if (!s) continue;
      const D = i + ":" + s, d = e.get(D);
      if (!d) {
        e.set(D, a);
        continue;
      }
      if (d.id !== a.id)
        for (const l of [d, a])
          n.has(l.id) || n.set(l.id, /* @__PURE__ */ new Set()), n.get(l.id).add(l[i]);
    }
  }
  return n;
}
function q(t, e) {
  const n = /* @__PURE__ */ new Date(t + "T12:00:00"), a = n.getDate();
  return n.setDate(1), n.setMonth(n.getMonth() + e + 1), n.setDate(0), n.setDate(Math.min(a, n.getDate())), c(n);
}
function z(t) {
  if (!t.formDraft) return t;
  if (t.allDay) {
    if (!w(t.firstDay)) return t;
    const a = w(t.lastDay) && t.lastDay >= t.firstDay ? t.lastDay : t.firstDay;
    return { ...t, startDate: t.firstDay, endDate: p(a, 1) };
  }
  const e = Date.parse(t.startLocal), n = Date.parse(t.endLocal);
  return Number.isFinite(e) ? { ...t, start: e, end: n > e ? n : e + 1 } : t;
}
const y = (t) => !t.allDay && Number.isFinite(t.start) && Number.isFinite(t.end) && t.end > t.start && !["reminders", "chats"].includes(t.source?.app);
function A(t) {
  const e = /* @__PURE__ */ new Set();
  let n;
  for (const a of t.filter(y).sort((o, r) => o.start - r.start))
    n && a.start < n.end && (e.add(a.id), e.add(n.id)), (!n || a.end > n.end) && (n = a);
  return e;
}
function H(t, e, n, a = Date.now()) {
  if (!w(e) || ![30, 60, 90].includes(n)) return [];
  const o = 15 * 6e4, r = n * 6e4, i = (/* @__PURE__ */ new Date(e + "T08:00:00")).getTime(), s = Math.min(m, (/* @__PURE__ */ new Date(e + "T18:00:00")).getTime()), D = Math.max(i, a, 0), d = [], l = t.filter(y).sort((f, g) => f.start - g.start);
  let u = i + Math.ceil((D - i) / o) * o;
  for (const f of [...l, { start: s, end: s }]) {
    if (f.end <= u) continue;
    const g = Math.min(f.start, s);
    for (let h = u; h + r <= g; h += 2 * 36e5)
      d.push({ start: h, end: h + r });
    if (u = Math.max(u, i + Math.ceil((f.end - i) / o) * o), u + r > s) break;
  }
  return d;
}
export {
  p as addDays,
  M as allDayFields,
  z as calendarDraft,
  R as checkContact,
  N as checkEventRange,
  U as checklistState,
  L as eventDay,
  I as eventRange,
  m as finalInstant,
  T as firstCalendarDay,
  S as lastCalendarDay,
  c as localDay,
  x as localInput,
  Z as matchingContacts,
  q as monthStep,
  A as overlappingEvents,
  F as overlaps,
  $ as parseLocal,
  O as pathOf,
  E as rangeTimes,
  H as timeOptions,
  b as timedFields,
  w as validCalendarDay,
  C as when,
  k as zone
};
