import test from "node:test";
import assert from "node:assert/strict";
import {at, installCourse, spawn, travel, roadGap} from "../../engine/alpine-course.js";
import {classify, championshipTable, venues, eventLength} from "../../engine/astra-race-rules.js";
import {raceCourse, raceSetup, raceProgress, raceHUD, pickLine, raceRows} from "../../engine/astra-racing.js";
import {Sensors} from "../../engine/ride-recorder.js";

test("Track and criterium use different closing geometries, continuous laps and a rider clock",t=>{
  t.after(()=>installCourse(null));
  assert.equal(raceCourse({kind:"tt"}),null);
  for(const [kind,venue] of Object.entries(venues)){
    const event={kind,course:"lake",grid:2,series:"private"};
    const road=installCourse(raceCourse(event));
    assert.equal(Math.round(road.length),venue.lap);
    assert(road.points.every(p=>Number.isFinite(p.bend)&&Number.isFinite(p.grade)));
    assert.equal(road.points[0].y,road.points.at(-1).y);
    const st={...spawn("imported"),metres:0,seconds:0};
    raceSetup(st,event,false);
    assert.equal(st.tt,kind==="qualifier");
    assert(st.lane<0);
    travel(st,road.length-3);
    assert.equal(Math.round(roadGap(st,travel({...st},6))),6);
    assert(at(st).limit>10);
    travel(st,6);
    assert.equal(st.dir,1);
    assert(Math.abs(st.s-3)<.01);
    st.metres=road.length+3;
    st.seconds=20;
    raceProgress(st,event,false,{pwr:250});
    assert.match(raceHUD(st,event),/Lap 2/);
    assert.equal(st.raceSensor,true);
    st.seconds=32;
    raceProgress(st,event,false,{cad:78});
    assert.equal(st.raceSensor,false);
    st.metres=eventLength(kind)+3;
    raceProgress(st,event,false,{pwr:400});
    assert.match(raceHUD(st,event),/Open · Finish/);
  }
});
test("Championship scoring uses the first returning power packet, even across a source change",()=>{
  const event={kind:"qualifier",course:"lake",series:"series"};
  for(const gap of [9999,10000,10001,10350]){
    const st={metres:0,seconds:0},sensors=new Sensors(),meter={values:{}},trainer={values:{}};
    sensors.devices.set("power",meter);
    sensors.devices.set("trainer",trainer);
    const data=(...values)=>new DataView(Uint8Array.from(values).buffer);
    raceSetup(st,event,false);
    // Meter wins the power calculation, but the trainer is still reporting.
    sensors.read(meter,"power",data(0,0,225,0),50);
    sensors.read(trainer,"trainer",data(65,0,210,0),100);
    for(let t=500;t<=11000;t+=500){
      if(t===10500){
        // The first returning packet is a genuine zero. The meter then
        // takes priority, but must not move the end of the interruption.
        sensors.read(trainer,"trainer",data(65,0,0,0),100+gap);
        sensors.read(meter,"power",data(0,0,230,0),10490);
      }
      st.seconds=t/1000;
      const power=sensors.powerWindow(t-500,t,true);
      raceProgress(st,event,false,sensors.metrics(t,2100),power?.age,power?.firstAge);
    }
    assert.equal(st.raceSensor,gap<=10000,"gap of "+gap+" ms");
    assert.equal(st.lastRacePower,10.49);
  }
});

test("Cooling down or resuming after the finish preserves the round's power classification",()=>{
  const event={kind:"qualifier",course:"lake",series:"series"};
  for(const manual of [false,true]){
    const st={metres:0,seconds:0};
    raceSetup(st,event,manual);
    st.metres=1000;st.seconds=90;
    raceProgress(st,event,manual,{pwr:300});
    const label=manual?"Open · Finish · Qualifying":"Finish · Qualifying";
    assert.equal(raceHUD(st,event),label);
    st.metres+=100;st.seconds+=15;
    raceProgress(st,event,manual);
    assert.equal(raceHUD(st,event),label);
    raceSetup(st,event,true);
    assert.equal(raceHUD(st,event),label);
  }
});

test("Tactical wheel selection follows the lee side without crossing another rider or borrowing their power",()=>{
  const self={...spawn("lake"),speed:9,lane:0,crosswind:2};
  const ahead={...self,s:6,lane:0};
  const before=structuredClone(self);
  assert(pickLine(self,[ahead],"wheel")<0);
  assert(pickLine({...self,crosswind:-3},[ahead],"wheel")>0);
  assert.equal(pickLine(self,[{...ahead,ghost:true}],"wheel"),null);
  assert.equal(pickLine(self,[{...ahead,dir:-1}],"wheel"),null);
  assert(pickLine(self,[ahead],"peel")>0);
  assert.equal(pickLine(self,[ahead,{...self,lane:1},{...self,lane:-1}],"peel"),null);
  assert.deepEqual(self,before);
});
test("Promotion and relegation follow classified stage results, ties and corrections",()=>{
  const stage=(round,finishes)=>finishes.map((finish,id)=>({id,round,finish,team:id%2+1,sensor:1}));
  const first=stage(1,[111,112,113,114]),second=stage(2,[114,112,113,110]);
  const one=championshipTable(first);
  assert.deepEqual(one.ranking.map(r=>r.division),["Elite","Club","Club","Sport"]);
  const two=championshipTable([...first,...second]);
  assert.deepEqual(two.ranking.map(r=>r.division),["Club","Club","Club","Club"]);
  assert.equal(two.ranking.find(r=>r.id===0).change,-1);
  assert.equal(two.ranking.find(r=>r.id===3).change,1);
  const ties=championshipTable(stage(1,[110,110,120,120]));
  assert.deepEqual(ties.ranking.map(r=>r.rank),[1,1,3,3]);
  assert(ties.ranking.every(r=>r.division==="Club"));
  first[0].ruling="equipment";
  assert(championshipTable(first).ranking.every(r=>r.division==="Club"));
});
