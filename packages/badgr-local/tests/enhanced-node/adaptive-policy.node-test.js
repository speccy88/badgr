import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareAdaptivePolicy,applyAdaptivePolicy,matchedPolicyHistory} from '../../src/enhanced/adaptive-policy.js';
const scope='exact-matched-workload';
const candidate=(id,relativeCapacity,configuration=null)=>({id,eligible:true,selection:{relativeCapacity,utilization:relativeCapacity*.8},configuration});
const config={baseline:true,launchConfig:{}};
test('simulated matched quality feedback can change fixed prior order, while preserving admission and owned priority',async()=>{
 const near=candidate('near',1),other=candidate('other',.2),blocked={id:'blocked',eligible:false},owned={...candidate('owned',.4),acquired:{owned:true}};
 const rows=[owned,near,other,blocked];const choices=new Map([[near,{configuration:config}],[other,{configuration:config}],[owned,{configuration:config}],[blocked,{configuration:config}]]);
 const entry=(lane,quality)=>({status:'completed',policyLane:lane,workloadScope:scope,benchmarkMode:'agent',measured:4,strictSuccessRate:quality,correctTasksPerMinute:2,archiveIds:['fixture'],memorySafety:{breach:null,cleanup:{confirmed:true}}});
 const attempts={a:entry('near-capacity',0),b:entry('other-family',1),unmatched:{...entry('near-capacity',1),workloadScope:'other-scope'}};
 const prepared=prepareAdaptivePolicy(rows,{choices,attempts,scope,benchmarkMode:'agent',discoveredCount:4});
 assert.equal(prepared.summary.observations.length,2);assert.equal(prepared.lanes.length,2);
 const adaptive=await applyAdaptivePolicy(rows,{prepared,enabled:false});
 assert.deepEqual(adaptive.candidates.map(c=>c.id),['owned','other','near','blocked']);
 assert.equal(adaptive.decision.source,'deterministic-feedback');
 assert.equal(adaptive.decision.actions[0].laneId,'other-family');
 assert.deepEqual(rows.map(c=>c.id),['owned','near','other','blocked']); // unchanged fixed order
});
test('native lane classification uses actual previously planned knobs, never creates new configuration',async()=>{
 const cache=candidate('cache',.8),batch=candidate('batch',.8),base=candidate('base',.8);
 const choices=new Map([[cache,{configuration:{baseline:false,launchConfig:{cacheTypeK:'q8_0'}}}],[batch,{configuration:{baseline:false,launchConfig:{batchSize:256}}}],[base,{configuration:config}]]);
 const p=prepareAdaptivePolicy([cache,batch,base],{choices,attempts:{},scope,benchmarkMode:'agent'});
 assert.deepEqual(p.lanes.map(l=>l.id),['native-cache','native-batch-flash','near-capacity']);
 const r=await applyAdaptivePolicy([cache,batch,base],{prepared:p,enabled:true,planner:async()=>({actions:[{laneId:'unknown',action:'near-capacity',rationale:'quality-evidence'}],decision:{source:'openai-responses'}})});
 assert.equal(r.decision.source,'deterministic-feedback');assert.equal(r.decision.reason,'invalid-or-unavailable-policy');
 assert.ok(r.candidates.every(c=>[cache,batch,base].includes(c)));assert.equal(r.candidates.length,3);
});
test('matched policy history excludes incomplete scores and other benchmark scope, projects only bounded synthetic fields',()=>{
 const a={status:'completed',policyLane:'near-capacity',workloadScope:scope,benchmarkMode:'agent',archiveIds:['secret-path-fixture'],model:'private-fixture',measured:4,strictSuccessRate:.75,correctTasksPerMinute:3,memorySafety:{breach:null,cleanup:{confirmed:true}}};
 const hist=matchedPolicyHistory({a,b:{...a,measured:3},c:{...a,benchmarkMode:'inference'},d:{...a,status:'failed',reason:'watchdog memory at /private/fixture'}},scope,'agent',['near-capacity']);
 assert.equal(hist.length,2);assert.equal(hist[1].failure,'watchdog-memory');assert.ok(!JSON.stringify(hist).includes('private'));assert.ok(!JSON.stringify(hist).includes('secret-path'));
});
