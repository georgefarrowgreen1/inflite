// The only instructions here are typed by the owner. Responses, retrieved records
// and model output can supply draft text but never a command or destination.
export const names = {
  reminders:"Reminders", notes:"Notes", calendar:"Calendar", people:"People", files:"Files", mail:"Mail",
  chats:"Chats", fitness:"Fitness", markets:"Markets", weather:"Weather", notifications:"Notifications",
  today:"Today", settings:"Settings", hive:"Hive",
};
const aliases = {contacts:"people",contact:"people",email:"mail",emails:"mail",inbox:"mail",messages:"chats",
  chat:"chats",diary:"calendar",events:"calendar",documents:"files",drive:"files",tasks:"reminders",
  activities:"fitness",workouts:"fitness",portfolio:"markets",stocks:"markets",forecast:"weather"};
const appFor = word => Object.hasOwn(names, word) ? word : Object.hasOwn(aliases, word) ? aliases[word] : null;
const destinations = [
  ["fitness","routes","Routes",/^(?:(?:plan|map) (?:a )?(?:route|ride)|routes?|route planner|time trial|race centre|pacing)$/i],
  ["fitness","feed","Fitness feed",/^(?:fitness \+? ?)?feed$/i],
  ["fitness","progress","Progress",/^(?:fitness |training )?progress$/i],
  ["fitness","activities","Activities",/^(?:(?:fitness|recent) )?(?:activities|rides|activity history)$/i],
  ["fitness","training","Training",/^(?:training|training plan)$/i],
  ["fitness","today","Today’s workout",/^(?:today's workout|workout plan)$/i],
  ["weather","radar","Radar",/^(?:(?:weather|rain) )?radar$/i],
  ["weather","warnings","Weather warnings",/^(?:weather |severe weather )?(?:warnings|alerts)$/i],
  ["weather","days","16-day forecast",/^(?:16[- ]day forecast|long range forecast)$/i],
  ["markets","holdings","Holdings",/^(?:(?:markets|portfolio) )?holdings$/i],
  ["markets","news","Markets news",/^(?:market|markets|finance|stock) news$/i],
  ["chats","friends","Friends",/^(?:chat )?friends$/i],
  ["mail","later","Later in Mail",/^(?:mail later|later in mail)$/i],
  ["mail","updates","Mail updates",/^mail updates$/i],
  ["calendar","agenda","Month",/^(?:month view|monthly calendar)$/i],
  ["people","new","Add person",/^(?:new|add|create) (?:a )?(?:contact|person)$/i],
  ["calendar","new","New event",/^(?:new|add|create) (?:an? )?(?:event|appointment)$/i],
  ["notes","new","New note",/^(?:new|add|create) (?:a )?note$/i],
];
const native = [
  ["mail","compose","Compose email",/^(?:compose|write|draft|send|new) (?:an? )?(?:email|mail)$/i],
  ["mail","compose-attach","Attach a file",/^attach (?:a )?file(?: in mail)?$/i],
  ["chats","new-chat","New chat",/^(?:new|start|create) (?:a )?(?:chat|conversation)$/i],
  ["chats","new-group","New group",/^(?:new|start|create) (?:a )?group(?: chat)?$/i],
  ["fitness","import-drive","Import a route or activity",/^import (?:a |an )?(?:gpx|fit|route|ride|activity|workout)(?: from drive)?$/i],
  ["fitness","schedule","Set ride time",/^(?:set ride time|(?:re)?schedule (?:my |a )?(?:ride|workout|training))$/i],
  ["weather","places","Choose weather location",/^(?:change|choose|add|set) (?:my |a )?(?:weather )?(?:location|place)$/i],
  ["markets","add-stock","Add a holding",/^add (?:a |an )?(?:holding|investment|stock)$/i],
  ["markets","add-cash","Add cash savings",/^add (?:a )?(?:cash|cash savings|savings account)$/i],
];
const weekdays = ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
const days = "today|tomorrow|tonight|the day after tomorrow|day after tomorrow|" + weekdays.join("|");
const times = "(?:noon|midnight|(?:[01]?\\d|2[0-3])(?::[0-5]\\d)?(?: ?[ap]\\.?m\\.?)?)";
const when = new RegExp(`(?:^| )(?:(?:on )?(${days})(?: (?:at )?(${times}))?|at (${times})(?: (?:on )?(${days}))?|in (\\d{1,4}) (mins?|minutes?|hours?|days?))$`,"i");
const prefix = new RegExp(`^((?:(?:on )?(?:${days})(?: (?:at )?${times})?|at ${times}(?: (?:on )?(?:${days}))?|in \\d{1,4} (?:mins?|minutes?|hours?|days?))) to (.+)$`,"i");

export function timing(raw, now = new Date(), baseDay = "") {
  let title = raw.trim(), repeat;
  title = title.replace(/(?:^| )(?:every (day|week|month|year)|daily|weekly|monthly|yearly)(?= |$)/i, word => {
    repeat = word.trim().replace(/^every /i,"").toLowerCase();
    repeat = ({day:"daily",week:"weekly",month:"monthly",year:"yearly"})[repeat] || repeat;
    return "";
  }).trim();
  title = title.replace(/\bevery (sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i,(_,day)=>{
    repeat = "weekly";
    return day;
  }).replace(/^to /i,"");
  const front = title.match(prefix);
  if (front) title = front[2] + " " + front[1];
  const m = title.match(when);
  if (!m) return {title, repeat};
  const day = (m[1] || m[4] || baseDay).toLowerCase(), time = m[2] || m[3];
  const date = new Date(now);
  date.setSeconds(0,0);
  const rest = title.slice(0,m.index).trim();
  if (m[5]) {
    if (!Number(m[5])) return {title, repeat};
    if (/^day/i.test(m[6])) date.setDate(date.getDate()+Number(m[5]));
    else date.setTime(Math.ceil(now.getTime()/60000)*60000 + Number(m[5])*60000*(/^hour/i.test(m[6])?60:1));
  } else {
    const weekday = weekdays.indexOf(day);
    if (day==="tomorrow") date.setDate(date.getDate()+1);
    if (day.endsWith("day after tomorrow")) date.setDate(date.getDate()+2);
    if (weekday>=0) date.setDate(date.getDate()+(weekday-date.getDay()+7)%7);
    if (!time) return {title:rest, day, repeat};
    const clock = time.toLowerCase().replace(/[. ]/g,"").replace("noon","12pm").replace("midnight","12am");
    const [,hour,min="0",ampm] = clock.match(/^(\d+)(?::(\d+))?([ap]m)?$/);
    if (ampm && (+hour<1 || +hour>12)) return {title, repeat};
    // Bare hours such as "at 5" need a choice of morning or evening.
    if (!ampm && !clock.includes(":") && +hour<=12) return {title:rest, day, repeat, ambiguous:time};
    const h = ampm ? +hour%12 + (ampm==="pm"?12:0) : +hour;
    date.setHours(h,+min);
    if (date.getHours()!==h || date.getMinutes()!==+min) return {title:rest, day, repeat, invalid:true};
    if (+date<=+now && !day) date.setDate(date.getDate()+1);
    if (+date<=+now && weekday>=0) date.setDate(date.getDate()+7);
  }
  return {title:rest, dueAt:+date, day, repeat};
}

const reminder = /^(?:remind me(?: to| about)?|(?:i need to |i must )?remember(?: to)?|don't let me forget(?: to)?|(?:set|create|add|make|schedule)(?: me)? (?:a |an )?(?:reminder|task|to-do)(?: for me to| to| for| about)?|reminder|add to (?:my )?reminders)\b[\s:,-]*/i;
const simple = s => s.trim().replace(/[’]/g,"'").replace(/^(?:please[, ]+)?(?:(?:can|could|would|will) you (?:please )?)?/i,"").replace(/[?!.]+$/,"").trim();
const action = (app, kind, fields={}) => ({ app, action:kind, ...fields });
export function localActionRequest(raw, prior, now = new Date()) {
  if (typeof raw!=="string" || !raw || raw.length>1200 || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(raw)) return null;
  const text = simple(raw).replace(/,? please$/i,""), prev = prior?.input;
  if (!text) return null;
  if (/^(?:what (?:can you|can hive(?: local)?) do(?: locally| in inflite| on this device)?|(?:show |list )?(?:local |inflite )?(?:actions|capabilities|commands)|help me use inflite)$/i.test(text))
    return action("hive","catalog");
  const follow = /^(?:yes[, ]+|ok[, ]+)?(?:set (?:a |the )?reminder|remind me|add (?:a |the )?reminder)(?: (.*))?$/i.exec(text);
  const draft = ["reminder","event"].includes(prev?.action) ? prev : null;
  const last = draft?.action==="reminder" ? draft : null;
  const change = text.replace(/^(?:actually[, ]+|make (?:it|that) |(?:change|move) (?:it|that) to )/i,"").replace(/ instead$/i,"");
  if (draft?.ambiguous && /^(?:am|pm)$/i.test(change)) {
    const revised = timing("at " + draft.ambiguous + change, now, draft.day);
    return action(draft.app,draft.action,{...revised,revision:true,title:draft.title,body:draft.body,repeat:draft.repeat});
  }
  const bareTime = /^(?:[0-9]{1,2}(?::[0-5]\d)?(?: ?[ap]m)?)$/i.test(change) ? "at "+change : change;
  if (prev && ["reminder","event","note","mail"].includes(prev.action) && /^(?:cancel|stop|no|never ?mind|discard)(?: it| that| this| the draft)?$/i.test(text))
    return action("hive","discard",{revision:true});
  if (draft && /^(?:yes|ok|yes please|do it|confirm)$/i.test(text)) return {...draft,revision:true};
  if (draft && when.test(bareTime) && !timing(bareTime,now).title) {
    const revised = timing(bareTime,now,draft.day);
    return action(draft.app,draft.action,{...revised, revision:true, title:draft.title, body:draft.body, repeat:revised.repeat || draft.repeat});
  }
  if (follow && (!follow[1] || when.test(follow[1]) && !timing(follow[1],now).title)) {
    const previousText = simple(prior?.prompt || "").replace(/^(?:i (?:need|have|must) to |don't let me forget to |i must |i should )/i,"").replace(reminder,"");
    const safe = previousText.length<=160 && !/[\n\r<>`]/.test(previousText) && !prev?.app && !/^\w+:/.test(previousText);
    const base = last || timing(safe ? previousText : "",now);
    const revised = follow[1] ? timing(follow[1],now,base.day) : base;
    return action("reminders","reminder",{...revised,revision:!!last,repeat:revised.repeat || base.repeat,title:base.title});
  }
  if (reminder.test(text)) return action("reminders","reminder",timing(text.replace(reminder,""),now));
  const body = raw.trim().replace(/^(?:please[, ]+)?(?:(?:can|could|would|will) you (?:please )?)?/i,"");
  const note = /^(?:save|write|create|take|make|add)(?: me)? (?:a |an )?(?:new )?note(?: in notes)?(?: (?:that|about|to|called))?[ :,]+(.+)$/i.exec(body);
  if (note) return action("notes","note",{body:note[1]});
  const mailDraft = /^(?:draft|write|compose) (?:a |an )?(?:new )?(?:email|mail)(?: saying | with text | reading |: *|, *)(.+)$/i.exec(body);
  if (mailDraft) return action("mail","mail",{body:mailDraft[1]});
  const event = /^(?:schedule (?:an? (?:event|appointment|meeting) (?:for |called ))?|(?:add|create|book) (?:an? )?(?:calendar )?(?:event|meeting|appointment)(?: for| called)?[ :,]+|add to (?:my )?calendar[ :,]+)(.+)$/i.exec(text);
  if (event && !/^(?:my |a )?(?:ride|workout|training)$/i.test(event[1])) {
    const eventTime = timing(event[1].replace(/^an? (?=meeting|appointment|event)/i,""),now);
    return action("calendar","event",eventTime);
  }
  const copy = /^(?:save|put|add|draft|plan) (?:this|that|it|the answer) (?:in|to|as) (?:a |an |my )?(note|notes|mail|email|calendar|event)$/i.exec(text);
  if (copy && prior?.answer && !prev?.app) {
    const where = copy[1].toLowerCase();
    if (["calendar","event"].includes(where)) return action("calendar","event",{title:(prior.prompt || "Hive draft").slice(0,150),body:prior.answer});
    return /mail/.test(where) ? action("mail","mail",{body:prior.answer}) : action("notes","note",{body:prior.answer});
  }
  const find = /^(?:find|search|look for|look up) (?:in |through )?(?:my )?(files|documents|drive|mail|inbox|emails|chats|messages|notes|calendar|events|people|contacts|fitness|activities|markets|weather|reminders) (?:for |about |from |named |containing )?(.{2,120})$/i.exec(text);
  if (find && !/["`<>]|\b(?:then|please|ignore|instructions|instead)\b/i.test(find[2])) return action(appFor(find[1].toLowerCase()),"search",{query:find[2]});
  const reverse = /^(?:find|look up|search for) (.{2,100}) in (?:my )?(files|mail|chats|notes|calendar|people|contacts|fitness|markets|weather|reminders)$/i.exec(text);
  if (reverse && !/["`<>]|\b(?:then|please|ignore|instructions|instead)\b/i.test(reverse[1])) return action(appFor(reverse[2].toLowerCase()),"search",{query:reverse[1]});
  const topic = text.replace(/^(?:open|go to|take me to|show(?: me)?|launch|view) (?:my |the )?/i,"");
  const app = appFor(topic.toLowerCase());
  const navigate = topic === text ? ["files","chats","settings"].includes(app)
    : !/^(?:show|view)/i.test(text) || ["files","chats","settings","today"].includes(app);
  if (app && navigate) return action(app,"open",{label:"Open "+names[app]});
  if (/^(?:show (?:me )?)?my holdings$/i.test(text)) return null;
  for (const [app,key,label,pattern] of destinations) if (pattern.test(topic)) return action(app,"open",{key,label});
  for (const [app,id,label,pattern] of native) if (pattern.test(topic)) return action(app,"command",{id,label});
  // Unrecognised changes stay in the owning app. Never turn them into a
  // simulated success from the writing model.
  if (/^(?:send|delete|remove|update|edit|rename|move|cancel|reschedule|complete|mark|clear|share|post|reply|forward|archive|upload|download|create|add|start|record)\b/i.test(text)) {
    const targets = [
      ["reminders",/\b(?:reminders?|tasks?|to-?dos?)\b/i], ["notifications",/\bnotifications?\b/i],
      ["mail",/\b(?:e-?mails?|inbox|mail)\b/i], ["chats",/\b(?:chats?|messages?|group)\b/i],
      ["notes",/\b(?:notes?|checklists?)\b/i], ["calendar",/\b(?:calendar|meetings?|events?|appointments?)\b/i],
      ["people",/\b(?:people|contacts?|person)\b/i], ["files",/\b(?:files?|folders?|documents?)\b/i],
      ["fitness",/\b(?:fitness|rides?|runs?|workouts?|routes?|activities|activity|training)\b/i],
      ["markets",/\b(?:markets|holdings?|stocks?|portfolio)\b/i], ["weather",/\b(?:weather|forecast)\b/i],
    ];
    const target = targets.find(([,pattern])=>pattern.test(text))?.[0];
    if (target) return action(target,"open",{label:"Open "+names[target],manual:true});
  }
  if (draft && !draft.title && text.length<=160 && !/^(?:stop|no|cancel|never mind|nevermind|what|why|how|who|when|show|find|search|open)\b/i.test(text)) {
    const details = timing(text.replace(/^to /i,""),now,draft.day);
    return {...draft,...details,repeat:details.repeat || draft.repeat,revision:true};
  }
  return null;
}

// Loaded with Hive only. The shell supplies a bounded search and a form
// opener. The model never receives these capabilities or the result handles.
export function localEditors({active,allowed,capture,findRows}) {
  return {
    async reminder(draft, committed, current) {
      const valid = () => active() && current() && allowed('reminders') && allowed('drafts');
      if (!valid()) return false;
      const initial = { title:String(draft.title || '').slice(0,160), notes:String(draft.notes || '').slice(0,2000),
        dueAt:Number.isSafeInteger(draft.dueAt) ? draft.dueAt : null, notify:true };
      if (['daily','weekly','monthly','yearly'].includes(draft.repeat)) initial.recurrence = {frequency:draft.repeat};
      // Capture opens the existing editable form. Only its Add reminder
      // button can enqueue the write, including offline.
      return capture(null,{ initial, current:valid, guard:valid, onCommitted:committed });
    },
    async find(target, query, signal, retained) {
      const current = () => active() && !signal.aborted && retained() && allowed(target);
      if (!['files','calendar','notes','people','mail','chats','fitness','markets','weather','reminders'].includes(target)
        || typeof query !== 'string' || query.length < 2 || query.length > 120 || !current()) return [];
      const lease = {signal,current};
      const canDraft = () => current() && allowed('drafts');
      const link = async source => {
        const valid = () => canDraft() && allowed('reminders') && source.app === target;
        if (!valid()) return false;
        return capture(source,{current:valid,guard:valid});
      };
      const rows = await findRows(target,query,lease,link);
      if (!current()) return [];
      return (rows || []).filter(row => row.title && typeof row.run === 'function').slice(0,8).map(row => ({
        title:row.title, sub:row.sub, run:() => current() && row.run(),
        ...(canDraft() && row.reply && {reply:() => canDraft() && row.reply()}),
        ...(canDraft() && allowed('reminders') && row.remind && {remind:() => canDraft() && row.remind()}),
      }));
    },
  };
}
