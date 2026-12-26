// What every card InFlite draws in a chat stands on: its talk with the chat, the chat's own colours and letters, dates in words, and one way to draw.
// tools/cards.mjs puts it into each of the five, before that card's own few lines. It loads nothing, keeps nothing and sends nothing except to the
// window it's in (`up`), and every word that came from outside is put in as text: `el` is the only thing here that makes anything on the page.
const root = document.documentElement, main = document.querySelector('main'), told = document.getElementById('told'), up = window.parent, WAIT = 30_000;

// ---- the chat, by the MCP Apps standard: JSON-RPC to the window this is in, and only what comes from that window is heard
const asked = new Map(); let next = 1;
const post = (m) => up.postMessage({ jsonrpc: '2.0', ...m }, '*');
/** Asks the chat for something. What comes back is { result }, { error }, or { late } after thirty seconds; and `after` is given an answer that comes later still, so that what's shown is what happened. */
const ask = (method, params, after) => new Promise((done) => {
  const id = next++, t = setTimeout(() => { asked.set(id, after ?? (() => {})); done({ late: true }); }, WAIT);
  asked.set(id, (m) => { clearTimeout(t); done(m); }); post({ id, method, params });
});
addEventListener('message', (e) => {
  const m = e.data; if (e.source !== up || !m || typeof m !== 'object' || m.jsonrpc !== '2.0') return;
  if (typeof m.method !== 'string') { const f = asked.get(m.id); if (f && ('result' in m || 'error' in m)) { asked.delete(m.id); f(m); } return; }
  if (m.id !== undefined) { post({ id: m.id, ...(m.method === 'ping' || m.method === 'ui/resource-teardown' ? { result: {} } : { error: { code: -32601, message: 'This card doesn’t do that.' } }) }); return; }
  const p = m.params && typeof m.params === 'object' ? m.params : {};
  if (m.method === 'ui/notifications/tool-result') first(p);
  else if (m.method === 'ui/notifications/tool-input' || m.method === 'ui/notifications/tool-input-partial') hold();
  else if (m.method === 'ui/notifications/tool-cancelled') { if (!now) { stuck = { title: 'This was stopped', sub: 'Ask again if you still want it.' }; draw(true); } }
  else if (m.method === 'ui/notifications/host-context-changed') { context(p); draw(); }
});

// ---- what the chat says of itself
let caps = null, chat = {}, ready = false, full = false;
/** Whether the chat passes a card's own requests on. One that doesn't say is asked. */
const calls = () => !caps || !!caps.serverTools;
/** Ours, and the chat's name for it. They're taken together or not at all: its words on our ground might not be read. */
const COLOURS = { '--bg': '--color-background-primary', '--quiet': '--color-background-secondary', '--ink': '--color-text-primary', '--mut': '--color-text-secondary' }, EDGES = { '--line': '--color-border-secondary', '--hair': '--color-border-tertiary' };
// (a colour or the name of a typeface, and nothing that could fetch something)
const plain = (v) => typeof v === 'string' && v.length < 300 && !/url|var\(|image|[;{}<>\\@]/i.test(v), colour = (v) => plain(v) && CSS.supports('color', v);
function context(x) {
  if (!x || typeof x !== 'object') return; chat = { ...chat, ...x };
  if (chat.theme === 'light' || chat.theme === 'dark') root.dataset.theme = chat.theme; else delete root.dataset.theme;
  const v = (chat.styles && chat.styles.variables) || {}, all = Object.values(COLOURS).every((k) => colour(v[k])), put = (k, x) => x ? root.style.setProperty(k, x) : root.style.removeProperty(k);
  for (const [k, theirs] of Object.entries(COLOURS)) put(k, all && v[theirs]); for (const [k, theirs] of Object.entries(EDGES)) put(k, all && colour(v[theirs]) && v[theirs]);
  put('--font', plain(v['--font-sans']) && v['--font-sans']);
  const edge = chat.safeAreaInsets || {}; for (const [k, n] of [['--up', edge.top], ['--down', edge.bottom]]) put(k, Number.isFinite(n) && n > 0 && `${Math.min(n, 200)}px`);
  if (typeof x.displayMode === 'string') full = x.displayMode === 'fullscreen';
}
let size = '';
const sized = () => { if (!ready || full) return; const height = Math.ceil(document.body.getBoundingClientRect().height), width = root.clientWidth, s = `${width} ${height}`; if (s !== size) { size = s; post({ method: 'ui/notifications/size-changed', params: { width, height } }); } };

// ---- words
/** Anyone's words, on one line and not endless. */
const cut = (x, most = 160) => { const s = typeof x === 'string' ? x.replace(/\s+/g, ' ').trim() : ''; return s.length > most ? `${s.slice(0, most - 1).trimEnd()}…` : s; };
const title = (x) => cut(x) || 'No title';
let zone;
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
const tick = (x, t, d) => { const k = `t ${x.id}`; return el('label', { class: 'row' }, what(t, d), el('input', { type: 'checkbox', 'data-k': k, checked: !left(x), disabled: !!busy, change: () => { const o = mark(x); if (off.has(o)) off.delete(o); else off.add(o); note = ''; draw(); } })); };
/** At most five lines: all of them, or the first four and how many more. */
const five = (all, one, where) => all.length <= 5 ? all.map(one) : [...all.slice(0, 4).map(one), el('li', { class: 'more' }, `${all.length - 4} more${where}`)];

// ---- how it is now
/** `now` is what InFlite last said; `off` what's been unticked; `busy` the button that's waiting; `stuck` what to say instead of a card; `shut`: InFlite refused, so only its own page is left; `lost`: something didn't get through. */
let now = null, off = new Set(), busy = '', note = '', stuck = null, shut = false, lost = false, turn = 0, origin = '', spec;
const mark = (x) => JSON.stringify([x.id, x.title ?? x.start]), left = (x) => off.has(mark(x));
/** An address this may open: on InFlite's own origin, as its first answer named it, or null. */
function safe(open) {
  try { const u = new URL(open), near = u.hostname === 'localhost' || u.hostname === '127.0.0.1'; return u.origin === origin && (u.protocol === 'https:' || (u.protocol === 'http:' && near)) && !u.username && !u.password ? u.href : null; } catch { return null; }
}
const LISTS = { day: 'things', yes: 'steps', week: 'things', times: 'times' };
/** Whether this card can draw what it's been sent. */
const good = (c) => !!c && typeof c === 'object' && (c.card === 'ended' || spec.knows.includes(c.card)) && typeof c.origin === 'string' && (!LISTS[c.card] || (Array.isArray(c[LISTS[c.card]]) && c[LISTS[c.card]].every((x) => x && typeof x === 'object')));
function take(c) { now = c; origin ||= c.origin; if (typeof c.zone === 'string') zone = c.zone; stuck = null; shut = false; lost = false; }

/** A button. `wait` is what it says while it's waiting. */
const act = (k, t, go, { first, wait, no } = {}) => ({ k, t, go, first, wait, no });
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
  try { const v = spec.draw(now); return shut ? { ...v, acts: [opens()] } : v; } catch { return { title: 'This card can’t show that', sub: 'It’s in InFlite.', acts: [opens()] }; }
}
/** Draws it all again, and leaves the keyboard where it was. `aloud`: something happened, so it's said as well. */
function draw(aloud) {
  const at = document.activeElement, held = at && at !== document.body, k = held && at.dataset.k, v = view(), acts = (v.acts ?? []).filter(Boolean);
  root.classList.toggle('full', full); main.setAttribute('aria-busy', String(!now && !stuck));
  main.replaceChildren(...[
    el('header', {}, el('i', { class: 'mark', 'aria-hidden': 'true' }), el('div', { class: 'words' }, el('h1', { tabindex: '-1' }, v.title), v.sub ? el('p', {}, v.sub) : null), full ? el('button', { type: 'button', class: 'shut', 'data-k': 'shut', 'aria-label': 'Close', click: smaller }) : null),
    v.rows && v.rows.length ? el('ul', {}, v.rows) : null, v.days ? el('div', { class: 'days' }, v.days) : null, note ? el('p', { class: 'note' }, note) : null, acts.length ? el('footer', {}, acts.map(button)) : null,
  ].filter(Boolean));
  if (held) ([...main.querySelectorAll('[data-k]')].find((x) => x.dataset.k === k && !x.disabled) ?? main.querySelector('h1')).focus({ preventScroll: true });
  if (aloud) told.textContent = lines(v.title, v.sub, note); sized();
}

// ---- closer
async function closer(k) {
  if (spec.modes.includes('fullscreen') && Array.isArray(chat.availableDisplayModes) && chat.availableDisplayModes.includes('fullscreen')) {
    if (busy) return; busy = k; draw(); const m = await ask('ui/request-display-mode', { mode: 'fullscreen' }); busy = '';
    if (m.result && m.result.mode === 'fullscreen') { full = true; draw(); return; }
  }
  const url = safe(now.open); if (url) go(k, url); else draw();
}
async function smaller() { const m = await ask('ui/request-display-mode', { mode: 'inline' }); full = !!m.result && m.result.mode === 'fullscreen'; size = ''; draw(); }

// ---- asking InFlite, by way of the assistant
const over = (m) => m.error && (m.error.code === 401 || /\b401\b|unauthori[sz]ed|invalid_token/i.test(String(m.error.message)));
const ended = () => { now = { card: 'ended', open: now && now.open, guess: true }; stuck = null; shut = false; note = ''; draw(true); };
/** InFlite's own words for why it didn't: the text of its answer. */
const why = (r) => cut(((Array.isArray(r.content) ? r.content : []).find((x) => x && x.type === 'text') ?? {}).text, 240);
/** One press: `tool` with `args`, once. `late` is what to say if there's no answer, and `judge` what to add to the one that came. */
async function press(k, tool, args, { late, judge, then }) {
  if (busy) return; busy = k; note = ''; const mine = ++turn; draw();
  const got = (m) => {
    if (mine !== turn) return; busy = '';
    if (m.late) stuck = { title: 'InFlite hasn’t answered', sub: late };
    else if (over(m)) return ended();
    else if (!m.result) { lost = true; note = 'That didn’t get through. Try again, or open InFlite.'; }
    else if (good(m.result.structuredContent)) { take(m.result.structuredContent); note = (now.card !== 'ended' && judge && judge(now)) || ''; if (full && now.state && now.state !== 'waiting' && !now.rest) smaller(); if (then && !note && then(now)) return; }
    else { stuck = null; shut = true; note = (m.result.isError && why(m.result)) || 'InFlite’s answer can’t be shown here.'; refresh(true); }
    draw(true);
  };
  got(await ask('tools/call', { name: tool, arguments: args }, got));
}
let looking = false, looked = 0;
/** How it stands, asked each time it's shown: an old card says what became of it. `keep`: after a refusal, whose own words stay. */
async function refresh(keep) {
  if (!spec.asks || !ready || busy || looking || !now || !now.change || !calls()) return; looking = true; looked = Date.now();
  const mine = turn, id = now.rest ? now.rest.change : now.change, old = 'InFlite couldn’t be asked just now, so this may be old.';
  const got = (m) => {
    looking = false; if (busy || mine !== turn || now.card === 'ended') return; if (over(m)) return ended(); const c = m.result && m.result.structuredContent;
    if (good(c)) { if (now.rest && c.state === 'waiting') return; const same = !shut && !stuck && note !== old && JSON.stringify(c) === JSON.stringify(now); take(c); if (!keep) note = ''; if (!same) draw(true); }
    else if (keep || stuck) return; else if (m.result) { shut = true; note = (m.result.isError && why(m.result)) || old; draw(true); } else if (note !== old) { note = old; draw(true); }
  };
  got(await ask('tools/call', { name: 'card_state', arguments: { change: id } }, got));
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
  if (c.state === 'undone') return { title: 'Undone', sub: 'InFlite has it as it was before.', acts: [opens()] };
  if (c.state === 'expired') return { title: 'It’s too late for these', sub: `Nothing was changed. Ask ${cut(c.app, 40) || 'again'}${c.app ? ' again' : ''} if you still want them.` };
  if (asking) return { title: title(c.title), sub: 'Asked. The others answer in InFlite.', acts: [opens()] };
  if (!c.kept) return { title: 'Nothing was kept', sub: 'None of these could be done. InFlite says why.', acts: [opens()] };
  const undo = c.undo && calls(), day = c.done && dayOf(c.done), plainly = c.steps && c.steps.some((s) => s.kind === 'note' || s.kind === 'change') ? 'in InFlite' : 'in your day';
  return {
    title: `Kept ${c.kept}${c.done ? ` at ${hm(c.done)}` : ''}`, sub: `${day && away(day) ? `On ${whole(day)}. ` : ''}${things(c.kept)} ${plainly} now.${undo ? ' Undo is in InFlite too.' : ''}`,
    acts: [undo ? act('undo', c.kept === 1 ? 'Undo' : 'Undo all', () => press('undo', 'card_undo', { change: c.change }, { late: 'This may have been undone, or not. Look in InFlite.', judge: (a) => a.state === 'undone' ? '' : 'Nothing was undone here. You can undo it in InFlite.' }), { wait: 'Undoing…' }) : opens()],
  };
}
/** The button that keeps what's ticked, of `all`; or, when a yes here isn't enough, the one that opens InFlite. */
function keep(c, change, all, t) {
  if (!c.here || !calls()) return opens('Approve in InFlite', true); const on = all.filter((x) => !left(x)).map((x) => x.id), n = on.length;
  return act('keep', t ?? (all.length === 1 ? 'Keep it' : n ? `Keep ${n}` : 'Keep'), () => press('keep', 'card_yes', { change, steps: on }, {
    late: 'It may have been kept, or not. Look in InFlite.',
    judge: (a) => a.state === 'done' || a.state === 'part-done' ? (!a.kept || a.rest || a.kept >= n ? '' : `${n - a.kept === 1 ? 'One wasn’t' : `${n - a.kept} weren’t`} kept. InFlite says why.`)
      : a.state !== 'waiting' ? '' : a.change !== change ? 'This has changed since you saw it, so nothing was kept. Have another look.' : a.here ? 'Nothing was kept. Try again, or open InFlite.' : 'Nothing was kept here. Approve it in InFlite.',
  }), { first: true, wait: 'Keeping…', no: !n });
}
const never = (c, one) => act('no', one ? 'Not this' : 'Not these', () => press('no', 'card_no', { change: c.change }, { late: 'This may still be waiting. Look in InFlite.', judge: (a) => a.state === 'waiting' ? 'It’s still waiting. Look in InFlite.' : '' }), { wait: 'One moment…' });
const byMail = (c, n) => c.mail ? `${cut(c.app, 40)} can read Mail, so ${n === 1 ? 'this is' : 'these are'} approved in InFlite` : `${n === 1 ? 'This is' : 'These are'} approved in InFlite`;

/** When a step is, in words: “On your list, for Friday”, “Sunday, 16:00 to 17:00”. */
const stepped = (s) => s.about ? cut(s.about, 240) : s.kind === 'task' ? `On your list${s.due ? `, for ${named(s.due)}` : ''}` : s.kind === 'note' ? 'A note' : s.at ? `${start(named(dayOf(s.at)))}, ${span(s.at, s.until)}` : s.day ? `${start(named(s.day))}, all day` : '';
/** Changes to say yes to. (Votes draws it too: check_change is asked about either.) */
function yes(c) {
  const done = became(c); if (done) return done;
  const all = c.steps, n = all.length, here = c.here && calls(), row = here ? (s) => el('li', {}, tick(s, title(s.title), stepped(s))) : (s) => line(null, title(s.title), stepped(s)), many = n > 5 && !full;
  if (!n) return { title: 'Waiting for your yes', sub: 'It was changed in InFlite, so see it there before you approve it.', acts: [opens('Approve in InFlite', true)] };
  const adds = all.every((s) => s.kind !== 'change'), look = act('closer', 'Look closer', () => closer('closer'), { wait: 'Opening…' });
  return {
    title: here ? (adds ? (n === 1 ? 'Add this?' : `Add these ${n}?`) : n === 1 ? 'Make this change?' : `Make these ${n} changes?`) : n === 1 ? '1 change to approve' : `${n} changes to approve`, sub: here ? `${things(n)} only yours` : byMail(c, n),
    rows: full ? all.map(row) : five(all, row, ''), acts: [keep(c, c.change, all), here && lost ? opens() : many ? look : here ? never(c, n === 1) : null],
  };
}
