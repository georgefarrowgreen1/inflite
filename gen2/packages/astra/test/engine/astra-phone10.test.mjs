import test from "node:test";
import assert from "node:assert/strict";
import {rideScreen,packScreen} from "../../engine/astra-club.js";
import {spawn} from "../../engine/alpine-course.js";
import {phoneGear} from "../../engine/ride-recorder.js";
test("A phone can shift only one step in live, owned terrain mode",()=>{
  const good={ranges:{terrain:true},active:true,owned:true,fresh:()=>true};
  const cmd={gear:6,delta:1};
  assert.equal(phoneGear("terrain",0,6,good,cmd),7);
  for(const arg of [{owned:false},{active:false},{waiting:true},{mode:"erg"},{fresh:()=>false}])
    assert.equal(phoneGear("terrain",0,6,{...good,...arg},cmd),null);
  for(const mode of ["level","erg","free"])assert.equal(phoneGear(mode,0,6,good,cmd),null);
  assert.equal(phoneGear("terrain",1,6,good,cmd),null);
  assert.equal(phoneGear("terrain",0,7,good,cmd),null);
  assert.equal(phoneGear("terrain",0,6,good,{gear:6,delta:2}),null);
});
test("Numbered race sectors keep the existing Companion vocabulary",()=>{
  for(const kind of ["Sprint","KOM"]){
    const st={metres:121,attempt:{valid:true,length:5000,gates:[{name:kind+" 2",from:200,to:400}]}};
    assert.deepEqual(packScreen(st,"race").gate,{kind,active:false,metres:79});
  }
});
