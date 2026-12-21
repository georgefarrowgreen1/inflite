// Hive 10.1: the sync screens in Hive settings: turning sync on (the recovery key shown once and two groups typed
// back), joining with the recovery key, approving a device from another (words picked on both screens), the devices
// in sync, removing one, and what to do when something doesn't add up. The engine is roof/local-sync.js.
const DAY = 864e5;
const words = list => list.join(" · ");
const when = at => at ? new Date(at).toLocaleDateString([], { day: "numeric", month: "short", year: new Date(at).getFullYear() === new Date().getFullYear() ? undefined : "numeric" }) : "";
const ago = at => {
  const m = Math.round((Date.now() - at) / 60e3);
  return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : when(at);
};
const ERRORS = {
  mismatch: "Those words don’t match, so nothing was added. Start again on both devices.",
  mistyped: "That recovery key has a typo. Check each group and try again.",
  refused: "That recovery key doesn’t open sync for this account.",
  expired: "That took too long. Start again.",
  exists: "This device already has sync. Forget it here first.",
  off: "Sync isn’t on for your account.",
  invalid: "Check what you typed and try again.",
  storage: "This browser can’t keep sync’s keys. Try Check this device for sync.",
};
const changeText = c => c.kind === "add" ? `${c.byName} added ${c.idName}` : c.kind === "remove" ? `${c.byName} removed ${c.idName}` :
  c.kind === "recovery" ? `${c.byName} replaced the recovery key` : `${c.byName} changed the sync key`;

export function mountSync(box, { engine, confirm, prompt, withIdentity = run => run(), paused = async () => false, check, signal, after = () => {} }) {
  const info = box.querySelector("#local-sync-info"), body = box.querySelector("#local-sync-body");
  let view = { state: "loading" }, poll = 0;
  const alive = () => !signal?.aborted;
  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    for (const k of kids.flat()) if (k != null) n.append(k);
    return n;
  };
  const act = (label, run, { primary = false, name } = {}) => {
    const b = el("button", { type: "button", className: primary ? "primary-button" : "quiet-button", textContent: label });
    if (name) b.dataset.sync = name;
    b.addEventListener("click", async () => {
      if (b.disabled) return;
      for (const x of body.querySelectorAll("button")) x.disabled = true;
      try { await run(); }
      catch (e) { if (alive()) say(ERRORS[e.code || e.message] || e.message || "Something went wrong. Try again.", true); }
      finally { if (alive()) for (const x of body.querySelectorAll("button")) x.disabled = false; }
    }, { signal });
    return b;
  };
  const say = (text, error = false) => { info.textContent = text; info.classList.toggle("error", error); };
  const actions = (...buttons) => el("div", { className: "local-sync-actions" }, buttons);
  const stopPoll = () => { clearTimeout(poll); poll = 0; };
  signal?.addEventListener("abort", stopPoll);
  const get = async () => { const e = await engine(); if (!e) throw Error("storage"); return e; };

  async function refresh() {
    stopPoll();
    try {
      const e = await engine();
      if (!e) return show({ state: "unavailable" });
      if (await e.local() && await paused()) return show({ state: "paused" });
      const s = await e.status();
      show(s.state === "on" ? await e.run() : s);
    } catch (error) { show({ state: "error", message: error.message }); }
  }
  function show(next) {
    if (!alive()) return;
    view = next; stopPoll();
    info.classList.remove("error");
    const v = view;
    let parts = [];
    switch (v.state) {
      case "loading": say("Checking sync…"); break;
      case "unavailable": say("Sync isn’t available in this browser."); break;
      case "error": say((v.message || "Hive couldn’t check sync.") + " Try again shortly.", true); parts = [actions(act("Try again", refresh))]; break;
      case "paused": say("Sync pauses while Keep conversations on this device is off."); break;
      case "off":
        say("Your History and memories on each of your devices, end to end encrypted: InFlite can’t read them. You keep a recovery key.");
        parts = [actions(act("Turn on sync", turnOn, { primary: true, name: "on" }), act("Use a recovery key", () => show({ state: "recover" }), { name: "recover" }),
          act("Approve from another device", pairHere, { name: "pair" }))];
        break;
      case "claimed": say("Another device is turning on sync. Try again in a few minutes."); parts = [actions(act("Refresh", refresh))]; break;
      case "join":
        say("Sync is on for your account. Join from this device with your recovery key, or approve it from a device that already syncs.");
        parts = [actions(act("Use a recovery key", () => show({ state: "recover" }), { primary: true, name: "recover" }), act("Approve from another device", pairHere, { name: "pair" }))];
        break;
      case "key": {
        say("Your recovery key. Write it down or save it somewhere safe: it’s the only way back in if you lose all your devices, and InFlite can’t recover it.");
        const groups = v.text.split("-");
        const code = el("ol", { className: "local-sync-key", ariaLabel: "Recovery key" }, groups.map(g => el("li", {}, el("code", { textContent: g }))));
        const note = el("p", { className: "field-help", textContent: "On Apple devices, Copy can reach your other devices through Universal Clipboard, and a saved file may go to iCloud Drive." });
        parts = [code, note, actions(
          act("Copy", async () => { await navigator.clipboard.writeText(v.text); say("Copied. Paste it somewhere safe, then choose Next."); }, { name: "copy" }),
          act("Save as file", () => {
            const url = URL.createObjectURL(new Blob(["InFlite Hive recovery key\n\n" + v.text + "\n\nKeep this safe. It opens your synced History and memories.\n"], { type: "text/plain" }));
            const a = el("a", { href: url, download: "InFlite Hive recovery key.txt" }); document.body.append(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }, { name: "save" }),
          act("Next", () => show({ ...v, state: "type" }), { primary: true, name: "next" }),
          act("Cancel", async () => { (await get()).cancelSetup(); refresh(); }))];
        break;
      }
      case "type": {
        say(`To check you have it, type group ${v.groups[0]} and group ${v.groups[1]} of your recovery key.`);
        const inputs = v.groups.map(g => el("input", { type: "text", autocomplete: "off", spellcheck: false, maxLength: 9, ariaLabel: "Group " + g, className: "local-sync-group", inputMode: "text", autocapitalize: "characters" }));
        parts = [el("div", { className: "local-sync-groups" }, inputs.map((input, i) => el("label", {}, el("span", { textContent: "Group " + v.groups[i] }), input))), actions(
          act("Turn on sync", async () => { const e = await get(); show(await e.confirm(inputs.map(i => i.value))); after(); }, { primary: true, name: "confirm" }),
          act("Show the key again", () => show({ ...v, state: "key" })))];
        queueMicrotask(() => inputs[0].focus());
        break;
      }
      case "recover": {
        say("Type your recovery key. Spaces, dashes and capitals don’t matter.");
        const input = el("textarea", { rows: 2, autocomplete: "off", spellcheck: false, ariaLabel: "Recovery key", className: "local-sync-recovery", autocapitalize: "characters" });
        parts = [input, actions(act("Continue", async () => {
          const e = await get();
          if (v.forget) await e.forget();
          const opened = await e.recover(input.value);
          show({ state: "last", opened });
        }, { primary: true, name: "continue" }), act("Cancel", refresh))];
        queueMicrotask(() => input.focus());
        break;
      }
      case "last": {
        const last = v.opened.last, old = Date.now() - last.at > 14 * DAY;
        const what = { genesis: "sync was turned on", add: "a device was added", remove: "a device was removed", recovery: "the recovery key was replaced", rotate: "the sync key was changed" }[last.kind] || "a change";
        say(`The key works. The last change to your devices: ${what}, ${when(last.at)}.` + (old ? " That’s more than two weeks ago: if you’ve changed sync since, stop here and check from another device." : ""));
        parts = [actions(act("Join sync", async () => { show(await v.opened.finish()); after(); }, { primary: true, name: "join" }), act("Cancel", refresh))];
        break;
      }
      case "pair-wait": say("On a device that already syncs, open Hive settings and choose Approve a device."); parts = [actions(act("Cancel", cancelPair))]; break;
      case "pair-show":
        say("On your other device, choose these words:");
        parts = [el("p", { className: "local-sync-words", textContent: words(v.words) }), actions(act("Cancel", cancelPair))];
        break;
      case "pair-choose":
        say("Now choose the words your other device shows:");
        parts = [el("div", { className: "local-sync-choices" }, v.choices.map(c => act(words(c), async () => { show(await (await get()).pairNewFinish(c)); after(); }, { name: "choice" }))), actions(act("None of these", cancelPair))];
        break;
      case "approve-list":
        say(v.waiting.length ? "Choose the device that asked to join:" : "No device is waiting. On the new device, choose Approve from another device in Hive settings.");
        parts = [el("div", { className: "local-sync-devices" }, v.waiting.map(p => act("A device that asked " + ago(p.expires - 10 * 60e3), async () => { await (await get()).approve(p.id); show({ state: "approve-wait" }); }, { name: "waiting" }))),
          actions(act("Refresh", approveList), act("Back", refresh))];
        break;
      case "approve-wait": say("Waiting for the new device…"); parts = [actions(act("Cancel", cancelPair))]; break;
      case "approve-choose":
        say("Choose the words shown on the new device:");
        parts = [el("div", { className: "local-sync-choices" }, v.choices.map(c => act(words(c), async () => { const done = await (await get()).approveFinish(c); show({ state: "approve-done", words: done.words }); }, { name: "choice" }))),
          actions(act("None of these", cancelPair))];
        break;
      case "approve-done":
        say("Added. On the new device, choose these words to finish:");
        parts = [el("p", { className: "local-sync-words", textContent: words(v.words) }), actions(act("Done", refresh, { primary: true }))];
        break;
      case "on": {
        const notes = [];
        if (v.blocked === "changes") for (const c of v.changes) notes.push(changeText(c) + ", " + when(c.at) + ".");
        say(v.blocked === "changes" ? notes.join(" ") + " Was that you? Hive holds back changes from this device until you say." :
          v.blocked === "disagree" ? "Your devices don’t agree about what’s in sync, so Hive has stopped sending changes from this device. If you didn’t expect this, start over from a device you trust." :
          v.blocked === "unconfirmed" ? v.heads.unconfirmed.map(d => d.name + (d.seen ? " hasn’t checked in since " + when(d.seen) : " hasn’t checked in yet")).join("; ") + ". Hive holds back changes from this device until it does, in case sync has been tampered with." :
          "Sync is on. Last synced " + ago(v.at) + "." + (v.problems ? ` ${v.problems} item${v.problems === 1 ? "" : "s"} couldn’t be checked and ${v.problems === 1 ? "was" : "were"} skipped.` : "") +
            (v.full ? " Sync is full, so new conversations and memories stay on this device. Delete some to make room." : ""), !!v.blocked);
        const list = el("ul", { className: "local-sync-devices", ariaLabel: "Devices in sync" }, (v.devices || []).map(d => el("li", {},
          el("span", {}, d.name, el("small", { textContent: d.self ? "This device" : d.seen ? "Last seen " + ago(d.seen) : "Not seen yet" })),
          d.self ? act("Rename", async () => { const name = await prompt("Name this device", d.name); if (name) show(await (await get()).rename(name)); }, { name: "rename" })
            : act("Remove", async () => {
              if (!await confirm(`Remove ${d.name} from sync? It keeps what it already has, but gets nothing new, and can join again only with your recovery key or your approval.`)) return;
              show(await (await get()).remove(d.id)); after();
            }, { name: "remove" }))));
        const extra = v.blocked === "changes" ? [act("Yes, keep syncing", async () => show(await (await get()).acknowledge()), { primary: true, name: "ack" }),
          act("No, stop syncing here", forgetHere)] :
          v.blocked === "unconfirmed" ? [act("Sync anyway for 7 days", async () => show(await (await get()).syncAnyway()), { name: "anyway" })] : [];
        parts = [list, actions(...extra, act("Sync now", async () => { show(await (await get()).run()); after(); }, { name: "now" }), act("Approve a device", approveList, { name: "approve" }),
          act("Start over", startOver, { name: "reset" }))];
        break;
      }
      case "removed":
        say("This device was removed from sync. It keeps what it has. To sync again, join with your recovery key or approve it from another device.", true);
        parts = [actions(act("Use a recovery key", () => show({ state: "recover", forget: true })), act("Approve from another device", async () => { await (await get()).forget(); await pairHere(); }), act("Forget sync here", forgetHere))];
        break;
      case "missing":
        say("Sync was turned off for your account, perhaps with Start over on another device. What this device has stays here.");
        parts = [actions(act("Turn on sync again", async () => { await (await get()).forget(); await turnOn(); }, { primary: true }), act("Forget sync here", forgetHere))];
        break;
      case "broken":
        say("Sync stopped: the server’s record of your devices doesn’t match what this device has seen, so it might have been tampered with. Nothing more is sent or applied here.", true);
        parts = [actions(act("Forget sync here", forgetHere), act("Start over", startOver))];
        break;
    }
    body.replaceChildren(...parts);
    // (Check this device for sync lives beside the screens, not in them: it's shown until sync is on here)
    if (check?.parentElement) check.parentElement.hidden = !["loading", "unavailable", "error", "off", "join", "claimed"].includes(v.state);
    if (v.state === "pair-wait" || v.state === "pair-show") poll = setTimeout(pairPoll, 2000);
    if (v.state === "approve-wait") poll = setTimeout(approvePoll, 2000);
  }

  async function turnOn() {
    if (!await confirm("Turn on sync? If you lose all your devices and the recovery key, your synced History and memories can’t be recovered, by you or by InFlite. Adding Hive to your Home Screen helps the browser keep this device’s keys.")) return;
    const e = await get();
    const started = await withIdentity(() => e.begin());
    if (started) show({ state: "key", ...started });
  }
  async function pairHere() { await (await get()).pairNew(); show({ state: "pair-wait" }); }
  async function pairPoll() {
    try {
      const step = await (await get()).pairNewStep();
      if (!alive() || !["pair-wait", "pair-show"].includes(view.state)) return;
      if (step.step === "choose") show({ state: "pair-choose", ...step });
      else show(step.step === "show" ? { state: "pair-show", words: step.words } : { state: "pair-wait" });
    } catch (e) { if (alive()) { show({ state: "off" }); say(ERRORS[e.code || e.message] || e.message, true); } }
  }
  async function approveList() { show({ state: "approve-list", waiting: await (await get()).waitingDevices() }); }
  async function approvePoll() {
    try {
      const step = await (await get()).approveStep();
      if (!alive() || view.state !== "approve-wait") return;
      show(step.step === "choose" ? { state: "approve-choose", choices: step.choices } : { state: "approve-wait" });
    } catch (e) { if (alive()) { await refresh(); say(ERRORS[e.code || e.message] || e.message, true); } }
  }
  async function cancelPair() { await (await get()).cancelPairing(); await refresh(); }
  async function forgetHere() {
    if (!await confirm("Stop syncing on this device? Its keys for sync are deleted here. Your History and memories on this device stay.")) return;
    await (await get()).forget(); await refresh();
  }
  async function startOver() {
    if (!await confirm("Start over? This deletes sync for your account on the server, for every device. What each device has stays on it. You can turn sync on again with a new recovery key.")) return;
    await withIdentity(async () => (await get()).startOver());
    await refresh(); after();
  }
  return { refresh, show, get view() { return view; } };
}
