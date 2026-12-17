// Mail Settings under the roof (One roof stage 4, s4/spec S4-D11, §2.2; app.js openSettings 2288–2772, ported without
// New Address, Delete Address and Send From). Lazy, kept offline (connector.lazy, s24-contracts §8). One framework
// sheet, data-sheet=mail-settings, its pages pushed onto it.
// Frozen: openSettings(ctx, page) → sheet Handle. page: null (the first page), "signature", "unknown" (Unknown
//   Addresses), or one of your addresses (its own page, [data-page=address]).
// The first page: Addresses (each row → its page: Name, Signature, Sort Into, Colour), Unknown Addresses (Keep / Turn
//   Away), Signature, Remote Images on this device (localStorage mail:remote-images, off by default), a row that opens
//   Mail Settings at Mail's own address in a new tab for New Address, Delete or Send From (MAIL + "/#settings": Mail's
//   server refuses those from InFlite, §3.5), and Notifications → You's Mail Notifications (/#you=notify-mail).
//   Spot in Your Mail (Mail on Your Day): Trips and bookings, Parcels and returns, Bills and subscriptions, each a switch.
// Saves: ctx.api.saveSettings(patch) with only { signature }, { catchall } or { spot: { <one of SPOT>, tz } };
//   ctx.api.updateAddress(email, patch) with only one of SAVES.address (never isDefault). Nothing else is written
//   (roofmailviews.test).
import { MAIL_PAGE } from "./api.js";
import { STORAGE, remoteImages, setRemoteImages } from "./store.js";

export const REMOTE = STORAGE.remoteImages;
export const SAVES = Object.freeze({ settings: ["signature", "catchall"], address: ["name", "signature", "category", "color"] });
export const COLOURS = Object.freeze(["blue", "green", "orange", "pink", "purple", "teal", "grey"]);
const SORT = [["auto", "Auto"], ["people", "People"], ["updates", "Updates"]];
export const SPOT = Object.freeze([["trips", "booking", "Trips and bookings", "Flights, trains, hotels, tables, tickets"], ["parcels", "parcel", "Parcels and returns", "On the way, delivered, last day to return"],
  ["bills", "bill", "Bills and subscriptions", "What’s due, what’s changed, trials ending"]]);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
export { remoteImages, setRemoteImages };
// (only the keys a page may save, each a string or null where the server takes one)
export function patchOf(kind, key, value) {
  if (!SAVES[kind]?.includes(key)) return null;
  if (key === "category") return { category: value === "people" || value === "updates" ? value : null };
  if (key === "catchall") return { catchall: value === "reject" ? "reject" : "keep" };
  if (key === "color") return COLOURS.includes(value) ? { color: value } : null;
  return { [key]: String(value ?? "") };
}

export function openSettings(ctx, page = null) {
  const { fw, api } = ctx, ui = fw.ui, el = ui.el;
  let data = null, failed = null, h = null;
  const root = el("div", { class: "ms" });
  const epoch = ctx.store?.accessEpoch;
  const canWrite = () => !fw.signal?.aborted && ctx.canRead?.() !== false && ctx.store?.accessEpoch === epoch;
  const current = () => !h?.closed && canWrite();
  const say = (e) => { if (current()) fw.toast(e?.message || "Couldn’t save that. Try again."); };
  const note = (t) => el("p", { class: "ms-note", text: t });
  const group = (label, ...rows) => ui.list(rows.flat().filter(Boolean), { label });
  const refreshMe = () => { try { current() && ctx.store?.get?.().me && api.me().then((me) => {
    if (current()) ctx.store.set({ me }, "settings");
  }, () => {}); } catch (_) {} };

  // Write each field in order. The UI shows the latest choice while the last
  // server-confirmed value stays separate for rollback. Different fields can save
  // independently, and repeated choices do not generate duplicate requests.
  const pending = new WeakMap();
  function saveField(record, key, patch, write) {
    if (!pending.has(record)) pending.set(record, new Map());
    const fields = pending.get(record), active = fields.get(key);
    const value = patch[key];
    if (Object.is(record[key], value)) return active?.done;
    const confirmed = record[key];
    record[key] = value;
    if (active) {
      active.next = { value, write };
      return active.done;
    }

    const state = { confirmed, next: { value, write } };
    fields.set(key, state);
    state.done = (async () => {
      let changed = false;
      while (state.next && canWrite()) {
        const job = state.next;
        state.next = null;
        try {
          const saved = await job.write();
          state.confirmed = Object.hasOwn(saved || {}, key) ? saved[key] : job.value;
          changed = true;
          if (state.next && Object.is(state.next.value, state.confirmed)) state.next = null;
        } catch (e) {
          if (!state.next) say(e);
        }
      }
      record[key] = state.confirmed;
      fields.delete(key);
      if (changed && record !== data.spot) refreshMe();
    })();
    return state.done;
  }
  async function saveSettings(key, value) {
    const patch = patchOf("settings", key, value);
    if (patch && current()) await saveField(data, key, patch, () => api.saveSettings(patch));
  }
  async function saveAddress(email, key, value) {
    const patch = patchOf("address", key, value), address = data?.addresses.find(a => a.email === email);
    if (patch && current() && address) await saveField(address, key, patch, () => api.updateAddress(email, patch));
  }
  // (one of Spot in Your Mail's switches, with this phone's zone for the times Mail reads)
  async function saveSpot(key, on) {
    if (!current() || !SPOT.some(([k]) => k === key)) return;
    let tz = null;
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (_) {}
    data.spot ||= {};
    const patch = { [key]: !!on };
    await saveField(data.spot, key, patch, async () => (await api.saveSettings({ spot: { ...patch, tz } }))?.spot);
    if (!current()) return;
    const input = root.querySelector(`[data-key="spot-${key}"] input`);
    if (input) input.checked = !!data.spot[key];
  }
  const sortSaid = (a) => [a.name || null, a.category === "updates" ? "to Updates" : a.category === "people" ? "to People" : null].filter(Boolean).join(" · ") || "As Mail sorts it";

  // ---- the first page
  function main() {
    if (!current()) return;
    if (!data) {
      root.replaceChildren(failed
        ? ui.error({ title: "Couldn’t load Mail Settings", body: failed, acts: [{ label: "Try Again", act: "retry", primary: true, run: load }] })
        : ui.skeleton("rows", 4));
      return;
    }
    const remote = ui.row({ lead: { icon: "globe" }, title: "Remote Images", sub: "On this phone: pictures from the senders’ servers, shown without asking", trail: "switch", checked: remoteImages(), onChange: on => {
      if (!current() || setRemoteImages(on)) return;
      remote.querySelector("input").checked = false;
      fw.toast("Remote images are blocked for this session. Couldn’t save the setting on this device.");
    } });
    remote.dataset.key = "remote-images";
    root.replaceChildren(
      group("Addresses", data.addresses.map((a) => {
        const r = ui.row({ lead: el("span", { class: "ms-dot", data: { colour: a.color || "blue" } }), title: a.email, sub: sortSaid(a), value: a.isDefault ? "Default" : null, trail: "chevron", run: () => address(a.email) });
        r.dataset.address = a.email;
        return r;
      })),
      group("Receiving", ui.row({ lead: { icon: "shield" }, title: "Unknown Addresses", sub: `Anything else @${data.domain || "inflite.ai"}`, value: data.catchall === "reject" ? "Turn Away" : "Keep", trail: "chevron", act: "unknown", run: unknown })),
      group("Sending", ui.row({ lead: { icon: "pen" }, title: "Signature", sub: data.signature ? data.signature.split("\n")[0] : "None, for every address", trail: "chevron", act: "signature", run: signature })),
      group("Spot in your mail", SPOT.map(([key, ic, title, sub]) => {
        const r = ui.row({ lead: ctx.icon(`k-${ic}`), title, sub, trail: "switch", checked: !!data.spot?.[key], onChange: (v) => saveSpot(key, v) });
        r.dataset.key = `spot-${key}`;
        return r;
      })),
      group("This Phone", remote),
      group("More", ui.row({ lead: { app: "mail" }, title: "New Address, Delete or Send From", sub: "Open all Mail settings", trail: "chevron", act: "own", href: `${MAIL_PAGE}/#settings` }),
        ui.row({ lead: { icon: "bubble" }, title: "Notifications", sub: "In You, with InFlite’s own", trail: "chevron", act: "notify", href: "/#you=notify-mail" })),
    );
    const own = root.querySelector("[data-act=own]");
    own?.setAttribute("target", "_blank");
    own?.setAttribute("rel", "noopener");
  }

  // ---- an address's own page
  function address(email) {
    const a = data?.addresses.find((x) => x.email === email);
    if (!a) return;
    h.push({ page: "address", title: `${email.split("@")[0]}@`, body: (pg) => {
      const name = el("input", { type: "text", class: "ms-input", placeholder: "Name", autocomplete: "off", "aria-label": "Name", data: { key: "name" } });
      name.value = a.name || "";
      name.addEventListener("change", () => saveAddress(email, "name", name.value.trim()));
      const sig = el("textarea", { class: "ms-sig", rows: "4", "aria-label": `Signature for ${email}`, placeholder: data.signature ? `As every address’s: ${data.signature.split("\n")[0]}` : "None", data: { key: "signature" } });
      sig.value = a.signature || "";
      sig.addEventListener("change", () => saveAddress(email, "signature", sig.value));
      const sort = ui.seg(SORT, a.category || "auto", async v => {
        await saveAddress(email, "category", v);
        if (current()) sort.set(a.category || "auto");
      }, { label: "Sort into" });
      sort.dataset.key = "category";
      const sw = el("div", { class: "ms-swatches", role: "radiogroup", "aria-label": "Colour", data: { key: "color" } }, COLOURS.map((c) => {
        const b = el("button", { type: "button", role: "radio", class: "ms-swatch", "aria-label": cap(c), "aria-checked": String((a.color || "blue") === c), data: { colour: c } });
        b.addEventListener("click", async () => {
          showColour(c);
          await saveAddress(email, "color", c);
          if (current()) showColour(a.color || "blue");
        });
        b.addEventListener("keydown", event => {
          const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
          if (!step) return;
          event.preventDefault();
          const next = sw.children[(COLOURS.indexOf(c) + step + COLOURS.length) % COLOURS.length];
          next.focus(); next.click();
        });
        return b;
      }));
      function showColour(value) {
        for (const button of sw.children) {
          const selected = button.dataset.colour === value;
          button.setAttribute("aria-checked", String(selected));
          button.tabIndex = selected ? 0 : -1;
        }
      }
      showColour(a.color || "blue");
      pg.append(
        el("div", { class: "ms-head" }, el("b", { text: email }), el("span", { text: a.count ? `${a.count.toLocaleString("en-GB")} message${a.count === 1 ? "" : "s"}` : "No mail yet" })),
        el("label", { class: "ms-field" }, el("span", { text: "Name" }), name), note("The name people see on mail from this address."),
        el("label", { class: "ms-field" }, el("span", { text: "Signature" }), sig), note("Under new messages and replies from this address. Left empty, it has the signature for every address."),
        el("div", { class: "ms-field" }, el("span", { text: "Sort Into" }), sort),
        el("div", { class: "ms-field" }, el("span", { text: "Colour" }), sw),
        note(a.isDefault ? "New messages are sent from this address." : "To make it the default or delete it, open Mail Settings at Mail’s own address."),
      );
    } });
  }

  // ---- Unknown Addresses
  function unknown() {
    h.push({ page: "unknown", title: "Unknown Addresses", body: (pg) => {
      const s = ui.seg([["keep", "Keep"], ["reject", "Turn Away"]], data.catchall === "reject" ? "reject" : "keep", async v => {
        await saveSettings("catchall", v);
        if (!current()) return;
        s.set(data.catchall === "reject" ? "reject" : "keep");
        main();
      }, { label: "Mail to other addresses" });
      s.dataset.key = "catchall";
      pg.append(s, note(`Mail to any other address @${data.domain || "inflite.ai"}: kept, it arrives in Mail; turned away, its sender hears it doesn’t exist.`));
    } });
  }

  // ---- the signature for every address
  function signature() {
    h.push({ page: "signature", title: "Signature", body: (pg) => {
      const area = el("textarea", { class: "ms-sig", rows: "6", placeholder: "Your signature", "aria-label": "Signature", data: { key: "signature" } });
      area.value = data.signature || "";
      let t = 0;
      const save = () => { clearTimeout(t); if (area.value !== (data.signature || "")) saveSettings("signature", area.value).then(main); };
      area.addEventListener("input", () => { clearTimeout(t); t = setTimeout(save, 700); });
      area.addEventListener("blur", save);
      pg.append(area, note("Added under new messages and replies, from every address that hasn’t one of its own."));
    } });
  }

  async function load() {
    if (!current()) return;
    failed = null; data = null; main();
    try { data = await api.settings(); data.addresses ||= []; }
    catch (e) { failed = e?.message || "Try again in a moment."; }
    if (!current()) return;
    main();
    if (data && page === "signature") signature();
    else if (data && page === "unknown") unknown();
    else if (data && page && data.addresses.some((a) => a.email === page)) address(page);
    page = null;
  }
  h = fw.sheet.open({ sheet: "mail-settings", title: "Mail Settings", hero: { app: "mail", name: "Mail", line: "Your addresses and how mail arrives" }, body: root });
  load();
  return h;
}
