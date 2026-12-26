import test from "node:test";
import assert from "node:assert/strict";
import {packetRiders,forecast,riderMotion,spawn,travel,roadGap,roads,installCourse,paceGroup} from "../../engine/alpine-course.js";
import {beginAttempt,field,raceStep,trackAttempt,finishField,scoreRide,summitCourse,standings,stages,splits} from "../../engine/astra-expeditions.js";
import {rideScreen} from "../../engine/astra-club.js";
import {Sensors,Trainer,zeroOffset} from "../../engine/ride-recorder.js";
import {attachBluetooth} from "./mac/bluetooth.js";
import {framePacer} from "../../engine/alpine-scene.js";
test("Delayed duplicate packets, stale targets and lane corrections are smooth at 60 and 120 Hz",()=>{
  const row={...spawn("lake"),id:"abc",name:"Alex",updated:2000,lane:.4,speed:10,pick:0};
  const batch=packetRiders([row],[],2050,100,100);
  assert.equal(batch[0].received,0);
  assert.equal(packetRiders([row],batch,2400,1600,200)[0].received,0);
  assert.equal(packetRiders([{...row,updated:1000}],batch,2550,700,100)[0],batch[0]);
  assert.equal(forecast(batch[0],7000).s,40);
  assert.equal(forecast(batch[0],7000).speed,0);
  for(const fps of [60,120]){
    const follow=riderMotion();
    let old=follow(batch,0)[0];
    for(let i=1;i<=fps*5;i++){
      const now=i*1000/fps,ds=i>=fps?8:0;
      const target={...batch[0],s:.01*now+ds,lane:ds?2.9:.4};
      const next=follow([target],now)[0];
      assert(next.s>=old.s&&next.s-old.s<19/fps);
      assert(Math.abs(next.lane-old.lane)<1.66/fps);
      assert(Math.abs(next.speed-old.speed)<9.01/fps);
      old=next;
    }
    assert(Math.abs(old.s-58)<.08);
    assert(Math.abs(old.lane-2.9)<.02);
    assert.equal(follow([],5100).length,0);
  }
});
test("Pacer identities and motion continue through a switched junction",()=>{
  const st={...spawn("lake"),pick:2,lane:.8,id:"pacer",speed:8,s:roads[0].length-.08};
  const move=riderMotion(),p=move([st],0)[0];
  const target=travel({...st},2.8);
  const q=move([target],17)[0];
  assert.equal(q.edge,17);assert(roadGap(p,q)<.15);
  assert.equal(q.name,"lake");
  const a=paceGroup({...st,attempt:{trace:[[0,0]]}},10);
  assert.equal(new Set(a.map(r=>r.id)).size,a.length);
  assert(a.every(r=>!r.attempt));
});

test("A personal route shares relative geometry, without a GPX, coordinate or file name",t=>{
  t.after(()=>installCourse(null));
  installCourse({...summitCourse(8),name:"Private location",place:[51,1],key:undefined});
  const data=rideScreen({...spawn("imported"),seconds:10,metres:88},{},{turns:false,sim:true,watts:145,social:false});
  assert.equal(data.ahead.length,41);assert(!("s" in data));
  assert(!JSON.stringify(data).includes("Private"));assert.equal(data.pwr,145);
  assert.equal(data.ahead[0][2],0);
});
test("Solo TT disables drafting, finish timing and split clocks interpolate within a tick",async()=>{
  const st={...spawn("lake"),seconds:0,lane:1.4,metres:0,tt:true,stage:2,strength:190};
  const run=st.attempt=beginAttempt(st);
  const peers=field(st,190,20);
  run.length=24;
  for(let j=0;j<3;j++){
    const old=st.s;travel(st,10);st.seconds++;st.metres+=10;
    trackAttempt(run,st,old,1,1,10);raceStep(peers,st,1,{},24);
  }
  assert.equal(run.finish,2.4);assert(peers.every(r=>r.draft===0));
  assert(peers.some(r=>!r.finish));
  await finishField(st,peers,()=>true);
  assert.equal(run.results.length,21);assert.equal(run.results[0].name,"You");
  assert(run.results.every(r=>r.seconds>0));
  const r={metres:16};splits(r,[{from:10,to:15,name:"Sprint"}],10,10,1);
  assert.equal(r.splits.Sprint.seconds,.5);
});
test("Grand Tour persists five stages and classification jerseys, with no credit for incomplete rides",()=>{
  let book;
  for(const [stage,[key]] of stages.entries()){
    const results=Array.from({length:21},(_,id)=>({id,team:Math.floor(id/3),name:"R"+id,seconds:1200+id,kom:100+id,sprint:30+id}));
    const st={metres:12000,ascent:410,strength:200,stage,attempt:{valid:true,roads:[],peaks:[],finish:1200,key,trace:[],results}};
    book=scoreRide(book,st);
    assert.equal(book.tour.length,stage+1);
    book=JSON.parse(JSON.stringify(book));
  }
  assert.equal(book.wins,5);assert.equal(book.gain,2050);assert(book.rating>1000);
  const table=standings(book.tour);
  assert.equal(table.clubs[0].seconds,12005);assert.equal(table.leaders.gc.id,0);
  assert(book.honours.includes("Grand Tour champion"));assert(book.honours.includes("Lime jersey"));
  assert(!scoreRide(null,{metres:1,ascent:0,stage:0,attempt:{roads:[],peaks:[],key:"rivieraBay"}}).tour);
});
test("Calibration requires FTMS responses and a final device success indication",async()=>{
  const point=new EventTarget(),spin=new EventTarget(),commands=[],messages=[];
  const notify=(t,...bytes)=>{t.value=new DataView(Uint8Array.from(bytes).buffer);t.dispatchEvent(new Event("characteristicvaluechanged"));};
  point.writeValueWithResponse=bytes=>{
    commands.push([...bytes]);notify(point,128,bytes[0],1,196,9,184,11);
  };
  const trainer=new Trainer(point,{},()=>{});trainer.spin=spin;
  trainer.calibrate(message=>messages.push(message));
  await trainer.queue;
  assert.deepEqual(commands,[[0],[19,1]]);assert.match(messages.at(-1),/25–30 km/);
  notify(spin,20,4);assert.match(messages.at(-1),/coast/);
  notify(spin,20,2);await trainer.queue;
  assert.match(messages.at(-1),/confirmed/);assert.deepEqual(commands.at(-1),[8,1]);
  trainer.disconnect();
});

test("Fractional refresh intervals retain the selected frame rate without catch-up bursts",()=>{
  for(const hz of [60,90,120,144,165,240]){
    for(const target of [0,60,90,120,144,165,240]){
      const present=framePacer(target);
      let count=0;
      for(let i=0;i<10*hz;i++)if(present(i*1000/hz))count++;
      assert(Math.abs(count-10*Math.min(hz,target||hz))<=1,hz+" to "+target+" got "+count);
      assert(present(30000));
      if(target)assert(!present(30001));
    }
  }
});
test("A combo trainer can share the Mac connection across FTMS and cycling power roles",async t=>{
  const calls=[],id="combo-trainer";
  const original=globalThis.window;
  globalThis.window={};
  const before=Object.getOwnPropertyDescriptor(globalThis,"navigator");
  Object.defineProperty(globalThis,"navigator",{configurable:true,value:{}});
  t.after(()=>{
    if(before)Object.defineProperty(globalThis,"navigator",before);else delete globalThis.navigator;
    if(original===undefined)delete globalThis.window;else globalThis.window=original;
  });
  const bluetooth=attachBluetooth(async q=>{
    calls.push(q);
    if(["pair","reconnect"].includes(q.action))return {id,name:"Trainer"};
    if(q.action==="read")return Array(8).fill(0);
    if(q.action==="profiles")return [{uuid:0x1826,characteristics:[{uuid:0x2ad2,notify:true}]}];
    return true;
  });
  assert.equal(navigator.bluetooth,undefined);
  const sensors=new Sensors(bluetooth);
  await sensors.pair("power",assert.fail,assert.fail);
  await sensors.pair("trainer",assert.fail,assert.fail,id);
  const {device,ch}=sensors.devices.get("trainer");
  assert.equal(sensors.devices.get("power").device,device);
  const [service]=await device.gatt.getPrimaryServices();
  const [data]=await service.getCharacteristics();
  assert.equal(ch,data);
  assert(data.properties.notify);
  await device.heartbeat();
  assert.equal(calls.at(-1).service,0x1826);
  window.astraPeripheral({id,uuid:0x2ad2,bytes:[0,0,16,14]});
  window.astraPeripheral({id,uuid:0x2a63,bytes:[0,0,211,0]});
  const values=sensors.metrics(performance.now(),2105);
  assert.equal(values.pwr,211);assert.equal(values.spd,10);
  sensors.remove("trainer");
  assert.equal(calls.at(-1).action,"unsubscribe");assert(device.gatt.connected);
  sensors.close();
  assert.equal(calls.filter(q=>q.action==="disconnect").length,1);
});
test("Power meter zeroing requires a matching indication and reports the signed offset",async()=>{
  const point=new EventTarget();
  let stopped=0;
  point.startNotifications=async()=>point;
  point.stopNotifications=async()=>{stopped++;};
  const notify=bytes=>{
    point.value=new DataView(Uint8Array.from(bytes).buffer);
    point.dispatchEvent(new Event("characteristicvaluechanged"));
  };
  point.writeValueWithResponse=async bytes=>{
    assert.deepEqual([...bytes],[12]);notify([32,1,1,10,0]);notify([32,12,1,247,255]);
  };
  assert.equal(await zeroOffset(point),-9);
  point.writeValueWithResponse=async()=>notify([32,12,4]);
  await assert.rejects(zeroOffset(point),/did not confirm/);
  assert.equal(stopped,2);
});
