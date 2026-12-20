const { test } = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');

function mailFixture(t) {
  const sql = new DatabaseSync(':memory:');
  const returned = [];
  const query = (text, args = []) => ({
    bind: (...values) => query(text, values),
    first: async () => sql.prepare(text).get(...args) || null,
    all: async () => {
      const results = sql.prepare(text).all(...args);
      returned.push(results.length);
      return { results };
    },
    run: async () => ({ meta: { changes: sql.prepare(text).run(...args).changes } }),
  });
  const env = { DB: { prepare: query, batch: async statements => Promise.all(statements.map(statement => statement.all())) } };
  t.after(() => sql.close());
  return { env, sql, returned };
}

test('Mail initializes each database once, retries transient failures and preserves a newer migration', async t => {
  const { ensureSchema } = await import('../email/src/db.js');
  const first = mailFixture(t), next = mailFixture(t), newer = mailFixture(t);
  await Promise.all([ensureSchema(first.env), ensureSchema(next.env)]);
  assert.equal(first.sql.prepare("SELECT v FROM meta WHERE k='schema'").get().v, '16');
  assert.equal(next.sql.prepare("SELECT v FROM meta WHERE k='schema'").get().v, '16');

  newer.sql.exec("CREATE TABLE meta (k TEXT PRIMARY KEY,v TEXT); INSERT INTO meta VALUES ('schema','17')");
  await ensureSchema(newer.env);
  assert.equal(newer.sql.prepare("SELECT v FROM meta WHERE k='schema'").get().v, '17');
  assert.equal(newer.sql.prepare("SELECT count(*) n FROM sqlite_master WHERE name='messages'").get().n, 0);

  const interrupted = mailFixture(t);
  let failed = false;
  const prepare = interrupted.env.DB.prepare;
  interrupted.env.DB.prepare = query => {
    if (!failed) { failed = true; return {first: async () => { throw Error('D1 temporarily unavailable'); }}; }
    return prepare(query);
  };
  await assert.rejects(ensureSchema(interrupted.env), /temporarily unavailable/);
  await ensureSchema(interrupted.env);
  assert.equal(interrupted.sql.prepare("SELECT v FROM meta WHERE k='schema'").get().v, '16');

  const concurrent = mailFixture(t);
  const batch = concurrent.env.DB.batch;
  concurrent.env.DB.batch = async statements => {
    const result = await batch(statements);
    concurrent.sql.exec("INSERT INTO meta(k,v) VALUES('schema','17')");
    return result;
  };
  await ensureSchema(concurrent.env);
  assert.equal(concurrent.sql.prepare("SELECT v FROM meta WHERE k='schema'").get().v, '17');
});

test('conversation lists page through equal times in activity and wake order', async t => {
  const { env, sql } = mailFixture(t);
  const { ensureSchema } = await import('../email/src/db.js');
  const { listThreads } = await import('../email/src/threads.js');
  const { searchParams } = await import('../email/src/connect.js');
  await ensureSchema(env);
  const insert = sql.prepare("INSERT INTO messages(id,folder,thread_id,date,snooze_until,subject) VALUES(?,'inbox',?,?,?,'Fixture')");
  const wake = Date.now() + 86400000;
  for (const [id, activity, delay] of [['d',10,3],['e',30,3],['b',30,2],['a',30,2],['c',20,2]]) {
    insert.run('m-'+id, id, activity, wake + delay);
  }
  const read = async (filter, before) => listThreads(env, new URL('https://mail.test/?' + searchParams({ ...filter, limit:2, before })));
  async function collect(filter) {
    const ids = [];
    let before;
    for (let n=0; n<3; n++) {
      const page = await read(filter, before);
      ids.push(...page.threads.map(row => row.id));
      if (!page.hasMore) { assert.equal(page.nextBefore, undefined); return ids; }
      assert.ok(page.nextBefore);
      before = page.nextBefore;
    }
    assert.fail('expected a final page');
  }
  assert.deepEqual(await collect({view:'later'}), ['a','b','c','d','e']);
  assert.deepEqual(await collect({q:'Fixture'}), ['a','b','e','c','d']);
  assert.deepEqual((await read({q:'Fixture'}, 30)).threads.map(row => row.id), ['c','d']);
});

test('combined Inbox searches, filters and bulk reads stay within active inbox conversations', async t => {
  const {env,sql}=mailFixture(t);
  const {ensureSchema}=await import('../email/src/db.js');
  const {listThreads,readAll}=await import('../email/src/threads.js');
  const {searchParams}=await import('../email/src/connect.js');
  await ensureSchema(env);
  const insert=sql.prepare(`INSERT INTO messages(id,thread_id,folder,subject,mailbox,date,unread)
    VALUES(?,?,?,'Weekend plans',?,50,1)`);
  for(const [key,folder] of [['a','inbox'],['b','inbox'],['c','inbox'],['later','inbox'],
    ['old','archive'],['out','sent'],['gone','trash'],['unsent','drafts']]) {
    insert.run(key,key,folder,key==='b'?'work@example.test':'home@example.test');
  }
  insert.run('reply','a','sent','work@example.test');
  insert.run('trashed','a','trash','home@example.test');
  sql.exec(`UPDATE messages SET category='updates',starred=1 WHERE id='b';
    UPDATE messages SET has_attachments=1, also_to=',other@example.test,' WHERE id='a';
    UPDATE messages SET unread=0 WHERE id='c';
    UPDATE messages SET snooze_until=4102444800000 WHERE id='later'`);
  const read=opts=>listThreads(env,new URL('https://mail.test/?'+searchParams({view:'inbox',q:'Weekend',...opts})));
  const ids=async opts=>(await read(opts)).threads.map(t=>t.id);
  const first=await read({limit:2});
  assert.deepEqual(first.threads.map(t=>t.id),['a','b']);
  assert.deepEqual(await ids({before:first.nextBefore}),['c']);
  assert.deepEqual((await read({q:''})).drafts,[]);
  assert.deepEqual(await ids({q:'Weekend in:trash'}),[]);
  assert.deepEqual(await ids({address:'work@example.test'}),['b']);
  assert.deepEqual(await ids({address:'other@example.test'}),['a']);
  assert.deepEqual(await ids({filter:'unread'}),['a','b']);
  assert.deepEqual(await ids({filter:'flagged'}),['b']);
  assert.deepEqual(await ids({filter:'attachments'}),['a']);
  assert.deepEqual(await read({count:true}),{count:3});
  assert.deepEqual(await read({count:true,view:'all',category:'people'}),{count:6});
  await readAll(env,{view:'inbox',filter:'attachments',q:'Weekend'});
  assert.deepEqual(await ids({filter:'unread'}),['b']);
  await readAll(env,{view:'inbox',q:'Weekend'});
  assert.deepEqual(await ids({filter:'unread'}),[]);
  assert.deepEqual(sql.prepare('SELECT id FROM messages WHERE unread=1 ORDER BY id').all().map(r=>r.id),
    ['gone','later','old','out','reply','trashed','unsent']);
});

test('Sent and Drafts page through their own messages, even with newer incoming replies and tied dates', async t => {
  const {env, sql, returned} = mailFixture(t);
  const {ensureSchema} = await import('../email/src/db.js');
  const {listThreads, readAll} = await import('../email/src/threads.js');
  const {searchParams} = await import('../email/src/connect.js');
  await ensureSchema(env);
  const insert = sql.prepare(`INSERT INTO messages
    (id,folder,thread_id,date,subject,mailbox,from_email,to_json,cc_json,bcc_json,unread,draft_revision)
    VALUES(?,?,?,?,?,?,?,?,?,'[{"email":"private@example.test"}]',?,'private-revision')`);
  const recipient = name => JSON.stringify([{email:name+'@example.test'}]);
  function add(id,folder,thread,date,subject,from='home') {
    const address = from+'@example.test';
    insert.run(id,folder,thread,date,subject,address,address,recipient(id),recipient('copy-'+id),+(folder==='inbox'));
  }
  add('s0','sent','a',1,'Original','work');
  add('s1','sent','a',30,'Same instant');
  add('s2','sent','a',30,'Newest');
  add('reply','inbox','a',80,'Incoming only');
  add('trash','trash','a',90,'Trashed only');
  add('other','sent','b',30,'Other');
  add('last','sent','c',29,'Last');
  add('unsent','drafts','a',99,'Unsent');
  add('copy','drafts','a',99,'Copy','work');
  add('draft','drafts',null,49,'Draft');
  sql.exec("UPDATE messages SET bumped_at=9999 WHERE id='last'");
  const read = async (view, opts={}) => listThreads(env,new URL('https://mail.test/?'+searchParams({view,...opts})));
  const first = await read('sent',{limit:1});
  assert.equal(first.nextBefore,'30:a');
  assert.deepEqual(first.drafts,[]);
  const [a] = first.threads;
  assert.deepEqual([a.latestId,a.latest.id,a.latest.folder,a.date,a.sort,a.threadDate],['s2','s2','sent',30,30,80]);
  assert.deepEqual([a.latest.to[0].email,a.latest.cc[0].email],['s2@example.test','copy-s2@example.test']);
  assert.deepEqual([a.count,a.unread,a.done],[4,1,false]);
  const second = await read('sent',{limit:2,before:first.nextBefore});
  assert.deepEqual(second.threads.map(row=>row.id),['b','c']);
  assert.equal(second.hasMore,false);
  assert.deepEqual(await read('sent',{count:1}),{count:3});
  assert.equal((await read('sent',{address:'work@example.test'})).threads[0].latestId,'s0');
  const searchPage = await read('sent',{q:'from:example',limit:1});
  assert.equal(searchPage.nextBefore,'30:a');
  assert.deepEqual((await read('sent',{q:'from:example',before:searchPage.nextBefore})).threads.map(row=>row.id),['b','c']);
  assert.deepEqual((await read('sent',{q:'in:trash'})).threads,[]);
  assert.deepEqual((await read('sent',{q:'Incoming'})).threads,[]);
  assert.deepEqual((await read('sent',{q:'Newest',address:'work@example.test'})).threads,[]);
  assert.equal((await read('sent',{q:'Original',address:'WORK@example.test'})).threads[0].latestId,'s0');
  assert.equal((await read('sent',{q:'copy-s1'})).threads[0].latestId,'s1');
  assert.deepEqual(await read('sent',{q:'to:home@example.test',count:1}),{count:0});
  const drafts = await read('drafts',{limit:1});
  assert.deepEqual(drafts.threads,[]);
  assert.equal(drafts.nextBefore,'99:copy');
  const rest = await read('drafts',{before:drafts.nextBefore});
  assert.deepEqual(rest.drafts.map(row=>row.id),['unsent','draft']);
  assert.equal(rest.hasMore,false);
  assert.deepEqual(await read('drafts',{count:1}),{count:3});
  assert.equal((await read('drafts',{q:'to:copy-copy',address:'work@example.test'})).drafts[0].id,'copy');
  assert.equal((await read('drafts',{q:'Newest'})).drafts.length,0);
  assert.doesNotMatch(JSON.stringify([first,drafts,rest]),/private@example|private-revision/);
  for (const view of ['sent','drafts']) await readAll(env,{view});
  assert.equal(sql.prepare("SELECT unread FROM messages WHERE id='reply'").get().unread,1);
  for(let i=0;i<120;i++) add('extra'+i,'sent','t'+i,20,'Extra');
  returned.length=0;
  const full = await read('sent',{limit:100});
  assert.equal(full.threads.length,100);
  assert.ok(full.hasMore);
  assert.ok(Math.max(...returned)<=102,'the Worker receives a page and narrow participant summaries');
});

test('Sent and Drafts check Mail access on every read and never allow caching', async t => {
  const {env, sql} = mailFixture(t);
  const {ensureSchema} = await import('../email/src/db.js');
  const {default:mail} = await import('../email/src/index.js');
  await ensureSchema(env);
  env.ACCOUNT_ORIGIN='https://account.inflite.ai';
  const session={signedIn:true, admin:true, passkey:true, fresh:true};
  env.APPS={fetch:async()=>Response.json(session)};
  const site='https://email.inflite.ai';
  const headers={Cookie:'account='+'a'.repeat(32),Origin:site,'X-Inflite':'1','Content-Type':'application/json'};
  for(const view of ['sent','drafts']) {
    sql.prepare('INSERT INTO messages(id,folder,thread_id,date,subject) VALUES(?,?,?,100,?)').run(view,view,view,'private-'+view);
    for(const post of [false,true]) {
      const request=()=>post
        ? new Request(site+'/api/threads/search',{method:'POST',headers,body:JSON.stringify({view,q:'private'})})
        : new Request(site+'/api/threads?view='+view,{headers});
      const response = await mail.fetch(request(),env,{});
      assert.equal(response.status,200);
      assert.match(response.headers.get('cache-control'),/no-store/);
      assert.match(await response.text(),new RegExp('private-'+view));
      for(const key of ['fresh','admin','passkey','signedIn']) {
        session[key]=false;
        const denied=await mail.fetch(request(),env,{});
        assert.equal(denied.status,401);
        assert.doesNotMatch(await denied.text(),/private-/);
        session[key]=true;
      }
    }
  }
});

test('conversation history paginates same-date messages exactly once while keeping the full count', async t => {
  const {env, sql, returned} = mailFixture(t);
  const { ensureSchema } = await import('../email/src/db.js');
  const { getThread, getThreadPage, listThreads } = await import('../email/src/threads.js');
  await ensureSchema(env);
  const insert = sql.prepare("INSERT INTO messages(id, folder, thread_id, date, subject) VALUES(?, 'inbox', 'test-thread', 1800000000000, 'Fixture')");
  for (let n = 0; n < 30; n++) insert.run('msg-' + String(n).padStart(2, '0'));
  sql.exec("UPDATE messages SET from_email='reader@example.test'; UPDATE messages SET unsub='https://example.test/' WHERE id='msg-00'");
  sql.exec("UPDATE messages SET folder='sent' WHERE id='msg-28'");
  returned.length = 0;
  const first = await getThread(env, 'test-thread', { paged: true });
  assert.equal(first.count, 30);
  assert.equal(first.canUnsub, true);
  assert.deepEqual(first.people.map(p => [p.email, !!p.me]), [['reader@example.test',false],['reader@example.test',true]]);
  assert.ok(Math.max(...returned) <= 25, 'only one page of full messages reaches the Worker');
  returned.length = 0;
  const list = await listThreads(env, new URL('https://mail.test/'));
  assert.equal(list.threads[0].latestId, 'msg-29');
  assert.deepEqual(list.threads[0].people, first.people);
  assert.ok(Math.max(...returned) <= 2, 'list lookup returns only one summary and one narrow row per distinct participant');
  assert.equal(first.messages.length, 24);
  const rest = await getThreadPage(env, 'test-thread', first.nextAfter);
  assert.equal(rest.nextAfter, null);
  assert.equal(rest.messages.length, 6);
  const full = await getThread(env, 'test-thread');
  assert.deepEqual([...first.messages, ...rest.messages], full.messages);
});

test('standalone Mail keeps typed searches, contact and address lookups out of request URLs', async () => {
  const vm = require('node:vm');
  const { readFileSync } = require('node:fs');
  const app = readFileSync(require.resolve('../email/public/app.js'),'utf8');
  // (Mail's script is a module, in parts: realApi is app.js's own, the whole of it up to its closing brace)
  const source = app.slice(app.indexOf('\nfunction realApi('), app.indexOf('\n}\n', app.indexOf('\nfunction realApi(')) + 3);
  const sent = [];
  const api = vm.runInNewContext(source + '\nrealApi()', {
    STANDALONE:true, URLSearchParams, AbortSignal,
    fetch: async (path, options) => {
      sent.push({ path, method:options.method, body:options.body && JSON.parse(options.body) });
      return Response.json({});
    },
  });
  await api.threads({q:'sensitive search',before:'10:t'});
  await api.threads({address:'one@example.test'});
  await api.count('another sensitive search');
  await api.contacts('private contact');
  await api.checkAddress('new-private-address');
  await api.threads({view:'all'});
  assert.deepEqual(sent.map(r => [r.method,r.path]), [
    ['POST','/api/threads/search'], ['POST','/api/threads/search'], ['POST','/api/threads/search'],
    ['POST','/api/contacts/find'], ['POST','/api/addresses/check'], ['GET','/api/threads?view=all'],
  ]);
  assert.deepEqual(sent.map(r => r.body), [
    {q:'sensitive search',before:'10:t'},{address:'one@example.test'},{view:'all',q:'another sensitive search',count:1},
    {q:'private contact'},{local:'new-private-address'},undefined,
  ]);
});

test('a quiet refresh that replaces the whole first page can still load the intervening mail in both clients', async () => {
  const vm = require('node:vm');
  const { readFileSync } = require('node:fs');
  const { createActions } = await import('../email/public/roof/actions.js');
  for (const standalone of [true, false]) {
    const old = [{ id:'old', date:10 }];
    const next = [{ id:'new', date:30 }];
    const ask = { view:'all' };
    let asked;
    const api = { async threads(params) {
      asked = params;
      return params.before
        ? { threads:[{ id:'intervening', date:20 }, ...old], hasMore:false }
        : { threads:next, hasMore:true, nextBefore:'30:new' };
    } };
    let load, rows;
    if (standalone) {
      const S = { threads:old, edits:0, listToken:0, hasMore:false };
      const app = readFileSync(require.resolve('../email/public/app.js'),'utf8');
      const loader = app.slice(app.indexOf('\nasync function loadList('), app.indexOf('\n}\n', app.indexOf('\nasync function loadList(')) + 3);
      load = vm.runInNewContext(loader + '\nloadList', {
        S, api, listAsk:() => ask, renderFooter() {}, renderRows() {}, renderListChrome() {},
      });
      rows = () => S.threads;
    } else {
      const state = {list:{rows:old, more:false}};
      const store = {get:() => state, set:patch => Object.assign(state, patch)};
      load = createActions({store, api, logic:{askOf:() => ask}, fw:{}}).load;
      rows = () => state.list.rows;
    }
    assert.equal(await load({quiet:true}), true);
    assert.deepEqual(Array.from(rows(), r => r.id), ['new']);
    assert.equal(await load({more:true}), true);
    assert.equal(asked.before, '30:new');
    assert.deepEqual(Array.from(rows(), r => r.id), ['new','intervening','old']);
  }
});

test('time suggestions need an explicit, unambiguous request and preserve wall time and duration', async () => {
  const { proposedTime } = await import('../email/src/time-change.js');
  const { moveTime } = await import('../today/public/organise/mail-calendar.js');
  const msg = {id:'one', folder:'inbox', snippet:'Hi George. Can we make it 9:30 instead? Thanks.'};
  assert.deepEqual(proposedTime(msg), {time:'09:30', evidence:'Can we make it 9:30 instead?', messageId:'one'});
  for (const suffix of [' Tomorrow.', ' Or 10:30?', ' GMT.', ' Not sure.']) {
    assert.equal(proposedTime({...msg,snippet:msg.snippet+suffix}), null);
  }
  assert.equal(proposedTime({...msg,folder:'sent'}), null);
  const start = Date.parse('2027-06-01T07:00:00Z');
  const event = {start, end:start+2700000, timezone:'Europe/London'};
  const moved = moveTime(event,'09:30');
  assert.equal(new Date(moved.start).toISOString(),'2027-06-01T08:30:00.000Z');
  assert.equal(moved.end-moved.start,event.end-start);
  assert.equal(moveTime({...event,allDay:true},'09:30'),null);
  const transition = Date.parse('2027-03-28T08:00:00Z');
  assert.equal(moveTime({...event,start:transition,end:transition+2700000},'01:30'),null);
});

test('attachment search returns files from the named sender, and inbox follow-ups can be dismissed', async () => {
  const sql = new DatabaseSync(':memory:');
  const query = (q,args=[]) => ({
    bind:(...values)=>query(q,values),
    first:async()=>sql.prepare(q).get(...args) || null,
    all:async()=>({results:sql.prepare(q).all(...args)}),
    run:async()=>({meta:{changes:sql.prepare(q).run(...args).changes}})
  });
  const env = {DB:{prepare:query,batch:async rows=>Promise.all(rows.map(row=>row.all()))}};
  try {
    const {ensureSchema} = await import('../email/src/db.js');
    const {listThreads,getThread,threadAction} = await import('../email/src/threads.js');
    const {dueFollowups} = await import('../email/src/followups.js');
    await ensureSchema(env);
    const message = sql.prepare('INSERT INTO messages(id,folder,thread_id,date,from_name,subject,snippet,has_attachments) VALUES(?,?,?,?,?,?,?,1)');
    const file = sql.prepare('INSERT INTO attachments(id,message_id,filename,disposition,content_id) VALUES(?,?,?,?,?)');
    for (const [id,folder,sender,name,inline] of [
      ['1','inbox','Reuben','Coast.gpx'],['2','archive','Reuben','Map.pdf'],['3','inbox','Jo','Wrong.fit'],
      ['4','trash','Reuben','Old.tcx'],['5','inbox','Reuben','Hidden.kml',true],['6','sent','Reuben','Sent.fit']
    ]) {
      message.run(id,folder,'t'+id,Number(id),sender,'Club ride','Can we make it 09:30 instead?');
      file.run('a'+id,id,name,inline?'inline':'attachment',inline?'content-id':null);
    }
    // Hive' private metadata view spans inbox, archived, and sent threads.
    // Searching subject cannot select by snippets, participants, or filenames.
    const {searchParams: mailSearch} = await import('../email/src/connect.js');
    const references = async q => listThreads(env, new URL('https://mail.test/?' + mailSearch({q,projection:'reference'})));
    assert.deepEqual((await references('')).threads.map(t=>t.id),['t6','t5','t3','t2','t1']);
    assert.deepEqual((await references('ride')).threads[0],{id:'t6',subject:'Club ride',date:6});
    assert.deepEqual(await references('Reuben'),{projection:'reference',threads:[]});
    assert.deepEqual(await references('09:30'),{projection:'reference',threads:[]});
    const search = q => listThreads(env,new URL('https://mail.test/?q='+encodeURIComponent(q)));
    assert.deepEqual((await search('the route Reuben sent')).threads.map(t=>[t.id,t.matchedFiles[0].filename]),[['t1','Coast.gpx']]);
    assert.equal((await search('pdf from Reuben')).threads[0].matchedFiles[0].filename,'Map.pdf');
    assert.equal((await search('the route Reuben sent in:trash')).threads[0].matchedFiles[0].filename,'Old.tcx');
    assert.ok((await getThread(env,'t1')).timeChange);
    await threadAction(env,'t1',{action:'dismiss-time',messageId:'1'});
    assert.equal((await getThread(env,'t1')).timeChange,null);
    sql.prepare('INSERT INTO mail_followups(thread_id,message_id,due) VALUES(?,?,?)').run('t6','6',Date.now()-100);
    assert.equal((await dueFollowups(env,true)).length,1);
    assert.equal((await dueFollowups(env,true)).length,0);
    const people = () => listThreads(env,new URL('https://mail.test/?category=people'));
    assert.equal((await people()).followups[0].thread_id,'t6');
    await threadAction(env,'t6',{action:'cancel-followup',messageId:'stale'});
    assert.ok((await getThread(env,'t6')).reminder);
    await threadAction(env,'t6',{action:'cancel-followup',messageId:'6'});
    assert.equal((await people()).followups,undefined);
    // Exercise the actual composer draft/send contract and inbound reply transaction.
    const {default:worker} = await import('../email/src/index.js');
    const objects = new Map(), background = [], deliveries = [];
    const ctx = {waitUntil: promise => background.push(promise)};
    const drain = async () => { while (background.length) await background.shift(); };
    Object.assign(env, {
      DOMAIN:'inflite.ai', DEFAULT_FROM:'hello@inflite.ai', ACCOUNT_ORIGIN:'https://account.test', HUB_KEY:'fixture', HUB_ORIGIN:'https://inflite.ai', HUB_API:'1',
      MAIL:{
        put:async (k,v)=>objects.set(k,v),
        get:async k=>objects.has(k)?{body:objects.get(k),json:async()=>JSON.parse(objects.get(k))}:null,
        delete:async keys=>[].concat(keys).forEach(k=>objects.delete(k))
      },
      EMAIL:{send:async message=>{ deliveries.push(message); return {messageId:'outbound@inflite.ai'}; }}
    });
    const savedFetch = globalThis.fetch;
    try {
      globalThis.fetch = async () => Response.json({signedIn:true,admin:true,passkey:true,fresh:true,id:'fixture-owner',handle:'fixture'});
      const post = async (path,body,expected = 200, origin = 'https://email.inflite.ai') => {
        const res = await worker.fetch(new Request('https://email.inflite.ai/api/'+path,{
          method:'POST',headers:{Origin:origin,Cookie:'account=abcdefghijklmnopqrstuvwxyz',
          'X-Inflite':'1','Sec-Fetch-Site':origin === 'https://inflite.ai' ? 'same-site' : 'same-origin','Content-Type':'application/json'},body:JSON.stringify(body)
        }),env,ctx);
        const value = await res.json();
        assert.equal(res.status,expected,JSON.stringify(value));
        return value;
      };
      const checked = await post('addresses/check', {local:'test-address'});
      assert.equal(checked.ok, true);
      assert.equal((await post('contacts/find', {q:'test-address'})).contacts.length, 0);
      assert.equal((await post('threads/search', {q:'Club ride',count:1})).count, 5);
      const due = Date.now()+86400000;
      const fields = {to:[{email:'reuben@example.com'}],text:'Please confirm by Friday.',subject:'Saturday ride',followUpAt:due};
      const hub = 'https://inflite.ai';
      assert.match((await post('drafts', fields, 409, hub)).error, /Refresh InFlite/);
      assert.match((await post('send', { ...fields, key:'ownerless-fixture-send' }, 409, hub)).error, /Refresh InFlite/);
      assert.equal((await post('drafts', { ...fields, accountOwner:'previous-fixture-owner' }, 401)).access, 'signin');
      assert.equal(sql.prepare("SELECT count(*) AS n FROM messages WHERE folder = 'drafts'").get().n, 0);
      const attached = await post('drafts',{ ...fields, accountOwner:'fixture-owner',
        attachments:[{filename:'hello.txt',content:'aGk=',size:2,type:'text/plain'}] }, 200, hub);
      const saved = await post('threads/search',{view:'drafts',q:'Saturday has:attachment'},200,hub);
      assert.deepEqual(saved.drafts.map(d=>d.id),[attached.id]);
      assert.deepEqual(saved.threads,[]);
      const draft = await post('drafts',{ ...fields, id:attached.id, draftRevision:attached.revision, accountOwner:'fixture-owner' }, 200, hub);
      assert.equal(draft.id,attached.id);
      assert.deepEqual((await post('threads/search',{view:'drafts',q:'Saturday has:attachment'})).drafts,[]);
      assert.equal((await post('send', { draftId:draft.id, key:'other-owner-test', accountOwner:'previous-fixture-owner' }, 401)).access, 'signin');
      const sent = await post('send',{draftId:draft.id,draftRevision:draft.revision,key:'reminder-test-001'});
      await drain();
      assert.equal(deliveries.length,1);
      assert.equal(deliveries[0].text,'Please confirm by Friday.');
      assert.match(deliveries[0].html, /<body data-ifl-personal /);
      assert.match(deliveries[0].html, /Sent with InFlite/);
      assert.match(deliveries[0].html, /src="https:\/\/inflite\.ai\/icon-192\.png" alt="" width="17" height="17"/);
      assert.equal(JSON.parse(objects.get('body/'+sent.id+'.json')).html,deliveries[0].html);
      const scheduled = sql.prepare('SELECT * FROM mail_followups WHERE message_id=?').get(sent.id);
      assert.equal(scheduled.due,due);
      const raw = ['From: Reuben <reuben@example.com>','To: hello@inflite.ai','Subject: Re: Saturday ride',
        'Message-ID: <answer@example.com>','In-Reply-To: <outbound@inflite.ai>','References: <outbound@inflite.ai>','','Confirmed.'].join('\r\n');
      await worker.email({from:'reuben@example.com',to:'hello@inflite.ai',raw,rawSize:raw.length,
        setReject:reason=>assert.fail(reason),forward:async()=>{}},env,ctx);
      await drain();
      assert.equal(sql.prepare('SELECT count(*) AS n FROM messages WHERE thread_id=?').get(scheduled.thread_id).n,2);
      assert.equal(sql.prepare('SELECT * FROM mail_followups WHERE message_id=?').get(sent.id),undefined);
      assert.deepEqual((await post('threads/search',{view:'drafts',q:'Saturday'})).drafts,[]);
      const outbox = await post('threads/search',{view:'sent',q:'Saturday to:reuben'},200,hub);
      assert.deepEqual(outbox.threads.map(t=>[t.latestId,t.latest.to[0].email,t.count]),[[sent.id,'reuben@example.com',2]]);

      // An expired claim can still have reached the provider. Concurrent new requests share one claim.
      const started = Promise.withResolvers(), release = Promise.withResolvers();
      const retry = {to:[{email:'recipient@example.com'}], subject:'Retry fixture', text:'Local fixture', draftId:'retry-draft-002', key:'retry-fixture-002'};
      const expired = { ...retry, key: 'expired-send-claim' };
      sql.prepare('INSERT INTO sends(key,at) VALUES(?,?)').run(expired.key, 0);
      await post('send', expired, 503);
      env.EMAIL.send = async message => { deliveries.push(message); started.resolve(); await release.promise; return {messageId:'retry@example.com'}; };
      const first = post('send',retry);
      await started.promise;
      try { await post('send',retry,503); } finally { release.resolve(); }
      const completed = await first;
      assert.equal((await post('send',retry)).id,completed.id);
      assert.equal(deliveries.length,2);
      await drain();

      const diagnostic = 'Fixture provider must not expose recipient@example.test or internal delivery detail';
      const providerFailure = Object.assign(new Error(diagnostic), { code: 'unreviewed-code' });
      const logged = [], savedConsoleError = console.error;
      console.error = (...args) => logged.push(args);
      try {
        env.EMAIL.send = async () => { throw providerFailure; };
        const failed = await post('send', { ...retry, draftId:'private-draft-003', key:'private-failure-003' }, 503);
        assert.match(failed.error, /couldn’t confirm delivery/);
        assert.deepEqual(logged, [['mail request failed']]);
        assert.equal(sql.prepare('SELECT id FROM sends WHERE key = ?').get('private-failure-003').id, null);
      } finally { console.error = savedConsoleError; }

      const unsubscribeUrl = 'https://list.example.test/leave';
      sql.prepare("UPDATE messages SET from_email = ?, unsub = ?, unsub_post = 1 WHERE id = '1'")
        .run('list@example.test', '<' + unsubscribeUrl + '>');
      let pageRequests = 0;
      const accountFetch = globalThis.fetch;
      globalThis.fetch = async (url, options) => {
        if (String(url) !== unsubscribeUrl) return accountFetch(url, options);
        pageRequests++;
        return new Response(null, { status: 204 });
      };
      const res = await worker.fetch(new Request('https://email.inflite.ai/api/unsubscribe/t1', {
        headers:{Cookie:'account=abcdefghijklmnopqrstuvwxyz', 'Sec-Fetch-Site':'same-origin'},
      }), env, ctx);
      assert.equal(res.status, 200);
      const {how, page} = await res.json();
      assert.deepEqual({how, page}, {how:'page', page:unsubscribeUrl});
      assert.deepEqual(await post('unsubscribe/t1', {}), { ok:false, open:unsubscribeUrl });
      assert.equal(pageRequests, 0);
      assert.equal(sql.prepare("SELECT folder FROM messages WHERE id = '1'").get().folder, 'inbox');
      sql.prepare("UPDATE messages SET unsub = ?, unsub_post = 0 WHERE id = '1'").run('<mailto:leave@list.example.test>');
      env.EMAIL.send = async message => { deliveries.push(message); };
      assert.deepEqual(await post('unsubscribe/t1', {}), { ok:true });
      assert.deepEqual(deliveries.at(-1), {
        from:'hello@inflite.ai', to:'leave@list.example.test', subject:'unsubscribe', text:'unsubscribe',
      });
      assert.equal(sql.prepare("SELECT folder FROM messages WHERE id = '1'").get().folder, 'archive');

      const safeGet = id => worker.fetch(new Request('https://email.inflite.ai/api/attachments/' + id, {
        headers:{Cookie:'account=abcdefghijklmnopqrstuvwxyz', 'Sec-Fetch-Site':'same-origin'},
      }), env, ctx);
      sql.prepare('UPDATE attachments SET filename = ?, type = ? WHERE id = ?').run('Coast (🗺️).gpx', 'text/html', 'a1');
      objects.set('att/a1', 'Fixture file');
      const attachment = await safeGet('a1');
      assert.equal(attachment.status, 200);
      assert.equal(attachment.headers.get('Content-Type'), 'application/octet-stream');
      assert.match(attachment.headers.get('Content-Disposition'), /^attachment; filename="[^"]+"; filename\*=UTF-8''Coast%20%28/);
      assert.equal(attachment.headers.get('X-Content-Type-Options'), 'nosniff');
      assert.equal(await attachment.text(), 'Fixture file');
    } finally { globalThis.fetch = savedFetch; }
  } finally { sql.close(); }
});

test('Personal mail puts the full sender name and saved signature above framed quoted history', async () => {
  const {personalMessage,withQuote} = await import('../email/src/quote.js');
  const identity = {name:'George Farrow-Green',from:'hello@inflite.ai',signature:'Cheers & thanks,\nGeorge'};
  const words = 'See you Saturday!\n\nHere is the plan.\n\n'+identity.signature;
  const quote = {header:'Reuben wrote:',text:'Morning?',html:'<p>Morning?<img src="cid:local"></p>'};
  const result = personalMessage(words,identity,{quote});
  assert.equal(result.text,words+'\n\nReuben wrote:\n\n> Morning?');
  assert.equal(result.html.split('Cheers &amp; thanks,').length,2);
  assert.match(result.html, />See you Saturday!<\/p><p [^>]*>Here is the plan\.<\/p>/);
  assert.match(result.html, /<strong>George Farrow-Green<\/strong>/);
  assert.match(result.html, /<p class="ifl-personal-secondary"[^>]*>Cheers &amp; thanks,<br>George<\/p>/);
  assert.match(result.html, /<blockquote type="cite" class="ifl-personal-quote"[^>]*><p [^>]*>Reuben wrote:<\/p><p>Morning\?<\/p><\/blockquote>/);
  assert.ok(result.html.indexOf('Sent with InFlite') < result.html.indexOf('Reuben wrote:'));
  assert.equal(result.html.includes('<h1'),false);
  const device = personalMessage('See you!\r\n\r\nSent from iPhone',{...identity,signature:'Sent from iPhone'}).html;
  assert.match(device, /<p class="ifl-personal-secondary"[^>]*>Sent from iPhone<\/p>/);
  const edited = personalMessage('See you!\n\nGeorge',identity).html;
  assert.match(edited, />See you!<\/p>/);
  assert.match(edited, /<strong>George Farrow-Green<\/strong>/);
  assert.doesNotMatch(edited, />George<\/p>/);
  const legacy = withQuote(words,quote);
  const formatted = personalMessage(legacy.text,identity,{richHtml:legacy.html});
  assert.equal(formatted.text,result.text);
  assert.equal(formatted.html,result.html);
  const rich = personalMessage('',identity,{richHtml:'<html><body><p><b>Hello</b></p></body></html>'}).html;
  assert.match(rich, /<b>Hello<\/b>/);
  assert.match(rich, /Sent with InFlite/);
  assert.ok(rich.indexOf('</table>') < rich.indexOf('</body>'));
  assert.match(personalMessage('Hello',{name:'A < B',from:'team@inflite.ai'}).html, /<strong>A &lt; B<\/strong>/);
  assert.match(personalMessage('Hello',{from:'team@inflite.ai'}).html, /<strong>team@inflite.ai<\/strong>/);
});

test('draft recovery preserves server attachments, current edits and a newer local copy', async t => {
  const {createOutbox} = await import('../email/public/roof/outbox.js');
  const { STORAGE } = await import('../email/public/roof/store.js');
  const data = new Map();
  t.mock.method(globalThis, 'setInterval', () => 0);
  const previous = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    get length(){return data.size}, key:i=>[...data.keys()][i],
    setItem:(k,v)=>data.set(k,v), getItem:k=>data.get(k)??null, removeItem:k=>data.delete(k),
  }});
  t.after(() => previous ? Object.defineProperty(globalThis,'localStorage',previous) : delete globalThis.localStorage);
  const saves = [], firstSave = Promise.withResolvers(), release = Promise.withResolvers();
  const api = {
        saveDraft:async draft => {
      saves.push(draft);
      if (saves.length===1) { firstSave.resolve(); await release.promise; }
      return {id:'one',revision:`fixture-revision-${saves.length}`};
    },
  };
  const box = createOutbox({api,fw:{session:{user:{id:'fixture-owner'}}},store:{set(){}}});
  t.after(()=>box.destroy());
  let text = 'first', draftId = null, draftRevision = null;
  const snapshots = [];
  const untrack = box.track(()=>({text,draftId,draftRevision,files:[]}), (id,snapshot,revision)=>{ draftId=id; draftRevision=revision; snapshots.push(snapshot.text); });
  const first = box.flush({draftsOnly:true});
  await firstSave.promise;
  text = 'edited during save';
  const final = box.flush();
  release.resolve();
  assert.deepEqual(await Promise.all([first,final]),[{lost:0},{lost:0}]);
  assert.deepEqual(snapshots,['first','edited during save']);
  assert.equal(saves[1].id,'one');
  assert.equal(saves[1].draftRevision,'fixture-revision-1');
  untrack();
  box.keepUnsent({cc:[{email:'cc@example.com'}],draftId:'one',draftRevision});
  const started = Promise.withResolvers(), confirmed = Promise.withResolvers();
  api.saveDraft = async draft => { saves.push(draft); started.resolve(); await confirmed.promise; return {id:'one'}; };
  const recovering = box.flush();
  await started.promise;
  box.keepUnsent({text:'newer local draft'});
  confirmed.resolve();
  assert.deepEqual(await recovering,{lost:0});
  assert.deepEqual(saves[2].attachments,[]);
  assert.equal(saves[2].keepAttachments,true);
  assert.equal(saves[2].draftRevision,'fixture-revision-2');
  assert.equal(box.unsent().text,'newer local draft');

  box.keepUnsent({ text: 'Unmerged local edits', draftId: 'one', draftRevision: 'older-revision' });
  api.saveDraft = async draft => {
    assert.equal(draft.draftRevision, 'older-revision');
    throw Object.assign(new Error('Draft changed'), { status: 409 });
  };
  assert.deepEqual(await box.flush(), { lost: 1 });
  assert.equal(box.unsent().text, 'Unmerged local edits');
  assert.equal(box.unsent().draftRevision, 'older-revision');

  // A mounted tab finishing its flush must leave another tab's queued message intact.
  const remote = {v:1,owner:'fixture-owner',value:[{key:'other-tab',at:9,draft:{text:'Queued in a different tab'}}]};
  data.set(STORAGE.outbox,JSON.stringify(remote));
  await box.flush({draftsOnly:true});
  assert.deepEqual(JSON.parse(data.get(STORAGE.outbox)),remote);
});

test('an interrupted offline Mail send keeps its retry key and saved draft through reload', async t => {
  const { createOutbox } = await import('../email/public/roof/outbox.js');
  const { STORAGE } = await import('../email/public/roof/store.js');
  const data = new Map();
  let online = false;
  for (const [key, value] of Object.entries({ navigator: { get onLine() { return online; } }, localStorage: {
    get length() { return data.size; }, key: i => [...data.keys()][i],
    setItem: (k, v) => data.set(k, v), getItem: k => data.get(k) ?? null, removeItem: k => data.delete(k),
  } })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => before ? Object.defineProperty(globalThis, key, before) : delete globalThis[key]);
  }
  const saves = [], sends = [], checks = [];
  const api = {
    async saveDraft(draft) { saves.push(draft); return { id: draft.id || 'existing-fixture-draft', revision: 'fixture-revision' }; },
    async sendDraft(id, key, { draftRevision }) { sends.push({ id, key, draftRevision }); if (sends.length === 1) throw new Error('Response interrupted'); },
    async sent(keys) { checks.push(...keys); return { sent: [] }; },
  };
  const ctx = { api, fw: { session: { user: { id: 'fixture-owner' } } }, store: { set() {} } };
  const first = createOutbox(ctx);
  t.after(() => first.destroy());
  const sent = await first.send({ subject: 'Queued fixture', text: 'Keep this through reload' });
  assert.equal(sent.queued, true);
  online = true;
  await first.retry(sent.key);
  assert.equal(first.pending()[0].state, 'failed');
  first.destroy();

  const reloaded = createOutbox(ctx);
  t.after(() => reloaded.destroy());
  const pending = reloaded.pending()[0];
  assert.equal(pending?.state, 'failed');
  assert.equal(pending.draft.text, 'Keep this through reload');
  await Promise.all([reloaded.retry(sent.key), reloaded.retry(sent.key)]);
  assert.deepEqual(sends, [{ id: sent.key, key: sent.key, draftRevision: 'fixture-revision' }, { id: sent.key, key: sent.key, draftRevision: 'fixture-revision' }]);
  assert.deepEqual(checks, [sent.key, sent.key]);
  assert.equal(saves.length, 1);
  assert.deepEqual(reloaded.pending(), []);
  assert.equal(data.has(STORAGE.outbox), false);

  let turn = Promise.resolve();
  navigator.locks = { request(_name, run) {
    const result = turn.then(run);
    turn = result.catch(() => {});
    return result;
  } };
  const delivered = new Set();
  api.sent = async keys => ({ sent: keys.filter(key => delivered.has(key)) });
  api.sendDraft = async (id, key) => { sends.push({ id, key }); delivered.add(key); };
  online = false;
  const queued = await reloaded.send({ subject: 'Shared offline queue', text: 'Send once across tabs' });
  const otherTab = createOutbox(ctx);
  const flushingTab = createOutbox(ctx);
  t.after(() => otherTab.destroy());
  t.after(() => flushingTab.destroy());
  online = true;
  const [, , flushed] = await Promise.all([reloaded.retry(queued.key), otherTab.retry(queued.key), flushingTab.flush()]);
  assert.equal(saves.filter(draft => draft.id === queued.key).length, 1);
  assert.equal(sends.filter(send => send.key === queued.key).length, 1);
  assert.deepEqual(flushed, { lost: 0 });
  assert.deepEqual(flushingTab.pending(), []);
  assert.deepEqual(otherTab.pending(), []);
  assert.equal(data.has(STORAGE.outbox), false);

  online = false;
  const awaitingCheck = await reloaded.send({ subject: 'Check delivery before retry' });
  online = true;
  api.sent = async () => { throw new Error('Delivery lookup unavailable'); };
  await reloaded.retry(awaitingCheck.key);
  assert.equal(reloaded.pending()[0]?.key, awaitingCheck.key);
  assert.equal(saves.filter(draft => draft.id === awaitingCheck.key).length, 0);
  assert.equal(sends.filter(send => send.key === awaitingCheck.key).length, 0);

  reloaded.destroy();
  data.clear();
  api.sent = async keys => ({ sent: keys.filter(key => delivered.has(key)) });
  api.sendDraft = async (id, key) => { sends.push({ id, key }); delivered.add(key); throw Error('Response lost after send'); };
  const onlineBox = createOutbox(ctx);
  t.after(() => onlineBox.destroy());
  const pendingSend = await onlineBox.send({ subject: 'Send after the undo period' });
  await onlineBox.flush();
  assert.equal(onlineBox.pending()[0]?.state, 'failed');
  onlineBox.destroy();
  const afterReload = createOutbox(ctx);
  t.after(() => afterReload.destroy());
  assert.equal(afterReload.pending()[0]?.key, pendingSend.key);
  await afterReload.retry(pendingSend.key);
  assert.equal(sends.filter(send => send.key === pendingSend.key).length, 1, 'a confirmed send is not replayed after reload');
  assert.deepEqual(afterReload.pending(), []);
});

test('switching Mail owners cannot expose or send previous drafts, queued mail, or quick replies', async t => {
  const { createOutbox } = await import('../email/public/roof/outbox.js');
  const { privateJournal, STORAGE } = await import('../email/public/roof/store.js');
  const data = new Map();
  let online = false;
  for (const [key, value] of Object.entries({ navigator: { get onLine() { return online; } }, localStorage: {
    get length() { return data.size; }, key: i => [...data.keys()][i],
    setItem: (k, v) => data.set(k, v), getItem: k => data.get(k) ?? null, removeItem: k => data.delete(k),
  } })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => before ? Object.defineProperty(globalThis, key, before) : delete globalThis[key]);
  }
  const calls = [];
  const api = { async saveDraft() { calls.push('save'); }, async sendDraft() { calls.push('send'); }, async sent() { calls.push('lookup'); } };
  const box = (id, canDraft) => {
    const outbox = createOutbox({ api, fw: { session: { user: { id } } }, store: { set() {} }, canDraft });
    t.after(() => outbox.destroy());
    return outbox;
  };
  const keepOwner = owner => {
    data.set('today:session', JSON.stringify({ id: owner }));
    data.set(STORAGE.owner, JSON.stringify(owner));
  };
  keepOwner('owner-a');
  const first = box('owner-a');
  assert.equal(first.keepUnsent({ text: 'A private draft' }), true);
  const queued = await first.send({ text: 'A queued draft' });
  assert.equal(queued.queued, true);
  assert.equal(privateJournal('owner-a').put(STORAGE.replies, { thread: { text: 'A private reply' } }), true);
  const reloaded = box('owner-a');
  assert.equal(reloaded.unsent().text, 'A private draft');
  assert.equal(reloaded.pending()[0].draft.text, 'A queued draft');
  const unverified = box('owner-a', () => false);
  online = true;
  assert.equal(unverified.unsent(), null);
  assert.deepEqual(unverified.pending(), []);
  assert.equal((await unverified.send({ text: 'Wait for account proof' })).ok, false);
  await unverified.retry(queued.key);
  assert.deepEqual(calls, []);
  keepOwner('owner-b');
  // An old tab can continue to write these flat records after B signs in.
  data.set('mail:unsent', JSON.stringify({ at: 1, text: 'Unattributed legacy draft' }));
  data.set('mail:outbox', JSON.stringify([{ key:'legacy-a', at:1, draft:{text:'Unattributed legacy send'} }]));
  data.set('mail:replies', JSON.stringify({ thread:{text:'Unattributed legacy reply',at:1} }));
  const second = box('owner-b');
  assert.equal(second.unsent(), null);
  assert.deepEqual(second.pending(), []);
  assert.equal(privateJournal('owner-b').get(STORAGE.replies), null);
  assert.equal(reloaded.unsent(), null);
  assert.deepEqual(reloaded.pending(), []);
  await Promise.all([reloaded.retry(queued.key), second.retry(queued.key)]);
  assert.deepEqual(calls, []);
  assert.ok(data.has('mail:unsent'), 'this check leaves unverified legacy words untouched');
});

test('a calendar series ends on the last retained occurrence across clock changes and exceptions', async () => {
  const {expand,lastOf,parseRule} = await import('../email/src/repeat.js');
  const wall = {y:2026,mo:3,d:1,hh:9,mi:30,ss:0};
  for (const zone of ['Europe/London','America/New_York','Pacific/Auckland']) {
    for (const rule of ['FREQ=WEEKLY;COUNT=12','FREQ=DAILY;UNTIL=20260402T083000Z','FREQ=MONTHLY;COUNT=4;BYDAY=-1SU']) {
      const r = parseRule(rule);
      const series = expand(r,{wall,zone});
      const ex = [series.at(-1).start,series.at(-2).day];
      for (const rd of [[],[Date.UTC(2026,11,1)]]) {
        const expected = expand(r,{wall,zone,ex,rd}).at(-1)?.start ?? null;
        assert.equal(lastOf(r,{wall,zone,ex,rd}),expected,zone+' '+rule);
      }
    }
  }
});

test('Starred follow-ups only contain a latest incoming inbox reference, never a sent reply or body', async t=>{
  const {env,sql}=mailFixture(t);
  const {ensureSchema}=await import('../email/src/db.js');
  const {listThreads}=await import('../email/src/threads.js');
  await ensureSchema(env);
  const add=sql.prepare("INSERT INTO messages(id,folder,thread_id,date,starred,subject) VALUES(?,?,?,?,?,'Club dinner')");
  add.run('a1','inbox','a',1,1);
  add.run('a2','sent','a',2,0);
  add.run('b1','inbox','b',3,1);
  add.run('b2','inbox','b',4,0);
  add.run('b3','drafts','b',5,0);
  add.run('c1','inbox','c',6,0);
  add.run('d1','archive','d',7,1);
  add.run('e1','trash','e',8,1);
  const query=()=>listThreads(env,new URL('https://mail.test/api/threads?projection=follow-up&limit=6'));
  assert.deepEqual((await query()).threads,[{id:'b',messageId:'b2',date:4,subject:'Club dinner'}]);
  add.run('b4','sent','b',9,0);
  assert.deepEqual((await query()).threads,[]);
  const now=Date.now();
  add.run('f1','inbox','f',now-49*3600000,1);
  add.run('g1','inbox','g',now-50*3600000,1);
  add.run('g2','sent','g',now-2,0);
  add.run('h1','inbox','h',now-47*3600000,1);
  const late=await listThreads(env,new URL('https://mail.test/api/threads?projection=follow-up&waiting=48&limit=1'));
  assert.deepEqual(late.threads.map(t=>t.id),['f']);
});

test('Hive inbox review ranks requests, reads only the chosen message and drops superseded mail', async t => {
  const {env,sql}=mailFixture(t);
  const {ensureSchema}=await import('../email/src/db.js');
  const {listThreads}=await import('../email/src/threads.js');
  const {searchParams}=await import('../email/src/connect.js');
  const {localAppData}=await import('../today/src/hive-local-data.js');
  const {inboxReview}=await import('../today/public/hive/roof/local-answers.js');
  await ensureSchema(env);
  const add=sql.prepare('INSERT INTO messages(id,folder,thread_id,date,starred,unread,subject,snippet,from_name,from_email) VALUES(?,?,?,?,?,?,?,?,?,?)');
  const now=Date.now();
  const mail=(id,folder,thread,offset,starred=0,unread=0,title='Other',snippet='For information',name='Ben')=>
    add.run(id,folder,thread,now+offset,starred,unread,title,snippet,name,'sender@example.org');
  mail('old','inbox','A',-4,1,1,'Not current');
  mail('M','inbox','A',-3,0,1,'Club ride','Can you confirm by Friday?','Alex Morgan');
  mail('draft','drafts','A',-2);
  mail('new','inbox','B',-1,0,1,'Routes','New GPX attached.');
  mail('read','inbox','C',0);
  mail('waiting','inbox','D',1,1,1);
  mail('reply','sent','D',2);
  for(const folder of ['archive','spam','trash'])mail(folder,folder,folder,3,1,1);
  mail('snoozed','inbox','E',4,1,1);
  sql.prepare("UPDATE messages SET snooze_until=? WHERE id='snoozed'").run(now+3600000);
  const bodies=[];
  const mailbox=async()=>async(path,search)=>{
    if(path.startsWith('/api/messages/')){
      bodies.push(path);
      return {id:'M',threadId:'A',folder:'inbox',text:'Meet at 09:30.',html:'excluded'};
    }
    return listThreads(env,new URL('https://mail.test'+(search?'/api/threads?'+searchParams(search):path)));
  };
  const check=(view,args={})=>localAppData({app:'mail',view,...args},{mailbox});
  const data=await check('attention');
  assert.deepEqual(data.items.map(i=>i.messageId),['read','new','M']);
  const review=inboxReview({view:'attention'},data);
  assert.deepEqual(review.items.map(i=>i.messageId),['M','new']);
  assert.match(review.items[0].reason,/Starred.*deadline.*Request.*Unread/);
  assert.deepEqual((await check('sender',{query:'alex'})).items.map(i=>i.id),['A']);
  assert.deepEqual((await check('topic',{query:'GPX'})).items.map(i=>i.id),['B']);
  assert.deepEqual((await check('unread')).items.map(i=>i.id),['B','A']);
  assert.deepEqual((await check('topic',{query:'Not current'})).items,[]);
  await assert.rejects(check('attention',{prompt:'unnecessary'}));
  assert.deepEqual(bodies,[]);
  const chosen={threadId:'A',messageId:'M'};
  const message=await check('message',chosen);
  assert.equal(message.text,'Meet at 09:30.');
  assert.doesNotMatch(JSON.stringify(message),/excluded/);
  assert.equal(sql.prepare("SELECT unread FROM messages WHERE id='M'").get().unread,1);
  mail('later','sent','A',5);
  assert.deepEqual(await check('message',chosen),{state:'changed'});
  assert.deepEqual(bodies,['/api/messages/M']);
});

test('replacing a local attachment with identical metadata saves the new bytes once', async t => {
  const {createOutbox}=await import('../email/public/roof/outbox.js');
  const saves=[];
  const api={saveDraft:async draft=>{
    saves.push(draft);
    return {id:'test-draft', revision:'rev-'+saves.length};
  }};
  const box=createOutbox({api,fw:{session:{user:{id:'fixture-owner'}}},store:{set(){}}});
  t.after(()=>box.destroy());
  const file=data=>new File([data],'notes.txt',{type:'text/plain',lastModified:123});
  const draft={text:'See attached',files:[file('one')]};
  box.track(()=>draft);
  assert.deepEqual(await box.flush(),{lost:0});
  await box.flush();
  assert.equal(saves.length,1);
  draft.files=[file('two')];
  assert.deepEqual(await box.flush(),{lost:0});
  assert.equal(saves.length,2);
  assert.equal(saves[1].id,'test-draft');
  assert.equal(saves[1].draftRevision,'rev-1');
  assert.deepEqual(saves.map(s=>atob(s.attachments[0].content)),['one','two']);
  await box.flush();
  assert.equal(saves.length,2);
});

test('the local Mail demo keeps sent copies, active conversations and saved drafts in the same views as the Worker', async () => {
  const { default: demo } = await import('../email/public/parts/demo.js');
  const api = demo({ dayMs: 86400000, wait: async () => {}, htmlToText: html => html.replace(/<[^>]+>/g, '') }).demoApi();
  const sent = await api.threads({ view: 'sent', q: 'to:leo' });
  assert.equal(sent.threads.length, 1);
  const copy = sent.threads[0];
  assert.equal(copy.latest.folder, 'sent');
  assert.equal(copy.latest.id, copy.latestId);
  assert.equal((await api.thread(copy.id)).latest.folder, 'inbox', 'the incoming reply remains in the same thread');
  assert.equal((await api.threads({view:'inbox', q:'guidelines'})).threads.length, 0);
  const drafts = await api.threads({ view: 'drafts', q: 'Thursday' });
  assert.equal(drafts.drafts.length, 1);
  assert.equal(drafts.threads.length, 0);
  assert.equal((await api.threads({view:'sent', q:'Thursday'})).threads.length, 0);
});
