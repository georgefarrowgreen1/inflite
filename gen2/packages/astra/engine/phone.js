// The second screen's, and no more: what a phone beside the ride knows of Astra's roads. There's no 3D in it, it draws nothing but the map, and it asks for nothing:
// app/src/screens/astra/phone.tsx has the line to the ride and hands each frame of it to these, and packages/ui draws what they give. Metres, and radians.
import {at,circuits,fork,IMPORTED,roads,turnAngles,turnHint} from "./alpine-course.js";
import {clubMarkers,junctionChoices,reactions,turnAlerts,wheelAlerts} from "./astra-club.js";
import {islandFeature} from "./astra-deck.js";
import {earthLabels} from "./astra-earth-data.js";
import {drawMap} from "./alpine-land.js";
import {venueOf} from "../rules/race-rules.js";
import {publicRoute} from "../rules/identity.js";
export {turnAlerts,wheelAlerts,reactions};

// (the engine names a rider's circuit; a phone isn't told it, and "free" is the one that shows every road)
const rider=f=>({...f,paths:f.paths??3,volcano:f.volcano===true,name:"free"});
// How near a fork of Earth's has to be before it can be chosen: what rules/pair.js holds a phone to.
const EARTH_NEAR=250;

/** What the road's called, or what's being ridden. */
export function roadName(f){
  if(f.expedition)return (f.expedition.skyline?"High passes":"Grand Crossing")+", stage "+f.expedition.stage+" of 16";
  if(f.edge!==IMPORTED)return islandFeature(rider(f))||roads[f.edge].name;
  return venueOf(f.pack?.mode)?.name||(f.earth?f.earth.id>=20?"Astra":"Astra Earth":"Your route");
}
/** The laps of a course ridden round and round: which this is, of how many. */
export function lapOf(f){const v=venueOf(f.pack?.mode);return v?{lap:Math.min(v.laps,1+Math.floor(f.metres/v.lap)),laps:v.laps,left:f.pack.left??Math.max(0,v.lap*v.laps-f.metres)}:null;}

const exit=(earth,i)=>earthLabels(earth.id)?.[i]||"Loop "+(i+1);
/** The next junction, with its roads from left to right; or null where the course chooses. `key` is the same for as long as it's the same junction with the same roads. */
export function junction(f){
  const home=pick=>{const minutes=f.homeGuide?.options.find(o=>o.pick===pick)?.minutes;return minutes?{minutes,spare:f.homeGuide.budget-minutes}:undefined;};
  if(f.earth){
    const {id,pick,distance,angles,options}=f.earth,turned=angles&&turnAngles(angles),order=angles&&angles[0]>angles[1]?[1,0]:[0,1];
    return {kind:"earth",key:"earth/"+id+"/"+f.dir+"/"+order.join(""),distance,pick,open:distance<=EARTH_NEAR,
      ways:order.map(i=>({pick:i,name:exit(f.earth,i),angle:turned?turned[i]:null,hint:turned?turnHint(turned[i]):"",metres:options[i].length,climb:options[i].gain,steepest:options[i].grade}))};
  }
  if(!f.turns||f.edge===IMPORTED)return null;
  const st=rider(f);
  return {kind:"turn",key:["turn",f.edge,f.dir,st.paths,st.volcano].join("/"),distance:f.remaining,pick:fork(st).choice,open:true,
    ways:junctionChoices(st).map(c=>({pick:c.pick,name:c.name,angle:c.angle,hint:c.hint,metres:c.metres,climb:c.climb,steepest:c.grade*100,home:home(c.pick)}))};
}

/** The map, on a canvas as large as it's shown: the road round them with the way they're going at the top, or all of it, with north there. Theirs is only a line from where they are. */
export const drawNear=(canvas,f)=>draw(canvas,f,false),drawAll=(canvas,f)=>draw(canvas,f,true);
function draw(canvas,f,far){
  if(!canvas.clientWidth||!canvas.clientHeight)return;
  if(f.edge===IMPORTED)return trace(canvas,f.ahead);
  sized(canvas);
  drawMap(canvas,rider(f),clubMarkers(f),far?"full":"mini",{level:far?1:0});
}
function sized(canvas){const w=canvas.clientWidth*2,h=canvas.clientHeight*2;if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}}
// A road that isn't one everyone has comes as a shape from here, so that's all there is to draw: fitted whole, however it bends.
function trace(canvas,points){
  sized(canvas);
  const c=canvas.getContext("2d"),w=canvas.width,h=canvas.height,east=points.map(p=>p[0]),north=points.map(p=>p[1]);
  const l=Math.min(...east),r=Math.max(...east),b=Math.min(...north),t=Math.max(...north),scale=Math.min((w-88)/Math.max(1,r-l),(h-84)/Math.max(1,t-b));
  const x=v=>w/2+(v-(l+r)/2)*scale,y=v=>h/2-(v-(b+t)/2)*scale;
  c.fillStyle="#17394a";c.fillRect(0,0,w,h);
  c.beginPath();points.forEach(p=>c.lineTo(x(p[0]),y(p[1])));c.lineCap=c.lineJoin="round";
  for(const [width,colour] of [[24,"#0b2230"],[14,"#ff902e"]]){c.lineWidth=width;c.strokeStyle=colour;c.stroke();}
  c.beginPath();c.arc(x(0),y(0),17,0,Math.PI*2);c.fillStyle="#fff";c.fill();c.lineWidth=6;c.strokeStyle="#17394a";c.stroke();
}

/** The road's height over the next kilometre: metres from here, and up or down from here. */
export const heights=f=>f.ahead.map((p,i)=>({at:i*25,height:p[2]}));
/** Every route everyone has that a phone can send, by name, and what kind it is. */
export const routes=Object.entries(circuits).filter(([id])=>publicRoute(id)).map(([id,c])=>({id,name:c.name,kind:id==="free"?"Choose at each junction":c.kind.replaceAll(" · ",", ")}));
export const routeName=id=>circuits[id]?.name??null;
