// Locally rendered review of the authoritative Fitness, Weather and Calendar data.
const unavailable = {
  'no-route': 'Save a route in Fitness to compare departure times.',
  'route-needs-saving': 'Open the route in Fitness and save it again to plan with Hive.',
  'outside-forecast': 'There is no route forecast for this day yet.',
  'forecast-unavailable': 'The route forecast is unavailable. Try again shortly.',
  'calendar-unavailable': 'Calendar could not verify your availability. Try again shortly.',
  'no-window': 'No available departure fits your duration, return time and calendar.',
};
const watchLabels = {
  watching: 'Watching your ride', suggestion: 'A different departure may suit you',
  changed: 'Your saved plan changed', expired: 'Watch ended', stopped: 'Watch stopped',
};
function el(tag, cls, text) {
  const element = document.createElement(tag);
  if (cls) element.className = cls;
  if (text != null) element.textContent = String(text);
  return element;
}
function action(label, run, cls = 'quiet-button') {
  const b = el('button', cls, label);
  b.type = 'button'; b.addEventListener('click', run); return b;
}
function field(label, type, value) {
  const wrap = el('label', '', label), input = el('input');
  input.type = type; input.value = value == null ? '' : String(value);
  wrap.append(input); return { wrap, input };
}
function when(start, tz, date = false) {
  return new Intl.DateTimeFormat(undefined, { timeZone: tz, ...(date ? { weekday:'short', month:'short', day:'numeric' } : {}), hour:'numeric', minute:'2-digit' }).format(start);
}
function span(start, end, tz) { return when(start, tz, true) + ' – ' + when(end, tz); }
const goodCoord = xy => Array.isArray(xy) && xy.length === 2 && xy.every(Number.isFinite) && Math.abs(xy[0]) <= 180 && Math.abs(xy[1]) <= 90;

// Render the user's own geometry without disclosing the route to a tile server.
export function routeMap(route) {
  const line = (route.line || []).filter(goodCoord);
  if (line.length < 2) return null;
  const pins = (route.pins || []).filter(p => goodCoord([p.lon, p.lat]));
  const base = line[0][0], latScale = Math.max(0.01, Math.cos(line[0][1] * Math.PI / 180));
  const project = ([lon, lat]) => [((lon - base + 540) % 360 - 180) * latScale, -lat];
  const points = line.map(project), markers = pins.map(p => project([p.lon, p.lat]));
  const all = [...points, ...markers], xs = all.map(p => p[0]), ys = all.map(p => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys), width = Math.max(...xs) - x, height = Math.max(...ys) - y;
  const scale = Math.min(272 / Math.max(.00001, width), 122 / Math.max(.00001, height));
  const coord = p => [150 + (p[0] - x - width/2) * scale, 75 + (p[1] - y - height/2) * scale];
  const svgNode = (tag, attrs) => {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attrs)) n.setAttribute(name, String(value));
    return n;
  };
  const map = svgNode('svg', { viewBox:'0 0 300 150', role:'img', 'aria-label':route.name + ' route outline with ' + pins.length + ' checkpoints', class:'ride-line-map' });
  map.append(svgNode('polyline', { points: points.map(p => coord(p).map(v => v.toFixed(2)).join(',')).join(' '), fill:'none', stroke:'currentColor', 'stroke-width':2.6, 'stroke-linejoin':'round', 'stroke-linecap':'round' }));
  const [sx, sy] = coord(points[0]);
  map.append(svgNode('circle', { cx:sx, cy:sy, r:5, class:'ride-origin' }));
  markers.forEach((point, i) => {
    const [cx, cy] = coord(point);
    map.append(svgNode('circle', { cx, cy, r:7.5, class:'ride-pin' }));
    const number = svgNode('text', { x:cx, y:cy+3.5, 'text-anchor':'middle', class:'ride-pin-label' });
    number.textContent = String(i+1); map.append(number);
  });
  return map;
}
export function rideRequestDefaults(prompt, date = new Date()) {
  const normalized = (prompt || '').toLowerCase();
  const options = {};
  const words = {one:1, two:2, three:3, four:4};
  const duration = /\b(\d+(?:\.\d+)?|one|two|three|four)[- ]*(hours?|hrs?|minutes?|mins?)\b/.exec(normalized);
  if (duration) {
    const value = Math.round((words[duration[1]] || Number(duration[1])) * (/^h/.test(duration[2]) ? 60 : 1));
    if (value > 0 && value <= 1440) options.minutes = value;
  }
  const weekdays = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
  const explicitDay = /\b\d{4}-\d{2}-\d{2}\b/.exec(normalized)?.[0];
  const dayString = d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
  let offset;
  const weekday = weekdays.findIndex(d => normalized.includes(d));
  if (explicitDay) options.day = explicitDay;
  else if (weekday >= 0) offset = (weekday - date.getDay() + 7) % 7;
  else if (/\btomorrow\b/.test(normalized)) offset = 1;
  else if (/\btoday\b/.test(normalized)) offset = 0;
  else if (/\bweekend\b/.test(normalized)) {
    offset = date.getDay() === 0 ? 0 : 6 - date.getDay();
    if (date.getDay() !== 0) {
      const sunday = new Date(date); sunday.setDate(sunday.getDate() + offset + 1);
      options.alternateDay = dayString(sunday);
    }
  }
  if (offset !== undefined) {
    const day = new Date(date);
    day.setDate(day.getDate() + offset);
    options.day = dayString(day);
  }
  const clock = /\bby\s+(?:(noon|midday)|([01]?\d|2[0-3])(?::([0-5]\d))?\s*(am|pm)?)\b/.exec(normalized);
  if (clock) {
    let h = clock[1] ? 12 : Number(clock[2]);
    if (clock[4] && h <= 12) h = h % 12 + (clock[4] === 'pm' ? 12 : 0);
    options.returnBy = String(h).padStart(2, '0') + ':' + (clock[3] || '00');
  }
  return options;
}
export function mountRideWatch({ body, api, signal, go, prompt = '', conversationForReceipt, onReceipt }) {
  let watch, chosen, overview, step, pending = false, stopped = false, intent = null;
  let {alternateDay, ...input} = rideRequestDefaults(prompt);
  let weekendResults = [], weekendReason = '', mode = 'suggest', maxEarlier = 30;
  const head = el('div', 'ride-watch-content'), status = el('p', 'ride-feedback');
  status.setAttribute('role','status'); status.setAttribute('aria-live','polite');
  body.replaceChildren(head, status);
  const current = () => !signal.aborted && !stopped;
  function navigate(path, label) {
    const a = el('a', 'text-button', label); a.href = path;
    a.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault(); go(path);
    });
    return a;
  }
  function feedback(text, error = false) {
    status.classList.toggle('error', error); status.textContent = text;
  }
  async function run(task, wait) {
    if (pending || !current()) return;
    pending = true;
    body.setAttribute('aria-busy','true');
    head.inert = true; feedback(wait);
    try { await task(); }
    catch (err) {
      if (!current() || err.accountChanged) return;
      if (step === 'review' && err.status === 409) {
        overview = chosen = intent = null; form();
        feedback('The ride, calendar or forecast changed. Compare departures again before saving.', true);
      } else feedback(err.message || 'Hive could not complete this request. Try again.', true);
    } finally {
      pending = false;
      if (current()) { head.inert = false; body.removeAttribute('aria-busy'); }
    }
  }
  function section(name) {
    step = name; head.replaceChildren(); feedback('');
    const scroll = body.closest('.ifs-body');
    if (scroll) scroll.scrollTop = 0;
  }
  async function load(withRequest = false) {
    const result = await api('ride-watch', 'GET', undefined, {signal});
    if (!current()) return;
    watch = result.watch;
    if (watch && !(withRequest && prompt.trim())) receipt(); else form();
  }
  function context(name, remove = true) {
    const chip = el('div','ride-context'), icon = el('img');
    icon.src = '/apps/fitness.svg'; icon.alt = ''; icon.width = 22; icon.height = 22;
    chip.append(icon, el('span','',name || 'Saved Fitness route'));
    if (remove) {
      const drop = action('×', () => {
        section('detached'); overview = chosen = intent = null;
        head.append(el('p','', 'Attach your saved Fitness route to compare ride times.'), action('Attach Fitness route', form));
      }, 'ride-remove');
      drop.setAttribute('aria-label','Remove Fitness route'); chip.append(drop);
    }
    return chip;
  }
  function form() {
    section('form');
    const f = el('form','ride-fields'), row = el('div','ride-field-pair');
    const day = field('Ride date','date',input.day), mins = field('Duration (minutes)','number',input.minutes);
    mins.input.min = '1'; mins.input.max = '1440'; mins.input.step = '1';
    const back = field('Return by (optional)','time',input.returnBy);
    const submit = el('button','primary-button','Compare departures'); submit.type = 'submit';
    row.append(mins.wrap, back.wrap);
    f.append(day.wrap);
    if (alternateDay) {
      const nextSunday = alternateDay;
      const flexible = field('Also check Sunday','checkbox');
      flexible.input.checked = true; flexible.wrap.prepend(flexible.input);
      flexible.wrap.className = 'ride-weekend-choice';
      // Editing the date makes it an explicit, single-day request.
      day.input.addEventListener('input',()=>{ alternateDay = null; flexible.wrap.remove(); });
      flexible.input.addEventListener('change',()=>{ alternateDay = flexible.input.checked ? nextSunday : null; });
      f.append(flexible.wrap);
    }
    f.append(row,submit);
    f.addEventListener('submit', e => {
      e.preventDefault(); if (!f.reportValidity()) return;
      input = {};
      if (day.input.value) input.day = day.input.value;
      if (mins.input.value) input.minutes = mins.input.valueAsNumber;
      if (back.input.value || watch) input.returnBy = back.input.value || null;
      run(preview,'Checking the route forecast and Calendar…');
    });
    head.append(context(overview?.route?.name), el('p','muted','Compare the forecast along your route with free time in Calendar. Empty fields use your saved ride.'), f, navigate('/fitness/#routes','Edit route and checkpoints in Fitness'));
    if (watch) head.append(action('View saved plan',receipt));
  }
  async function preview() {
    weekendResults = [];
    weekendReason = '';
    let result;
    if (alternateDay && input.day) {
      const days = [input.day,alternateDay];
      const responses = await Promise.allSettled(days.map(day => api('ride-watch/preview','POST',{...input,day},{signal})));
      if (!current()) return;
      const revoked = responses.find(r => r.status === 'rejected' && r.reason?.accountChanged);
      if (revoked) throw revoked.reason;
      if (responses.every(r => r.status === 'rejected')) throw responses[0].reason;
      weekendResults = responses.map((r,i) => ({ day:days[i], name:i ? 'Sunday' : 'Saturday', data:r.status === 'fulfilled' ? r.value : null }));
      const ready = weekendResults.filter(r => r.data?.state === 'ready' && r.data.choices?.length && r.data.route?.version);
      if (!ready.length) {
        form();
        feedback(weekendResults.map(r => r.name+' · '+(unavailable[r.data?.state] || 'Availability could not be checked.')).join(' '));
        return;
      }
      // The server ranks each day by complete route forecasts, official warnings,
      // daylight, rain and gusts. Compare only each day's best eligible option.
      const factors = result => {
        const c=result.data.choices[0];
        return [Math.max(0,...(c.warnings || []).map(w=>Number(w.level)||1)),Number(!!c.forecastPartial),Number(c.daylight !== true),c.rainChance ?? 101,c.gust ?? Infinity,c.start];
      };
      let best = ready[0];
      if (ready.length === 2) {
        const left = factors(ready[0]), right = factors(ready[1]);
        const difference = left.findIndex((value,i) => value !== right[i]);
        if (difference >= 0 && right[difference] < left[difference]) best = ready[1];
        const reasons = ['has the lowest warning level','has fuller forecast coverage','offers a daylight departure',
          'has a lower peak rain chance','has lower forecast gusts','has the earliest comparable departure'];
        if (left[3] === 101 || right[3] === 101) reasons[3] = 'has a rain forecast available';
        if (!Number.isFinite(left[4]) || !Number.isFinite(right[4])) reasons[4] = 'has a wind forecast available';
        weekendReason = difference < 0 ? 'Both days have a free window.' : 'Both days fit. '+best.name+' '+reasons[difference]+'.';
      }
      result = best.data;
    } else result = await api('ride-watch/preview','POST',input,{signal});
    if (!current()) return;
    overview = result; intent = chosen = null;
    if (result.day && !alternateDay) input.day = result.day;
    if (result.minutes) input.minutes = result.minutes;
    if (result.returnBy) input.returnBy = result.returnBy;
    if (result.state !== 'ready' || !result.choices?.length || !result.route?.version) {
      form(); feedback(unavailable[result.state] || 'No departure is available. Try another day or return time.'); return;
    }
    times();
  }
  function times() {
    section('times'); intent = null;
    head.append(context(overview.route.name));
    if (weekendResults.length) {
      const currentDay = weekendResults.find(r => r.data === overview), other = weekendResults.find(r => r !== currentDay);
      const switchable = other.data?.state === 'ready' && other.data.choices?.length && other.data.route?.version;
      const reason = switchable ? weekendReason : other.name+' · '+(unavailable[other.data?.state] || 'Availability could not be checked.');
      head.append(el('p','',currentDay.name+' departures. '+reason));
      if (switchable) head.append(action('Compare '+other.name+' departures',()=>{ overview=other.data; chosen=null; times(); },'text-button'));
    }
    const map = routeMap(overview.route);
    if (map) {
      head.append(map);
      if (overview.route.provider === 'BRouter / OpenStreetMap') {
        const credit = el('small','muted','Routing by BRouter · ');
        const osm = el('a','','© OpenStreetMap contributors');
        osm.href = 'https://www.openstreetmap.org/copyright'; osm.target = '_blank'; osm.rel = 'noopener noreferrer';
        credit.append(osm); head.append(credit);
      } else if (overview.route.provider) head.append(el('small','muted',overview.route.provider));
    }
    const pins = overview.route.pins || [];
    if (pins.length) {
      const list = el('ol','ride-pins');
      for (const [index,p] of pins.entries()) list.append(el('li','',p.label || 'Checkpoint ' + (index+1)));
      head.append(list);
    }
    const fieldset = el('fieldset','ride-times-list'), legend = el('legend','','Available departures'); fieldset.append(legend);
    const options = overview.choices.filter(c => Number.isFinite(c.start) && Number.isFinite(c.end) && c.end > c.start);
    if (!options.length) { form(); feedback('There are no available departures for this route.'); return; }
    chosen = options.find(c => c.start === chosen?.start) || options.find(c => c.start === watch?.suggestion?.start) || options[0];
    const visible = [...new Set([options[0],chosen,options.find(c=>c.start===watch?.start),...options].filter(Boolean))].slice(0,3);
    for (const c of visible) {
      const row = el('label','ride-choice'), r = el('input'), desc = el('span');
      r.type = 'radio'; r.name = 'hive-ride-departure'; r.checked = c === chosen;
      r.addEventListener('change', () => { chosen = c; intent = null; });
      desc.append(el('strong','',span(c.start,c.end,overview.timezone)));
      if (c === options[0]) {
        desc.append(el('small','',c.warnings?.length || c.forecastPartial ? 'Best available calendar fit · check conditions' : 'Recommended · free in Calendar, ranked by route conditions'));
      } else if (c.start === watch?.start) desc.append(el('small','','Current departure'));
      const facts = [];
      if (Number.isFinite(c.rainChance)) facts.push(c.rainChance+'% rain');
      if (Number.isFinite(c.gust)) facts.push('Gusts '+Math.round(c.gust)+' km/h');
      if (c.daylight === false) facts.push('Partly after dark');
      if (c.forecastPartial) facts.push('Partial forecast');
      if (facts.length) desc.append(el('small','',facts.join(' · ')));
      for (const warn of c.warnings || []) desc.append(el('small','ride-warning',[warn.event,warn.issuer].filter(Boolean).join(' · ')));
      row.append(r,desc); fieldset.append(row);
    }
    if (options.length > visible.length) {
      const extras=el('label','ride-all-times','More departure times'), select=el('select');
      const placeholder=el('option','','Choose another departure'); placeholder.value=''; select.append(placeholder);
      for (const c of options.filter(c=>!visible.includes(c)).sort((a,b)=>a.start-b.start)) {
        const option=el('option','',span(c.start,c.end,overview.timezone));
        option.value=String(c.start); select.append(option);
      }
      select.addEventListener('change',()=>{
        const next=options.find(c=>String(c.start)===select.value);
        if (next) {
          chosen=next; times();
          head.querySelector('input:checked')?.focus({preventScroll:true});
        }
      });
      extras.append(select); fieldset.append(extras);
    }
    head.append(fieldset,el('p','muted','Times in '+overview.timezone+(overview.warningCoverage === 'partial'?' · Limited official warning coverage':'')),action('Review this departure',review,'primary-button'),action('Change date or duration',form));
  }
  function review() {
    section('review');
    const c = chosen;
    const details = [overview.minutes+' minutes',overview.timezone];
    if (overview.returnBy) details.push('Return by '+overview.returnBy);
    head.append(context(overview.route.name,false),el('h3','','Review departure'));
    const comparison = el('dl','ride-departure-preview');
    if (overview.calendarVersion && watch) {
      comparison.append(el('dt','','Current'),el('dd','',span(watch.start,watch.end,watch.timezone)));
    }
    comparison.append(el('dt','','Proposed'),el('dd','',span(c.start,c.end,overview.timezone)));
    head.append(comparison,el('p','muted',details.join(' · ')));
    if (overview.calendarVersion && watch) head.append(el('p','','Update the departure in Fitness and move the linked Calendar event to the same time.'));
    else head.append(el('p','', 'Save this departure in Fitness and reserve the same time in your personal Calendar.'));
    for (const warning of c.warnings || []) head.append(el('p','ride-warning',[warning.event,warning.issuer].filter(Boolean).join(' · ')));
    const rule = el('fieldset','ride-rule'), legend = el('legend','','If the forecast changes');
    const suggest = field('Suggest a change','radio'), auto = field('Allow an earlier departure','radio');
    for (const option of [suggest,auto]) { option.input.name = 'ride-watch-rule'; option.wrap.prepend(option.input); }
    suggest.input.checked = mode === 'suggest'; auto.input.checked = mode === 'auto';
    const allowance = field('Maximum minutes earlier','number',maxEarlier);
    allowance.input.min='1'; allowance.input.max='30'; allowance.input.required=true;
    const ruleNote = el('p','muted','Hive can move this solo ride and its Calendar event only within this limit, while your calendar is free. Watching ends at departure.');
    const autoDetails = el('div','ride-auto-details'); autoDetails.append(allowance.wrap, ruleNote);
    autoDetails.hidden = mode !== 'auto';
    const updateRule = () => { mode = auto.input.checked ? 'auto' : 'suggest'; autoDetails.hidden = mode !== 'auto'; intent = null; };
    suggest.input.addEventListener('change',updateRule); auto.input.addEventListener('change',updateRule);
    allowance.input.addEventListener('input',()=>{ intent = null; });
    rule.append(legend,suggest.wrap,auto.wrap,autoDetails);
    const back = action('Back to departures',times);
    const checkSaved = action('Check saved plan',()=>run(load,'Checking your saved plan…'),'text-button');
    let receiptOnly = false;
    const submit = action(overview.calendarVersion ? 'Update ride and Calendar' : 'Save ride and Calendar', () => {
      if (mode === 'auto') { if (!allowance.input.reportValidity()) return; maxEarlier = allowance.input.valueAsNumber; }
      intent ||= {operationId:crypto.randomUUID(), day:overview.day,minutes:overview.minutes,returnBy:overview.returnBy??null,
        routeVersion:overview.route.version, start:c.start, reviewKey:c.reviewKey, expectedRevision:overview.expectedRevision,calendarVersion:overview.calendarVersion,
        mode,maxEarlier:mode === 'auto' ? maxEarlier : 0};
      run(async()=>{
        if (conversationForReceipt && !intent.conversationId) intent.conversationId = await conversationForReceipt();
        const conversationId = intent.conversationId;
        let result;
        try {
          result = await api('ride-watch/confirm','POST',intent,{signal});
        } catch (error) {
          if (error.code === 'ride_receipt_unsaved' && current()) {
            receiptOnly = true;
            rule.disabled = true;
            back.hidden = checkSaved.hidden = true;
            submit.textContent = 'Save confirmation in conversation';
          }
          throw error;
        }
        if (!current()) return; watch=result.watch; intent=null; receipt();
        if (result.entry && conversationId) onReceipt?.(result.entry, conversationId);
        feedback('Saved in Fitness and Calendar.');
      },receiptOnly ? 'Saving the conversation confirmation…' : 'Saving the ride and Calendar event…');
    },'primary-button');
    head.append(rule,submit,back,checkSaved);
  }
  function receipt() {
    section('status');
    if (!watch) { form(); return; }
    head.append(el('h3','',watchLabels[watch.status] || 'Your saved ride'),context(watch.routeName,false),
      el('strong','',span(watch.start,watch.end,watch.timezone)),el('p','muted',watch.minutes+' minutes · '+watch.timezone));
    const active = ['watching','suggestion','changed'].includes(watch.status);
    if (watch.status === 'changed') head.append(el('p','','Your route or Calendar event changed. Review the current plan.'));
    if (active) {
      head.append(el('p','',watch.mode === 'auto' ? 'Hive may move this ride up to '+watch.maxEarlier+' minutes before its original departure if your calendar is free.' : 'Hive will ask before changing your departure.'));
      if (watch.expiresAt) head.append(el('small','muted','Watch ends '+when(watch.expiresAt,watch.timezone,true)));
    }
    if (watch.suggestion && watch.status === 'suggestion') {
      head.append(el('strong','', 'Suggested departure · '+when(watch.suggestion.start,watch.timezone,true)),el('p','',watch.suggestion.reason));
      head.append(action('Keep this time',()=>run(()=>mutate('keep'),'Keeping your departure…')));
    }
    if (watch.originalStart > watch.start) head.append(el('small','muted','Originally planned for '+when(watch.originalStart,watch.timezone,true)));
    head.append(action(active ? 'Review departures' : 'Plan another ride',()=>{
      alternateDay = null; weekendResults = [];
      input = active ? {day:watch.day,minutes:watch.minutes,returnBy:watch.returnBy} : {};
      mode = 'suggest'; maxEarlier = 30;
      if (active && watch.status === 'suggestion') run(preview,'Checking the suggested departure…'); else form();
    }, 'primary-button'));
    const links=el('div','button-row');
    links.append(navigate('/fitness/#routes','Open route in Fitness'));
    if (/^[a-f0-9]{32}$/.test(watch.calendarId || '')) links.append(navigate('/calendar/#item='+watch.calendarId,'Open Calendar event'));
    head.append(links);
    if (Date.now() >= watch.end) head.append(action('Compare with a recorded ride',()=>run(()=>rideReview(),'Loading recorded rides…')));
    if (active) head.append(action('Stop watching',()=>run(()=>mutate('stop'),'Stopping the watch…'),'text-button'));
    head.append(action('Refresh plan',()=>run(load,'Checking your saved plan…'),'text-button'));
  }
  async function mutate(operation) {
    const result = await api('ride-watch/'+operation,'POST',{expectedRevision:watch.revision},{signal});
    if (!current()) return;
    watch = result.watch; receipt();
    feedback(operation === 'keep' ? 'Your departure is unchanged.' : 'Your ride and Calendar event are still saved.');
  }
  async function rideReview(activityId) {
    const result = await api('ride-watch/review','POST',{expectedRevision:watch.revision,...(activityId ? {activityId} : {})},{signal});
    if (!current()) return;
    section('comparison');
    const resultRide = result.comparison;
    if (!resultRide) {
      head.append(el('h3','','Choose a recorded ride'),el('p','muted','Choose the activity you rode for this plan.'));
      const activities = result.activities || [];
      for (const a of activities) head.append(action(a.name+' · '+when(a.start,watch.timezone,true),()=>run(()=>rideReview(a.id),'Comparing the ride…')));
      if (!activities.length) head.append(el('p','','No matching recorded rides yet.'),navigate('/fitness/#activities','Open activities in Fitness'));
    } else {
      head.append(el('h3','',resultRide.name),el('p','muted',when(resultRide.start,watch.timezone,true)));
      const measures = el('dl','ride-measures');
      function measure(label, value) {
        const term=el('dt','',label), detail=el('dd','',value);
        measures.append(term,detail);
      }
      const minutes = seconds => Math.round(seconds / 60) + ' min';
      measure('Planned duration',watch.minutes+' min');
      if (Number.isFinite(resultRide.elapsedSeconds)) {
        const diff = Math.round(resultRide.elapsedSeconds/60 - watch.minutes);
        measure('Elapsed time',minutes(resultRide.elapsedSeconds)+' · '+(diff ? Math.abs(diff)+' min '+(diff > 0 ? 'longer' : 'shorter') : 'As planned'));
      }
      if (Number.isFinite(resultRide.end)) {
        const diff = Math.round((resultRide.end - watch.end)/60000);
        measure('Finish',when(resultRide.end,watch.timezone)+' · '+(diff ? Math.abs(diff)+' min '+(diff > 0 ? 'later' : 'earlier') : 'On time'));
      }
      if (Number.isFinite(resultRide.movingSeconds)) measure('Moving time',minutes(resultRide.movingSeconds));
      if (Number.isFinite(resultRide.stoppedSeconds)) measure('Stopped time',minutes(resultRide.stoppedSeconds));
      const km = m => (m/1000).toLocaleString(undefined,{maximumFractionDigits:1})+' km';
      if (Number.isFinite(watch.routeMetres)) measure('Planned distance',km(watch.routeMetres));
      if (Number.isFinite(resultRide.distanceMetres)) measure('Recorded distance',km(resultRide.distanceMetres));
      for (const [key,label,unit] of [['avgPower','Average power','W'],['avgHeartRate','Average heart rate','bpm'],['avgCadence','Average cadence','rpm']]) {
        if (Number.isFinite(resultRide[key])) measure(label,Math.round(resultRide[key])+' '+unit);
      }
      head.append(measures);
      if (/^[A-Za-z0-9_-]{1,40}$/.test(String(resultRide.id))) head.append(navigate('/fitness/#act='+encodeURIComponent(resultRide.id),'Open activity in Fitness'));
      head.append(action('Choose a different activity',()=>run(()=>rideReview(),'Loading recorded rides…')));
    }
    head.append(action('Back to ride plan',receipt,'text-button'));
  }
  head.append(action('Check saved plan',()=>run(load,'Checking your saved plan…')));
  void run(()=>load(true),'Loading your saved ride…');
  return () => { stopped = true; body.replaceChildren(); };
}
