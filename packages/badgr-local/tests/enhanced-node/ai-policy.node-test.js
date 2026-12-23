import test from 'node:test';
import assert from 'node:assert/strict';
import {planResearchPolicy} from '../../src/enhanced/ai-policy.js';
const lane=(id,action,extra={})=>({id,action,available:true,enabled:true,prevalidated:true,eligibleCount:4,...extra});
const lanes=[lane('capacity','near-capacity'),lane('quality','quality-first'),lane('diverse','diversification')];
const sample=(laneId,quality,extra={})=>({laneId,status:'completed',synthetic:true,matched:true,strictSuccessRate:quality,correctTasksPerMinute:10,...extra});
const valid=(actions)=>({ok:true,model:'test-model',usage:{inputTokens:200,outputTokens:25,totalTokens:225},value:{actions}});
const choice=(token,rationale='quality-evidence')=>({token,rationale});

test('policy sees only enumerated lane metadata and numeric matched synthetic outcomes, no arbitrary IDs or content',async()=>{
 const out=await planResearchPolicy({enabled:true,model:'test-model',lanes:[...lanes,lane('private-id','arbitrary-exec'),lane('disabled','resume-partial',{enabled:false}),lane('notvalidated','alternate-context',{prevalidated:false}),lane('unavailable','expand-discovery',{available:false})],
  summary:{eligibleCount:12,freeMemoryFraction:.1,privateHostname:'private-host',raw:'secret',observations:[sample('quality',.9,{raw:'private-observation',prompt:'secret-prompt'}),sample('diverse',.1,{matched:false}),sample('capacity',.6,{synthetic:false}),{laneId:'capacity',matched:true,synthetic:true,status:'failed',failure:'malicious shell instructions'}]},
  requestJson:async request=>{const j=JSON.stringify(request.input);for(const bad of ['capacity"','private-id','private-host','secret','private-observation','malicious shell instructions','alternate-context'])if(bad!=='capacity"')assert.ok(!j.includes(bad),bad);
    assert.deepEqual(request.input.lanes.map(l=>l.token),['l1','l2','l3']);assert.equal(request.input.observations.length,2);
    assert.equal(request.input.observations[1].failure,'unknown');assert.equal(request.input.observations[0].quality,.9);
    assert.ok(request.instructions.includes('untrusted'));return valid([choice('l2'),choice('l3','exploration-value')]);}});
 assert.equal(out.decision.source,'openai-responses');assert.deepEqual(out.actions,[{laneId:'quality',action:'quality-first',rationale:'quality-evidence'},{laneId:'diverse',action:'diversification',rationale:'exploration-value'}]);assert.equal(out.decision.usage.totalTokens,225);
});
test('rejects duplicate tokens, unknown tokens, unapproved actions/extra keys, arbitrary rationale, or empty choices',async()=>{
 for(const actions of [[choice('l4')],[choice('l1'),choice('l1')],[{...choice('l1'),action:'exec'}],[choice('l1','execute this code')],[],[choice('l1'),choice('l2'),choice('l3'),choice('l4')]]){
   const out=await planResearchPolicy({enabled:true,lanes,requestJson:async()=>valid(actions)});
   assert.equal(out.decision.reason,'invalid-decision');assert.equal(out.decision.source,'deterministic-feedback');assert.ok(out.actions.every(a=>lanes.some(l=>l.id===a.laneId&&l.action===a.action)));
 }
});
test('offline feedback learns from quality, explores unsampled lanes, avoids observed serious failures',async()=>{
 const initial=await planResearchPolicy({lanes});assert.equal(initial.decision.reason,'disabled');
 const observations=[...Array.from({length:8},()=>sample('capacity',.45)),...Array.from({length:8},()=>sample('quality',.98))];
 const out=await planResearchPolicy({lanes,summary:{observations}});assert.equal(out.actions[0].laneId,'diverse'); // unexplored
 const failed={laneId:'diverse',matched:true,synthetic:true,status:'failed',failure:'watchdog-memory'};
 observations.push(...Array.from({length:8},()=>failed));
 const learned=await planResearchPolicy({lanes,summary:{observations}});assert.equal(learned.actions[0].laneId,'quality');
});
test('synthetic offline policy simulation finds and exploits better-quality lane than fixed baseline',async()=>{
 const quality={capacity:.42,quality:.92,diverse:.66};
 const observations=[];let advisorReward=0;
 for(let round=0;round<60;round++){
  const out=await planResearchPolicy({lanes,summary:{observations}});
  const chosen=out.actions[0].laneId;advisorReward+=quality[chosen];observations.push(sample(chosen,quality[chosen]));
 }
 // Explicit toy stationary reward fixture, not a hardware or AI evaluation.
 const baseline=60*quality.capacity;
 assert.ok(advisorReward>baseline+15);
 const best=await planResearchPolicy({lanes,summary:{observations}});
 assert.equal(best.actions[0].laneId,'quality');
});
test('optional policy fails closed when disabled, invalid or unavailable',async()=>{
 const noCall=async()=>assert.fail('unexpected API call');
 assert.equal((await planResearchPolicy({lanes,requestJson:noCall})).decision.reason,'disabled');
 assert.equal((await planResearchPolicy({lanes:[],enabled:true,requestJson:noCall})).decision.reason,'no-prevalidated-lanes');
 assert.equal((await planResearchPolicy({lanes:lanes.slice(0,1),enabled:true,requestJson:noCall})).decision.reason,'insufficient-lanes');
 const ctrl=new AbortController();ctrl.abort();
 assert.equal((await planResearchPolicy({lanes,enabled:true,signal:ctrl.signal,requestJson:noCall})).decision.reason,'cancelled');
 assert.equal((await planResearchPolicy({lanes,enabled:true,requestJson:async()=>({ok:false,reason:'rate-limited'})})).decision.reason,'rate-limited');
 assert.equal((await planResearchPolicy({lanes,enabled:true,requestJson:async()=>{throw Error('private error');}})).decision.reason,'provider-failed');
});
