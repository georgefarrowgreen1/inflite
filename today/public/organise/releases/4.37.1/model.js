const d = (t = /* @__PURE__ */ new Date()) => {
  const e = new Date(t);
  return `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, "0")}-${String(e.getDate()).padStart(2, "0")}`;
}, g = (t, e) => {
  const n = /* @__PURE__ */ new Date(t + "T12:00:00");
  return n.setDate(n.getDate() + e), d(n);
}, x = (t) => {
  const e = new Date(t);
  return d(e) + "T" + String(e.getHours()).padStart(2, "0") + ":" + String(e.getMinutes()).padStart(2, "0");
};
function M(t) {
  const e = new Date(t);
  if (!Number.isFinite(+e) || x(+e) !== t) throw Error("This local time does not exist. Choose another time.");
  return +e;
}
const C = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", b = (t) => t.allDay ? t.startDate : d(t.start);
function $(t, e, n) {
  return t.allDay ? t.startDate < n && t.endDate > e : t.start < (/* @__PURE__ */ new Date(n + "T00:00:00")).getTime() && t.end > (/* @__PURE__ */ new Date(e + "T00:00:00")).getTime();
}
const h = Date.UTC(2100, 0, 1), T = d(0), S = d(h - 1);
function k([t, e]) {
  return { from: Math.max(0, (/* @__PURE__ */ new Date(t + "T00:00:00")).getTime()), to: Math.min(h, (/* @__PURE__ */ new Date(e + "T00:00:00")).getTime()) };
}
function w(t) {
  return typeof t == "string" && /^\d{4}-\d{2}-\d{2}$/.test(t) && t >= T && t <= S && d(t + "T12:00:00") === t;
}
function F(t) {
  if (t.allDay) {
    const e = (Date.parse(t.endDate) - Date.parse(t.startDate)) / 864e5;
    if (!Number.isFinite(e) || e < 1 || e > 366) throw Error("Choose an all-day event lasting between 1 and 366 days.");
  } else {
    const { start: e, end: n } = t;
    if (!Number.isSafeInteger(e) || !Number.isSafeInteger(n) || e < 0 || n > h) throw Error("Choose event times between 1970 and 2100.");
    if (n <= e || n - e > 31 * 864e5) throw Error("Choose an end time after the start, within 31 days.");
  }
}
function L(t) {
  return t.allDay ? "All day" + (t.endDate > g(t.startDate, 1) ? " \xB7 through " + (/* @__PURE__ */ new Date(g(t.endDate, -1) + "T12:00:00")).toLocaleDateString() : "") : new Date(t.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + " \u2013 " + new Date(t.end).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
function N(t) {
  if (["calendar", "notes", "people"].includes(t.app)) return `/${t.app}/#item=${t.id}`;
  if (t.app === "mail") return t.id ? "/mail/#thread=" + t.id : "/mail/";
  if (t.app === "chats") return t.id ? "/chats/#open=" + t.id : "/chats/";
  if (t.app === "fitness") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(t.id || "")) return "/fitness/#day=" + t.id;
    if (/^r-[\w-]{8,64}$/.test(t.id || "")) return "/fitness/#routes";
  }
  return `/${t.app}/`;
}
function E(t) {
  const e = t.checklist?.length ?? t.checkCount ?? 0, n = t.checklist?.filter((a) => a.done).length ?? t.doneCount ?? 0;
  return { total: e, done: n, remaining: e - n };
}
function I(t) {
  const e = /* @__PURE__ */ new Map(), n = /* @__PURE__ */ new Map();
  for (const a of t) {
    if (a.chatOnly) continue;
    const r = a.email?.trim().toLowerCase(), i = a.phone?.replace(/[\s().-]/g, "");
    for (const [o, s] of [["email", r], ["phone", /^\+?\d{7,15}$/.test(i) && i]]) {
      if (!s) continue;
      const u = o + ":" + s, c = e.get(u);
      if (!c) {
        e.set(u, a);
        continue;
      }
      if (c.id !== a.id)
        for (const l of [c, a])
          n.has(l.id) || n.set(l.id, /* @__PURE__ */ new Set()), n.get(l.id).add(l[o]);
    }
  }
  return n;
}
function O(t, e) {
  const n = /* @__PURE__ */ new Date(t + "T12:00:00"), a = n.getDate();
  return n.setDate(1), n.setMonth(n.getMonth() + e + 1), n.setDate(0), n.setDate(Math.min(a, n.getDate())), d(n);
}
function U(t) {
  if (!t.formDraft) return t;
  if (t.allDay) {
    if (!w(t.firstDay)) return t;
    const a = w(t.lastDay) && t.lastDay >= t.firstDay ? t.lastDay : t.firstDay;
    return { ...t, startDate: t.firstDay, endDate: g(a, 1) };
  }
  const e = Date.parse(t.startLocal), n = Date.parse(t.endLocal);
  return Number.isFinite(e) ? { ...t, start: e, end: n > e ? n : e + 1 } : t;
}
const y = (t) => !t.allDay && Number.isFinite(t.start) && Number.isFinite(t.end) && t.end > t.start && !["reminders", "chats"].includes(t.source?.app);
function q(t) {
  const e = /* @__PURE__ */ new Set();
  let n;
  for (const a of t.filter(y).sort((r, i) => r.start - i.start))
    n && a.start < n.end && (e.add(a.id), e.add(n.id)), (!n || a.end > n.end) && (n = a);
  return e;
}
function z(t, e, n, a = Date.now()) {
  if (!w(e) || ![30, 60, 90].includes(n)) return [];
  const r = 15 * 6e4, i = n * 6e4, o = (/* @__PURE__ */ new Date(e + "T08:00:00")).getTime(), s = Math.min(h, (/* @__PURE__ */ new Date(e + "T18:00:00")).getTime()), u = Math.max(o, a, 0), c = [], l = t.filter(y).sort((p, m) => p.start - m.start);
  let f = o + Math.ceil((u - o) / r) * r;
  for (const p of [...l, { start: s, end: s }]) {
    if (p.end <= f) continue;
    const m = Math.min(p.start, s);
    for (let D = f; D + i <= m; D += 2 * 36e5)
      c.push({ start: D, end: D + i });
    if (f = Math.max(f, o + Math.ceil((p.end - o) / r) * r), f + i > s) break;
  }
  return c;
}
export {
  g as addDays,
  U as calendarDraft,
  F as checkEventRange,
  E as checklistState,
  b as eventDay,
  h as finalInstant,
  T as firstCalendarDay,
  S as lastCalendarDay,
  d as localDay,
  x as localInput,
  I as matchingContacts,
  O as monthStep,
  q as overlappingEvents,
  $ as overlaps,
  M as parseLocal,
  N as pathOf,
  k as rangeTimes,
  z as timeOptions,
  w as validCalendarDay,
  L as when,
  C as zone
};
