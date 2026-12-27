import test from "node:test";
import assert from "node:assert/strict";
import {rideStream} from "../../engine/astra-club.js";
import {riderTimeline,spawn} from "../../engine/alpine-course.js";
const ticket="f".repeat(96);
const pose={edge:0,s:600,dir:1,speed:12,pick:0,lane:1,standing:false,sampleMs:50};

test("a dropped or stalled link cannot replay efforts or deliver late frames into a new ride",t=>{
  let now=1000,active=true;
  t.mock.method(performance,"now",()=>now);
  const sockets=[],sent=[];
  const stream=rideStream("owner",()=>active,()=>{
    const ws={readyState:1,protocol:"astra-v1",send:text=>sent.push(JSON.parse(text)),close(){this.readyState=3;}};
    sockets.push(ws);return ws;
  });
  const peer={id:"friend",name:"Test"},rider={...spawn("lake"),s:60,lane:1,pwr:307,hr:129};
  const roster=()=>stream.roster([peer],ticket,50000,50);
  assert.equal(stream.request,1);roster();
  const ws=sockets[0];ws.onopen();
  assert.equal(stream.request,2);
  stream.tick(rider,now);
  assert.deepEqual(Object.keys(sent[0]).sort(),["dir","edge","lane","pick","s","sampleMs","seq","speed","standing"]);
  now+=500;stream.tick(rider,now);
  assert.equal(sent.length,1,"no backlog before acknowledgement");
  ws.onmessage({data:JSON.stringify({ack:0,now:51400})});
  stream.tick(rider,now);
  assert.equal(sent.length,1);
  now+=2600;stream.tick(rider,now);
  assert.equal(ws.readyState,3);
  assert.equal(stream.request,undefined);
  now+=1600;assert.equal(stream.request,1);
  roster();
  assert.equal(sockets.length,2);
  ws.onmessage({data:JSON.stringify({...pose,id:peer.id,updated:now+50000})});
  assert.deepEqual(stream.poses.get(peer.id),[]);
  rider.s=134;
  stream.tick(rider,now);
  assert.deepEqual(sent.map(r=>r.s),[60,134]);
  active=false;
  stream.tick(rider,now);
  assert.equal(sockets[1].readyState,3);
  stream.close();
  assert.equal(stream.poses.size,0);
});

test("each friend's live timeline supersedes older polls, retains metadata and yields to newer polls",t=>{
  let now=1500;
  t.mock.method(performance,"now",()=>now);
  const ws={readyState:1,protocol:"astra-v1",close(){}};
  const stream=rideStream("owner",()=>true,()=>ws);
  const rows=["a","b"].map(id=>({...pose,id,s:490,received:1000,updated:11000,label:"Friend",gesture:"wave",speed:0}));
  stream.roster(rows,ticket,10000,50);
  function frame(id,s,updated=now+9950){
    ws.onmessage({data:JSON.stringify({...pose,id,s,speed:0,updated,gesture:"wait",label:"forged"})});
  }
  frame("a",501);frame("b",610);frame("unlisted",5);
  now+=500;
  frame("a",507);frame("b",611);frame("a",498,11450);
  const at=riderTimeline(rows,[],stream.poses);
  assert.deepEqual(at(1400).map(p=>p.s),[490,490]);
  assert.deepEqual(at(1800).map(p=>p.s),[501,610]);
  assert.deepEqual(at(2000).map(p=>[p.s,p.label,p.gesture]),[[507,"Friend","wave"],[611,"Friend","wave"]]);
  assert.equal(stream.poses.size,2);
  const polled={...rows[0],updated:12100,received:2100,s:509};
  stream.roster([polled],undefined,10000,50);
  assert.equal(stream.poses.has("b"),false);
  const sample=riderTimeline([polled],rows,stream.poses);
  assert.equal(sample(2000)[0].s,507);
  assert.equal(sample(2200)[0].s,509);
  stream.close();
});
