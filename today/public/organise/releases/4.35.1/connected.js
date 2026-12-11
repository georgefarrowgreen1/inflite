import { addDays as u, localDay as p, pathOf as m, when as w, zone as D, rangeTimes as k } from "./model.js";
async function x(t, a, { current: i, refresh: n, onRefresh: r }) {
  const s = () => t.live() && i(), o = k(a), e = await t.request("calendar-events", { method: "POST", body: o, current: i });
  if (!s()) return [];
  if (n) {
    const l = (e.calendars || []).filter((d) => d.provider !== "Imported calendar" && Date.now() - d.syncedAt > 9e5);
    l.length && Promise.allSettled(l.map(({ id: d, version: c }) => t.request("calendar-refresh", { method: "POST", body: { id: d, version: c }, current: i }))).then(() => {
      s() && r();
    });
  }
  return e.events || [];
}
function S(t, a, { create: i }) {
  const n = t.ui, r = n.el;
  let s;
  const o = (l, d) => n.btn(l, { run: () => Promise.resolve(d()).catch((c) => {
    t.signal.aborted || t.toast(c.message);
  }) }), e = r("div", { class: "org" }, r("p", { class: "org-muted", text: a.calendarName + " \xB7 Read only" }), r("h2", { text: a.title }), r("p", { text: w(a) }), a.description ? r("p", { class: "org-event-description", text: a.description }) : null, r("p", { class: "org-muted", text: "Changes stay in your original calendar. Last synced " + new Date(a.syncedAt).toLocaleString() }), o("Make an editable copy", async () => {
    const { title: l, description: d, allDay: c, timezone: f, start: h, end: y, startDate: b, endDate: g } = a;
    s.now(), await i({ title: l, description: d, allDay: c, timezone: f, links: [], ...c ? { startDate: b, endDate: g } : { start: h, end: y } });
  }), o("Manage calendars", () => {
    s.now(), t.workspace?.life?.calendars();
  }));
  return s = t.sheet.open({ sheet: "external-event", title: "Calendar event", body: e }), s;
}
function A(t, a = [], i = Date.now()) {
  const n = a.filter((e) => e.status === "open" && Number.isFinite(e.dueAt)).map((e) => ({ id: "reminder:" + e.id, title: e.title, start: e.dueAt, end: e.dueAt + 1, source: { app: "reminders", id: e.id }, label: "Reminder" }));
  if (!t || !Number.isFinite(t.at) || Math.abs(i - t.at) > 30 * 6e4) return n;
  const r = t.cards || {}, s = r.fitness, o = r.markets?.dividend;
  if (s?.kind === "session" && /^\d{4}-\d{2}-\d{2}$/.test(s.day || "")) {
    const e = t.ride, l = { id: "fitness:" + s.day, title: s.session?.name || "Planned ride", source: { app: "fitness", id: s.day } };
    let d;
    if (Number.isSafeInteger(e?.start)) try {
      d = new Intl.DateTimeFormat("sv-SE", { timeZone: t.tz }).format(e.start);
    } catch {
    }
    const c = e && ["set", "moved", "today"].includes(e.source) && Number.isSafeInteger(e.start) && Number.isSafeInteger(e.stop) && e.stop > e.start && (!s.session?.sport || e.sport === s.session.sport) && d === s.day;
    n.push(c ? { ...l, start: e.start, end: e.stop, label: "Fitness" } : { ...l, allDay: !0, startDate: s.day, endDate: u(s.day, 1), label: "Fitness \xB7 time not set", ride: !0 });
  }
  Number.isFinite(o?.at) && n.push({ id: "income:" + o.at, title: o.name ? "Income \xB7 " + o.name : "Expected income", allDay: !0, startDate: p(o.at), endDate: u(p(o.at), 1), source: { app: "markets" }, label: "Markets \xB7 estimated date" });
  for (const e of r.chat?.inbound || []) Number.isFinite(e.landsAt) && n.push({ id: "letter:" + e.who?.id + ":" + e.landsAt, title: e.mystery ? "A letter arrives" : "Letter from " + (e.who?.name || "a friend"), start: e.landsAt, end: e.landsAt + 1, source: { app: "chats", ...!e.mystery && /^[\w-]{1,40}$/.test(e.who?.id || "") ? { id: e.who.id } : {} }, label: "Chats \xB7 expected arrival" });
  for (const e of r.mail?.ahead || []) Number.isFinite(e.start) && n.push({ id: "booking:" + e.id, title: e.title, start: e.start, end: Number.isFinite(e.end) && e.end > e.start ? e.end : e.start + 1, source: { app: "mail", .../^[\w-]{1,40}$/.test(e.thread || "") ? { id: e.thread } : {} }, label: "Mail \xB7 confirmed booking" });
  for (const e of r.markets?.payouts || []) /^\d{4}-\d{2}-\d{2}$/.test(e.date || "") && n.push({ id: "interest:" + e.id, title: "Interest \xB7 " + e.name, allDay: !0, startDate: e.date, endDate: u(e.date, 1), source: { app: "markets" }, label: "Markets \xB7 scheduled payout" });
  return n;
}
async function N(t, a) {
  const i = [];
  let n = null;
  for (let r = 0; r < 5; r++) {
    const s = await t.request("actions", { query: { status: "open", cursor: n }, current: a });
    if (i.push(...s.actions || []), n = s.cursor, !n) break;
  }
  return i;
}
async function v(t, a, { current: i, refresh: n, onRefresh: r }) {
  const { createSystemClient: s } = await import("/roof/system-client.js");
  if (!i()) return [];
  const [o, e] = await Promise.all([
    x(s(t, { prefix: "/api/organise/" }), a, { current: i, refresh: n, onRefresh: r }).catch(() => []),
    N(s(t), i).catch(() => [])
  ]);
  return i() ? A(t.workspace?.today?.(), e).concat(o) : [];
}
function I(t, a, { create: i }) {
  if (a.readOnly) return S(t, a, { create: i });
  if (!a.ride) {
    t.nav.go(a.source.app === "reminders" ? "/#you=action-" + a.source.id : m(a.source));
    return;
  }
  const { el: n, btn: r } = t.ui, s = n("div", { class: "org" }, n("h3", { text: a.title }), n("p", { text: "This ride has no confirmed start time. Review Fitness and Weather, or choose a time to create a linked calendar event." }));
  let o;
  s.append(
    r("Open Fitness", { run: () => {
      o.now(), t.nav.go(m(a.source));
    } }),
    r("Open forecast", { run: () => {
      o.now(), t.nav.go("/weather/");
    } }),
    r("Choose event time", { primary: !0, run: async () => {
      o.now();
      try {
        await i({ title: a.title, description: "", allDay: !1, start: (/* @__PURE__ */ new Date(a.startDate + "T09:00:00")).getTime(), end: (/* @__PURE__ */ new Date(a.startDate + "T10:00:00")).getTime(), timezone: D(), links: [a.source] });
      } catch (e) {
        t.signal.aborted || t.toast(e.message);
      }
    } })
  ), o = t.sheet.open({ sheet: "calendar-ride", title: "Plan this ride", body: s });
}
export {
  v as calendarSources,
  A as linkedEvents,
  I as openCalendarSource
};
