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
import {ENGINE_HASH_LIMITS,checkHashFile,parseEngineMappings,assertMappedIdentity,lockedHash} from '../../src/enhanced/coverage-resume.js';
test('reported large CUDA library fits bounded streaming fingerprint without allocating it',()=>{
 const regular={isFile:()=>true,size:861379736n};
 assert.throws(()=>checkHashFile(regular,512*2**20),/byte limit/);
 assert.doesNotThrow(()=>checkHashFile(regular,ENGINE_HASH_LIMITS.maxFileBytes));
 for(const st of [{...regular,size:0n},{...regular,size:2n**31n+1n},{...regular,isFile:()=>false}])assert.throws(()=>checkHashFile(st,ENGINE_HASH_LIMITS.maxFileBytes),/Unverified/);
 assert.equal(ENGINE_HASH_LIMITS.maxTotalBytes,3*2**30);
});
test('engine mappings prove pathname and device/inode identity and reject deleted or conflicting files',()=>{
 const line='7f00-7f01 r-xp 00000000 08:01 1234 /example/libggml-cuda.so';
 const [m]=parseEngineMappings(line+'\n'+line+'\n7f01-7f02 r-xp 00000000 08:01 23 /unrelated/libother.so');
 assert.equal(m.ino,1234n);assert.equal(m.major,8n);assert.equal(m.minor,1n);
 assert.doesNotThrow(()=>assertMappedIdentity({ino:1234n,dev:2049n},m));
 assert.throws(()=>assertMappedIdentity({ino:1235n,dev:2049n},m),/identity changed/);
 assert.throws(()=>parseEngineMappings(line+' (deleted)'),/Unverified mapped/);
 assert.throws(()=>parseEngineMappings(line+'\n'+line.replace('1234','1235')),/Conflicting/);
});
test('bounded runtime hash reads actual complete content, decrements aggregate budget, refuses cancellation and aliases',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'coverage-runtime-'));try{
  const f=path.join(dir,'engine.so'),data=Buffer.alloc(2*1024*1024+13,42),remaining={bytes:data.length+1};
  await fs.writeFile(f,data);
  assert.equal(await lockedHash(f,{remaining}),createHash('sha256').update(data).digest('hex'));
  assert.equal(remaining.bytes,1);await assert.rejects(lockedHash(f,{remaining}),/total byte limit/);
  const stop=new AbortController();stop.abort();await assert.rejects(lockedHash(f,{signal:stop.signal}),/abort/i);
  if(process.platform==='linux'){const link=path.join(dir,'alias.so');await fs.symlink(f,link);await assert.rejects(lockedHash(link));}
  await assert.rejects(lockedHash(dir),/Unverified runtime file/);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
import {verifyHashProofs} from '../../src/enhanced/coverage-resume.js';
test('earlier runtime library reassessed at end of the complete hash sequence',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'coverage-runtime-mutation-'));try{
  const a=path.join(dir,'libggml-first.so'),b=path.join(dir,'libggml-second.so');
  await fs.writeFile(a,'first');await fs.writeFile(b,Buffer.alloc(2*1024*1024,42));
  const first=await lockedHash(a,{returnProof:true});
  // Replace content in place without changing inode or file size, ensuring the
  // earlier saved digest cannot be reused even though the mapping is unchanged.
  await fs.writeFile(a,'other');
  const second=await lockedHash(b,{returnProof:true});
  await assert.rejects(verifyHashProofs([first,second]),/changed after fingerprint/);
  await assert.doesNotReject(verifyHashProofs([await lockedHash(a,{returnProof:true}),second]));
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
import {collectCoverageIdentity} from '../../src/enhanced/coverage-resume.js';
test('coverage collector fails before file hashing if adapter transport label differs from exact native runtime',async()=>{
 const candidate={revision:REV,backend:{kind:'llama.cpp-cuda'}};
 await assert.rejects(collectCoverageIdentity({candidate,adapter:{kind:'llama.cpp'},hashEngine:()=>{throw Error('must not hash')}}),/native adapter identity mismatch/);
});
