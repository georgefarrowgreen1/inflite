// The least the first generation's Fitness needs around it, in a document of its own at /frame/fitness. Its styles are for
// a whole page and its sheets are put on the page's body, so a shadow root wouldn't hold either: a frame does, both ways.
// It's put here by tools/build.mjs beside the first generation's own framework files, and talks to app/src/screens/fitness.
//
//   up:    { t: 'on' } it's showing · { t: 'off', why: 'unlinked' | 'down' | 'broke' } it can't · { t: 'head', title, line, acts: [label] }
//          { t: 'at', hash } where it is now · { t: 'out', to } somewhere else in InFlite · { t: 'shut' } Astra was closed
//   down:  { t: 'go', hash } · { t: 'act', n } one of its header's buttons · { t: 'theme', dark }
import { REGISTRY, format, parse } from './roof/router.js';
import * as ui from './roof/ui.js';
import { createSheets } from './roof/sheet.js';
import { toast } from './roof/toast.js';
import { loadStyles } from './roof/modules.js';
import { also, glyphs } from './glyphs.js';

const root = document.documentElement, stage = document.getElementById('stage'), astra = new URLSearchParams(location.search).has('astra'), R = REGISTRY.fitness, HOME = '/frame/fitness';
const tell = (m) => parent.postMessage(m, location.origin);
// (its icons are drawn by the first generation's menu, which isn't here)
globalThis.IFL = { glyph: (name) => { const d = glyphs[name] ?? glyphs[also[name]]; return d ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>` : ''; }, iconUrl: () => '' };
const theme = (dark) => { root.dataset.theme = dark ? 'dark' : 'light'; };

const over = new AbortController(), F = { signal: over.signal, route: null, sheet: null }; F.sheet = createSheets(F);
let instance = null, acts = [], user = { id: null, name: null }, fails = 0; const subs = {};
const emit = (e, x) => { for (const f of [...subs[e] ?? []]) f(x); }, seen = () => document.visibilityState === 'visible';
document.addEventListener('visibilitychange', () => emit(seen() ? 'visible' : 'hidden'));

/** Goes somewhere in Fitness itself, or asks the app to go anywhere else. */
async function go(to, { replace } = {}) {
  const r = parse(to, { roof: { fitness: true } }); if (r?.kind !== 'app' || r.app !== 'fitness') { const u = new URL(to, location.origin); if (u.origin === location.origin) tell({ t: 'out', to: u.pathname + u.search + u.hash }); return false; }
  const hash = to.includes('#') ? to.slice(to.indexOf('#')) : ''; if (hash !== location.hash) history[replace ? 'replaceState' : 'pushState']({ depth: (history.state?.depth ?? 0) + (replace ? 0 : 1) }, '', HOME + location.search + hash);
  return show(r, hash);
}
async function show(r, hash) { F.sheet.closeAll(); F.route = r; if (!astra) tell({ t: 'at', hash }); await instance.show(r, null); return true; }
addEventListener('popstate', () => { const r = parse(`/fitness/${location.hash}`, { roof: { fitness: true } }); if (instance && r) void show(r, location.hash); });

const view = ui.el('div', { id: 'm-fitness', class: 'view ifl-screen ifl-pane-screen', data: { app: 'fitness' } }), box = ui.el('div', { class: 'm-fitness ifl-in-pane', 'aria-label': 'Fitness' }); view.append(box);
const fw = {
  contract: 1, app: 'fitness', screenEl: view, signal: over.signal, ui,
  header: { set(h) { if (h.acts) acts = h.acts; if (!astra) tell({ t: 'head', title: String(h.title ?? ''), line: String(h.line ?? ''), acts: acts.map((a) => String(a.label)) }); } },
  nav: { go, back: () => history.back(), section: (section, o) => go(format({ app: 'fitness', section, arg: o?.arg ?? null }), o), href: (key, arg = null) => format({ app: 'fitness', key, arg }), depth: () => history.state?.depth ?? 0 },
  sheet: { open: (s) => F.sheet.open({ app: 'fitness', ...s }) }, toast: (text, o) => toast(text, { ...o, app: 'fitness' }),
  // (sharing something from it starts in its own Chat, which isn't here: Chat is InFlite's)
  send: async () => false, sendButton: () => null, search: { provide: () => () => {}, clearPrivate() {} }, changed() {},
  session: { get user() { return user; }, lost: async () => { tell({ t: 'off', why: 'unlinked' }); return false; }, hubAgain: async () => {} },
  visible: seen, on(e, f) { (subs[e] ??= new Set()).add(f); return () => subs[e].delete(f); },
  theme: () => root.dataset.theme, motion: () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full', zoomTarget() {}, fill(on) { root.classList.toggle('ifl-fill', !!on); },
  loadStyle: (p) => R.css.includes(p) ? loadStyles(p) : Promise.reject(new Error('not its own')),
  lazy: (f) => Promise.resolve(f(fails ? `?retry=${fails}` : '')).catch((e) => { fails++; throw e; }),
  stale: () => false, service: async () => { throw new Error('no service'); }, tabs: { away() {}, badge() {} }, preference: () => undefined, onPreferences: () => () => {}, confirmIdentity: async () => false,
  hive: Object.freeze({ available: async () => false, generate: async () => { throw new Error('not here'); } }),
};

/** Its indoor rides, opened as its own Today opens them. They aren't at an address of their own there. */
async function ride() {
  const [core, { recordWithLibrary }] = await Promise.all([import('/fitness/roof/core.js'), import('/fitness/ride-recorder.js')]), owner = user.id, shut = () => { core.hold('recorder', false); tell({ t: 'shut' }); };
  for (const end = Date.now() + 20e3; !core.S.me; await new Promise((ok) => { setTimeout(ok, 100); })) if (Date.now() > end) throw new Error('its account never came');
  core.hold('recorder', true); await recordWithLibrary({ astra: true, app: core, owner, current: () => core.S.me?.id === owner, loadWorld: () => import('/fitness/alpine.js'), toast: fw.toast, open: (a) => tell({ t: 'out', to: `/fitness/act/${encodeURIComponent(a.id)}` }), done: shut });
}

addEventListener('message', (e) => {
  if (e.source !== parent || e.origin !== location.origin || !e.data) return; const m = e.data;
  if (m.t === 'theme') { theme(!!m.dark); emit('theme', root.dataset.theme); } else if (m.t === 'act') acts[m.n]?.run?.(); else if (m.t === 'go' && instance) void go(`/fitness/${m.hash}`, { replace: true });
});
addEventListener('pagehide', () => { try { void instance?.flush?.(); instance?.hide?.(); } catch { /* it was going anyway */ } });
// (a link in it to another part of InFlite is the app's to open, not this frame's)
document.addEventListener('click', (e) => { const a = e.target.closest?.('a[href]'); if (!a || e.defaultPrevented || a.target || a.hasAttribute('download') || e.metaKey || e.ctrlKey || new URL(a.href).origin !== location.origin) return; const to = new URL(a.href); if (/^\/(api|fitness\/.+\.\w+$)/.test(to.pathname)) return; e.preventDefault(); void go(to.pathname + to.search + to.hash); });

theme(matchMedia('(prefers-color-scheme: dark)').matches); tell({ t: 'hello' });
try {
  // (asked first, so that nobody waits on a module for an account that isn't there)
  const r = await fetch(`/api/fitness/me?today=1&since=${Date.now()}`).catch(() => null), me = r?.ok ? await r.json().catch(() => null) : null;
  if (r?.status === 401 || me?.signedIn === false) tell({ t: 'off', why: 'unlinked' }); else if (!me) tell({ t: 'off', why: 'down' });
  else {
    user = { id: me.id, name: me.name ?? null }; if (!astra) { stage.append(view); }
    const [mod] = await Promise.all([import(R.entry), ...R.css.map(loadStyles)]); if (mod.CONTRACT !== 1) throw new Error(`its contract is ${mod.CONTRACT}`);
    if (astra) { view.hidden = false; stage.append(view); }
    instance = await mod.mount(box, fw); await show(parse(`/fitness/${astra ? '#today' : location.hash}`, { roof: { fitness: true } }), location.hash); if (astra) { await ride(); view.inert = true; } tell({ t: 'on' });
  }
} catch (e) { console.error(e); tell({ t: 'off', why: navigator.onLine === false ? 'down' : 'broke' }); }
