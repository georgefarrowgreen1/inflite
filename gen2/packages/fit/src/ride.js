// A ride as it's recorded: its samples, laps, position and intervals. No page and no sensor. From 1.0's ride-recorder.js.
const clamp = (x,min,max) => Math.min(max,Math.max(min,x));

export const FTMS = Object.freeze({
  service: 0x1826,
  control: 0x2AD9,
  // Exact byte length of every control-point opcode a host forwards.
  sizes: Object.freeze({0:1, 1:1, 2:3, 3:3, 4:3, 5:3, 6:2, 7:1, 8:2, 17:7, 18:3, 19:2, 20:3}),
  // Stop/pause (8) and spin down (19) take only these parameters.
  parameters: Object.freeze({8:[1,2], 19:[1,2]}),
  /** @type {Simulation} */
  simulation: Object.freeze({grade:[-800,1000], crr:[45,110], cw:[34,34], wind:[0,0]}),
  // Cycling Power Control Point: only the offset-compensation request.
  power: Object.freeze({service:0x1818, control:0x2A66, bytes:[12]})
});

/**
 * Set Indoor Bike Simulation Parameters within the host's ranges.
 * @param {number} percent road grade
 * @param {number} rolling Crr in .0001 units
 * @param {Simulation} [simulation]
 */
export function simulationBytes(percent, rolling, simulation=FTMS.simulation) {
  const [lo,hi] = simulation.grade;
  const grade = Math.max(lo, Math.min(hi, Math.round(percent*10)*10));
  const crr = Number.isFinite(rolling) ? Math.max(simulation.crr[0], Math.min(simulation.crr[1], Math.round(rolling))) : simulation.crr[0];
  const cw = Math.max(simulation.cw[0], Math.min(simulation.cw[1], 34));
  return {target: grade/100, bytes: new Uint8Array([17, 0, 0, grade&255, (grade>>8)&255, crr, cw])};
}


export function trainerCommand(mode, value, range, rolling=45) {
  if (!range || !Number.isFinite(value)) throw Error("Choose a valid trainer target.");
  // FTMS Set Indoor Bike Simulation Parameters. Signed hundredths of a percent,
  // still air, Crr in .0001 units and wind resistance .34. Never combined with ERG.
  // A trainer reached through a host takes that host's stated ranges.
  if (mode==="terrain") return simulationBytes(value,rolling,range?.grade?range:undefined);
  const {min,max,step}=range;
  if (!["level","erg"].includes(mode) || ![min,max,step].every(Number.isFinite) || step<=0 || min>=max)
    throw Error("Invalid trainer settings.");
  const units=mode==="erg"?1:10;
  const n=min+clamp(Math.round((value*units-min)/step),0,Math.floor((max-min)/step))*step;
  return { target:n/units, bytes:new Uint8Array([mode==="erg"?5:4,n&255,(n>>8)&255]) };
}
// A short interval set can be built at the start without changing the training plan.
export function quickIntervals({count,work,recovery,intensity,easy}) {
  const steps=[];
  for (let i=1;i<=count;i++) {
    const step=(kind,name,secs,pct)=>({kind,name:`${name} · ${i}/${count}`,secs,from:pct/100,to:pct/100});
    steps.push(step("work","Work",work,intensity),step("rest","Recovery",recovery,easy));
  }
  return steps;
}

export function intervalAt(steps, seconds, ftp, scale=100) {
  let t=0;
  for (const [index,step] of steps.entries()) {
    if (seconds<t+step.secs) {
      const progress=(seconds-t)/step.secs;
      const fraction=(step.from+(step.to-step.from)*progress)*scale/100;
      return {index,name:step.name||"Interval "+(index+1),fraction,
        watts:ftp?Math.round(ftp*fraction):null,left:Math.ceil(t+step.secs-seconds),progress};
    }
    t+=step.secs;
  }
  return null;
}
// Read-only guidance uses the recorder's clock and the trainer's target
// rounding. Do not send the workout title, instructions or FTP to Companion.
export function workoutGuide(steps,interval,ftp,scale=100,ergRange){
  if(!interval)return null;
  const step=steps[interval.index],next=steps[interval.index+1];
  const target=f=>{
    if(!ftp)return Math.round(100*f);
    const watts=Math.round(ftp*f);
    return ergRange?trainerCommand("erg",watts,ergRange).target:watts;
  };
  function block(s,fraction){
    // A free segment can have an explicit trainer setpoint in ERG mode.
    const kind=s.kind==="free"&&!ergRange?"free":
      ["warmup","work","rest","cooldown"].includes(s.kind)?s.kind:"steady";
    const start=target(fraction),end=target((s.to??s.from)*scale/100);
    return {kind,secs:Math.ceil(s.secs),target:start,...(start!==end?{end}:{})};
  }
  const cue={...block(step,interval.fraction),step:interval.index+1,total:steps.length,
    unit:ftp?"W":"%",scale,left:interval.left};
  if(next)cue.next=block(next,next.from*scale/100);
  if(Array.isArray(step.cad)&&step.cad.length===2&&step.cad.every(n=>Number.isInteger(n)&&n>0&&n<=300)
    &&step.cad[0]<=step.cad[1])cue.cad=[...step.cad];
  return cue;
}

const NAMES={run:"Run",walk:"Walk"};
const columns=["t","dist","lat","lon","ele","spd","cad","pwr","hr"];
// `sport`: a run or a walk is recorded the same way. Without one it's a ride, as every one of 1.0's is.
export function newRide(indoor, start, sport) {
  return {indoor,start,...(sport&&{sport}),s:Object.fromEntries(columns.map(k=>[k,[]])),laps:[],distance:0};
}

export function appendSample(ride,sec,values) {
  const {s}=ride;
  if (sec<=s.t.at(-1)) return;
  for (const key of columns) {
    const n=key==="t"?sec:key==="dist"?ride.distance:values[key];
    s[key].push(Number.isFinite(n)?n:null);
  }
}
export function markLap(ride) {
  const end=ride.s.t.at(-1)||0, prev=ride.laps.at(-1);
  const start=prev?prev.start+prev.secs:0;
  if (end<=start) return;
  const distance=ride.laps.reduce((n,l)=>n+l.dist,0);
  ride.laps.push({start,secs:end-start,dist:Math.max(0,ride.distance-distance)});
}
export function asActivity(ride,name) {
  const s={...ride.s};
  if (s.t.length<2) throw Error("Record at least one second before saving.");
  for(const k of columns) if (!s[k].some(Number.isFinite)) s[k]=null;
  const a={...ride,laps:ride.laps.slice()};
  markLap(a);
  // A lap marked in the ride's last second leaves no room for another: the
  // metres ridden after it belong to that lap, so the laps add up to the ride.
  const last=a.laps.at(-1),rest=ride.distance-a.laps.reduce((n,l)=>n+l.dist,0);
  if(last&&rest>0)a.laps[a.laps.length-1]={...last,dist:last.dist+rest};
  return {sport:ride.sport||"ride",indoor:ride.indoor,start:ride.start,name:name.trim()||NAMES[ride.sport]||"Ride",virtual:!!ride.world,device:ride.world?"InFlite · Astra":"InFlite",
    ...(ride.world&&ride.astraRoute?{astraRoute:ride.astraRoute,astraMap:ride.astraMap===true,...(ride.astraRidden&&{astraRidden:ride.astraRidden})}:{}),
    raw:{type:"recording",name:"Ride-"+ride.start+".fit"},laps:a.laps,s};
}

// Reject implausible jumps and stationary drift. Never join the ends of a
// paused section or a long gap in reception when calculating distance.
export function gpsStep(previous, position) {
  const {latitude:lat,longitude:lon,accuracy,altitude,speed}=position.coords;
  const time=position.timestamp;
  if (![lat,lon,time,accuracy].every(Number.isFinite) || Math.abs(lat)>90 || Math.abs(lon)>180 ||
      accuracy<0 || accuracy>40 || (previous && time<=previous.time)) return null;
  const fix={lat,lon,time,accuracy,ele:Number.isFinite(altitude)?altitude:null};
  const measured=speed>=0 && speed<45 && Number.isFinite(speed)?speed:null;
  const dt=previous?(time-previous.time)/1000:0;
  if (!previous || dt>12) return {fix,distance:0,spd:measured};
  const rad=Math.PI/180;
  const d=12742000*Math.asin(Math.min(1,Math.sqrt(Math.sin((lat-previous.lat)*rad/2)**2+
    Math.cos(previous.lat*rad)*Math.cos(lat*rad)*Math.sin((lon-previous.lon)*rad/2)**2)));
  if (d/dt>45) return null;
  const noise=Math.min(10,Math.max(2,(accuracy+previous.accuracy)*0.4));
  if (measured!=null && measured<0.6) return {fix,distance:0,spd:0};
  if (d<noise && !measured) return {fix:previous,distance:0,spd:0};
  return {fix,distance:d,spd:measured??d/dt};
}

// Heart rate zones as a share of threshold heart rate (Friel's bands).
export function heartAt(ratio){
  if(!Number.isFinite(ratio))return null;
  const edges=[[.6,0],[.81,.2],[.89,.4],[.94,.62],[1,.82],[1.06,1]];
  if(ratio<=edges[0][0])return 0;
  for(let i=1;i<edges.length;i++)if(ratio<=edges[i][0]){
    const [a,x]=edges[i-1],[b,y]=edges[i];
    return x+(y-x)*(ratio-a)/(b-a);
  }
  return 1;
}
export function heartZone(ratio){
  if(!Number.isFinite(ratio))return null;
  return ratio<.81?["Z1 easy","#5fb2ff"]:ratio<.89?["Z2 aerobic","#6fe3c0"]:ratio<.94?["Z3 tempo","#ffd36b"]:
    ratio<1?["Z4 threshold","#ff9d5c"]:["Z5 max","#ff6b7d"];
}
// Mean recorded power between two ride seconds (null without readings).
export function averagePower(s,from,to=Infinity){
  let sum=0,n=0;
  for(let i=s.t.length-1;i>=0&&s.t[i]>=from;i--){
    if(s.t[i]>=to)continue;
    const w=s.pwr[i];
    if(Number.isFinite(w)){sum+=w;n++;}
  }
  return n?Math.round(sum/n):null;
}
