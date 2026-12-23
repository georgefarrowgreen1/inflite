import assert from "node:assert/strict";
import test from "node:test";
import {rideScreen,packScreen,turnAlerts,roadPreview,turnFeedback,junctionChoices} from "../../engine/astra-club.js";
import {spawn,installCourse,applyEarthChoice,travel,publicRoads,at,turnBearing,turnAngles,turnHint} from "../../engine/alpine-course.js";
import {continentCourse} from "../../engine/astra-continent.js";

const state=()=>({...spawn("free"),speed:8,seconds:23,metres:200});
test("Companion separates local field placings from live events and previews sprint gates",()=>{
  const st={...state(),attempt:{valid:true,length:9200,gates:[{name:"Sprint",from:250,to:550}]}};
  const riders=[{...st,s:st.s+5,metres:205},{...st,s:st.s-6,metres:190}];
  assert.equal(packScreen(st,"friends",riders,"race").place,undefined);
  const race=packScreen(st,"race",riders);
  assert.equal(race.place,2);
  assert.equal(race.left,9000);
  assert.deepEqual(race.gate,{kind:"Sprint",metres:50,active:false});
  assert.equal(packScreen(st,"friends",riders,"qualifier").left,800);
  assert.equal(packScreen(st,"friends",riders,"track").gate,undefined);
  // On imported venues the course edge is one lap, not the entire event.
  assert.equal(packScreen(state(),"friends",[],"track").left,3800);
  assert.equal(packScreen({...state(),raceGoal:1540},"friends",[],"hill").left,1340);
  assert.equal(packScreen({...st,metres:280},"race",riders).gate.active,true);
  assert.equal(packScreen({...st,metres:560},"race",riders).gate,undefined);
});

test("Junction alerts fire once per distance band, even across repeated telemetry frames",()=>{
  const signal=turnAlerts(),send=(d,st={})=>signal("same",{edge:7,dir:1,remaining:d,...st});
  assert.equal(send(151),undefined);
  assert.equal(send(140),70);
  assert.equal(send(130,{pick:1}),undefined);
  assert.deepEqual(send(39),[60,70,90]);
  assert.equal(send(39),undefined);
  assert.equal(send(105,{dir:-1}),70);
  assert.equal(send(90,{edge:24}),undefined);
  assert.equal(send(2000,{edge:24,earth:{distance:130,id:1}}),70);
});

test("Delayed turn frames neither buzz nor consume or reset a fresh approach",()=>{
  for(const earth of [false,true]){
    const signal=turnAlerts();
    const send=(distance,age)=>signal("ride",earth?
      {edge:24,dir:-1,earth:{id:2,distance}}:{edge:7,dir:1,remaining:distance},age);
    for(const age of [2500,4900,NaN,-1])assert.equal(send(120,age),undefined);
    assert.equal(send(120,2499),70);
    assert.equal(send(28,3100),undefined);
    assert.deepEqual(send(23,40),[60,70,90]);
    assert.equal(send(210,3100),undefined);
    assert.equal(send(20,40),undefined);
  }
});

test("Signs and screen arrows follow the incoming road in both directions, including all-right forks",()=>{
  for(const path of publicRoads)for(const dir of [-1,1]){
    const rider={...spawn("free",dir),edge:path.id,s:dir>0?path.length-35:35};
    const a=at(rider),b=at(travel({...rider},35)),choices=junctionChoices(rider);
    const heading=(p,q)=>Math.atan2(q.z-p.z,q.x-p.x);
    for(const [i,c] of choices.entries()){
      const end=at(travel({...rider,pick:c.pick},90));
      const delta=heading(b,end)-heading(a,b);
      assert(Math.abs(c.bearing-Math.atan2(Math.sin(delta),Math.cos(delta)))<1e-7);
      assert.equal(turnBearing({...rider,s:0},c.pick),c.bearing);
      assert.equal(c.hint,turnHint(c.angle));
      assert(c.bearing*c.angle>=0);
      if(i)assert(c.angle-choices[i-1].angle>.38);
    }
    assert.deepEqual(turnAngles(choices.map(c=>c.bearing).reverse()).reverse(),choices.map(c=>c.angle));
    if(choices.length===4)assert.equal(junctionChoices({...rider,paths:3}).some(c=>c.pick===3),false);
  }
  const allRight=junctionChoices({...state(),edge:23,dir:1,volcano:false});
  assert(allRight.every(c=>c.angle>0));
  const island=turnBearing({edge:7,dir:1},3);
  assert(island<-.55&&island>-Math.PI/2,"a clear left turn without doubling back");
});

test("Elevation preview separates climbing metres and reports the steepest 100 m",()=>{
  const points=Array.from({length:41},(_,i)=>[0,i*25,i<10?0:i<=14?(i-10)*2:i>30?38-i:8]);
  assert.deepEqual(roadPreview(points),{rise:8,loss:10,steepest:8,start:250,sections:[0,3.2,0,-4]});
});
