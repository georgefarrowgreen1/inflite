// Loaded by an explicit review. Only the owning app can supply the source
// or insert a draft. Nothing from inference is treated as an app command.
import {clean,excerpt,extracts,candidates,highlights,mentionedDay,suggestedTime,applyLabels,classify,categories,rangeFor,rideDates,suggestedDay,recommendations} from './connected-model.js';
import {preferences,weatherUnits} from '../hive/roof/local-storage.js';
const idOK=id=>typeof id==='string' && /^[\w-]{1,64}$/.test(id);
const clock=t=>new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
const dayName=date=>new Date(date+'T12:00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short'});

export function review(F, host, app, spec) {
  const {el,btn}=F.ui, stop=new AbortController(), signal=AbortSignal.any([stop.signal,F.signal]);
  const prefs=()=>preferences().enabled && preferences().lookups;
  const current=()=>!signal.aborted && host.current() && prefs() && spec.current?.()!==false;
  if (!current()) return F.toast('Check Hive Local and app permissions in Settings.');
  const text=(value,cls='ci-muted')=>el('p',{class:cls,text:value});
  const heading=(label,app)=>el('h3',{},app && F.ui.icon(null,{app,size:20}),label);
  const block=(...children)=>el('section',{class:'ci-block'},...children);
  const body=el('div',{class:'ci-body'});
  const topics=['notes','files'].includes(app);
  let sheet,worker,off;
  const close=()=>{ stop.abort(); worker?.release(); off?.(); body.replaceChildren(); };
  const dismiss=()=>{if (!signal.aborted) {sheet.now();close();}};
  const button=(label,fn,primary=false)=>btn(label,{primary,small:true,run:async()=>{
    if(!current())return dismiss();
    try{await fn()}catch{if(current())F.toast('Couldn’t open that item. Review it in the original app.')}
  }});
  const status=text('Checking this device…');status.setAttribute('role','status');
  const content=el('div',{class:'ci-stack'});
  body.append(status,content);
  sheet=F.sheet.open({sheet:'local-review',title:topics?'Topics':spec.ride?'Plan a ride':'Hive Local',body,onClose:close});
  const check=()=>{if(!current())dismiss()};
  window.addEventListener('inflite:preference',event=>{
    if(['hive','links'].includes(event.detail?.app))dismiss();
  },{signal});
  for(const type of ['hive-local-settings','storage'])window.addEventListener(type,check,{signal});
  F.signal.addEventListener('abort',close,{once:true,signal:stop.signal});
  off=host.subscribe(check);
  async function infer(task,input) {
    const {createLocalChat,selectLocalLines}=await import('../hive/roof/local-tool.js');
    if (!current()) return;
    if (task!=='reply') return selectLocalLines(task,input,signal);
    worker ||= createLocalChat();
    const result=await worker.run({task,text:input},signal,message=>{
      if(current())status.textContent=message;
    });
    return current() && !result.partial ? result.text : '';
  }
  async function group() {
    const items=spec.items.slice(0,500).map(item=>({title:clean(item.title,140),open:item.open,category:classify(item.title)}));
    function draw(rows) {
      content.replaceChildren();
      for (const category of categories) {
        const matches=rows.filter(item=>item.category===category);
        if(!matches.length)continue;
        const section=el('details',{class:'ci-block'});
        section.append(el('summary',{text:category+' · '+matches.length}));
        for(const row of matches)section.append(button(row.title,()=>{dismiss();row.open()}));
        content.append(section);
      }
    }
    draw(items);
    const defined=(spec.items.length>500?'First 500 names':'Grouped by name')+' · Nothing was moved';
    status.textContent=defined;
    if (!items.length) {status.textContent='No names to group here.';return;}
    if(!preferences().automatic) return;
    // One small batch for ambiguous names. Never download a pack here.
    const pending=items.filter(row=>row.category==='Other').slice(0,12);
    if (!pending.length) return;
    try {
      const output=await infer('topics',pending.map(i=>i.title.slice(0,80)).join('\n'));
      if(!current())return;
      const labels=applyLabels(pending,output);
      if(labels && !content.querySelector('details[open]')) {
        labels.forEach((label,n)=>pending[n].category=label.category);
        draw(items);
      }
    } catch {}
    if(current())status.textContent=defined;
  }
  async function messages() {
    const rows=spec.rows.filter(v=>idOK(v.id) && clean(v.text)).slice(0,8).map(v=>({
      id:v.id,item:idOK(v.item)?v.item:null,title:clean(v.title,90),text:excerpt(v.text,spec.single?1040:185)
    }));
    if (!rows.length) {status.textContent='No readable previews here. Open a message to review it.';return;}
    const source=row=>({app,id:row.id,...(row.item?{item:row.item}:{})});
    const label=spec.single?'Selected message':'Unread previews · '+rows.length;
    const answer=el('div',{class:'ci-summary'});
    const preview=el('details',{class:'ci-block'},el('summary',{text:label}));
    preview.open=!!spec.single;
    for(const r of rows) {
      const item=el('div',{class:'ci-source'},el('strong',{text:r.title}),text(r.text,'ci-line'));
      if(!spec.single)item.append(button('Open conversation',()=>{dismiss();host.open(source(r));}));
      preview.append(item);
    }
    const choices=candidates(rows);
    const summarise=selection=>{
      const selected=highlights(choices,selection);
      answer.replaceChildren(heading('Key points'),...selected.map(v=>el('p',{},
        el('strong',{text:rows[v.index].title}),' · '+v.line)));
    };
    content.append(answer,preview);
    const digest=!spec.single || choices.length>3;
    if(digest){summarise();preview.open=false}
    status.textContent=digest?'Highlights from the original previews':'On this device · Check against the original';
    const actions=extracts(rows);
    if(actions.length) {
      if(spec.single && actions.length===1 && actions[0].line===rows[0].text)preview.remove();
      else content.append(heading('For review'));
      for(const action of actions) {
        const r=rows[action.index];
        const group=block(text([r.title,action.kind,action.when||'Date unclear'].filter(Boolean).join(' · ')),text(action.line,'ci-line'));
        const options=el('div',{class:'ci-buttons'});
        group.append(options);
        if(host.allowed('reminders') && host.allowed('drafts'))options.append(button('Review reminder',()=>{
          const ref=source(r); dismiss();host.remind(ref,action.line);
        }));
        if(action.when && host.allowed('calendar') && host.allowed('drafts')) {
          const panel=el('div',{class:'ci-stack',hidden:true});
          options.append(button('Plan an event',()=>{
            panel.hidden=!panel.hidden;
            if(!panel.hidden && !panel.childElementCount)eventForm(panel,action.line,source(r));
          }));
          group.append(panel);
        }
        content.append(group);
      }
    }
    const first=rows[0];
    if (spec.single) {
      const menu=el('div',{class:'ci-buttons'});
      if (host.allowed('rides') && host.allowed('fitness'))menu.append(button('Plan a ride',()=>{
        const state=text(''),page=el('div',{class:'ci-body'},state);
        state.setAttribute('role','status');
        const cancel=startRide(first.text,source(first),page,state);
        sheet.push({page:'ride',title:'Plan a ride',body:page,onLeave:cancel});
      },/\b(?:ride|cycling|cycle|bike)\b/i.test(first.text)));
      if (host.allowed('drafts') && spec.insert) menu.append(button('Draft reply',async()=>{
        try {
          const draft=await infer('reply',first.text);
          if (current() && draft) {
            status.textContent='Draft only · Check before sending';
            const box=block(heading('Reply'),replyBox(draft));
            menu.replaceChildren(box);
          }
        }catch{if(current())status.textContent='Couldn’t prepare a reliable reply. Try Writing in Hive Local.'}
      }));
      content.append(menu);
    }
    if(digest && choices.length>3) {
      try {
        const selected=await infer('digest',choices.map(v=>v.line).join('\n'));
        if(current() && selected && answer.isConnected) {
          summarise(selected);
          status.textContent='Hive Local · Highlights from the original previews';
        }
      } catch { /* Original, quoted highlights are still available offline. */ }
    }
  }

  function eventForm(panel,line,source) {
    const field=(label,type,value)=>{
      const input=el('input',{type,'aria-label':label,required:true});
      input.value=value;
      panel.append(el('label',{class:'ci-field'},label,input));
      return input;
    };
    const title=field('Event title','text',line.slice(0,160));
    title.maxLength=160;
    const day=field('Date','date',mentionedDay(line)||'');
    const time=field('Start time','time',suggestedTime(line));
    panel.append(text('30 min · Confirm the date and time in Calendar before saving.'));
    panel.append(button('Review calendar draft',()=>{
      if(!host.allowed('drafts')||!host.allowed('calendar'))return;
      const start=Date.parse(day.value+'T'+time.value);
      if(!title.value.trim() || !Number.isFinite(start) || start<=Date.now() || clock(start)!==time.value)
        return F.toast('Choose an event title and a future start time.');
      dismiss();
      host.plan({title:title.value.trim(),start,end:start+1800000,links:[{app:source.app,id:source.id}]});
    },true));
  }
  function replyBox(value) {
    const input=el('textarea',{'aria-label':'Proposed reply',rows:'3',maxlength:1200});
    input.value=value;
    const tools=el('div',{class:'ci-buttons'});
    if (spec.insert) tools.append(button('Use in reply',()=>{
      const value=input.value.trim();
      if (!value || !host.allowed('drafts'))return;
      if (spec.insert(value)) dismiss();
      else F.toast('Your existing draft was kept. Copy the text to use it.');
    },true));
    if (navigator.clipboard?.writeText) tools.append(button('Copy',async()=>{
      await navigator.clipboard.writeText(input.value); if(current())F.toast('Copied');
    }));
    return el('div',{class:'ci-reply'},input,tools);
  }
  function startRide(message,source,container=content,state=status) {
    const days=rideDates(),date=el('select',{'aria-label':'Ride date'},days.map(day=>el('option',{value:day,text:dayName(day)})));
    const suggested=suggestedDay(message);
    if(!suggested)date.prepend(el('option',{value:'',text:'Choose a day'}));
    date.value=suggested;
    const plan=el('div',{class:'ci-stack'});
    container.append(el('label',{class:'ci-day'},'Ride date',date),plan);
    let request;
    const refresh=async()=>{
      request?.abort();
      const cancel=request=new AbortController(),scope=AbortSignal.any([signal,cancel.signal]);
      const valid=()=>current() && !scope.aborted && host.allowed('rides');
      if (!valid())return;
      const day=date.value;
      plan.replaceChildren();
      if(!day){state.textContent='Choose a date in the next seven days to check your plan.';return}
      state.textContent='Checking your week…';
      try {
        const result=await ridePlan(F,host,day,scope);
        if (!valid()) return;
        state.textContent='Review before saving or sending';
        const {weather,route,fit,slots,warning}=result;
        const facts=block(heading('Training','fitness'),text(recommendations(fit,day),'ci-line'),
          heading('Weather','weather'),text(weather || 'Forecast unavailable for this day.','ci-line'));
        if (route) {
          const distance=Number.isFinite(route.metres)?' · '+(route.metres/1000).toFixed(1)+' km':'';
          facts.append(heading('Saved route'),text(clean(route.name,100)+distance,'ci-line'),
            text(route.schedule?.day===day?'Saved for this date':'Check the route suits this ride.'));
          facts.append(button('Review route',()=>{dismiss();host.viewRoute(route.id)}));
        } else facts.append(text('No saved route available to suggest.'));
        plan.append(facts,heading('Calendar','calendar'));
        if(warning)plan.append(text(warning));
        const choices=el('div',{class:'ci-buttons'}),draft=el('div',{class:'ci-stack'});
        plan.append(choices,draft);
        const chosen=slot=>{
          for (const b of choices.children)b.setAttribute('aria-pressed',String(b.dataset.start===String(slot?.start)));
          const when=dayName(day)+(slot?' at '+clock(slot.start):'');
          const proposed=slot?'Would '+when+' work for a ride?'+(route?' I have a route in mind.':'')
            :'Could we find another time for the ride?';
          draft.replaceChildren();
          if (!host.allowed('drafts'))return;
          if (slot) {
            const event=block(heading('Cycling'),text(when+' · '+Math.round((slot.end-slot.start)/60000)+' min','ci-line'));
            event.append(button('Review calendar draft',()=>{
              if(!valid() || !host.allowed('calendar') || !host.allowed('drafts') || slot.start<=Date.now())return refresh();
              dismiss();
              host.plan({title:'Cycling',description:route?'Suggested route · '+clean(route.name,100):'',start:slot.start,end:slot.end,
                links:source?[{app:source.app,id:source.id}]:[]});
            },true));
            draft.append(event);
          }
          draft.append(block(heading('Suggested reply'),replyBox(proposed)));
        };
        for(const slot of slots){
          const b=button(slot.title,()=>chosen(slot));
          b.dataset.start=slot.start;choices.append(b);
        }
        chosen(slots[0]);
      } catch { if(valid()){state.textContent='Couldn’t check your plan.';plan.append(button('Try again',refresh))} }
    };
    date.addEventListener('change',refresh,{signal});
    refresh();
    return ()=>request?.abort();
  }
  if (spec.ride)startRide('today',null);
  else (topics?group():messages()).catch(()=>{if(current())status.textContent='Open the source and try again.'});
  return sheet;
}

async function ridePlan(F,host,day,signal) {
  const [{verifiedReads},{trainingOptions,briefWeather,readApp},{timeOptions}]=await Promise.all([
    import('../hive/roof/day-insights.js'),import('../hive/roof/local-answers.js'),import('/organise/releases/4.38.2/model.js')
  ]);
  signal.throwIfAborted();
  const range=rangeFor(day),api=verifiedReads(F.session.view.user.id,signal);
  await api.verify();
  const allowed=host.allowed,units=weatherUnits();
  const get=async(app,fields={})=>{
    if (!allowed(app)) return null;
    try {
      const result=await readApp({app,period:day},{app,...fields},{...api,units,signal,allowed,weather:F.dayWeather},day);
      return result?.state==='ready'?result:null;
    } catch(error) {
      if(signal.aborted || error.accountChanged || [401,403,409].includes(error.status))throw error;
      return null;
    }
  };
  const [calendar,forecast,fit,route]=await Promise.all([
    get('calendar',range),get('weather'),get('fitness',{date:day,weather:allowed('weather')}),
    allowed('fitness')?host.route(signal).catch(()=>null):null,
  ]);
  signal.throwIfAborted();
  const weather=briefWeather(forecast,day,units);
  const info={fit,route,weather:weather && [...weather.lines,weather.meta].join(' · '),slots:[]};
  if(!calendar || calendar.partial || calendar.events.some(e=>e.allDay) || await host.pendingEvents(signal))
    return {...info,warning:'Check Calendar before suggesting a time. There may be missing or all-day events.'};
  if (fit && (['done','rest','event'].includes(fit.kind) || fit.trend?.high && fit.trend.rising || fit.kind==='session' && fit.sport!=='ride'))
    return {...info,warning:'Check your training plan or choose another day.'};
  signal.throwIfAborted();
  const training=fit?.sport==='ride' && trainingOptions(fit,calendar,range,Date.now(),units);
  if(training?.options.length) return {...info,slots:training.options,warning:['Free with suitable conditions',clean(fit.place,80)].filter(Boolean).join(' · ')};
  if (training?.conflict) return {...info,warning:'All suitable training times overlap Calendar.'};
  const minutes=fit?.sport==='ride' && fit.session?.secs ? Math.ceil(fit.session.secs/60) : 60;
  if (![30,60,90].includes(minutes))return {...info,warning:'No verified training window. Review the full session in Fitness.'};
  info.slots=timeOptions(calendar.events,day,minutes).slice(0,3).map(slot=>({...slot,title:clock(slot.start)+'–'+clock(slot.end)}));
  info.warning=info.slots.length ? 'Free for '+minutes+' min · Check conditions before riding.' : 'No suitable time between 08:00 and 18:00.';
  return info;
}
