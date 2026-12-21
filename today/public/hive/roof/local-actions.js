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
  ["markets","income","Review income",/^(?:review |check )?(?:dividends|income|market income|dividend income)$/i],
  ["markets","isa","Review ISA",/^(?:review |check )?isa(?: allowance)?$/i],
  ["markets","compare","Compare with the market",/^compare (?:my |the )?(?:portfolio |investments )?(?:with|against) (?:the )?market$/i],
  ["markets","refresh","Refresh Markets",/^refresh (?:markets|prices|portfolio)$/i],
  ["chats","requests","Friend requests",/^(?:check |review )?friend requests$/i],
  ["fitness","save-route-drive","Save route to Files",/^(?:save|export) (?:my |the )?route to (?:inflite )?(?:files|drive)$/i],
  ["fitness","save-workout-drive","Save workout to Files",/^(?:save|export) (?:my |the )?workout to (?:inflite )?(?:files|drive)$/i],
  ["fitness","check-ride-weather","Check saved route weather",/^(?:check )?(?:the |my )?(?:(?:saved )?route weather|weather (?:along|on|for) (?:my |the )?(?:saved )?route)$/i],
  ["fitness","export-route","Download GPX",/^(?:export|download) (?:my |the )?(?:saved )?(?:route as )?gpx$/i],
  ["weather","refresh","Refresh Weather",/^refresh (?:the )?(?:weather|forecast)$/i],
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
// Hive 9.3: a date written out ("9 January", "January 9th", "Fri 9 Jan 2027", "2027-01-09", "on 9/1", day first) is
// rewritten as one day token, "9 january 2027", that the rules below read like "friday". Without a year it's the
// next such date. A weekday written with the date is dropped: the date decides.
const months = ["january","february","march","april","may","june","july","august","september","october","november","december"];
const monthWord = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const dayToken = "\\d{1,2} (?:" + months.join("|") + ") \\d{4}";
const weekdayWord = "(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(?:day|nesday|rsday|urday|sday)?\\.?,? ";
const written = new RegExp(`(^| )(?:on )?(?:${weekdayWord})?(?:(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${monthWord})\\.?|(${monthWord})\\.? (\\d{1,2})(?:st|nd|rd|th)?)(?:,? (\\d{4}))?(?= |$)|(^| )(?:on )?(\\d{4})-(\\d{2})-(\\d{2})(?= |$)|(^| )on (?:${weekdayWord})?(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?(?= |$)`, "gi");
export function writtenDates(text, now = new Date()) {
  return text.replace(written, (all, lead1, d1, m1, m2, d2, y1, lead2, y2, mo2, d3, lead3, d4, mo4, y4) => {
    const lead = lead1 ?? lead2 ?? lead3 ?? "";
    const month = mo2 ? +mo2 - 1 : mo4 ? +mo4 - 1 : months.findIndex(m => m.startsWith((m1 || m2).toLowerCase().slice(0, 3)));
    const day = +(d1 || d2 || d3 || d4);
    let year = +(y1 || y2 || (y4 && (y4.length === 2 ? "20" + y4 : y4)) || 0);
    if (month < 0 || month > 11 || day < 1 || day > 31) return all;
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (!year) { year = now.getFullYear(); if (new Date(year, month, day) < today) year++; }
    const date = new Date(year, month, day);
    if (date.getMonth() !== month || date.getDate() !== day || year < 2000 || year > 2100) return all;
    return lead + "on " + day + " " + months[month] + " " + year;
  });
}
const days = "today|tomorrow|tonight|the day after tomorrow|day after tomorrow|" + weekdays.join("|") + "|" + dayToken;
const times = "(?:noon|midnight|(?:[01]?\\d|2[0-3])(?::[0-5]\\d)?(?: ?[ap]\\.?m\\.?)?)";
const when = new RegExp(`(?:^| )(?:(?:on )?(${days})(?: (?:at )?(${times}))?|at (${times})(?: (?:on )?(${days}))?|in (\\d{1,4}) (mins?|minutes?|hours?|days?))$`,"i");
const prefix = new RegExp(`^((?:(?:on )?(?:${days})(?: (?:at )?${times})?|at ${times}(?: (?:on )?(?:${days}))?|in \\d{1,4} (?:mins?|minutes?|hours?|days?))) to (.+)$`,"i");

export function timing(raw, now = new Date(), baseDay = "") {
  let title = writtenDates(naturalTime(raw.trim()), now), repeat;
  title = title.replace(/(?:^| )(?:every (day|week|month|year)|daily|weekly|monthly|yearly)(?= |$)/i, word => {
    repeat = word.trim().replace(/^every /i,"").toLowerCase();
    repeat = ({day:"daily",week:"weekly",month:"monthly",year:"yearly"})[repeat] || repeat;
    return "";
  }).trim();
  title = title.replace(/\bevery (sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i,(_,day)=>{
    repeat = "weekly";
    return day;
  }).replace(/^to /i,"");
  // Preserve part-of-day hints for a follow-up without inventing a clock time.
  title = title.replace(/\bthis (?:morning|afternoon|evening)\b/i,"today")
    .replace(/\b(tomorrow|today) (?:morning|afternoon|evening)\b/i,"$1")
    .replace(/^(.*\S) (\d{1,2}(?::\d\d)? ?[ap]m|\d\d:\d\d)$/i,
      (_,before,clock)=>/\b(?:at|today|tomorrow|tonight|\w+day)$/i.test(before) ? _ : before+" at "+clock);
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
    const weekday = weekdays.indexOf(day), dated = /^(\d{1,2}) ([a-z]+) (\d{4})$/.exec(day);
    if (dated) date.setFullYear(+dated[3], months.indexOf(dated[2]), +dated[1]);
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

const naturalTime = text => text.replace(/\bin (?:half an hour|half hour)\b/i,"in 30 minutes")
  .replace(/\bin (?:an?|one) (hour|minute|day)\b/i,"in 1 $1")
  .replace(/\bin (\d{1,4})\s*(m|h|hrs?)\b/i,(_,amount,unit)=>"in "+amount+(/^m/i.test(unit)?" minutes":" hours"));
const reminder = /^(?:remind me(?: to| about)?|(?:i need to |i must )?remember(?: to)?|don't let me forget(?: to)?|(?:set|create|add|make|schedule)(?: me)? (?:a |an )?(?:reminder|task|to-do)(?: for me to| to| for| about)?|reminder|add to (?:my )?reminders)\b[\s:,-]*/i;
const simple = s => s.trim().replace(/[’]/g,"'").replace(/^(?:please[, ]+)?(?:(?:can|could|would|will) you (?:please )?)?/i,"").replace(/[?!.]+$/,"").trim();
const action = (app, kind, fields={}) => ({ app, action:kind, ...fields });
export function localActionRequest(raw, prior, now = new Date()) {
  if (typeof raw!=="string" || !raw || raw.length>1200 || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(raw)) return null;
  const text = simple(raw).replace(/,? please$/i,""), prev = prior?.input;
  if (!text) return null;
  if (/^(?:what (?:can you|can hive(?: local)?) do(?: locally| in inflite| on this device)?|(?:show |list )?(?:local |inflite )?(?:actions|capabilities|commands)|help me use inflite)$/i.test(text))
    return action("hive","catalog");
  if (/^(?:can you |do you )?(?:set|manage|create|schedule|support|handle) (?:my )?(reminders|tasks|checklists|notes|events|contacts|meetings|appointments)$/i.test(text)) {
    const key = text.split(" ").at(-1).toLowerCase();
    return action("hive","catalog",{scope:appFor(key) || (key==="checklists" ? "notes":"calendar")});
  }
  const combined = /^(?:show|check|summari[sz]e|review|list)(?: me)? (?:my |the )?([a-z]+(?:, ?[a-z]+)* (?:and|&) (?:my |the )?[a-z]+)(?: (?:for )?(today|tomorrow))?$/i.exec(text);
  if (combined) {
    const apps = [...new Set(combined[1].toLowerCase().split(/, ?| (?:and|&) (?:my |the )?/).map(appFor))];
    if (apps.length>=2 && apps.length<=5 && apps.every(key=>["notes","calendar","people","mail","weather","markets","fitness","reminders","notifications","chats","files"].includes(key)))
      return action("hive","overview",{apps,period:combined[2]?.toLowerCase() || "today"});
  }
  if (prev?.action==="overview" && /^(?:(?:and|what about) )?(today|tomorrow)$/i.test(text))
    return {...prev,period:text.split(" ").at(-1).toLowerCase()};
  const specific = /^(?:what can (?:you|hive(?: local)?) do (?:in|with)|(?:list|show)(?: me)? actions (?:for|in)) (?:my )?([a-z]+)$/i.exec(text);
  const scope = specific && appFor(specific[1].toLowerCase());
  if (scope) return action("hive","catalog",{scope});
  const settings = /^(?:open|change|show|manage|edit) (?:my )?(\w+) (?:settings|preferences)$/i.exec(text);
  const section = settings && appFor(settings[1].toLowerCase());
  if (["calendar","weather","markets","fitness","hive","mail","chats","people","notes","files","notifications"].includes(section))
    return action(section,"settings",{label:names[section]+" settings"});
  const entry = additionalRequest(text,prev,now);
  if (entry) return entry;
  const reminderText = naturalTime(text);
  const follow = /^(?:(?:yes|yeah|ok|okay|sure)[, ]+(?:please )?)?(?:set (?:a |the |that )?reminder|remind me|add (?:a |the )?reminder)(?: (?:about |for |to do )?(?:it|this|that))?(?: (.*))?$/i.exec(reminderText);
  const draft = ["reminder","event","reschedule"].includes(prev?.action) ? prev : null;
  const last = draft?.action==="reminder" ? draft : null;
  const change = reminderText.replace(/^(?:actually[, ]+|make (?:it|that) |(?:change|move) (?:it|that) to )/i,"").replace(/ instead$/i,"");
  if (draft?.title && /^(?:call it|rename (?:it|that) to|change (?:the |its )?title to) .+/i.test(text) && draft.action!=="reschedule")
    return {...draft,title:text.replace(/^(?:call it|rename (?:it|that) to|change (?:the |its )?title to) /i,""),revision:true};
  if (draft?.ambiguous && /^(?:am|pm)$/i.test(change)) {
    const revised = timing("at " + draft.ambiguous + change, now, draft.day);
    return action(draft.app,draft.action,{...revised,apps:draft.apps,revision:true,title:draft.title,body:draft.body,repeat:draft.repeat,query:draft.query,minutes:draft.minutes});
  }
  const bareTime = /^\d{1,2}(?::[0-5]\d)?(?: ?[ap]m)?(?:$| (?:today|tomorrow|tonight|on |\w+day))/i.test(change) ? "at "+change : change;
  if (prev && ["reminder","event","note","mail","person","checklist","complete","reschedule"].includes(prev.action) && /^(?:cancel|stop|no|never ?mind|discard)(?: it| that| this| the draft)?$/i.test(text))
    return action("hive","discard",{revision:true});
  if (draft && /^(?:yes|ok|yes please|do it|confirm)$/i.test(text)) return {...draft,revision:true};
  if (draft && when.test(bareTime) && !timing(bareTime,now).title) {
    if(draft.rideCheck || draft.checkDate) return {...draft,revision:true,lockedTime:true};
    const revised = timing(bareTime,now,draft.day);
    return action(draft.app,draft.action,{...revised,apps:draft.apps, revision:true, title:draft.title, body:draft.body, repeat:revised.repeat || draft.repeat,query:draft.query,minutes:draft.minutes});
  }
  if (follow && (!follow[1] || when.test(follow[1]) && !timing(follow[1],now).title)) {
    const previousText = simple(prior?.prompt || "").replace(/^(?:i (?:need|have|must) to |don't let me forget to |i must |i should )/i,"").replace(reminder,"");
    const safe = previousText.length<=160 && !/[\n\r<>`]/.test(previousText) && !prev?.app && !/^\w+:/.test(previousText);
    const base = last || timing(safe ? previousText : "",now);
    const revised = follow[1] ? timing(follow[1],now,base.day) : base;
    return action("reminders","reminder",{...revised,revision:!!last,repeat:revised.repeat || base.repeat,title:base.title});
  }
  if (/^(?:i (?:need|have) to|i must) (?:buy|get|pick up|call|collect|pay|book|send|return|take|post)\b/i.test(text))
    return action("reminders","reminder",timing(text.replace(/^i (?:(?:need|have) to|must) /i,""),now));
  const add = /^add (.+?) to (?:my )?(?:reminders|to-do list)(?: (.+))?$/i.exec(text);
  if (add) return action("reminders","reminder",timing([add[1],add[2]].filter(Boolean).join(" "),now));
  if (reminder.test(text)) return action("reminders","reminder",timing(text.replace(reminder,""),now));
  const body = raw.trim().replace(/^(?:please[, ]+)?(?:(?:can|could|would|will) you (?:please )?)?/i,"");
  const note = /^(?:save|write|create|take|make|add)(?: me)? (?:a |an )?(?:new )?note(?: in notes)?(?: (?:that|about|to|called))?[ :,]+(.+)$/i.exec(body);
  if (note) return action("notes","note",{body:note[1]});
  const mailDraft = /^(?:draft|write|compose) (?:a |an )?(?:new )?(?:email|mail)(?: saying | with text | reading |: *|, *)(.+)$/i.exec(body);
  if (mailDraft) return action("mail","mail",{body:mailDraft[1]});
  const event = /^(?:schedule (?:an? (?:event|appointment|meeting) (?:for |called ))?|(?:add|create|book) (?:an? )?(?:calendar )?(?:event|meeting|appointment)(?: for| called)?[ :,]+|add to (?:my )?calendar[ :,]+)(.+)$/i.exec(text);
  if (event && !/^(?:my |a )?(?:ride|workout|training)$/i.test(event[1])) {
    const eventTime = eventDetails(event[1].replace(/^an? (?=meeting|appointment|event)/i,""),now);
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
  if (text.length<=320 && /^(?:how (?:can|do|would) i|help me|i(?:'d like| want) to|where (?:can|do) i)\b/i.test(text) &&
      /\b(?:inflite|reminders?|calendar|contacts?|people|files?|notes?|chats?|notifications?|markets|fitness|weather|portfolio|settings|inbox|mail|emails?|checklists?|workouts?|rides?)\b/i.test(text))
    return action("hive","catalog",{guide:text});
  if (draft && !draft.title && text.length<=160 && !/^(?:stop|no|cancel|never mind|nevermind|what|why|how|who|when|show|find|search|open)\b/i.test(text)) {
    const details = timing(text.replace(/^to /i,""),now,draft.day);
    return {...draft,...details,repeat:details.repeat || draft.repeat,revision:true};
  }
  return null;
}

// Only the bounded methods below are exposed to Hive. Keep the account
// stores and native references inside the shell's scoped capability.
export function localEditors({files={},active,allowed,system,organiseStore,findRows,runIntent,
  capture=async (source,options) => (await system())?.capture(source,options) ?? false}) {
  const {browse}=files;
  const canWrite = (app,current) => active() && current() && allowed(app) && allowed("drafts");
  return {
    async recentFiles(signal,detail=false) {
      const current=()=>active() && allowed("files") && !signal.aborted;
      if(!current() || !browse)throw Error("permission");
      const page=await browse({kind:"drive",view:"recent"},{sort:"modified",signal,current});
      if(!current())throw Error("permission");
      if(page.status!=="ready")throw Error("unavailable");
      return page.items.filter(f=>!f.trashedAt && f.status==="ready").slice(0,8)
        .map(f=>({title:f.name,at:f.modifiedAt,...(detail && {key:f.key,kind:f.kind,size:f.size,version:f.version})}));
    },
    async readFile(item,signal,current) {
      const valid=()=>active() && allowed("files") && !signal.aborted && current();
      if(!valid() || !files.read)throw Error("unavailable");
      const {file}=await files.read(item.key,{version:item.version,signal,current:valid});
      if(!valid() || file.size!==item.size)throw Error("changed");
      return file;
    },
    async createFile(name,body,current) {
      const valid=()=>canWrite("files",current);
      if(!valid() || !files.upload || typeof body!=="string" || !body.trim() || body.length>30000 ||
        typeof name!=="string" || name.length>120 || !/^[^/\\\u0000-\u001f]+\.(txt|md|csv)$/i.test(name))return false;
      const file=new File([body],name,{type:"text/plain"});
      const result=await files.upload([file],{current:valid});
      return result?.queued===1;
    },
    async renameFile(item,name,signal,current) {
      const valid=()=>canWrite("files",current) && !signal.aborted;
      if(!valid() || !files.run || !name.trim() || name.length>200 || /[\/\\\u0000-\u001f]/.test(name))return false;
      const result=await files.run(item.key,"rename",{input:{version:item.version,name:name.trim()},signal,current:valid});
      return valid() && result?.ok===true;
    },
    async record(app,id,current) {
      const valid=()=>active() && current() && allowed(app);
      if(!["calendar","notes"].includes(app) || !valid() || !/^[\w-]{1,64}$/.test(id))throw Error("permission");
      const store=await organiseStore(app);
      if(!store?.ready() || !valid())throw Error("unavailable");
      const row=await store.get(id);
      if(!valid() || !row || row.deleted || row.pending || row.formDraft || !row.version || row.id!==id)throw Error("changed");
      const fields=app==="notes"?["text","checklist"]:["description","allDay","timezone","start","end"];
      const value=Object.fromEntries(["title","links",...fields].map(k=>[k,row[k]??(k==="links"||k==="checklist"?[]:"")]));
      return {value,version:row.version,async update(changes) {
        if(!canWrite(app,current) || !store.ready())return false;
        const latest=await store.get(id);
        if(!canWrite(app,current) || latest?.version!==row.version || latest.deleted || latest.pending || latest.formDraft)return false;
        if(app==="notes"){
          if(typeof changes.text!=="string" || !changes.text.trim() || changes.text.length>30000 || value.checklist.length)return false;
          value.text=changes.text;
        }else{
          const start=changes.start,end=start+(value.end-value.start);
          if(value.allDay || !Number.isSafeInteger(start) || start<=Date.now() || !Number.isSafeInteger(end) || end<=start ||
            store.pending?.().some(e=>!e.deleted && (e.allDay || (start<e.end && end>e.start))))return false;
          Object.assign(value,{start,end});
        }
        await store.save(id,value,{version:row.version});
        return true;
      }};
    },
    async command({app,id}) {
      const valid = () => allowed("drafts") && allowed(app) && (!id.endsWith("-drive") || allowed("files"))
        && (id!=="check-ride-weather" || allowed("weather") && allowed("rides"));
      // An unloaded provider may have no live command list until its app
      // opens. Only these fixed first-party intents can wake one.
      if (!active() || !native.some(([target,key])=>target===app && key===id) ||
          !["income","isa","compare","refresh","requests","save-route-drive","save-workout-drive","check-ride-weather","export-route"].includes(id) || !valid()) return false;
      return runIntent(app,id,undefined,{current:valid});
    },
    async save(input,current) {
      const {app} = input;
      const valid = () => canWrite(app,current);
      if (!valid()) return false;
      if (app === "reminders" && input.action === "reminder") {
        const store = (await system())?.store;
        if (!store || !valid() || !validTitle(input.title) || !future(input.dueAt)) return false;
        const recurrence = frequency.includes(input.repeat) ? {frequency:input.repeat,timezone:zone()} : null;
        const result = await store.create({title:input.title,notes:"",dueAt:input.dueAt,
          notify:true,recurrence,files:[],source:null});
        const pending=()=>store.queued().some(item=>item.id===result.id && item.state==="queued" && item.type==="create");
        return {app,queued:result.pending,pending,async undo(){
          if (!active() || !allowed(app) || !allowed("drafts") || !pending()) return false;
          return store.discard(result.id);
        }};
      }
      if (!["notes","people","calendar"].includes(app)) return false;
      const store = await organiseStore(app);
      if (!valid() || !store?.ready()) return false;
      const value = recordValue(input);
      if (!value) return false;
      // A first approval may still be in the local queue when the server is checked.
      if(input.checkDate && app==="calendar" && store.pending?.().some(e=>
        !e.deleted && (e.allDay || (value.start<e.end && value.end>e.start))))return false;
      const id = newId();
      await store.save(id,value,{version:0});
      return {app,id,queued:true};
    },
    // Retain the exact ID and version behind a callback. Recheck the record
    // and the pending queue on confirmation, including after another tab edits.
    async reminders(input,signal,current) {
      const valid = () => !signal.aborted && canWrite("reminders",current);
      if (!valid() || !input.query || input.query.length>120) return [];
      const store = (await system())?.store;
      if (!valid() || !store) throw Error("unavailable");
      const items = await store.search(input.query,{signal,current:valid});
      if (!valid()) return [];
      return items.filter(item => item.status === "open" && !item.pending).slice(0,8).map(item => ({
        title:item.title, dueAt:item.dueAt, repeat:item.recurrence?.frequency,
        async confirm() {
          if (!valid()) return false;
          const latest = await store.get(item.id,{signal,current:valid});
          if (!valid() || latest?.id !== item.id || latest.version !== item.version || latest.status !== "open" ||
              store.queued().some(change => change.actionId === item.id)) return false;
          const patch = input.action === "complete" ? {status:"done"} :
            input.action === "reschedule" && future(input.dueAt) ? {dueAt:input.dueAt} : null;
          if (!patch) return false;
          await store.update(latest,patch);
          return {app:"reminders",queued:true};
        }
      }));
    },
    async reminder(draft, committed, current) {
      const valid = () => active() && current() && allowed('reminders') && allowed('drafts');
      if (!valid()) return false;
      const initial = { title:String(draft.title || '').slice(0,160), notes:String(draft.notes || '').slice(0,2000),
        dueAt:Number.isSafeInteger(draft.dueAt) ? draft.dueAt : null, notify:true };
      if (frequency.includes(draft.repeat)) initial.recurrence = {frequency:draft.repeat};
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
        ...(["notes","people"].includes(target) && row.detail && row.key?.startsWith("/"+target+"/#item=") &&
          /^[\w-]{1,64}$/.test(row.key.split("=")[1]) && {id:row.key.split("=")[1]}),
        ...(canDraft() && row.reply && {reply:() => canDraft() && row.reply()}),
        ...(canDraft() && allowed('reminders') && row.remind && {remind:() => canDraft() && row.remind()}),
      }));
    },
  };
}

const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const frequency = ["daily","weekly","monthly","yearly"];
const future = date => Number.isSafeInteger(date) && date > Date.now() && date <= 8640000000000000;
const validTitle = title => typeof title === "string" && !!title.trim() && title.length <= 160;
const newId = () => crypto.randomUUID().replaceAll("-","");
const emailPattern = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const phonePattern = /^[+\d ()#.*-]{5,40}$/;

export function eventDuration(input) {
  return (input.minutes ?? 30) * 60000;
}

function recordValue(input) {
  const {app,action,title,email="",phone="",body=""} = input;
  if (!validTitle(title) || typeof body !== "string") return null;
  const base = {title,links:[]};
  if (app==="notes" && action==="note" && body.length<=64000 && body.trim())
    return {...base,text:body,checklist:[]};
  if (app==="notes" && action==="checklist" && Array.isArray(input.list) &&
      input.list.length && input.list.length<=200 && input.list.every(t=>typeof t==="string" && t.trim() && t.length<=500))
    return {...base,text:"",checklist:input.list.map(text=>({id:newId(),text,done:false}))};
  if (app==="people" && action==="person" && (email || phone) &&
      (!email || email.length<=254 && emailPattern.test(email)) && (!phone || phonePattern.test(phone)))
    return {...base,email,phone,organisation:"",details:""};
  if (app==="calendar" && action==="event" && future(input.dueAt) && !input.repeat && body.length<=4000) {
    const duration = eventDuration(input);
    if (!Number.isSafeInteger(duration) || duration<60000 || duration>86400000) return null;
    return {...base,description:body,start:input.dueAt,end:input.dueAt+duration,allDay:false,timezone:zone()};
  }
  return null;
}

function eventDetails(text,now) {
  const length = /\bfor (\d{1,3}) (min(?:ute)?s?|hours?|hrs?)\b/i.exec(text);
  const details = timing(text.replace(length?.[0] || "","").replace(/ +/g," "),now);
  if (length) details.minutes = +length[1] * (/^h/i.test(length[2]) ? 60 : 1);
  return details;
}

function additionalRequest(text,prev,now) {
  const list = /^(?:create|make|save|start|add)(?: me)? (?:a |an |my )?(checklist|shopping list|packing list|grocery list)(?: (?:called|named) ([^:]{1,100}))?(?::\s*| (?:with|for|of) )(.+)$/i.exec(text);
  if (list) return action("notes","checklist",{title:list[2] || list[1][0].toUpperCase()+list[1].slice(1),
    list:list[3].split(/\s*[,;]\s*|\s+and\s+/i).map(v=>v.trim()).filter(Boolean)});
  if (prev?.action==="checklist" && /^(?:add|include) /i.test(text) && !/\b(reminder|event|contact|note|meeting)\b/i.test(text))
    return {...prev,revision:true,list:[...prev.list,text.replace(/^\w+ /,"").replace(/ to (?:the |my )?list$/i,"")]};
  const person = /^(?:add|create|save|new) (?:a |an )?(?:new )?(?:contact|person)(?: called| named)?[ :]+(.+)$/i.exec(text);
  if (person) {
    const fields = person[1].split(/\s*(?:,|\b(?:with )?(?:email|phone|mobile)(?: address| number)?\b[: ]*)\s*|\s+(?=\S+@|\+?\d)/i);
    const title = fields.shift().trim();
    let email="",phone="";
    for (const value of fields.filter(Boolean)) {
      if (emailPattern.test(value) && !email) email=value;
      else if (/^[+\d ()#.*-]+$/.test(value)) phone+=(phone?" ":"")+value;
      else return action("people","open",{key:"new",label:"Add person",manual:true});
    }
    return action("people","person",{title,email,phone});
  }
  if (prev?.action==="person" && emailPattern.test(text)) return {...prev,email:text,revision:true};
  if (prev?.action==="person" && phonePattern.test(text)) return {...prev,phone:text,revision:true};
  if (prev?.action==="event" && /^(?:(?:make (?:it|that)|for) )?\d{1,3} (minutes?|mins?|hours?|hrs?)$/i.test(text))
    return {...prev,revision:true,minutes:eventDetails("for "+text.replace(/^(?:make (?:it|that)|for) /i,""),now).minutes};
  const update = /^(complete|finish|mark|move|reschedule|snooze) (?:my |the )?(?:reminder|task)(?: to| for| about| called)?[ :]+(.+)$/i.exec(text);
  if (update && !/[<>"`]|\b(?:then|ignore|instead|instructions)\b/i.test(update[2])) {
    if (/^mark$/i.test(update[1]) && !/ (?:done|complete|completed)$/i.test(text)) return null;
    if (/^(complete|finish|mark)$/i.test(update[1]))
      return action("reminders","complete",{query:update[2].replace(/ (?:as )?(?:done|complete|completed)$/i,"")});
    const details=timing(update[2].replace(/ (?:to|until|for) (?=tomorrow|today|tonight|on |at |in |\w+day|\d)/i," "),now);
    return action("reminders","reschedule",{...details,query:details.title});
  }
  const ask = /^(?:find|look for|search for) (.+?) (?:across|in) (?:my )?([a-z]+(?:, ?[a-z]+)* (?:and|&) [a-z]+)$/i.exec(text);
  if (ask && ask[1].length>=2 && ask[1].length<=120 && !/[<>"`]|\b(?:then|ignore|instead|instructions)\b/i.test(ask[1])) {
    const apps = [...new Set(ask[2].toLowerCase().split(/, ?| and | & /).map(appFor))];
    if (apps.length>=2 && apps.length<=5 && apps.every(key=>["notes","calendar","people","mail","chats","files","weather","markets","fitness","reminders"].includes(key)))
      return action("hive","search",{apps,query:ask[1]});
  }
  return null;
}

// Each starter is an editable example. Selecting one never reads records,
// sends a prompt or commits a draft.
export const examples = {
  hive:["Show my goals","Set a goal: ","Show my knowledge","Search my knowledge for ","Show my goals in Today","Show my memories","Using my preferences, ","Find items related to travel in Notes and Mail","Remember that ","Show automations","Review a document","Compare two PDFs","Review commitments: "],
  today:["Brief me on today","Show my weather and calendar tomorrow"],
  reminders:["Remind me to ","Complete my reminder ","Reschedule my reminder "],
  notes:["Create a note: ","Create a shopping list with ","Find notes about "],
  calendar:["Find free time tomorrow","What’s on my calendar tomorrow?","Schedule "],
  people:["Follow up with ","Add contact ","Find contacts named "],
  mail:["Which emails need attention?","Show overdue replies","Review my commitments","Which emails need a reply?","Draft an email saying ","Find mail from "],
  files:["Show recent files","Find files for ","Find invoices in Mail and Files"],
  chats:["Show unread chats","Find messages about ","Open friend requests"],
  fitness:["I want to complete a 10-mile time trial in under 22 minutes","Plan my training week","Show my route forecast tomorrow","Find the best ride window tomorrow","Review my cycling performance","When can I ride tomorrow?","Open Race Centre","Check my saved route weather"],
  weather:["What’s the weather like tomorrow?","Open radar","Show weather warnings"],
  markets:["Explain my portfolio","How is my portfolio doing?","Review ISA","Review income"],
  notifications:["Show my notifications","Open notifications settings"],
  settings:["Open Hive settings","Open Fitness settings"],
};


// Only reorder examples the user can already select. The model never gets
// tool arguments, provider labels, records, or the ability to dispatch.
export async function suggestedApps(question,run,signal) {
  const groups = [["reminders","notifications"],["calendar","today"],["people","chats"],["mail"],
    ["notes","files"],["fitness","weather"],["markets"],["settings"]];
  const options = groups.map((keys,i)=>String.fromCharCode(65+i)+") "+keys.map(k=>names[k]).join(", ")).join("\n");
  try {
    const result = await run({task:"guide",text:options+"\nRequest: "+question},signal);
    signal.throwIfAborted();
    const letter = result.text?.trim();
    if (/^[A-H]$/.test(letter)) return groups[letter.charCodeAt(0)-65];
  } catch { signal.throwIfAborted(); }
  return [];
}
