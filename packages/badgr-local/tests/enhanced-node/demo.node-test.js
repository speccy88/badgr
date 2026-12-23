import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {demoRecords} from '../../examples/enhanced/demo.mjs';
import {openStore} from '../../src/enhanced/store.js';
import {recommendRuns} from '../../src/enhanced/recommendation.js';
import {createDashboard} from '../../src/enhanced/dashboard.js';
test('demo is deterministic, segregated, prominently labeled and excluded from normal ranking',async()=>{
 const rows=demoRecords();
 assert.deepEqual(rows,demoRecords());
 assert.ok(rows.every(r=>r.payload.source==='synthetic-demo'));
 assert.equal(recommendRuns(rows).groups.length,0);
 assert.equal(recommendRuns(rows,{allowDemo:true}).groups[0].rows.length,3);
 const dir=mkdtempSync(join(tmpdir(),'badgr-test-demo-'));
 let dashboard;
 try{
  const store=await openStore(dir);try{store.ingest(rows);}finally{store.close();}
  dashboard=await createDashboard({dir,port:0,demo:true});
  const get=pathname=>fetch(dashboard.url+pathname);
  assert.match(await (await get('/')).text(),/DEMONSTRATION ONLY/);
  assert.equal((await (await get('/api/records')).json()).demo,true);
  const recommendation=await (await get('/api/recommend')).json();
  assert.equal(recommendation.source,'synthetic-demo');
  assert.equal(recommendation.groups[0].rows.length,3);
  assert.equal((await get('/export/json')).status,403);
 }finally{await dashboard?.close();rmSync(dir,{recursive:true,force:true});}
});

test('fictional demo chart labels are explicit and PNG export buttons are absent',async()=>{
 const {matchedPlot,footprintPlot,chartWithExport}=await import('../../src/enhanced/dashboard/charts.js');
 class Node {
  constructor(tag){this.tag=tag;this.children=[];this.textContent='';this.attributes={};}
  setAttribute(k,v){this.attributes[k]=v;}
  append(...children){this.children.push(...children);}
  addEventListener(){}
 }
 const original=globalThis.document;
 globalThis.document={createElement:tag=>new Node(tag),createElementNS:(_,tag)=>new Node(tag)};
 try{
  const group=recommendRuns(demoRecords(),{allowDemo:true}).groups[0];
  const chart=matchedPlot(group,{demo:true}),ordinary=matchedPlot(group);
  assert.match(chart.attributes['aria-label'],/FICTIONAL EXAMPLE/);
  assert.doesNotMatch(chart.attributes['aria-label'],/measured only/);
  assert.match(ordinary.attributes['aria-label'],/measured only/);
  assert.equal(chartWithExport(chart,'demo',{demo:true}).children.length,1);
  assert.equal(chartWithExport(ordinary,'normal').children[1].textContent,'Download PNG');
  const fit=footprintPlot({rows:[{model:{id:'Fictional',quantization:'Q4'},profiles:[{label:'Example',estimate:{totalBytes:1,weightsBytes:1,placement:'fits'}}]}]},{demo:true});
  assert.match(fit.attributes['aria-label'],/Fictional model catalog/);
  assert.equal(chartWithExport(fit,'demo-fit',{demo:true}).children.length,1);
 }finally{if(original===undefined)delete globalThis.document;else globalThis.document=original;}
});
