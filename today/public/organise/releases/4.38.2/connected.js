import { addDays as p, localDay as m, pathOf as f, eventRange as w, zone as D, rangeTimes as k } from "./model.js";
async function x(t, a, { current: o, refresh: i, onRefresh: r, onPartial: s }) {
  const n = () => t.live() && o(), e = k(a), d = await t.request("calendar-events", { method: "POST", body: e, current: o });
  if (!n()) return [];
  if ((!Array.isArray(d.events) || d.warnings?.length || d.events.length >= 1e3) && s?.(), i) {
    const l = (d.calendars || []).filter((c) => c.provider !== "Imported calendar" && Date.now() - c.syncedAt > 9e5);
    l.length && Promise.allSettled(l.map(({ id: c, version: u }) => t.request("calendar-refresh", { method: "POST", body: { id: c, version: u }, current: o }))).then(() => {
      n() && r();
    });
  }
  return d.events || [];
}
function A(t, a, { create: o }) {
  const i = t.ui, r = i.el;
  let s;
  const n = (d, l) => i.btn(d, { run: () => Promise.resolve(l()).catch((c) => {
    t.signal.aborted || t.toast(c.message);
  }) }), e = r("div", { class: "org" }, r("p", { class: "org-muted", text: a.calendarName + " \xB7 Read only" }), r("h2", { text: a.title }), r("p", { text: w(a) }), a.description ? r("p", { class: "org-event-description", text: a.description }) : null, r("p", { class: "org-muted", text: "Changes stay in your original calendar. Last synced " + new Date(a.syncedAt).toLocaleString() }), n("Make an editable copy", async () => {
    const { title: d, description: l, allDay: c, timezone: u, start: y, end: h, startDate: b, endDate: g } = a;
    s.now(), await o({ title: d, description: l, allDay: c, timezone: u, links: [], ...c ? { startDate: b, endDate: g } : { start: y, end: h } });
  }), n("Manage calendars", () => {
    s.now(), t.workspace?.life?.calendars();
  }));
  return s = t.sheet.open({ sheet: "external-event", title: "Calendar event", body: e }), s;
}
function S(t, a = [], o = Date.now()) {
  const i = a.filter((e) => e.status === "open" && Number.isFinite(e.dueAt)).map((e) => ({ id: "reminder:" + e.id, title: e.title, start: e.dueAt, end: e.dueAt + 1, source: { app: "reminders", id: e.id }, label: "Reminder" }));
  if (!t || !Number.isFinite(t.at) || Math.abs(o - t.at) > 30 * 6e4) return i;
  const r = t.cards || {}, s = r.fitness, n = r.markets?.dividend;
  if (s?.kind === "session" && /^\d{4}-\d{2}-\d{2}$/.test(s.day || "")) {
    const e = t.ride, d = { id: "fitness:" + s.day, title: s.session?.name || "Planned ride", source: { app: "fitness", id: s.day } };
    let l;
    if (Number.isSafeInteger(e?.start)) try {
      l = new Intl.DateTimeFormat("sv-SE", { timeZone: t.tz }).format(e.start);
    } catch {
    }
    const c = e && ["set", "moved", "today"].includes(e.source) && Number.isSafeInteger(e.start) && Number.isSafeInteger(e.stop) && e.stop > e.start && (!s.session?.sport || e.sport === s.session.sport) && l === s.day;
    i.push(c ? { ...d, start: e.start, end: e.stop, label: "Fitness" } : { ...d, allDay: !0, startDate: s.day, endDate: p(s.day, 1), label: "Fitness \xB7 time not set", ride: !0 });
  }
  Number.isFinite(n?.at) && i.push({ id: "income:" + n.at, title: n.name ? "Income \xB7 " + n.name : "Expected income", allDay: !0, startDate: m(n.at), endDate: p(m(n.at), 1), source: { app: "markets" }, label: "Markets \xB7 estimated date" });
  for (const e of r.chat?.inbound || []) Number.isFinite(e.landsAt) && i.push({ id: "letter:" + e.who?.id + ":" + e.landsAt, title: e.mystery ? "A letter arrives" : "Letter from " + (e.who?.name || "a friend"), start: e.landsAt, end: e.landsAt + 1, source: { app: "chats", ...!e.mystery && /^[\w-]{1,40}$/.test(e.who?.id || "") ? { id: e.who.id } : {} }, label: "Chats \xB7 expected arrival" });
  for (const e of r.mail?.ahead || []) Number.isFinite(e.start) && i.push({ id: "booking:" + e.id, title: e.title, start: e.start, end: Number.isFinite(e.end) && e.end > e.start ? e.end : e.start + 1, source: { app: "mail", .../^[\w-]{1,40}$/.test(e.thread || "") ? { id: e.thread } : {} }, label: "Mail \xB7 confirmed booking" });
  for (const e of r.markets?.payouts || []) /^\d{4}-\d{2}-\d{2}$/.test(e.date || "") && i.push({ id: "interest:" + e.id, title: "Interest \xB7 " + e.name, allDay: !0, startDate: e.date, endDate: p(e.date, 1), source: { app: "markets" }, label: "Markets \xB7 scheduled payout" });
  return i;
}
async function v(t, a, o) {
  const i = [];
  let r = null;
  for (let s = 0; s < 5; s++) {
    const n = await t.request("actions", { query: { status: "open", cursor: r }, current: a });
    if (!Array.isArray(n.actions)) {
      o?.();
      break;
    }
    if (i.push(...n.actions), r = n.cursor, !r) break;
  }
  return r && o?.(), i;
}
async function T(t, a, { current: o, refresh: i, onRefresh: r, onPartial: s }) {
  const { createSystemClient: n } = await import("/roof/system-client.js");
  if (!o()) return [];
  const e = () => (s?.(), []), [d, l] = await Promise.all([
    x(n(t, { prefix: "/api/organise/" }), a, { current: o, refresh: i, onRefresh: r, onPartial: s }).catch(e),
    v(n(t), o, s).catch(e)
  ]);
  return o() ? S(t.workspace?.today?.(), l).concat(d) : [];
}
function I(t, a, { create: o }) {
  if (a.readOnly) return A(t, a, { create: o });
  if (!a.ride) {
    t.nav.go(a.source.app === "reminders" ? "/#you=action-" + a.source.id : f(a.source));
    return;
  }
  const { el: i, btn: r } = t.ui, s = i("div", { class: "org" }, i("h3", { text: a.title }), i("p", { text: "This ride has no confirmed start time. Review Fitness and Weather, or choose a time to create a linked calendar event." }));
  let n;
  s.append(
    r("Open Fitness", { run: () => {
      n.now(), t.nav.go(f(a.source));
    } }),
    r("Open forecast", { run: () => {
      n.now(), t.nav.go("/weather/");
    } }),
    r("Choose event time", { primary: !0, run: async () => {
      n.now();
      try {
        await o({ title: a.title, description: "", allDay: !1, start: (/* @__PURE__ */ new Date(a.startDate + "T09:00:00")).getTime(), end: (/* @__PURE__ */ new Date(a.startDate + "T10:00:00")).getTime(), timezone: D(), links: [a.source] });
      } catch (e) {
        t.signal.aborted || t.toast(e.message);
      }
    } })
  ), n = t.sheet.open({ sheet: "calendar-ride", title: "Plan this ride", body: s });
}
export {
  T as calendarSources,
  S as linkedEvents,
  I as openCalendarSource
};
