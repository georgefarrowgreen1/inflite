import test from "node:test";
import assert from "node:assert/strict";
import {astraCourses} from "../../rules/courses.js";
import {summits,summitCourse,ghostAt,scoreRide,beginAttempt,trackAttempt,field,raceStep} from "../../engine/astra-expeditions.js";
import {courseList,distanceOf} from "../../engine/astra-deck.js";
import {teamTimes} from "../../engine/astra-club.js";
import {relayStart} from "../../engine/astra-racing.js";
import {director,highlights} from "../../engine/astra-tv.js";
import {installCourse,spawn,travel,pedalStroke,advance,riderPhysics} from "../../engine/alpine-course.js";

test("Five calibrated climbs, full-course medals and replayable personal bests",t=>{
  t.after(()=>installCourse(null));
  assert.deepEqual(Object.fromEntries(courseList().map(([id])=>[id,Math.round(distanceOf(id))])),astraCourses);
  for(const [i,s] of summits.entries()){
    const r=installCourse(summitCourse(i));
    assert(Math.abs(r.gain/r.length-s.grade)<.00001);
    assert.equal(Math.round(r.peak),s.peak);
    assert.equal(Math.round(r.length),s.length);
    const st=spawn("imported");st.attempt=beginAttempt(st);st.metres=0;
    for(let k=0;k<s.length;k+=40){
      const old=st.s;st.metres+=40;travel(st,40);
      trackAttempt(st.attempt,st,old,1,4,40);
    }
    const book=scoreRide(null,st);
    assert.equal(book.records[s.key].seconds,s.length/10);
    assert.deepEqual(book.peaks,[s.key]);
    const rival=ghostAt(book.records[s.key].trace,111,spawn("imported"),"PB");
    assert.equal(rival.s,1110);
    assert.equal(beginAttempt(travel(spawn("imported"),1)).valid,false);
  }
});
test("A full Monte Astra effort crosses the summit, turns downhill and keeps the finish time",t=>{
  t.after(()=>installCourse(null));
  const road=installCourse(summitCourse(0)),st={...spawn("imported"),metres:0,seconds:0,lane:.7};
  st.attempt=beginAttempt(st);
  const rider=riderPhysics(72,176,"hoods",8,{ftp:260});
  let finish;
  for(let i=0;i<5000;i++){
    const old=st.s,dir=st.dir;
    const metres=advance(st,3,{pwr:dir>0?240:75},rider,0,{wind:14,dir:20,temp:6});
    st.metres+=metres;st.seconds+=3;
    trackAttempt(st.attempt,st,old,dir,3,metres);
    assert(Number.isFinite(st.speed)&&st.speed>=0);
    if(st.dir<0)finish??=st.attempt.finish;
    if(st.metres>road.length*1.85)break;
  }
  assert(finish>3600);assert.equal(st.attempt.finish,finish);
  assert(st.metres>road.length*1.85);
  assert.deepEqual(st.attempt.peaks,["summit0"]);
  assert(st.attempt.trace.every(([time],i,list)=>!i||time>list[i-1][0]));
});
test("Shifts settle while coasting, highlights merge and the director recognises a breakaway",()=>{
  const pose={angle:0,rpm:80,spin:0,tuck:0,stand:0};
  pedalStroke(pose,.1,6,0,80);
  const gear=pose.gear;
  pedalStroke(pose,.1,9,0,80);
  assert(pose.gear>gear&&pose.shift>.9);
  pedalStroke(pose,1,10,0,0,false);
  assert(pose.shift<.001);
  const leader={...travel(spawn("lake"),31),speed:11,label:"Rae"};
  const shot=director(spawn("lake"),[leader],9);
  assert.equal(shot.leader,leader);assert.equal(shot.camera,"heli");
  assert.deepEqual(highlights([[0,0,0,1,2],[20,0,120,1,6]]),[[0,20]]);
  const reel=highlights([[0,0,0,1,2],[32,0,130,1,10],[82,0,530,1,4]]);
  assert(reel.length>=2&&reel.every(([lo,hi],i)=>hi>lo&&(!i||lo>reel[i-1][1])));
});
test("The bunch splits into independent efforts and lanes over a long run",()=>{
  const s={...spawn("lake"),lane:1,seconds:0,metres:0,speed:8};
  const bunch=field(s,215,20);
  for(let i=0;i<360;i++){
    s.metres+=8;s.seconds++;travel(s,8);raceStep(bunch,s,1,{wind:25,dir:40},3300);
  }
  assert(bunch.every(r=>Number.isFinite(r.speed)&&Math.abs(r.lane)<=3.2&&r.reserve>=0));
  assert(new Set(bunch.map(r=>Math.ceil(r.metres))).size>10);
  assert(new Set(bunch.map(r=>r.role)).size===5);
});
const a="maya-internal",b="alex-internal",c="leo-internal";
