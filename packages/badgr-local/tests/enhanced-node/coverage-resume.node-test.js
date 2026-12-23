import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {openStore,envelope} from '../../src/enhanced/store.js';
import {coverageManifest,runCoverageBatch,planCoverage,recoverCoverage} from '../../src/enhanced/coverage-resume.js';
import {DOMAIN_PROTOCOL} from '../../src/enhanced/domain-scorecard.js';
import {PROFESSIONAL_PROTOCOL} from '../../src/enhanced/professional-work.js';
const X='a'.repeat(64),Y='b'.repeat(64), REV='c'.repeat(40);
const sandbox={verified:true,adapter:'rootless-podman',imageId:'sha256:'+X,memoryMiB:256,cpus:1,maxPids:64};
const adapter={kind:'llama.cpp-cpu',model:'fixture'};
const budget={context:4096,maxTokens:768};
const base={protocol:DOMAIN_PROTOCOL,artifactSha256:X,revision:REV,instance:X,engine:{executable:X,version:'fixture',libraries:[]},hardware:{cpu:'fictional'},launchConfig:{contextTokens:4096},actualConfig:{contextTokens:4096},args:['-m','model','--port','123','--api-key','redacted'],sandbox,budget,adapter,runnerHashes:Object.fromEntries(['agent.js','runtime.js','scheduled-workflow.js','coverage-resume.js','domain-scorecard.js','professional-work.js','fixtures/suites.js'].map(k=>[k,X])),residency:'cpu-reported'};
const ident=extra=>coverageManifest({...base,...extra});
const rawHash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function trial(c,identity,status='completed'){
 return {id:c.id,version:c.version,category:c.category,mode:c.mode,seed:c.seed,budget:identity.manifest.budget,model:adapter.model,adapter:adapter.kind,framework:'reference',frameworkVersion:null,fixtureHash:rawHash(c.fixture),...(c.priorMessages?{priorMessagesHash:rawHash(c.priorMessages)}:{}),isolation:c.mode==='agent'?sandbox:null,status,strictSuccess:status==='completed',elapsedSeconds:2};
}
async function withStore(fn){const home=await fs.mkdtemp(path.join(os.tmpdir(),'coverage-fixture-')),store=await openStore(home);try{await fn(store)}finally{store.close();await fs.rm(home,{recursive:true,force:true})}}
async function batch(store,identity,cap,choose=()=> 'completed',guard=true){
 const scheduleRunId=randomUUID(),record=(kind,payload)=>{const row=envelope(kind,{...payload,scheduleRunId,artifactId:'sha256:'+identity.manifest.artifactSha256});store.add(row);return row.id};
 const result=await runCoverageBatch({identity,store,adapter,sandbox,batchCap:cap,maxStudyMs:900000,record,suite:async({cases})=>({results:cases.map(c=>trial(c,identity,choose(c)))})});
 const batchId=record('plan',result);
 record('plan',{kind:'scheduled-result',completed:guard,reportIds:[batchId],memorySafety:{breach:guard?null:{code:'guard'},cleanup:{confirmed:true}}});
 return result;
}
test('exact identity normalizes ephemeral port and key, revision/engine/budget/hardware/protocol mismatch cannot merge',()=>{
 const a=ident(),same=ident({args:['-m','other','--port','321','--api-key','other']});assert.equal(a.cohortId,same.cohortId);
 for(const change of [{revision:'d'.repeat(40)},{artifactSha256:Y},{engine:{...base.engine,executable:Y}},{budget:{...budget,temperature:.3}},{hardware:{cpu:'other'}},{protocol:PROFESSIONAL_PROTOCOL},{sandbox:{...sandbox,imageId:'sha256:'+Y}}])assert.notEqual(a.cohortId,ident(change).cohortId);
 assert.throws(()=>ident({revision:null}),/Exact/);assert.throws(()=>ident({sandbox:{verified:false}}),/sandbox/);
});
test('three bounded batches finish v1 without replaying a completed ID; genuine failures retained',async()=>withStore(async store=>{
 const i=ident(),a=await batch(store,i,9,()=> 'model_failure'),b=await batch(store,i,9),c=await batch(store,i,9);
 assert.equal(a.coverageReport.measured,9);assert.equal(b.coverageReport.measured,18);assert.equal(c.coverageReport.measured,27);assert.equal(c.coverageReport.strictSuccesses,18);
 assert.equal(c.coverageReport.complete,true);assert.equal(new Set([...a.plannedCaseIds,...b.plannedCaseIds,...c.plannedCaseIds]).size,27);
 assert.equal(planCoverage({store,identity:i,batchCap:9,remainingMs:300000}).selected.length,0);
 assert.equal(recoverCoverage({store,identity:ident({revision:'d'.repeat(40)})}).known.size,0);
}));
test('professional invalid infrastructure or cancelled case is unmeasured; guard-failed batches not reused',async()=>withStore(async store=>{
 const i=ident({protocol:PROFESSIONAL_PROTOCOL}),a=await batch(store,i,8,()=> 'infrastructure_failure');
 assert.equal(a.coverageReport.measured,0);
 const b=await batch(store,i,8,()=> 'completed',false);assert.equal(b.newMeasured,8);
 assert.equal(recoverCoverage({store,identity:i}).known.size,0);
 const c=await batch(store,i,8);assert.equal(c.coverageReport.measured,8);
 assert.equal(planCoverage({store,identity:i,batchCap:8,remainingMs:61000}).selected.length,2);
}));
test('missing lifecycle or corrupt linked trial fails closed rather than scheduling repeats',async()=>withStore(async store=>{
 const i=ident(),row=envelope('plan',{kind:'coverage-batch',cohortId:i.cohortId,manifest:i.manifest,scheduleRunId:randomUUID(),artifactId:'sha256:'+X,trialRefs:[],plannedCaseIds:[],attemptedCaseIds:[]});store.add(row);
 assert.throws(()=>recoverCoverage({store,identity:i}),/Missing enclosing/);
}));
