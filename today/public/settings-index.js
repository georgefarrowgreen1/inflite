// InFlite 6 • the shell owns navigation, access and search. Editors are
// resolved from this local, versioned catalogue, never from remote markup.
import { storageKeyFor } from "./roof/restore.js";
export const CONTRACT = 2;
export const APPEARANCE_TERMS = ["Light mode","Dark mode","Day mode","Night mode","Follow system"];
export const APPS = Object.freeze({
  weather: {name:"Weather", icon:"weather", sub:"Forecasts, measurements and alerts", account:true, editors:[
    ["forecast","Forecast detail","Forecast sources and extra detail"],
    ["arrange","Arrange Now","Choose and reorder weather cards"],
    ["best","Best times","Set your activity preferences"],
    ["commute","Commute","Morning and evening travel"],
    ["solar","Solar panels","Generation and alerts"]
  ]},
  fitness: {name:"Fitness",icon:"fitness",sub:"Training zones, units, maps and devices",account:true,editors:[
    ["numbers","Training zones and personal numbers","FTP, weight, pace and heart rate"],
    ["nights","Sleep and daily check-in","Nights and recovery"],
    ["devices","Devices and providers","Garmin, Strava and Apple Health"],
    ["astra","Astra","Download the indoor cycling app for Mac"],
    ["","All Fitness settings","Training preferences and experimental features"]
  ]},
  calendar:{name:"Calendar",icon:"calendar",sub:"Calendar view and subscriptions"},
  notes:{name:"Notes",icon:"notes",sub:"List and grid layouts"},
  people:{name:"People",icon:"people",sub:"Contacts and Chat friends"},
  files:{name:"Files",icon:"files",sub:"Layout and sorting"},
  markets:{name:"Markets",icon:"markets",sub:"Live prices and portfolio notifications",editors:[
    ["","Live prices","Price sources and portfolio currency"]
  ]},
  chats:{name:"Chats",icon:"chat",sub:"Messages, delivery and privacy",editors:[
    ["","Chat preferences","Delivery, privacy and pigeons"],
    ["location","Location sharing","Location and map preferences"],
    ["credits","Map and weather data","Sources and attribution"]
  ]},
  mail:{name:"Mail",icon:"mail",admin:true,sub:"Addresses, signature and delivery",editors:[
    ["","Addresses and preferences","Manage incoming mail"],
    ["signature","Email signature","Personalise outgoing mail"],
    ["unknown","Unknown email addresses","Control unfamiliar senders"]
  ]},
  hive:{name:"Hive",icon:"hive",admin:true,sub:"On-device tools, AI and memory",editors:[
    ["","Hive preferences","AI connection, allowances, memory and cloud environments"],
    ["local","Hive Local","On-device tools, downloads and storage"]
  ]}
});
export const UNITS = Object.freeze({
  weather: {
    temp:["Temperature",{c:"°C",f:"°F"}],wind:["Wind speed",{mph:"mph",kmh:"km/h",ms:"m/s",kn:"knots"}],
    precip:["Rainfall",{mm:"mm",in:"inches"}],pressure:["Pressure",{hpa:"hPa",inhg:"inHg",mmhg:"mmHg"}],
    clock:["Clock",{"24":"24-hour","12":"12-hour"}]
  },
  fitness:{distance:["Distance",{auto:"Region",metric:"Kilometres",imperial:"Miles"}]}
});
// Device presentation never follows an account to a different browser.
// A connection switch can only narrow the existing service permission.
export const DEVICE = Object.freeze({
  calendar:{view:["Default view",{week:"Week",agenda:"Month"}],week:["Week starts",{mon:"Monday",sun:"Sunday"}],time:["Event times",{auto:"Automatic",h12:"12-hour",h24:"24-hour"}]},
  notes:{layout:["Notes layout",{list:"List",grid:"Grid"}]},
  people:{friends:["Show Chat friends",true,"Include Chat friends in your contacts on this device."]},
  files:{view:["Default layout",{list:"List",grid:"Grid"}],sort:["Sort by",{name:"Name",modified:"Modified",size:"Size"}]},
  hive:{
    briefing:["Automatic day brief",false,"Refresh on this device while Today is open. Hive Local prioritises your day with the installed Writing pack."],
    monitorFocus:["Goals in Today",false,"Show active goals and recent progress from this device."],
    monitorLate:["Waiting for a reply",false,"Flag starred mail still awaiting a reply after 48 hours."],
    monitorWeek:["Sunday training review",false,"Compare the last seven days with the previous seven and suggest next week’s training on Sundays."],
    monitorPlan:["Ride alternatives",false,"Suggest a free, lower-risk time when rain or an overlapping appointment affects a ride today or tomorrow."],
    monitorRide:["Ride weather",false,"When the forecast worsens before an available training window."],
    monitorClash:["Schedule clashes",false,"Overlapping meetings and training windows."],
    monitorMail:["Replies to review",false,"Starred inbox threads with an incoming message last. Select a message before drafting."],
    monitorLoad:["Training load",false,"High and rising short-term training load."],
    monitorMarkets:["Portfolio movement",false,"When the portfolio moves by 3% or more today."],
    monitorDue:["Commitments",false,"Overdue reminders and deadlines in the next 24 hours."],
    calendar:["Calendar",true,"Event titles and times."],
    weather:["Weather",true,"Forecasts and training conditions."],
    fitness:["Fitness",true,"Sessions and training load."],
    markets:["Markets",true,"Portfolio totals and daily movement."],
    notes:["Notes",true,"Recent titles and on-device grouping."],
    files:["Files",true,"Group file names on this device. Contents stay closed."],
    chats:["Chats",true,"Review selected messages and visible unread previews on this device."],
    people:["People",true,"Recent contact names only."],
    reminders:["Reminders",true,"Upcoming titles and dates."],
    mail:["Mail",true,"Subjects, selected messages and unread previews for local review."],
    notifications:["Notifications",true,"Unread counts by app on this device."],
  },
  links:{
    rides:["Ride suggestions",true,"Compare planned rides with the forecast.","fitness"],
    events:["Calendar forecasts",true,"Check the weather for events on request.","calendar"],
    drafts:["Drafts from Hive",true,"Review drafts in Mail, Calendar and Notes.","hive"],
    mailContext:["Ask Hive in Mail",true,"Allow selected messages to be shared on request.","mail"]
  }
});
export const appFields = id => [
  ...Object.values({...UNITS[id],...DEVICE[id]}).map(([title])=>title),
  ...({fitness:["Morning check-in","Ride maps"],weather:["Local tuning"],markets:["Price alerts","Evening wrap","Portfolio currency"],chats:["New messages"]}[id]||[])
];
export const panels = (apps,admin,files) => Object.entries(APPS).filter(([key,spec]) =>
  (!spec.admin || admin === true) && (key==="files"?!!files:!!apps?.[key]));
export function entries(apps,admin,files) {
  const all = [
    ["Notifications","notify","App alerts and Today’s morning"],
    ["Quiet hours","quiet","Schedule notification delivery"],["Email preferences","emails","Email notifications and alerts"],
    ["Rules","rules","What Today does for you"],["This device","phone","Notifications here"],
    ["Account","account","Profile and sign-in"],["Sign-in and security","account-security","Password, passkeys and sessions"],
    ["Privacy","privacy","Permissions and personal data"],["Sign out","signout","On this device"],
    ["Appearance","appearance","Theme, colour palette, Orbs wallpaper and Liquid Glass",...APPEARANCE_TERMS],
    ["Units & region","units","Measurements, distance, temperature, wind speed, rain, pressure and clock"],
    ["Devices","devices","Remembered devices and notification delivery"],
    ["Connections","connections","Linked services and app permissions"],["App settings","apps","All apps"],
    ["About InFlite","about","Versions, privacy and support"]
  ];
  for (const [id,{name,sub,editors}] of panels(apps,admin,files)) {
    all.push([name+" settings",id,sub]);
    for (const [page,title,hint] of editors||[]) all.push([title,id+"-"+(page||"editor"),name+" · "+hint]);
    for(const title of appFields(id)) all.push([title,id,name+" preferences"]);
    if (id==="weather") all.push(["Weather notifications","notify-weather","Rain and warnings"]);
    if (id==="mail") all.push(["Mail notifications","notify-mail","Incoming mail"]);
  }
  return all;
}
export function devicePreference(owner,app,key) {
  const field = Object.hasOwn(DEVICE,app) && Object.hasOwn(DEVICE[app],key) && DEVICE[app][key];
  if (!owner || !field) return;
  const choices=field[1], flag=typeof choices==="boolean", fallback=flag?choices:Object.keys(choices)[0];
  const storageKey=storageKeyFor(owner,app,key);
  function valid(value){return flag?typeof value==="boolean":typeof value==="string"&&Object.hasOwn(choices,value)}
  return {
    get(){try{const value=JSON.parse(localStorage.getItem(storageKey));return valid(value)?value:fallback}catch{return fallback}},
    set(value){
      if(!valid(value)) throw TypeError("Invalid preference");
      localStorage.setItem(storageKey,JSON.stringify(value));
      window.dispatchEvent(new CustomEvent("inflite:preference",{detail:{app,key,owner}}));
    }
  };
}
export function editorRoute(key, available) {
  const [app,sub,...rest]=key.split("-");
  if (!sub || rest.length || !available.some(([id])=>id===app)) return;
  const editor=APPS[app]?.editors?.find(([page])=>(page||"editor")===sub);
  if(editor) return [app,editor[0]];
}
