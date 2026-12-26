import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDashboard} from '../../src/enhanced/dashboard.js';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
test('automation dashboard uses same-origin token, validates writes, starts and cancels owned job',async()=>{
 const home=mkdtempSync(join(tmpdir(),'badgr-automation-dashboard-'));let dashboard;
 let settings={enabled:false,mode:'automatic'},runCount=0,cancelled=false,discoverCount=0,watchCount=0;
 const automationApi={
 async getAutomationStatus(){return {settings}},
 async configureAutomation({updates}){settings={...settings,...updates};return settings},
 async previewAutomation({refresh}){if(refresh)discoverCount++;return {candidates:[{id:'fixture',eligible:true}]}},
 async watchAutomation({signal,onCycle}){watchCount++;await onCycle({status:'fixture-watch'});await new Promise(r=>{if(signal.aborted)r();else signal.addEventListener('abort',r,{once:true});});},
 async runAutomation({signal,modelId}){runCount++;assert.equal(modelId,'fixture');await new Promise(r=>{if(signal.aborted)r();else signal.addEventListener('abort',r,{once:true});});cancelled=true;return {status:'cancelled',results:[]}}
 };
 try{
  dashboard=await createDashboard({dir:home,port:0,automationApi});
  const base=dashboard.url+'/api/automation/';
  const data=await fetch(base+'status').then(r=>r.json());assert.equal(data.token.length,64);assert.equal(data.automation.settings.enabled,false);
  const post=(action,body,headers={})=>fetch(base+action,{method:'POST',headers:{Origin:dashboard.url,'X-Badgr-Token':data.token,'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
  assert.equal((await post('watch',{})).status,409);
  assert.equal((await post('settings',{enabled:true},{Origin:'https://evil.example'})).status,403);
  assert.equal((await post('settings',{enabled:true},{'X-Badgr-Token':'0'.repeat(64)})).status,403);
  assert.equal((await post('settings',{evil:true})).status,400);
  assert.equal((await post('settings',{enabled:true})).status,200);assert.equal(settings.enabled,true);
  assert.equal((await fetch(base+'preview')).status,200);assert.equal(discoverCount,0);
  assert.equal((await post('discover',{})).status,200);assert.equal(discoverCount,1);
  assert.equal((await post('run',{modelId:'fixture',force:true})).status,202);
  assert.equal((await post('run',{modelId:'fixture'})).status,409);
  assert.equal((await post('cancel',{})).status,200);
  for(let i=0;i<20&&!cancelled;i++)await sleep(15);
  assert.equal(runCount,1);assert.equal(cancelled,true);
  assert.equal((await fetch(base+'status').then(r=>r.json())).job.result.status,'cancelled');
  assert.equal((await post('watch',{})).status,202);
  assert.equal((await fetch(base+'status').then(r=>r.json())).job.watching,true);
  assert.equal((await post('cancel',{})).status,200);
  assert.equal(watchCount,1);
  assert.equal((await fetch(dashboard.url+'/automation-ui.js')).status,200);
  const page=await fetch(dashboard.url).then(r=>r.text());assert.match(page,/Discover and benchmark/);assert.match(page,/<title>ModelScout · Local AI benchmarking<\/title>/);assert.match(page,/<strong>ModelScout<\/strong>/);
 }finally{await dashboard?.close();rmSync(home,{recursive:true,force:true});}
});
test('demo forbids automation API even with a trusted origin',async()=>{
 const home=mkdtempSync(join(tmpdir(),'badgr-automation-demo-'));let dashboard;
 try{dashboard=await createDashboard({dir:home,port:0,demo:true});
 const status=await fetch(dashboard.url+'/api/automation/status').then(r=>r.json());
 assert.equal(status.automation.settings.enabled,false);assert.equal(status.token,undefined);
 assert.equal((await fetch(dashboard.url+'/api/automation/run',{method:'POST',headers:{Origin:dashboard.url,'Content-Type':'application/json'},body:'{}'})).status,403);
 }finally{await dashboard?.close();rmSync(home,{recursive:true,force:true});}
});

test('matrix endpoint includes matched run rows outside recent dashboard history',async()=>{
 const {openStore,envelope}=await import('../../src/enhanced/store.js');
 const {demoRecords}=await import('../../examples/enhanced/demo.mjs');
 const home=mkdtempSync(join(tmpdir(),'badgr-matrix-dashboard-'));let dashboard;
 try{
   const store=await openStore(home);store.ingest(demoRecords());
   store.ingest(Array.from({length:1050},()=>envelope('plan',{kind:'unrelated'})));store.close();
   dashboard=await createDashboard({dir:home,port:0,demo:true});
   const history=await fetch(dashboard.url+'/api/records').then(r=>r.json());assert.equal(history.records.length,1000);
   assert.ok(history.records.every(r=>r.kind==='plan'));
   const matrix=await fetch(dashboard.url+'/api/matrix').then(r=>r.json());
   assert.equal(matrix.demo,true);
   assert.ok(matrix.groups.some(g=>g.rankable&&g.rows.length===3&&g.rows[0].rank===1));
   assert.ok(matrix.overview.rows.length>=3);
   assert.equal((await fetch(dashboard.url+'/matrix-ui.js')).status,200);
   assert.equal((await fetch(dashboard.url+'/matrix.css')).status,200);
 }finally{await dashboard?.close();rmSync(home,{recursive:true,force:true});}
});
