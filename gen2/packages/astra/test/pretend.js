// Astra without the world: for building and testing whatever opens it. `openAstra` takes and gives just what index.d.ts says, opens the same dialog with the same names on
// its buttons, and rides a set trace, a minute to the second. `pretendHost` is the other side of it: all the engine needs of outside, in memory.
import { appendSample, asActivity, fitFromActivity, markLap, newRide, summarise } from '@inflite/fit';

export const BUILD = 'pretend';
/** Twenty minutes: level, a climb, down again, and home. Watts, metres climbed and metres along, at each second. */
export function trace(seconds = 1200) {
  const all = []; let climb = 0, metres = 0;
  for (let t = 0; t <= seconds; t++) { const up = t % 1200 > 300 && t % 1200 <= 700, down = t % 1200 > 700 && t % 1200 <= 900, spd = up ? 4.5 : down ? 13 : 9.2; if (t) { metres += spd; if (up) climb += spd * .06; } all.push({ pwr: up ? 245 + t % 9 : down ? 60 : 180 + t % 7, hr: Math.min(162, 104 + Math.floor(t / 14)), cad: up ? 78 : 88, spd, ele: 430 + climb - (down || t % 1200 > 900 ? Math.min(climb, (Math.min(t % 1200, 900) - 700) * .5) : 0), climb, metres }); }
  return all;
}
const failed = (code, words) => Object.assign(new Error(words), { code }), clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** `pace`: seconds ridden in each real one. */
export const openAt = (pace) => async function openAstra(host, { route, area = 'Ride', quick = false, event, watch, join, against, tour } = {}) {
  if (!host.current()) throw failed('gone', 'That’s someone else’s ride now.');
  const key = ['ride-in-progress', host.owner]; let free = () => {};
  if (globalThis.navigator?.locks) { const mine = await new Promise((yes, no) => navigator.locks.request(`fitness:ride:${host.owner}`, { ifAvailable: true }, (lock) => { yes(!!lock); return lock ? new Promise((r) => { free = r; }) : undefined; }).catch(no)); if (!mine) throw failed('elsewhere', 'A ride’s open in another tab.'); }
  const kept = await host.store.get(key).catch(() => undefined), named = route?.id ?? 'free', road = trace(24 * 3600 / 4);
  let ride = kept?.ride ?? null, phase = ride ? 'paused' : 'setup', name = kept?.name ?? '', timer, sharing, shut = false, wrote = Promise.resolve(true);
  const dialog = document.createElement('dialog'), el = (tag, text, on) => { const e = document.createElement(tag); e.textContent = text; if (on) { e.type = 'button'; e.onclick = on; } return e; };
  dialog.className = 'rr'; dialog.setAttribute('aria-labelledby', 'rr-title'); dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  const at = () => ride?.s.t.at(-1) ?? 0, say = (words) => { said.textContent = words; }, said = el('p', ''); said.setAttribute('role', 'status');
  const keep = () => { wrote = host.store.put(key, { ride, name, workout: '', steps: [], ftp: host.profile.ftp ?? null, scale: 100, wheelMM: 2105 }, { commit: true }).then(() => true, () => false); return wrote; };
  const second = () => { const t = ride.s.t.length ? at() + 1 : 0, r = road[t]; if (!r) return pause(); ride.distance = r.metres; Object.assign(ride.world, { ascent: r.climb, metres: r.metres, seconds: t }); appendSample(ride, t, { pwr: r.pwr, hr: r.hr, cad: r.cad, spd: r.spd, ele: r.ele }); };
  function start() {
    if (phase !== 'setup' && phase !== 'paused') return;
    if (!ride) { ride = newRide(true, Date.now()); ride.world = { name: named, ascent: 0, metres: 0, seconds: 0 }; ride.mode = event ? 'friends' : 'solo'; name = `Astra · ${event?.title ?? named}`; second(); }
    phase = 'recording'; let owed = 0; timer = setInterval(() => { for (owed += pace / 4; owed >= 1 && phase === 'recording'; owed--) second(); if (phase === 'recording') show(); }, 250);
    sharing = host.net.pair.share(() => ({ seconds: at(), metres: ride.distance, pwr: ride.s.pwr.at(-1) }), (c) => { if (c.kind === 'pause') pause(); else if (c.kind === 'lap') markLap(ride); else return false; return true; }, say); draw();
  }
  function pause() { if (phase !== 'recording') return; phase = 'paused'; clearInterval(timer); sharing?.(); sharing = null; keep(); draw(); }
  function finish() { if (phase === 'paused') { phase = 'finished'; Object.assign(ride, { astraRoute: [0, 70, 30, 40, 55, 0, 80, 35, 100, 60], astraRidden: { v: 1, paths: [[0, 700, 300, 400, 550, 0, 800, 350, 1000, 600]] }, astraMap: true }); draw(); } }
  async function save() {
    for (const b of dialog.querySelectorAll('button')) b.disabled = true; say('Saving ride…');
    try {
      const a = asActivity(ride, name), { done } = await host.save(a, fitFromActivity(a, summarise(a, { ftp: host.profile.ftp ?? undefined, lthr: host.profile.lthr ?? undefined }))); if (shut) return; if (!done[0]) throw new Error('A ride already starts at this time.');
      const book = await host.store.get(['astra', host.owner]).catch(() => null) ?? { records: {}, roads: [], peaks: [], weeks: {}, distance: 0, gain: 0, rides: 0 }; await host.store.put(['astra', host.owner], { ...book, distance: book.distance + ride.world.metres, gain: book.gain + ride.world.ascent, rides: book.rides + 1 }).catch(() => {});
      await host.store.del(key); if (shut) return; end(); host.open(done[0]);
    } catch (e) { if (!shut) { draw(); say(`${e.message} You can retry or download the ride.`); } }
  }
  async function close() { if (phase === 'recording') return pause(); if (!ride) return end(); if (await keep() && !shut) { host.toast('Ride paused. Open Astra to carry on.'); end(); } }
  function end() { if (shut) return; shut = true; clearInterval(timer); sharing?.(); dialog.close(); dialog.remove(); free(); host.done(); }
  const show = () => { const live = dialog.querySelector('[data-live]'); if (live) live.textContent = `${clock(at())} · ${(ride.distance / 1000).toFixed(1)} km · ${ride.s.pwr.at(-1) ?? '—'} W`; };
  function draw() {
    const title = el('h2', { setup: 'Set up ride', recording: 'Indoor ride', paused: 'Ride paused', finished: 'Finish ride' }[phase]), live = el('p', ''), bar = document.createElement('footer'); title.id = 'rr-title'; live.dataset.live = '';
    bar.append(...{ setup: [el('button', 'Ride', start)], recording: [el('button', 'Pause', pause)], paused: [el('button', 'Finish', finish), el('button', 'Resume', start)], finished: [el('button', 'Back', () => { phase = 'paused'; draw(); }), el('button', 'Save ride', save)] }[phase]);
    const about = el('p', phase === 'setup' ? [area, named, event?.title, watch && `Watching ${watch}`, join && `Joining ${join}`, against && `Against ${against}`, tour && `Touring ${tour}`].filter(Boolean).join(' · ') : name), away = el('button', ride ? 'Keep for later' : 'Close', close); dialog.replaceChildren(title, ...(phase === 'recording' ? [] : [away]), about, ...(ride ? [live] : []), said, bar); say(''); if (ride) show();
  }
  draw(); document.body.append(dialog); dialog.showModal(); if (quick && phase === 'setup') start();
  return { async suspend() { pause(); return wrote; }, leave() { if (phase === 'recording') pause(); else if (ride && phase !== 'finished') keep(); end(); }, phase: () => phase };
};
export const openAstra = openAt(60);

/** A Host with everything in memory. `kept`, `saved` and `said` are what it's been given. Nobody's out, and nothing's asked of a network. */
export function pretendHost(over = {}) {
  const kept = new Map(), saved = [], said = [], calls = [], k = (key) => JSON.stringify(key), none = () => new Promise((_, no) => queueMicrotask(() => no(Object.assign(new Error('There’s no connection.'), { code: 'busy' }))));
  return { kept, saved, said, calls, owner: 'maya', current: () => true, files: { scene: '', reader: '', css: '', coast: '', pass: '' }, metric: true, profile: { weight: 64, heightCm: 171, ftp: 240 }, mine: [], planned: null,
    store: { get: async (key) => structuredClone(kept.get(k(key))), put: async (key, value) => { kept.set(k(key), structuredClone(value)); }, del: async (key) => { kept.delete(k(key)); } },
    net: { world: { ask: none, connect() { throw new Error('There’s no connection.'); } }, ask: none, pair: { share: () => () => {}, ready: async () => false }, weather: none },
    saveNumbers: (n) => { calls.push(['numbers', n]); }, rides: async () => [], loadRide: none, routes: async () => [], loadRoute: none, async save(ride, fit) { saved.push({ ride, fit }); return { done: [{ id: `itm_ride-${ride.start}` }] }; },
    toast: (words) => { said.push(words); }, open: (r) => { calls.push(['open', r.id]); }, done: () => { calls.push(['done']); }, ...over };
}
