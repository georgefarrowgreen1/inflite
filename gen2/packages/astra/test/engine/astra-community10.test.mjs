import test from "node:test";
import assert from "node:assert/strict";
import {spawn,travel,roadGap,outfit} from "../../engine/alpine-course.js";
import {regular,departure,encounterBook,reactionsOnRoad,scheduledGesture} from "../../engine/astra-regulars.js";
import {livingRoads,beginAttempt,raceStep,raceResult,field,finishField,virtualStandings,recordRace,trackAttempt} from "../../engine/astra-expeditions.js";
import {clubLine,pickLine,virtualPosition} from "../../engine/astra-racing.js";

const epoch=1800000000;
const rider=()=>({...spawn("free"),s:510,speed:8,metres:0,seconds:0,lane:1.41,conditions:{}});
const race=(format,name="lake")=>{
  const r={...spawn(name),seconds:0,metres:0,lane:1.41,conditions:{},virtualFormat:format};
  r.attempt=beginAttempt(r);
  return r;
};

test("Recurring shifts preserve all existing identities and give each district a bounded daily roster",()=>{
  const names=new Set(),sessions=new Set();
  for(let i=0;i<256;i++){
    const ids=new Set();
    for(let shift=0;shift<8;shift++){
      const r=departure(i,5*86400+10800*shift);
      assert.equal(r.home,regular(i).home);
      assert.equal(r.preference,i%8);
      assert.deepEqual(outfit(r.outfit),r.outfit);
      assert(Math.abs(r.form)<=.11);
      names.add(r.label);sessions.add(r.session);ids.add(r.regularId);
    }
    assert.equal(ids.size,8);
    assert(ids.has(i));
  }
  assert.equal(names.size,2048);
  assert.equal(sessions.size,3);
  const first=departure(6,epoch),next=departure(6,epoch+7*86400);
  assert.equal(first.regularId,next.regularId);
  assert.notEqual(first.form,next.form);
});

test("A familiar rider remembers sharing a wheel, without retaining names, location or power",()=>{
  const book=encounterBook();
  const r={ambient:true,regularId:2047,label:"Test rider",pwr:310,joined:true};
  book.meet(r);book.meet({...r,regularId:2048});book.meet({...r,ambient:false});
  const saved=book.snapshot();
  assert.equal(saved.length,1);
  assert.equal(saved[0].length,4);
  assert(saved[0].every(Number.isSafeInteger));
  const next=encounterBook(saved);
  const stranger={...rider(),...r,dir:-1,angle:5,personality:"Steady"},friend={...stranger,familiar:!!next.read(r).together};
  for(const other of [stranger,friend])reactionsOnRoad(other,rider(),{grade:0,bend:0},22,.1,2);
  assert.equal(friend.gesture,"wave");assert.notEqual(stranger.gesture,"wave");
});

test("A club rotation requires an actual pass, an elbow signal and a returning wheel",()=>{
  const st=rider(),group=livingRoads(st,"regular",{seed:5,epoch});
  assert(group.join("0-0"));
  assert.equal(group.turn("peel"),false);
  assert(group.turn("pull"));
  st.lane=clubLine(st,group.shelter,group.nearby,"pull");
  assert(st.lane>=.5);
  assert.equal(group.rotation.seconds,0);
  function tick(){
    const prior={...st};
    travel(st,st.speed*.1);
    const expected=structuredClone(st);
    group.step(.1,prior);
    assert.deepEqual(st,expected);
  }
  for(let i=0;i<120&&group.rotation.seconds<1;i++)tick();
  assert.equal(group.rotation.state,"lead");
  assert(group.shelter.every(r=>roadGap(st,r)<0));
  assert(group.turn("peel"));
  assert.equal(group.rotation.pulls,0);
  st.speed=3;
  for(let i=0;i<120&&!group.rotation.pulls;i++)tick();
  assert.equal(group.rotation.state,"drop");
  assert.equal(group.rotation.pulls,1);
  assert(group.shelter.some(r=>roadGap(st,r)>1.9));
  assert(group.turn("wheel"));
  group.leave();
  assert.equal(group.rotation,null);
  assert(!group.turn("pull"));
  const leader={...rider(),elbow:.5,glance:.6,angle:3};
  scheduledGesture(leader,{grade:0,bend:0},52);
  assert.equal(leader.gesture,"peel");assert.equal(leader.gesturePhase,.5);
  leader.brake=true;scheduledGesture(leader,{grade:0,bend:0},52.1);
  assert(!leader.gesture);
});

test("A low-rate recorder cannot credit a pull by comparing against a stale front wheel",()=>{
  const me=rider(),clock=rider();
  const a=livingRoads(me,"quiet",{seed:42,epoch});
  const b=livingRoads(clock,"quiet",{seed:42,epoch});
  for(const group of [a,b]){
    assert(group.join("0-0"));
    assert(group.turn("pull"));
  }
  for(let i=0;i<20;i++){
    // Advance the control group first, then keep both test riders half
    // a metre behind the front wheel throughout each one-second update.
    const prior={...me};
    b.step(1);
    me.s=clock.s=Math.max(...b.shelter.map(r=>r.s))-.5;
    a.step(1,prior);
    assert.equal(a.rotation.seconds,0);
    assert.equal(a.rotation.state,"advance");
  }
});

test("Only a joined club can offer shelter and a live rider can block a lane change",()=>{
  const me=rider(),wheel={...me,s:me.s+4,lane:2.7};
  const live={...me,s:me.s-.5,lane:2.2};
  assert.equal(clubLine(me,[],[wheel],"wheel"),null);
  assert.equal(clubLine(me,[wheel],[wheel],"wheel"),2.7);
  assert.equal(clubLine(me,[wheel],[wheel,live],"wheel"),null);
});

test("Shared departures and handovers are deterministic through late arrival, a changed shift and reconnect",()=>{
  let now=epoch;
  const seed=livingRoads(rider(),"quiet",{now:()=>now}).leaders[0];
  const me={...rider(),s:seed.s+4*seed.dir,dir:seed.dir,edge:seed.edge};
  const a=livingRoads(me,"quiet",{now:()=>now});
  assert(a.join(seed.club));assert(a.turn("pull"));
  const locations=field=>field.all.map(r=>[r.id,r.edge,r.s,r.speed,r.lane,r.label,r.session]);
  for(const dt of [.2,10,10800,86400]){
    now+=dt;
    a.step(.2);
    const b=livingRoads(me,"quiet",{now:()=>now});
    assert.deepEqual(locations(a),locations(b));
  }
});

test("Sprint points come from crossing order, with double points on the line and finish order as tie break",()=>{
  const me=race("points"),gates=me.attempt.gates;
  assert.equal(gates.length,3);
  assert(gates.every((g,i)=>g.name==="Sprint "+(i+1)&&g.to===me.attempt.length*(i+1)/4));
  const team=field(me,205,20);
  me.attempt.finish=900;
  me.splits={};
  for(const g of gates)me.splits[g.name]={start:60,seconds:45};
  for(const [i,r] of team.entries()){
    r.finish=899+i*2;
    r.splits={};
    for(const g of gates)r.splits[g.name]={start:95+i,seconds:25};
  }
  const rows=me.attempt.results=raceResult(me,team);
  assert.equal(rows[0].id,1);
  const scores=virtualStandings("points",rows);
  assert.equal(scores[0].id,0);
  assert.equal(scores[0].points,21);
  assert.equal(scores[1].points,19);
  assert.equal(virtualPosition(me,team),"21 pts");
  const book={};
  recordRace(book,me);
  assert.equal(book.wins,1);
  assert.deepEqual(book.virtualResults.points,{position:1,seconds:900,points:21});
  assert(book.honours.includes("Points winner"));
  const tied=[{id:0,seconds:9,lines:[1,2]},{id:1,seconds:8,lines:[2,1]}];
  assert.equal(virtualStandings("mountain",tied)[0].id,1);
  assert.equal(virtualStandings("mountain",[{id:0,seconds:8,lines:[null]}])[0].points,0);
});

test("Mountain checkpoints follow the climbs and trigger a reserve-limited summit attack",()=>{
  assert.deepEqual(race("mountain").attempt.gates,[]);
  const me=race("mountain","classics"),gates=me.attempt.gates;
  assert(gates.length>=2);
  for(const [i,g] of gates.entries()){
    assert(g.from>=0&&g.to>g.from&&g.to<=me.attempt.length);
    assert.equal(g.name,"KOM "+(i+1));
    if(i)assert(g.from>=gates[i-1].to-.001);
  }
  const fieldRows=field(me,205,20);
  for(const r of fieldRows)r.metres=gates[0].to-110;
  raceStep(fieldRows,me,.1,{},me.attempt.length);
  assert(fieldRows.some(r=>r.tactic==="Summit attack"));
  assert(fieldRows.every(r=>r.effort<=2000&&r.reserve>=0));
});

test("Team trial restricts wakes to teammates, responds to a split and scores on rider three",async()=>{
  const trial=race("team");
  const bunch=field(trial,190,20);
  const me={...trial,speed:9,s:300,metres:300};
  const a=bunch[0],b=bunch[1],rival=bunch[2];
  Object.assign(a,{s:321,metres:321,speed:9,lane:1.4});
  Object.assign(b,{s:308,metres:308,speed:9,lane:1.4});
  Object.assign(rival,{s:324,metres:324,speed:9,lane:1.4});
  assert.equal(pickLine(me,[{...rival,s:me.s+4}],"wheel"),null);
  assert.equal(pickLine(me,[b],"wheel"),b.lane);
  const frozen=structuredClone(me);
  raceStep([rival,b,a],me,.1,{},4000);
  assert.equal(a.draft,0);
  assert.equal(a.tactic,"Regroup");
  assert.deepEqual(me,frozen);
  const peers=field(trial,190,20),run=trial.attempt;
  run.length=24;
  for(let i=0;i<3;i++){
    const old=trial.s;
    travel(trial,10);trial.metres+=10;trial.seconds++;
    trackAttempt(run,trial,old,1,1,10);raceStep(peers,trial,1,{},24);
  }
  await finishField(trial,peers,()=>true);
  const ranked=virtualStandings("team",run.results);
  assert.equal(ranked.length,7);
  for(const row of ranked){
    assert.equal(row.finished,3);
    assert.equal(row.seconds,Math.max(...run.results.filter(r=>r.team===row.id).map(r=>r.seconds)));
  }
  const book={};
  recordRace(book,trial);
  assert.equal(book.virtualResults.team.position,ranked.findIndex(r=>r.id===0)+1);
  trial.attempt.assisted=true;
  const incomplete={};
  recordRace(incomplete,trial);
  assert.deepEqual(incomplete,{});
});
