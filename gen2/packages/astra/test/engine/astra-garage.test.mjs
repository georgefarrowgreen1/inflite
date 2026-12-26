import test from "node:test";
import assert from "node:assert/strict";
import {visibleStyle} from "../../engine/astra-identity.js";
import {garageData,suggestLook} from "../../engine/astra-garage.js";
import {cafes,cafeAt} from "../../engine/alpine-land.js";
import {roads,bikes,kitSizes} from "../../engine/alpine-course.js";

test("Astra Garage reads old kits and limits stored outfits to three independent slots",()=>{
  const legacy=[6,2,3,1,0,1,0,1],style={number:413,build:1,face:2,glasses:1,beard:1,primary:"#ef8833",secondary:"#270D13"};
  const before=garageData(legacy);
  assert.deepEqual(before.kit,legacy);
  assert.equal(before.psi,0);
  assert.equal(garageData({kit:legacy,psi:700}).psi,0);
  const data=garageData({kit:legacy,slots:Array(6).fill({kit:legacy,style,psi:60}),style});
  assert.equal(data.slots.length,3);
  assert.deepEqual(data.style,style);
  data.kit[0]=9;data.style.number=13;
  assert.deepEqual(data.slots[0],{kit:legacy,style,psi:60});
  assert.deepEqual(visibleStyle({primary:"rgb(0,0,0)",secondary:"#333",build:3,beard:-1,number:1000,face:null,weight:71}),{});
});

test("One-off avatar fitting returns categorical presets without profile values",()=>{
  assert.equal(suggestLook({weight:62}),null);
  assert.deepEqual(suggestLook({heightCm:162}),{stature:1});
  assert.deepEqual(suggestLook({heightCm:176,weight:72}),{stature:0,build:0});
  assert.deepEqual(suggestLook({heightCm:185,weight:66}),{stature:2,build:1});
  assert.deepEqual(suggestLook({heightCm:180,weight:100}),{stature:0,build:2});
  assert.deepEqual(visibleStyle({weight:62,heightCm:166,age:1,stature:3,framePaint:"#abcd",
    helmetPaint:"red",geometry:1.3,bars:36,finish:-1,hairTint:8,saddle:0,hair:"1"}),{});
});
