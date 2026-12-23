// Isolated result-only sync and scheduler tests. SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes, createHmac, createHash, randomUUID } from 'node:crypto';
import { envelope, openStore } from '../../src/enhanced/store.js';
import { projectResults, createResultCoordinator, syncResults } from '../../src/enhanced/worker-sync.js';
import { runScheduled } from '../../src/enhanced/schedule-runner.js';
const secret=randomBytes(32), id='test-machine';
const record=envelope('agent',{model:'test-model',summary:{count:1},trace:[{content:'private synthetic trace'}],apiKey:'fake-only'}, {id:'test-record',at:'2026-01-01T00:00:00Z'});
const plan={schema:1,source:'planned-not-executed',decisions:[
 {id:'artifact-a',decision:'benchmark-local'}, {id:'artifact-a',decision:'benchmark-local'},
 {id:'artifact-b',decision:'download-review'}, {id:'artifact-c',decision:'benchmark-local'},
]};
const profile={id:'standard-v1',engine:'local'};
test('projection removes secrets and raw fields, validates and avoids sync loops',()=>{
 const [summary]=projectResults([record],id);
 assert.equal(summary.payload.trace,undefined);assert.equal(summary.payload.apiKey,undefined);
 assert.deepEqual(summary.payload.summary,{count:1});assert.deepEqual(projectResults([summary],id),[]);
 assert.deepEqual(projectResults([record],id),[summary]);
 assert.notEqual(projectResults([record],id,{includeRaw:true})[0].id,summary.id);
 assert.throws(()=>projectResults([{...record,schema:2}],id),/Unsupported/);
});
test('authenticated result-only loopback sync, idempotency, schema/replay rejection and raw opt-in',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'badgr-sync-test-'));const store=await openStore(dir);
 let server;
 try{
   server=await createResultCoordinator({store,workers:{[id]:{secret}}});
   const config={url:server.url,workerId:id,secret,records:[record]};
   const first=await syncResults(config);assert.equal(first.added,1);
   const repeat=await syncResults(config);assert.equal(repeat.added,0);assert.equal(repeat.duplicates,1);
   assert.equal(store.list().length,1);assert.equal(store.list()[0].payload.trace,undefined);
   await assert.rejects(syncResults({...config,secret:randomBytes(32)}),/HTTP 401/);
   await assert.rejects(syncResults({...config,includeRaw:true}),/HTTP 400/);
   assert.equal((await fetch(server.url+'/shell')).status,404);
   // Signed invalid schema and nonce replay: authenticated input is still schema validated.
   const body=JSON.stringify({schema:2,records:[]}),time=String(Date.now()),nonce=randomUUID();
   const hash=createHash('sha256').update(body).digest('hex');
   const signature=createHmac('sha256',secret).update(['badgr-sync-v1','POST','/v1/results',id,time,nonce,hash].join('\n')).digest('hex');
   const headers={'content-type':'application/json','x-badgr-worker':id,'x-badgr-time':time,'x-badgr-nonce':nonce,'x-badgr-signature':signature};
   assert.equal((await fetch(server.url+'/v1/results',{method:'POST',headers,body})).status,400);
   assert.equal((await fetch(server.url+'/v1/results',{method:'POST',headers,body})).status,409);
 }finally{await server?.close();store.close();await rm(dir,{recursive:true,force:true})}
});
test('public binding and non-private/non-TLS destinations fail before network requests',async()=>{
 const fake={ingest(){throw Error('must not call')}};
 await assert.rejects(createResultCoordinator({store:fake,workers:{[id]:{secret}},host:'0.0.0.0'}),/private IP/);
 await assert.rejects(createResultCoordinator({store:fake,workers:{[id]:{secret}},host:'100.64.1.2'}),/TLS/);
 await assert.rejects(syncResults({url:'http://100.64.1.2',workerId:id,secret,records:[record],allowPrivateRemote:true}),/HTTPS/);
 await assert.rejects(syncResults({url:'https://8.8.8.8',workerId:id,secret,records:[record],allowPrivateRemote:true}),/private addresses/);
});
test('schedule preview is read-only, excludes download-review and duplicate/capped jobs',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'badgr-scheduler-'));const home=join(dir,'not-created');
 try{
  let calls=0;const run=await runScheduled({plan,profile,home,limits:{maxCandidates:1},executor:()=>calls++});
  assert.equal(calls,0);assert.equal(run.dryRun,true);assert.equal(run.decisions.filter(x=>x.action==='benchmark-local').length,1);
  assert.equal(run.decisions.filter(x=>x.action==='defer').length,1);
  assert.match(run.decisions[2].reason,/Downloads not executed/);await assert.rejects(stat(home),/ENOENT/);
 }finally{await rm(dir,{recursive:true,force:true})}
});
test('schedule executes explicitly guarded local jobs once; preserves failure and interruption state',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'badgr-scheduler-'));const home=join(dir,'state');let calls=0;
 const executor=async({id,signal,maxRunMs})=>{assert.ok(!signal.aborted&&maxRunMs>0);calls++;return {completed:id==='artifact-a',recordId:'synthetic-'+id}};
 const args={plan,profile,home,dryRun:false,enabled:true,executor,guard:async()=>({allowed:true})};
 try{
  await assert.rejects(runScheduled({...args,enabled:false}),/explicit/);
  const blocked=await runScheduled({...args,guard:async()=>({allowed:false})});assert.equal(blocked.executed,0);
  const first=await runScheduled(args);assert.deepEqual(first.results.map(x=>x.status),['completed','failed']);assert.equal(calls,2);
  const file=join(home,'schedule-state.json');const state=JSON.parse(await readFile(file,'utf8'));
  state.jobs[first.results[0].key].status='running';await writeFile(file,JSON.stringify(state)); // only test-owned fixture
  const second=await runScheduled(args);assert.equal(second.executed,0);assert.equal(second.interrupted,1);assert.equal(calls,2);
  assert.equal(JSON.parse(await readFile(file,'utf8')).jobs[first.results[0].key].status,'interrupted');
 }finally{await rm(dir,{recursive:true,force:true})}
});
test('schedule aborts within budget with cooperative executor',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'badgr-scheduler-'));
 try{
  const result=await runScheduled({plan,profile,home:dir,dryRun:false,enabled:true,limits:{maxCandidates:2,maxRuntimeMs:1000},guard:async()=>({allowed:true}),executor:async({signal})=>new Promise(resolve=>{
   // Keep the test event loop alive; AbortSignal.timeout itself uses unref() timers.
   const t=setTimeout(()=>resolve({completed:true}),3000);
   signal.addEventListener('abort',()=>{clearTimeout(t);resolve({completed:false})},{once:true});
  })});
  assert.equal(result.executed,1);assert.equal(result.results[0].status,'timed_out');assert.match(result.stopped,/runtime budget/);
 }finally{await rm(dir,{recursive:true,force:true})}
});
