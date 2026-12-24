import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {stableHash,contributionDigest,validateContribution,protocolDigest,AGENTIC_V1_FIXTURE_SHA256} from '../schema.mjs';
import {finalizeCoverageBatch} from '../../packages/badgr-local/src/enhanced/coverage-finalization.js';
import {coverageManifest,runCoverageBatch} from '../../packages/badgr-local/src/enhanced/coverage-resume.js';
import {buildCases} from '../../packages/badgr-local/src/enhanced/fixtures/suites.js';
import {buildAgenticCases} from '../../packages/badgr-local/src/enhanced/fixtures/agentic-rating.js';
import {summarizeTrials} from '../../packages/badgr-local/src/enhanced/tune.js';
import {verifyPrivateCoverageArchive} from '../coverage-audit.mjs';
import {validateDateMetadata} from '../dates.mjs';
import {summarizeGuardedArchive,summarizeGuardedDateMetadata,summarizeAgenticProgress} from '../convert.mjs';
import {syntheticAgenticEvidence} from '../../packages/badgr-local/tests/enhanced-node/fixtures/agentic-evidence.mjs';
const sha='a'.repeat(64),rev='b'.repeat(40),raw=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex'),files=['agent.js','runtime.js','scheduled-workflow.js','coverage-resume.js','domain-scorecard.js','professional-work.js','fixtures/suites.js'];
async function archive({finalized=false,batchCount=3,backfill=false,reacquired=false,companion=false,agentic=false}={}){
 const git=args=>execFileSync('git',args,{maxBuffer:16*2**20});const commit=git(['rev-parse','HEAD']).toString().trim();
 const entries=finalized?git(['ls-tree','-r','-z',commit,'--','packages/badgr-local/src','packages/shared','packages/badgr-local/package.json','package.json','package-lock.json']).toString().split('\0').filter(Boolean).map(x=>{const q=x.match(/^100[67][45][45] blob ([a-f0-9]{40})\t(.+)$/s);return {path:q[2],gitBlob:q[1],sha256:createHash('sha256').update(git(['cat-file','blob',q[1]])).digest('hex')}}).sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0):[];
 const proof=finalized?{protocol:'verified-git-closure-v1',commit,files:entries,closureDigest:stableHash(entries)}:null;
 const hw={...(companion?{source:'detected'}:{}),platform:'linux',architecture:'x64',release:'fixture',memory:{totalBytes:8*2**30,unified:false},cpu:{model:'Intel Core i7',logicalCores:4,physicalCores:null,instructionSets:[]},gpus:[],runtimes:{'llama.cpp-cpu':{version:'1234'}}},adapter={kind:'llama.cpp-cpu',model:'fixture'},sandbox={verified:true,adapter:'rootless-podman',imageId:'sha256:'+sha,memoryMiB:256,cpus:1,maxPids:64};
 const identity=coverageManifest({protocol:agentic?'agentic-rating-v1':'domain-scorecard-v1',artifactSha256:sha,revision:rev,instance:sha,engine:{executable:sha,version:'1234',libraries:[]},hardware:{platform:hw.platform,release:hw.release,architecture:hw.architecture,cpu:hw.cpu,memory:hw.memory,gpus:hw.gpus,runtimeVersion:hw.runtimes['llama.cpp-cpu'].version},launchConfig:{contextTokens:4096},actualConfig:{contextTokens:4096},args:['-m','/private/model.gguf'],sandbox,budget:{context:4096,maxTokens:768},adapter,runnerHashes:Object.fromEntries((agentic?[...files,'agentic-rating.js','agentic-rubric.js','fixtures/agentic-rating.js']:files).map(f=>[f,createHash('sha256').update(fs.readFileSync(new URL('../../packages/badgr-local/src/enhanced/'+f,import.meta.url))).digest('hex')])),residency:'cpu-reported',runnerSourceProof:proof});
 const records=[],store={listCoverageBatches:()=>records.filter(r=>r.payload.kind==='coverage-batch'),listCoverageFinalizations:()=>records.filter(r=>r.payload.kind==='coverage-finalization'),findCoverageLifecycle:id=>records.find(r=>r.payload.kind==='scheduled-result'&&r.payload.scheduleRunId===id),get:id=>records.find(r=>r.id===id)};
 let link=null;
 if(backfill){
  const common={scheduled:true,artifactId:'sha256:'+sha,scheduleRunId:'old',automationIdentity:'old-auto'};
  const q={schema:1,id:'historical-quick',kind:'agent',at:'2022-01-01T00:00:00Z',payload:{...common,kind:'run',level:'quick',requestedCases:4,completedCases:4,summary:{attempted:4,measured:4,infrastructureFailures:0,disabled:0,cancelled:0},profileConfig:{runtimeKind:adapter.kind,launchConfig:identity.manifest.launchConfig,budget:identity.manifest.budget}}};
  const l={schema:1,id:'historical-life',kind:'plan',at:'2022-01-01T00:01:00Z',payload:{...common,kind:'scheduled-result',completed:true,reportIds:[q.id],hardware:{...hw,source:'detected'},engineEvidence:{version:'1234'},memorySafety:{kind:adapter.kind,breach:null,cleanup:{attempted:true,confirmed:true},killRequested:false,swapoutDelta:0,devicePeakBytes:100,peakRssBytes:100,ceilingBytes:8*2**30,hostReserveBytes:50,minHostAvailableBytes:100,processSamples:4,sampleIntervalMs:200,sampleTimeoutMs:1000}}};
  records.push(q,l);link={kind:'retained-domain-backfill-v1',baselineLifecycleId:l.id,baselineLifecycleDigest:stableHash(l),baselineQuickDigest:stableHash(q),revision:rev,newRunnerSourceDigest:stableHash(proof),fixtureProtocol:identity.manifest.fixtureProtocol};
  if(reacquired){const i={schema:1,id:'acquisition-intent',kind:'plan',at:'2022-01-02T00:00:00Z',payload:{kind:'domain-reacquisition-intent-v1',artifactId:'sha256:'+sha,planId:'exact',descriptor:{sha256:sha,revision:rev,sizeBytes:123},fixtureProtocol:identity.manifest.fixtureProtocol,baselineLifecycleId:l.id,priorOwnedDigest:sha,measured:false,runtimeStarted:false}},v={schema:1,id:'acquisition-verified',kind:'plan',at:'2022-01-02T00:01:00Z',payload:{kind:'domain-reacquisition-verified',artifactId:'sha256:'+sha,intentId:i.id,planId:'exact',bytes:123,publisherShaVerified:true,measured:false,runtimeStarted:false,priorOwnedDigest:sha}};records.push(i,v);Object.assign(link,{artifactOrigin:'reacquired-exact-publisher',reacquisitionIntentId:i.id,reacquisitionIntentDigest:stableHash(i),reacquisitionVerifiedId:v.id,reacquisitionVerifiedDigest:stableHash(v)});}

 }
 let final;for(let i=0;i<batchCount;i++){
  const record=(kind,payload)=>{const id='r-'+String(records.length).padStart(4,'0');records.push({schema:1,id,kind,at:new Date(1700000000000+records.length*1000).toISOString(),payload:{...payload,scheduled:true,scheduleRunId:'batch-'+i,artifactId:'sha256:'+sha,hardware:hw,...(companion?{automationIdentity:'auto-'+i}:{})}});return id};
  const b=await runCoverageBatch({identity,store,adapter,sandbox,batchCap:agentic?27:9,maxStudyMs:900000,record,suite:async({cases})=>({results:cases.map(c=>({id:c.id,version:c.version,category:c.category,mode:c.mode,seed:c.seed,budget:identity.manifest.budget,model:adapter.model,adapter:adapter.kind,framework:'reference',frameworkVersion:null,fixtureHash:raw(c.fixture),isolation:c.mode==='agent'?sandbox:null,status:agentic?'model_failure':'completed',strictSuccess:!agentic,functionalSuccess:!agentic,elapsedSeconds:2,...(agentic?{caseHash:raw(c),stats:{iterations:2,toolCalls:1},...syntheticAgenticEvidence(c,2)}:{})}))})});
  const batchId=record('plan',{...b,...(link&&i===0?{domainBackfill:link}:{})}),peak=(i+1)*2**30;
  const baselineIds=[];
  if(companion&&i===0){
   const profileConfig={runtimeKind:adapter.kind,launchConfig:identity.manifest.launchConfig,budget:{context:4096,maxTokens:256,timeoutMs:60000,requestTimeoutMs:30000},seed:42};
   const trials=['short-math','strict-json','bilingual'].map((caseId,j)=>({caseId,repetition:0,seed:42+j,warmup:false,status:'ok',elapsedMs:300,usage:{outputTokens:32},metrics:{generationTokensPerSecond:40+j,promptTokensPerSecond:500,ttftMs:100,endToEndOutputTokensPerSecond:30}}));
   for(const trial of trials)record('performance',{kind:'trial',runId:'perf-fixture',trial});
   baselineIds.push(record('performance',{kind:'run',runId:'perf-fixture',profileConfig,benchmarkVersion:'runtime-smoke-v1',settings:{temperature:.2,top_p:.95,maxTokens:128,timeoutMs:30000,repetitions:1,warmups:0,seed:42},warmupResults:[],trials,summary:summarizeTrials(trials)}));
   const cases=buildCases('quick',42),qTrials=cases.map((c,j)=>({id:c.id,version:c.version,seed:c.seed,caseHash:raw(c),fixtureHash:raw(c.fixture??{}),strictSuccess:j===0,functionalSuccess:j===0,status:j===0?'completed':'model_failure',elapsedSeconds:2,trace:[{private:'PRIVATE TRACE'}],content:'PRIVATE PROMPT'}));
   for(const trial of qTrials)record('agent',{kind:'trial',runId:'quick-fixture',trial});
   baselineIds.push(record('agent',{kind:'run',runId:'quick-fixture',level:'quick',framework:'reference',frameworkVersion:null,profileConfig,requestedCases:cases.length,completedCases:cases.length,caseIds:cases.map(c=>c.id),summary:{attempted:cases.length,measured:cases.length,infrastructureFailures:0,disabled:0,cancelled:0,strictSuccesses:1,functionalSuccesses:1,elapsedSeconds:8}}));
  }
  final=record('plan',{kind:'scheduled-result',completed:true,failure:null,reportIds:[...baselineIds,batchId],engineEvidence:{version:'1234'},memorySafety:{kind:'llama.cpp-cpu',breach:null,cleanup:{confirmed:true},killRequested:false,swapoutDelta:0,residency:'cpu-reported',devicePeakBytes:peak,peakRssBytes:peak,ceilingBytes:8*2**30,hostReserveBytes:2**30,minHostAvailableBytes:4*2**30-i*2**29,processSamples:4,sampleIntervalMs:200}});
  if(finalized){const finalization=await finalizeCoverageBatch({store,batchId,lifecycleId:final,verifySource:async()=>proof});assert.ok(finalization);record('plan',finalization)}
 }
 return {records,runId:final,revision:rev,artifactSha256:sha,badgrCommit:commit};
}
test('private cumulative audit verifies exact 3-batch history, all guards and cumulative peak; never publishes',async()=>{const {records,...o}=await archive(),r=verifyPrivateCoverageArchive(records,o);assert.equal(r.batches,3);assert.equal(r.measured,27);assert.equal(r.complete,true);assert.equal(r.memory.peakBytes,3*2**30);assert.equal(r.publishable,false);assert.ok(!JSON.stringify(r).includes('cohortId'));assert.throws(()=>summarizeGuardedArchive(records,{...o,modelRepo:'fixture/model',quantization:'Q4_K_M',badgrCommit:'c'.repeat(40)}),/Exact archived source revision proof missing/)});
test('missing preceding batch/trial, changed source or guard, or duplicate measurement fails closed',async()=>{for(const alter of [r=>r.splice(r.findIndex(x=>x.payload.kind==='coverage-batch'),1),r=>r.splice(r.findIndex(x=>x.payload.kind==='coverage-trial'),1),r=>r.find(x=>x.payload.kind==='scheduled-result').payload.memorySafety.cleanup.confirmed=false,r=>r.find(x=>x.payload.kind==='coverage-batch').payload.priorMeasured=8,r=>r.find(x=>x.payload.kind==='coverage-batch').payload.trialRefs.push(r.find(x=>x.payload.kind==='coverage-batch').payload.trialRefs[0])]){const {records,...o}=await archive();alter(records);assert.throws(()=>verifyPrivateCoverageArchive(records,o));}});

test('finalized cumulative publication verifies trusted closure and complete or partial cohort-specific aggregates',async()=>{
 for(const batchCount of [1,3]){const {records,...o}=await archive({finalized:true,batchCount}),r=summarizeGuardedArchive(records,{...o,modelRepo:'fixture/model',quantization:'Q4_K_M'}),c=r.results[0].coverageScorecard;assert.equal(r.provenance.evidence,'completed-guarded-coverage-cohort');assert.equal(c.batches,batchCount);assert.equal(c.measured,batchCount*9);assert.equal(c.complete,batchCount===3);assert.equal(r.memory.peakBytes,batchCount*2**30);assert.equal(r.results[0].metrics.functionalSuccesses,null);assert.ok(!JSON.stringify(r).includes('cohortId'));assert.ok(!JSON.stringify(r).includes('runnerSourceProof'));}
});
test('forged finalization digest, stale commit and missing finalization fail closed',async()=>{const a=await archive({finalized:true});const {records,...o}=a;for(const change of [r=>r.find(x=>x.payload.kind==='coverage-finalization').payload.guardDigest='f'.repeat(64),r=>r.splice(r.findIndex(x=>x.payload.kind==='coverage-finalization'),1),r=>r.find(x=>x.payload.kind==='coverage-finalization').payload.previousFinalizationDigest='f'.repeat(64)]){const copy=structuredClone(records);change(copy);assert.throws(()=>summarizeGuardedArchive(copy,{...o,modelRepo:'fixture/model',quantization:'Q4_K_M'}))}assert.throws(()=>summarizeGuardedArchive(records,{...o,badgrCommit:'f'.repeat(40),modelRepo:'fixture/model',quantization:'Q4_K_M'}));});

test('guarded backfill publishes only independent domain observations; forged or missing historical link fails closed',async()=>{const {records,...o}=await archive({finalized:true,batchCount:1,backfill:true});const options={...o,modelRepo:'fixture/model',quantization:'Q4_K_M'},out=summarizeGuardedArchive(records,options);assert.equal(out.results.length,1);assert.equal(out.results[0].coverageScorecard.measured,9);assert.equal(out.results[0].coverageScorecard.scorecard.rows.every(r=>r.measured===1),true);assert.equal(out.results[0].comparable,false);const bad=structuredClone(records);bad.find(r=>r.id==='historical-quick').payload.profileConfig.launchConfig.contextTokens=8192;assert.throws(()=>summarizeGuardedArchive(bad,options));});

test('reacquired independent domain-only contribution verifies publisher intent and acquisition archive, never copies old scores',async()=>{const {records,...o}=await archive({finalized:true,batchCount:1,backfill:true,reacquired:true}),options={...o,modelRepo:'fixture/model',quantization:'Q4_K_M'};const out=summarizeGuardedArchive(records,options);assert.equal(out.results.length,1);assert.equal(out.results[0].coverageScorecard.measured,9);assert.equal(out.results[0].comparable,false);for(const mutate of [r=>r.splice(r.findIndex(v=>v.id==='acquisition-verified'),1),r=>r.find(v=>v.id==='acquisition-intent').payload.descriptor.revision='c'.repeat(40),r=>{r.find(v=>v.id==='acquisition-intent').payload.descriptor.sizeBytes=456;r.find(v=>v.id==='acquisition-verified').payload.bytes=456;}]){const bad=structuredClone(records);mutate(bad);assert.throws(()=>summarizeGuardedArchive(bad,options));}});


test('explicit coverage companion preserves original coverage ID, exports one exact runtime smoke and Quick observation without pooling',async()=>{
 const {records,...o}=await archive({finalized:true,batchCount:1,companion:true}),opts={...o,modelRepo:'fixture/model',quantization:'Q4_K_M'},before=stableHash(records);
 const coverage=summarizeGuardedArchive(records,opts),companion=summarizeGuardedArchive(records,{...opts,mode:'coverage-companion'});
 assert.equal(stableHash(records),before);assert.equal(coverage.contributionId,summarizeGuardedArchive(records,opts).contributionId);
 assert.notEqual(companion.contributionId,coverage.contributionId);assert.equal(companion.contributionId,summarizeGuardedArchive(records,{...opts,mode:'coverage-companion'}).contributionId);
 assert.equal(coverage.results.length,1);assert.equal(coverage.results[0].coverageScorecard.measured,9);assert.equal(coverage.results[0].comparable,false);
 assert.equal(companion.provenance.evidence,'completed-guarded-lifecycle');assert.equal(companion.results.length,2);
 const perf=companion.results.find(r=>r.kind==='performance'),quick=companion.results.find(r=>r.kind==='agent');
 assert.equal(perf.protocol.suite,'runtime-smoke');assert.equal(perf.comparable,false);assert.equal(perf.metrics.generationTokensPerSecond,41);
 assert.equal(quick.protocol.suite,'quick');assert.equal(quick.comparable,true);assert.equal(quick.metrics.measured,4);assert.equal(quick.metrics.strictSuccesses,1);assert(!quick.coverageScorecard);
 const json=JSON.stringify(companion);for(const secret of ['PRIVATE TRACE','PRIVATE PROMPT','cohortId','runnerSourceProof','perf-fixture','quick-fixture'])assert(!json.includes(secret));
});
test('companion fails closed on absent/forged same-lifecycle trials, duplicate reports, nonfinalized or domain-only archive',async()=>{
 const {records,...o}=await archive({finalized:true,batchCount:1,companion:true}),opts={...o,modelRepo:'fixture/model',quantization:'Q4_K_M',mode:'coverage-companion'};
 const prior=structuredClone(records);
 for(const mutate of [
  r=>r.splice(r.findIndex(x=>x.kind==='performance'&&x.payload.kind==='trial'),1),
  r=>r.find(x=>x.kind==='performance'&&x.payload.kind==='trial').payload.trial.metrics.generationTokensPerSecond=9000,
  r=>r.find(x=>x.kind==='performance'&&x.payload.kind==='run').payload.summary.generationTokensPerSecond.median=9000,
  r=>r.find(x=>x.kind==='agent'&&x.payload.level==='quick'&&x.payload.kind==='run').payload.summary.strictSuccesses=4,
  r=>r.find(x=>x.kind==='agent'&&x.payload.kind==='trial').payload.trial.fixtureHash='f'.repeat(64),
  r=>r.find(x=>x.kind==='agent'&&x.payload.kind==='trial').payload.automationIdentity='unrelated',
  r=>r.find(x=>x.kind==='performance'&&x.payload.kind==='run').payload.profileConfig.launchConfig.contextTokens=8192,
  r=>r.find(x=>x.kind==='performance'&&x.payload.kind==='run').payload.hardware={...r.find(x=>x.kind==='performance'&&x.payload.kind==='run').payload.hardware,cpu:{model:'Intel Core other',logicalCores:4}},
  r=>r.find(x=>x.payload.kind==='scheduled-result').payload.reportIds.push(r.find(x=>x.payload.kind==='scheduled-result').payload.reportIds[0]),
  r=>r.splice(r.findIndex(x=>x.payload.kind==='coverage-finalization'),1),
  r=>r.find(x=>x.payload.kind==='scheduled-result').payload.memorySafety.cleanup.confirmed=false
 ]){const copy=structuredClone(prior);mutate(copy);assert.throws(()=>summarizeGuardedArchive(copy,opts));}
 const domainOnly=await archive({finalized:true,batchCount:1});assert.throws(()=>summarizeGuardedArchive(domainOnly.records,{...opts,...domainOnly,mode:'coverage-companion'}),/requires one exact linked performance run and Quick run|Companion lifecycle identity unavailable/);
});

test('cumulative dated observation uses latest exact measured prefix batch, not future batches or finalization',async()=>{
 const {records,...o}=await archive({finalized:true,batchCount:3,companion:true});
 const guards=records.filter(r=>r.payload.kind==='scheduled-result'),opts={...o,runId:guards[0].id,modelRepo:'fixture/model',quantization:'Q4_K_M'};
 const source=records.find(r=>guards[0].payload.reportIds.includes(r.id)&&r.payload.kind==='coverage-batch');
 const coverage=summarizeGuardedArchive(records,opts),dates=summarizeGuardedDateMetadata(records,opts);
 assert.deepEqual(dates.tests,[{contributionId:coverage.contributionId,protocolSha256:coverage.results[0].protocolSha256,recordedAt:source.at,evidence:'guarded-coverage-batch-record-at'}]);
 const companion=summarizeGuardedArchive(records,{...opts,mode:'coverage-companion'}),sidecar=summarizeGuardedDateMetadata(records,{...opts,mode:'coverage-companion'});
 assert.equal(sidecar.tests.length,2);
 for(const t of sidecar.tests){const result=companion.results.find(r=>r.protocolSha256===t.protocolSha256),record=records.find(r=>guards[0].payload.reportIds.includes(r.id)&&r.kind===result.kind&&r.payload.kind==='run');assert.equal(t.recordedAt,record.at);assert.equal(t.contributionId,companion.contributionId);assert.equal(t.evidence,'guarded-run-record-at');}
});

test('explicit full Agentic export verifies 54 independent cases, 216 checks, exact finalized guard and source, aggregate only',async()=>{
 const {records,...o}=await archive({finalized:true,batchCount:2,agentic:true}),options={...o,modelRepo:'fixture/model',quantization:'Q4_K_M',mode:'agentic-rating'},before=stableHash(records);
 const out=summarizeGuardedArchive(records,options),r=out.results[0],c=r.agenticScorecard;
 assert.equal(stableHash(records),before);assert.equal(out.results.length,1);assert.equal(r.comparable,true);assert.equal(r.protocol.suite,'agentic-rating-v1');assert.equal(r.metrics.measured,54);assert.equal(r.metrics.strictSuccesses,0);assert.equal(c.criteriaEarned,108);assert.equal(c.criteriaPossible,216);assert.equal(c.rating,50);assert.equal(c.batches,2);
 const date=summarizeGuardedDateMetadata(records,options),batch=records.filter(x=>x.payload.kind==='coverage-batch').at(-1);
 assert.deepEqual(date.tests,[{contributionId:out.contributionId,protocolSha256:r.protocolSha256,recordedAt:batch.at,evidence:'guarded-coverage-batch-record-at'}]);
 const wrongDate=structuredClone(date);wrongDate.tests[0].evidence='guarded-run-record-at';assert.throws(()=>validateDateMetadata(wrongDate,[out]),/timestamp provenance/);
 assert.equal(c.domains.length,9);assert(c.domains.every(x=>x.measured===6&&x.criteriaEarned===12));assert.equal(c.difficulty.length,3);
 assert.deepEqual(out,validateContribution(out));
 assert.equal(stableHash(buildAgenticCases()),AGENTIC_V1_FIXTURE_SHA256);assert.equal(c.fixtureSha256,AGENTIC_V1_FIXTURE_SHA256);
 const wrong=structuredClone(out),wr=wrong.results[0];wr.agenticScorecard.fixtureSha256='f'.repeat(64);wr.protocol.caseSetSha256=stableHash({fixtureSha256:wr.agenticScorecard.fixtureSha256,comparisonFingerprint:wr.agenticScorecard.comparisonFingerprint});wr.protocolSha256=protocolDigest(wr.protocol,wrong.provenance.badgrCommit);wrong.contributionId=contributionDigest(wrong);assert.throws(()=>validateContribution(wrong),/Unknown canonical Agentic/);
 const json=JSON.stringify(out);for(const marker of ['cohortId','caseId','runnerSourceProof','trialId','workspaceEvidence','observations','trace','fixture/model.gguf','protectedDigests','r-0000','batch-0','answer.json'])assert(!json.includes(marker),marker);
 assert.throws(()=>summarizeGuardedArchive(records,{...options,mode:'default'}),/Coverage manifest/);
 assert.throws(()=>summarizeGuardedArchive(records,{...options,mode:'coverage-companion'}),/Coverage manifest/);
 for(const mutate of [
  r=>r.splice(r.findIndex(x=>x.payload.kind==='coverage-finalization'),1),
  r=>r.find(x=>x.payload.kind==='scheduled-result').payload.memorySafety.cleanup.confirmed=false,
  r=>r.find(x=>x.payload.kind==='coverage-trial').payload.trial.agenticRubric.earned=4,
  r=>r.find(x=>x.payload.kind==='coverage-trial').payload.trial.agenticRubric.observations[1].observed='f'.repeat(64),
  r=>r.find(x=>x.payload.kind==='coverage-trial').payload.trial.trace=[],
  r=>r.find(x=>x.payload.kind==='coverage-batch').payload.manifest.runnerHashes['agentic-rubric.js']='f'.repeat(64)
 ]){const bad=structuredClone(records);mutate(bad);assert.throws(()=>summarizeGuardedArchive(bad,options));}
 for(const mutate of [
  z=>z.results[0].agenticScorecard.rating=99,
  z=>z.results[0].agenticScorecard.measured=27,
  z=>z.results[0].agenticScorecard.domains[0].criteriaEarned=13,
  z=>z.results[0].agenticScorecard.rawPrompt='PRIVATE',
  z=>z.results[0].agenticScorecard.comparisonFingerprint='f'.repeat(64),
  z=>z.results[0].protocol.framework='hermes'
 ]){const bad=structuredClone(out);mutate(bad);bad.contributionId=contributionDigest(bad);assert.throws(()=>validateContribution(bad));}
});
test('partial exact finalized Agentic cohort exposes sanitized coverage status only, no full rank or public contribution',async()=>{
 const {records,...o}=await archive({finalized:true,batchCount:1,agentic:true}),options={...o,modelRepo:'fixture/model',quantization:'Q4_K_M',mode:'agentic-rating'};
 assert.throws(()=>summarizeGuardedArchive(records,options),/Incomplete Agentic cohort/);
 const status=summarizeAgenticProgress(records,options);assert.deepEqual(status,{protocol:'agentic-rating-v1',batches:1,measured:27,expected:54,complete:false,rankable:false,rating:null,status:'partial-unranked'});
 assert.throws(()=>summarizeAgenticProgress(records.filter(r=>r.payload.kind!=='coverage-finalization'),options));
});
