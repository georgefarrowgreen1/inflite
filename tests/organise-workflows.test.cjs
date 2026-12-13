const {test}=require('node:test');
const assert=require('node:assert/strict');
const model=import('../today/public/organise/model.js');
const day='2032-03-28';
const time=hhmm=>Date.parse(day+'T'+hhmm+':00');
const event=(id,start,end)=>({id,start:time(start),end:time(end)});

test('Calendar month navigation clamps the selected date, including leap day and year boundaries',async()=>{
 const {monthStep}=await model;
 assert.equal(monthStep('2028-01-31',1),'2028-02-29');
 assert.equal(monthStep('2029-03-31',-1),'2029-02-28');
 assert.equal(monthStep('2029-12-25',1),'2030-01-25');
 assert.equal(monthStep('2030-01-03',-1),'2029-12-03');
});
test('Calendar detects nested events, respects adjacent endpoints and ignores reminders and all-day entries',async()=>{
 const {overlappingEvents,timeOptions}=await model;
 const events=[
  event('next','12:00','12:01'),event('long','08:00','12:00'),event('other','11:00','11:30'),
  event('short','09:30','10:00'),{...event('reminder','12:30','12:31'),source:{app:'reminders'}},
  {...event('holiday','10:00','17:00'),allDay:true},{...event('arrival','14:30','15:00'),source:{app:'chats'}},
  {...event('ride','15:00','16:00'),source:{app:'fitness'}},
 ];
 assert.deepEqual([...overlappingEvents(events)].sort(),['long','other','short']);
 const slots=timeOptions(events,day,90,time('07:00'));
 assert.deepEqual(slots.map(v=>v.start),[time('12:15'),time('16:00')]);
 assert.ok(slots.every(v=>v.end-v.start===90*60000));
 assert.equal(events[0].id,'next');
});
test('Calendar rounds ahead in local time and rejects unsupported durations or invalid dates',async()=>{
 const {timeOptions}=await model;
 assert.equal(timeOptions([],day,30,time('09:01'))[0].start,time('09:15'));
 assert.deepEqual(timeOptions([],day,60,time('17:01')),[]);
 assert.deepEqual(timeOptions([],day,90,time('16:30')),[{start:time('16:30'),end:time('18:00')}]);
 assert.deepEqual(timeOptions([],day,15,time('08:00')),[]);
 assert.deepEqual(timeOptions([],'2032-02-31',60,0),[]);
 assert.deepEqual(timeOptions([{start:time('08:00')-86400000,end:time('18:00')}],day,30,0),[]);
});
test('Calendar projects unsaved date edits onto their new day without overwriting saved times',async()=>{
 const {calendarDraft,overlaps}=await model;
 const original={formDraft:true,start:time('08:00'),end:time('09:00'),startLocal:'2032-03-29T13:00',endLocal:'2032-03-29T14:00'};
 const projected=calendarDraft(original);
 assert.equal(overlaps(projected,'2032-03-29','2032-03-30'),true);
 assert.equal(overlaps(projected,day,'2032-03-29'),false);
 assert.equal(original.start,time('08:00'));
 assert.equal(calendarDraft({formDraft:true,allDay:true,firstDay:day,lastDay:'2032-03-30'}).endDate,'2032-03-31');
});
test('People matches exact shared details without treating a name, a short number or a Chat-only row as a duplicate',async()=>{
 const {matchingContacts}=await model;
 const people=[
  {id:1,title:'Alex',email:'Alex@Example.test',phone:'0012'},
  {id:2,title:'Chris',email:' alex@example.test ',phone:'+44 7700 900100'},
  {id:3,phone:'+44(7700)-900100'},
  {id:4,title:'Alex',phone:'0012'},{id:5,email:'alex@example.test',chatOnly:true},
  {id:6,title:'Alex',email:'alex+work@example.test'}, {id:7,phone:'07700900100'},
 ];
 const matched=matchingContacts(people);
 assert.deepEqual([...matched.keys()].sort(),[1,2,3]);
 assert.deepEqual([...matched.get(2)],[' alex@example.test ','+44 7700 900100']);
});
test('Notes progress uses the editable list ahead of an old summary',async()=>{
 const {checklistState}=await model;
 assert.equal(checklistState({doneCount:2,checkCount:3}).remaining,1);
 assert.equal(checklistState({doneCount:2,checkCount:3,checklist:[]}).total,0);
 assert.deepEqual(checklistState({checklist:[{done:true},{done:false}]}),{total:2,done:1,remaining:1});
});
