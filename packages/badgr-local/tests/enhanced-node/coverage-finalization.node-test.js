import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {openStore,envelope,stableHash} from '../../src/enhanced/store.js';
import {verifyRunnerSource,validSourceProof,finalizeCoverageBatch,verifyFinalizationChain} from '../../src/enhanced/coverage-finalization.js';
const X='a'.repeat(64),C='b'.repeat(40);
const files=[{path:'packages/badgr-local/src/enhanced/coverage-finalization.js',sha256:X,gitBlob:C}];
const proof={protocol:'verified-git-closure-v1',commit:C,files,closureDigest:stableHash(files)};
const guard={kind:'llama.cpp-cpu',breach:null,cleanup:{confirmed:true},killRequested:false,swapoutDelta:0,devicePeakBytes:100,peakRssBytes:100,ceilingBytes:200,hostReserveBytes:50,gpuReserveBytes:0,minHostAvailableBytes:100,processSamples:4,sampleIntervalMs:200,residency:'cpu'};
const hardware={platform:'linux',architecture:'x64',release:'fixture',memory:{totalBytes:500},cpu:{model:'fixture'}};
async function withStore(fn){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'finalize-test-')),store=await openStore(dir);try{await fn(store,dir)}finally{store.close();await fs.rm(dir,{recursive:true,force:true})}}
const add=(store,kind,payload)=>{const r=envelope(kind,payload);store.add(r);return r.id};
function make(store,caseId,measured,overrides={}){
 const manifest={runnerSourceProof:proof,engine:{version:'fixture'},residency:'cpu',hardware},cohortId=stableHash(manifest),scheduleRunId='schedule-'+measured,artifactId='sha256:'+X;
 const trialId=add(store,'agent',{kind:'coverage-trial',cohortId,scheduleRunId,artifactId,trial:{id:caseId}});
 const b={kind:'coverage-batch',cohortId,manifest,scheduleRunId,artifactId,trialRefs:[{caseId,trialId}],attemptedCaseIds:[caseId],coverageReport:{expected:3,measured},rejectedHistoryIds:[]};
 const batchId=add(store,'plan',b),lifeId=add(store,'plan',{kind:'scheduled-result',scheduled:true,completed:true,failure:null,scheduleRunId,artifactId,reportIds:[batchId],memorySafety:guard,engineEvidence:{version:'fixture'},hardware,...overrides});
 return {batchId,lifecycleId:lifeId,cohortId};
}
test('actual clean git proof from tracked closure; dirty/untracked changes refuse',async()=>withStore(async(_store,dir)=>{
 const target=path.join(dir,'repo');await fs.mkdir(path.join(target,'packages/badgr-local/src/enhanced'),{recursive:true});
 await fs.writeFile(path.join(target,files[0].path),'fixture source\n');await fs.writeFile(path.join(target,'package-lock.json'),'{}\n');
 const git=(...args)=>execFileSync('git',['-C',target,...args],{stdio:'pipe'});
 git('init','-q');git('add','.');git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','fixture');
 const p=await verifyRunnerSource({cwd:target});assert(validSourceProof(p));assert.equal(p.commit,git('rev-parse','HEAD').toString().trim());
 await fs.writeFile(path.join(target,files[0].path),'changed\n');assert.equal(await verifyRunnerSource({cwd:target}),null);
 git('restore',files[0].path);await fs.writeFile(path.join(target,'untracked.txt'),'x');assert.equal(await verifyRunnerSource({cwd:target}),null);
}));
test('append-only finalization links exact trial, batch, lifecycle, guard, prior digest and counts',async()=>withStore(async store=>{
 const one=make(store,'one',1),p=await finalizeCoverageBatch({store,...one,verifySource:async()=>proof});assert.equal(p.sequence,1); const id=add(store,'plan',p);
 const two=make(store,'two',2),q=await finalizeCoverageBatch({store,...two,verifySource:async()=>proof});assert.equal(q.previousFinalizationDigest,stableHash(store.get(id)));add(store,'plan',q);
 assert.equal(verifyFinalizationChain(store,one.cohortId).known.size,2);
 await assert.rejects(finalizeCoverageBatch({store,...two,verifySource:async()=>proof}),/already finalized/);
 const duplicate=make(store,'two',3);await assert.rejects(finalizeCoverageBatch({store,...duplicate,verifySource:async()=>proof}),/duplicate/);
}));
test('changed source, swapped guard, insufficient samples and changed guard settings fail closed',async()=>withStore(async store=>{
 const one=make(store,'one',1);
 assert.equal(await finalizeCoverageBatch({store,...one,verifySource:async()=>({...proof,commit:'d'.repeat(40)})}),null);
 assert.equal(await finalizeCoverageBatch({store,...one,verifySource:async()=>null}),null);
 add(store,'plan',await finalizeCoverageBatch({store,...one,verifySource:async()=>proof}));
 const two=make(store,'two',2,{memorySafety:{...guard,swapoutDelta:1}});
 assert.equal(await finalizeCoverageBatch({store,...two,verifySource:async()=>proof}),null);
 const three=make(store,'three',2,{memorySafety:{...guard,processSamples:1}});
 assert.equal(await finalizeCoverageBatch({store,...three,verifySource:async()=>proof}),null);
 const four=make(store,'four',2,{memorySafety:{...guard,ceilingBytes:201}});
 await assert.rejects(finalizeCoverageBatch({store,...four,verifySource:async()=>proof}),/Changed cohort guard settings|Unfinalized preceding accepted batch/);
}));
test('tampered digest or fork fails chain verification',async()=>withStore(async store=>{
 const one=make(store,'one',1),p=await finalizeCoverageBatch({store,...one,verifySource:async()=>proof});
 add(store,'plan',{...p,guardDigest:X});
 assert.throws(()=>verifyFinalizationChain(store,one.cohortId),/Invalid immutable/);
}));
