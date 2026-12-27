import test from "node:test";
import assert from "node:assert/strict";
import { publicRoute, quickReady, ridePreferences, validPreferences } from "../../engine/astra-identity.js";
import { setupSnapshot, roadCopy, restoreRoad } from "../../engine/astra-garage.js";
import { Sensors, readinessRows } from "../../engine/ride-recorder.js";
import { circuits, projectCourse } from "../../engine/alpine-course.js";
import { summits } from "../../engine/astra-expeditions.js";
import { continentRoutes } from "../../engine/astra-continent.js";
const display = {quality:"balanced",rate:90,density:"regular",season:"winter",lighting:"gold",sky:"snow",
  distance:1.6,height:.62,comfort:true,hud:["distance","elevation"],fps:false};
const sensors = { wheelMM:2091, terrainScale:75 };
test("A quick launch requires a recent eligible solo setup and actual power from a trusted connection", async () => {
  const data = {display,sensors,last:{route:"pass1",dir:1,name:"Col du Soleil",auto:true,at:42},onboarded:true,
    favorites:[{route:"summit1",dir:-1,name:"Col de Lumière"},{route:"imported",name:"Secret",dir:1}]};
  const storage = {async get([key,owner]) {assert.equal(key,"astra-preferences");return owner==="guest"?data:null;}};
  const {last,favorites} = await ridePreferences(storage,"guest");
  assert.deepEqual(favorites,[data.favorites[0]]);
  assert.equal((await ridePreferences(storage,"other")).last,null);
  const devices = new Map();
  const ready=(value=last,time=50)=>quickReady(value,devices,4000,time);
  assert.equal(ready(),false);
  const pwr={n:100,now:3900};
  devices.set("trainer",{values:{pwr}});
  assert.equal(ready(),true);
  for(const change of [{auto:false},{route:"private"},{at:90},{workout:"intervals"}])
    assert.equal(ready({...last,...change}),false);
  assert.equal(ready(last,8*86400000),false);
  pwr.n=0;
  assert.equal(ready(),false);
  pwr.n=250;pwr.now=1000;
  assert.equal(ready(),false);
});

test("Web reconnect uses only the approved device and never prompts when a grant is missing", async () => {
  let listed=0,opened=0;
  const approved = {id:"approved",gatt:{connect(){opened++;throw Error("Fixture paired");}, disconnect(){}}};
  const bluetooth = {requestDevice:assert.fail,async getDevices(){listed++;return [{id:"other"},approved];}};
  const links = new Sensors(bluetooth,true);
  const pair = id=>links.pair("heart",assert.fail,assert.fail,id);
  await assert.rejects(pair("revoked"),/Pair this sensor/);
  await assert.rejects(pair("approved"),/Fixture paired/);
  delete bluetooth.getDevices;
  await assert.rejects(pair("approved"),/Pair this sensor/);
  assert.equal(listed,2);
  assert.equal(opened,1);
  assert.equal(links.pending.size,0);
});
