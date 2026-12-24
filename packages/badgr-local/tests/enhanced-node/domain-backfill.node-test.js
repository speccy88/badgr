import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stableHash} from '../../src/enhanced/store.js';
import {selectDomainBackfill,verifyDomainBackfillLink,guardedDomainBaseline,loadDomainBackfillReservation} from '../../src/enhanced/domain-backfill.js';
import {reserveCoverageReuse,settleCoverageReuse} from '../../src/enhanced/coverage-reuse-queue.js';
const sha='a'.repeat(64),rev='b'.repeat(40),now=Date.parse('2031-01-01'),runtime='llama.cpp-cpu';
const files=[{path:'packages/badgr-local/src/enhanced/agent.js',sha256:sha,gitBlob:rev}],sourceProof={protocol:'verified-git-closure-v1',commit:rev,files,closureDigest:stableHash(files)};
function fixture(){
 const cfg={contextTokens:4096,gpuLayers:0},hardware={source:'detected',platform:'linux',release:'test',architecture:'x64',cpu:{model:'fixture',logicalCores:2},memory:{totalBytes:8*2**30,unified:false},gpus:[],runtimes:{[runtime]:{version:'test'}}};
 const common={scheduled:true,artifactId:'sha256:'+sha,scheduleRunId:'schedule',automationIdentity:'baseline'};
 const life={id:'l',kind:'plan',payload:{...common,kind:'scheduled-result',completed:true,reportIds:['q'],hardware,engineEvidence:{version:'test'},memorySafety:{kind:runtime,breach:null,cleanup:{attempted:true,confirmed:true},killRequested:false,swapoutDelta:0,devicePeakBytes:100,peakRssBytes:100,ceilingBytes:8*2**30,hostReserveBytes:50,minHostAvailableBytes:100,processSamples:4,sampleIntervalMs:200,sampleTimeoutMs:1000}}};
 const q={id:'q',kind:'agent',payload:{...common,kind:'run',level:'quick',requestedCases:4,completedCases:4,summary:{attempted:4,measured:4,disabled:0,cancelled:0,infrastructureFailures:0,strictSuccessRate:0},profileConfig:{runtimeKind:runtime,launchConfig:cfg,budget:{context:4096,timeoutMs:30000,maxTokens:768,requestTimeoutMs:30000}}}};
 const rows=[life,q],store={get:id=>rows.find(r=>r.id===id),list:()=>rows};
 const state={attempts:{baseline:{status:'completed',sha256:sha,archiveIds:['l'],configuration:{launchConfig:cfg}}},owned:{[sha]:{sha256:sha,file:'/fixture'}},coverageReuse:{}};
 const candidate={id:'c',sha256:sha,variant:{revision:rev},fit:{allowed:true},installed:false};
 const settings={domainBackfill:true,domainStudyPolicy:'all-completed',domainResume:true,ssdMode:'off',domainTier:'screen',contextTokens:4096,maxMemoryGiB:8,stagedStudyHours:48,domainMinutes:10,maxJobMinutes:10};
 return {settings,state,store,candidates:[candidate],hardware,runtime,sourceProof,retained:()=>true,verifyOwned:async()=>true,now,remainingMs:600000,rows,life,q,candidate};
}
test('retained old guarded archive selects new domain lane even low quick score; never repeats or mutates baseline',async()=>{
 const f=fixture(),before=stableHash(f.state.attempts),c=await selectDomainBackfill(f);assert(c);assert.equal(c.known,0);assert.equal(c.backfill.revision,rev);
 const m={...guardedDomainBaseline(f.store,'l').execution,revision:rev,runnerSourceProof:sourceProof,fixtureProtocol:'domain-scorecard-v1'};
 assert(verifyDomainBackfillLink(f.store,c.backfill,m));assert.throws(()=>verifyDomainBackfillLink(f.store,c.backfill,{...m,revision:'c'.repeat(40)}));
 reserveCoverageReuse(f.state,c,now);assert.equal(await selectDomainBackfill(f),null);assert.equal(stableHash(f.state.attempts),before);
 assert.equal(settleCoverageReuse(f.state,c.cohortId,{now,store:f.store,lifecycle:null}).status,'unknown-cleanup');
});
test('all prior domain records including partial, missing guards/pins, retention and time fail closed',async()=>{
 for(const mutate of [f=>f.settings.domainBackfill=false,f=>f.candidate.variant.revision='main',f=>f.candidate.fit.allowed=false,f=>f.candidate.hostLoading={allowed:false},f=>f.retained=()=>false,f=>f.verifyOwned=async()=>false,f=>f.remainingMs=320000,f=>f.life.payload.memorySafety.swapoutDelta=1,f=>f.q.payload.summary.measured=3,f=>f.state.attempts.baseline.archiveIds=[],f=>f.rows.push({id:'d',payload:{artifactId:'sha256:'+sha,level:'domain-scorecard-v1'}})]){
 const f=fixture();mutate(f);assert.equal(await selectDomainBackfill(f),null);
 }
});

test('nested launch gate requires current process lock, durable exact reservation, canonical owned path and unchanged current source',async()=>{const f=fixture(),home=await fs.mkdtemp(path.join(os.tmpdir(),'backfill-lock-'));try{
 const file=path.join(home,'managed-models','model.gguf');await fs.mkdir(path.dirname(file));await fs.writeFile(file,'fixture');f.state.owned[sha].file=file;f.state.schema=1;
 const c=await selectDomainBackfill(f),identity=reserveCoverageReuse(f.state,c,now),candidate={sha256:sha,revision:rev,modelPath:file,backend:{kind:runtime,config:c.launchConfig}},args={home,identity,candidate,store:f.store,hardware:f.hardware,now};
 await fs.writeFile(path.join(home,'automation-state.json'),JSON.stringify(f.state),{mode:0o600});
 await assert.rejects(loadDomainBackfillReservation(args));
 await fs.writeFile(path.join(home,'run.lock'),JSON.stringify({host:os.hostname(),pid:process.pid,token:'fixture'}),{mode:0o600});
 assert.deepEqual(await loadDomainBackfillReservation(args),c.backfill);
 await assert.rejects(loadDomainBackfillReservation({...args,candidate:{...candidate,revision:'c'.repeat(40)}}));
 const m={...guardedDomainBaseline(f.store,'l').execution,revision:rev,runnerSourceProof:sourceProof,fixtureProtocol:'domain-scorecard-v1'};
 assert.throws(()=>verifyDomainBackfillLink(f.store,c.backfill,{...m,runnerSourceProof:{...sourceProof,commit:'c'.repeat(40)}}));
 }finally{await fs.rm(home,{recursive:true,force:true})}});

test('historical verification retains exact native kind/config/engine equality and labels mismatches without values',async()=>{
 const f=fixture(),c=await selectDomainBackfill(f),m={...guardedDomainBaseline(f.store,'l').execution,revision:rev,runnerSourceProof:sourceProof,fixtureProtocol:'domain-scorecard-v1'};
 assert(verifyDomainBackfillLink(f.store,c.backfill,m));
 assert.throws(()=>verifyDomainBackfillLink(f.store,c.backfill,{...m,adapter:{kind:'llama.cpp'}}),/mismatch: adapter-kind$/);
 assert.throws(()=>verifyDomainBackfillLink(f.store,c.backfill,{...m,launchConfig:{...m.launchConfig,contextTokens:2048},engine:{version:'private-value'}}),/mismatch: launch-config, engine-version$/);
});
