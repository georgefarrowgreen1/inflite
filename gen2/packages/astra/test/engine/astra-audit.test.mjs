import test from "node:test";
import assert from "node:assert/strict";
import {rideScreen} from "../../engine/astra-club.js";
import {spawn} from "../../engine/alpine-course.js";
import {Sensors} from "../../engine/ride-recorder.js";
import {createScene} from "../../engine/alpine-scene.js";
import {clipWriter} from "../../engine/astra-tv.js";
test("Disconnect during notification setup fails pairing without a phantom heart sensor",async()=>{
  const device=new EventTarget(),ch=new EventTarget();
  device.gatt={connected:true,disconnect(){this.connected=false;},
    async connect(){return this;},async getPrimaryService(){return {getCharacteristic:async()=>ch};}};
  ch.startNotifications=async()=>{device.gatt.connected=false;device.dispatchEvent(new Event("gattserverdisconnected"));};
  const sensors=new Sensors({requestDevice:async()=>device});
  await assert.rejects(sensors.pair("heart",()=>{},()=>{}),/disconnect/i);
  assert.equal(sensors.devices.size,0);assert.equal(sensors.pending.size,0);
});

test("A failed replay encoder always releases the capture stream",t=>{
  let stopped=0;
  const before=[globalThis.document,globalThis.MediaRecorder];
  t.after(()=>{[globalThis.document,globalThis.MediaRecorder]=before;});
  globalThis.document={createElement:()=>({getContext(){},captureStream(){return {getTracks:()=>[{stop:()=>stopped++}]};}})};
  globalThis.MediaRecorder=class{static isTypeSupported(){return true;}start(){throw Error("encoder unavailable");}};
  assert.throws(()=>clipWriter(),/encoder/);assert.equal(stopped,1);
});

test("A failed offscreen worker replaces the actual visible canvas before map fallback",t=>{
  let worker,replaced=false,removed=false;
  const prior=globalThis.Worker;t.after(()=>{globalThis.Worker=prior;});
  globalThis.Worker=class{constructor(){worker=this;}terminate(){removed=true;}postMessage(){}};
  const fresh={getContext:()=>null},surface={transferControlToOffscreen:()=>({}),cloneNode:()=>fresh,replaceWith:n=>assert.equal(n,fresh)};
  const scene=createScene(surface,null,next=>{replaced=next===fresh;});
  worker.onerror();
  assert.throws(()=>scene.render());
  assert(removed&&replaced);
  scene.destroy();
});
