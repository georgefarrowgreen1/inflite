import test from "node:test";
import assert from "node:assert/strict";
import {nextRegroup} from "../../engine/astra-club.js";
import {installCourse,spawn,travel,roads,publicRoads} from "../../engine/alpine-course.js";
import {cafes} from "../../engine/alpine-land.js";
import {summitCourse} from "../../engine/astra-expeditions.js";
test("Rolling regroup follows the selected road and direction without moving the rider",()=>{
  const st={...spawn("free"),speed:10,lane:1.7,pick:1},before={...st};
  assert.equal(nextRegroup(st).name,"Harbour Café");
  assert.deepEqual(st,before);
  const past=travel({...st},40);
  assert.equal(nextRegroup(past,-7),undefined);
  assert.equal(nextRegroup({...past,dir:-1}).point,-7);
  assert.equal(nextRegroup({...past,tt:true}),undefined);
  const hill=spawn("serra"),peak=nextRegroup(hill);
  assert.equal(peak.point,12);
  assert.equal(peak.distance,roads[12].climb);
  // The café and the summit share this road. Whichever comes first wins.
  const pass={...hill,edge:30,s:15500};
  assert.equal(nextRegroup(pass).point,-30);
  assert.equal(nextRegroup({...pass,s:16400}).point,30);
  assert.equal(nextRegroup({...pass,s:16400,dir:-1}).point,-30);
  const fork={...hill,edge:11,s:roads[11].length-200,pick:1};
  assert.ok(Math.abs(nextRegroup(fork,12).distance-peak.distance-200)<.001);
  assert.equal(nextRegroup({...fork,pick:0},12),undefined);
});

test("Only official summit courses have a rolling regroup on the imported road",t=>{
  t.after(()=>installCourse(null));
  const source=summitCourse(1);
  installCourse(source);
  const st=spawn("imported");
  assert.equal(nextRegroup(st).point,24);
  assert.equal(nextRegroup({...st,dir:-1}),undefined);
  installCourse({...source,code:"f".repeat(32)});
  assert.equal(nextRegroup(st),undefined);
});
