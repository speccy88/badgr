import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stableHash} from '../../src/enhanced/store.js';
import {configurationScope,researchArtifactKey} from '../../src/enhanced/config-research.js';
import {failedCohortProof} from '../../src/enhanced/failed-cohort-retirement-proof.js';
const sha='a'.repeat(64),scope='b'.repeat(64),now=Date.parse('2026-12-24T08:00:00Z'),G=2**30;
const hardware={platform:'linux',runtimes:{'llama.cpp-cuda':{version:'fixture'}}},runtime='llama.cpp-cuda',settings={researchMode:'balanced',researchKnobs:'all',ssdMode:'off',benchmarkMode:'agent',maxResearchConfigs:2,maxMemoryGiB:8,binary:'fixture',fitPolicy:'maximum-capacity'};
const scopeFor=h=>stableHash(h)===stableHash(hardware)?scope:'wrong';
function fixture(){
 const state={attempts:{},owned:{},domainReacquisitions:{},coverageReuse:{},practicalFollowups:{},coverageCompletion:{active:null,used:{}}},rows=[];
 const own={sha256:sha,file:'/fixture/model.gguf',size:100,dev:1,ino:2,cacheEvictionEligible:true,sourceVariant:{source:'huggingface',repo:'fixture/model',revision:'a'.repeat(40),complete:true,format:'gguf',weightBytes:100,files:[{path:'model.gguf',sha256:sha,sizeBytes:100}]}};
 state.owned[sha]=own;
 const cfgs=[{id:'baseline',launchConfig:{gpuLayers:10000},eligible:true,fit:{allowed:true}},{id:'kv-q8',launchConfig:{gpuLayers:10000,cacheTypeK:'q8_0'},eligible:true,fit:{allowed:true}}];
 const preview={settings,hardware,runtime,scope,candidates:[{sha256:sha,installed:false,acquired:{owned:true,resumeBytes:0},configurationPlanVerified:true,configurations:cfgs}]};
 const create=(cfg,i)=>{
  const s=configurationScope(scope,{binary:settings.binary,version:'fixture',fitPolicy:settings.fitPolicy,configuration:cfg}),key=researchArtifactKey(s,sha),common={scheduled:true,artifactId:'sha256:'+sha,scheduleRunId:'schedule-'+i,automationIdentity:key,benchmarkMode:'agent',model:'fixture/model',hardware};
  const life={id:'life-'+i,kind:'plan',at:new Date(now-1000).toISOString(),payload:{...common,kind:'scheduled-result',runId:common.scheduleRunId,stage:i?'coverage-resume':'load',completed:false,failure:'guard failure',reportIds:[],memorySafety:{kind:runtime,ceilingBytes:8*G,cleanup:{attempted:true,confirmed:true},processSamples:6,peakSwapBytes:0,baselineSwapouts:50,swapoutDelta:1,killRequested:true,killAccepted:true,residency:i?'gpu-reported-full':null,strictCudaEvidence:{state:'verified'},breach:{code:'host_swap_pressure',phase:i?'inference':'loading'}}}};
  state.attempts[key]={sha256:sha,scope:s,workloadScope:scope,configuration:cfg,status:'failed',attempt:1,archiveIds:[life.id],retryAt:new Date(now-1).toISOString()};
  rows.push(life);return {life,common,key};
 };
 const a=create(cfgs[0],0),b=create(cfgs[1],1);
 const manifest={artifactSha256:sha,protocol:'coverage-resume-v1',fixtureProtocol:'domain-scorecard-v1'},cohortId=stableHash(manifest),trial={id:'coverage-trial',kind:'agent',payload:{...b.common,kind:'coverage-trial',cohortId,fixtureProtocol:manifest.fixtureProtocol,trial:{id:'case-a',status:'completed',score:1}}};
 const batch={id:'coverage-batch',kind:'plan',payload:{...b.common,kind:'coverage-batch',cohortId,manifest,status:'partial',priorMeasured:0,newMeasured:1,coverageReport:{complete:false,expected:27,measured:1},trialRefs:[{caseId:'case-a',caseFingerprint:'c'.repeat(64),trialId:trial.id}]}};
 const unavailable={id:'unavailable',kind:'plan',payload:{...b.common,kind:'coverage-finalization-unavailable',batchId:batch.id,lifecycleId:b.life.id,reason:'source-or-guard-proof-unavailable'}};
 b.life.payload.reportIds.push(batch.id);rows.push(batch,trial,unavailable);
 const store={get:id=>rows.find(r=>r.id===id),list:({kind,payloadKind}={})=>rows.filter(r=>(!kind||r.kind===kind)&&(!payloadKind||r.payload.kind===payloadKind)),listScheduledAutomation:key=>rows.filter(r=>r.payload.kind==='scheduled-result'&&r.payload.automationIdentity===key),findLatestScheduledAutomation:key=>store.listScheduledAutomation(key)[0],findCompletedAutomation:key=>store.listScheduledAutomation(key).find(r=>r.payload.completed),findCoverageLifecycle:id=>{const a=rows.filter(r=>r.payload.kind==='scheduled-result'&&r.payload.scheduleRunId===id);return a.length===1?a[0]:null;},listCoverageFinalizations:id=>rows.filter(r=>r.payload.kind==='coverage-finalization'&&r.payload.cohortId===id),retirementHistoryEvidence:()=>rows.map(r=>({id:r.id,target:r.payload.artifactId==='sha256:'+sha,finalization:r.payload.kind==='coverage-finalization'}))};
 const verify=()=>failedCohortProof({state,store,preview,sha,scopeFor,now});
 return {state,preview,store,rows,a,b,batch,trial,unavailable,verify,own};
}
test('all failed native configurations with clean guard and exact partial coverage receipt preserve raw record digests',()=>{
 const f=fixture(),before=stableHash({state:f.state,rows:f.rows}),r=f.verify();
 assert.equal(r.guardedMeasurementCount,0);assert.equal(r.partialCoverageTrialCount,1);assert(r.rawRecordsPreserved);assert.equal(r.records.length,5);assert.equal(r.attempts.length,2);assert.equal(stableHash({state:f.state,rows:f.rows}),before);
});
test('failed cohort retirement proof refuses pending retry, unknown cleanup, hold, best, unmatched configuration and independent evidence',()=>{
 for(const mutate of [
  f=>f.state.attempts[f.a.key].retryAt=new Date(now+1000).toISOString(),
  f=>f.state.attempts[f.a.key].resourceDeferred=true,
  f=>f.state.best={sha256:sha},
  f=>f.state.coverageCompletion.active={artifactSha:sha},
  f=>f.a.life.payload.memorySafety.cleanup.confirmed=false,
  f=>f.a.life.payload.completed=true,
  f=>f.preview.candidates[0].configurations[0].launchConfig.gpuLayers=99,
  f=>f.rows.push({id:'independent',kind:'agent',payload:{kind:'trial',artifactId:'sha256:'+sha}}),
  f=>f.rows.push({id:'finalized',kind:'plan',payload:{kind:'coverage-finalization',artifactId:'sha256:'+sha,cohortId:f.batch.payload.cohortId,batchId:f.batch.id}}),
  f=>f.rows.splice(f.rows.indexOf(f.unavailable),1),
  f=>f.trial.payload.trial.id='different',
  f=>f.batch.payload.priorMeasured=1,
  f=>f.store.retirementHistoryEvidence=()=>Array.from({length:9998},(_,i)=>({id:String(i)}))
 ]){const f=fixture();mutate(f);assert.throws(f.verify);}
});
