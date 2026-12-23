import test from "node:test";
import assert from "node:assert/strict";
import {continentRegions,continentRoutes,continentCourse,grandCrossing,summitsTour,verifyContinent} from "../../engine/astra-continent.js";
import {installCourse,IMPORTED,spawn,travel,earthJunction,applyEarthChoice,at,fork} from "../../engine/alpine-course.js";
import {earthLabels} from "../../engine/astra-earth-data.js";
import {rideScreen} from "../../engine/astra-club.js";
const near=(a,b)=>assert(Math.abs(a-b)<.01,a+" vs "+b);
const plans=new Map(continentRoutes.map(r=>[r.id,r]));

test("48 independent roads meet at exact capitals, with two unbroken transcontinental tours",t=>{
  t.after(()=>installCourse(null));
  const hubs=new Map(),peaks=new Map(),places=new Set();
  let total=0,grand=0,segments=0;
  function register(town,p){
    if(hubs.has(town))assert.deepEqual(p,hubs.get(town));
    hubs.set(town,p);
  }
  for(const r of continentRoutes.filter(r=>r.sections.length===1)){
    const course=continentCourse(r.id);
    assert(verifyContinent(course));
    register(r.from,course.line[0]);register(r.to,course.line.at(-1));
    const g=installCourse(course);
    assert.equal(g.id,IMPORTED);
    near(g.length,r.length);near(g.gain,r.gain);near(g.peak,r.peak);
    assert(g.up<.15&&g.down<.15,r.id);
    assert(g.points.every((p,j)=>Number.isFinite(p.bend)&&(!j||Math.abs(p.s-g.points[j-1].s-5)<.08)),r.id);
    total+=g.length;segments++;
    if(grandCrossing.includes(r.id))grand+=g.length;
    for(const p of course.continent.towns)places.add(p.name);
    for(const p of course.continent.climbs){
      assert.equal(p.region,r.region);
      const pos=at({edge:IMPORTED,s:p.s,dir:1});
      // The five-metre stationing rounds the inside of bends slightly.
      assert(Math.hypot(pos.x-p.x,pos.z-p.z)<1);
      near(pos.y,p.y);
      peaks.set(p.name,p);
    }
  }
  assert.equal(hubs.size,16);assert.equal(segments,48);
  assert(total>2500000);near(grand,850000);
  assert(places.size>=80);assert(peaks.size>=100);
  assert([...peaks.values()].filter(p=>p.y>=2000).length>=25);
  assert.equal(peaks.get("Mont Éternel").s,42000);near(peaks.get("Mont Éternel").y,3450);
  assert(plans.get("lowlands-coast").gain<20);
  for(const tour of [grandCrossing,summitsTour]){
    assert.equal(new Set(tour).size,16);
    tour.forEach((id,i)=>assert.equal(plans.get(id).to,plans.get(tour[(i+1)%16]).from));
  }
});

test("Circuits and long traverses keep their profile, public identity and real road samples",t=>{
  t.after(()=>installCourse(null));
  for(const id of ["eternel-ridge","aurelia-bay","lua-treble-1","dolomira-quad-2"]){
    const r=plans.get(id),course=continentCourse(id),g=installCourse(course);
    near(g.length,r.length);near(g.gain,r.gain);near(g.peak,r.peak);
    assert(g.points.every(p=>Number.isFinite(p.bend)&&Math.abs(p.grade)<.15));
    const st=spawn("imported");
    travel(st,g.length+10);
    assert.equal(st.dir,r.loop?1:-1);
    near(st.s,r.loop?10:g.length-10);
  }
  const r=continentCourse("aurelia-coast");
  const clone=structuredClone(r);
  assert(verifyContinent(clone));assert(verifyContinent(clone));
  assert(!verifyContinent({...r,code:"0000"}));
  assert(!verifyContinent({...r,place:[0,0]}));
  const spoof=structuredClone(r);
  spoof.line[24][0]++;
  assert(!verifyContinent(spoof));
  delete spoof.line[24];
  assert(!verifyContinent(spoof));
});
