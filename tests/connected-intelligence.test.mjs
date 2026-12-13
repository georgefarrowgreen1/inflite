import test from 'node:test';
import assert from 'node:assert/strict';
import {interpretSearch} from '../today/public/roof/search-intent.js';
import {createQuery} from '../today/public/roof/search-render.js';
import {applyLabels,candidates,classify,extracts,highlights,mentionedDay,rangeFor,recommendations,rideDates,suggestedDay,suggestedTime} from '../today/public/roof/connected-model.js';
import {reviewLines} from '../today/public/hive/roof/local-specialists.js';
import {dayItems} from '../today/public/hive/roof/day-insights.js';

test('search recognises InFlite scopes without changing ordinary text',()=>{
  assert.deepEqual(interpretSearch('Find my unread mail from Alex Morris with PDFs'),{app:'mail',q:'is:unread from:"Alex Morris" has:pdf'});
  assert.deepEqual(interpretSearch('show me notes about club rides'),{app:'notes',q:'club rides'});
  assert.deepEqual(interpretSearch('PDFs'),{app:'files',q:'.pdf'});
  assert.deepEqual(interpretSearch('family in Chats'),{app:'chats',q:'family'});
  assert.deepEqual(interpretSearch('What’s on my calendar tomorrow?',new Date(2026,11,31)).range.fromDate,'2027-01-01');
  assert.equal(interpretSearch('What is the weather tomorrow?'),null);
  assert.equal(interpretSearch('Search for Sam'),null);
  assert.equal(interpretSearch('constructor: family'),null);
});

test('scoped queries stay with a single provider even if that app is missing', async()=>{
  const calls=[];
  const provider=id=>({id,search(q,lease){calls.push({id,q,range:lease.range});return []}});
  const others=[provider('discover-chats'),provider('document-contents')];
  const make=extra=>createQuery({},()=>true,[...others,...extra]);
  await make([])('mail from someone@example.test',()=>{});
  assert.deepEqual(calls,[]);
  const ask=make([provider('discover-mail'),provider('discover-calendar')]);
  await ask('unread emails from someone@example.test',()=>{});
  assert.deepEqual(calls,[{id:'discover-mail',q:'is:unread from:"someone@example.test"',range:undefined}]);
  await ask('meetings next week',()=>{});
  assert.equal(calls.length,2);
  assert.equal(calls[1].id,'discover-calendar');
  const {from,to}=calls[1].range;
  assert.equal(new Date(from).getDay(),1);
  assert.equal(new Date(to).getDay(),1);
  assert.equal(new Date(from).getHours(),0);
  assert.ok(to>from);
});

test('a short invitation stays a question and the summary can only select the original words',()=>{
  const rows=[{text:"I’ll send the quote on Friday. Can you check the invoice by 15:00?"},{text:'Ride on Saturday?'},{text:'Hello again.'}];
  const items=extracts(rows);
  assert.deepEqual(items.map(i=>[i.index,i.kind,i.when]),[[0,'Commitment','on Friday'],[0,'Follow-up','by 15:00'],[1,'Follow-up','on Saturday']]);
  const lines=candidates(rows);
  for(const choice of ['BAC','ZZZ','send()','Pat promised to ride','',null]){
    const result=highlights(lines,choice);
    assert.equal(result.length,3);
    assert.ok(result.every(v=>rows[v.index].text.includes(v.line)));
    assert.ok(result.some(v=>v.line==='Ride on Saturday?'));
  }
  assert.equal(extracts([{text:'Can we agree a time?'}])[0].when,'');
  const long=candidates(Array(8).fill({text:('A'.repeat(370)+'. ').repeat(3)}));
  assert.ok(long.map(v=>v.line).join('\n').length<=1200);
  assert.equal(new Set(long.map(v=>v.index)).size,8);
});

test('only known topic labels and bounded embedding results can affect a grouping',async()=>{
  assert.deepEqual(['Annual_Report','train-ticket.pdf','Invoice 17','afternoon.gpx','my diary','Misc'].map(classify),['Work','Travel','Money','Fitness','Personal','Other']);
  const items=[{title:'a'},{title:'b'}];
  assert.equal(applyLabels(items,'A; send'),null);
  assert.equal(applyLabels(items,'FFF'),null);
  assert.deepEqual(applyLabels(items,'EC').map(item=>item.category),['Personal','Money']);
  assert.deepEqual(items,[{title:'a'},{title:'b'}]);
  const embed=async name=>name.startsWith('Bills')||name==='payday'?[1,0]:[0,1];
  assert.equal(await reviewLines('topics','payday\nuncertain',embed),'CF');
  await assert.rejects(reviewLines('send','do this',embed),/invalid/);
  await assert.rejects(reviewLines('digest',Array(13).fill('x').join('\n'),embed),/invalid/);
});

test('date suggestions respect local calendar days and leave missing times empty',()=>{
  const now=new Date(2026,10,10,22,49);
  assert.equal(rideDates(now).length,7);
  assert.equal(suggestedDay('Ride on Saturday?',now),'2026-11-14');
  assert.equal(mentionedDay('Coffee 13 November?',now),'2026-11-13');
  assert.equal(mentionedDay('Coffee 21 November?',now),undefined);
  assert.equal(suggestedDay('Ride 21 November?',now),'','an unsupported date cannot silently become tomorrow');
  assert.equal(mentionedDay('Coffee soon?',now),undefined);
  assert.equal(suggestedTime('tomorrow at 2:15 pm'),'14:15');
  assert.equal(suggestedTime('at 12am'),'00:00');
  assert.equal(suggestedTime('next Friday at 2'),'');
  assert.equal(suggestedTime('25:00'),'');
  assert.equal(suggestedDay('tomorrow',new Date(2026,11,31,23,59)),'2027-01-01');
  const before=process.env.TZ;
  try {
    process.env.TZ='Europe/London';
    for(const [date,h] of [['2026-03-29',23],['2026-10-25',25]]){
      const range=rangeFor(date);
      assert.equal(range.to-range.from,h*3600000);
      assert.equal(new Date(range.to).getHours(),0);
    }
  } finally { if(before)process.env.TZ=before;else delete process.env.TZ; }
});

test('the brief drops resolved follow-ups and keeps ride intensity attached to the right day',()=>{
  const day='2026-11-10',range=rangeFor(day);
  const fit={state:'ready',kind:'session',sport:'ride',day,hard:true,session:{name:'Hills',secs:3600}};
  assert.match(recommendations(fit,day),/Hard session.*Hills.*60 min/);
  assert.doesNotMatch(recommendations(fit,'2026-11-11'),/Hills/);
  assert.match(recommendations({...fit,trend:{high:true,rising:true}},day),/recovery/);
  const data={range,mail:{items:[{id:'mail-a',title:'Invoice'}]},chatUnread:2,reminders:{items:[{title:'Pay',dueAt:range.from+1500}]}};
  assert.deepEqual(dayItems(data,null,range.from).map(i=>i.app),['reminders','mail','chats']);
  assert.deepEqual(dayItems({range,chatUnread:0,mail:{items:[]},reminders:{items:[]}},null,range.from),[]);
});
