import {createAtlasAlerts} from './activity.js';

// Only the owner's current plan is shown. The account service remains authoritative.
const ATLAS = '/atlas/#ride-watch';
const CALENDAR_ID = /^[a-f0-9]{32}$/;
const ACTIVE = new Set(['watching', 'suggestion', 'changed']);
const DAY = 86400000;
const todayRoute = route => route?.kind === 'tab' && (route.tab === 'today' || route.tab === 'workspace' && !route.tool && !route.arg);

export function connectRideWatch(F, root, { send = fetch, now = Date.now } = {}) {
  const owner = F.session.view?.user?.id, {el, btn, row} = F.ui;
  const panel = el('section', {class:'ifl-card ride-watch-summary', 'aria-label':'Atlas ride plan'});
  let closed = false;
  const allowed = () => !closed && !!owner && !F.signal.aborted && F.session.view?.user?.id === owner &&
    F.session.apps?.atlas === true && F.session.view?.apps?.mail === true;
  const onToday = () => allowed() && todayRoute(F.route) && document.visibilityState !== 'hidden';
  let marker, pending, currentWatch, refreshTimer, refreshed = -Infinity, writing = false, episode = 0;

  async function request(action = '', data) {
    const check = () => { if (!allowed()) throw new DOMException('Released', 'AbortError'); };
    check();
    marker ||= crypto.subtle.digest('SHA-256', new TextEncoder().encode('atlas-owner:' + owner)).then(buffer =>
      Array.from(new Uint8Array(buffer).slice(0, 16), value => value.toString(16).padStart(2, '0')).join(''));
    const expected = await marker;
    check();
    const response = await send('/atlas/api/ride-watch' + action, {
      method: data ? 'POST' : 'GET', cache: 'no-store', credentials: 'same-origin', redirect:'error',
      headers: {'X-Atlas-Owner':expected, ...(data ? {'X-Inflite':'1', 'Content-Type':'application/json'} : {})},
      signal: AbortSignal.any([F.signal, AbortSignal.timeout(12000)]),
      ...(data ? {body:JSON.stringify(data)} : {})
    });
    check();
    if (!response.ok || response.headers.get('X-Atlas-Owner') !== expected)
      throw new Error('The ride plan could not be checked.');
    const {watch} = await response.json();
    check();
    return watch;
  }
  function read() {
    if (!pending) pending = request().finally(() => { pending = null; });
    return pending;
  }
  function clear() {
    clearTimeout(refreshTimer);
    panel.remove();
    currentWatch = null;
  }
  function render(watch) {
    clear();
    if (!onToday() || !watch || !(ACTIVE.has(watch.status) || watch.status === 'expired') || !Number.isSafeInteger(watch.revision)) return;
    currentWatch = watch;
    const active = () => onToday() && currentWatch === watch && panel.isConnected;
    const go = path => { if (active()) F.nav.go(path); };
    const format = new Intl.DateTimeFormat(undefined, {weekday:'short', hour:'numeric', minute:'2-digit', timeZone:watch.timezone, timeZoneName:'short'});
    const title = watch.routeName || 'Planned ride';
    if (watch.end <= now()) {
      if (now() - watch.end >= DAY) return;
      panel.replaceChildren(row({title:'Review your ride', sub:title, lead:{app:'fitness'}, run:() => go(ATLAS), trail:'chevron'}));
      root.append(panel);
      refreshTimer = setTimeout(clear, Math.max(1000, watch.end + DAY - now()));
      return;
    }
    if (watch.status === 'expired' || watch.expiresAt <= now()) {
      refreshTimer = setTimeout(() => refresh(true), Math.min(DAY, Math.max(1000, watch.end-now())));
      return;
    }
    const suggestion = watch.suggestion;
    const summary = watch.status === 'changed' ? 'Your ride or calendar has changed. Review the plan in Atlas.' :
      watch.status === 'suggestion' && Number.isFinite(suggestion?.start) ? 'Suggested departure · ' + format.format(suggestion.start) :
      'Departure · ' + format.format(watch.start);
    const rule = watch.mode === 'auto' ? 'Atlas can move this ride up to ' + watch.maxEarlier + ' minutes earlier.' : 'Atlas will suggest changes for you to review.';
    const rows = [row({title, sub:summary, run:() => go(ATLAS), trail:'chevron'}),
      row({title:'Route in Fitness', lead:{app:'fitness'}, run:() => go('/fitness/#routes'), trail:'chevron'})];
    if (CALENDAR_ID.test(watch.calendarId)) rows.push(row({title:'Event in Calendar', lead:{app:'calendar'}, run:() => go('/calendar/#item=' + watch.calendarId), trail:'chevron'}));
    const stop = btn('Stop watching', {small:true, run:async () => {
      if (!active() || writing) return;
      writing = true;
      stop.disabled = true;
      try {
        // Stop affects this revision only. A second tab may already have edited the plan.
        await request('/stop', {expectedRevision:watch.revision});
        if (active()) { clear(); F.toast('Ride watch stopped.'); }
      } catch { if (active()) F.toast('Check the latest ride plan and try again.'); }
      finally { writing = false; if (onToday()) void refresh(true); }
    }});
    panel.replaceChildren(el('div', {class:'org-today-head'}, el('img', {src:'/atlas.svg', alt:'', width:32, height:32}),
      el('h2', {text:'Watched ride'})), ...rows, el('p', {text:rule}), stop);
    root.append(panel);
    refreshTimer = setTimeout(() => refresh(true), Math.min(5 * 60000, Math.max(1000, watch.expiresAt - now())));
  }
  async function refresh(force = false) {
    if (!onToday()) { ++episode; clear(); refreshed = -Infinity; return; }
    if (writing || !force && now() - refreshed < 30000) return;
    const turn = ++episode;
    try {
      const watch = await read();
      if (turn !== episode || !onToday()) return;
      refreshed = now();
      render(watch);
    } catch { if (turn === episode) clear(); }
  }
  const offs = [F.on('route', () => refresh()), F.on('visible', () => refresh()),
    F.on('hidden', () => { ++episode; clear(); refreshed = -Infinity; }), F.on('apps', () => refresh())];
  function destroy() {
    if (closed) return;
    closed = true;
    ++episode;
    clear();
    for (const off of offs) off();
    F.signal.removeEventListener('abort', destroy);
  }
  F.signal.addEventListener('abort', destroy, {once:true});
  void refresh();
  return {
    destroy,
    async matchesCalendarEvent(id) {
      const current = () => allowed() && F.route?.app === 'calendar' && F.route.key === 'item' && F.route.arg === id;
      if (!current() || !CALENDAR_ID.test(id)) return false;
      try { const watch = await read(); return current() && watch?.calendarId === id && (ACTIVE.has(watch.status) || watch.status === 'expired'); }
      catch { return false; }
    }
  };
}

// Mounted once by the signed-in admin shell. Both readers observe the same lifetime.
export function connectAtlasShell(F, today) {
  const alerts = createAtlasAlerts(F);
  const rides = connectRideWatch(F, today);
  return {
    matchesCalendarEvent:rides.matchesCalendarEvent,
    destroy() { alerts.destroy(); rides.destroy(); }
  };
}
