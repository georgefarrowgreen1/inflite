// What every card InFlite draws in a chat stands on: its talk with the chat, the chat's own colours and letters, dates in words, and one way to draw.
// tools/cards.mjs puts it into each of them, before that card's own few lines. It loads nothing, keeps nothing and sends nothing except to the
// window it's in (`up`), and every word that came from outside is put in as text: `el` is the only thing here that makes anything on the page.
const root = document.documentElement, main = document.querySelector('main'), told = document.getElementById('told'), up = window.parent, WAIT = 30_000;

// ---- the chat, by the MCP Apps standard: JSON-RPC to the window this is in, and only what comes from that window is heard
const asked = new Map(); let next = 1;
const post = (m) => up.postMessage({ jsonrpc: '2.0', ...m }, '*');
/** Asks the chat for something. What comes back is { result }, { error }, or { late } after thirty seconds (or `most`); and `after` is given an answer that comes later still, so that what's shown is what happened. */
const ask = (method, params, after, most = WAIT) => new Promise((done) => {
  const id = next++, t = setTimeout(() => { asked.set(id, after ?? (() => {})); done({ late: true }); }, most);
  asked.set(id, (m) => { clearTimeout(t); done(m); }); post({ id, method, params });
});
addEventListener('message', (e) => {
  const m = e.data; if (e.source !== up || !m || typeof m !== 'object' || m.jsonrpc !== '2.0') return;
  if (typeof m.method !== 'string') { const f = asked.get(m.id); if (f && ('result' in m || 'error' in m)) { asked.delete(m.id); f(m); } return; }
  if (m.id !== undefined) { post({ id: m.id, ...(m.method === 'ping' || m.method === 'ui/resource-teardown' ? { result: {} } : { error: { code: -32601, message: 'This card doesn’t do that.' } }) }); return; }
  const p = m.params && typeof m.params === 'object' ? m.params : {};
  if (m.method === 'ui/notifications/tool-result') first(p);
  else if (m.method === 'ui/notifications/tool-input' || m.method === 'ui/notifications/tool-input-partial') { hold(); if (!now && m.method === 'ui/notifications/tool-input' && p.arguments && typeof p.arguments.change === 'string') id = p.arguments.change; }
  else if (m.method === 'ui/notifications/tool-cancelled') { if (!now) { stuck = { title: 'This was stopped', sub: 'Ask again if you still want it.' }; draw(true); } }
  else if (m.method === 'ui/notifications/host-context-changed') { context(p); draw(); }
});

// ---- what the chat says of itself
let caps = null, chat = {}, ready = false, full = false;
/** Whether the chat passes a card's own requests on. One that doesn't say is asked. */
const calls = () => !caps || !!caps.serverTools;
/** Whether it lets a card be this large. One that doesn't say isn't asked. */
const offers = (mode) => Array.isArray(chat.availableDisplayModes) && chat.availableDisplayModes.includes(mode);
/** Ours, and the chat's name for it. They're taken together or not at all, and only if its words can be read on its ground. */
const COLOURS = { '--bg': '--color-background-primary', '--quiet': '--color-background-secondary', '--ink': '--color-text-primary', '--mut': '--color-text-secondary' }, EDGES = { '--line': '--color-border-secondary', '--hair': '--color-border-tertiary' };
// (a colour or the name of a typeface, and nothing that could fetch something or that means whatever's round it)
const plain = (v) => typeof v === 'string' && v.length < 300 && !/url|var\(|image|[;{}<>\\@]/i.test(v), colour = (v) => plain(v) && !/^\s*(?:transparent|currentcolor|inherit|initial|unset|revert(?:-layer)?)\s*$/i.test(v) && CSS.supports('color', v);
const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
/** How light a colour comes out here, from 0 to 1; or nothing, for one that can be seen through. */
function light(v) {
  root.style.color = v; const c = getComputedStyle(root).color; root.style.color = ''; if (!pen) return NaN; pen.clearRect(0, 0, 1, 1); pen.fillStyle = 'transparent'; pen.fillStyle = c; pen.fillRect(0, 0, 1, 1); const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
  const part = (n) => (n /= 255) <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4; return a === 255 ? .2126 * part(r) + .7152 * part(g) + .0722 * part(b) : NaN;
}
const apart = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
function context(x) {
  if (!x || typeof x !== 'object') return; chat = { ...chat, ...x };
  if (chat.theme === 'light' || chat.theme === 'dark') root.dataset.theme = chat.theme; else delete root.dataset.theme;
  const v = (chat.styles && chat.styles.variables) || {}, l = Object.values(COLOURS).every((k) => colour(v[k])) ? Object.values(COLOURS).map((k) => light(v[k])) : null, all = !!l && [0, 1].every((on) => [2, 3].every((ink) => apart(l[on], l[ink]) >= 4.5)), put = (k, x) => x ? root.style.setProperty(k, x) : root.style.removeProperty(k);
  for (const [k, theirs] of Object.entries(COLOURS)) put(k, all && v[theirs]); for (const [k, theirs] of Object.entries(EDGES)) put(k, all && colour(v[theirs]) && v[theirs]);
  // (what's ours beside them, such as the green of a new thing, is for the kind of ground that they are)
  if (all) root.dataset.theme = l[0] < l[2] ? 'dark' : 'light';
  put('--font', plain(v['--font-sans']) && CSS.supports('font-family', v['--font-sans']) && v['--font-sans']);
  const edge = chat.safeAreaInsets || {}; for (const [k, n] of [['--up', edge.top], ['--down', edge.bottom]]) put(k, Number.isFinite(n) && n > 0 && `${Math.min(n, 200)}px`);
  if (typeof x.displayMode === 'string') full = x.displayMode === 'fullscreen';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { context({}); draw(); });
let size = '';
const sized = () => { if (full) stay(); if (!ready || full) return; const height = Math.ceil(document.body.getBoundingClientRect().height), width = root.clientWidth, s = `${width} ${height}`; if (s !== size) { size = s; post({ method: 'ui/notifications/size-changed', params: { width, height } }); } };
/** Looked at closer, what's at the top and the bottom stays there only while that leaves most of the window for the list; and what the keyboard goes to is never left under them. */
function stay() {
  const [a, b] = ['header', 'footer'].map((q) => { const e = main.querySelector(q); return e ? e.offsetHeight : 0; }), on = full && a + b < innerHeight * .4; root.classList.toggle('stay', on); root.style.scrollPadding = on ? `${a + 8}px 0 ${b + 8}px` : '';
}

// ---- words
/** Anyone's words, on one line and not endless. */
const cut = (x, most = 160) => { const s = typeof x === 'string' ? x.replace(/\s+/g, ' ').trim() : ''; return s.length > most ? `${s.slice(0, most - 1).trimEnd()}…` : s; };
const title = (x) => cut(x) || 'No title';
let zone, odd = false;
const said = (at, how, timeZone) => { for (const z of [timeZone, undefined]) try { return new Intl.DateTimeFormat('en-GB', { ...how, timeZone: z }).format(new Date(at)).replaceAll(',', ''); } catch { /* a place this browser doesn't know: its own, then */ } return ''; };
const hm = (at) => said(at, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, zone), dayOf = (at) => said(at, { year: 'numeric', month: '2-digit', day: '2-digit' }, zone).split('/').reverse().join('-');
const inDay = (day, how) => said(`${day}T12:00:00Z`, how, 'UTC'), short = (day) => inDay(day, { weekday: 'short' }), weekday = (day) => inDay(day, { weekday: 'long' });
const away = (day) => (Date.parse(day) - Date.parse(dayOf(Date.now()))) / 864e5, whole = (day) => inDay(day, { weekday: 'long', day: 'numeric', month: 'long' });
/** “Sunday” in the week ahead, and “Sunday 27 December” after it or before today. */
const named = (day) => { const n = away(day); return n === 0 ? 'today' : n > 0 && n < 7 ? weekday(day) : whole(day); };
/** “Saturday 2”, with its month once that isn't plain. */
const dated = (day) => Math.abs(away(day)) > 27 ? whole(day) : inDay(day, { weekday: 'long', day: 'numeric' });
const start = (s) => s.charAt(0).toUpperCase() + s.slice(1), some = (n, one, many) => n === 1 ? one : `${n} ${many}`;
/** “An hour”, “1 hour 30”. */
const lasts = (at, until) => { const m = Math.round((Date.parse(until) - Date.parse(at)) / 6e4), h = Math.floor(m / 60), r = m % 60; return !(m > 0) || m >= 1440 ? '' : m < 60 ? some(m, 'A minute', 'minutes') : r ? `${some(h, '1 hour', 'hours')} ${r}` : some(h, 'An hour', 'hours'); };
const span = (at, until) => `${hm(at)}${until ? ` to ${dayOf(until) === dayOf(at) ? '' : `${named(dayOf(until))}, `}${hm(until)}` : ''}`;
const lines = (...all) => all.filter(Boolean).map((s) => s.replace(/\.$/, '')).join('. ');

// ---- drawing
/** One thing on the page. What's inside is other things made here, or words, which go in as words whoever wrote them. */
function el(tag, set, ...inside) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(set ?? {})) if (typeof v === 'function') e.addEventListener(k, v); else if (k === 'checked') e.checked = v; else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? '' : v);
  e.append(...inside.flat().filter((x) => x !== null && x !== undefined && x !== '' && x !== false)); return e;
}
const what = (t, d) => el('span', { class: 'what' }, el('b', {}, t), d ? el('small', {}, d) : null), whenIs = (...parts) => el('span', { class: 'when' }, parts.map((x) => el('span', {}, x)));
/** A line: when, what, and what's at its end. */
const line = (when, t, d, end, cls) => el('li', {}, el('div', { class: `row${cls ? ` ${cls}` : ''}` }, when ? whenIs(...when) : null, what(t, d), end));
/** A line with a tick, all of which is the tick's. */
const tick = (x, t, d) => { const k = `t ${x.id}`; return el('label', { class: 'row' }, what(t, d), el('input', { type: 'checkbox', 'data-k': k, checked: !left(x), disabled: !!busy, change: () => { if (off.has(x.id)) off.delete(x.id); else off.add(x.id); note = ''; draw(); } })); };
/** At most five lines: all of them, or the first four and how many more. */
const five = (all, one, where) => all.length <= 5 ? all.map(one) : [...all.slice(0, 4).map(one), el('li', { class: 'more' }, `${all.length - 4} more${where}`)];

// ---- how it is now
/** `now` is what InFlite last said, and `id` the plan it's of; `off` what's been unticked; `busy` the button that's waiting; `stuck` what to say instead of a card; `shut`: InFlite refused, so only its own page is left. */
let now = null, id = '', off = new Set(), busy = '', note = '', stuck = null, shut = false, turn = 0, origin = '', spec;
const left = (x) => off.has(x.id);
/** Whenever the words send someone to InFlite, there's a button that goes there. */
const sent = () => /InFlite/.test(note);
/** What was last on show to be ticked, `gate`: it isn't what's there now, and nobody's pressed anything since; `added`: some of it is new; `since`: when something else last came up in its place; and how many were kept before the rest was (`sooner`). */
let last = null, gate = false, added = false, since = -Infinity, sooner = 0;
const alike = (a, b) => JSON.stringify(a) === JSON.stringify(b), said_ = (x) => [x.title ?? x.start, x.kind, x.about], shown = (x) => [x.id, said_(x), x.start, x.at, x.until, x.day, x.due];
/** Whether something in a newer plan is still ticked: only what was, under the same words. What was unticked never is again, whichever of its words or its number it's kept; nor is what's new. (`own`: it's only what was ticked, so its number may be another's old one.) */
const still = (x, was, own) => { const it = was.find((y) => y.id === x.id && alike(said_(y), said_(x))); return it ? !left(it) : was.some((y) => !left(y) && alike(said_(y), said_(x))) && (own || !was.some((y) => left(y) && (y.id === x.id || alike(said_(y), said_(x))))); };
const CHANGED = 'This has changed since you saw it', changed = (so = '') => `${CHANGED}${so}. Have another look.${added ? ' What’s new isn’t ticked.' : ''}`;
/** An address this may open: on InFlite's own origin, as its first answer named it, or null. */
function safe(open) {
  try { const u = new URL(open), near = u.hostname === 'localhost' || u.hostname === '127.0.0.1'; return u.origin === origin && (u.protocol === 'https:' || (u.protocol === 'http:' && near)) && !u.username && !u.password ? u.href : null; } catch { return null; }
}
const LISTS = { route: 'ways', day: 'things', yes: 'steps', week: 'things', times: 'times' };
/** Whether this card can draw what it's been sent. */
const good = (c) => !!c && typeof c === 'object' && (c.card === 'ended' || c.card === 'hers' || spec.knows.includes(c.card)) && typeof c.origin === 'string' && (!LISTS[c.card] || (Array.isArray(c[LISTS[c.card]]) && c[LISTS[c.card]].every((x) => x && typeof x === 'object') && (c.state !== 'waiting' || c[LISTS[c.card]].length > 0)));
/** Shows what InFlite said. If that's a newer plan than was on show, nothing of it's kept until someone who's seen it has pressed something: unless it's only what they'd just asked for, which `own` says. */
function take(c, own) {
  const rest = c.rest, plan = rest ? rest.change : c.change, list = plan && (rest ? rest.things : c[LISTS[c.card]]), open = c.state === 'waiting' || !!rest;
  if (now && now.rest && c.change === now.rest.change && c.state !== 'waiting') sooner += now.kept;
  if (list && list.length) {
    const was = last, differs = was && (was.id !== plan || !alike(was.list.map(shown), list.map(shown))); added = false;
    if (differs) { const asked_ = !!own && own(list, was.list, c), not = list.filter((x) => !still(x, was.list, asked_)); added = not.some((x) => !was.list.some((y) => left(y) && (y.id === x.id || alike(said_(y), said_(x))))); off = new Set(not.map((x) => x.id)); if (open) gate = !asked_; if (gate || rest) since = performance.now(); }
    last = { id: plan, list };
  }
  if (!open || !list) gate = false; if (now && now.state !== c.state) since = performance.now();
  now = c; id = plan || id; origin ||= c.origin; if (typeof c.zone === 'string') { zone = c.zone; try { new Intl.DateTimeFormat('en-GB', { timeZone: zone }); odd = false; } catch { odd = true; } } stuck = null; shut = false;
}
// (a press in the first moments after something else has come up was meant for what was there before; and one after that is by someone who's seen it)
const SOON = 1000;
main.addEventListener('click', (e) => { if (performance.now() - since < SOON) { e.preventDefault(); e.stopPropagation(); } else if (e.target.closest('button, input')) gate = false; }, true);

/** A button. `wait` is what it says while it's waiting; `yes`: it keeps something. */
const act = (k, t, go, { first, wait, no, yes } = {}) => ({ k, t, go, first, wait, no, yes });
/** The one that opens InFlite: none, if it has nowhere of InFlite's to go. */
const opens = (t = 'Open in InFlite', first = false, k = 'open') => { const url = safe(now && now.open); return url && act(k, t, () => go(k, url), { first, wait: 'Opening…' }); };
/** Set while InFlite's being opened. Someone who's back from it needn't wait for the chat to say that it was. */
let opening = null;
async function go(k, url) {
  if (busy) return; const mine = opening = {}; busy = k; note = ''; draw(); const m = await ask('ui/open-link', { url }); if (opening !== mine) return; opening = null; busy = '';
  if (!m.result || m.result.isError) note = `If nothing opened, go to ${new URL(url).host} yourself.`; draw(!!note);
}
const button = (a) => el('button', { type: 'button', class: a.first ? 'main' : undefined, 'data-k': a.k, 'aria-disabled': busy || a.no ? 'true' : undefined, 'aria-busy': busy === a.k ? 'true' : undefined, click: () => { if (!busy && !a.no) a.go(); } }, busy === a.k ? a.wait : a.t);

function view() {
  if (stuck) return { ...stuck, acts: [opens()] };
  if (!now) return { title: 'InFlite', sub: 'One moment…' };
  if (now.card === 'ended') return { title: 'This connection has ended', sub: 'Nothing here can be kept now. What you kept before is still in your day.', acts: [opens(now.guess ? undefined : 'Connect again in InFlite')] };
  if (now.card === 'hers') return hers(now);
  try { const v = spec.draw(now); return shut ? { ...v, acts: [opens()] } : !gate ? v : { ...v, acts: (v.acts ?? []).map((a) => a && a.yes ? act('seen', 'Got it', () => { note = ''; since = performance.now(); draw(); }, { first: true }) : a) }; } catch { return { title: 'This card can’t show that', sub: 'It’s in InFlite.', acts: [opens()] }; }
}
let drawn = null;
/** Draws it all again if anything on it has changed, and leaves the keyboard where it was. `aloud`: something happened, so it's said as well. */
function draw(aloud) {
  const at = document.activeElement, held = at && at !== document.body, k = held && at.dataset.k, v = view(), acts = (v.acts ?? []).filter(Boolean), clock = odd && now && now.card !== 'ended' ? 'These times are by this device’s own clock.' : '';
  root.classList.toggle('full', full); main.setAttribute('aria-busy', String(!now && !stuck));
  const all = [
    el('header', {}, el('i', { class: 'mark', 'aria-hidden': 'true' }), el('div', { class: 'words' }, el('h1', { tabindex: '-1' }, v.title), v.sub ? el('p', {}, v.sub) : null), full && offers('inline') ? el('button', { type: 'button', class: 'shut', 'data-k': 'shut', 'aria-label': 'Close', click: smaller }) : null),
    v.rows && v.rows.length ? el('ul', {}, v.rows) : null, v.days ? el('div', { class: 'days' }, v.days) : null, note || clock ? el('p', { class: 'note' }, [note, clock].filter(Boolean).join(' ')) : null, acts.length ? el('footer', {}, acts.map(button)) : null,
  ].filter(Boolean), is = { now, off: [...off].join('\n') };
  // (a finger that's down on a button keeps it, unless what it does has changed)
  if (!drawn || drawn.now !== is.now || drawn.off !== is.off || all.length !== main.childNodes.length || !all.every((x, i) => x.isEqualNode(main.childNodes[i]))) {
    main.replaceChildren(...all); drawn = is;
    if (held) { const it = [...main.querySelectorAll('[data-k]')].find((x) => x.dataset.k === k && !x.disabled); (it ?? main.querySelector('h1')).focus({ preventScroll: !!it || !full }); }
  }
  if (aloud) told.textContent = lines(v.title, v.sub, note); sized();
}

// ---- closer
async function closer(k) {
  if (spec.modes.includes('fullscreen') && offers('fullscreen')) {
    const larger = (m) => { if (!m.result || m.result.mode !== 'fullscreen') return false; full = true; if (!note.includes(CHANGED)) note = ''; draw(); return true; };
    if (busy) return; busy = k; draw(); const m = await ask('ui/request-display-mode', { mode: 'fullscreen' }, larger, 2000); busy = ''; if (larger(m)) return;
    // (by now InFlite opening would be a surprise: there's a button for it)
    if (m.late) { note = 'This chat didn’t make it larger. InFlite shows all of it.'; draw(true); return; }
  }
  const url = safe(now.open); if (url) go(k, url); else draw();
}
async function smaller() { if (!offers('inline')) return; const got = (m) => { if (!m.result) return; full = m.result.mode === 'fullscreen'; size = ''; draw(); }; got(await ask('ui/request-display-mode', { mode: 'inline' }, got)); }

// ---- asking InFlite, by way of the assistant
// (the chat's own words for it, as near as can be told: “unauthorized” by itself may be someone who said no to the chat)
const over = (m) => m.error && (m.error.code === 401 || /\b401\b|invalid_token/i.test(String(m.error.message)));
const ended = () => { now = { card: 'ended', open: now && now.open, guess: true }; stuck = null; shut = false; note = ''; draw(true); };
/** InFlite's own words for why it didn't: the text of its answer. */
const why = (r) => cut(((Array.isArray(r.content) ? r.content : []).find((x) => x && x.type === 'text') ?? {}).text, 240);
/** One press: `tool` with `args`, once. `judge` is what to add to how things stand after it, `doubt` what there's no telling if that can't be found out, `own` whether a newer plan is only what this asked for, and `then` what else the press is for: only ever done at once, and never when the answer was late (`again` says to press it again). */
async function press(k, tool, args, { judge, doubt, own, then, again }) {
  if (busy) return; busy = k; note = ''; const mine = ++turn, add = () => { const j = (now.card !== 'ended' && now.card !== 'hers' && judge(now)) || ''; return gate && !j.includes(CHANGED) ? [j, changed()].filter(Boolean).join(' ') : j; }; draw();
  const settle = (c) => { take(c, own); note = add(); if (full && c.state && c.state !== 'waiting' && !c.rest) smaller(); };
  const got = (m, late) => {
    if (mine !== turn) return; const c = m.result && m.result.structuredContent; if (over(m)) { turn++; busy = ''; return ended(); }
    if (good(c)) { turn++; if (!late) busy = ''; settle(c); if (then && !note && c.state === 'waiting' && c.card !== 'hers') { if (late) note = again; else if (then(c)) return; } draw(true); return; }
    if (late) return; busy = ''; if (!m.late) turn++;
    // It may have been done and it may not. So it isn't guessed at: InFlite's asked, once, how things stand
    const no = m.result && m.result.isError && why(m.result); shut = !!no; note = no || ''; stuck = no ? null : { title: 'No answer from InFlite', sub: 'Finding out how it stands. You can look in InFlite.' }; draw(true);
    stand((_, c) => {
      if (c) { settle(c); if (no) note = gate ? `${no} ${changed()}` : no; else if (then && !note && c.state === 'waiting') note = again; } else if (no) note = `${no} Look in InFlite to see how it stands.`; else stuck = { title: 'No answer from InFlite', sub: `There’s no telling from here whether ${doubt}. Look in InFlite.` }; draw(true);
    });
  };
  got(await ask('tools/call', { name: tool, arguments: args }, (m) => got(m, true)));
}
let looking = null, looked = 0;
/** Asks InFlite how it stands. `done` is given what came, and the card if it was one: unless something's been pressed since, or a press has been answered, as that's newer. */
async function stand(done) {
  const mine = turn, me = looking = {}; looked = Date.now();
  const got = (m) => {
    if (looking === me) looking = null; if ((busy && !opening) || mine !== turn) return; if (over(m)) return ended(); let c = m.result && m.result.structuredContent; if (!good(c)) return done(m, null);
    // (the rest of a plan is still waiting: what was kept of it stays on the card)
    const r = now.rest; if (r && c.card === now.card && c.state === 'waiting' && c.change === r.change) c = { ...now, here: c.here, mail: c.mail, rest: { ...r, things: c.things } }; done(m, c);
  };
  got(await ask('tools/call', { name: 'card_state', arguments: { change: id } }, got));
}
/** The same each time it's shown: an old card says what became of it, and what's newer than it was. */
function refresh() {
  if (!spec.asks || !ready || busy || looking || !now || !id || !calls()) return; const old = 'InFlite couldn’t be asked just now, so this may be old.';
  stand((m, c) => {
    if (c) { if (!shut && !stuck && note !== old && alike(c, now)) return; take(c); note = gate ? changed() : ''; draw(true); }
    else if (stuck || gate || now.card === 'ended') return; else if (m.result) { shut = true; note = (m.result.isError && why(m.result)) || old; draw(true); } else if (note !== old) { note = old; draw(true); }
  });
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') return; if (opening) { opening = null; busy = ''; draw(); } if (Date.now() - looked > 5000) refresh(); });

/** The answer this card was made for. It comes once, and a chat may send the ones to the card's own requests the same way: those aren't heard twice. */
function first(r) {
  if (now) return; clearTimeout(quiet); const c = r.structuredContent;
  if (good(c)) { take(c); draw(true); refresh(); }
  else { stuck = r.isError ? { title: 'InFlite couldn’t do that', sub: why(r) || 'Ask again, or open InFlite yourself.' } : { title: 'This card can’t show that', sub: 'The answer is in the chat.' }; draw(true); }
}
let quiet;
const hold = () => { if (now) return; clearTimeout(quiet); quiet = setTimeout(() => { if (now) return; stuck = { title: 'InFlite hasn’t answered', sub: 'Ask again, or open InFlite yourself.' }; draw(true); }, WAIT); };

/** Starts a card. `knows`: what it can draw; `modes`: how large it may be; `asks`: whether how it stands can change; `draw`: { title, sub, rows, days, acts } of what InFlite said. */
async function card(name, o) {
  spec = { modes: ['inline'], asks: true, knows: [name], ...o }; draw(); hold(); new ResizeObserver(sized).observe(document.body); if (up === window) return;
  const met = (m) => { const r = m.result ?? {}; caps = r.hostCapabilities && typeof r.hostCapabilities === 'object' ? r.hostCapabilities : null; context(r.hostContext); };
  met(await ask('ui/initialize', { protocolVersion: '2026-01-26', appInfo: { name: `inflite-${name}`, title: 'InFlite', version: '1.0.0' }, appCapabilities: { availableDisplayModes: spec.modes } }, (m) => { met(m); draw(); }));
  ready = true; post({ method: 'ui/notifications/initialized', params: {} }); draw(); refresh();
}

// ---- a plan's own words, which Yes, Week and Times share
const things = (n) => n === 1 ? 'It’s' : 'They’re';
/** What became of a plan that isn't waiting; null while it is. */
function became(c, asking) {
  if (c.state === 'waiting') return null;
  if (c.state === 'declined') return asking ? { title: title(c.title), sub: 'Nobody was asked.' } : { title: 'Not kept', sub: 'Nothing was added or changed.' };
  if (c.state === 'undone') return { title: 'Undone', sub: sooner ? `What was kept before, ${sooner} of them, isn’t touched.` : 'InFlite has it as it was before.', acts: [opens()] };
  if (c.state === 'expired') return { title: 'It’s too late for these', sub: `Nothing was changed. Ask ${cut(c.app, 40) || 'again'}${c.app ? ' again' : ''} if you still want them.` };
  if (asking) return { title: title(c.title), sub: c.kept ? 'Asked. The others answer in InFlite.' : 'Nobody was asked. InFlite says why.', acts: [opens()] };
  if (!c.kept) return { title: 'Nothing was kept', sub: 'None of these could be done. InFlite says why.', acts: [opens()] };
  const undo = c.undo && calls(), back = c.back || 0, day = c.done && dayOf(c.done), plainly = c.steps && c.steps.some((s) => s.kind === 'note' || s.kind === 'change') ? 'in InFlite' : 'in your day';
  return {
    title: `Kept ${c.kept}${sooner ? ' more' : ''}${c.done ? ` at ${hm(c.done)}` : ''}`, sub: `${day && away(day) ? `On ${whole(day)}. ` : ''}${things(c.kept)} ${plainly} now${sooner ? `, with the ${sooner} from before` : ''}.${back ? ` ${back === 1 ? 'The other one was' : `The other ${back} were`} put back.` : ''}${undo ? ' Undo is in InFlite too.' : ''}`,
    acts: [undo ? act('undo', sooner ? (c.kept === 1 ? 'Undo this one' : `Undo these ${c.kept}`) : c.kept === 1 ? 'Undo' : 'Undo all', () => press('undo', 'card_undo', { change: c.change }, { doubt: c.kept === 1 ? 'this was undone' : 'these were undone', judge: (a) => a.state === 'undone' ? '' : (a.back || 0) > back ? 'Some of it couldn’t be put back. InFlite says why.' : a.undo ? 'Nothing was undone. Try again, or open InFlite.' : 'Nothing was undone here. InFlite has how it stands.' }), { wait: 'Undoing…' }) : opens(), undo && sent() ? opens() : null],
  };
}
/** A plan the person has changed themselves: the assistant isn't told to what, so nor is this. */
const HERS = { done: 'It’s been done, as you changed it.', 'part-done': 'Some of it’s been done, as you changed it.', declined: 'You said no to it, so nothing was done.', undone: 'It was undone.', expired: 'It’s too late for it now, and nothing was done.' };
const hers = (c) => c.state === 'waiting' ? { title: 'Waiting for your yes', sub: 'You changed it in InFlite, so approve it there.', acts: [opens('Approve in InFlite', true)] } : { title: 'You changed this in InFlite', sub: HERS[c.state], acts: [opens()] };
/** The button that keeps what's ticked, of `all`; or, when a yes here isn't enough, the one that opens InFlite. */
function keep(c, change, all, t) {
  if (!c.here || !calls()) return opens('Approve in InFlite', true); const on = all.filter((x) => !left(x)).map((x) => x.id), n = on.length, k = c.rest ? 'rest' : 'keep';
  return act(k, t ?? (all.length === 1 ? 'Keep it' : n ? `Keep ${n}` : 'Keep'), () => press(k, 'card_yes', { change, steps: on }, {
    doubt: n === 1 ? 'this was kept' : 'these were kept',
    // (what doesn't fit any more is offered again, and the card says so: it's no more than what was ticked)
    own: (list, was, a) => !!a.rest && list.every((x) => was.some((y) => !left(y) && y.title === x.title)),
    judge: (a) => a.state === 'done' || a.state === 'part-done' ? (!a.kept || a.rest || a.kept >= n ? '' : `${n - a.kept === 1 ? 'One wasn’t' : `${n - a.kept} weren’t`} kept. InFlite says why.`)
      : a.state !== 'waiting' ? '' : a.change !== change ? changed(', so nothing was kept') : a.here ? 'Nothing’s been kept so far. Try again, or open InFlite.' : 'Nothing was kept here. Approve it in InFlite.',
  }), { first: true, wait: 'Keeping…', no: !n, yes: true });
}
const never = (c, one) => act('no', one ? 'Not this' : 'Not these', () => press('no', 'card_no', { change: c.change }, { doubt: one ? 'this is still waiting' : 'these are still waiting', judge: (a) => a.state === 'waiting' ? 'It’s still waiting. Try again, or open InFlite.' : '' }), { wait: 'One moment…' });
const byMail = (c, n) => c.long ? `There’s too much to show all of it here, so ${n === 1 ? 'this is' : 'these are'} approved in InFlite` : c.already ? `${n === 1 ? 'This changes something you have already, so it’s' : 'These change something you have already, so they’re'} approved in InFlite` : c.mail ? `${cut(c.app, 40)} can read Mail, so ${n === 1 ? 'this is' : 'these are'} approved in InFlite` : `${n === 1 ? 'This is' : 'These are'} approved in InFlite`;

/** When a step is, in words: “On your list, for Friday”, “Sunday, 16:00 to 17:00”. */
const MOST = 240, stepped = (s) => s.about ? cut(s.about, full ? 1000 : MOST) : s.kind === 'task' ? `On your list${s.due ? `, for ${named(s.due)}` : ''}` : s.kind === 'note' ? 'A note' : s.at ? `${start(named(dayOf(s.at)))}, ${span(s.at, s.until)}` : s.day ? `${start(named(s.day))}, all day` : '';
/** Changes to say yes to. (Votes draws it too: check_change is asked about either.) */
function yes(c) {
  const done = became(c); if (done) return done;
  const all = c.steps, n = all.length, here = c.here && calls(), name = (s) => cut(s.title, full ? 500 : 160) || title(), row = here ? (s) => el('li', {}, tick(s, name(s), stepped(s))) : (s) => line(null, name(s), stepped(s));
  // (nobody's asked to keep what they can't see all of without somewhere to see it)
  const more = !full && (n > 5 || all.some((s) => String(s.about ?? '').length > MOST || String(s.title ?? '').length > 160)), adds = all.every((s) => s.kind !== 'change'), look = act('closer', 'Look closer', () => closer('closer'), { wait: 'Opening…' });
  return {
    title: here ? (adds ? (n === 1 ? 'Add this?' : `Add these ${n}?`) : n === 1 ? 'Make this change?' : `Make these ${n} changes?`) : n === 1 ? '1 change to approve' : `${n} changes to approve`, sub: here ? `${things(n)} only yours` : byMail(c, n),
    rows: full ? all.map(row) : five(all, row, ''), acts: [keep(c, c.change, all), here && sent() ? opens() : more ? look : here ? never(c, n === 1) : null],
  };
}
