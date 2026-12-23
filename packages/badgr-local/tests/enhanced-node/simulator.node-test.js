import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {economics,hypotheticalHardware,simulateCatalog,SIMULATOR_PRESETS} from '../../src/enhanced/simulator.js';
import {measuredChartRows} from '../../src/enhanced/dashboard/charts.js';
import {openStore,envelope} from '../../src/enhanced/store.js';
import {createDashboard} from '../../src/enhanced/dashboard.js';
const model={id:'synthetic/test-model:q4',format:'gguf',quantization:'Q4_K_M',complete:true,weightBytes:2*2**30,shape:{architecture:'llama',layers:24,attentionHeads:12,kvHeads:2,keyHeadDim:64,valueHeadDim:64,contextLength:32768}};
test('generic hypothetical profiles never double-count unified graphics memory or imply runtime proof',()=>{
 const discrete=hypotheticalHardware(SIMULATOR_PRESETS[0]);assert.equal(discrete.gpus.length,1);assert.equal(discrete.memory.unified,false);assert.equal(discrete.source,'manual-hypothetical');
 const unified=hypotheticalHardware(SIMULATOR_PRESETS[3]);assert.equal(unified.gpus.length,0);assert.equal(unified.memory.unified,true);
 assert.throws(()=>hypotheticalHardware({...SIMULATOR_PRESETS[3],gpuCount:1}),/double-count/);
 assert.throws(()=>hypotheticalHardware({...SIMULATOR_PRESETS[0],availableRamGiB:100}),/available RAM/);
 assert.throws(()=>hypotheticalHardware({...SIMULATOR_PRESETS[0],label:'',runtime:'fake'}));
});
test('catalog uses actual variant metadata; CUDA, ROCm and CPU differ by memory and runtime remains unverified',()=>{
 const profiles=[SIMULATOR_PRESETS[0],{...SIMULATOR_PRESETS[0],label:'AMD hypothetical',runtime:'llama.cpp-rocm'},SIMULATOR_PRESETS[4]];
 const r=simulateCatalog({variants:[model,{...model,id:'synthetic/test-model:q8',quantization:'Q8_0'}],profiles,contextTokens:8192,cacheTypeK:'q8_0',cacheTypeV:'q4_0',quantization:'Q4_K_M'});
 assert.equal(r.matchingVariants,1);assert.equal(r.rows[0].profiles.length,3);
 assert.equal(r.rows[0].profiles[0].estimate.placement,'fully-gpu-resident');
 assert.equal(r.rows[0].profiles[1].estimate.placement,'fully-gpu-resident');
 assert.equal(r.rows[0].profiles[2].estimate.placement,'cpu-only');
 for(const p of r.rows[0].profiles)assert.notEqual(p.estimate.runtime.state,'supported');
 assert.equal(r.rows[0].model.weightBytes,model.weightBytes);
 assert.equal(simulateCatalog({variants:[model],profiles,quantization:'nonexistent'}).matchingVariants,0);
});
test('CAD cost math uses supplied watts, hours, price and generation assumptions only',()=>{
 const r=economics({purchaseCAD:500,electricityCADPerKWh:.1,assumedWatts:100,assumedTokensPerSecond:50,annualHours:1000});
 assert.equal(r.annualEnergyKWh,100);assert.equal(r.annualElectricityCAD,10);assert.equal(r.firstYearPurchasePlusElectricityCAD,510);
 assert.ok(Math.abs(r.electricityCADPerMillionGeneratedTokens-0.05555555)<1e-6);
 assert.equal(r.purchaseCADPerAssumedTokenPerSecond,10);
 assert.equal(economics({purchaseCAD:500}).annualElectricityCAD,null);
 assert.throws(()=>economics({assumedTokensPerSecond:0}));
});
test('read-only simulator endpoint and chart assets return labeled estimates, never mutate store',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'badgr-sim-'));let d;
 try{
  const initial=await openStore(dir),r=envelope('catalog',{variants:[model]});initial.add(r);initial.close();
  d=await createDashboard({dir,port:0});
  const qs=new URLSearchParams({catalog:r.id,profiles:JSON.stringify([SIMULATOR_PRESETS[0]]),context:'4096',cacheK:'f16',cacheV:'f16'});
  const reply=await fetch(d.url+'/api/simulate?'+qs);assert.equal(reply.status,200);
  const observed=await reply.json();assert.equal(observed.source,'hypothetical-memory-estimates-not-measurements');assert.equal(observed.rows.length,1);
  assert.equal((await fetch(d.url+'/api/records').then(r=>r.json())).records.length,1);
  assert.equal((await fetch(d.url+'/charts.js')).status,200);assert.equal((await fetch(d.url+'/simulator-ui.js')).status,200);
  qs.set('profiles','{"oops":true}');assert.equal((await fetch(d.url+'/api/simulate?'+qs)).status,400);
 }finally{await d?.close();rmSync(dir,{recursive:true,force:true});}
});
test('matched plots omit missing measurements and do not invent bar values',()=>{
 const data=measuredChartRows({rows:[{model:'A',framework:'reference',strictSuccesses:1,cases:2,strictRate:.5,correctTasksPerMinute:3,medianLatencySeconds:null},{model:'B',strictRate:null,correctTasksPerMinute:null}]});
 assert.equal(data.length,1);assert.equal(data[0].accuracy,50);assert.equal(data[0].throughput,3);assert.equal(data[0].latency,null);
});
