import test from "node:test";
import assert from "node:assert/strict";
import {rideScreen,clubMarkers,clubMeeting} from "../../engine/astra-club.js";
import {createPeloton} from "../../engine/astra-peloton.js";
import {spawn,roads,installCourse} from "../../engine/alpine-course.js";

const start=()=>({...spawn("free"),speed:10,metres:150,seconds:18});

test("Club suggestions predict same-way approaches, shared junctions and optional exits without changing direction",()=>{
  for(const dir of [-1,1]){
    const p={...start(),dir,edge:2,pick:0,turns:true,s:dir>0?roads[2].length-1000:1000};
    const group=(gap,speed,other={})=>({...p,s:p.s+gap*dir,speed,eta:140,...other});
    const ahead=group(200,7),behind=group(-200,14),opposite=group(10,12,{dir:-dir});
    assert.equal(clubMeeting(p,[opposite]).kind,"oncoming");
    assert.equal(clubMeeting(p,[group(34,12),ahead,behind]).kind,"near");
    assert.equal(clubMeeting(p,[opposite,ahead,behind]).kind,"overtake");
    const meet=clubMeeting(p,[ahead]);
    assert.equal(meet.kind,"catch");
    assert.equal(meet.seconds,200/3);
    assert.equal(clubMeeting(p,[group(200,7,{eta:15})]).kind,"gap");
    assert.equal(clubMeeting(p,[group(200,9)]).kind,"gap");
    const otherBranch=group(200,10,{edge:10,eta:103,pick:2,exit:"Next road"});
    assert.equal(clubMeeting(p,[otherBranch]).kind,"junction");
    assert.equal(clubMeeting(p,[{...otherBranch,eta:88}]).kind,"elsewhere");
    assert.equal(clubMeeting({...p,turns:false},[otherBranch]).kind,"elsewhere");
    assert.equal(clubMeeting({...p,speed:0},[otherBranch]).kind,"elsewhere");
    const edge=p.edge+dir+8;
    const next=group(200,4,{edge,s:dir>0?10:roads[edge].length-10,eta:300});
    assert.equal(clubMeeting(p,[next]).via,roads[edge].name);
    assert.equal(clubMeeting({...p,turns:false},[next]).kind,"elsewhere");
    assert.equal(p.pick,0);
  }
});
